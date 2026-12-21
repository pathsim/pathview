import type { Dimensions, Rect, Viewport } from '@xyflow/svelte';
import { GRID_SIZE } from '$lib/constants/grid';
import { CANVAS_MIN_ZOOM } from '$lib/constants/layout';
import type { FitViewPadding } from '$lib/stores/viewActions';

export const MAX_FIT_ZOOM = 1.5;

/** Leave one grid cell around the model for handles and center it between the panels. */
export function editorViewport(bounds: Rect, canvas: Dimensions, panels: FitViewPadding): Viewport | null {
	const width = canvas.width - panels.left - panels.right;
	const height = canvas.height - panels.top - panels.bottom;
	if (width <= 0 || height <= 0) return null;

	const zoom = Math.max(CANVAS_MIN_ZOOM, Math.min(
		width / (bounds.width + 2 * GRID_SIZE),
		height / (bounds.height + 2 * GRID_SIZE),
		MAX_FIT_ZOOM
	));
	return {
		x: panels.left + width / 2 - (bounds.x + bounds.width / 2) * zoom,
		y: panels.top + height / 2 - (bounds.y + bounds.height / 2) * zoom,
		zoom
	};
}

export function visibleBounds({ x, y, zoom }: Viewport, canvas: Dimensions): Rect {
	return { x: -x / zoom, y: -y / zoom, width: canvas.width / zoom, height: canvas.height / zoom };
}
