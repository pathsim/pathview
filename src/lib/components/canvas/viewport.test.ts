import { describe, expect, it } from 'vitest';
import { GRID_SIZE } from '$lib/constants/grid';
import { editorViewport, visibleBounds } from './viewport';

const canvas = { width: 1200, height: 900 };
const panels = { left: 260, right: 80, top: 100, bottom: 40 };

describe('editor viewport', () => {
	it.each([
		{ width: 1600, height: 300 },
		{ width: 400, height: 1200 }
	])('centers a $width x $height model between the panels with room for handles', size => {
		const model = { ...size, x: -720, y: 120 };
		const { x, y, zoom } = editorViewport(model, canvas, panels)!;
		const left = x + (model.x - GRID_SIZE) * zoom - panels.left;
		const top = y + (model.y - GRID_SIZE) * zoom - panels.top;
		const right = canvas.width - panels.right - (x + (model.x + size.width + GRID_SIZE) * zoom);
		const bottom = canvas.height - panels.bottom - (y + (model.y + size.height + GRID_SIZE) * zoom);
		expect(left).toBeCloseTo(right);
		expect(top).toBeCloseTo(bottom);
		expect(Math.min(left, top)).toBeCloseTo(0);
	});

	it('falls back to the full canvas when the panels leave no space', () => {
		const model = { x: 0, y: 0, width: 200, height: 50 };
		expect(editorViewport(model, { ...canvas, width: panels.left + panels.right }, panels)).toBeNull();
	});

	it('maps the visible routing area back to the canvas corners at fractional zoom', () => {
		const viewport = { x: -38, y: 15, zoom: 0.75 };
		const { x, y, width, height } = visibleBounds(viewport, canvas);
		expect(x * viewport.zoom + viewport.x).toBeCloseTo(0);
		expect(y * viewport.zoom + viewport.y).toBeCloseTo(0);
		expect((x + width) * viewport.zoom + viewport.x).toBeCloseTo(canvas.width);
		expect((y + height) * viewport.zoom + viewport.y).toBeCloseTo(canvas.height);
	});
});
