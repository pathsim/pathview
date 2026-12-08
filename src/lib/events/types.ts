/**
 * Event type definitions
 *
 * Re-exports types from centralized location for backwards compatibility.
 * New code should import from '$lib/types' directly.
 */

export type {
	EventParamType,
	EventParamDefinition,
	EventTypeDefinition,
	ExtractedEvent,
	EventInstance
} from '$lib/types/events';
