<script lang="ts">
	import { onDestroy } from 'svelte';
	import { nodeRegistry, buildLibrary, registryVersion, type LibraryPackage, type NodeTypeDefinition } from '$lib/nodes';
	import { NODE_TYPES } from '$lib/constants/nodeTypes';
	import { PYODIDE_HIDDEN_PACKAGES } from '$lib/constants/python';
	import { getBackendType } from '$lib/pyodide/backend';
	import { createHoverDetail } from '$lib/actions/hoverDetail.svelte';
	import { libraryGroupsStore } from '$lib/stores/libraryGroups';
	import NodePreview from '$lib/components/nodes/NodePreview.svelte';
	import BlockIcon from '$lib/components/icons/BlockIcon.svelte';
	import Icon from '$lib/components/icons/Icon.svelte';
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

	// Registry change counter — read it inside derived blocks so they re-run
	// whenever a toolbox install/uninstall mutates the registry.
	let registryTick = $state(0);
	const unsubscribeRegistry = registryVersion.subscribe((v) => (registryTick = v));

	// Search query
	let searchQuery = $state('');
	let searchInput: HTMLInputElement;
	let tileContainer: HTMLDivElement;

	// Keyboard navigation, index into visibleTiles
	let selectedIndex = $state(-1);

	// Track drag state to prevent click after drag
	let isDragging = $state(false);

	// Drag preview - rendered off-screen, used as drag image
	let dragPreviewNode = $state<NodeTypeDefinition | null>(null);
	let dragPreviewElement = $state<HTMLDivElement | undefined>(undefined);

	const hover = createHoverDetail<NodeTypeDefinition>({
		onChange: (item) => onhoveritem?.(item),
		onVisibleChange: (visible) => ondetailvisible?.(visible)
	});

	// Open groups, collapsed by default
	let openGroups = $state<Set<string>>(new Set());
	const unsubscribeGroups = libraryGroupsStore.subscribe((open) => (openGroups = open));

	onDestroy(() => {
		hover.cleanup();
		unsubscribeRegistry();
		unsubscribeGroups();
	});

	const groupKey = (pkg: string, group: string) => `${pkg}/${group}`;

	// Library tree of the offered blocks. Reads registryTick so it re-runs
	// whenever the registry changes (toolbox install/uninstall).
	const library = $derived.by(() => {
		void registryTick;
		let nodes = nodeRegistry.getAll().filter((node) => node.type !== NODE_TYPES.INTERFACE);

		// Hide backend-incompatible packages (e.g. FMI on the Pyodide backend:
		// FMU blocks need the native FMI runtime, not available in the browser).
		if (getBackendType() === 'pyodide' && PYODIDE_HIDDEN_PACKAGES.length > 0) {
			const hidden = new Set(PYODIDE_HIDDEN_PACKAGES);
			nodes = nodes.filter((node) => !hidden.has(node.package));
		}
		return buildLibrary(nodes);
	});

	const searching = $derived(searchQuery.trim() !== '');

	// The tree as shown: in a search the matching blocks in their places of the
	// library, every group open, without the packages and groups that have none
	const shownLibrary = $derived.by((): LibraryPackage[] => {
		if (!searching) return library;
		const query = searchQuery.trim().toLowerCase();
		const matches = (node: NodeTypeDefinition) =>
			[node.name, node.description, node.package, node.module].some((text) =>
				text.toLowerCase().includes(query)
			);
		return library
			.map((pkg) => ({
				name: pkg.name,
				blocks: pkg.blocks.filter(matches),
				groups: pkg.groups
					.map((group) => ({ name: group.name, blocks: group.blocks.filter(matches) }))
					.filter((group) => group.blocks.length > 0)
			}))
			.filter((pkg) => pkg.blocks.length > 0 || pkg.groups.length > 0);
	});

	const isOpen = (pkg: string, group: string) => searching || openGroups.has(groupKey(pkg, group));

	// Tiles on screen in document order, for keyboard navigation
	const visibleTiles = $derived(
		shownLibrary.flatMap((pkg) => [
			...pkg.blocks,
			...pkg.groups.flatMap((group) => (isOpen(pkg.name, group.name) ? group.blocks : []))
		])
	);

	/** Name with break opportunities between its words, `ChirpPhaseNoiseSource` breaks before `Phase`, `Noise` and `Source` */
	function nameParts(name: string): string[] {
		return name.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/);
	}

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
				event.dataTransfer.setDragImage(
					dragPreviewElement,
					rect.width / 2,
					rect.height / 2
				);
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
		if (onAddNode) {
			onAddNode(node.type);
		}
	}

	/**
	 * Tile next to the selected one in the direction of an arrow key, by the
	 * positions of the tiles on screen, so up and down follow the grid
	 */
	function neighbourTile(key: string): number {
		const tiles = Array.from(tileContainer.querySelectorAll<HTMLElement>('[data-tile]'));
		if (key === 'ArrowLeft') return Math.max(selectedIndex - 1, 0);
		if (key === 'ArrowRight') return Math.min(selectedIndex + 1, tiles.length - 1);
		if (selectedIndex < 0) return key === 'ArrowDown' && tiles.length > 0 ? 0 : -1;

		const from = tiles[selectedIndex].getBoundingClientRect();
		const down = key === 'ArrowDown';
		let best = down ? selectedIndex : -1;
		let bestRow = Infinity;
		let bestColumn = Infinity;
		tiles.forEach((tile, index) => {
			const rect = tile.getBoundingClientRect();
			const row = down ? rect.top - from.bottom : from.top - rect.bottom;
			if (row < 0) return;
			const column = Math.abs(rect.left - from.left);
			if (row < bestRow || (row === bestRow && column < bestColumn)) {
				best = index;
				bestRow = row;
				bestColumn = column;
			}
		});
		return best;
	}

	// Handle keyboard navigation
	function handleKeydown(event: KeyboardEvent) {
		const sideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || (sideways && selectedIndex >= 0)) {
			event.preventDefault();
			selectedIndex = neighbourTile(event.key);
			tileContainer
				.querySelectorAll<HTMLElement>('[data-tile]')
				[selectedIndex]?.scrollIntoView({ block: 'nearest' });
		} else if (event.key === 'Enter' && selectedIndex >= 0) {
			event.preventDefault();
			const node = visibleTiles[selectedIndex];
			if (node && onAddNode) {
				onAddNode(node.type);
			}
		} else if (event.key === 'Escape') {
			if (searchQuery) {
				// First Escape: clear search
				searchQuery = '';
				selectedIndex = -1;
				event.stopPropagation();
			} else {
				// Second Escape: unfocus search input
				searchInput?.blur();
			}
		}
	}

	// Reset selection when search changes
	$effect(() => {
		searchQuery; // dependency
		selectedIndex = searchQuery ? 0 : -1;
	});

	// Focus search input when requested
	$effect(() => {
		if (focusSearch && searchInput) {
			searchInput.focus();
		}
	});

	// Check if node is selected
	function isSelected(node: NodeTypeDefinition): boolean {
		return visibleTiles[selectedIndex]?.type === node.type;
	}

	// Export focus method
	export function focus() {
		searchInput?.focus();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="node-library" onkeydown={handleKeydown}>
	<div class="search-container">
		<span class="search-icon"><Icon name="search" size={14} /></span>
		<input
			bind:this={searchInput}
			type="text"
			placeholder="Search nodes..."
			bind:value={searchQuery}
			class="search-input"
		/>
		{#if searchQuery}
			<button class="clear-btn" onclick={() => (searchQuery = '')}><Icon name="x" size={12} /></button>
		{/if}
	</div>

	<div class="node-grid-container" bind:this={tileContainer}>
		{#snippet tiles(nodes: NodeTypeDefinition[])}
			<div class="tile-grid">
				{#each nodes as node (node.type)}
					<button
						class="library-tile"
						class:selected={isSelected(node)}
						class:no-icon={!node.icon}
						data-tile
						draggable="true"
						onmouseenter={() => handleMouseEnter(node)}
						onmouseleave={handleMouseLeave}
						ondragstart={(e) => handleDragStart(e, node)}
						ondragend={handleDragEnd}
						onclick={() => handleNodeClick(node)}
					>
						{#if node.icon}
							<span class="tile-icon"><BlockIcon icon={node.icon} /></span>
						{/if}
						<span class="tile-name">{#each nameParts(node.name) as part}{part}<wbr />{/each}</span>
					</button>
				{/each}
			</div>
		{/snippet}

		{#each shownLibrary as pkg (pkg.name)}
			<section class="package">
				<h3 class="package-header">{pkg.name}</h3>
				{#if pkg.blocks.length > 0}
					{@render tiles(pkg.blocks)}
				{/if}
				{#each pkg.groups as group (group.name)}
					{@const open = isOpen(pkg.name, group.name)}
					<button
						class="group-row"
						disabled={searching}
						aria-expanded={open}
						onclick={() => libraryGroupsStore.toggle(groupKey(pkg.name, group.name))}
					>
						{#if !searching}
							<span class="chevron" class:expanded={open}>
								<Icon name="chevron-right" size={12} />
							</span>
						{/if}
						<span class="group-name">{group.name}</span>
						<span class="group-count">{group.blocks.length}</span>
					</button>
					{#if open}
						{@render tiles(group.blocks)}
					{/if}
				{/each}
			</section>
		{:else}
			<div class="empty">
				<span>No nodes found</span>
				<span class="hint">Try "gain", "source", or "plot"</span>
			</div>
		{/each}
	</div>

	<!-- Hidden drag preview container (rendered off-screen, used as drag image) -->
	<div class="drag-preview-container" aria-hidden="true">
		{#if dragPreviewNode}
			<div bind:this={dragPreviewElement} class="drag-preview-wrapper">
				<NodePreview node={dragPreviewNode} />
			</div>
		{/if}
	</div>
</div>

<style>
	.node-library {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	.search-container {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		height: var(--header-height);
		padding: 0 var(--space-md);
		border-bottom: 1px solid var(--border);
	}

	.search-icon {
		color: var(--text-muted);
		flex-shrink: 0;
	}

	.search-input {
		flex: 1;
		background: transparent;
		border: none;
		border-radius: 0;
		font-size: var(--font-base);
		color: var(--text);
		outline: none;
		box-shadow: none;
		padding: 0;
	}

	.search-input::placeholder {
		color: var(--text-muted);
	}

	.clear-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		background: none;
		border: none;
		color: var(--text-muted);
		padding: 2px;
		cursor: pointer;
	}

	.clear-btn:hover {
		color: var(--text);
	}

	.node-grid-container {
		flex: 1;
		overflow-y: auto;
		/* Chromium scroll anchoring miscalculates the hover-driven layout
		   changes (tile translateY, detail panel) and jumps the scroll
		   position, see issue #329 */
		overflow-anchor: none;
		min-height: 0;
		padding: 0 var(--space-md) var(--space-md);
		background: var(--surface);
	}

	.package-header {
		position: sticky;
		top: 0;
		z-index: 1;
		margin: 0;
		padding: var(--space-md) 0 var(--space-sm);
		background: var(--surface);
		font-size: var(--font-md);
		font-weight: 600;
		color: var(--text);
	}

	.group-row {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		width: 100%;
		margin-top: var(--space-xs);
		padding: var(--space-xs);
		background: none;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		font-size: var(--font-base);
		text-align: left;
		cursor: pointer;
	}

	.group-row:hover:not(:disabled) {
		background: var(--surface-hover);
		color: var(--text);
	}

	.group-row:disabled {
		cursor: default;
		opacity: 1;
	}

	.group-row .chevron {
		display: flex;
		transition: transform var(--transition-fast);
		flex-shrink: 0;
	}

	.group-row .chevron.expanded {
		transform: rotate(90deg);
	}

	.group-name {
		flex: 1;
	}

	.group-count {
		font-size: var(--font-sm);
		color: var(--text-disabled);
	}

	.tile-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--tile-size), 1fr));
		gap: var(--space-sm);
		padding: var(--space-xs) 0;
	}

	.library-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-xs);
		height: var(--tile-size);
		min-width: 0;
		padding: var(--space-xs);
		background: var(--surface-raised);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		cursor: grab;
		transition:
			transform var(--transition-fast),
			border-color var(--transition-fast),
			color var(--transition-fast);
	}

	.tile-icon {
		display: block;
		flex-shrink: 0;
		height: var(--tile-icon-height);
		aspect-ratio: 3 / 2;
		color: var(--accent);
	}

	.tile-name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		max-width: 100%;
		font-size: var(--font-sm);
		line-height: 1.2;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.library-tile.no-icon .tile-name {
		-webkit-line-clamp: 3;
		line-clamp: 3;
		color: var(--text);
	}

	.library-tile:hover,
	.library-tile.selected {
		border-color: var(--accent);
		color: var(--text);
	}

	.library-tile:hover {
		transform: translateY(-2px);
	}

	.library-tile.selected {
		box-shadow: 0 0 0 1px var(--accent);
	}

	.library-tile:active {
		cursor: grabbing;
	}

	.empty {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
		padding: var(--space-xl);
		text-align: center;
		color: var(--text-muted);
		font-size: 12px;
	}

	.empty .hint {
		font-size: 10px;
		color: var(--text-disabled);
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
