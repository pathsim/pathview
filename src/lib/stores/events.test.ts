import { afterEach, expect, it, vi } from 'vitest';
import { createGraphFile, loadGraphFile } from '$lib/schema/fileOps';
import { eventStore } from './events';
import { selectedNodeIds } from './graph/state';
import { graphStore } from './graph';
import { historyStore } from './history';
import { clipboardStore } from './clipboard';
import type { SubsystemGraph } from '$lib/nodes/types';

afterEach(() => {
	vi.unstubAllGlobals();
	historyStore.clear();
	clipboardStore.clear();
	graphStore.clear();
});

it.each([0, 1, 2])('edits, copies and restores an event at depth %i', async depth => {
	const event = { id: 'e', name: 'pulse', type: 'pathsim.events.Schedule', position: { x: 0, y: 0 }, params: {} };
	let graph: SubsystemGraph = { nodes: [], connections: [], events: [event] };
	const path: string[] = [];
	for (let i = 0; i < depth; i++) {
		const id = 'sub' + i;
		path.unshift(id);
		graph = { nodes: [{
			id, name: id, type: 'Subsystem', graph, inputs: [], outputs: [], params: {},
			position: { x: 0, y: 0 }
		}], connections: [], events: [{ ...event, name: 'parent' }] };
	}
	graphStore.fromJSON(graph);
	graphStore.navigateToPath(path);
	expect(eventStore.getEvent('e')?.name).toBe('pulse');
	historyStore.mutate(() => {
		eventStore.updateEventName('e', 'clock');
		eventStore.updateEventParams('e', { t_start: '1' });
	});
	const saved = JSON.stringify(createGraphFile());
	const writeText = vi.fn(async (_text: string) => {});
	vi.stubGlobal('navigator', { clipboard: { writeText } });
	selectedNodeIds.set(new Set(['e']));
	await clipboardStore.cut();
	expect(eventStore.getEvent('e')).toBeUndefined();
	const [copied] = JSON.parse(writeText.mock.calls[0][0]).content.events;
	expect(copied).toMatchObject({ name: 'clock', params: { t_start: '1' } });
	historyStore.undo();
	expect(eventStore.getEvent('e')).toEqual(copied);
	historyStore.undo();
	expect(eventStore.getEvent('e')).toEqual(event);

	await loadGraphFile(JSON.parse(saved));
	if (depth) expect(eventStore.getEvent('e')?.name).toBe('parent');
	graphStore.navigateToPath(path);
	expect(eventStore.getEvent('e')).toEqual(copied);
});
