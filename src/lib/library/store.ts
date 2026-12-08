/**
 * Library Tree Store
 *
 * What is open in a library: packages are open by default and stored when
 * collapsed, groups (`package/group`) are collapsed by default and stored when
 * open. One store per library, persisted to localStorage under its name.
 */

import { writable, type Readable } from 'svelte/store';
import { browser } from '$app/environment';

export interface LibraryTreeState {
	closedPackages: Set<string>;
	openGroups: Set<string>;
}

/** Key of a group in its package */
export const groupKey = (pkg: string, group: string) => `${pkg}/${group}`;

function strings(value: unknown): Set<string> {
	return new Set(Array.isArray(value) ? value.filter((key) => typeof key === 'string') : []);
}

function getInitialValue(storageKey: string): LibraryTreeState {
	const empty = { closedPackages: new Set<string>(), openGroups: new Set<string>() };
	if (!browser) return empty;
	try {
		const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
		return { closedPackages: strings(stored.closedPackages), openGroups: strings(stored.openGroups) };
	} catch {
		return empty;
	}
}

function toggled(set: Set<string>, key: string): Set<string> {
	const next = new Set(set);
	if (!next.delete(key)) next.add(key);
	return next;
}

export interface LibraryTreeStore extends Readable<LibraryTreeState> {
	togglePackage(pkg: string): void;
	toggleGroup(key: string): void;
	/** Open every package and group, or collapse every package */
	setAll(open: boolean, packages: string[], groups: string[]): void;
}

/** Store of the library with this name, 'blocks' or 'events' */
export function createLibraryTreeStore(name: string): LibraryTreeStore {
	const storageKey = `pathview-libraryTree-${name}`;
	const store = writable<LibraryTreeState>(getInitialValue(storageKey));

	store.subscribe((value) => {
		if (browser) {
			localStorage.setItem(
				storageKey,
				JSON.stringify({ closedPackages: [...value.closedPackages], openGroups: [...value.openGroups] })
			);
		}
	});

	return {
		subscribe: store.subscribe,
		togglePackage(pkg) {
			store.update((state) => ({ ...state, closedPackages: toggled(state.closedPackages, pkg) }));
		},
		toggleGroup(key) {
			store.update((state) => ({ ...state, openGroups: toggled(state.openGroups, key) }));
		},
		setAll(open, packages, groups) {
			store.set(
				open
					? { closedPackages: new Set(), openGroups: new Set(groups) }
					: { closedPackages: new Set(packages), openGroups: new Set() }
			);
		}
	};
}
