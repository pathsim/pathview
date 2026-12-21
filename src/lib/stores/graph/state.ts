import { writable, derived, readable, get, type Readable } from 'svelte/store';
import type { Connection, NodeInstance, SubsystemGraph } from '$lib/nodes/types';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { createPorts, subsystemsOnPath } from './helpers';

/**
 * Node with path information for global search
 */
export interface SearchableNode {
	node: NodeInstance;
	path: string[];        // Subsystem IDs: [] = root, ['sub1'] = inside sub1
	pathNames: string[];   // Display names: ['Root'] or ['Root', 'SubsystemA']
	depth: number;         // 0 = root level
}

/** All edits replace the root snapshot. Only the ancestors of a changed level are copied. */
export const rootGraph = writable<Required<SubsystemGraph>>({
	nodes: [], connections: [], annotations: [], events: []
});

/** Navigation path: [] = root, ['sub1'] = inside sub1, ['sub1', 'sub2'] = nested */
export const currentPath = writable<string[]>([]);

/** Selected node IDs (within current context) */
export const selectedNodeIds = writable<Set<string>>(new Set());

const emptyGraph: SubsystemGraph = { nodes: [], connections: [] };

function levelAt(root: SubsystemGraph, path: string[]) {
	const ancestors = subsystemsOnPath(root.nodes, path);
	const owner = ancestors.length === path.length ? ancestors.at(-1) : undefined;
	return { owner, graph: path.length ? owner?.graph ?? emptyGraph : root };
}

/** The stored graph has no derived Interface properties. */
export function graphAt(path: string[]): SubsystemGraph {
	return levelAt(get(rootGraph), path).graph;
}

type GraphEdit = (graph: SubsystemGraph) => SubsystemGraph;

function editLevel(graph: SubsystemGraph, path: string[], edit: GraphEdit): SubsystemGraph {
	if (!path.length) return edit(graph);
	const index = graph.nodes.findIndex(n => n.id === path[0] && n.type === NODE_TYPES.SUBSYSTEM);
	const owner = graph.nodes[index];
	if (!owner?.graph) return graph;
	const child = editLevel(owner.graph, path.slice(1), edit);
	if (child === owner.graph) return graph;
	const nodes = graph.nodes.slice();
	nodes[index] = { ...owner, graph: child };
	return { ...graph, nodes };
}

export function updateGraphAt(path: string[], edit: GraphEdit): void {
	const root = get(rootGraph);
	const next = editLevel(root, path, edit);
	if (next !== root) {
		rootGraph.set({ ...next, annotations: next.annotations ?? [], events: next.events ?? [] });
	}
}

export function updateCurrentGraph(edit: GraphEdit): void {
	updateGraphAt(get(currentPath), edit);
}

type ItemList = 'nodes' | 'annotations' | 'events';
type Item<K extends ItemList> = Required<SubsystemGraph>[K][number];

export function updateItem<K extends ItemList>(
	kind: K,
	id: string,
	transform: (item: Item<K>) => Item<K>,
	path = get(currentPath)
): void {
	updateGraphAt(path, graph => {
		const items: Item<K>[] | undefined = graph[kind];
		if (!items) return graph;
		const index = items.findIndex(item => item.id === id);
		if (index < 0) return graph;
		const item = transform(items[index]);
		if (item === items[index]) return graph;
		const next = items.slice();
		next[index] = item;
		return { ...graph, [kind]: next };
	});
}

export function removeItem(
	kind: ItemList,
	id: string,
	updateConnections?: (connections: Connection[]) => Connection[]
): void {
	updateCurrentGraph(graph => {
		const items = graph[kind];
		if (!items?.some(item => item.id === id)) return graph;
		return {
			...graph,
			[kind]: items.filter(item => item.id !== id),
			connections: updateConnections ? updateConnections(graph.connections) : graph.connections
		};
	});
	const selected = get(selectedNodeIds);
	if (selected.has(id)) {
		const next = new Set(selected);
		next.delete(id);
		selectedNodeIds.set(next);
	}
}

