import { describe, it, expect } from 'vitest';
import { buildLibrary, libraryModule } from './tree';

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
	const block = (name: string, pkg: string, module: string) => ({ name, package: pkg, module, description: '' });

	it('groups by package and module, the item of a single-item module without a group', () => {
		const library = buildLibrary([
			block('Sin', 'pathsim', 'math'),
			block('Integrator', 'pathsim', 'integrator'),
			block('Abs', 'pathsim', 'math'),
			block('CSTR', 'pathsim-chem', 'process'),
			block('Subsystem', 'pathsim', '')
		]);
		expect(library.map((pkg) => pkg.name)).toEqual(['pathsim', 'pathsim-chem']);
		const [pathsim, chem] = library;
		expect(pathsim.items.map((b) => b.name)).toEqual(['Integrator', 'Subsystem']);
		expect(pathsim.groups.map((g) => [g.name, g.items.map((b) => b.name)])).toEqual([['math', ['Abs', 'Sin']]]);
		expect(chem.items.map((b) => b.name)).toEqual(['CSTR']);
		expect(chem.groups).toEqual([]);
	});
});
