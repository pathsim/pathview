import { afterEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createGraphFile, loadGraphFile } from '$lib/schema/fileOps';
import { graphStore } from '$lib/model/graph';
import { historyStore } from '$lib/model/history';
import { commitPositions, removeItems } from './edits';

afterEach(() => {
	historyStore.clear();
	graphStore.clear();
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
			graphStore.fromJSON({ nodes: [{ ...block, type: 'Subsystem', id: 'sub', graph }], connections: [] });
			graphStore.drillDown('sub');
		} else {
			graphStore.fromJSON({ nodes: [block, other], connections: [], annotations: [note], events: [event] });
		}

		const positions = () => {
			const root = graphStore.toJSON();
			const graph = nested ? root.nodes[0].graph! : root;
			return [...graph.nodes, ...graph.events!, ...graph.annotations!].map(item => item.position);
		};
		const before = positions();
		const moved = [block, other, event, note].map(({ id, position }) => ({
			id, position: { x: position.x, y: position.y + 50 }
		}));
		const after = moved.map(node => node.position);

		const snapshots: typeof before[] = [];
		const stop = graphStore.root.subscribe(() => snapshots.push(positions()));
		if (mode === 'drag') historyStore.beginDrag();
		commitPositions(moved);
		if (mode === 'drag') historyStore.endDrag();
		stop();
		expect(snapshots).toEqual([before, after]);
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
	historyStore.mutate(() => graphStore.fromJSON({ nodes: [sub], connections: [] }));
	graphStore.drillDown(sub.id);
	historyStore.undo();
	expect(graphStore.isAtRoot()).toBe(true);
});

it('removes a mixed selection and its wires together and protects the subsystem interface', () => {
	const sub = graphStore.addNode('Subsystem', { x: 0, y: 0 })!;
	graphStore.drillDown(sub.id);
	const iface = sub.graph!.nodes[0];
	const source = graphStore.addNode('Constant', { x: 0, y: 0 })!;
	const target = graphStore.addNode('Integrator', { x: 100, y: 0 })!;
	const wire = graphStore.addConnection(source.id, 0, target.id, 0)!;
	const note = graphStore.addAnnotation({ x: 0, y: 100 });
	const event = { id: 'e', name: 'pulse', type: 'Schedule', params: {}, position: { x: 100, y: 100 } };
	graphStore.pasteGraph({ nodes: [], connections: [], events: [event] });
	const before = graphStore.toJSON();
	const snapshots: typeof before[] = [];
	const stop = graphStore.root.subscribe(graph => snapshots.push(graph));
	removeItems([iface.id, source.id, note, event.id], [wire.id]);
	stop();
	const after = graphStore.toJSON();
	expect(snapshots).toEqual([before, after]);
	expect(after.nodes[0].graph).toEqual({ nodes: [iface, target], connections: [], annotations: [], events: [] });
	historyStore.undo();
	expect(graphStore.toJSON()).toEqual(before);
	expect(historyStore.undo()).toBe(false);
	historyStore.redo();
	expect(graphStore.toJSON()).toEqual(after);
});
