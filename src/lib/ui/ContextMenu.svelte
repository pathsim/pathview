<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import { scale } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import Icon from './Icon.svelte';
	import { activateOverlay } from './overlay';

	export type MenuItemType = {
		label: string;
		icon?: string;
		shortcut?: string;
		action: () => unknown;
		disabled?: boolean;
		divider?: boolean;
	};

	interface Props {
		x: number;
		y: number;
		items: MenuItemType[];
		onClose: () => void;
	}

	let { x, y, items, onClose }: Props = $props();

	let menu = $state<HTMLDivElement>();
	let width = $state(0);
	let height = $state(0);

	$effect(() => {
		if (menu) return activateOverlay(menu, handleKeydown);
	});

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' || event.key === 'Tab') {
			event.preventDefault();
			onClose();
			return;
		}
		if (!menu || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:enabled'));
		if (!buttons.length) return;
		const index = buttons.findIndex(button => button === document.activeElement);
		const next = event.key === 'Home' ? 0
			: event.key === 'End' ? buttons.length - 1
			: event.key === 'ArrowDown' ? (index + 1) % buttons.length
			: (index <= 0 ? buttons.length : index) - 1;
		buttons[next].focus();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div
	class="backdrop"
	role="presentation"
	onclick={(event) => { if (event.target === event.currentTarget) onClose(); }}
	oncontextmenu={(event) => { event.preventDefault(); onClose(); }}
>
	<div
		bind:this={menu}
		bind:offsetWidth={width}
		bind:offsetHeight={height}
		class="context-menu glass-panel"
		style:--x={x + 'px'}
		style:--y={y + 'px'}
		style:--width={width + 'px'}
		style:--height={height + 'px'}
		transition:scale={{ start: 0.95, duration: 100, easing: cubicOut }}
		role="menu"
		aria-label="Context menu"
		tabindex="-1"
	>
		{#each items as item}
			{#if item.divider}
				<div class="divider" role="separator"></div>
			{:else}
				<button
					class="menu-item"
					type="button"
					tabindex="-1"
					onclick={() => { onClose(); item.action(); }}
					disabled={item.disabled}
					role="menuitem"
				>
					{#if item.icon}
						<span class="icon"><Icon name={item.icon} /></span>
					{/if}
					<span class="label">{item.label}</span>
					{#if item.shortcut}
						<kbd class="shortcut">{item.shortcut}</kbd>
					{/if}
				</button>
			{/if}
		{/each}
	</div>
</div>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: var(--z-modal);
	}

	.context-menu {
		position: absolute;
		--edge-gap: var(--space-xs);
		--available-width: calc(100% - 2 * var(--edge-gap));
		left: clamp(var(--edge-gap), var(--x), 100% - var(--width) - var(--edge-gap));
		top: clamp(var(--edge-gap), var(--y), 100% - var(--height) - var(--edge-gap));
		box-sizing: border-box;
		width: max-content;
		min-width: min(var(--menu-width), var(--available-width));
		max-width: var(--available-width);
		max-height: calc(100% - 2 * var(--edge-gap));
		overflow: auto;
		overscroll-behavior: contain;
		padding: var(--space-xs);
		display: flex;
		flex-direction: column;
		gap: calc(var(--space-xs) / 2);
	}

	.menu-item {
		display: flex;
		align-items: center;
		flex: none;
		gap: var(--space-sm);
		padding: calc(var(--space-md) / 2) var(--space-sm);
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		font-size: var(--font-base);
		cursor: pointer;
		text-align: left;
		transition: background var(--transition-fast);
	}

	.menu-item:hover:not(:disabled),
	.menu-item:focus-visible {
		background: var(--surface-hover);
	}

	.menu-item:disabled {
		color: var(--text-disabled);
		cursor: not-allowed;
	}

	.icon {
		display: grid;
		place-items: center;
		width: var(--icon-lg);
	}

	.label {
		flex: 1;
		overflow-wrap: anywhere;
	}

	.shortcut {
		font-family: var(--font-mono);
		font-size: var(--font-sm);
		color: var(--text-disabled);
	}

	.divider {
		flex: 0 0 1px;
		background: var(--border);
		margin: var(--space-xs) calc(-1 * var(--space-xs));
	}
</style>
