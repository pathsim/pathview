<script lang="ts">
	import { onDestroy } from 'svelte';
	import { nodeRegistry, registryVersion, type NodeTypeDefinition } from '$lib/nodes';
	import { NODE_TYPES } from '$lib/constants/nodeTypes';
	import { PYODIDE_HIDDEN_PACKAGES } from '$lib/constants/python';
	import { getBackendType } from '$lib/pyodide/backend';
	import { createHoverDetail } from '$lib/actions/hoverDetail.svelte';
	import { createLibraryTreeStore } from '$lib/library/store';
	import BlockPreview from '$lib/components/nodes/BlockPreview.svelte';
	import LibraryTree from './LibraryTree.svelte';

	interface Props {
		onAddNode?: (type: string) => void;
		focusSearch?: boolean;
		/** Notifies the parent whenever the detail visibility flips, so it
		 *  can grow the surrounding ResizablePanel by the detail-column
		 *  width. */
		ondetailvisible?: (visible: boolean) => void;
		/** Reports the currently hovered item (or null when none), so the
		 *  parent can render the detail column content on its own. */
		onhoveritem?: (item: NodeTypeDefinition | null) => void;
	}

	let { onAddNode, focusSearch = false, ondetailvisible, onhoveritem }: Props = $props();

	const treeStore = createLibraryTreeStore('blocks');
	let libraryTree: LibraryTree<NodeTypeDefinition>;

	// Registry change counter — read it inside derived blocks so they re-run
	// whenever a toolbox install/uninstall mutates the registry.
	let registryTick = $state(0);
	const unsubscribeRegistry = registryVersion.subscribe((v) => (registryTick = v));

	// Track drag state to prevent click after drag
	let isDragging = $state(false);

	// Drag preview - rendered off-screen, used as drag image
	let dragPreviewNode = $state<NodeTypeDefinition | null>(null);
	let dragPreviewElement = $state<HTMLDivElement | undefined>(undefined);

	const hover = createHoverDetail<NodeTypeDefinition>({
		onChange: (item) => onhoveritem?.(item),
		onVisibleChange: (visible) => ondetailvisible?.(visible)
	});

	onDestroy(() => {
		hover.cleanup();
		unsubscribeRegistry();
	});

	// The offered blocks. Reads registryTick so it re-runs whenever the
	// registry changes (toolbox install/uninstall).
	const blocks = $derived.by(() => {
		void registryTick;
		const nodes = nodeRegistry.getAll().filter((node) => node.type !== NODE_TYPES.INTERFACE);

		// Hide backend-incompatible packages (e.g. FMI on the Pyodide backend:
		// FMU blocks need the native FMI runtime, not available in the browser).
		if (getBackendType() === 'pyodide' && PYODIDE_HIDDEN_PACKAGES.length > 0) {
			const hidden = new Set(PYODIDE_HIDDEN_PACKAGES);
			return nodes.filter((node) => !hidden.has(node.package));
		}
		return nodes;
	});

	// Handle mouse enter to prepare drag preview and schedule detail open.
	function handleMouseEnter(node: NodeTypeDefinition) {
		dragPreviewNode = node;
		hover.handleEnter(node);
	}

	const handleMouseLeave = () => hover.handleLeave();
	const hideDetailNow = () => hover.hideNow();

	/** Called from the parent when the cursor enters the detail column —
	 *  cancel any pending dismiss / switch so the column stays open and
	 *  doesn't swap content from a transient last-tile hover. */
	export const keepDetailAlive = () => hover.keepAlive();

	/** Called from the parent when the cursor leaves the detail column —
	 *  schedule the same delayed dismiss as a tile mouseleave. */
	export const dismissDetail = () => hover.dismiss();

	// Handle drag start
	function handleDragStart(event: DragEvent, nodeType: NodeTypeDefinition) {
		hideDetailNow();
		isDragging = true;
		if (event.dataTransfer) {
			event.dataTransfer.setData('application/pathview-node', nodeType.type);
			event.dataTransfer.effectAllowed = 'copy';

			// Use the pre-rendered preview as drag image, centered on cursor
			if (dragPreviewElement) {
				const rect = dragPreviewElement.getBoundingClientRect();
				event.dataTransfer.setDragImage(dragPreviewElement, rect.width / 2, rect.height / 2);
			}
		}
	}

	// Handle drag end
	function handleDragEnd() {
		// Reset after a short delay to prevent click from firing
		setTimeout(() => {
			isDragging = false;
			dragPreviewNode = null;
		}, 100);
	}

	// Handle click to add node (only if not dragging)
	function handleNodeClick(node: NodeTypeDefinition) {
		if (isDragging) return;
		hideDetailNow();
		onAddNode?.(node.type);
	}

	// Export focus method
	export function focus() {
		libraryTree?.focus();
	}
</script>

<LibraryTree
	bind:this={libraryTree}
	items={blocks}
	store={treeStore}
	noun="blocks"
	{focusSearch}
	onactivate={(node) => onAddNode?.(node.type)}
>
	{#snippet tile(node, selected)}
		<button
			class="library-tile"
			class:selected
			data-tile
			draggable="true"
			onmouseenter={() => handleMouseEnter(node)}
			onmouseleave={handleMouseLeave}
			ondragstart={(e) => handleDragStart(e, node)}
			ondragend={handleDragEnd}
			onclick={() => handleNodeClick(node)}
		>
			<BlockPreview {node} showIcon compact />
		</button>
	{/snippet}
</LibraryTree>

<!-- Hidden drag preview container (rendered off-screen, used as drag image) -->
<div class="drag-preview-container" aria-hidden="true">
	{#if dragPreviewNode}
		<div bind:this={dragPreviewElement} class="drag-preview-wrapper">
			<BlockPreview node={dragPreviewNode} showIcon />
		</div>
	{/if}
</div>

<style>
	/* The blocks as they appear on the canvas, all of the width of a block with a short name */
	.library-tile {
		display: flex;
		padding: 0;
		background: none;
		border: none;
		cursor: grab;
		transition: transform var(--transition-fast);
	}

	.library-tile :global(.cbp-node) {
		transition:
			border-color var(--transition-fast),
			box-shadow var(--transition-fast);
	}

	/* Hovered and selected tiles look like a selected block on the canvas (BaseNode) */
	.library-tile:hover :global(.cbp-node),
	.library-tile.selected :global(.cbp-node) {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 25%, transparent);
	}

	.library-tile:hover :global(.cbp-handle::before),
	.library-tile.selected :global(.cbp-handle::before) {
		background: var(--accent);
		filter: drop-shadow(0 0 2px var(--accent));
	}

	.library-tile:hover :global(.cbp-handle::after),
	.library-tile.selected :global(.cbp-handle::after) {
		display: none;
	}

	.library-tile:hover {
		transform: translateY(-2px);
	}

	.library-tile:active {
		cursor: grabbing;
	}

	/* Hidden container for drag preview image */
	.drag-preview-container {
		position: fixed;
		left: -9999px;
		top: -9999px;
		pointer-events: none;
	}

	.drag-preview-wrapper {
		display: inline-block;
	}
</style>
