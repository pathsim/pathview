import { get } from 'svelte/store';
import type { Connection, Waypoint } from '$lib/types/nodes';
import { currentNodes, currentConnections, currentPath, rootGraph, updateCurrentGraph } from './state';
import { collectAllConnections, generateId } from './helpers';
import { queueAddConnection } from '$lib/pyodide/mutationQueue';
import { nodeRegistry } from '$lib/nodes/registry';
import { analyzeBuses, busWiringProblem, containsBuses } from '$lib/bus/expand';
import { addPort } from './ports';
import { remapConnections } from './remapConnections';

/** Validate the final destination before extending any variable ports. */
export function addConnection(
	sourceNodeId: string,
	sourcePortIndex: number,
	targetNodeId: string,
	targetPortIndex: number
): Connection | null {
	const nodes = get(currentNodes);
	const source = nodes.get(sourceNodeId);
	const target = nodes.get(targetNodeId);
	if (!source || !target || !Number.isInteger(sourcePortIndex) || !Number.isInteger(targetPortIndex)) return null;
	if (!source.outputs[sourcePortIndex] || !target.inputs[targetPortIndex]) return null;

	const occupied = new Set(get(currentConnections)
		.filter(c => c.targetNodeId === targetNodeId)
		.map(c => c.targetPortIndex));
	if (occupied.has(targetPortIndex)) {
		targetPortIndex = target.inputs.findIndex((_, i) => !occupied.has(i));
		if (targetPortIndex === -1) {
			if (nodeRegistry.get(target.type)?.ports.inputPolicy !== 'variable') return null;
			targetPortIndex = target.inputs.length;
		}
	}

	const root = get(rootGraph);
	if (containsBuses(root.nodes)) {
		const analysis = analyzeBuses(root.nodes, root.connections);
		const level = analysis.levelAt(get(currentPath));
		if (!level || busWiringProblem(analysis, level, sourceNodeId, sourcePortIndex, targetNodeId, targetPortIndex)) {
			return null;
		}
	}

	const wire = { id: generateId(), sourceNodeId, sourcePortIndex, targetNodeId, targetPortIndex };
	if (targetPortIndex === target.inputs.length) {
		if (!addPort(targetNodeId, 'input', wire)) return null;
	} else {
		updateCurrentGraph(graph => ({ ...graph, connections: [...graph.connections, wire] }));
	}
	queueAddConnection(wire, source, target);
	return wire;
}

function editConnection(id: string, edit: (c: Connection) => Connection | null): void {
	updateCurrentGraph(graph => {
		const connections = remapConnections(graph.connections, c => c.id === id ? edit(c) : c);
		return graph.connections === connections ? graph : { ...graph, connections };
	});
}

export function removeConnection(id: string): void {
	editConnection(id, () => null);
}

export function getAllConnections(): { connection: Connection; subsystemId?: string }[] {
	const { connections, nodes } = get(rootGraph);
	return collectAllConnections(connections, nodes);
}

export function updateConnectionWaypoints(id: string, waypoints: Waypoint[]): void {
	editConnection(id, c => {
		if (waypoints.length) return { ...c, waypoints };
		if (!c.waypoints?.length) return c;
		const next = { ...c };
		delete next.waypoints;
		return next;
	});
}

export function updateConnectionLabel(id: string, label: string): void {
	const text = label.trim();
	editConnection(id, c => {
		if ((c.label ?? '') === text) return c;
		const next = { ...c };
		if (text) next.label = text;
		else delete next.label;
		return next;
	});
}
