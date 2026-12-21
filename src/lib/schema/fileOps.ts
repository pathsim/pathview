/**
 * File operations for saving and loading graph files
 *
 * This is the single source of truth for all file import/export operations.
 * Supports: .blk (block), .sub (subsystem), .pvm (model), .json (legacy model)
 */

import { tick } from 'svelte';
import { writable, get } from 'svelte/store';
import type { NodeInstance, Connection, SimulationSettings, GraphFile, SolverType } from '$lib/nodes/types';
import { GRAPH_FILE_VERSION, INITIAL_SIMULATION_SETTINGS } from '$lib/nodes/types';
import { withPortStructure } from '$lib/nodes/ports';
import type { ComponentFile, ComponentType, BlockContent, SubsystemContent } from '$lib/types/component';
import type { Position } from '$lib/types';
import { ALL_COMPONENT_EXTENSIONS, COMPONENT_VERSION } from '$lib/types/component';
import { cleanNodeForExport } from './cleanParams';
import { migrateGraphFile } from './migrate';
import { graphStore, cloneNodeForPaste } from '$lib/stores/graph';
import { model, hasModelContent } from '$lib/stores/model';
import { settingsStore } from '$lib/stores/settings';
import { codeContextStore } from '$lib/stores/codeContext';
import { consoleStore } from '$lib/stores/console';
import { historyStore } from '$lib/stores/history';
import { simulationState, resetSimulation } from '$lib/pyodide/bridge';
import {
	collectRequiredToolboxes,
	findMissingRequirements,
	installAndRegisterToolbox
} from '$lib/toolbox';
import { getCachedPathsimVersion } from '$lib/toolbox/pathsimVersion';
import type { ToolboxRequirement } from '$lib/types/schema';
import { requestAssemblyAnimation } from '$lib/animation/assemblyAnimation';
import { downloadJson } from '$lib/utils/download';
import { confirmationStore } from '$lib/ui/confirmation';
import { nodeRegistry } from '$lib/nodes';
import { NODE_TYPES } from '$lib/constants/nodeTypes';
import {
	AUTOSAVE_KEY,
	LAST_FILE_KEY,
	kvDelete,
	kvGet,
	hasFileSystemAccess,
	kvSet,
	recentIdFor,
	recentsAdd,
	recentsList,
	recentsRemove,
	type RecentFile
} from './handleStore';

const LEGACY_STORAGE_KEY = 'pathview_autosave';
const FILE_EXTENSION = '.pvm';
const LEGACY_EXTENSION = '.json';

// Debounce timer for immediate autosave
let autosaveDebounceTimer: ReturnType<typeof setTimeout> | null = null;

// Current file handle for Save functionality (File System Access API)
let currentFileHandle: FileSystemFileHandle | null = null;

// Current file name as a reactive store
const currentFileNameStore = writable<string | null>(null);

/**
 * Current file name store (for reactive UI updates)
 */
export const currentFileName = { subscribe: currentFileNameStore.subscribe };

/**
 * Get current file name (for display purposes)
 */
export function getCurrentFileName(): string | null {
	return get(currentFileNameStore);
}

/**
 * Clear current file (e.g., when creating new graph)
 */
export function clearCurrentFile(): void {
	currentFileHandle = null;
	currentFileNameStore.set(null);
	void kvDelete(LAST_FILE_KEY);
}

/**
 * Persist the current file reference (name + handle, when one exists) so a
 * restored session keeps saving to the file the user was working on. Handles
 * are structured-cloneable, so IDB stores them as-is (same mechanism as the
 * recents list); writing resumes after the browser's permission re-prompt.
 */
function persistFileRef(): void {
	const name = getCurrentFileName();
	if (!name && !currentFileHandle) return;
	void kvSet(LAST_FILE_KEY, {
		name,
		handle: currentFileHandle ?? undefined
	}).catch(() => {});
}

/**
 * Restore the persisted file reference after an autosave snapshot was loaded.
 * `fallbackName` (e.g. the snapshot's metadata name) applies when no
 * reference was persisted. No-op when nothing is known.
 */
async function restoreFileRef(fallbackName?: string): Promise<void> {
	try {
		const ref = await kvGet<{ name: string | null; handle?: FileSystemFileHandle }>(LAST_FILE_KEY);
		const name = ref?.name || fallbackName;
		if (ref?.handle && hasFileSystemAccess()) {
			currentFileHandle = ref.handle;
		}
		if (name) currentFileNameStore.set(name);
	} catch {
		if (fallbackName) currentFileNameStore.set(fallbackName);
	}
}