/** An Interface shares its name, color and reversed ports with its owning Subsystem. */
export function nodeOwner(id: string) {
	const path = get(currentPath);
	const { graph, owner } = levelAt(get(rootGraph), path);
	const node = graph.nodes.find(n => n.id === id);
	if (!node) return;
	if (node.type === NODE_TYPES.INTERFACE && owner) {
		return { node: owner, path: path.slice(0, -1), reversed: true };
	}
	return { node, path, reversed: false };
}

/** Wrap a store so subscribers are notified only when the value identity changes */
function distinct<T>(store: Readable<T>, same = (a: T, b: T) => a === b): Readable<T> {
	return readable<T>(undefined as T, (set) => {
		let hasValue = false;
		let last: T;
		return store.subscribe((value) => {
			if (hasValue && same(value, last)) return;
			hasValue = true;
			last = value;
			set(value);
		});
	});
}

function byId<T extends { id: string }>(items: T[] = []): Map<string, T> {
	return new Map(items.map(item => [item.id, item]));
}

const level = derived([rootGraph, currentPath], ([root, path]) => levelAt(root, path));

// Edits to wires, events and annotations leave the node index intact.
const nodeLevel = distinct(level, (a, b) =>
	a.graph.nodes === b.graph.nodes &&
	a.owner?.name === b.owner?.name && a.owner?.color === b.owner?.color &&
	a.owner?.inputs === b.owner?.inputs && a.owner?.outputs === b.owner?.outputs
);

export const currentNodes = derived(nodeLevel, ({ graph, owner }) => {
	const nodes = byId(graph.nodes);
	if (owner) {
		for (const node of graph.nodes) {
			if (node.type !== NODE_TYPES.INTERFACE) continue;
			nodes.set(node.id, {
				...node,
				name: owner.name,
				color: owner.color,
				outputs: createPorts(node.id, 'output', owner.inputs),
				inputs: createPorts(node.id, 'input', owner.outputs)
			});
		}
	}
	return nodes;
});

export const currentConnections = distinct(derived(level, ({ graph }) => graph.connections));
export const currentAnnotations = derived(distinct(derived(level, ({ graph }) => graph.annotations)), annotations => byId(annotations));
export const currentEvents = derived(distinct(derived(level, ({ graph }) => graph.events)), events => byId(events));

/** Nodes as array */
export const nodesArray = derived(currentNodes, ($nodes) => Array.from($nodes.values()));

/** Selected nodes */
export const selectedNodes = derived([currentNodes, selectedNodeIds], ([$nodes, $selectedIds]) =>
	Array.from($selectedIds)
		.map((id) => $nodes.get(id))
		.filter((n): n is NodeInstance => n !== undefined)
);

const rootNodes = distinct(derived(rootGraph, graph => graph.nodes));

export const breadcrumbs = derived([rootNodes, currentPath], ([nodes, path]) => [
	{ id: '', name: 'Root' },
	...subsystemsOnPath(nodes, path).map(({ id, name }) => ({ id, name }))
]);

/** A subsystem entry in the navigation tree */
export interface SubsystemTreeNode {
	id: string;
	name: string;
	color?: string;
	path: string[];        // Absolute path from root to this subsystem
	children: SubsystemTreeNode[];
}

function buildSubsystemTree(
	nodes: Iterable<NodeInstance>,
	parentPath: string[]
): SubsystemTreeNode[] {
	const result: SubsystemTreeNode[] = [];
	for (const node of nodes) {
		if (node.type !== NODE_TYPES.SUBSYSTEM) continue;
		const path = [...parentPath, node.id];
		const childNodes = node.graph?.nodes ?? [];
		result.push({
			id: node.id,
			name: node.name,
			color: node.color,
			path,
			children: buildSubsystemTree(childNodes, path)
		});
	}
	// Stable alphabetical order so the tree doesn't reshuffle on rename
	result.sort((a, b) => a.name.localeCompare(b.name));
	return result;
}

/** Recursive subsystem hierarchy for the navigation tree panel */
export const subsystemTree = derived(rootNodes, ($rootNodes) =>
	buildSubsystemTree($rootNodes, [])
);
