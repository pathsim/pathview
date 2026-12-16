<script lang="ts">
	import { slide } from 'svelte/transition';
	import { onDestroy, untrack } from 'svelte';
	import {
		renderDocstring,
		renderCodeBlocks,
		updateCodeBlockTheme,
		cleanupCodeBlocks,
		getKatexCssUrl
	} from '$lib/utils/rstRenderer';
	import { formatDocstring } from '$lib/ui/docstringHtml';
	import { themeStore } from '$lib/stores/theme';
	import Icon from '$lib/ui/Icon.svelte';

	interface Props {
		// Raw docstring (needs rendering)
		docstring?: string | undefined;
		// Pre-rendered HTML (display directly)
		docstringHtml?: string | undefined;
		// When true, render the docs immediately and hide the toggle button.
		alwaysExpanded?: boolean;
	}

	let { docstring, docstringHtml, alwaysExpanded = false }: Props = $props();

	// alwaysExpanded is a static prop in practice; capture once for the
	// initial expanded state. Subsequent changes are handled by the reset
	// effect below.
	let expanded = $state(untrack(() => alwaysExpanded));
	let renderedDocs = $state<string>('');
	let loading = $state(false);
	let container: HTMLDivElement | undefined = $state();

	// Check if we have any documentation to show
	const hasDocumentation = $derived(!!docstring || !!docstringHtml);

	// Generation counter: each loadDocs invocation gets a unique id; if a
	// newer load starts while an older one is still in flight, the older
	// resolution must not overwrite the newer's result.
	let loadGen = 0;

	async function loadDocs() {
		if (renderedDocs) return;
		const html = docstringHtml || docstring;
		if (!html) return;
		const gen = ++loadGen;
		loading = true;
		try {
			const result = await renderDocstring(html);
			if (gen !== loadGen) return; // superseded by a newer load
			renderedDocs = result;
		} catch (e) {
			if (gen !== loadGen) return;
			console.error('Failed to render docstring:', e);
			renderedDocs = '<p class="docs-error">Failed to render documentation.</p>';
		}
		if (gen === loadGen) loading = false;
	}

	async function toggle() {
		expanded = !expanded;
		if (expanded) await loadDocs();
	}

	// Apply DOM transformations after rendered HTML is inserted
	$effect(() => {
		if (renderedDocs && container && !loading) {
			// Use tick-like delay to ensure DOM is updated
			requestAnimationFrame(async () => {
				if (!container) return;
				formatDocstring(container);
				await renderCodeBlocks(container);
			});
		}
	});

	// Update code block theme when theme changes
	const unsubscribeTheme = themeStore.subscribe(() => {
		if (expanded && container) {
			updateCodeBlockTheme();
		}
	});

	// Reset state when docstring changes. In alwaysExpanded mode the toggle
	// state stays true and we re-load the new content. The loadDocs call
	// must be untracked — it reads renderedDocs internally, and without
	// untrack the subsequent write to renderedDocs would re-trigger this
	// effect in an infinite loop.
	$effect(() => {
		const _ = docstring || docstringHtml;
		if (_) {
			cleanupCodeBlocks();
			renderedDocs = '';
			if (alwaysExpanded) {
				untrack(() => loadDocs());
			} else {
				expanded = false;
			}
		}
	});

	// Cleanup on destroy
	onDestroy(() => {
		unsubscribeTheme();
		cleanupCodeBlocks();
	});
</script>

<svelte:head>
	<link rel="stylesheet" href={getKatexCssUrl()} />
</svelte:head>

