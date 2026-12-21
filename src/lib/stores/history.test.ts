import { afterEach, expect, it } from 'vitest';
import { registerSubsystemNodes } from '$lib/nodes/subsystem';
import { graphStore } from './graph';
import { historyStore } from './history';

registerSubsystemNodes();

afterEach(() => {
	historyStore.clear();
	graphStore.clear();
});

it('preserves both history directions and the open subsystem on a rejected connection', () => {
	const sub = graphStore.addNode('Subsystem', { x: 0, y: 0 })!;
	graphStore.drillDown(sub.id);
	const source = graphStore.addNode('Constant', { x: 0, y: 0 })!;
	const target = graphStore.addNode('PT1', { x: 100, y: 0 })!;
	const connect = () => historyStore.mutate(() => graphStore.addConnection(source.id, 0, target.id, 0));
	const wire = connect()!;
	historyStore.mutate(() => graphStore.removeConnection(wire.id));
	historyStore.undo();

	expect(connect()).toBeNull();
	expect(historyStore.redo()).toBe(true);
	expect(graphStore.toJSON().nodes[0].graph!.connections).toEqual([]);
	historyStore.undo();
	expect(graphStore.toJSON().nodes[0].graph!.connections).toEqual([wire]);
	historyStore.undo();
	expect(graphStore.toJSON().nodes[0].graph!.connections).toEqual([]);
	expect(historyStore.undo()).toBe(false);
	expect(graphStore.getCurrentPath()).toEqual([sub.id]);
});

it('undoes a new wire and the variable input it required together', () => {
	const source = graphStore.addNode('Constant', { x: 0, y: 0 })!;
	const target = graphStore.addNode('Adder', { x: 100, y: 0 })!;
	graphStore.updateNodeParams(target.id, { operations: '+-' });
	graphStore.updateNodePortName(target.id, 'input', 0, 'reference');
	graphStore.addConnection(source.id, 0, target.id, 0);
	const before = graphStore.toJSON();
	const connect = (port: number) => historyStore.mutate(() => graphStore.addConnection(source.id, port, target.id, 0));
	expect(connect(source.outputs.length)).toBeNull();
	expect(graphStore.toJSON()).toEqual(before);
	expect(connect(0)?.targetPortIndex).toBe(1);
	const after = graphStore.toJSON();
	expect(graphStore.getNode(target.id)?.inputs).toHaveLength(2);
	historyStore.undo();
	expect(graphStore.toJSON()).toEqual(before);
	expect(historyStore.undo()).toBe(false);
	historyStore.redo();
	expect(graphStore.toJSON()).toEqual(after);
});

it('ignores a drag back to the original position and edits that leave the same values', () => {
	const node = graphStore.addNode('Integrator', { x: 0, y: 0 })!;
	const move = () => historyStore.mutate(() => graphStore.updateNodePosition(node.id, { x: 50, y: 0 }));
	move();
	historyStore.undo();

	historyStore.beginDrag();
	move();
	graphStore.updateNodePosition(node.id, node.position);
	historyStore.endDrag();
	historyStore.beginDrag();
	move();
	historyStore.cancelDrag();
	expect(graphStore.getNode(node.id)?.position).toEqual(node.position);
	historyStore.mutate(() => graphStore.updateNodeName(node.id, node.name));
	historyStore.mutate(() => graphStore.updateNodeColor(node.id, undefined));
	historyStore.mutate(() => graphStore.removeNode('missing'));

	expect(historyStore.undo()).toBe(false);
	expect(historyStore.redo()).toBe(true);
	expect(graphStore.getNode(node.id)?.position).toEqual({ x: 50, y: 0 });
});

it('rolls back a partial edit when a nested operation throws', () => {
	const id = graphStore.addAnnotation({ x: 0, y: 0 });
	const before = graphStore.toJSON();
	const edit = () => historyStore.mutate(() => {
		graphStore.updateAnnotation(id, { content: 'partial' });
		historyStore.mutate(() => { throw new Error('Rejected'); });
	});

	expect(edit).toThrow('Rejected');
	expect(graphStore.toJSON()).toEqual(before);
	expect(historyStore.undo()).toBe(false);
});

it('replaces redo with one undo step for a group of nested edits', () => {
	historyStore.mutate(() => graphStore.addNode('Constant', { x: 0, y: 0 }));
	historyStore.undo();
	const node = historyStore.mutate(() => {
		const added = graphStore.addNode('Integrator', { x: 0, y: 0 })!;
		historyStore.mutate(() => graphStore.updateNodeName(added.id, 'Velocity'));
		return added;
	});

	expect(historyStore.redo()).toBe(false);
	expect(historyStore.undo()).toBe(true);
	expect(graphStore.toJSON().nodes).toEqual([]);
	expect(historyStore.undo()).toBe(false);
	historyStore.redo();
	expect(graphStore.getNode(node.id)?.name).toBe('Velocity');
});
