<script lang="ts">
	import { onMount } from 'svelte';
	import { useStore, useSvelteFlow, useUpdateNodeInternals } from '@xyflow/svelte';
	import { graphStore } from '$lib/stores/graph';
	import { eventStore } from '$lib/stores/events';
	import { historyStore } from '$lib/stores/history';
	import { dropTargetBridge } from '$lib/stores/dropTargetBridge';
	import { importFile } from '$lib/schema/fileOps';
	import { ALL_COMPONENT_EXTENSIONS } from '$lib/types/component';
	import { GRID_SIZE } from '$lib/constants/grid';

	interface Props {
		pendingUpdates: string[];
		onUpdatesProcessed: () => void;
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

	// Process pending node internal updates
	$effect(() => {
		if (pendingUpdates.length > 0) {
			// Use setTimeout to ensure DOM has updated
			setTimeout(() => {
				pendingUpdates.forEach((id) => {
					if (typeof updateNodeInternals === 'function') {
						updateNodeInternals(id);
					}
				});
				onUpdatesProcessed();
			}, 10);
		}
	});
</script>
