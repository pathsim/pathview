/**
 * Values of block parameters in their fields.
 *
 * A parameter value is a Python expression that the code generation writes
 * verbatim into the constructor call; an empty or missing value leaves the
 * default of the block.
 */

/** Text of a parameter value in its field, '' for an unset value */
export function formatParamValue(value: unknown): string {
	if (value === null || value === undefined) return '';
	if (typeof value === 'object') return JSON.stringify(value);
	return String(value);
}

/** Text of a parameter default, shown in place of an unset value (Python style) */
export function formatParamDefault(value: unknown): string {
	if (value === null || value === undefined) return 'None';
	if (typeof value === 'object') return JSON.stringify(value);
	return String(value);
}

/**
 * Choices of a parameter with a fixed set of values: the option its field
 * shows, the set value or else the default, and the options to pick from. A
 * shown value that is none of the options, such as an expression written by
 * hand into an older model, comes first, so that the field shows it and keeps it.
 */
export function paramChoices(
	options: string[],
	value: unknown,
	defaultValue: unknown
): { selected: string; options: string[] } {
	const selected = formatParamValue(value) || formatParamDefault(defaultValue);
	return { selected, options: options.includes(selected) ? options : [selected, ...options] };
}
