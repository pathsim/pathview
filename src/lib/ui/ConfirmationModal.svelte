<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import { confirmationStore } from './confirmation';
	import Icon from './Icon.svelte';
	import DialogShell from './DialogShell.svelte';
</script>

<DialogShell
	open={!!$confirmationStore}
	onClose={confirmationStore.cancel}
	ariaLabelledby="confirmation-title"
	ariaDescribedby="confirmation-message"
	role="alertdialog"
	dialogClass="confirmation-dialog glass-panel"
>
	{#if $confirmationStore}
		<div class="dialog-header">
			<span id="confirmation-title">{$confirmationStore.title}</span>
			<button type="button" class="icon-btn" onclick={confirmationStore.cancel} aria-label="Close">
				<Icon name="x" />
			</button>
		</div>

		<div class="dialog-body">
			<p id="confirmation-message">{$confirmationStore.message}</p>
		</div>

		<div class="dialog-actions">
			<button type="button" class="ghost" onclick={confirmationStore.cancel}>
				{$confirmationStore.cancelText}
			</button>
			<button type="button" data-initial-focus onclick={confirmationStore.confirm}>
				{$confirmationStore.confirmText}
			</button>
		</div>
	{/if}
</DialogShell>

<style>
	:global(.confirmation-dialog) {
		width: min(90%, var(--confirmation-width));
		max-height: calc(100dvh - 2 * var(--space-sm));
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.dialog-body {
		overflow: auto;
		overflow-wrap: anywhere;
		padding: var(--space-md);
	}

	.dialog-body p {
		margin: 0;
		font-size: var(--font-sm);
		color: var(--text-muted);
		line-height: 1.5;
		white-space: pre-wrap;
	}

	.dialog-actions {
		display: flex;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: var(--space-sm);
		padding: var(--space-sm) var(--space-md) var(--space-md);
	}

	.dialog-actions button {
		padding: var(--space-sm) var(--space-md);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		font-size: var(--font-base);
		font-weight: 500;
		cursor: pointer;
		transition: all var(--transition-fast);
	}

	.dialog-actions button.ghost {
		background: transparent;
		color: var(--text-muted);
	}

	.dialog-actions button.ghost:hover {
		background: var(--surface-hover);
		color: var(--text);
		border-color: var(--border-focus);
	}

	.dialog-actions button:not(.ghost) {
		background: var(--surface-raised);
		color: var(--text);
	}

	.dialog-actions button:not(.ghost):hover {
		background: var(--surface-hover);
		border-color: var(--border-focus);
	}
</style>
