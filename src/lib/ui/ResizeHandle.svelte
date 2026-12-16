<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import { clamp } from './panels';

	interface Props {
		label: string;
		edge: 'top' | 'bottom' | 'left' | 'right';
		value: number;
		min: number;
		max: number;
		onResize: (value: number) => void;
		inline?: boolean;
	}

	let { label, edge, value, min, max, onResize, inline = false }: Props = $props();
	const vertical = $derived(edge === 'left' || edge === 'right');
	const direction = $derived(edge === 'left' || edge === 'top' ? -1 : 1);
	let drag = $state<{ pointer: number; start: number; size: number }>();

	function start(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (event.button !== 0 || drag) return;
		event.preventDefault();
		event.currentTarget.setPointerCapture(event.pointerId);
		drag = { pointer: event.pointerId, start: vertical ? event.clientX : event.clientY, size: value };
	}

	function move(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		const delta = (vertical ? event.clientX : event.clientY) - drag.start;
		onResize(clamp(drag.size + direction * delta, min, max));
	}

	function end(event: PointerEvent) {
		if (drag?.pointer === event.pointerId) drag = undefined;
	}

	function keydown(event: KeyboardEvent) {
		const step = event.shiftKey ? 10 : 1;
		let next: number;
		switch (event.key) {
			case 'Home': next = min; break;
			case 'End': next = max; break;
			case vertical ? 'ArrowLeft' : 'ArrowUp': next = value - direction * step; break;
			case vertical ? 'ArrowRight' : 'ArrowDown': next = value + direction * step; break;
			default: return;
		}
		event.preventDefault();
		event.stopPropagation();
		onResize(clamp(next, min, max));
	}
</script>

{#if max > min}
	<!-- A focusable ARIA separator is a keyboard-operated splitter. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="resize-handle {edge}"
		class:inline
		class:dragging={!!drag}
		role="separator"
		tabindex="0"
		aria-label={label}
		aria-orientation={vertical ? 'vertical' : 'horizontal'}
		aria-valuemin={Math.round(min)}
		aria-valuemax={Math.round(max)}
		aria-valuenow={Math.round(value)}
		aria-valuetext={Math.round(value) + ' px'}
		onpointerdown={start}
		onpointermove={move}
		onpointerup={end}
		onpointercancel={end}
		onlostpointercapture={end}
		onkeydown={keydown}
	></div>
{/if}

<style>
	.resize-handle {
		position: absolute;
		z-index: 1;
		touch-action: none;
		user-select: none;
		transition: background-color var(--transition-fast);
	}

	.left, .right {
		inset-block: 0;
		width: var(--space-sm);
		cursor: ew-resize;
	}

	.top, .bottom {
		inset-inline: 0;
		height: var(--space-sm);
		cursor: ns-resize;
	}

	.left { left: 0; }
	.right { right: 0; }
	.top { top: 0; }
	.bottom { bottom: 0; }

	.inline {
		position: relative;
		flex: 0 0 var(--space-xs);
		align-self: stretch;
		background-color: var(--border);
	}

	.resize-handle:is(:hover, :focus-visible, .dragging) {
		background-color: var(--accent);
		outline: none;
	}

	@media (pointer: coarse) {
		.resize-handle::after {
			content: '';
			position: absolute;
			inset: 0;
		}
		:is(.left, .right)::after { inset-inline: calc(-1 * var(--space-xs)); }
		:is(.top, .bottom)::after { inset-block: calc(-1 * var(--space-xs)); }
	}
</style>
