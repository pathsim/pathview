import { describe, expect, it } from 'vitest';
import { DEFAULT_BLOCK_SETTINGS, DEFAULT_TRACE_SETTINGS } from '$lib/stores/plotSettings';
import { PREVIEW_TARGET_BUCKETS } from './core/constants';
import type { AxisScale } from './core/types';
import { processPlot } from './processing/dataProcessor';
import { toPlotlyLayout, toPlotlySpectrumTrace } from './renderers/plotly';
import { toSVGPaths } from './renderers/svg';

function spectrum(
	frequency: number[],
	xAxisScale: AxisScale = DEFAULT_BLOCK_SETTINGS.xAxisScale,
	previous?: number[]
) {
	const run = (bins: number[]) => ({ frequency: bins, magnitude: [bins.map(() => 1)] });
	return processPlot({
		nodeId: 'spectrum',
		type: 'spectrum',
		title: 'Spectrum',
		data: run(frequency),
		ghostData: previous ? [run(previous)] : [],
		getTraceSettings: () => DEFAULT_TRACE_SETTINGS,
		blockSettings: { ...DEFAULT_BLOCK_SETTINGS, xAxisScale },
		accentColor: ''
	});
}

function previewX(plot: ReturnType<typeof spectrum>, width: number) {
	return toSVGPaths(plot, width, width, 0).map(({ d }) =>
		Array.from(d.matchAll(/[ML]([^,]+),/g), (match) => Number(match[1]))
	);
}

describe('spectrum frequency axes', () => {
	it('keeps signal colors across runs when a trace is hidden', () => {
		const data = { frequency: [0, 1], magnitude: Array.from({ length: 6 }, () => [1, 2]) };
		const render = (hidden?: number) => processPlot({
			nodeId: 'spectrum',
			type: 'spectrum',
			title: 'Spectrum',
			data,
			ghostData: [data],
			getTraceSettings: (index) => index === hidden
				? { lineStyle: null, markerStyle: null }
				: DEFAULT_TRACE_SETTINGS,
			blockSettings: DEFAULT_BLOCK_SETTINGS,
			accentColor: 'accent'
		});
		const visible = render().traces.filter((trace) => trace.signalIndex !== 1);
		const plot = render(1);
		const colors = visible.map((trace) => trace.style.color);
		expect(toSVGPaths(plot).map((path) => path.color)).toEqual(colors);
		expect(plot.traces.map((trace) => toPlotlySpectrumTrace(trace).line?.color)).toEqual(colors);
	});

	it('places 2 Hz one unit from 1 Hz on a 99 Hz span', () => {
		const plot = spectrum([1, 2, 100]);
		expect(previewX(plot, 99)).toEqual([[0, 1, 99]]);
		const trace = toPlotlySpectrumTrace(plot.traces[0]);
		expect(trace.x).toEqual([1, 2, 100]);
		expect(trace.hovertemplate).toContain('%{x');
		expect(trace.hovertemplate).toContain('Hz');
		const { xaxis } = toPlotlyLayout(plot);
		expect(xaxis?.type).toBe('linear');
		expect(xaxis?.title).toMatchObject({ text: expect.stringContaining('Hz') });
		expect(xaxis?.tickvals).toBeUndefined();
	});

	it('aligns the same frequency across runs with different grids and includes DC', () => {
		const plot = spectrum([0, 1, 10, 100], 'linear', [10, 20, 200]);
		expect(previewX(plot, 200)).toEqual([[10, 20, 200], [0, 1, 10, 100]]);
		expect(plot.traces.map((trace) => toPlotlySpectrumTrace(trace).x)).toEqual([
			[10, 20, 200],
			[0, 1, 10, 100]
		]);
	});

	it('spaces decades equally on a log axis even when the grid starts at zero', () => {
		const plot = spectrum([0, 0.01, 0.1, 1, 10], 'log');
		expect(previewX(plot, 300)).toEqual([[0, 100, 200, 300]]);
		expect(toPlotlyLayout(plot).xaxis?.type).toBe('log');
	});

	it('retains the original bin frequencies after preview decimation', () => {
		const bins = Array.from({ length: 3 * PREVIEW_TARGET_BUCKETS }, (_, i) => i ** 2);
		const [trace] = spectrum(bins).traces;
		const frequencies = new Set(bins);
		expect(trace.xDecimated.length).toBeLessThan(bins.length);
		expect(trace.xDecimated.every((x) => frequencies.has(x))).toBe(true);
		expect(trace.xDecimated.at(-1)).toBe(bins.at(-1));
	});
});
