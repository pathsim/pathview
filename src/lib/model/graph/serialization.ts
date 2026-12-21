/**
 * Graph store - Serialization (toJSON, fromJSON, clear)
 */

import { get } from 'svelte/store';
import type { NodeInstance, SubsystemGraph } from '$lib/types/nodes';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { applyPortLabelSync } from './ports';
import { withPortStructure } from '$lib/model/ports';
import { registryVersion } from '$lib/nodes/registry';
import { subsystemsOnPath } from './helpers';
import { rootGraph, currentPath, selectedNodeIds, type SearchableNode } from './state';

export function clear(): void {
	fromJSON({ nodes: [], connections: [] });
}

export function toJSON(): Required<SubsystemGraph> {
	return get(rootGraph);
}

/**
 * Walk a node list (recursing into Subsystem.graph) and apply port-label
 * sync to every label-driven block (Scope, Spectrum, Adder, etc.) so port
 * names match the loaded `labels` / `operations` params. Without this,
 * nodes loaded from disk keep whatever names happened to be saved and
 * only re-sync after the next param edit.
 */
function syncPortLabelsRecursively(nodes: NodeInstance[]): NodeInstance[] {
	return nodes.map((node) => {
		const synced = applyPortLabelSync(node);
		if (synced.graph) {
			return {
				...synced,
				graph: { ...synced.graph, nodes: syncPortLabelsRecursively(synced.graph.nodes) }
			};
		}
		return synced;
	});
}

/**
 * Fill the port structure of nodes whose type registers after they were
 * loaded, such as the blocks of a toolbox that installs after the file is
 * shown (see `loadGraphFile`)
 */
registryVersion.subscribe(() => {
	const graph = get(rootGraph);
	const nodes = graph.nodes.map(withPortStructure);
	if (nodes.some((node, i) => node !== graph.nodes[i])) rootGraph.set({ ...graph, nodes });
});

export function fromJSON(graph: SubsystemGraph, path: string[] = []): void {
	const nodes = syncPortLabelsRecursively(graph.nodes.map(withPortStructure));
	replaceGraph({
		nodes,
		connections: graph.connections,
		annotations: graph.annotations ?? [],
		events: graph.events ?? []
	}, path);
}

/** History already contains normalized ports, including any manual labels. */
export function replaceGraph(snapshot: Required<SubsystemGraph>, path: string[]): void {
	rootGraph.set(snapshot);
	// An undo can remove the subsystem currently being viewed.
	const next = subsystemsOnPath(snapshot.nodes, path).length === path.length ? path : [];
	// Replaying a snapshot at the same level must not reset the routing scene.
	if (next !== get(currentPath)) currentPath.set(next);
	selectedNodeIds.set(new Set());
}

/**
 * Get all nodes with their path information (for global search)
 * Excludes Interface nodes as they're internal to subsystems
 */
export function getAllNodesWithPaths(): SearchableNode[] {
	const results: SearchableNode[] = [];

	const collectNodes = (
		nodes: NodeInstance[],
		path: string[],
		pathNames: string[]
	) => {
		for (const node of nodes) {
			// Skip Interface nodes - they're internal
			if (node.type === NODE_TYPES.INTERFACE) continue;

			results.push({
				node,
				path: [...path],
				pathNames: [...pathNames],
				depth: path.length
			});

			// Recurse into subsystems
			if (node.graph) {
				collectNodes(
					node.graph.nodes,
					[...path, node.id],
					[...pathNames, node.name]
				);
			}
		}
	};

	collectNodes(get(rootGraph).nodes, [], ['Root']);
	return results;
}
