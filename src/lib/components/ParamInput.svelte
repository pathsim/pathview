<!--
	Field of a block parameter: a dropdown for a parameter with a fixed set of
	values, else a text field for a Python expression. Further attributes, such
	as the id, go to the field.
-->
<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import type { ParamDefinition } from '$lib/nodes/types';
	import { paramInput } from '$lib/actions/paramInput';
	import { formatParamDefault, formatParamValue, paramChoices } from '$lib/nodes/params';

	interface Props extends Omit<HTMLAttributes<HTMLElement>, 'onchange'> {
		param: ParamDefinition;
		value: unknown;
		/** Commits the new value, a Python expression */
		onchange: (value: string) => void;
	}

	let { param, value, onchange, ...rest }: Props = $props();
</script>

{#if param.options?.length}
	{@const choices = paramChoices(param.options, value, param.default)}
	<select {...rest} value={choices.selected} onchange={(e) => onchange(e.currentTarget.value)}>
		{#each choices.options as option (option)}
			<option value={option}>{option}</option>
		{/each}
	</select>
{:else}
	<input
		{...rest}
		type="text"
		value={formatParamValue(value)}
		placeholder={formatParamDefault(param.default)}
		onchange={(e) => onchange(e.currentTarget.value)}
		use:paramInput
	/>
{/if}
