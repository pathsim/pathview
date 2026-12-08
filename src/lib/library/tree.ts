/**
 * Library tree of the block and event libraries
 *
 * A library follows the Python package hierarchy: the package, then the
 * module or subpackage of the package that defines a block or event, then the
 * block or event. The items of a module with a single item stand at the top
 * of their package, without a group.
 */

/** A block or event type as the library places it */
export interface LibraryItem {
	name: string;
	/** Python package ('pathsim' or a toolbox name) */
	package: string;
	/** Module or subpackage of the package, see `libraryModule` */
	module: string;
	description: string;
}

/**
 * Module or subpackage of a package that defines a class: the first component
 * of the defining module (`cls.__module__`) relative to the import path of the
 * package, '' for a class at the package root or outside of it
 */
export function libraryModule(module: string, importPath: string): string {
	if (!module.startsWith(importPath + '.')) return '';
	return module.slice(importPath.length + 1).split('.')[0];
}

/** A module or subpackage with more than one item */
export interface LibraryGroup<T extends LibraryItem> {
	name: string;
	items: T[];
}

/** A package: its items without a group, then its groups, each sorted by name */
export interface LibraryPackage<T extends LibraryItem> {
	name: string;
	items: T[];
	groups: LibraryGroup<T>[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** Library tree of the given items, packages in the order they first appear */
export function buildLibrary<T extends LibraryItem>(definitions: T[]): LibraryPackage<T>[] {
	const packages = new Map<string, Map<string, T[]>>();
	for (const def of definitions) {
		const modules = packages.get(def.package) ?? new Map<string, T[]>();
		packages.set(def.package, modules);
		modules.set(def.module, [...(modules.get(def.module) ?? []), def]);
	}

	return Array.from(packages, ([name, modules]) => {
		const items: T[] = [];
		const groups: LibraryGroup<T>[] = [];
		for (const [module, defs] of modules) {
			if (module && defs.length > 1) groups.push({ name: module, items: defs.sort(byName) });
			else items.push(...defs);
		}
		return { name, items: items.sort(byName), groups: groups.sort(byName) };
	});
}
