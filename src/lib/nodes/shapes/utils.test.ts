import { describe, it, expect } from 'vitest';
import { getShapeCssClass } from './utils';
import { defineNode } from '$lib/nodes/defineNode';

describe('getShapeCssClass', () => {
	const node = (inputs: string[], outputs: string[], hasEvents = false) =>
		defineNode({ name: 'B', package: 'pathsim', blockClass: 'B', inputs, outputs, hasEvents });

	it('draws sources and sinks as pills, also those with internal events', () => {
		expect(getShapeCssClass(node([], ['out'], true))).toBe('shape-pill');
		expect(getShapeCssClass(node(['in'], []))).toBe('shape-pill');
	});

	it('draws the other blocks with internal events in the mixed shape', () => {
		expect(getShapeCssClass(node(['in'], ['out'], true))).toBe('shape-mixed');
		expect(getShapeCssClass(node(['in'], ['out']))).toBe('shape-rect');
	});
});
