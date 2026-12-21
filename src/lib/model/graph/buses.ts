import { get } from 'svelte/store';
import type { NodeInstance } from '$lib/types/nodes';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { selectedSignals } from '$lib/bus/expand';
import { createPorts } from './helpers';
import { currentNodes, currentPath, updateCurrentGraph, updateGraphAt } from './state';
import { remapConnections } from './remapConnections';

/**
 * Set the picked signals of Bus Selector outputs anywhere in the model, e.g. to
 * follow a renamed signal. Outputs are named after their signal and keep their wires.
 */
export function setSelectorSignalsAt(
	changes: { path: string[]; selectorId: string; output: number; signal: string }[]
): void {
	const byLevel = new Map<string, typeof changes>();
	for (const change of changes) {
		const key = change.path.join('/');
		byLevel.set(key, [...(byLevel.get(key) ?? []), change]);
	}

	for (const group of byLevel.values()) {
		const update = (node: NodeInstance): NodeInstance => {
			const own = group.filter((c) => c.selectorId === node.id);
			if (own.length === 0) return node;
			const signals = [...selectedSignals(node)];
			const outputs = [...node.outputs];
			for (const change of own) {
				signals[change.output] = change.signal;
				if (outputs[change.output]) outputs[change.output] = { ...outputs[change.output], name: change.signal };
			}
			return { ...node, params: { ...node.params, signals }, outputs };
		};

		updateGraphAt(group[0].path, graph => ({ ...graph, nodes: graph.nodes.map(update) }));
	}
}

/**
 * Set the signal one Bus Selector output picks. The output keeps its wires.
 * A signal another output already picks is ignored.
 */
export function setSelectorSignal(nodeId: string, index: number, signal: string): void {
	const node = get(currentNodes).get(nodeId);
	if (!node || node.type !== NODE_TYPES.BUS_SELECTOR) return;
	const signals = selectedSignals(node);
	const path = signal.trim();
	if (!path || index < 0 || index >= signals.length || signals[index] === path || signals.includes(path)) return;

	setSelectorSignalsAt([{ path: get(currentPath), selectorId: nodeId, output: index, signal: path }]);
}

/** Reordered Bus Selector outputs keep the wires of their selected signals. */
export function setSelectedSignals(nodeId: string, signals: string[]): void {
	const node = get(currentNodes).get(nodeId);
	if (!node || node.type !== NODE_TYPES.BUS_SELECTOR) return;

	const previous = selectedSignals(node);
	const nextIndex = new Map(signals.map((signal, i) => [signal, i]));
	const outputs = createPorts(nodeId, 'output', signals.map(name => ({ name })));
	updateCurrentGraph(graph => ({
		...graph,
		nodes: graph.nodes.map(n => n.id === nodeId ? { ...n, params: { ...n.params, signals }, outputs } : n),
		connections: remapConnections(graph.connections, c => {
			if (c.sourceNodeId !== nodeId) return c;
			const port = nextIndex.get(previous[c.sourcePortIndex]);
			if (port === undefined) return null;
			return port === c.sourcePortIndex ? c : { ...c, sourcePortIndex: port };
		})
	}));
}
