import { readable } from 'svelte/store';
import { describe, expect, it, vi } from 'vitest';
import { exportableRecording, exportRecordingData } from './csvExport';
import { downloadCsv } from './download';

vi.mock('./download', () => ({ downloadCsv: vi.fn() }));
vi.mock('$lib/pyodide/bridge', () => ({
	simulationState: readable({
		result: {
			scopeData: {
				scope: {
					time: [0, 0.5],
					signals: [[0, -1], [1], [2, 3], [4, 5], [6, 7]],
					labels: ['V(a,b)', 'a "quote"', 'a\rb', 'c\nd']
				}
			},
			spectrumData: {
				spectrum: {
					frequency: [3, 8],
					magnitude: [[5, 5], [0]],
					labels: ['V(a,b)']
				}
			}
		}
	})
}));

describe('recording CSV export', () => {
	it('requires samples from the requested recording before enabling export', () => {
		expect(exportableRecording('scope', 'Scope', null)).toBeUndefined();
		expect(exportableRecording('scope', 'Spectrum')).toBeUndefined();
		expect(exportableRecording('scope', 'Scope', {
			scopeData: { scope: { time: [], signals: [[]] } },
			spectrumData: {},
			nodeNames: {}
		})).toBeUndefined();
		expect(exportRecordingData('missing', 'Missing', 'Scope')).toBe(false);
	});

	it('preserves special characters in Scope labels and leaves missing samples empty', () => {
		expect(exportRecordingData('scope', 'Scope', 'Scope')).toBe(true);
		expect(downloadCsv).toHaveBeenLastCalledWith(
			'time,"V(a,b)","a ""quote""","a\rb","c\nd",port_4\n0,0,1,2,4,6\n0.5,-1,,3,5,7',
			'Scope.csv'
		);
	});

	it('identifies each Spectrum magnitude and exports the measured frequencies', () => {
		expect(exportRecordingData('spectrum', 'Spectrum', 'Spectrum')).toBe(true);
		expect(downloadCsv).toHaveBeenLastCalledWith(
			'frequency,"magnitude(V(a,b))",magnitude(port_1)\n3,5,0\n8,5,',
			'Spectrum.csv'
		);
	});
});
