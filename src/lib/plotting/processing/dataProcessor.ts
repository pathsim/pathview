/**
 * Data processor for converting raw simulation data to render-ready format
 */

import type { RawPlotData, ProcessedPlot, ProcessedTrace, TraceStyle } from '../core/types';
import { calculateGhostOpacity, getTraceColor } from '../core/constants';
import { decimateMinMax, computeBounds, isTraceVisible, recordingColumns } from '../core/utils';
import type { TraceSettings, BlockSettings } from '$lib/stores/plotSettings';

// ============================================================
// PROCESS PLOT OPTIONS
// ============================================================

export interface ProcessPlotOptions {
	/** Node ID from the graph */
	nodeId: string;
	/** Plot type */
	type: 'scope' | 'spectrum';
	/** Display title */
	title: string;
	/** Current simulation data (null if no data yet) */
	data: RawPlotData | null;
	/** Ghost data from previous runs */
	ghostData: RawPlotData[];
	/** Function to get trace settings for a signal index */
	getTraceSettings: (signalIndex: number) => TraceSettings;
	/** Block settings for this node */
	blockSettings: BlockSettings;
	/** CSS accent color value */
	accentColor: string;
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Create a processed trace from raw data
 */
function createProcessedTrace(
	signalIndex: number,
	x: number[],
	y: number[],
	label: string,
	traceSettings: TraceSettings,
	accentColor: string,
	ghostInfo: ProcessedTrace['ghost']
): ProcessedTrace | null {
	const style: TraceStyle = { ...traceSettings, color: getTraceColor(signalIndex, accentColor) };
	if (!isTraceVisible(style)) return null;

	// Decimate for preview
	const decimated = decimateMinMax(x, y);

	return {
		signalIndex,
		label,
		x,
		y,
		xDecimated: decimated.x,
		yDecimated: decimated.y,
		style,
		ghost: ghostInfo
	};
}

// ============================================================
// MAIN PROCESSOR FUNCTION
// ============================================================

/**
 * Process a single plot's data into render-ready format
 *
 * This function:
 * 1. Extracts x/y data from raw simulation data
 * 2. Resolves trace styles from settings
 * 3. Filters out invisible traces
 * 4. Decimates data for previews
 * 5. Computes bounds for axis scaling
 * 6. Returns a ProcessedPlot ready for rendering
 */
export function processPlot(options: ProcessPlotOptions): ProcessedPlot {
	const { nodeId, type, title, data, ghostData, getTraceSettings, blockSettings, accentColor } =
		options;

	const traces: ProcessedTrace[] = [];
	const totalGhosts = ghostData.length;

	function appendRun(run: RawPlotData, ghost: ProcessedTrace['ghost']) {
		const { axis, traces: signals } = recordingColumns(run);
		if (!axis.length) return;

		for (let i = 0; i < signals.length; i++) {
			const y = signals[i];
			if (!y?.length) continue;
			const label = run.labels?.[i] ?? `port ${i}`;
			const trace = createProcessedTrace(i, axis, y, label, getTraceSettings(i), accentColor, ghost);
			if (trace) traces.push(trace);
		}
	}

	// Draw older runs first so the current traces stay on top.
	for (let index = totalGhosts - 1; index >= 0; index--) {
		appendRun(ghostData[index], {
			index,
			total: totalGhosts,
			opacity: calculateGhostOpacity(index, totalGhosts)
		});
	}
	if (data) appendRun(data, null);

	return {
		nodeId,
		type,
		title,
		traces,
		layout: {
			xAxisScale: blockSettings.xAxisScale,
			yAxisScale: blockSettings.yAxisScale,
			showLegend: blockSettings.showLegend
		},
		bounds: computeBounds(traces, blockSettings)
	};
}
