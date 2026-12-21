/**
 * Graph store helper utilities
 * Pure functions that don't depend on store state
 */

import type { PortInstance, PortDefinition, NodeInstance, SubsystemGraph, Connection } from '$lib/types/nodes';
import { nodeRegistry } from '$lib/nodes/registry';
import { PORT_COLORS } from '$lib/utils/colors';
import { NODE_TYPES } from '$lib/constants/nodeTypes';

// Import and re-export generateId from utils (canonical location)
import { generateId } from '$lib/stores/utils';
export { generateId };

/**
 * Create port instances from port definitions, with the pathsim key and the
 * carrier channels of the definitions
 */
export function createPorts(
	nodeId: string,
	direction: 'input' | 'output',
	portDefs: Pick<PortDefinition, 'name' | 'color' | 'key' | 'bus'>[]
): PortInstance[] {
	return portDefs.map((def, index) => ({
		id: `${nodeId}-${direction}-${index}`,
		nodeId,
		name: def.name,
		direction,
		index,
		color: def.color || PORT_COLORS.default,
		...(def.key !== undefined ? { key: def.key } : {}),
		...(def.bus ? { bus: def.bus } : {})
	}));
}

/** Stop at the first missing level, so a stale path cannot resolve to a sibling. */
export function subsystemsOnPath(nodes: NodeInstance[], path: string[]): NodeInstance[] {
	const ancestors: NodeInstance[] = [];
	for (const id of path) {
		const node = nodes.find(n => n.id === id && n.type === NODE_TYPES.SUBSYSTEM);
		if (!node?.graph) break;
		ancestors.push(node);
		nodes = node.graph.nodes;
	}
	return ancestors;
}

/**
 * Collect all nodes recursively from a subsystem hierarchy
 */
export function collectAllNodes(nodes: NodeInstance[]): NodeInstance[] {
	const result: NodeInstance[] = [];

	function collect(nodeList: NodeInstance[]) {
		for (const node of nodeList) {
			result.push(node);
			if (node.type === NODE_TYPES.SUBSYSTEM && node.graph) {
				collect(node.graph.nodes);
			}
		}
	}

	collect(nodes);
	return result;
}

/**
 * Collect all connections recursively, including those in subsystems
 */
export function collectAllConnections(
	rootConnections: Connection[],
	rootNodes: NodeInstance[]
): { connection: Connection; subsystemId?: string }[] {
	const result: { connection: Connection; subsystemId?: string }[] = [];

	// Add root connections
	for (const conn of rootConnections) {
		result.push({ connection: conn });
	}

	// Recursively collect from subsystems
	function collectFromNodes(nodes: NodeInstance[]) {
		for (const node of nodes) {
			if (node.type === NODE_TYPES.SUBSYSTEM && node.graph) {
				for (const conn of node.graph.connections) {
					result.push({ connection: conn, subsystemId: node.id });
				}
				collectFromNodes(node.graph.nodes);
			}
		}
	}

	collectFromNodes(rootNodes);
	return result;
}

/**
 * Check if a node is of type Subsystem
 */
export function isSubsystemNode(node: NodeInstance): boolean {
	return node.type === NODE_TYPES.SUBSYSTEM;
}

/**
 * Check if a node is of type Interface
 */
export function isInterfaceNode(node: NodeInstance): boolean {
	return node.type === NODE_TYPES.INTERFACE;
}

/**
 * Find the parent Subsystem that contains a given Interface node
 */
export function findParentSubsystem(nodes: NodeInstance[], interfaceId: string): NodeInstance | null {
	for (const node of nodes) {
		if (node.type === NODE_TYPES.SUBSYSTEM && node.graph) {
			// Check if this subsystem contains the interface
			const hasInterface = node.graph.nodes.some(n => n.id === interfaceId);
			if (hasInterface) {
				return node;
			}
			// Recursively check nested subsystems
			const found = findParentSubsystem(node.graph.nodes, interfaceId);
			if (found) return found;
		}
	}
	return null;
}

/** Cloning an entire selection remaps both ends of each wire together. */
export function regenerateGraphIds(graph: SubsystemGraph): SubsystemGraph {
	const ids = new Map<string, string>();
	const nodes = graph.nodes.map(node => {
		const clone = cloneNodeForPaste(node, node.position);
		ids.set(node.id, clone.id);
		return clone;
	});
	const connections = graph.connections.map(wire => ({
		...wire,
		id: generateId(),
		sourceNodeId: ids.get(wire.sourceNodeId) ?? wire.sourceNodeId,
		targetNodeId: ids.get(wire.targetNodeId) ?? wire.targetNodeId,
		waypoints: wire.waypoints?.map(point => ({ ...point, id: generateId() }))
	}));
	return {
		nodes, connections,
		events: graph.events?.map(event => ({ ...event, id: generateId() })),
		annotations: graph.annotations?.map(note => ({ ...note, id: generateId() }))
	};
}

export function cloneNodeForPaste(node: NodeInstance, position: NodeInstance['position']): NodeInstance {
	const id = generateId();
	return {
		...node, id, position: { ...position },
		inputs: node.inputs.map((p, i) => ({ ...p, id: `${id}-input-${i}`, nodeId: id })),
		outputs: node.outputs.map((p, i) => ({ ...p, id: `${id}-output-${i}`, nodeId: id })),
		...(node.graph && { graph: regenerateGraphIds(node.graph) })
	};
}

/** Report missing types in the complete hierarchy, once per type. */
export function validateNodeTypes(nodes: NodeInstance[]): string[] {
	const missing = new Set<string>();
	for (const { type } of collectAllNodes(nodes)) {
		if (type !== NODE_TYPES.SUBSYSTEM && type !== NODE_TYPES.INTERFACE && !nodeRegistry.has(type)) {
			missing.add(type);
		}
	}
	return [...missing];
}
