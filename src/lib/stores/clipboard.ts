/**
 * Clipboard store for copy/paste operations
 * Supports both in-memory and system clipboard for cross-instance paste
 */

import { writable, get } from 'svelte/store';
import type { SubsystemGraph } from '$lib/nodes/types';
import { withPortStructure } from '$lib/nodes/ports';
import type { Position } from '$lib/types';
import { graphStore, regenerateGraphIds } from '$lib/stores/graph';
import { eventStore } from '$lib/stores/events';
import { historyStore } from '$lib/stores/history';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { DUPLICATE_OFFSET } from '$lib/constants/layout';
import { graphAt } from './graph/state';
import { validateNodeTypes } from '$lib/schema/fileOps';
import { nodeRegistry } from '$lib/nodes';
import { GRID_SIZE } from '$lib/constants/grid';

// ==================== TYPES ====================

interface ClipboardContent extends Required<SubsystemGraph> {
	center: Position;
}

/** Wrapper for system clipboard with type identification */
interface SystemClipboardPayload {
	type: 'pathview-clipboard';
	version: string;
	content: ClipboardContent;
}

// ==================== CONSTANTS ====================

const CLIPBOARD_TYPE = 'pathview-clipboard';
const CLIPBOARD_VERSION = '1.0';

// ==================== IN-MEMORY STORE ====================

const clipboard = writable<ClipboardContent | null>(null);

// ==================== HELPERS ====================

/**
 * Snap a position to the grid
 */
function snapToGrid(pos: Position): Position {
	return {
		x: Math.round(pos.x / GRID_SIZE) * GRID_SIZE,
		y: Math.round(pos.y / GRID_SIZE) * GRID_SIZE
	};
}

/**
 * Calculate the bounding box center of a set of items with positions
 */
function calculateCenter(items: Array<{ position: Position }>): Position {
	if (items.length === 0) return { x: 0, y: 0 };

	let minX = Infinity, minY = Infinity;
	let maxX = -Infinity, maxY = -Infinity;

	for (const item of items) {
		minX = Math.min(minX, item.position.x);
		minY = Math.min(minY, item.position.y);
		maxX = Math.max(maxX, item.position.x);
		maxY = Math.max(maxY, item.position.y);
	}

	return {
		x: (minX + maxX) / 2,
		y: (minY + maxY) / 2
	};
}

/**
 * Type guard to validate system clipboard payload
 * Checks structure to prevent runtime errors from corrupted data
 */
function isValidPayload(data: unknown): data is SystemClipboardPayload {
	if (typeof data !== 'object' || data === null) return false;
	const obj = data as Record<string, unknown>;
	if (obj.type !== CLIPBOARD_TYPE || typeof obj.version !== 'string') return false;

	const content = obj.content as Record<string, unknown> | null;
	if (!content || typeof content !== 'object') return false;

	// Validate content structure (annotations optional for backward compatibility)
	return (
		Array.isArray(content.nodes) &&
		Array.isArray(content.connections) &&
		Array.isArray(content.events) &&
		typeof content.center === 'object' &&
		content.center !== null
	);
}

// ==================== SYSTEM CLIPBOARD ====================

/**
 * Write clipboard content to system clipboard
 * Best effort - failures are logged but don't prevent in-memory copy
 */
async function writeToSystemClipboard(content: ClipboardContent): Promise<boolean> {
	try {
		const payload: SystemClipboardPayload = {
			type: CLIPBOARD_TYPE,
			version: CLIPBOARD_VERSION,
			content
		};
		await navigator.clipboard.writeText(JSON.stringify(payload));
		return true;
	} catch (error) {
		// Permission denied or API not available - silent fail
		console.debug('System clipboard write failed:', error);
		return false;
	}
}

/**
 * Read clipboard content from system clipboard
 * Returns null if clipboard doesn't contain valid PathView data
 */
async function readFromSystemClipboard(): Promise<ClipboardContent | null> {
	try {
		const text = await navigator.clipboard.readText();
		if (!text) return null;

		const data = JSON.parse(text);
		if (!isValidPayload(data)) {
			return null; // Not PathView data
		}

		// Version check (for future compatibility)
		if (data.version !== CLIPBOARD_VERSION) {
			console.warn(`Clipboard version mismatch: ${data.version} vs ${CLIPBOARD_VERSION}`);
			// Still try to use it - minor versions should be compatible
		}

		return data.content;
	} catch {
		// Parse error, permission denied, or clipboard API not available
		return null;
	}
}

// ==================== MAIN FUNCTIONS ====================

