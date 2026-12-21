import { afterEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createGraphFile, loadGraphFile } from '$lib/schema/fileOps';
import { eventStore } from '$lib/stores/events';
import { graphStore } from '$lib/stores/graph';
import { historyStore } from '$lib/stores/history';
import { toAnnotationNode, toEventNode } from './flowConverters';
import { commitPositions } from './positions';

afterEach(() => {
	historyStore.clear();
	graphStore.clear();
	eventStore.clear();
});

describe.each(['root', 'subsystem'])('mixed moves in the %s', level => {
	it.each(['drag', 'nudge'])('saves every position immediately after one %s', async mode => {
		const block = { id: 'a', type: 'Integrator', name: 'a', params: {}, inputs: [], outputs: [], position: { x: 0, y: 0 } };
		const other = { ...block, id: 'b', name: 'b', position: { x: 100, y: 0 } };
		const event = { id: 'e', name: 'e', type: 'Schedule', params: {}, position: { x: 0, y: 100 } };
		const note = { id: 'n', content: 'Note', width: 100, height: 50, position: { x: 100, y: 100 } };
		const nested = level === 'subsystem';
		if (nested) {
			const graph = { nodes: [block, other], connections: [], events: [event], annotations: [note] };
			graphStore.fromJSON([{ ...block, type: 'Subsystem', id: 'sub', graph }], []);
			graphStore.drillDown('sub');
		} else {
			graphStore.fromJSON([block, other], [], [note]);
			eventStore.fromJSON([event]);
		}

		const positions = () => {
			const root = graphStore.toJSON();
			const graph = nested ? root.nodes[0].graph! : { ...root, events: eventStore.toJSON() };
			return [...graph.nodes, ...graph.events!, ...graph.annotations!].map(item => item.position);
		};
		const before = positions();
		const moved = [
			...[block, other].map(data => ({ id: data.id, type: 'pathview', position: data.position, data })),
			toEventNode(event),
			toAnnotationNode(note)
		].map(node => ({ ...node, position: { x: node.position.x, y: node.position.y + 50 } }));
		const after = moved.map(node => node.position);

		if (mode === 'drag') historyStore.beginDrag();
		commitPositions(moved);
		if (mode === 'drag') historyStore.endDrag();
		const saved = JSON.stringify(createGraphFile());
		expect(positions()).toEqual(after);

		historyStore.undo();
		expect(graphStore.getCurrentPath()).toEqual(nested ? ['sub'] : []);
		expect(positions()).toEqual(before);
		expect(get(historyStore).canUndo).toBe(false);
		historyStore.redo();
		expect(graphStore.getCurrentPath()).toEqual(nested ? ['sub'] : []);
		expect(positions()).toEqual(after);

		await loadGraphFile(JSON.parse(saved));
		expect(graphStore.isAtRoot()).toBe(true);
		expect(positions()).toEqual(after);
	});
});

it('returns to the root when undo removes the open subsystem', () => {
	const sub = {
		id: 'sub', type: 'Subsystem', name: 'sub', params: {}, inputs: [], outputs: [],
		position: { x: 0, y: 0 }, graph: { nodes: [], connections: [], events: [], annotations: [] }
	};
	historyStore.mutate(() => graphStore.fromJSON([sub], []));
	graphStore.drillDown(sub.id);
	historyStore.undo();
	expect(graphStore.isAtRoot()).toBe(true);
});
