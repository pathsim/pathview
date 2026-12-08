/**
 * Centralized node type identifiers
 * Subsystem and Interface match the PathSim block class names directly.
 * Bus Creator and Bus Selector exist only in the editor and are resolved before code generation.
 */
export const NODE_TYPES = {
	SUBSYSTEM: 'Subsystem',
	INTERFACE: 'Interface',
	BUS_CREATOR: 'BusCreator',
	BUS_SELECTOR: 'BusSelector'
} as const;

export type NodeTypeId = (typeof NODE_TYPES)[keyof typeof NODE_TYPES];

/** Package of the core pathsim blocks in the block library */
export const PATHSIM_PACKAGE = 'pathsim';

/** Library group of the editor-only bus blocks, in the pathsim package whose connections they become */
export const BUS_MODULE = 'buses';

/** Blocks that record data, shown as plots and exported as CSV */
export const RECORDING_TYPES: ReadonlySet<string> = new Set(['Scope', 'Spectrum']);
