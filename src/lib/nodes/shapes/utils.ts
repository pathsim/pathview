/**
 * Shape utility functions
 * Uses the shape registry for data-driven shape handling
 */

import type { NodeTypeDefinition, NodeInstance } from '$lib/types';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import { getShape } from './registry';

/**
 * Shape of a node type: its explicit shape, else a pill for sources and sinks,
 * the blocks without inputs or without outputs, the mixed shape for the other
 * blocks with internal events, such as discrete blocks, and a rectangle
 * otherwise
 */
function shapeOf(typeDef: NodeTypeDefinition): string {
	if (typeDef.shape) return typeDef.shape;
	const { inputs, outputs } = typeDef.ports;
	if (inputs.length === 0 || outputs.length === 0) return 'pill';
	return typeDef.hasEvents ? 'mixed' : 'rect';
}

/**
 * Get CSS class for a node based on its type definition
 */
export function getShapeCssClass(typeDef: NodeTypeDefinition): string {
	return getShape(shapeOf(typeDef))?.cssClass || 'shape-default';
}

/**
 * Check if a node type is a subsystem
 */
export function isSubsystem(node: NodeInstance | NodeTypeDefinition): boolean {
	const type = 'type' in node ? node.type : (node as NodeTypeDefinition).type;
	return type === NODE_TYPES.SUBSYSTEM;
}

/**
 * Check if a node type is an interface
 */
export function isInterface(node: NodeInstance | NodeTypeDefinition): boolean {
	const type = 'type' in node ? node.type : (node as NodeTypeDefinition).type;
	return type === NODE_TYPES.INTERFACE;
}
