/**
 * Core type definitions for PathView events
 */

import type { Position } from './common';

/** Parameter type for events (subset of node params + callable) */
export type EventParamType = 'number' | 'string' | 'callable' | 'array';

/** Parameter definition for an event type */
export interface EventParamDefinition {
	name: string;
	type: EventParamType;
	default: unknown;
	description?: string;
	required?: boolean;
}

/** Event type definition (static metadata - like Python class) */
export interface EventTypeDefinition {
	type: string; // Unique type ID: 'pathsim.events.ZeroCrossing'
	name: string; // Display name: 'ZeroCrossing'
	/** Top level of the event library: the Python package ('pathsim' or a toolbox name) */
	package: string;
	/** Module or subpackage of the package that defines the event ('zerocrossing'), '' at the package root */
	module: string;
	description: string;

	// Parameter definitions
	params: EventParamDefinition[];

	// PathSim event class name for export
	eventClass: string;

	// Pre-converted HTML docstring (for documentation display)
	docstringHtml?: string;

	// SVG icon from the event class, `Event.icon()` in pathsim and toolboxes
	icon?: string;
}

/** Event type as extracted at build time: the defining module (`cls.__module__`) and the import path of its package instead of the place in the library */
export type ExtractedEvent = Omit<EventTypeDefinition, 'package' | 'module' | 'icon'> & {
	module: string;
	importPath: string;
	icon: string | null;
};

/** Event instance (runtime - like Python object) */
export interface EventInstance {
	id: string; // Unique instance ID
	type: string; // Reference to EventTypeDefinition.type
	name: string; // User-defined name (e.g., 'bounce_event')

	// Position on canvas
	position: Position;

	// Parameter values (user-provided Python expressions)
	params: Record<string, unknown>;

	// Optional color override
	color?: string;

	// Index signature for SvelteFlow compatibility
	[key: string]: unknown;
}
