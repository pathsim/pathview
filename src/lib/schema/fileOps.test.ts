import { describe, it, expect, vi } from 'vitest';
import { parseFileContent, setupAutoSave } from './fileOps';
import * as storage from './handleStore';
import { graphStore } from '$lib/stores/graph';
import { eventStore } from '$lib/stores/events';
import { codeContextStore } from '$lib/stores/codeContext';
import { settingsStore } from '$lib/stores/settings';
import type { ToolboxRequirement } from '$lib/types/schema';

const batt: ToolboxRequirement = {
	id: 'pathsim-batt',
	displayName: 'pathsim-batt',
	source: { type: 'pypi', pkg: 'pathsim-batt' },
	importPath: 'pathsim_batt'
};

describe('parseFileContent', () => {
	it('keeps the required toolboxes of a model file', () => {
		const model = {
			version: '1.0.0',
			metadata: { name: 'cell' },
			graph: { nodes: [], connections: [] },
			codeContext: { code: '' },
			simulationSettings: {},
			requiredToolboxes: [batt]
		};
		const file = parseFileContent(JSON.stringify(model), 'cell.pvm');
		expect(file.type).toBe('model');
		expect((file.content as { requiredToolboxes?: ToolboxRequirement[] }).requiredToolboxes).toEqual([batt]);
	});
});

it('leaves the previous session intact until the first edit and saves the whole document', async () => {
	vi.useFakeTimers();
	const write = vi.spyOn(storage, 'kvSet').mockResolvedValue();
	const event = { type: 'pathsim.events.Schedule', id: 'pulse', name: 'pulse', params: {}, position: { x: 0, y: 0 } };
	graphStore.fromJSON({ nodes: [], connections: [], events: [event] });
	const stop = setupAutoSave();
	try {
		await vi.advanceTimersToNextTimerAsync();
		expect(write).not.toHaveBeenCalled();
		eventStore.updateEventName(event.id, 'clock');
		await vi.advanceTimersToNextTimerAsync();
		expect(write).toHaveBeenLastCalledWith(storage.AUTOSAVE_KEY, expect.objectContaining({
			events: [{ ...event, name: 'clock' }]
		}));
		codeContextStore.setCode('period = 1');
		settingsStore.setDuration('2 * period');
		await vi.advanceTimersToNextTimerAsync();
		expect(write).toHaveBeenCalledTimes(2);
		expect(write).toHaveBeenLastCalledWith(storage.AUTOSAVE_KEY, expect.objectContaining({
			codeContext: { code: 'period = 1' },
			simulationSettings: expect.objectContaining({ duration: '2 * period' })
		}));
	} finally {
		stop();
		vi.useRealTimers();
		write.mockRestore();
		graphStore.clear();
		settingsStore.reset();
		codeContextStore.clear();
	}
});
