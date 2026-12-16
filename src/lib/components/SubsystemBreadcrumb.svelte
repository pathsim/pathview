<script lang="ts">
	import { onDestroy } from 'svelte';
	import { fly } from 'svelte/transition';
	import { graphStore } from '$lib/stores/graph';
	import Icon from '$lib/ui/Icon.svelte';

	let breadcrumbs = $state<{ id: string; name: string }[]>([]);
	let isAtRoot = $state(true);

	const unsubscribe = graphStore.breadcrumbs.subscribe((crumbs) => {
		breadcrumbs = crumbs;
		isAtRoot = crumbs.length <= 1;
	});

	onDestroy(unsubscribe);
</script>

{#if !isAtRoot}
	<nav class="breadcrumb glass-panel" data-tour="breadcrumb" transition:fly={{ y: -10, duration: 150 }}>
		{#each breadcrumbs as crumb, i}
			<button
				class="pill crumb-pill"
				aria-current={i === breadcrumbs.length - 1 ? 'location' : undefined}
				aria-label={crumb.name}
				onclick={() => graphStore.navigateTo(i)}
				disabled={i === breadcrumbs.length - 1}
			>
				{#if i === 0}
					<Icon name="home" size={14} />
				{:else}
					<span>{crumb.name}</span>
				{/if}
			</button>
		{/each}
	</nav>
{/if}

<style>
	.breadcrumb {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		height: var(--header-height);
		padding: 0 var(--space-xs);
		user-select: none;
	}

	.crumb-pill {
		min-height: var(--space-2xl);
		padding-inline: var(--space-md);
	}

	.crumb-pill:disabled {
		cursor: default;
		opacity: 1;
	}
</style>
