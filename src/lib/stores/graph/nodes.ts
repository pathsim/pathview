import { get } from 'svelte/store';
import type { NodeInstance, SubsystemGraph } from '$lib/nodes/types';
import type { Position } from '$lib/types';
import { nodeRegistry } from '$lib/nodes/registry';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { currentNodes, rootGraph, removeItem, updateCurrentGraph, updateItem, nodeOwner } from './state';
import { collectAllNodes, createPorts, generateId } from './helpers';
import { applyPortLabelSync } from './ports';
import { remapConnections } from './remapConnections';
import { triggerSelectNodes } from '$lib/stores/viewActions';
import { getPortLabelConfigs } from '$lib/nodes/uiConfig';
import { queueAddBlock, queueRemoveBlock, queueAddConnection, queueUpdateParam } from '$lib/pyodide/mutationQueue';
import { deriveChangedPorts } from './derivedPorts';

/**
 * Add a new node to the current graph context
 */
export function addNode(
	type: string,
	position: Position,
	name?: string
): NodeInstance | null {
	const typeDef = nodeRegistry.get(type);
	if (!typeDef) {
		console.error(`Unknown node type: ${type}`);
		return null;
	}

	const id = generateId();
	const node: NodeInstance = {
		id,
		type,
		name: name || typeDef.name,
		position,
		inputs: createPorts(id, 'input', typeDef.ports.inputs),
		outputs: createPorts(id, 'output', typeDef.ports.outputs),
		params: {} // Start empty - defaults shown as placeholders, code gen uses Python defaults
	};

	// If it's a Subsystem, initialize with empty graph and Interface
	if (type === NODE_TYPES.SUBSYSTEM) {
		const interfaceId = generateId();
		const interfaceNode: NodeInstance = {
			id: interfaceId,
			type: NODE_TYPES.INTERFACE,
			name: node.name,
			position: { x: 100, y: 100 },
			inputs: [],
			outputs: [],
			params: {}
		};
		node.graph = {
			nodes: [interfaceNode],
			connections: []
		};
	}

	updateCurrentGraph(graph => ({ ...graph, nodes: [...graph.nodes, node] }));

	// Queue mutation for runtime graph changes (no-op if no simulation active)
	queueAddBlock(node);

	return node;
}

/**
 * Remove a node from the current graph context
 */
export function removeNode(id: string): void {
	const node = getNode(id);
	if (!node) return;

	// Prevent deletion of Interface blocks
	if (node.type === NODE_TYPES.INTERFACE) {
		console.warn('Interface blocks cannot be deleted');
		return;
	}

	removeItem('nodes', id, connections =>
		remapConnections(connections, c => c.sourceNodeId === id || c.targetNodeId === id ? null : c)
	);
	queueRemoveBlock(id);
}

/**
 * Update a node's position
 */
export function updateNodePosition(id: string, position: Position): void {
	updateItem('nodes', id, node => ({ ...node, position: { ...position } }));
}

function updateAppearance(id: string, changes: Partial<Pick<NodeInstance, 'name' | 'color'>>): void {
	const owner = nodeOwner(id);
	if (owner) updateItem('nodes', owner.node.id, node => ({ ...node, ...changes }), owner.path);
}

export function updateNodeName(id: string, name: string): void {
	updateAppearance(id, { name });
}

export function updateNodeColor(id: string, color: string | undefined): void {
	updateAppearance(id, { color });
}

export function updateNodeParams(id: string, params: Record<string, unknown>): void {
	if (!getNode(id)) return;
	updateItem('nodes', id, node => {
		const next = { ...node, params: { ...node.params, ...params } };
		const sync = getPortLabelConfigs(node.type).some(config => config.param in params);
		return sync ? applyPortLabelSync(next) : next;
	});

	// Queue parameter mutations (no-op if no simulation active)
	for (const [paramName, value] of Object.entries(params)) {
		if (value === null || value === undefined || value === '') continue;
		if (paramName.startsWith('_')) continue;
		queueUpdateParam(id, paramName, String(value));
	}

	// Derive the ports of blocks whose ports depend on their parameters
	deriveChangedPorts(id, Object.keys(params));
}

/**
 * Update a node's properties (generic update for any field)
 */
export function updateNode(id: string, updates: Partial<NodeInstance>): void {
	updateItem('nodes', id, node => ({ ...node, ...updates }));
}

/**
 * Get a node by ID (searches current context)
 */
export function getNode(id: string): NodeInstance | undefined {
	return get(currentNodes).get(id);
}

/**
 * Get all nodes recursively (for code generation)
 */
export function getAllNodes(): NodeInstance[] {
	return collectAllNodes(get(rootGraph).nodes);
}

/** Insert a selection with fresh IDs as one edit at the displayed level. */
export function pasteGraph({ nodes, connections, annotations = [], events = [] }: SubsystemGraph): void {
	const ids = [...nodes, ...annotations, ...events].map(item => item.id);
	if (!ids.length) return;

	updateCurrentGraph(graph => ({
		...graph,
		...(nodes.length && { nodes: [...graph.nodes, ...nodes] }),
		...(connections.length && { connections: [...graph.connections, ...connections] }),
		...(annotations.length && { annotations: [...(graph.annotations ?? []), ...annotations] }),
		...(events.length && { events: [...(graph.events ?? []), ...events] })
	}));

	for (const node of nodes) queueAddBlock(node);
	const added = new Map(nodes.map(node => [node.id, node]));
	for (const conn of connections) {
		const source = added.get(conn.sourceNodeId);
		const target = added.get(conn.targetNodeId);
		if (source && target) queueAddConnection(conn, source, target);
	}
	triggerSelectNodes(ids, false);
}