function selectedGraph(): Required<SubsystemGraph> | null {
	const ids = get(graphStore.selectedNodeIds);
	const graph = graphAt(graphStore.getCurrentPath());
	const nodes = graph.nodes.filter(node => ids.has(node.id) && node.type !== NODE_TYPES.INTERFACE);
	const events = graph.events?.filter(event => ids.has(event.id)) ?? [];
	const annotations = graph.annotations?.filter(note => ids.has(note.id)) ?? [];
	if (!nodes.length && !events.length && !annotations.length) return null;
	const blocks = new Set(nodes.map(node => node.id));
	const connections = graph.connections.filter(wire =>
		blocks.has(wire.sourceNodeId) && blocks.has(wire.targetNodeId)
	);
	return { nodes, connections, events, annotations };
}

async function copySelection(action: 'copy' | 'cut'): Promise<boolean> {
	const graph = selectedGraph();
	if (!graph) return false;
	const center = calculateCenter([...graph.nodes, ...graph.events, ...graph.annotations]);
	const content = { ...structuredClone(graph), center };
	clipboard.set(content);

	// Complete the edit before yielding to a selection or navigation change.
	if (action === 'cut') {
		historyStore.mutate(() => {
			for (const node of graph.nodes) graphStore.removeNode(node.id);
			for (const note of graph.annotations) graphStore.removeAnnotation(note.id);
			for (const event of graph.events) eventStore.removeEvent(event.id);
		});
	}
	await writeToSystemClipboard(content);
	return true;
}

function insert(graph: SubsystemGraph, move: (position: Position) => Position) {
	const copy = regenerateGraphIds(structuredClone(graph));
	const { nodes, connections, events = [], annotations = [] } = copy;
	for (const item of [...nodes, ...events, ...annotations]) item.position = move(item.position);
	for (const wire of connections) {
		for (const point of wire.waypoints ?? []) point.position = move(point.position);
	}
	copy.nodes = nodes.map(withPortStructure);
	historyStore.mutate(() => graphStore.pasteGraph(copy));
	return {
		nodeIds: nodes.map(node => node.id),
		eventIds: events.map(event => event.id),
		annotationIds: annotations.map(note => note.id)
	};
}

function duplicate(): void {
	const graph = selectedGraph();
	if (!graph) return;
	insert(graph, p => ({ x: p.x + DUPLICATE_OFFSET.x, y: p.y + DUPLICATE_OFFSET.y }));
}

async function paste(targetPosition: Position) {
	// Navigation and document loads replace the path. Do not apply a delayed read
	// to a different graph from the one where the user requested the paste.
	const path = graphStore.getCurrentPath();
	const content = await readFromSystemClipboard() ?? get(clipboard);
	if (!content || path !== graphStore.getCurrentPath()) {
		return { nodeIds: [], eventIds: [], annotationIds: [] };
	}
	const { center, events, annotations = [] } = content;
	let { nodes, connections } = content;
	const invalidTypes = validateNodeTypes(nodes);
	if (invalidTypes.length) {
		console.warn(`Clipboard paste: skipping unknown block types: ${invalidTypes.join(', ')}`);
		nodes = nodes.filter(node => node.type === NODE_TYPES.SUBSYSTEM || nodeRegistry.has(node.type));
		const ids = new Set(nodes.map(node => node.id));
		connections = connections.filter(wire => ids.has(wire.sourceNodeId) && ids.has(wire.targetNodeId));
	}

	const target = snapToGrid(targetPosition);
	return insert({ nodes, connections, events, annotations }, p => snapToGrid({
		x: p.x + target.x - center.x,
		y: p.y + target.y - center.y
	}));
}

/**
 * Check if clipboard has content (in-memory only - system clipboard requires async)
 */
function hasContent(): boolean {
	const content = get(clipboard);
	return content !== null && (content.nodes.length > 0 || content.events.length > 0 || content.annotations.length > 0);
}

/**
 * Clear clipboard
 */
function clear(): void {
	clipboard.set(null);
}

/**
 * Get clipboard content summary (for UI feedback)
 */
function getSummary(): { nodes: number; connections: number; events: number; annotations: number } | null {
	const content = get(clipboard);
	if (!content) return null;
	return {
		nodes: content.nodes.length,
		connections: content.connections.length,
		events: content.events.length,
		annotations: content.annotations.length
	};
}

export const clipboardStore = {
	subscribe: clipboard.subscribe,
	copy: () => copySelection('copy'),
	cut: () => copySelection('cut'),
	paste,
	duplicate,
	hasContent,
	clear,
	getSummary
};
