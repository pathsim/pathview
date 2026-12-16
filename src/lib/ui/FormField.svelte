<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tooltip } from './Tooltip.svelte';

	interface Props {
		id: string;
		label: string;
		help?: string;
		children: Snippet<[{ id: string; 'aria-describedby'?: string }]>;
	}

	let { id, label, help, children }: Props = $props();
	const description = $props.id();
</script>

<div class="form-field">
	<label for={id}>
		{label}
		{#if help}
			<span class="help-icon" aria-hidden="true" use:tooltip={help}>?</span>
		{/if}
	</label>
	{#if help}
		<span id={description} hidden>{help}</span>
	{/if}
	{@render children({ id, 'aria-describedby': help ? description : undefined })}
</div>

<style>
	.form-field {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}

	label {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		font-size: var(--font-base);
		color: var(--text-muted);
	}
</style>
