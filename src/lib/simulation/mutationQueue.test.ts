import { afterEach, expect, it } from 'vitest';
import { graphStore } from '$lib/model/graph';
import { removeItems } from '$lib/model/edits';
import { historyStore } from '$lib/model/history';
import { createPorts } from '$lib/model/graph/helpers';
import { flushQueue, initMappings } from '$lib/simulation/mutationQueue';

afterEach(() => {
	initMappings(new Map(), new Map());
	historyStore.clear();
	graphStore.clear();
});

it('queues live connections by PathSim port key', () => {
	const node = (id: string) => ({
		id, type: 'Filter', name: id, position: { x: 0, y: 0 }, params: {},
		inputs: createPorts(id, 'input', [{ name: 'signal', key: 'in' }]),
		outputs: createPorts(id, 'output', [{ name: 'first' }, { name: 'filtered', key: 'out' }])
	});
	graphStore.fromJSON({ nodes: [node('a'), node('b')], connections: [] });
	initMappings(new Map([['a', 'source'], ['b', 'target']]), new Map());

	const wire = graphStore.addConnection('a', 1, 'b', 0)!;
	removeItems([], [wire.id]);

	const payload = flushQueue()!.slice('_apply_mutations('.length, -1);
	const commands = JSON.parse(JSON.parse(payload));
	expect(commands).toMatchObject([
		{ type: 'add_connection', sourceVar: 'source', sourcePort: 'out', targetVar: 'target', targetPort: 'in' },
		{ type: 'remove_connection', var: commands[0].var }
	]);
});

it('coalesces runtime parameters and keeps layout changes out of the queue', () => {
	const gain = graphStore.addNode('Amplifier', { x: 0, y: 0 })!;
	initMappings(new Map([[gain.id, 'gain']]), new Map());
	graphStore.updateNodeParams(gain.id, { gain: '1', _rotation: 90 });
	graphStore.updateNodeParams(gain.id, { gain: '2', _hidden: true });
	const payload = flushQueue()!.slice('_apply_mutations('.length, -1);
	expect(JSON.parse(JSON.parse(payload))).toEqual([
		{ type: 'set_param', var: 'gain', param: 'gain', value: '2' }
	]);
	expect(flushQueue()).toBeNull();
});
