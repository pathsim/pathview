<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import ResizeHandle from './ResizeHandle.svelte';
	import { MIN_PANEL_HEIGHT, NAV_HEIGHT, PANEL_GAP, PANEL_TOGGLES_WIDTH, clamp, type bottomPanels } from './panels';

	interface Props {
		position: 'left' | 'right' | 'bottom' | 'bottom-left' | 'bottom-right';
		title: string;
		width?: number;
		height?: number;
		minWidth?: number;
		maxWidth?: number;
		maxHeight?: number;
		bottomOffset?: number;
		bottom?: ReturnType<typeof bottomPanels>;
		onWidthChange?: (width: number) => void;
		onHeightChange?: (height: number) => void;
		onInteract: () => void;
		onClose: () => void;
		header?: Snippet;
		actions?: Snippet;
		toolbar?: Snippet;
		footer?: Snippet;
		children?: Snippet;
		rightColumn?: Snippet;
		rightColumnActive?: boolean;
		rightColumnWidth?: number;
	}

	let {
		position, title, width, height, minWidth = 0, maxWidth, maxHeight,
		bottomOffset = 0, bottom, onWidthChange, onHeightChange, onInteract, onClose,
		header, actions, toolbar, footer, children, rightColumn,
		rightColumnActive = true, rightColumnWidth = 0
	}: Props = $props();

	const side = $derived(position === 'left' || position === 'right');
	const left = $derived(position === 'left' || position === 'bottom-left');
	const usableWidth = $derived(Math.max(0, (innerWidth.current ?? Infinity) - PANEL_TOGGLES_WIDTH - 2 * PANEL_GAP));
	const widthLimit = $derived(Math.min(usableWidth, maxWidth ?? width ?? usableWidth));
	const baseWidth = $derived(width === undefined ? undefined : clamp(width, minWidth, widthLimit));
	const showRightColumn = $derived(!!rightColumn && rightColumnActive &&
		(baseWidth ?? 0) + rightColumnWidth <= usableWidth);
	const panelWidth = $derived(baseWidth === undefined ? undefined : baseWidth + (showRightColumn ? rightColumnWidth : 0));
	const heightLimit = $derived(maxHeight ?? Math.max(0,
		(innerHeight.current ?? Infinity) - NAV_HEIGHT - PANEL_GAP - (bottom?.sideClearance(left, panelWidth ?? 0) ?? 0)));

	// Side panels follow their content until the user drags the lower edge.
	let measuredHeight = $state(0);
	let preferredHeight = $state<number>();
	const panelHeight = $derived(side ? preferredHeight : height);
	const transition = $derived(side ? { x: left ? -20 : 20 } : { y: 20 });

	function resizeHeight(size: number) {
		if (side) preferredHeight = size;
		else onHeightChange?.(size);
	}
</script>

<aside
	class="resizable-panel glass-panel {position}"
	bind:offsetHeight={measuredHeight}
	data-panel={title}
	data-tour={'panel-' + title.toLowerCase()}
	style:left={left || position === 'bottom' ? PANEL_TOGGLES_WIDTH + PANEL_GAP + 'px' : undefined}
	style:right={!left ? PANEL_GAP + 'px' : undefined}
	style:top={side ? NAV_HEIGHT + 'px' : undefined}
	style:bottom={!side ? PANEL_GAP + bottomOffset + 'px' : undefined}
	style:width={panelWidth === undefined ? undefined : panelWidth + 'px'}
	style:height={panelHeight === undefined ? undefined : panelHeight + 'px'}
	style:max-height={Number.isFinite(heightLimit) ? heightLimit + 'px' : undefined}
	transition:fly={{ ...transition, duration: 200, easing: cubicOut }}
	onpointerdown={onInteract}
>
	{#if baseWidth !== undefined && onWidthChange}
		<ResizeHandle edge={left ? 'right' : 'left'} label={title + ' width'}
			value={baseWidth} min={minWidth} max={widthLimit} onResize={onWidthChange} />
	{/if}
	{#if measuredHeight && Number.isFinite(heightLimit)}
		<ResizeHandle edge={side ? 'bottom' : 'top'} label={title + ' height'}
			value={measuredHeight} min={Math.min(MIN_PANEL_HEIGHT, measuredHeight)} max={heightLimit} onResize={resizeHeight} />
	{/if}

	<div class="panel-header">
		{#if header}
			{@render header()}
		{:else}
			<span>{title}</span>
		{/if}
		<div class="header-actions">
			{#if actions}
				{@render actions()}
			{/if}
			<button class="icon-btn ghost" onclick={onClose} aria-label="Close">
				<Icon name="x" size={16} />
			</button>
		</div>
	</div>
	{#if toolbar}
		<div class="panel-toolbar">
			{@render toolbar()}
		</div>
	{/if}
	<div class="panel-body" class:split={showRightColumn}>
		<div class="panel-content">
			{@render children?.()}
		</div>
		{#if showRightColumn}
			<div class="panel-right" style:width={rightColumnWidth + 'px'}>
				{@render rightColumn!()}
			</div>
		{/if}
	</div>
	{#if footer}
		<div class="panel-footer">
			{@render footer()}
		</div>
	{/if}
</aside>

<style>
	.resizable-panel {
		position: fixed;
		z-index: var(--z-panel);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.panel-toolbar {
		flex-shrink: 0;
		border-bottom: 1px solid var(--border);
	}

	/* When the panel has no second column, panel-body is layout-transparent,
	 * so children sit in resizable-panel's column flex exactly like before. */
	.panel-body {
		display: contents;
	}

	.panel-body.split {
		display: flex;
		flex-direction: row;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}

	.panel-content {
		display: flex;
		flex-direction: column;
		flex: 1;
		overflow: auto;
		min-height: 0;
	}

	.panel-body.split .panel-content {
		min-width: 0;
	}

	.panel-right {
		flex-shrink: 0;
		min-width: 0;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-left: 1px solid var(--border);
		background: var(--surface);
	}

	.panel-footer {
		flex-shrink: 0;
		background: var(--surface-raised);
		border-top: 1px solid var(--border);
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		flex-shrink: 0;
	}
</style>