/**
 * Create a GraphFile object from current state
 */
export function createGraphFile(name?: string): GraphFile {
	const { nodes, connections, annotations, events, settings, code } = get(model);

	// Preserve layout parameters and omit empty or obsolete block parameters.
	const cleanedNodes = nodes.map(n => cleanNodeForExport(n));

	// Clean empty strings to null in settings so they round-trip correctly
	// (empty strings are used internally for placeholder display but shouldn't be persisted)
	const cleanedSettings = Object.fromEntries(
		Object.entries(settings).map(([k, v]) => [k, v === '' ? null : v])
	) as SimulationSettings;

	const requiredToolboxes = collectRequiredToolboxes(nodes);
	const pathsimVersion = getCachedPathsimVersion();

	return {
		version: GRAPH_FILE_VERSION,
		metadata: {
			created: new Date().toISOString(),
			modified: new Date().toISOString(),
			name: name || 'Untitled',
			...(pathsimVersion ? { pathsimVersion } : {})
		},
		graph: {
			nodes: cleanedNodes,
			connections,
			annotations
		},
		events,
		codeContext: {
			code
		},
		simulationSettings: cleanedSettings,
		...(requiredToolboxes.length > 0 ? { requiredToolboxes } : {})
	};
}

/**
 * Install missing runtime toolboxes referenced by a file's
 * `requiredToolboxes`. Asks the user once, then installs in order.
 *
 * Best-effort: a failed install logs to console and lets the load proceed.
 * Unknown blocks then render as placeholders.
 */
async function installRequiredToolboxes(reqs: ToolboxRequirement[]): Promise<void> {
	const missing = findMissingRequirements(reqs);
	if (missing.length === 0) return;

	// List missing toolboxes with the version recorded in the file as info —
	// purely transparency so the user knows which version the model was
	// authored against. Install resolves to whatever's latest; if a user
	// needs to pin, they can do it manually in the toolbox manager.
	const list = missing
		.map((r) => `· ${r.displayName}${r.installedVersion ? ` (saved with v${r.installedVersion})` : ''}`)
		.join('\n');
	const ok = await confirmationStore.show({
		title: 'Install required toolboxes?',
		message: `This file uses ${missing.length} toolbox${missing.length === 1 ? '' : 'es'} that ${missing.length === 1 ? 'is' : 'are'} not installed:\n\n${list}\n\nInstall now?`,
		confirmText: 'Install',
		cancelText: 'Skip'
	});
	if (!ok) {
		consoleStore.warn(
			`[toolbox] skipped install of: ${missing.map((r) => r.id).join(', ')}. Affected blocks will render as placeholders.`
		);
		return;
	}

	for (const req of missing) {
		try {
			await installAndRegisterToolbox({
				id: req.id,
				displayName: req.displayName,
				source: req.source,
				importPath: req.importPath || undefined,
				eventsImportPath: req.eventsImportPath
			});
			consoleStore.info(`[toolbox] installed ${req.displayName}`);
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e);
			consoleStore.error(`[toolbox] failed to install ${req.displayName}: ${msg}`);
		}
	}
}

/**
 * Load a GraphFile into the application state
 */
