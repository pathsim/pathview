import type { NodeInstance, PortInstance, PortDirection, Connection, SubsystemGraph } from '$lib/nodes/types';
import { nodeRegistry } from '$lib/nodes/registry';
import { getPortLabelConfigs } from '$lib/nodes/uiConfig';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { PORT_COLORS } from '$lib/utils/colors';
import { PORT_NAME, HANDLE_ID } from '$lib/constants/handles';
import { graphAt, nodeOwner, updateGraphAt, updateItem } from './state';
import type { IntrospectedPorts } from '$lib/toolbox/installer';
import { createPorts } from './helpers';
import { remapConnections } from './remapConnections';

function opposite(direction: PortDirection): PortDirection {
	return direction === 'input' ? 'output' : 'input';
}

function getPortConfig(direction: PortDirection) {
	return {
		portsKey: direction === 'input' ? 'inputs' : 'outputs',
		minKey: direction === 'input' ? 'minInputs' : 'minOutputs',
		policyKey: direction === 'input' ? 'inputPolicy' : 'outputPolicy'
	} as const;
}

function portOwner(nodeId: string, direction: PortDirection) {
	const owner = nodeOwner(nodeId);
	if (!owner) return;
	return { ...owner, direction: owner.reversed ? opposite(direction) : direction };
}

/** A connection dropped on a full input can add a variable port and its wire in one edit. */
export function addPort(nodeId: string, direction: PortDirection, wire?: Connection): boolean {
	const owner = portOwner(nodeId, direction);
	if (!owner) return false;
	const { node, path, reversed } = owner;
	const definition = nodeRegistry.get(node.type)?.ports;
	const append = (current: NodeInstance, side: PortDirection) => {
		const { portsKey, policyKey } = getPortConfig(side);
		if (definition && definition[policyKey] !== 'variable') return current;
		const ports = current[portsKey];
		const index = ports.length;
		const def = definition?.[portsKey][index];
		const port: PortInstance = {
			id: HANDLE_ID[side](current.id, index),
			nodeId: current.id,
			name: def?.name || PORT_NAME[side](index),
			direction: side,
			index,
			color: def?.color || PORT_COLORS.default
		};
		return { ...current, [portsKey]: [...ports, port] };
	};

	let updated = append(node, owner.direction);
	if (updated === node) return false;
	if (owner.direction === 'input' && definition?.syncPorts) updated = append(updated, 'output');

	function connect(graph: SubsystemGraph): SubsystemGraph {
		return wire ? { ...graph, connections: [...graph.connections, wire] } : graph;
	}
	if (reversed && updated.graph) updated = { ...updated, graph: connect(updated.graph) };
	updateGraphAt(path, graph => ({
		...(reversed ? graph : connect(graph)),
		nodes: graph.nodes.map(n => n === node ? updated : n)
	}));
	return true;
}

/** A subsystem port and the opposite Interface port are the same endpoint. */
function removePort(nodeId: string, direction: PortDirection): boolean {
	const owner = portOwner(nodeId, direction);
	if (!owner) return false;
	const { node, path } = owner;
	const definition = nodeRegistry.get(node.type)?.ports;
	const { portsKey, minKey, policyKey } = getPortConfig(owner.direction);
	if (definition && definition[policyKey] !== 'variable') return false;
	if (node[portsKey].length <= (definition?.[minKey] ?? 1)) return false;

	const updated = { ...node, [portsKey]: node[portsKey].slice(0, -1) };
	if (owner.direction === 'input' && definition?.syncPorts && node.outputs.length > definition.minOutputs) {
		updated.outputs = node.outputs.slice(0, -1);
	}

	const prune = (connections: Connection[], id: string, inputs: number, outputs: number) =>
		remapConnections(connections, c => {
			if (c.targetNodeId === id && c.targetPortIndex >= inputs) return null;
			if (c.sourceNodeId === id && c.sourcePortIndex >= outputs) return null;
			return c;
		});

	const inner = node.graph;
	const iface = inner?.nodes.find(n => n.type === NODE_TYPES.INTERFACE);
	if (inner && iface) {
		updated.graph = {
			...inner,
			connections: prune(inner.connections, iface.id, updated.outputs.length, updated.inputs.length)
		};
	}
	updateGraphAt(path, graph => ({
		...graph,
		nodes: graph.nodes.map(n => n === node ? updated : n),
		connections: prune(graph.connections, node.id, updated.inputs.length, updated.outputs.length)
	}));
	return true;
}

/**
 * Set the derived ports of a node (see the 'derived' port policy) from the
 * ports its pathsim block reports. A port keeps the display name and color of
 * the port it had with the same key, or at the same index for a port saved
 * without key. Connections follow their port to its new index, connections to
 * ports the block no longer has are removed, also from a running simulation.
 *
 * @param path - Subsystem path of the level the node is at, it need not be shown
 */
