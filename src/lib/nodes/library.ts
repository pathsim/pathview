/**
 * Block library tree
 *
 * The library follows the Python package hierarchy: the package, then the
 * module or subpackage of the package that defines a block, then the block.
 * A group that contains a single block is shown as that block.
 */

import type { NodeTypeDefinition } from './types';

/**
 * Module or subpackage of a package that defines a block: the first component
 * of the defining module (`cls.__module__`) relative to the import path of the
 * package, '' for a block at the package root or outside of it
 */
export function libraryModule(module: string, importPath: string): string {
	if (!module.startsWith(importPath + '.')) return '';
	return module.slice(importPath.length + 1).split('.')[0];
}

/** A module or subpackage with more than one block */
export interface LibraryGroup {
	name: string;
	blocks: NodeTypeDefinition[];
}

/** A package: its blocks without a group, then its groups, each sorted by name */
export interface LibraryPackage {
	name: string;
	blocks: NodeTypeDefinition[];
	groups: LibraryGroup[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** Library tree of the given blocks, packages in the order they first appear */
export function buildLibrary(definitions: NodeTypeDefinition[]): LibraryPackage[] {
	const packages = new Map<string, Map<string, NodeTypeDefinition[]>>();
	for (const def of definitions) {
		const modules = packages.get(def.package) ?? new Map<string, NodeTypeDefinition[]>();
		packages.set(def.package, modules);
		modules.set(def.module, [...(modules.get(def.module) ?? []), def]);
	}

	return Array.from(packages, ([name, modules]) => {
		const blocks: NodeTypeDefinition[] = [];
		const groups: LibraryGroup[] = [];
		for (const [module, defs] of modules) {
			if (module && defs.length > 1) groups.push({ name: module, blocks: defs.sort(byName) });
			else blocks.push(...defs);
		}
		return { name, blocks: blocks.sort(byName), groups: groups.sort(byName) };
	});
}
