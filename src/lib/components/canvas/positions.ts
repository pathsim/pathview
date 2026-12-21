import type { Node } from '@xyflow/svelte';
import { eventStore } from '$lib/stores/events';
import { graphStore } from '$lib/stores/graph';
import { historyStore } from '$lib/stores/history';

/** A nudge creates one edit. During a drag, mutate uses the snapshot taken at drag start. */
export function commitPositions(nodes: Node[]): void {
	if (!nodes.length) return;
	historyStore.mutate(() => {
		for (const { id, type, position } of nodes) {
			if (type === 'eventNode') {
				eventStore.updateEventPosition(id, position);
			} else if (type === 'annotation') {
				graphStore.updateAnnotationPosition(id, { ...position });
			} else {
				graphStore.updateNodePosition(id, position);
			}
		}
	});
}
