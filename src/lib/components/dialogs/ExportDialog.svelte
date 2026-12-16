<script lang="ts">
	import { graphStore } from '$lib/stores/graph';
	import { eventStore } from '$lib/stores/events';
	import { settingsStore } from '$lib/stores/settings';
	import { codeContextStore } from '$lib/stores/codeContext';
	import { exportToPython } from '$lib/pyodide/pathsimRunner';
	import CodePreviewDialog from './CodePreviewDialog.svelte';

	interface Props {
		open: boolean;
		onClose: () => void;
	}

	let { open = false, onClose }: Props = $props();

	const code = $derived(open ? generateCode() : '');

	function generateCode(): string {
		const { nodes, connections } = graphStore.toJSON();
		const settings = settingsStore.get();
		const codeContext = codeContextStore.getCode();
		const events = eventStore.toJSON();

		return exportToPython(nodes, connections, settings, codeContext, events);
	}
</script>

<CodePreviewDialog
	{open}
	{onClose}
	{code}
	title="Export Python Code"
	filename="pathview_simulation.py"
/>
