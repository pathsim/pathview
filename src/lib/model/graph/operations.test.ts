import { afterEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import '$lib/nodes';
import { graphStore } from './index';
import { graphAt } from './state';
import { removeItems } from '../edits';
import { historyStore } from '../history';

afterEach(() => {
	historyStore.clear();
	graphStore.clear();
});

function add(type: string) {
	return graphStore.addNode(type, { x: 0, y: 0 })!;
}

function enterSubsystem() {
	const subsystem = add('Subsystem');
	graphStore.drillDown(subsystem.id);
	return subsystem;
}

describe.each([0, 1, 2])('graph edits at depth %i', depth => {
	it('removes a block and all its wires together and preserves the previous graph', () => {
		for (let i = 0; i < depth; i++) enterSubsystem();
		const path = graphStore.getCurrentPath();
		const source = add('Constant');
		const target = add('Integrator');
		const wire = graphStore.addConnection(source.id, 0, target.id, 0)!;
		const before = graphAt(path);
		const dangling: string[] = [];
		const stop = graphStore.nodes.subscribe(nodes => {
			for (const c of graphAt(path).connections) {
				if (!nodes.has(c.sourceNodeId) || !nodes.has(c.targetNodeId)) dangling.push(c.id);
			}
		});
		removeItems([target.id]);
		stop();
		expect(dangling).toEqual([]);
		expect(graphAt(path).connections).toEqual([]);
		expect(before.connections).toEqual([wire]);
		expect(before.nodes).toContain(target);
		expect(graphStore.getNode(source.id)).toBe(source);
	});

	it('rejects invalid endpoints and redirects occupied inputs before growing parallel ports', () => {
		for (let i = 0; i < depth; i++) enterSubsystem();
		const source = add('Constant');
		const target = add('Integrator');
		const connect = (from: number, to: number) => graphStore.addConnection(source.id, from, target.id, to);
		expect(connect(-1, 0)).toBeNull();
		expect(connect(0, 0.5)).toBeNull();
		expect(connect(0, 0)?.targetPortIndex).toBe(0);
		expect(connect(1, 0)).toBeNull();
		expect(graphStore.getNode(target.id)!.inputs).toHaveLength(1);
		graphStore.addInputPort(target.id);
		expect(connect(0, 0)?.targetPortIndex).toBe(1);
		expect(connect(0, 0)?.targetPortIndex).toBe(2);
		expect(graphStore.getNode(target.id)!.outputs).toHaveLength(3);
		expect(get(graphStore.connections)).toHaveLength(3);
	});
});

describe.each(['inside', 'outside'])('editing a nested subsystem from %s', side => {
	it('keeps interface metadata on the parent and removes wires on both sides of a port', () => {
		enterSubsystem();
		const source = add('Constant');
		const inner = add('Subsystem');
		graphStore.addInputPort(inner.id);
		graphStore.addConnection(source.id, 0, inner.id, 0);
		graphStore.drillDown(inner.id);
		const iface = inner.graph!.nodes[0];
		const target = add('Integrator');
		graphStore.addConnection(iface.id, 0, target.id, 0);
		graphStore.updateNodeName(iface.id, 'Filter');
		graphStore.updateNodePortName(iface.id, 'output', 0, 'signal');
		expect(graphStore.getNode(iface.id)!.outputs[0].name).toBe('signal');
		expect(graphStore.getAllConnections()).toHaveLength(2);
		if (side === 'inside') expect(graphStore.removeOutputPort(iface.id)).toBe(true);
		graphStore.drillUp();
		if (side === 'outside') expect(graphStore.removeInputPort(inner.id)).toBe(true);
		expect(graphStore.getNode(inner.id)).toMatchObject({ name: 'Filter', inputs: [] });
		expect(graphStore.getAllConnections()).toEqual([]);
	});
});

it('validates bus wiring against the resolved target before extending a full input', () => {
	enterSubsystem();
	const source = add('Constant');
	const target = add('Integrator');
	const bus = add('BusCreator');
	expect(graphStore.addConnection(source.id, 0, target.id, 0)).not.toBeNull();
	const before = graphStore.toJSON();
	expect(graphStore.addConnection(bus.id, 0, target.id, 0)).toBeNull();
	expect(graphStore.toJSON()).toBe(before);
});

it('extends an occupied Interface input and adds the inner wire in a single snapshot', () => {
	enterSubsystem();
	const inner = enterSubsystem();
	const iface = inner.graph!.nodes[0];
	const source = add('Constant');
	graphStore.addInputPort(iface.id);
	graphStore.addConnection(source.id, 0, iface.id, 0);
	const seen: number[][] = [];
	const stop = graphStore.root.subscribe(root => {
		const owner = root.nodes[0].graph!.nodes.find(n => n.id === inner.id)!;
		seen.push([owner.outputs.length, owner.graph!.connections.length]);
	});
	graphStore.addConnection(source.id, 0, iface.id, 0);
	stop();
	expect(seen).toEqual([[1, 1], [2, 2]]);
	expect(graphStore.getNode(iface.id)!.inputs).toHaveLength(2);
	expect(graphAt(graphStore.getCurrentPath()).nodes.find(n => n.id === iface.id)!.inputs).toEqual([]);
});

it('applies delayed port changes to the original level and keeps the open sibling intact', () => {
	enterSubsystem();
	enterSubsystem();
	const path = graphStore.getCurrentPath();
	const splitter = add('Splitter');
	graphStore.setDerivedPorts(path, splitter.id, { inputs: ['in'], outputs: ['left', 'right'] });
	const target = add('Integrator');
	const wire = graphStore.addConnection(splitter.id, 1, target.id, 0)!;
	const note = graphStore.addAnnotation({ x: 10, y: 30 });
	graphStore.drillUp();
	const sibling = enterSubsystem();
	const visible = graphAt(graphStore.getCurrentPath());
	const updates: number[] = [];
	const stop = graphStore.nodes.subscribe(nodes => updates.push(nodes.size));
	graphStore.setDerivedPorts(path, splitter.id, { inputs: ['in'], outputs: ['right'] });
	stop();
	expect(graphAt(path).connections).toEqual([{ ...wire, sourcePortIndex: 0 }]);
	expect(graphAt(path).annotations?.map(a => a.id)).toEqual([note]);
	expect(graphStore.getCurrentPath()).toEqual([path[0], sibling.id]);
	expect(graphAt(graphStore.getCurrentPath())).toBe(visible);
	expect(updates).toHaveLength(1);
});
