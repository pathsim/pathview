/**
 * Python/Pyodide related constants
 *
 * Note: PYODIDE_VERSION and PYODIDE_CDN_URL are now in dependencies.ts (generated)
 */

/**
 * Code section headers used in generated Python code
 */
export const CODE_SECTIONS = {
	IMPORTS: '# IMPORTS',
	CODE_CONTEXT: '# CODE CONTEXT',
	USER_DEFINED_CODE: '# USER-DEFINED CODE',
	BLOCKS: '# BLOCKS',
	NODE_ID_MAPPING: '# NODE ID MAPPING (for data extraction)',
	NODE_NAME_MAPPING: '# NODE NAME MAPPING',
	CONNECTIONS: '# CONNECTIONS',
	EVENTS: '# EVENTS',
	SIMULATION: '# SIMULATION',
	RUN: '# RUN',
	MAIN: '# MAIN'
} as const;

/**
 * Packages of the block library hidden when running on the Pyodide (in-browser)
 * backend, configurable per distribution via `VITE_PYODIDE_HIDDEN_PACKAGES`
 * (comma-separated, as the package names appear in the library). Empty by
 * default. Use this for packages whose blocks can't work in the browser sandbox
 * (e.g. `pathsim-fmi`, whose blocks drive an external .fmu through a native
 * runtime) so they're only offered on a native backend.
 */
export const PYODIDE_HIDDEN_PACKAGES: string[] = (
	(import.meta.env.VITE_PYODIDE_HIDDEN_PACKAGES as string | undefined) ?? ''
)
	.split(',')
	.map((c) => c.trim())
	.filter(Boolean);

/**
 * Timeout constants for Pyodide operations (in milliseconds)
 */
export const TIMEOUTS = {
	SIMULATION: 300000, // 5 minutes
	INIT: 120000, // 2 minutes
	VALIDATION: 30000 // 30 seconds
} as const;
