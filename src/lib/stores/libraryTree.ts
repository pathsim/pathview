/**
 * Library Tree Store
 *
 * What is open in the block library: packages are open by default and stored
 * when collapsed, groups (`package/group`) are collapsed by default and stored
 * when open. Persists to localStorage.
 */

import { writable } from 'svelte/store';
import { browser } from '$app/environment';

const STORAGE_KEY = 'pathview-libraryTree';

export interface LibraryTreeState {
	closedPackages: Set<string>;
	openGroups: Set<string>;
}

/** Key of a group in its package */
export const groupKey = (pkg: string, group: string) => `${pkg}/${group}`;

function strings(value: unknown): Set<string> {
	return new Set(Array.isArray(value) ? value.filter((key) => typeof key === 'string') : []);
}

function getInitialValue(): LibraryTreeState {
	const empty = { closedPackages: new Set<string>(), openGroups: new Set<string>() };
	if (!browser) return empty;
	try {
		const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
		return { closedPackages: strings(stored.closedPackages), openGroups: strings(stored.openGroups) };
	} catch {
		return empty;
	}
}

const store = writable<LibraryTreeState>(getInitialValue());

store.subscribe((value) => {
	if (browser) {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({ closedPackages: [...value.closedPackages], openGroups: [...value.openGroups] })
		);
	}
});

function toggled(set: Set<string>, key: string): Set<string> {
	const next = new Set(set);
	if (!next.delete(key)) next.add(key);
	return next;
}

export const libraryTreeStore = {
	subscribe: store.subscribe,
	togglePackage(pkg: string): void {
		store.update((state) => ({ ...state, closedPackages: toggled(state.closedPackages, pkg) }));
	},
	toggleGroup(key: string): void {
		store.update((state) => ({ ...state, openGroups: toggled(state.openGroups, key) }));
	},
	/** Open every package and group, or collapse every package */
	setAll(open: boolean, packages: string[], groups: string[]): void {
		store.set(
			open
				? { closedPackages: new Set(), openGroups: new Set(groups) }
				: { closedPackages: new Set(packages), openGroups: new Set() }
		);
	}
};
