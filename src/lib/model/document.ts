import { derived, get } from 'svelte/store';
import { INITIAL_SIMULATION_SETTINGS, type GraphFile } from '$lib/nodes/types';
import { graphStore } from '$lib/model/graph';
import { settingsStore } from '$lib/stores/settings';
import { codeContextStore } from '$lib/stores/codeContext';

// Read the full document once, including when a subsystem is open.
// Validation and execution must use the same snapshot across async work.
export const model = derived(
	[graphStore.root, settingsStore, codeContextStore.code],
	([graph, settings, code]) => ({ ...graph, settings, code })
);

export function hasModelContent(file?: GraphFile): boolean {
	const { nodes, annotations, events, code, settings } = file
		? { ...file.graph, events: file.events, code: file.codeContext?.code, settings: file.simulationSettings }
		: get(model);
	if (nodes?.length || events?.length || annotations?.length || code?.trim()) return true;
	// Empty settings are serialized as null in model files.
	return Object.entries(settings ?? {}).some(([key, value]) =>
		value != null && value !== INITIAL_SIMULATION_SETTINGS[key as keyof typeof INITIAL_SIMULATION_SETTINGS]
	);
}
