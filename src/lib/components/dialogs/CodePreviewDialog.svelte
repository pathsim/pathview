<script lang="ts">
	import { themeStore } from '$lib/stores/theme';
	import { downloadPython } from '$lib/utils/download';
	import { tooltip } from '$lib/ui/Tooltip.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { loadCodeMirrorModules, createEditorExtensions } from '$lib/utils/codemirror';
	import DialogShell from './shared/DialogShell.svelte';

	interface Props {
		open: boolean;
		code: string;
		title: string;
		filename?: string;
		onClose: () => void;
	}

	let { open, code, title, filename, onClose }: Props = $props();

	const titleId = $props.id();
	let editorContainer = $state<HTMLDivElement | undefined>(undefined);
	let editorLoading = $state(true);
	let copied = $state(false);
	let copyFailed = $state(false);

	$effect(() => {
		const parent = editorContainer;
		if (!open || !parent) return;
		const dark = $themeStore === 'dark';
		const doc = code;
		let view: import('@codemirror/view').EditorView | undefined;
		let disposed = false;
		editorLoading = true;
		copied = false;
		copyFailed = false;

		void loadCodeMirrorModules().then((modules) => {
			if (disposed) return;
			view = new modules.EditorView({
				doc,
				extensions: createEditorExtensions(modules, dark, { readOnly: true }),
				parent
			});
			editorLoading = false;
		});

		return () => {
			disposed = true;
			view?.destroy();
		};
	});

	async function copyToClipboard() {
		try {
			await navigator.clipboard.writeText(code);
		} catch {
			copyFailed = true;
			return;
		}
		copyFailed = false;
		copied = true;
		setTimeout(() => (copied = false), 2000);
	}
</script>

<DialogShell
	{open}
	{onClose}
	ariaLabelledby={titleId}
	backdropClass={filename ? 'dialog-backdrop' : 'dialog-backdrop nested'}
	dataTour={filename ? 'dialog-python-export' : undefined}
	dialogClass="dialog glass-panel code-preview-dialog"
>
	<div class="dialog-header">
		<span id={titleId}>{title}</span>
		<div class="header-actions">
			{#if copyFailed}
				<span role="alert">Copy failed</span>
			{/if}
			<button
				class="icon-btn"
				class:success={copied}
				onclick={copyToClipboard}
				use:tooltip={copied ? "Copied!" : "Copy to Clipboard"}
				aria-label="Copy to Clipboard"
			>
				<Icon name={copied ? 'check' : 'copy'} size={16} />
			</button>
			{#if filename}
				{@const downloadName = filename}
				<button
					class="icon-btn"
					onclick={() => downloadPython(code, downloadName)}
					use:tooltip={'Download .py'}
					aria-label="Download Python file"
				>
					<Icon name="download" size={16} />
				</button>
			{/if}
			<button
				class="icon-btn"
				onclick={onClose}
				use:tooltip={{ text: "Close", shortcut: "Esc" }}
				aria-label="Close"
			>
				<Icon name="x" size={16} />
			</button>
		</div>
	</div>

	<div class="dialog-body">
		<div class="code-preview" bind:this={editorContainer}>
			{#if editorLoading}
				<div class="loading">Loading...</div>
			{/if}
		</div>
	</div>
</DialogShell>

<style>
	:global(.code-preview-dialog) {
		width: 90%;
		max-width: 800px;
		max-height: 80vh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
	}

	.dialog-body {
		overflow: hidden;
	}

	.code-preview {
		overflow: hidden;
	}

	.code-preview :global(.cm-editor) {
		max-height: 600px;
	}

	.code-preview :global(.cm-scroller) {
		overflow: auto;
	}

	.code-preview :global(.cm-content) {
		padding: 0;
	}

	.loading {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--text-muted);
		font-size: var(--font-md);
	}
</style>
