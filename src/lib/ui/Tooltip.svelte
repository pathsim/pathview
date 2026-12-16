<!-- SPDX-License-Identifier: MIT -->
<script lang="ts" module>
	import { writable } from 'svelte/store';

	interface TooltipState {
		text: string;
		shortcut?: string;
		maxWidth?: number;
		x: number;
		y: number;
		visible: boolean;
		position: 'bottom' | 'left' | 'right' | 'top';
	}

	export const tooltipStore = writable<TooltipState>({
		text: '',
		x: 0,
		y: 0,
		visible: false,
		position: 'bottom'
	});

	let showTimeout: ReturnType<typeof setTimeout> | null = null;
	let hideTimeout: ReturnType<typeof setTimeout> | null = null;

	export function showTooltip(
		text: string,
		element: HTMLElement,
		position: 'bottom' | 'left' | 'right' | 'top' = 'bottom',
		shortcut?: string,
		maxWidth?: number
	) {
		if (hideTimeout) {
			clearTimeout(hideTimeout);
			hideTimeout = null;
		}
		if (showTimeout) clearTimeout(showTimeout);

		showTimeout = setTimeout(() => {
			const rect = element.getBoundingClientRect();
			const tooltipMaxWidth = maxWidth ?? 240;
			const tooltipHeight = 28; // Estimated height for single-line tooltip
			const margin = 8; // Gap between element and tooltip
			const padding = 8; // Minimum distance from viewport edge

			// Calculate position and check viewport bounds
			let finalPosition = position;
			let x: number, y: number;

			// Check if preferred position would overflow, flip if needed
			if (position === 'bottom' && rect.bottom + margin + tooltipHeight > window.innerHeight - padding) {
				finalPosition = 'top';
			} else if (position === 'top' && rect.top - margin - tooltipHeight < padding) {
				finalPosition = 'bottom';
			} else if (position === 'right' && rect.right + margin + tooltipMaxWidth > window.innerWidth - padding) {
				finalPosition = 'left';
			} else if (position === 'left' && rect.left - margin - tooltipMaxWidth < padding) {
				finalPosition = 'right';
			}

			// Calculate coordinates based on final position
			switch (finalPosition) {
				case 'left':
					x = rect.left - margin;
					y = rect.top + rect.height / 2;
					break;
				case 'right':
					x = rect.right + margin;
					y = rect.top + rect.height / 2;
					break;
				case 'top':
					x = rect.left + rect.width / 2;
					y = rect.top - margin;
					break;
				case 'bottom':
				default:
					x = rect.left + rect.width / 2;
					y = rect.bottom + margin;
					break;
			}

			// Viewport clamping happens in the component after render,
			// where the actual tooltip dimensions can be measured.
			tooltipStore.set({ text, shortcut, maxWidth, x, y, visible: true, position: finalPosition });
		}, 50);
	}

	export function hideTooltip() {
		if (showTimeout) {
			clearTimeout(showTimeout);
			showTimeout = null;
		}
		hideTimeout = setTimeout(() => {
			tooltipStore.update((s) => ({ ...s, visible: false }));
		}, 50);
	}

	type TooltipParams = string | { text: string; shortcut?: string; maxWidth?: number; position?: 'bottom' | 'left' | 'right' | 'top' };

	// Svelte action for easy tooltip usage
	export function tooltip(node: HTMLElement, params: TooltipParams) {
		let active = false;

		function show() {
			if (!active) document.addEventListener('keydown', dismiss);
			active = true;
			const options = typeof params === 'string' ? { text: params } : params;
			if (options.text) showTooltip(options.text, node, options.position, options.shortcut, options.maxWidth);
			else hideTooltip();
		}

		function hide() {
			if (active) {
				document.removeEventListener('keydown', dismiss);
				hideTooltip();
			}
			active = false;
		}

		function focus() {
			if (node.matches(':focus-visible')) show();
		}

		function dismiss(event: KeyboardEvent) {
			if (event.key === 'Escape') hide();
		}

		node.addEventListener('mouseenter', show);
		node.addEventListener('mouseleave', hide);
		node.addEventListener('focus', focus);
		node.addEventListener('blur', hide);

		return {
			update(next: TooltipParams) {
				params = next;
				if (active) show();
			},
			destroy() {
				node.removeEventListener('mouseenter', show);
				node.removeEventListener('mouseleave', hide);
				node.removeEventListener('focus', focus);
				node.removeEventListener('blur', hide);
				hide();
			}
		};
	}
</script>

<script lang="ts">
	let tip = $derived($tooltipStore);
	let tooltipEl = $state<HTMLDivElement>();

	// Clamp the rendered tooltip to the viewport using its measured size,
	// so narrow tooltips sit flush at the edges instead of being pushed
	// inward by a max-width estimate.
	$effect(() => {
		if (!tip.visible || !tooltipEl) return;
		void tip.text; void tip.shortcut; void tip.position;
		const padding = 8; // Minimum distance from viewport edge
		// Measure from the unclamped anchor position. a previous run may
		// have shifted the element while Svelte skipped the style attribute.
		tooltipEl.style.left = `${tip.x}px`;
		tooltipEl.style.top = `${tip.y}px`;
		const rect = tooltipEl.getBoundingClientRect();
		let dx = 0;
		let dy = 0;
		if (rect.left < padding) {
			dx = padding - rect.left;
		} else if (rect.right > window.innerWidth - padding) {
			dx = window.innerWidth - padding - rect.right;
		}
		if (rect.top < padding) {
			dy = padding - rect.top;
		} else if (rect.bottom > window.innerHeight - padding) {
			dy = window.innerHeight - padding - rect.bottom;
		}
		if (dx !== 0) tooltipEl.style.left = `${tip.x + dx}px`;
		if (dy !== 0) tooltipEl.style.top = `${tip.y + dy}px`;
	});
</script>

{#if tip.visible}
	<div
		role="tooltip"
		bind:this={tooltipEl}
		class="tooltip tooltip-{tip.position}"
		style="left: {tip.x}px; top: {tip.y}px;{tip.maxWidth ? ` max-width: ${tip.maxWidth}px;` : ''}"
	>
		<span class="text">{tip.text}</span>
		{#if tip.shortcut}
			<span class="shortcut">{tip.shortcut}</span>
		{/if}
	</div>
{/if}

<style>
	.tooltip {
		position: fixed;
		display: flex;
		align-items: baseline;
		gap: var(--space-sm);
		padding: var(--space-xs) var(--space-sm);
		max-width: 240px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		font-size: var(--font-base);
		color: var(--text-muted);
		pointer-events: none;
		z-index: var(--z-tooltip);
		box-shadow: var(--shadow-lg);
		animation: fadeIn var(--transition-fast);
	}

	.shortcut {
		font-family: var(--font-mono);
		font-size: var(--font-sm);
		color: var(--text-disabled);
		white-space: nowrap;
	}

	.tooltip-bottom {
		transform: translateX(-50%);
	}

	.tooltip-top {
		transform: translateX(-50%) translateY(-100%);
	}

	.tooltip-left {
		transform: translateX(-100%) translateY(-50%);
	}

	.tooltip-right {
		transform: translateY(-50%);
	}

	@keyframes fadeIn {
		from { opacity: 0; }
		to { opacity: 1; }
	}
</style>