export async function loadGraphFile(
	file: GraphFile,
	options: ImportOptions = {}
): Promise<void> {
	// Migrate old format if needed
	file = migrateGraphFile(file);
	// Validate version
	if (!file.version) {
		throw new Error('Invalid file: missing version');
	}

	// Reset simulation state (stops running simulation, clears results and Python state)
	resetSimulation(); // Fire and forget - synchronous part stops immediately

	// Clear previous state and wait for UI to update
	// This ensures FlowCanvas sees empty state before new data arrives
	graphStore.clear();
	consoleStore.clear();
	await tick();

	// Load graph (including annotations) — happens before toolbox install so
	// the user sees the model immediately. Blocks whose toolbox isn't yet
	// registered render as (missing) placeholders and upgrade themselves
	// reactively via `registryVersion` once `installRequiredToolboxes`
	// (below) completes.
	graphStore.fromJSON({
		nodes: file.graph?.nodes ?? [],
		connections: file.graph?.connections ?? [],
		annotations: file.graph?.annotations,
		events: file.events
	});

	// Load code context
	if (file.codeContext?.code) {
		codeContextStore.setCode(file.codeContext.code);
	} else {
		codeContextStore.clear();
	}

	// Load settings (use initial empty values for missing fields)
	if (file.simulationSettings) {
		const s = file.simulationSettings as unknown as Record<string, unknown>;
		// Use initial empty values as base, preserve what's in the file
		const mergedSettings: SimulationSettings = {
			...INITIAL_SIMULATION_SETTINGS,
			solver: (s.solver as SolverType) ?? INITIAL_SIMULATION_SETTINGS.solver,
			ghostTraces: (s.ghostTraces as number) ?? INITIAL_SIMULATION_SETTINGS.ghostTraces,
			plotResults: (s.plotResults as boolean) ?? INITIAL_SIMULATION_SETTINGS.plotResults,
			adaptive: (s.adaptive as boolean) ?? INITIAL_SIMULATION_SETTINGS.adaptive,
			// Preserve string values as-is (empty strings show placeholders)
			duration: s.duration != null ? String(s.duration) : INITIAL_SIMULATION_SETTINGS.duration,
			dt: s.dt != null ? String(s.dt) : INITIAL_SIMULATION_SETTINGS.dt,
			rtol: s.rtol != null ? String(s.rtol) : INITIAL_SIMULATION_SETTINGS.rtol,
			atol: s.atol != null ? String(s.atol) : INITIAL_SIMULATION_SETTINGS.atol,
			ftol: s.ftol != null ? String(s.ftol) : INITIAL_SIMULATION_SETTINGS.ftol,
			dt_min: s.dt_min != null ? String(s.dt_min) : INITIAL_SIMULATION_SETTINGS.dt_min,
			dt_max: s.dt_max != null ? String(s.dt_max) : INITIAL_SIMULATION_SETTINGS.dt_max
		};
		settingsStore.set(mergedSettings);
	} else {
		settingsStore.reset();
	}

	// Clear undo/redo history - fresh file = fresh history
	historyStore.clear();

	// Trigger assembly animation for loaded graph
	requestAssemblyAnimation();

	// Install runtime toolboxes the file declared as required, then surface
	// any block types that remain unregistered (user skipped install, or file
	// has no requiredToolboxes — old / hand-edited files). In defer mode this
	// runs in the background after `backendReady` resolves, so the graph
	// shows up before Pyodide is even initialised.
	const installAndWarn = () => installModelToolboxes(file.graph?.nodes ?? [], file.requiredToolboxes ?? []);

	if (options.deferToolboxInstall) {
		// The landing preview has no backend. The editor installs on entry.
		if (!options.backendReady) return;
		void (async () => {
			try {
				await options.backendReady;
				await installAndWarn();
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e);
				consoleStore.error(`[toolbox] deferred install failed: ${msg}`);
			}
		})();
	} else {
		await installAndWarn();
	}
}

/**
 * Install required toolboxes for the graph currently in the store, and warn
 * about block types that remain unregistered.
 *
 * Used by the editor when it mounts with a pre-populated graph (SPA
 * navigation from the landing page, whose preview loads files with the
 * toolbox install deferred — no backend runs there).
 */
export async function installToolboxesForCurrentGraph(): Promise<void> {
	const { nodes } = graphStore.toJSON();
	if (nodes.length === 0) return;
	await installModelToolboxes(nodes, collectRequiredToolboxes(nodes));
}

async function installModelToolboxes(nodes: NodeInstance[], requirements: ToolboxRequirement[]): Promise<void> {
	if (requirements.length) await installRequiredToolboxes(requirements);
	const unknownTypes = validateNodeTypes(nodes);
	if (unknownTypes.length > 0) {
		consoleStore.warn(
			`[toolbox] unknown block types in this file: ${unknownTypes.join(', ')}. They will render as placeholders.`
		);
	}
}

/**
 * Save autosave snapshot to IndexedDB. Async because IDB is async; callers
 * fire-and-forget unless they need to chain off completion.
 */
async function autoSave(): Promise<void> {
	try {
		// Keep the working file's name in the snapshot so a restored session
		// suggests it again ('Autosave' only for never-saved graphs).
		const file = createGraphFile(getCurrentFileName() || 'Autosave');
		await kvSet(AUTOSAVE_KEY, file);
	} catch (error) {
		console.warn('Autosave failed:', error);
	}
}

/**
 * Debounced autosave - saves after a short delay to batch rapid changes
 */
