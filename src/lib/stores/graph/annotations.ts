import { get } from 'svelte/store';
import type { Annotation } from '$lib/nodes/types';
import type { Position } from '$lib/types';
import { generateId } from '$lib/stores/utils';
import { currentAnnotations, removeItem, updateCurrentGraph, updateItem } from './state';

// Font size constants for annotations
export const ANNOTATION_FONT_SIZE = {
	DEFAULT: 11,
	MIN: 8,
	MAX: 24,
	STEP: 1
} as const;

/**
 * Add an annotation to the current graph context
 */
export function addAnnotation(position: Position): string {
	const id = generateId();
	const annotation: Annotation = {
		id,
		position,
		content: '',
		width: 200,
		height: 100,
		fontSize: ANNOTATION_FONT_SIZE.DEFAULT
	};

	updateCurrentGraph(graph => ({ ...graph, annotations: [...(graph.annotations ?? []), annotation] }));
	return id;
}

export function updateAnnotation(id: string, updates: Partial<Annotation>): void {
	updateItem('annotations', id, a => ({ ...a, ...updates }));
}

export function updateAnnotationPosition(id: string, position: Position): void {
	updateAnnotation(id, { position });
}

export function removeAnnotation(id: string): void {
	removeItem('annotations', id);
}

export function getAnnotation(id: string): Annotation | undefined {
	return get(currentAnnotations).get(id);
}
