<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import type { Snippet } from 'svelte';
	import { activateOverlay, containTab } from './overlay';

	interface Props {
		open: boolean;
		onClose: () => void;
		ariaLabelledby?: string;
		ariaLabel?: string;
		ariaDescribedby?: string;
		dataTour?: string;
		role?: 'dialog' | 'alertdialog';
		closeOnEscape?: boolean;
		closeOnBackdrop?: boolean;
		backdropFadeDuration?: number;
		dialogScaleDuration?: number;
		backdropClass?: string;
		dialogClass?: string;
		dialogStyle?: string;
		children: Snippet;
	}

	let {
		open,
		onClose,
		ariaLabelledby,
		ariaLabel,
		ariaDescribedby,
		dataTour,
		role = 'dialog',
		closeOnEscape = true,
		closeOnBackdrop = true,
		backdropFadeDuration = 150,
		dialogScaleDuration = 150,
		backdropClass = 'dialog-backdrop',
		dialogClass = 'dialog glass-panel',
		dialogStyle,
		children
	}: Props = $props();

	function handleBackdropClick(e: MouseEvent) {
		if (!closeOnBackdrop) return;
		if (e.target === e.currentTarget) onClose();
	}

	let panel = $state<HTMLDivElement>();

	$effect(() => {
		if (!open || !panel) return;
		const node = panel;
		return activateOverlay(node, (event) => {
			if (event.key === 'Tab') containTab(node, event);
			if (event.key === 'Escape' && closeOnEscape) {
				event.preventDefault();
				onClose();
			}
		});
	});
</script>

{#if open}
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		class={backdropClass}
		transition:fade={{ duration: backdropFadeDuration }}
		onclick={handleBackdropClick}
		role="presentation"
	>
		<div
			bind:this={panel}
			class={dialogClass}
			style={dialogStyle}
			data-tour={dataTour}
			transition:scale={{ start: 0.95, duration: dialogScaleDuration, easing: cubicOut }}
			{role}
			tabindex="-1"
			aria-modal="true"
			aria-label={ariaLabel}
			aria-labelledby={ariaLabelledby}
			aria-describedby={ariaDescribedby}
		>
			{@render children()}
		</div>
	</div>
{/if}
