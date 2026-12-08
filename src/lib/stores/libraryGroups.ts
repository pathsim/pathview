/**
 * Library Groups Store
 *
 * The groups of the block library that are open, by `package/module`.
 * Groups are collapsed by default. Persists to localStorage.
 */

import { writable } from 'svelte/store';
import { browser } from '$app/environment';

const STORAGE_KEY = 'pathview-libraryOpenGroups';

function getInitialValue(): Set<string> {
	if (!browser) return new Set();
	try {
		const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
		return new Set(Array.isArray(stored) ? stored.filter((key) => typeof key === 'string') : []);
	} catch {
		return new Set();
	}
}

const store = writable<Set<string>>(getInitialValue());

store.subscribe((value) => {
	if (browser) {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(value)));
	}
});

export const libraryGroupsStore = {
	subscribe: store.subscribe,
	toggle(key: string): void {
		store.update((open) => {
			const next = new Set(open);
			if (!next.delete(key)) next.add(key);
			return next;
		});
	}
};