function debouncedAutoSave(delayMs: number = 500): void {
	if (autosaveDebounceTimer) {
		clearTimeout(autosaveDebounceTimer);
	}
	autosaveDebounceTimer = setTimeout(() => {
		void autoSave();
		autosaveDebounceTimer = null;
	}, delayMs);
}

/**
 * One-shot migration from the old `localStorage` autosave (key
 * `pathview_autosave`) to IDB. Runs lazily on the first IDB read/check.
 */
async function migrateLegacyAutosave(): Promise<GraphFile | null> {
	try {
		const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as GraphFile;
		if (parsed?.version && parsed?.graph) {
			await kvSet(AUTOSAVE_KEY, parsed);
			localStorage.removeItem(LEGACY_STORAGE_KEY);
			return parsed;
		}
		localStorage.removeItem(LEGACY_STORAGE_KEY);
		return null;
	} catch {
		localStorage.removeItem(LEGACY_STORAGE_KEY);
		return null;
	}
}

export async function readAutoSave(): Promise<GraphFile | null> {
	try {
		const file = await kvGet<GraphFile>(AUTOSAVE_KEY) ?? await migrateLegacyAutosave();
		return file?.version && file.graph && hasModelContent(file) ? file : null;
	} catch (error) {
		consoleStore.warn(`Could not read the previous session: ${error}`);
		return null;
	}
}

export async function restoreAutoSave(file: GraphFile, options: ImportOptions = {}): Promise<void> {
	await loadGraphFile(file, options);
	await restoreFileRef(file.metadata?.name !== 'Autosave' ? file.metadata?.name : undefined);
}

export async function clearAutoSave(): Promise<void> {
	if (autosaveDebounceTimer) clearTimeout(autosaveDebounceTimer);
	autosaveDebounceTimer = null;
	await kvDelete(AUTOSAVE_KEY);
	localStorage.removeItem(LEGACY_STORAGE_KEY);
}

/**
 * Save graph to current file, or prompt if no current file
 */
export async function saveFile(): Promise<boolean> {
	// If we have a file handle, save directly to it
	if (currentFileHandle && hasFileSystemAccess()) {
		try {
			const file = createGraphFile(getCurrentFileName() || undefined);
			const json = JSON.stringify(file, null, 2);
			const writable = await currentFileHandle.createWritable();
			await writable.write(json);
			await writable.close();
			void rememberRecent(currentFileHandle);
			return true;
		} catch (error) {
			// User may have revoked permission, fall through to Save As
			console.warn('Failed to save to current file:', error);
		}
	}

	// No current file or save failed, prompt for new file
	return saveAsFile();
}

/**
 * Save graph to a new file (always prompts)
 */
export async function saveAsFile(): Promise<boolean> {
	const suggestedName = (getCurrentFileName() || 'pathview_graph') + FILE_EXTENSION;

	if (hasFileSystemAccess()) {
		try {
			const handle = await (window as any).showSaveFilePicker({
				suggestedName,
				types: [{
					description: 'PathView Model',
					accept: { 'application/json': ['.pvm', '.json'] }
				}]
			});

			const name = handle.name.replace(/\.(pvm|json)$/, '');
			const file = createGraphFile(name);
			const json = JSON.stringify(file, null, 2);

			const writable = await handle.createWritable();
			await writable.write(json);
			await writable.close();

			// Update current file reference
			currentFileHandle = handle;
			currentFileNameStore.set(name);
			persistFileRef();
			void rememberRecent(handle);
			return true;
		} catch (error: any) {
			if (error.name === 'AbortError') {
				return false; // User cancelled
			}
			console.error('Failed to save file:', error);
			// Fall back to download
		}
	}

	// Fallback: download file
	downloadGraphFile(suggestedName);
	return true;
}

/**
 * Legacy download-based save (fallback for browsers without File System Access API)
 */
function downloadGraphFile(filename: string): void {
	const name = filename.replace(/\.(pvm|json)$/, '');
	const file = createGraphFile(name);
	downloadJson(file, filename);

	// Set current file name for subsequent saves
	currentFileNameStore.set(name);
	persistFileRef();
}

/**
 * Create new empty graph
 */
export function newGraph(): void {
	// Reset simulation state (stops running simulation, clears results and Python state)
	resetSimulation(); // Fire and forget - synchronous part stops immediately

	graphStore.clear();
	codeContextStore.clear();
	consoleStore.clear();
	settingsStore.reset();
	historyStore.clear();
	void clearAutoSave();
	clearCurrentFile();
}

