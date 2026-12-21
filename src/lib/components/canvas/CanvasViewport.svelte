<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { get, type Readable } from 'svelte/store';
	import { useStore, useSvelteFlow, type Node } from '@xyflow/svelte';
	import { assemblyAnimationTrigger, runAssemblyAnimation } from '$lib/animation/assemblyAnimation';
	import { runFlyInAnimation } from '$lib/animation/flyInAnimation';
	import { plotDataStore } from '$lib/plotting/processing/plotDataStore';
	import { pinnedPreviewsStore } from '$lib/stores/pinnedPreviews';
	import {
		fitViewTrigger, fitViewPadding, zoomInTrigger, zoomOutTrigger, panTrigger,
		focusNodeTrigger, registerScreenToFlowConverter, flyInAnimationTrigger
	} from '$lib/stores/viewActions';
	import type { NodeInstance } from '$lib/types/nodes';
	import { previewSideForRotation, extendBoundsForPreview } from '$lib/utils/previewBounds';
	import { editorViewport, MAX_FIT_ZOOM, visibleBounds as boundsInFlow } from './viewport';

	let { embedded }: { embedded: boolean } = $props();
	const flow = useStore();
	const {
		getNodes, getEdges, getNodesBounds, fitBounds, fitView, zoomIn, zoomOut,
		getViewport, setViewport, screenToFlowPosition
	} = useSvelteFlow();
	const fitDuration = 300;
	const zoomDuration = 200;

	export function visibleBounds() {
		return flow.viewportInitialized ? boundsInFlow(getViewport(), flow) : null;
	}

	function animationViewport() {
		return { ...getViewport(), width: flow.width, height: flow.height };
	}

	function modelBounds(nodes: Node[]) {
		const bounds = getNodesBounds(nodes);
		if (embedded || !get(pinnedPreviewsStore)) return bounds;
		const { plots } = get(plotDataStore);
		let left = bounds.x, top = bounds.y;
		let right = left + bounds.width, bottom = top + bounds.height;
		for (const node of nodes) {
			if (node.type !== 'pathview' || !plots.has(node.id)) continue;
			const { x, y, width, height } = getNodesBounds([node]);
			const rotation = (node.data as NodeInstance).params?.['_rotation'] as number;
			const preview = extendBoundsForPreview(
				{ left: x, top: y, right: x + width, bottom: y + height },
				previewSideForRotation(rotation)
			);
			left = Math.min(left, preview.left);
			top = Math.min(top, preview.top);
			right = Math.max(right, preview.right);
			bottom = Math.max(bottom, preview.bottom);
		}
		return { x: left, y: top, width: right - left, height: bottom - top };
	}

	function fit(duration: number) {
		const nodes = getNodes();
		if (!nodes.length) return;
		const bounds = modelBounds(nodes);
		const viewport = embedded ? null : editorViewport(bounds, flow, get(fitViewPadding));
		if (viewport) void setViewport(viewport, { duration });
		else void fitBounds(bounds, { duration });
	}

	// SvelteFlow measures both the container and the nodes. Only previews
	// follow subsequent resizes. The editor keeps the user's pan and zoom.
	let fitPending = $state(true);
	$effect(() => {
		if (!embedded && !fitPending) return;
		if (!flow.viewportInitialized || !flow.width || !flow.height) return;
		if (flow.nodes.length && !flow.nodesInitialized) return;
		untrack(() => fit(embedded ? 0 : fitDuration));
		fitPending = false;
	});

	// Svelte stores emit their current value on subscription. A new canvas
	// must not replay a command from a previous editor session.
	function onCommand<T>(store: Readable<T>, run: (value: T) => void) {
		let mounted = false;
		const unsubscribe = store.subscribe(value => {
			if (mounted) run(value);
		});
		mounted = true;
		return unsubscribe;
	}

	onMount(() => {
		registerScreenToFlowConverter(screenToFlowPosition);
		const subscriptions = [
			onCommand(assemblyAnimationTrigger, () => runAssemblyAnimation(
				() => getNodes().map(n => ({ id: n.id, x: n.position.x, y: n.position.y })),
				() => getEdges().map(e => ({ id: e.id, source: e.source, target: e.target })),
				() => fit(0),
				animationViewport
			))
		];
		if (!embedded) subscriptions.push(
			onCommand(fitViewTrigger, () => { fitPending = true; }),
			onCommand(zoomInTrigger, () => zoomIn({ duration: zoomDuration })),
			onCommand(zoomOutTrigger, () => zoomOut({ duration: zoomDuration })),
			onCommand(panTrigger, delta => {
				const { x, y, zoom } = getViewport();
				void setViewport({ x: x + delta.x, y: y + delta.y, zoom });
			}),
			onCommand(focusNodeTrigger, ({ nodeId }) => fitView({
				nodes: [{ id: nodeId }], padding: 0.5, duration: fitDuration, maxZoom: MAX_FIT_ZOOM
			})),
			onCommand(flyInAnimationTrigger, ({ nodeId, position, cursorScreen }) =>
				runFlyInAnimation(nodeId, position, animationViewport, cursorScreen, screenToFlowPosition))
		);
		return () => subscriptions.forEach(unsubscribe => unsubscribe());
	});
</script>
