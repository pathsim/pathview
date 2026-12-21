import { afterEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { NodeInstance } from '$lib/nodes/types';
import { clipboardStore } from './clipboard';
import { graphStore } from './graph';
import { selectedNodeIds } from './graph/state';
import { historyStore } from './history';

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
		graphStore.fromJSON([nested ? subsystem : original, other], []);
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
