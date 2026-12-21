import { afterEach, expect, it, vi } from 'vitest';
import '$lib/nodes';
import { graphStore } from '$lib/model/graph';
import * as installer from '$lib/toolbox/installer';
import type { IntrospectedPorts } from '$lib/types/nodes';

afterEach(() => {
	vi.restoreAllMocks();
	graphStore.clear();
});

it('ignores a stale Python result after a newer edit and navigation', async () => {
	const pending: ((ports: IntrospectedPorts) => void)[] = [];
	vi.spyOn(installer, 'introspectBlockPorts').mockImplementation(() =>
		new Promise(resolve => pending.push(resolve))
	);
	const sub = graphStore.addNode('Subsystem', { x: 0, y: 0 })!;
	graphStore.drillDown(sub.id);
	const splitter = graphStore.addNode('Splitter', { x: 0, y: 0 })!;
	graphStore.updateNodeParams(splitter.id, { fractions: '[0.5, 0.5]' });
	graphStore.updateNodeParams(splitter.id, { fractions: '[0.3, 0.3, 0.4]' });
	graphStore.drillUp();
	expect(pending).toHaveLength(2);
	pending[1]({ inputs: ['in'], outputs: ['a', 'b', 'c'] });
	await Promise.resolve();
	pending[0]({ inputs: ['in'], outputs: ['a', 'b'] });
	await Promise.resolve();
	const graph = graphStore.getNode(sub.id)!.graph!;
	expect(graph.nodes.find(n => n.id === splitter.id)!.outputs.map(p => p.key)).toEqual(['a', 'b', 'c']);
	expect(graphStore.isAtRoot()).toBe(true);
});
