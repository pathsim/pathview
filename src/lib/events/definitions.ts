/**
 * PathSim event type definitions, from the events extracted at build time
 * (scripts/extract.py), placed in the event library like the blocks
 */

import type { EventTypeDefinition } from './types';
import { extractedEvents } from './generated/events';
import { libraryModule } from '$lib/library/tree';
import { PATHSIM_PACKAGE } from '$lib/constants/nodeTypes';

export const eventDefinitions: EventTypeDefinition[] = extractedEvents.map(({ module, importPath, icon, ...event }) => ({
	...event,
	package: PATHSIM_PACKAGE,
	module: libraryModule(module, importPath),
	...(icon ? { icon } : {})
}));
