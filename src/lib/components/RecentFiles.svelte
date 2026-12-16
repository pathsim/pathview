<script lang="ts">
	import Icon from '$lib/components/icons/Icon.svelte';
	import { tooltip } from '$lib/components/Tooltip.svelte';
	import type { RecentFile } from '$lib/schema/handleStore';
	import { listRecentFiles, removeRecentFile } from '$lib/schema/fileOps';

	interface Props {
		files: RecentFile[];
		onopen: (id: string) => void;
		compact?: boolean;
	}

	let { files = $bindable(), onopen, compact = false }: Props = $props();

	function relativeTime(ts: number): string {
		const mins = Math.floor((Date.now() - ts) / 60000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins} min ago`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours} h ago`;
		const days = Math.floor(hours / 24);
		return days === 1 ? 'yesterday' : `${days} days ago`;
	}

	async function remove(id: string) {
		await removeRecentFile(id);
		files = await listRecentFiles();
	}
</script>

{#each files as file (file.id)}
	<div class="recent-row" class:compact class:card={!compact}>
		<button class="recent-open" onclick={() => onopen(file.id)}>
			<Icon name="file" />
			<span class="recent-name" title={file.name}>{file.name}</span>
			{#if !compact}
				<span class="recent-time">{relativeTime(file.lastOpened)}</span>
			{/if}
		</button>
		<button
			class="icon-btn recent-remove"
			onclick={() => remove(file.id)}
			use:tooltip={'Remove from list'}
			aria-label="Remove {file.name} from recent files"
		>
			<Icon name="x" size={12} />
		</button>
	</div>
{/each}

<style>
	.recent-row {
		display: flex;
		align-items: center;
		padding-right: var(--space-sm);
		color: var(--text-muted);
	}

	.recent-row:hover,
	.recent-row:focus-within {
		background: var(--surface-hover);
		color: var(--text);
	}

	.recent-open {
		flex: 1;
		min-width: 0;
		gap: var(--space-md);
		padding: var(--space-md);
		color: inherit;
		font-family: inherit;
		text-align: left;
		background: transparent;
	}

	.recent-open:focus-visible {
		outline-offset: -2px;
	}

	.recent-name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.recent-time {
		font-size: var(--font-sm);
		color: var(--text-muted);
		white-space: nowrap;
	}

	.recent-remove {
		padding: 0;
	}

	.recent-remove:hover {
		color: var(--error);
		background: var(--error-bg);
	}

	.compact {
		border-radius: var(--radius-sm);
	}

	.compact .recent-open {
		gap: var(--space-sm);
		padding: var(--space-sm);
	}
</style>
