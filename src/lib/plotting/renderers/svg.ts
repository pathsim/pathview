/**
 * SVG renderer - converts ProcessedPlot to SVG path data for previews
 */

import type { ProcessedPlot, AxisScale } from '../core/types';
import { LINE_DASH_SVG, PREVIEW_WIDTH, PREVIEW_HEIGHT, PREVIEW_PADDING } from '../core/constants';

// ============================================================
// SVG PATH DATA TYPE
// ============================================================

export interface SVGPathData {
	/** SVG path d attribute */
	d: string;
	/** Stroke color */
	color: string;
	/** Opacity (1 for main traces, <1 for ghosts) */
	opacity: number;
	/** Stroke width */
	strokeWidth: number;
	/** Stroke dasharray for line style */
	dasharray: string;
}

// ============================================================
// AXIS SCALING HELPERS
// ============================================================

function axisPosition(min: number, max: number, scale: AxisScale) {
	const transform = scale === 'log' ? Math.log10 : (value: number) => value;
	const start = transform(min);
	const span = transform(max) - start || 1;
	return (value: number) => (transform(value) - start) / span;
}

// ============================================================
// SVG PATH GENERATION
// ============================================================

/**
 * Convert ProcessedPlot to SVG path data for preview rendering
 *
 * Respects the axis scale settings (linear/log) from the plot's layout.
 *
 * @param plot - Processed plot data
 * @param width - SVG width (default: PREVIEW_WIDTH)
 * @param height - SVG height (default: PREVIEW_HEIGHT)
 * @param padding - Padding inside SVG (default: PREVIEW_PADDING)
 */
export function toSVGPaths(
	plot: ProcessedPlot,
	width: number = PREVIEW_WIDTH,
	height: number = PREVIEW_HEIGHT,
	padding: number = PREVIEW_PADDING
): SVGPathData[] {
	const { traces, bounds, layout } = plot;

	if (traces.length === 0) return [];

	const { xMin, xMax, yMin, yMax } = bounds;
	const xScale = layout.xAxisScale;
	const yScale = layout.yAxisScale;

	// Compute scaled bounds for each axis
	const positionX = axisPosition(xMin, xMax, xScale);
	const positionY = axisPosition(yMin, yMax, yScale);

	const plotWidth = width - padding * 2;
	const plotHeight = height - padding * 2;

	return traces.map((trace) => {
		const { xDecimated, yDecimated, style, ghost } = trace;

		// Build SVG path string
		const pathPoints: string[] = [];

		for (let i = 0; i < xDecimated.length; i++) {
			const rawX = xDecimated[i];
			const rawY = yDecimated[i];

			// Skip invalid values for log scale
			if (xScale === 'log' && rawX <= 0) continue;
			if (yScale === 'log' && rawY <= 0) continue;

			// Map to pixel coordinates
			const x = padding + positionX(rawX) * plotWidth;
			const y = height - padding - positionY(rawY) * plotHeight;

			// Clamp to visible area
			const clampedX = Math.max(padding, Math.min(width - padding, x));
			const clampedY = Math.max(padding, Math.min(height - padding, y));

			// Use 'M' for first point or after skipped points
			const command = pathPoints.length === 0 ? 'M' : 'L';
			pathPoints.push(`${command}${clampedX.toFixed(1)},${clampedY.toFixed(1)}`);
		}

		return {
			d: pathPoints.join(' '),
			color: style.color,
			opacity: ghost?.opacity ?? 1,
			strokeWidth: ghost ? 0.7 : 1,
			dasharray: style.lineStyle ? LINE_DASH_SVG[style.lineStyle] : ''
		};
	});
}

