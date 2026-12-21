<script lang="ts">
	import { model } from '$lib/model/document';
	import { exportToPython } from '$lib/pyodide/pathsimRunner';
	import CodePreviewDialog from './CodePreviewDialog.svelte';

	interface Props {
		open: boolean;
		onClose: () => void;
	}

	let { open = false, onClose }: Props = $props();

	const code = $derived.by(() => {
		if (!open) return '';
		const { nodes, connections, events, settings, code } = $model;
		return exportToPython(nodes, connections, settings, code, events);
	});
</script>

<CodePreviewDialog
	{open}
	{onClose}
	{code}
	title="Export Python Code"
	filename="pathview_simulation.py"
/>