/**
 * Set up autosave interval
 * Returns cleanup function
 */
export function setupAutoSave(intervalMs: number = 30000): () => void {
	let initialized = false;
	const unsubscribe = model.subscribe(() => {
		if (initialized) debouncedAutoSave();
	});
	initialized = true;
	// The interval is a backup during continuous edits. Never overwrite an
	// unconfirmed restore with an unchanged, empty editor on startup.
	const timer = setInterval(() => {
		if (autosaveDebounceTimer) void autoSave();
	}, intervalMs);
	return () => {
		unsubscribe();
		clearInterval(timer);
		if (autosaveDebounceTimer) {
			clearTimeout(autosaveDebounceTimer);
			autosaveDebounceTimer = null;
			void autoSave();
		}
	};
}

// =============================================================================
// UNIFIED IMPORT SYSTEM
// =============================================================================

/** Import result type */
export interface ImportResult {
	success: boolean;
	type: ComponentType | 'legacy-model';
	nodeIds?: string[]; // IDs of imported nodes (for components)
	cancelled?: boolean;
	error?: string;
}

/** Import options */
export interface ImportOptions {
	position?: Position; // Where to place components (ignored for models)
	fileHandle?: FileSystemFileHandle; // For native file picker (enables Save)
	fileName?: string; // Display name (for URL imports or fallback)
	// Previews skip installation. URL imports defer it until the backend is ready.
	deferToolboxInstall?: boolean;
	backendReady?: Promise<unknown>;
}

/**
 * Detect file format from parsed JSON
 */
function detectFileFormat(json: unknown): 'component' | 'legacy-model' | 'unknown' {
	if (typeof json !== 'object' || json === null) {
		return 'unknown';
	}

	const obj = json as Record<string, unknown>;

	// New component format has explicit type field
	if ('type' in obj && ['block', 'subsystem', 'model'].includes(obj.type as string)) {
		return 'component';
	}

	// Legacy model format has graph and version but no type
	if ('graph' in obj && 'version' in obj) {
		return 'legacy-model';
	}

	return 'unknown';
}

/**
 * Parse file content and return normalized ComponentFile
 */
export function parseFileContent(text: string, fileName: string): ComponentFile {
	const json = JSON.parse(text);
	const format = detectFileFormat(json);

	if (format === 'unknown') {
		throw new Error('Invalid file format');
	}

	if (format === 'legacy-model') {
		// Convert legacy model format to component format
		return {
			version: COMPONENT_VERSION,
			type: 'model',
			metadata: {
				name: json.metadata?.name || fileName.replace(/\.(json|pvm)$/, ''),
				created: json.metadata?.created || new Date().toISOString(),
				modified: json.metadata?.modified || new Date().toISOString()
			},
			content: {
				graph: json.graph,
				events: json.events,
				codeContext: json.codeContext,
				simulationSettings: json.simulationSettings,
				requiredToolboxes: json.requiredToolboxes
			}
		};
	}

	// Already in component format
	return json as ComponentFile;
}

/**
 * Validate that all node types in a graph are registered
 * @returns Array of invalid type names, empty if all valid
 */
export function validateNodeTypes(nodes: NodeInstance[]): string[] {
	const invalidTypes: string[] = [];

	for (const node of nodes) {
		// Skip special types that are always valid
		if (node.type === NODE_TYPES.SUBSYSTEM || node.type === NODE_TYPES.INTERFACE) {
			// Recursively validate subsystem internal graphs
			if (node.graph?.nodes) {
				invalidTypes.push(...validateNodeTypes(node.graph.nodes));
			}
			continue;
		}

		if (!nodeRegistry.has(node.type)) {
			invalidTypes.push(node.type);
		}

		// Recursively validate subsystem internal graphs
		if (node.graph?.nodes) {
			invalidTypes.push(...validateNodeTypes(node.graph.nodes));
		}
	}

	return [...new Set(invalidTypes)]; // Remove duplicates
}

/**
 * Import a block or subsystem component at the given position
 * Uses shared cloneNodeForPaste utility for consistent ID regeneration
 */
