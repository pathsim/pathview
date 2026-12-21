/**
 * Graph store - Navigation operations
 */

import { get } from 'svelte/store';
import { currentPath, rootGraph, selectedNodeIds } from './state';
import { subsystemsOnPath } from './helpers';
import { triggerFitView } from '$lib/stores/viewActions';

export function drillDown(subsystemId: string): void {
	navigateToPath([...get(currentPath), subsystemId]);
}

export function drillUp(): void {
	navigateToPath(get(currentPath).slice(0, -1));
}

export function navigateTo(level: number): void {
	navigateToPath(get(currentPath).slice(0, level));
}

export function navigateToPath(path: string[]): void {
	const current = get(currentPath);
	if (path.length === current.length && path.every((id, i) => id === current[i])) return;
	if (subsystemsOnPath(get(rootGraph).nodes, path).length !== path.length) return;
	currentPath.set([...path]);
	selectedNodeIds.set(new Set());
	triggerFitView();
}

/**
 * Check if at root level
 */
export function isAtRoot(): boolean {
	return get(currentPath).length === 0;
}

/**
 * Get the current navigation path
 */
export function getCurrentPath(): string[] {
	return get(currentPath);
}
