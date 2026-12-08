<!--
	An event as it appears on the canvas, a diamond with its name, and in icon
	mode its icon from `Event.icon()` below the name.
-->
<script lang="ts">
	import type { EventTypeDefinition } from '$lib/events/types';
	import BlockIcon from '$lib/components/icons/BlockIcon.svelte';

	interface Props {
		event: EventTypeDefinition;
		/** Draw the event as in icon mode, if the event has an icon */
		showIcon?: boolean;
	}

	let { event, showIcon = false }: Props = $props();

	const withIcon = $derived(showIcon && !!event.icon);
</script>

<div class="event-preview-wrapper">
	<div class="event-preview">
		<div class="event-content" class:has-icon={withIcon}>
			<span class="event-name">{event.name}</span>
			{#if withIcon}
				<div class="event-icon"><BlockIcon icon={event.icon ?? ''} title={event.name} /></div>
			{/if}
		</div>
	</div>
</div>

<style>
	.event-preview-wrapper {
		/* Account for rotated content */
		padding: 12px;
	}

	.event-preview {
		width: 64px;
		height: 64px;
		background: var(--surface-raised);
		border: 1px solid var(--edge);
		border-radius: 4px;
		display: flex;
		align-items: center;
		justify-content: center;
		transform: rotate(45deg);
		transition: all 0.15s ease;
	}

	.event-content {
		transform: rotate(-45deg);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		width: 56px;
	}

	.event-name {
		max-width: 100%;
		font-weight: 600;
		font-size: 10px;
		color: var(--text-muted);
		white-space: nowrap;
		letter-spacing: -0.2px;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.event-content.has-icon .event-name {
		font-size: 9px;
		font-weight: 500;
	}

	/* Block icons have a 3:2 viewBox */
	.event-icon {
		width: 36px;
		height: 24px;
		color: var(--accent);
	}
</style>