async function importComponent(
	content: BlockContent | SubsystemContent,
	position: Position
): Promise<string[]> {
	const node = content.node;

	// Install any runtime toolboxes the component declared before validating
	// node types — without this, a .blk/.sub using a toolbox block would
	// hard-fail even though the file records what it needs. Best-effort:
	// a skipped/failed install just falls through to the unknown-type error.
	if (content.requiredToolboxes && content.requiredToolboxes.length > 0) {
		await installRequiredToolboxes(content.requiredToolboxes);
	}

	// Validate all node types are registered (recursive for subsystems)
	const invalidTypes = validateNodeTypes([node]);
	if (invalidTypes.length > 0) {
		throw new Error(`Unknown block type(s): ${invalidTypes.join(', ')}`);
	}

	// Clone node with new IDs (handles subsystem graph regeneration automatically)
	const newNode = withPortStructure(cloneNodeForPaste(node, position));

	historyStore.mutate(() => graphStore.pasteGraph({ nodes: [newNode], connections: [] }));
	return [newNode.id];
}

/**
 * Import a model (replaces entire graph)
 */
async function importModel(
	componentFile: ComponentFile,
	options: ImportOptions
): Promise<ImportResult> {
	if (hasModelContent()) {
		const confirmed = await confirmationStore.show({
			title: 'Unsaved Changes',
			message: 'Opening this file will discard your current work. Continue?',
			confirmText: 'Discard & Open',
			cancelText: 'Cancel'
		});

		if (!confirmed) {
			return { success: false, type: 'model', cancelled: true };
		}
	}

	// Convert component format back to GraphFile for loading
	const content = componentFile.content as {
		graph?: GraphFile['graph'];
		events?: GraphFile['events'];
		codeContext?: GraphFile['codeContext'];
		simulationSettings?: GraphFile['simulationSettings'];
		requiredToolboxes?: GraphFile['requiredToolboxes'];
	};

	const graphFile: GraphFile = {
		version: componentFile.version,
		metadata: componentFile.metadata,
		graph: content.graph || { nodes: [], connections: [] },
		events: content.events,
		codeContext: content.codeContext || { code: '' },
		simulationSettings: content.simulationSettings || INITIAL_SIMULATION_SETTINGS,
		requiredToolboxes: content.requiredToolboxes
	};

	await loadGraphFile(graphFile, options);

	// Update current file tracking
	currentFileHandle = options.fileHandle || null;
	currentFileNameStore.set(
		options.fileName?.replace(/\.(pvm|json)$/, '') ||
		componentFile.metadata.name ||
		null
	);
	persistFileRef();
	if (currentFileHandle) void rememberRecent(currentFileHandle);

	return { success: true, type: 'model' };
}

/**
 * Process parsed import content and route to appropriate handler
 */
async function processImportContent(
	componentFile: ComponentFile,
	options: ImportOptions
): Promise<ImportResult> {
	switch (componentFile.type) {
		case 'block':
		case 'subsystem': {
			const position = options.position || { x: 100, y: 100 };
			const nodeIds = await importComponent(
				componentFile.content as BlockContent | SubsystemContent,
				position
			);
			return { success: true, type: componentFile.type, nodeIds };
		}

		case 'model': {
			return importModel(componentFile, options);
		}

		default:
			return {
				success: false,
				type: componentFile.type,
				error: `Unknown component type: ${componentFile.type}`
			};
	}
}

/**
 * Unified file import function
 * Handles all file types: .blk, .sub, .pvm, .json
 *
 * @param file - The file to import
 * @param options - Import options (position for components, file handle for models)
 * @returns Import result with success status and type
 */
