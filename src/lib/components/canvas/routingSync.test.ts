import { afterEach, expect, it, vi } from 'vitest';
import type { Node } from '@xyflow/svelte';
import { routingStore } from '$lib/stores/routing';
import { createRoutingSync } from './routingSync';

afterEach(() => {
	vi.restoreAllMocks();
	routingStore.reset();
});

it('routes a moved selection at both final endpoints without scanning the scene', () => {
	const blocks: Node[] = ['a', 'b', 'c', 'd'].map((id, i) => ({
		id, type: 'pathview', position: { x: 200 * i, y: 0 }, data: { inputs: [{}], outputs: [{}] }
	}));
	const blockNodes = vi.fn(() => blocks);
	const connections = vi.fn(() => [
		{ id: 'ab', sourceNodeId: 'a', sourcePortIndex: 0, targetNodeId: 'b', targetPortIndex: 0 },
		{ id: 'cd', sourceNodeId: 'c', sourcePortIndex: 0, targetNodeId: 'd', targetPortIndex: 0 }
	]);
	const sync = createRoutingSync({
		blockNodes, connections, node: id => blocks.find(n => n.id === id), visibleBounds: () => null
	});
	const send = vi.spyOn(routingStore, 'send').mockImplementation(() => {});
	sync.syncAll();
	const initial = send.mock.calls[0][0].requests;
	expect(initial.map(r => r.id)).toEqual(['ab', 'cd']);

	const moved = blocks.slice(0, 2).map(node => ({ ...node, position: { ...node.position, y: 50 } }));
	sync.syncMoved(moved);
	sync.syncMoved(moved); // The final drag event and drag stop can report the same position.
	expect(blockNodes).toHaveBeenCalledOnce();
	expect(connections).toHaveBeenCalledOnce();
	expect(send).toHaveBeenCalledTimes(2);
	const delta = send.mock.calls[1][0];
	expect(delta.nodes.map(([id]) => id)).toEqual(['a', 'b']);
	expect(delta.requests.map(r => r.id)).toEqual(['ab']);
	expect(delta.requests[0].source.position.y).toBe(initial[0].source.position.y + 50);
	expect(delta.requests[0].target.position.y).toBe(initial[0].target.position.y + 50);
});
