/**
 * Plot data store - central reactive store for processed plot data
 *
 * This store:
 * 1. Subscribes to simulationState, plotSettingsStore, and settingsStore
 * 2. Uses the unified renderQueue for throttling
 * 3. Calls processPlot() for each plot
 * 4. Outputs a Map<nodeId, ProcessedPlot>
 */

import { writable, get } from 'svelte/store';
import { simulationState, type SimulationResult } from '$lib/pyodide/bridge';
import { plotSettingsStore, createTraceId } from '$lib/stores/plotSettings';
import { settingsStore } from '$lib/stores/settings';
import { processPlot } from './dataProcessor';
import { plotRenderQueue } from './renderQueue';
import { getAccentColor } from '../core/constants';
import type { ProcessedPlot, PlotDataState, RawPlotData } from '../core/types';

// ============================================================
// INTERNAL STATE
// ============================================================

const internal = writable<PlotDataState>({
	plots: new Map(),
	isStreaming: false,
	lastUpdateTime: 0
});

// Queue ID for this store
const queueId = Symbol('plotDataStore');

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Process all plots from current simulation state
 */
function processAllPlots(
	result: SimulationResult | null,
	resultHistory: SimulationResult[],
	ghostTraceCount: number
): Map<string, ProcessedPlot> {
	const plots = new Map<string, ProcessedPlot>();

	if (!result) return plots;

	const accentColor = getAccentColor();

	const history = resultHistory.slice(0, ghostTraceCount);
	for (const type of ['scope', 'spectrum'] as const) {
		const key = type === 'scope' ? 'scopeData' : 'spectrumData';
		const title = type === 'scope' ? 'Scope' : 'Spectrum';
		for (const [nodeId, data] of Object.entries(result[key])) {
			if (type === 'spectrum' && !get(plotSettingsStore).blocks[nodeId]) {
				plotSettingsStore.setBlockYAxisScale(nodeId, 'log');
			}

			const ghostData = history
				.map((run) => run[key]?.[nodeId])
				.filter((recording): recording is RawPlotData => recording != null);
			const processed = processPlot({
				nodeId,
				type,
				title: result.nodeNames?.[nodeId] || title,
				data,
				ghostData,
				getTraceSettings: (idx) => plotSettingsStore.getTraceSettings(createTraceId(nodeId, idx)),
				blockSettings: plotSettingsStore.getBlockSettings(nodeId),
				accentColor
			});
			plots.set(nodeId, processed);
		}
	}

	return plots;
}

// ============================================================
// SCHEDULING & SUBSCRIPTIONS
// ============================================================

// Track last values to avoid unnecessary processing
let lastResult: SimulationResult | null = null;
let lastHistory: SimulationResult[] = [];
let lastGhostCount = 0;

/**
 * Schedule processing via the render queue
 */
function scheduleProcessing() {
	plotRenderQueue.enqueue(queueId, () => {
		const simState = get(simulationState);
		const settings = get(settingsStore);
		const ghostCount = settings.ghostTraces ?? 0;

		const plots = processAllPlots(simState.result, simState.resultHistory, ghostCount);

		internal.set({
			plots,
			isStreaming: simState.phase === 'running',
			lastUpdateTime: Date.now()
		});
	});
}

// Subscribe to simulation state changes
simulationState.subscribe((state) => {
	if (state.result !== lastResult || state.resultHistory !== lastHistory) {
		lastResult = state.result;
		lastHistory = state.resultHistory;
		scheduleProcessing();
	}
});

// Subscribe to ghost trace count changes
settingsStore.subscribe((state) => {
	if ((state.ghostTraces ?? 0) !== lastGhostCount) {
		lastGhostCount = state.ghostTraces ?? 0;
		scheduleProcessing();
	}
});

// Subscribe to plot settings changes
plotSettingsStore.subscribe(() => {
	// Settings changed, reprocess
	scheduleProcessing();
});

// ============================================================
// PUBLIC API
// ============================================================

export const plotDataStore = {
	subscribe: internal.subscribe,

	/**
	 * Get processed data for a specific plot
	 */
	getPlot(nodeId: string): ProcessedPlot | undefined {
		return get(internal).plots.get(nodeId);
	},

	/**
	 * Get all processed plots as an array
	 */
	getAllPlots(): ProcessedPlot[] {
		return Array.from(get(internal).plots.values());
	},

	/**
	 * Check if currently streaming
	 */
	isStreaming(): boolean {
		return get(internal).isStreaming;
	}
};
