import { describe, it, expect } from 'vitest';
import { paramChoices } from './params';

const modes = ['"warn"', '"raise"', '"clamp"'];

describe('choices of a parameter with a fixed set of values', () => {
	it('shows the set value, else the default', () => {
		expect(paramChoices(modes, '"clamp"', '"warn"')).toEqual({ selected: '"clamp"', options: modes });
		expect(paramChoices(modes, '', '"warn"')).toEqual({ selected: '"warn"', options: modes });
		expect(paramChoices(modes, undefined, '"warn"')).toEqual({ selected: '"warn"', options: modes });
	});

	it('keeps a value that is none of the options, as in models saved before the options', () => {
		expect(paramChoices(modes, "'clamp'", '"warn"')).toEqual({ selected: "'clamp'", options: ["'clamp'", ...modes] });
		expect(paramChoices(modes, undefined, null)).toEqual({ selected: 'None', options: ['None', ...modes] });
	});
});