{#if hasDocumentation}
	<div class="docs-section" class:always-expanded={alwaysExpanded}>
		{#if !alwaysExpanded}
			<button class="docs-toggle" onclick={toggle}>
				<span class="toggle-icon" class:expanded>
					<Icon name="chevron-right" size={12} />
				</span>
				Documentation
			</button>
		{/if}
		{#if expanded}
			{#if alwaysExpanded}
				<div class="docs-content" bind:this={container}>
					{#if loading}
						<div class="docs-loading">Loading documentation...</div>
					{:else}
						{@html renderedDocs}
					{/if}
				</div>
			{:else}
				<div class="docs-content" transition:slide={{ duration: 200 }} bind:this={container}>
					{#if loading}
						<div class="docs-loading">Loading documentation...</div>
					{:else}
						{@html renderedDocs}
					{/if}
				</div>
			{/if}
		{/if}
	</div>
{/if}

<style>
	.docs-section {
		border-top: 1px solid var(--border);
		padding-top: var(--space-md);
		margin-top: var(--space-md);
		margin-left: calc(-1 * var(--space-md));
		margin-right: calc(-1 * var(--space-md));
		padding-left: var(--space-md);
		padding-right: var(--space-md);
	}

	/* Always-expanded uses no border / no negative margins so it can sit
	 * inside the detail column without bleeding past container edges. */
	.docs-section.always-expanded {
		border-top: none;
		padding: 0;
		margin: 0;
	}

	.docs-toggle {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		background: none;
		border: none;
		padding: 0;
		font-size: var(--font-sm);
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.5px;
		cursor: pointer;
		text-align: left;
	}

	.docs-toggle:hover {
		color: var(--text);
	}

	.toggle-icon {
		display: flex;
		transition: transform var(--transition-fast);
		flex-shrink: 0;
	}

	.toggle-icon.expanded {
		transform: rotate(90deg);
	}

	.docs-content {
		container: docs / inline-size;
		margin-top: var(--space-md);
		font-size: var(--font-base);
		line-height: 1.6;
		color: var(--text-muted);
	}

	.docs-loading {
		color: var(--text-muted);
		font-style: italic;
	}

	/* Docutils HTML output styles */
	.docs-content :global(p) {
		margin: 0 0 0.75em 0;
	}

	.docs-content :global(p:last-child) {
		margin-bottom: 0;
	}

	.docs-content :global(h1),
	.docs-content :global(h2),
	.docs-content :global(h3),
	.docs-content :global(h4),
	.docs-content :global(h5) {
		font-weight: 600;
		color: var(--text-muted);
		margin: 1.5em 0 0.5em 0;
	}

	.docs-content :global(h4) {
		font-size: var(--font-base);
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	/* Inline code — monospace, body size, accent colour, no pill chrome */
	.docs-content :global(tt),
	.docs-content :global(code),
	.docs-content :global(.literal) {
		font-family: var(--font-mono);
		font-size: inherit;
		color: var(--accent);
		background: none;
		padding: 0;
		border: none;
		border-radius: 0;
	}

	/* Code block wrapper with header */
	.docs-content :global(.code-block-wrapper) {
		margin: 0.75em 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		overflow: hidden;
	}

	/* Hide header in docs code blocks - no copy button or label needed */
	.docs-content :global(.code-block-header) {
		display: none;
	}

	.docs-content :global(.cm-container) {
		font-size: var(--font-base);
		line-height: 1.4;
	}

	/* CodeMirror overrides for compact display */
	.docs-content :global(.cm-editor) {
		background: var(--surface);
		font-size: var(--font-base) !important;
	}

	.docs-content :global(.cm-scroller),
	.docs-content :global(.cm-content),
	.docs-content :global(.cm-line) {
		font-size: var(--font-base) !important;
	}

	/* Hide line numbers in docs code blocks */
	.docs-content :global(.cm-gutters) {
		display: none;
	}

	/* Fallback pre/code styles (before CodeMirror processes) */
	.docs-content :global(pre:not(.cm-processed)),
	.docs-content :global(.literal-block) {
		background: var(--surface-raised);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: var(--space-sm);
		margin: 0.75em 0;
		overflow-x: auto;
		font-family: var(--font-mono);
		font-size: var(--font-sm);
		line-height: 1.5;
	}

	.docs-content :global(pre:not(.cm-processed) code),
	.docs-content :global(.literal-block code) {
		background: none;
		padding: 0;
		font-size: inherit;
		color: var(--text-muted);
		border: none;
	}

	/* Parameter lists (definition lists and footnotes restructured by formatDocstring):
	 * a panel with one row per entry, the name and the type left of the
	 * description, stacked when the documentation is narrow */
	.docs-content :global(.param-list) {
		display: grid;
		grid-template-columns: max-content 1fr;
		margin: 0 0 var(--space-sm) 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface);
		overflow: hidden;
	}

	.docs-content :global(.param-list dt),
	.docs-content :global(.param-list dd) {
		margin: 0;
		padding: var(--space-xs) var(--space-sm);
		border-top: 1px solid var(--border);
	}

	.docs-content :global(.param-list dt:first-of-type),
	.docs-content :global(.param-list dt:first-of-type + dd) {
		border-top: none;
	}

	.docs-content :global(.param-list dd) {
		border-left: 1px solid var(--border);
	}

	.docs-content :global(.param-list dt) {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-sm);
		font-family: var(--font-mono);
		font-size: var(--font-sm);
	}

	.docs-content :global(.param-name) {
		font-weight: 500;
		color: var(--node-color, var(--accent));
	}

	.docs-content :global(.param-type) {
		color: var(--text-muted);
		white-space: nowrap;
	}

	.docs-content :global(.param-list dd > :last-child) {
		margin-bottom: 0;
	}

	@container docs (max-width: 420px) {
		.docs-content :global(.param-list) {
			grid-template-columns: 1fr;
		}

		.docs-content :global(.param-name) {
			overflow-wrap: anywhere;
		}

		.docs-content :global(.param-list dd) {
			border-left: none;
		}

		.docs-content :global(.param-list dt + dd) {
			border-top: none;
			padding-top: 0;
		}
	}

	/* RST sections */
	.docs-content :global(.section) {
		margin-top: var(--space-sm);
	}

	.docs-content :global(.section:first-child) {
		margin-top: 0;
	}

	/* Section headers (h3, h4 inside .section) - match .section-title style */
	.docs-content :global(.section h3),
	.docs-content :global(.section h4) {
		font-size: var(--font-sm);
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.5px;
		color: var(--text-muted);
		margin: 0 0 var(--space-xs) 0;
	}

	/* Math blocks from docutils */
	.docs-content :global(.math),
	.docs-content :global(div.math) {
		margin: 0.5em 0;
		text-align: center;
	}

	/* KaTeX styling */
	.docs-content :global(.katex) {
		font-size: 1.3em;
	}

	.docs-content :global(.katex-display) {
		margin: 0.5em 0;
	}

	/* Field lists */
	.docs-content :global(.field-list) {
		margin: 0.75em 0;
	}

	.docs-content :global(.field-name) {
		font-weight: 600;
	}

	.docs-content :global(.field-body) {
		margin-left: 0.5em;
	}

	/* Docutils admonitions */
	.docs-content :global(.note),
	.docs-content :global(.warning),
	.docs-content :global(.tip),
	.docs-content :global(.admonition) {
		margin: 0.75em 0;
		padding: var(--space-sm);
		border-radius: var(--radius-sm);
		background: var(--surface-raised);
		border-left: 3px solid var(--accent);
	}

	.docs-content :global(.warning) {
		border-left-color: var(--warning);
	}

	.docs-content :global(.admonition-title) {
		font-weight: 600;
		margin-bottom: 0.5em;
	}

	.docs-content :global(.no-docs) {
		color: var(--text-muted);
		font-style: italic;
	}

	/* Lists */
	.docs-content :global(ul),
	.docs-content :global(ol) {
		margin: 0.5em 0;
		padding-left: 1.5em;
	}

	.docs-content :global(li) {
		margin: 0.25em 0;
	}

	/* Hyperlinks */
	.docs-content :global(a) {
		color: var(--accent);
		text-decoration: none;
	}

	.docs-content :global(a:hover) {
		color: var(--accent-hover);
		text-decoration: underline;
	}

	/* Tables */
	.docs-content :global(table) {
		width: 100%;
		border-collapse: collapse;
		margin: 0.75em 0;
		font-size: var(--font-sm);
	}

	.docs-content :global(table th),
	.docs-content :global(table td) {
		padding: var(--space-xs) var(--space-sm);
		border: 1px solid var(--border);
		text-align: left;
	}

	.docs-content :global(table th) {
		background: var(--surface-raised);
		font-weight: 600;
		color: var(--text-muted);
	}

	/* Strong text */
	.docs-content :global(strong) {
		font-weight: 600;
	}

	/* Blockquote */
	.docs-content :global(blockquote) {
		margin: 0.75em 0;
		padding-left: var(--space-md);
		border-left: 3px solid var(--accent);
		color: var(--text-muted);
	}
</style>
