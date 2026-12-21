import { get } from 'svelte/store';
import type { Position } from '$lib/types/common';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { queueRemoveBlock } from '$lib/simulation/mutationQueue';
import { historyStore } from './history';
import { selectedNodeIds, updateCurrentGraph } from './graph/state';
import { remapConnections } from './graph/remapConnections';

type Positioned = { id: string; position: Position };

/** A mixed drag or nudge publishes one snapshot, including inside a subsystem. */
export function commitPositions(items: Positioned[]): void {
	if (!items.length) return;
	const positions = new Map(items.map(item => [item.id, item.position]));
	function move<T extends Positioned>(list: T[]): T[] {
		let next = list;
		list.forEach((item, index) => {
			const position = positions.get(item.id);
			if (!position || (position.x === item.position.x && position.y === item.position.y)) return;
			if (next === list) next = list.slice();
			next[index] = { ...item, position: { ...position } };
		});
		return next;
	}
	historyStore.mutate(() => updateCurrentGraph(graph => {
		const nodes = move(graph.nodes);
		const events = graph.events && move(graph.events);
		const annotations = graph.annotations && move(graph.annotations);
		if (nodes === graph.nodes && events === graph.events && annotations === graph.annotations) return graph;
		return { ...graph, nodes, events, annotations };
	}));
}

/** Cut, keyboard deletion and context menus remove the same items and incident wires. */
export function removeItems(ids: string[], wireIds: string[] = []): void {
	if (!ids.length && !wireIds.length) return;
	const removed = new Set(ids);
	const wires = new Set(wireIds);
	const blocks = new Set<string>();
	function keep<T extends { id: string }>(list: T[]): T[] {
		const next = list.filter(item => !removed.has(item.id));
		return next.length === list.length ? list : next;
	}
	historyStore.mutate(() => updateCurrentGraph(graph => {
		for (const node of graph.nodes) {
			if (node.type === NODE_TYPES.INTERFACE) removed.delete(node.id);
			else if (removed.has(node.id)) blocks.add(node.id);
		}
		const nodes = blocks.size ? keep(graph.nodes) : graph.nodes;
		const events = graph.events && keep(graph.events);
		const annotations = graph.annotations && keep(graph.annotations);
		const connections = blocks.size || wires.size ? remapConnections(graph.connections, wire =>
			wires.has(wire.id) || blocks.has(wire.sourceNodeId) || blocks.has(wire.targetNodeId) ? null : wire
		) : graph.connections;
		if (nodes === graph.nodes && events === graph.events && annotations === graph.annotations
			&& connections === graph.connections) return graph;
		return { ...graph, nodes, events, annotations, connections };
	}));
	for (const id of blocks) queueRemoveBlock(id);
	const selected = get(selectedNodeIds);
	const remaining = new Set([...selected].filter(id => !removed.has(id)));
	if (remaining.size !== selected.size) selectedNodeIds.set(remaining);
}