export function setDerivedPorts(path: string[], nodeId: string, ports: IntrospectedPorts): void {
	const level = graphAt(path);
	const node = level.nodes.find((n) => n.id === nodeId);
	if (!node) return;

	/** Index of the old port among the new ports, null if it is gone */
	const matches = (old: PortInstance[], next: PortInstance[]) =>
		old.map((port, index) => {
			const i = port.key !== undefined ? next.findIndex((p) => p.key === port.key) : index < next.length ? index : -1;
			return i < 0 ? null : i;
		});

	const derive = (direction: PortDirection) => {
		const config = getPortConfig(direction);
		const labels = (direction === 'input' ? ports.inputs : ports.outputs) ?? [];
		const buses = (direction === 'input' ? ports.inputBuses : ports.outputBuses) ?? {};
		const old = node[config.portsKey] as PortInstance[];
		const next = createPorts(nodeId, direction, labels.map((label) => ({ name: label, key: label, bus: buses[label] })));
		const index = matches(old, next);
		index.forEach((i, j) => {
			if (i !== null) next[i] = { ...next[i], name: old[j].name, color: old[j].color };
		});
		return { ports: next, index };
	};
	const inputs = derive('input');
	const outputs = derive('output');

	/** A connection with the new port indices of the node, null if its port is gone */
	const follow = (c: Connection): Connection | null => {
		let result = c;
		if (c.sourceNodeId === nodeId) {
			const i = outputs.index[c.sourcePortIndex];
			if (i == null) return null;
			result = { ...result, sourcePortIndex: i };
		}
		if (c.targetNodeId === nodeId) {
			const i = inputs.index[c.targetPortIndex];
			if (i == null) return null;
			result = { ...result, targetPortIndex: i };
		}
		return result;
	};
	updateGraphAt(path, graph => ({
		...graph,
		nodes: graph.nodes.map(n => n.id === nodeId ? { ...n, inputs: inputs.ports, outputs: outputs.ports } : n),
		connections: remapConnections(graph.connections, follow)
	}));
}

// ==================== PUBLIC API ====================

/**
 * Add an input port to a node
 * For Interface, adds an output to parent Subsystem
 */
export function addInputPort(nodeId: string): boolean {
	return addPort(nodeId, 'input');
}

/**
 * Add an output port to a node
 * For Interface, adds an input to parent Subsystem
 */
export function addOutputPort(nodeId: string): boolean {
	return addPort(nodeId, 'output');
}

/**
 * Remove the last input port from a node
 * For Interface, removes an output from parent Subsystem
 */
export function removeInputPort(nodeId: string): boolean {
	return removePort(nodeId, 'input');
}

/**
 * Remove the last output port from a node
 * For Interface, removes an input from parent Subsystem
 */
export function removeOutputPort(nodeId: string): boolean {
	return removePort(nodeId, 'output');
}

/**
 * Parse a Python list string into an array of strings
 * Handles: ["a", "b"], ['a', 'b'], None, empty string
 */
function parsePythonList(value: unknown): string[] | null {
	if (value === null || value === undefined || value === 'None' || value === '') {
		return null;
	}

	const str = String(value).trim();
	if (!str.startsWith('[') || !str.endsWith(']')) {
		return null;
	}

	try {
		// Replace Python single quotes with double quotes for JSON parsing
		const jsonStr = str.replace(/'/g, '"');
		const parsed = JSON.parse(jsonStr);
		if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) {
			return parsed;
		}
	} catch {
		// Not valid JSON/Python list
	}

	return null;
}

/** Synchronize label-driven ports both on load and on parameter edits. */
export function applyPortLabelSync(node: NodeInstance): NodeInstance {
	let result = node;
	for (const config of getPortLabelConfigs(node.type)) {
		const portsKey = config.direction === 'input' ? 'inputs' : 'outputs';
		const defaultName = config.direction === 'input' ? 'in' : 'out';
		const labels = (config.parser ?? parsePythonList)(result.params?.[config.param]);
		if (!labels) continue;

		const currentPorts = result[portsKey] as PortInstance[];
		const newPorts = currentPorts.map((port, index) => {
			const name = index < labels.length ? labels[index] : `${defaultName} ${index}`;
			return port.name === name ? port : { ...port, name };
		});
		const changed = newPorts.some((p, i) => p.name !== currentPorts[i].name);
		if (changed) {
			result = { ...result, [portsKey]: newPorts };
		}
	}
	return result;
}

export function updateNodePortName(
	nodeId: string,
	direction: PortDirection,
	index: number,
	name: string
): void {
	const owner = portOwner(nodeId, direction);
	if (!owner) return;
	const { portsKey } = getPortConfig(owner.direction);
	updateItem('nodes', owner.node.id, node => {
		const ports = node[portsKey];
		if (!ports[index] || ports[index].name === name) return node;
		return { ...node, [portsKey]: ports.map((port, i) => i === index ? { ...port, name } : port) };
	}, owner.path);
}
