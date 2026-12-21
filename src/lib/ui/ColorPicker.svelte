<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import Icon from './Icon.svelte';
	import { tooltip } from './Tooltip.svelte';
	import { activateOverlay, containTab } from './overlay';
	import { clamp } from './panels';

	interface Props {
		currentColor: string;
		defaultColor: string;
		onSelect: (color: string | undefined) => void;
		popupPosition?: 'bottom' | 'top';
		tooltipPosition?: 'bottom' | 'top' | 'left' | 'right';
		iconColor?: string;
		iconSize?: number;
		variant?: 'default' | 'ghost';
	}

	let {
		currentColor, defaultColor, onSelect, popupPosition = 'bottom',
		tooltipPosition = 'bottom', iconColor, iconSize = 16, variant = 'default'
	}: Props = $props();

	const id = $props.id();
	const columns = 6;
	const colors = $derived([defaultColor,
		'#E57373', // Red
		'#FFB74D', // Orange
		'#FFF176', // Yellow
		'#81C784', // Green
		'#4DB6AC', // Teal
		'#4DD0E1', // Cyan
		'#64B5F6', // Blue
		'#BA68C8', // Purple
		'#F06292', // Pink
		'#90A4AE', // Grey
		'#FFFFFF' // White
	]);
	const selected = $derived(colors.findIndex(color => color.toLowerCase() === currentColor.toLowerCase()));
	let trigger: HTMLButtonElement;
	let popup: HTMLDivElement;
	let open = $state(false);
	let x = $state(0);
	let y = $state(0);

	function position() {
		const anchor = trigger.getBoundingClientRect();
		const w = popup.offsetWidth;
		const h = popup.offsetHeight;
		const above = popupPosition === 'top';
		const fitsBelow = anchor.bottom + h <= window.innerHeight;
		const placeAbove = anchor.top >= h && (above || !fitsBelow);
		x = clamp(above ? anchor.left : anchor.right - w, 0, window.innerWidth - w);
		y = clamp(placeAbove ? anchor.top - h : anchor.bottom, 0, window.innerHeight - h);
	}

	function select(color: string) {
		onSelect(color.toLowerCase() === defaultColor.toLowerCase() ? undefined : color);
	}

	function close() {
		popup.hidePopover();
		// Release the keyboard layer before the browser dispatches the queued toggle event.
		open = false;
		trigger.focus({ preventScroll: true });
	}

	function keydown(event: KeyboardEvent) {
		if (event.key === 'Tab') containTab(popup, event);
		if (event.key === 'Escape') {
			event.preventDefault();
			close();
			return;
		}
		const swatches = Array.from(popup.querySelectorAll('button'));
		const current = swatches.findIndex(button => button === document.activeElement);
		if (current < 0) return;
		let next: number;
		switch (event.key) {
			case 'ArrowRight': next = current + 1; break;
			case 'ArrowLeft': next = current - 1; break;
			case 'ArrowDown': next = current + columns; break;
			case 'ArrowUp': next = current - columns; break;
			case 'Home': next = 0; break;
			case 'End': next = swatches.length - 1; break;
			default: return;
		}
		event.preventDefault();
		swatches[(next + swatches.length) % swatches.length].focus();
	}

	$effect(() => {
		if (!open) return;
		position();
		const release = activateOverlay(popup, keydown);
		window.addEventListener('resize', position);
		document.addEventListener('scroll', position, true);
		return () => {
			release();
			window.removeEventListener('resize', position);
			document.removeEventListener('scroll', position, true);
		};
	});
</script>

<div class="color-picker-wrapper" data-tour="block-color-picker">
	<button
		bind:this={trigger}
		type="button"
		class="icon-btn picker-btn"
		class:ghost={variant === 'ghost'}
		popovertarget={id}
		aria-haspopup="dialog"
		aria-expanded={open}
		aria-label="Change color"
		use:tooltip={{ text: 'Color', position: tooltipPosition }}
	>
		<span class="icon-wrap" style:color={iconColor}><Icon name="palette" size={iconSize} /></span>
	</button>
	<div
		bind:this={popup}
		{id}
		class="color-picker-popup"
		popover="auto"
		ontoggle={() => open = popup.matches(':popover-open')}
		role="dialog"
		aria-label="Choose color"
		tabindex="-1"
		style:left={x + 'px'}
		style:top={y + 'px'}
	>
		<div class="color-grid" style:--columns={columns}>
			{#each colors as color, i}
				{@const label = i === 0 ? 'Default' : color}
				<button
					type="button"
					class="color-option"
					aria-label={label}
					aria-pressed={i === selected}
					data-initial-focus={i === Math.max(0, selected) ? '' : undefined}
					style:background-color={color}
					onclick={() => { select(color); close(); }}
					use:tooltip={label}
				>
					{#if i === selected}<Icon name="check" size={14} />{/if}
				</button>
			{/each}
		</div>
		<label class="color-custom">
			Custom
			<input type="color" value={currentColor} oninput={(event) => select(event.currentTarget.value)} />
		</label>
	</div>
</div>

<style>
	.color-picker-wrapper, .icon-wrap {
		display: flex;
		align-items: center;
	}

	.picker-btn.ghost {
		width: auto;
		height: auto;
		padding: calc(var(--space-xs) / 2);
	}

	.color-picker-popup {
		position: fixed;
		inset: auto;
		margin: 0;
		max-width: 100dvw;
		max-height: 100dvh;
		background: var(--surface-raised);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		padding: var(--space-sm);
		box-shadow: var(--shadow-lg);
	}

	.color-grid {
		display: grid;
		grid-template-columns: repeat(var(--columns), 1fr);
		gap: var(--space-xs);
	}

	.color-option, .color-custom input {
		width: var(--space-xl);
		height: var(--space-xl);
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-focus);
		padding: 0;
		cursor: pointer;
	}

	.color-option {
		color: var(--swatch-mark);
	}

	.color-option :global(svg) {
		filter: drop-shadow(0 0 1px var(--swatch-shadow));
	}

	.color-option:is(:hover, :focus-visible) {
		outline: var(--focus-width) solid var(--text);
		outline-offset: 0;
	}

	.color-custom {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-top: var(--space-sm);
		padding-top: var(--space-sm);
		border-top: 1px solid var(--border);
		font-size: var(--font-base);
		color: var(--text-muted);
	}
</style>
