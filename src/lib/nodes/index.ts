/**
 * Node module entry point
 * Re-exports all node-related functionality and initializes node definitions
 */

// Re-export types
export * from './types';

// Re-export registry (initializes blocks from generated data on import)
export { nodeRegistry, registryVersion } from './registry';

// Re-export node color
export { nodeColor } from './color';

// Re-export defineNode helper
export { defineNode } from './defineNode';

// Re-export generated block data for external use
export { extractedBlocks } from './generated/blocks';

// Re-export the library tree
export { buildLibrary, type LibraryPackage, type LibraryGroup } from './library';

// Register subsystem nodes after main registry is initialized
import { registerSubsystemNodes } from './subsystem';
registerSubsystemNodes();

// Re-export subsystem definitions
export { SubsystemDefinition, InterfaceDefinition } from './subsystem';

// Register editor-only bus blocks
import { registerBusNodes } from './buses';
registerBusNodes();

export { BusCreatorDefinition, BusSelectorDefinition } from './buses';
