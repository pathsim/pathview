import { afterEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { NodeInstance } from '$lib/nodes/types';
import { clipboardStore } from './clipboard';
import { graphStore } from './graph';
import { graphAt, selectedNodeIds } from './graph/state';
import { historyStore } from './history';
import { DUPLICATE_OFFSET } from '$lib/constants/layout';

function block(id: string, type = 'Integrator'): NodeInstance {
	return { id, name: id, type, params: {}, inputs: [], outputs: [], position: { x: 0, y: 0 } };
}

afterEach(() => {
	vi.unstubAllGlobals();
	historyStore.clear();
	clipboardStore.clear();
	graphStore.clear();
});

describe('cut while the system clipboard write is pending', () => {
	it.each([false, true])('deletes only the copied block (leave subsystem: %s)', async (nested) => {
		const original = block('original');
		const other = block('other');
		const subsystem = {
			...block('sub', 'Subsystem'),
			graph: { nodes: [original], connections: [], annotations: [], events: [] }
		};
		graphStore.fromJSON({ nodes: [nested ? subsystem : original, other], connections: [] });
		if (nested) graphStore.drillDown('sub');
		selectedNodeIds.set(new Set(['original']));

		let finish!: () => void;
		const writeText = vi.fn((_text: string) => new Promise<void>(resolve => { finish = resolve; }));
		vi.stubGlobal('navigator', { clipboard: { writeText } });
		const pending = clipboardStore.cut();
		if (nested) graphStore.drillUp();
		selectedNodeIds.set(new Set(['other']));
		finish();
		expect(await pending).toBe(true);

		expect(JSON.parse(writeText.mock.calls[0][0]).content.nodes).toMatchObject([{ id: 'original' }]);
		expect(graphStore.getNode('other')).toBeDefined();
		expect(get(selectedNodeIds)).toEqual(new Set(['other']));
		const source = () => nested ? graphStore.getNode('sub')!.graph!.nodes : graphStore.toJSON().nodes;
		expect(source().some(node => node.id === 'original')).toBe(false);
		historyStore.undo();
		expect(source().some(node => node.id === 'original')).toBe(true);
		expect(get(historyStore).canUndo).toBe(false);
	});
});

it.each([0, 2])('duplicates mixed selections and their internal wires in one edit at depth %i', depth => {
	for (let i = 0; i < depth; i++) {
		const sub = graphStore.addNode('Subsystem', { x: 0, y: 0 })!;
		graphStore.drillDown(sub.id);
	}
	const source = graphStore.addNode('Constant', { x: 0, y: 0 })!;
	const target = graphStore.addNode('Integrator', { x: 80, y: 0 })!;
	const point = { id: 'bend', isUserWaypoint: true, position: { x: 10, y: 30 } };
	const wire = {
		id: 'wire', sourceNodeId: source.id, targetNodeId: target.id,
		sourcePortIndex: 0, targetPortIndex: 0, label: 'signal', waypoints: [point]
	};
	const event = { id: 'event', name: 'pulse', type: 'pathsim.events.Schedule', position: { x: 40, y: 20 }, params: {} };
	const note = { id: 'note', content: 'Note', position: { x: 80, y: 100 }, width: 110, height: 50 };
	graphStore.pasteGraph({ nodes: [], connections: [wire], events: [event], annotations: [note] });
	const path = graphStore.getCurrentPath();
	const before = graphAt(path);
	selectedNodeIds.set(new Set([source.id, target.id, event.id, note.id]));
	clipboardStore.duplicate();
	const after = graphAt(path);
	const [a, b] = after.nodes.slice(-2);
	expect(after.events).toHaveLength(2);
	expect(after.annotations).toHaveLength(2);
	expect(after.connections[1]).toMatchObject({
		sourceNodeId: a.id, targetNodeId: b.id, label: 'signal',
		waypoints: [{ position: { x: point.position.x + DUPLICATE_OFFSET.x, y: point.position.y + DUPLICATE_OFFSET.y } }]
	});
	expect(after.connections[1].waypoints![0].id).not.toBe(point.id);
	expect(after.nodes).toHaveLength(before.nodes.length + 2);
	expect(clipboardStore.hasContent()).toBe(false);
	expect(historyStore.undo()).toBe(true);
	expect(graphAt(path)).toEqual(before);
	expect(historyStore.undo()).toBe(false);
	expect(historyStore.redo()).toBe(true);
	expect(graphAt(path)).toEqual(after);
});

it('cancels a pending paste when the destination changes', async () => {
	const sub = graphStore.addNode('Subsystem', { x: 0, y: 0 })!;
	const note = graphStore.addAnnotation({ x: 0, y: 0 });
	selectedNodeIds.set(new Set([note]));
	let resolve!: (value: string) => void;
	const readText = () => new Promise<string>(done => { resolve = done; });
	vi.stubGlobal('navigator', { clipboard: { readText, writeText: vi.fn() } });
	await clipboardStore.copy();
	const before = graphStore.toJSON();
	const pending = clipboardStore.paste({ x: 50, y: 50 });
	graphStore.drillDown(sub.id);
	resolve('');
	await pending;
	expect(graphStore.toJSON()).toEqual(before);
	expect(historyStore.undo()).toBe(false);
});
