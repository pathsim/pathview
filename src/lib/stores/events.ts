import { get } from 'svelte/store';
import type { EventInstance } from '$lib/events/types';
import type { Position } from '$lib/types';
import { eventRegistry } from '$lib/events/registry';
import { currentEvents, removeItem, updateCurrentGraph, updateItem } from './graph/state';
import { generateId } from './utils';

export const eventStore = {
	events: currentEvents,

	getEvent(id: string): EventInstance | undefined {
		return get(currentEvents).get(id);
	},

	addEvent(type: string, position: Position): EventInstance | null {
		const definition = eventRegistry.get(type);
		if (!definition) return null;
		const event = { id: generateId(), type, name: definition.name, position, params: {} };
		updateCurrentGraph(graph => ({ ...graph, events: [...(graph.events ?? []), event] }));
		return event;
	},

	removeEvent(id: string): void {
		removeItem('events', id);
	},

	updateEventPosition(id: string, position: Position): void {
		updateItem('events', id, event => ({ ...event, position: { ...position } }));
	},

	updateEventName(id: string, name: string): void {
		updateItem('events', id, event => ({ ...event, name }));
	},

	updateEventParams(id: string, params: Record<string, unknown>): void {
		updateItem('events', id, event => ({ ...event, params: { ...event.params, ...params } }));
	},

	updateEventColor(id: string, color: string | undefined): void {
		updateItem('events', id, event => ({ ...event, color }));
	}
};
