<!--
	Library tree of the block and event libraries: a search, then the packages,
	each with its items without a group and its collapsible groups, see
	$lib/library/tree. The parent renders every item with the `tile` snippet,
	as a button with the `data-tile` attribute, so that the arrow keys can move
	between the tiles on screen.
-->
<script lang="ts" generics="T extends LibraryItem">
	import type { Snippet } from 'svelte';
	import { buildLibrary, type LibraryItem, type LibraryPackage } from '$lib/library/tree';
	import { groupKey, type LibraryTreeState, type LibraryTreeStore } from '$lib/library/store';
	import { PATHSIM_PACKAGE } from '$lib/constants/nodeTypes';
	import { DEFAULT_NODE_WIDTH } from '$lib/constants/dimensions';
	import { toolboxes } from '$lib/toolbox';
	import { getCachedPathsimVersion } from '$lib/toolbox/pathsimVersion';
	import Icon from '$lib/components/icons/Icon.svelte';
	import { tooltip } from '$lib/components/Tooltip.svelte';

	interface Props {
		items: T[];
		store: LibraryTreeStore;
		/** Plural of an item in the tooltip of a package, 'blocks' or 'events' */
		noun: string;
		/** An item as a button with `data-tile`, and whether the keyboard selects it */
		tile: Snippet<[T, boolean]>;
		/** Enter on the selected tile */
		onactivate: (item: T) => void;
		focusSearch?: boolean;
	}

	let { items, store, noun, tile, onactivate, focusSearch = false }: Props = $props();

	let searchQuery = $state('');
	let searchInput: HTMLInputElement;
	let tileContainer: HTMLDivElement;

	// Keyboard navigation, index into visibleTiles
	let selectedIndex = $state(-1);

	// Packages open and groups collapsed by default
	const tree: LibraryTreeState = $derived($store);

	const library = $derived(buildLibrary(items));
	const searching = $derived(searchQuery.trim() !== '');

	// The tree as shown: in a search the matching items in their places of the
	// library, every package and group open, without those that have none
	const shownLibrary = $derived.by((): LibraryPackage<T>[] => {
		if (!searching) return library;
		const query = searchQuery.trim().toLowerCase();
		const matches = (item: T) =>
			[item.name, item.description, item.package, item.module].some((text) => text.toLowerCase().includes(query));
		return library
			.map((pkg) => ({
				name: pkg.name,
				items: pkg.items.filter(matches),
				groups: pkg.groups
					.map((group) => ({ name: group.name, items: group.items.filter(matches) }))
					.filter((group) => group.items.length > 0)
			}))
			.filter((pkg) => pkg.items.length > 0 || pkg.groups.length > 0);
	});

	const isPackageOpen = (pkg: string) => searching || !tree.closedPackages.has(pkg);
	const isOpen = (pkg: string, group: string) => searching || tree.openGroups.has(groupKey(pkg, group));

	// Every package and group of the library, for opening or collapsing all
	const allGroups = $derived(library.flatMap((pkg) => pkg.groups.map((group) => groupKey(pkg.name, group.name))));
	const allOpen = $derived(tree.closedPackages.size === 0 && allGroups.every((key) => tree.openGroups.has(key)));
	const setAll = () => store.setAll(!allOpen, library.map((pkg) => pkg.name), allGroups);

	/** Package with its installed version and its number of items, for the tooltip of its header */
	function packageInfo(name: string): string {
		const pkg = library.find((p) => p.name === name);
		if (!pkg) return name;
		const version =
			name === PATHSIM_PACKAGE
				? getCachedPathsimVersion()
				: $toolboxes.find((toolbox) => toolbox.displayName === name)?.installedVersion;
		const count = pkg.items.length + pkg.groups.reduce((n, group) => n + group.items.length, 0);
		return `${name}${version ? ' ' + version : ''}, ${count} ${noun}`;
	}

	// Tiles on screen in document order, for keyboard navigation
	const visibleTiles = $derived(
		shownLibrary.flatMap((pkg) =>
			isPackageOpen(pkg.name)
				? [...pkg.items, ...pkg.groups.flatMap((group) => (isOpen(pkg.name, group.name) ? group.items : []))]
				: []
		)
	);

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

	function handleKeydown(event: KeyboardEvent) {
		const sideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || (sideways && selectedIndex >= 0)) {
			event.preventDefault();
			selectedIndex = neighbourTile(event.key);
			tileContainer.querySelectorAll<HTMLElement>('[data-tile]')[selectedIndex]?.scrollIntoView({ block: 'nearest' });
		} else if (event.key === 'Enter' && selectedIndex >= 0) {
			event.preventDefault();
			const item = visibleTiles[selectedIndex];
			if (item) onactivate(item);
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
		void searchQuery;
		selectedIndex = searchQuery ? 0 : -1;
	});

	// Focus search input when requested
	$effect(() => {
		if (focusSearch && searchInput) searchInput.focus();
	});

	const isSelected = (item: T) => visibleTiles[selectedIndex] === item;

	export function focus() {
		searchInput?.focus();
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="library-tree" onkeydown={handleKeydown}>
	<div class="search-container">
		<span class="search-icon"><Icon name="search" size={14} /></span>
		<input bind:this={searchInput} type="text" placeholder="Search {noun}..." bind:value={searchQuery} class="search-input" />
		{#if searchQuery}
			<button class="icon-btn" onclick={() => (searchQuery = '')}><Icon name="x" size={12} /></button>
		{:else}
			<button class="icon-btn" onclick={setAll} use:tooltip={allOpen ? 'Collapse all' : 'Expand all'}>
				<Icon name={allOpen ? 'chevrons-down-up' : 'chevrons-up-down'} size={14} />
			</button>
		{/if}
	</div>

	<div class="tree-container" bind:this={tileContainer} style:--tile-width="{DEFAULT_NODE_WIDTH}px">
		{#snippet tiles(list: T[])}
			<div class="tile-grid">
				{#each list as item (item)}
					{@render tile(item, isSelected(item))}
				{/each}
			</div>
		{/snippet}

		{#each shownLibrary as pkg (pkg.name)}
			{@const packageOpen = isPackageOpen(pkg.name)}
			<section class="package">
				<button
					class="package-header section-label"
					disabled={searching}
					aria-expanded={packageOpen}
					use:tooltip={packageInfo(pkg.name)}
					onclick={() => store.togglePackage(pkg.name)}
				>
					{#if !searching}
						<span class="chevron" class:expanded={packageOpen}>
							<Icon name="chevron-right" size={12} />
						</span>
					{/if}
					{pkg.name}
				</button>
				{#if packageOpen && pkg.items.length > 0}
					{@render tiles(pkg.items)}
				{/if}
				{#each packageOpen ? pkg.groups : [] as group (group.name)}
					{@const open = isOpen(pkg.name, group.name)}
					<button
						class="group-row"
						disabled={searching}
						aria-expanded={open}
						onclick={() => store.toggleGroup(groupKey(pkg.name, group.name))}
					>
						{#if !searching}
							<span class="chevron" class:expanded={open}>
								<Icon name="chevron-right" size={12} />
							</span>
						{/if}
						<span class="group-name">{group.name}</span>
						<span class="group-count">{group.items.length}</span>
					</button>
					{#if open}
						{@render tiles(group.items)}
					{/if}
				{/each}
			</section>
		{:else}
			<div class="empty">No {noun} found</div>
		{/each}
	</div>
</div>

<style>
	.library-tree {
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

	.icon-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		background: none;
		border: none;
		color: var(--text-muted);
		padding: 2px;
		cursor: pointer;
	}

	.icon-btn:hover {
		color: var(--text);
	}

	.tree-container {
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

	/* Typography from .section-label (app.css component library) */
	.package-header {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: var(--space-xs);
		width: 100%;
		margin: 0;
		padding: var(--space-md) var(--space-xs) var(--space-sm);
		background: var(--surface);
		border: none;
		text-align: left;
		cursor: pointer;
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
		font-size: var(--font-sm);
		text-align: left;
		cursor: pointer;
	}

	.group-row:hover:not(:disabled) {
		background: var(--surface-hover);
	}

	.package-header:disabled,
	.group-row:disabled {
		cursor: default;
		opacity: 1;
	}

	.chevron {
		display: flex;
		transition: transform var(--transition-fast);
		flex-shrink: 0;
	}

	.chevron.expanded {
		transform: rotate(90deg);
	}

	.group-name {
		flex: 1;
	}

	.group-count {
		font-size: var(--font-sm);
	}

	/* Tiles in columns of the width of a block, with room for what reaches out of them */
	.tile-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--tile-width) + var(--space-md)), 1fr));
		align-items: center;
		justify-items: center;
		row-gap: var(--space-md);
		padding: var(--space-sm) 0 var(--space-md);
	}

	.empty {
		padding: var(--space-xl);
		text-align: center;
		color: var(--text-muted);
		font-size: var(--font-base);
	}
</style>
