<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { useStore, useSvelteFlow, useUpdateNodeInternals } from '@xyflow/svelte';
	import { graphStore } from '$lib/model/graph';
	import { eventStore } from '$lib/model/events';
	import { historyStore } from '$lib/model/history';
	import { dropTargetBridge } from '$lib/stores/dropTargetBridge';
	import { importFile } from '$lib/schema/fileOps';
	import { ALL_COMPONENT_EXTENSIONS } from '$lib/types/component';
	import { GRID_SIZE } from '$lib/constants/grid';

	interface Props {
		pendingUpdates: string[];
		onUpdatesProcessed: (ids: string[]) => void;
	}

	let { pendingUpdates, onUpdatesProcessed }: Props = $props();

	const { screenToFlowPosition } = useSvelteFlow();
	const updateNodeInternals = useUpdateNodeInternals();

	const flow = useStore();

	export function announceMove(key: string, position: { x: number; y: number }) {
		flow.ariaLiveMessage = flow.ariaLabelConfig['node.a11yDescription.ariaLiveMessage']({
			direction: key.slice('Arrow'.length).toLowerCase(),
			...position
		});
	}

	onMount(() => {
		// Register drop handler that has access to screenToFlowPosition
		dropTargetBridge.registerDropHandler(async (event: DragEvent) => {
			const position = screenToFlowPosition({
				x: event.clientX,
				y: event.clientY
			});

			// Check for file drop (import any supported file type)
			const files = event.dataTransfer?.files;
			if (files && files.length > 0) {
				const file = files[0];
				const extension = '.' + file.name.split('.').pop()?.toLowerCase();

				if (ALL_COMPONENT_EXTENSIONS.includes(extension)) {
					const result = await importFile(file, {
						position: {
							x: position.x - 80,
							y: position.y - 30
						},
						fileName: file.name
					});

					if (!result.success && !result.cancelled && result.error) {
						alert(`Failed to import: ${result.error}`);
					}
					return;
				}
			}

			// Check for node drop
			const nodeType = event.dataTransfer?.getData('application/pathview-node');
			if (nodeType) {
				// Snap cursor position to grid - node center will be at cursor
				// (nodes use center origin [0.5, 0.5])
				const snappedX = Math.round(position.x / GRID_SIZE) * GRID_SIZE;
				const snappedY = Math.round(position.y / GRID_SIZE) * GRID_SIZE;

				// addNode uses current navigation context automatically
				historyStore.mutate(() => {
					graphStore.addNode(nodeType, { x: snappedX, y: snappedY });
				});
				return;
			}

			// Check for event drop (works at any level)
			const eventType = event.dataTransfer?.getData('application/pathview-event');
			if (eventType) {
				const eventPos = {
					x: position.x - 40,
					y: position.y - 40
				};

				historyStore.mutate(() => eventStore.addEvent(eventType, eventPos));
				return;
			}
		});
	});

	// Svelte runs the effect after the DOM update. Refresh all changed handles together.
	$effect(() => {
		const ids = pendingUpdates;
		if (!ids.length) return;
		untrack(() => {
			updateNodeInternals(ids);
			onUpdatesProcessed(ids);
		});
	});
</script>
