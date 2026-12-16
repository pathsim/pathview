// SPDX-License-Identifier: MIT
// The top offset includes the editor toolbar and its margins.
export const NAV_HEIGHT = 68;
export const PANEL_GAP = 12;
export const PANEL_TOGGLES_WIDTH = 52;
export const PANEL_HEIGHT = 280;
export const MIN_PANEL_HEIGHT = 150;
export const MIN_BOTTOM_WIDTH = 300;

export function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value));
}

// A hidden panel contributes zero height. Never overwrite the preferred
// heights or split ratio when the viewport temporarily constrains them.
export function bottomPanels(
	width: number, height: number, ratio: number,
	consoleHeight: number, plotHeight: number, hasSidePanel: boolean
) {
	const totalWidth = Math.max(0, width - PANEL_TOGGLES_WIDTH - 3 * PANEL_GAP);
	const both = consoleHeight > 0 && plotHeight > 0;
	const stacked = both && totalWidth < 2 * MIN_BOTTOM_WIDTH;
	const split = both && !stacked;
	const rows = stacked ? 2 : 1;
	const space = Math.max(0, height - NAV_HEIGHT - (rows + Number(hasSidePanel)) * PANEL_GAP);
	const reserved = hasSidePanel ? Math.min(MIN_PANEL_HEIGHT, space / (rows + 1)) : 0;
	const maxHeight = Math.floor((space - reserved) / rows);
	const maxWidth = totalWidth - MIN_BOTTOM_WIDTH;
	const left = clamp(Math.round(totalWidth * ratio), MIN_BOTTOM_WIDTH, maxWidth);
	const lower = Math.min(consoleHeight, maxHeight);
	const upper = Math.min(plotHeight, maxHeight);
	const offset = stacked ? lower + PANEL_GAP : 0;
	const occupied = Math.max(lower, offset + upper);
	const clearance = occupied ? occupied + PANEL_GAP : 0;
	const limits = split ? { minWidth: MIN_BOTTOM_WIDTH, maxWidth } : {};

	return {
		totalWidth,
		console: {
			...limits, maxHeight, height: lower,
			position: split ? 'bottom-left' as const : 'bottom' as const,
			width: split ? left : undefined
		},
		plot: {
			...limits, maxHeight, height: upper, bottomOffset: offset,
			position: split ? 'bottom-right' as const : 'bottom' as const,
			width: split ? totalWidth - left : undefined
		},
		clearance,
		// A wide side panel can extend over both bottom panels.
		sideClearance(onLeft: boolean, panelWidth: number) {
			if (!split || panelWidth > (onLeft ? left : totalWidth - left)) return clearance;
			return (onLeft ? lower : upper) + PANEL_GAP;
		}
	};
}
