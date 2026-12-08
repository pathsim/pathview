import { describe, it, expect } from 'vitest';
import { buildLibrary, libraryModule } from './library';
import { defineNode } from './defineNode';

describe('libraryModule', () => {
	it('is the first component of the module below the import path', () => {
		expect(libraryModule('pathsim.blocks.sources', 'pathsim.blocks')).toBe('sources');
		expect(libraryModule('pathsim_chem.process.cstr', 'pathsim_chem')).toBe('process');
	});

	it('is empty at the package root and outside of the package', () => {
		expect(libraryModule('pathview_inline_x', 'pathview_inline_x')).toBe('');
		expect(libraryModule('pathsim.subsystem', 'pathsim.blocks')).toBe('');
		expect(libraryModule('pathsim.blocksmith', 'pathsim.blocks')).toBe('');
	});
});

describe('buildLibrary', () => {
	const block = (name: string, pkg: string, module: string) =>
		defineNode({ name, package: pkg, module, blockClass: name });

	it('groups by package and module, a group with one block is that block', () => {
		const library = buildLibrary([
			block('Sin', 'pathsim', 'math'),
			block('Integrator', 'pathsim', 'integrator'),
			block('Abs', 'pathsim', 'math'),
			block('CSTR', 'pathsim-chem', 'process'),
			block('Subsystem', 'pathsim', '')
		]);
		expect(library.map((pkg) => pkg.name)).toEqual(['pathsim', 'pathsim-chem']);
		const [pathsim, chem] = library;
		expect(pathsim.blocks.map((b) => b.name)).toEqual(['Integrator', 'Subsystem']);
		expect(pathsim.groups.map((g) => [g.name, g.blocks.map((b) => b.name)])).toEqual([['math', ['Abs', 'Sin']]]);
		expect(chem.blocks.map((b) => b.name)).toEqual(['CSTR']);
		expect(chem.groups).toEqual([]);
	});
});