export async function importFile(
	file: File,
	options: ImportOptions = {}
): Promise<ImportResult> {
	try {
		const text = await file.text();
		const componentFile = parseFileContent(text, file.name);
		return processImportContent(componentFile, {
			...options,
			fileName: options.fileName || file.name
		});
	} catch (error) {
		return {
			success: false,
			type: 'model',
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

/**
 * Import from URL (for examples and URL parameters)
 *
 * @param url - URL to fetch the file from
 * @param options - Import options
 * @returns Import result
 */
export async function importFromUrl(
	url: string,
	options: ImportOptions = {}
): Promise<ImportResult> {
	try {
		const res = await fetch(url);
		if (!res.ok) {
			throw new Error(`Failed to fetch file: ${res.status} ${res.statusText}`);
		}

		const text = await res.text();
		const fileName = options.fileName || url.split('/').pop() || 'model.pvm';
		const componentFile = parseFileContent(text, fileName);
		return processImportContent(componentFile, { ...options, fileName });
	} catch (error) {
		return {
			success: false,
			type: 'model',
			error: error instanceof Error ? error.message : 'Unknown error'
		};
	}
}

/**
 * Open unified import dialog
 * Supports all file types: .blk, .sub, .pvm, .json
 *
 * @param position - Position for component imports (optional)
 * @returns Import result
 */
export async function openImportDialog(
	position?: Position
): Promise<ImportResult> {
	if (hasFileSystemAccess()) {
		try {
			const [handle] = await (window as any).showOpenFilePicker({
				types: [{
					description: 'PathView Files',
					accept: { 'application/json': ALL_COMPONENT_EXTENSIONS }
				}],
				multiple: false
			});

			const file = await handle.getFile();
			return importFile(file, {
				position,
				fileHandle: handle,
				fileName: handle.name
			});
		} catch (error: any) {
			if (error.name === 'AbortError') {
				return { success: false, type: 'model', cancelled: true };
			}
			console.error('Failed to open file:', error);
			return {
				success: false,
				type: 'model',
				error: 'Failed to open file. Make sure it is a valid PathView file.'
			};
		}
	}

	// Fallback for browsers without File System Access API
	return new Promise((resolve) => {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = ALL_COMPONENT_EXTENSIONS.join(',');

		input.onchange = async () => {
			const file = input.files?.[0];
			if (!file) {
				resolve({ success: false, type: 'model', cancelled: true });
				return;
			}

			const result = await importFile(file, {
				position,
				fileName: file.name
			});
			resolve(result);
		};

		input.oncancel = () => resolve({ success: false, type: 'model', cancelled: true });
		input.click();
	});
}

// =============================================================================
// RECENT FILES (FileSystemFileHandle LRU in IndexedDB)
// =============================================================================

async function rememberRecent(handle: FileSystemFileHandle): Promise<void> {
	try {
		await recentsAdd({ id: recentIdFor(handle), name: handle.name, handle });
	} catch (e) {
		console.warn('Failed to remember recent file:', e);
	}
}

/**
 * List recently opened/saved files (most recent first). Only meaningful on
 * browsers with the File System Access API — others return an empty list.
 */
export async function listRecentFiles(): Promise<RecentFile[]> {
	if (!hasFileSystemAccess()) return [];
	try {
		return await recentsList();
	} catch (e) {
		console.warn('Failed to list recent files:', e);
		return [];
	}
}

/**
 * Open a recently-used file by its recents id. Triggers the permission
 * re-prompt the first time per session, then loads the file in place (same
 * code path as `openImportDialog`'s success branch). Stale entries (file
 * moved/deleted, permission denied) are evicted from the recents list.
 * Import options (e.g. `deferToolboxInstall` on the landing page, where no
 * backend runs) are forwarded to the import.
 */
export async function openRecentFile(id: string, options: ImportOptions = {}): Promise<ImportResult> {
	if (!hasFileSystemAccess()) {
		return { success: false, type: 'model', error: 'File System Access API not available' };
	}
	let entry: RecentFile | undefined;
	try {
		const all = await recentsList();
		entry = all.find((r) => r.id === id);
	} catch (e) {
		return {
			success: false,
			type: 'model',
			error: e instanceof Error ? e.message : 'Failed to read recent files'
		};
	}
	if (!entry) {
		return { success: false, type: 'model', error: 'Recent file no longer tracked' };
	}

	try {
		const handle = entry.handle as FileSystemFileHandle & {
			queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
			requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
		};
		if (handle.queryPermission && handle.requestPermission) {
			let perm = await handle.queryPermission({ mode: 'readwrite' });
			if (perm !== 'granted') {
				perm = await handle.requestPermission({ mode: 'readwrite' });
			}
			if (perm !== 'granted') {
				return { success: false, type: 'model', cancelled: true };
			}
		}
		const file = await handle.getFile();
		return importFile(file, { ...options, fileHandle: handle, fileName: handle.name });
	} catch (e: any) {
		// File was moved, deleted, or the user revoked permission — evict it
		await recentsRemove(id).catch(() => undefined);
		return {
			success: false,
			type: 'model',
			error: e instanceof Error ? e.message : 'Failed to open recent file'
		};
	}
}

/** Remove a single recent-files entry (e.g., user clicks an "x" in the menu). */
export async function removeRecentFile(id: string): Promise<void> {
	await recentsRemove(id);
}
