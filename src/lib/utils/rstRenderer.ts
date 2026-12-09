/**
 * Docstring renderer - processes HTML from docutils and renders math with KaTeX
 * and code blocks with CodeMirror.
 *
 * The RST is converted to HTML by docstring_html.py (at build time, or in the
 * Pyodide worker for installed toolboxes). The parameter lists are restructured
 * by $lib/utils/docstringHtml.
 */

import { loadKatex } from './katexLoader';
import { loadCodeMirrorModules, createEditorExtensions, type CodeMirrorModules } from './codemirror';

// Track CodeMirror editor instances for cleanup
let editorViews: import('@codemirror/view').EditorView[] = [];
let codeBlocks: { wrapper: HTMLElement; code: string }[] = [];
let cmModules: CodeMirrorModules | null = null;

/**
 * Process HTML from docutils and render math with KaTeX
 */
export async function renderDocstring(html: string): Promise<string> {
	if (!html?.trim()) {
		return '<p class="no-docs">No documentation available.</p>';
	}

	// Load KaTeX
	const k = await loadKatex();

	// Create a temporary div to parse the HTML
	const temp = document.createElement('div');
	temp.innerHTML = html;

	// Find all math elements - docutils outputs math in <span class="math"> or <div class="math">
	const mathElements = temp.querySelectorAll('.math');

	for (const el of mathElements) {
		const latex = el.textContent || '';
		if (!latex.trim()) continue;

		try {
			// Clean up the LaTeX
			let cleaned = latex
				.replace(/^\\\(|\\\)$/g, '')  // Remove \( \) delimiters
				.replace(/^\\\[|\\\]$/g, '')  // Remove \[ \] delimiters
				.trim();

			// Convert unsupported environments
			cleaned = cleaned
				.replace(/\\begin\{eqnarray\*?\}/g, '\\begin{aligned}')
				.replace(/\\end\{eqnarray\*?\}/g, '\\end{aligned}');

			// Wrap multi-line equations in aligned environment if not already wrapped
			if (cleaned.includes('\\\\') && !cleaned.includes('\\begin{')) {
				cleaned = `\\begin{aligned}${cleaned}\\end{aligned}`;
			}

			const isDisplay = el.tagName === 'DIV' || latex.includes('\\[');

			const rendered = k.default.renderToString(cleaned, {
				displayMode: isDisplay,
				throwOnError: false,
				strict: false
			});

			el.innerHTML = rendered;
			el.classList.add('katex-rendered');
		} catch (e) {
			console.warn('KaTeX error for:', latex, e);
			// Leave original content
		}
	}

	return temp.innerHTML;
}

/**
 * Detect language from code content
 */
function detectLanguage(code: string): 'python' | 'console' {
	// Check for Python REPL prompts
	if (code.includes('>>>') || code.includes('...')) {
		return 'console';
	}
	return 'python';
}

/**
 * Create a copy button for code blocks
 */
function createCopyButton(code: string): HTMLButtonElement {
	const button = document.createElement('button');
	button.className = 'copy-btn';
	button.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
	button.title = 'Copy code';

	button.addEventListener('click', async () => {
		try {
			await navigator.clipboard.writeText(code);
			button.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
			setTimeout(() => {
				button.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
			}, 2000);
		} catch (e) {
			console.error('Failed to copy:', e);
		}
	});

	return button;
}

/**
 * Render code blocks with CodeMirror syntax highlighting.
 * Call this after the HTML is inserted into the DOM.
 */
export async function renderCodeBlocks(container: HTMLElement): Promise<void> {
	// Clean up existing editors
	cleanupCodeBlocks();

	cmModules = await loadCodeMirrorModules();
	const isDark = document.documentElement.getAttribute('data-theme') !== 'light';

	// Find all pre elements that contain code
	const preElements = container.querySelectorAll('pre');

	for (const preEl of preElements) {
		// Skip if already processed
		if (preEl.classList.contains('cm-processed')) continue;

		// Get code content - either from nested code element or directly from pre
		const codeEl = preEl.querySelector('code');
		const code = codeEl ? codeEl.textContent : preEl.textContent;
		if (!code?.trim()) continue;

		// Mark as processed
		preEl.classList.add('cm-processed');

		const trimmedCode = code.trim();
		const language = detectLanguage(trimmedCode);

		// Create wrapper div
		const wrapper = document.createElement('div');
		wrapper.className = 'code-block-wrapper';

		// Create header
		const header = document.createElement('div');
		header.className = 'code-block-header';

		const label = document.createElement('span');
		label.className = 'code-label';
		label.textContent = language === 'console' ? 'CONSOLE' : 'PYTHON';
		header.appendChild(label);

		header.appendChild(createCopyButton(trimmedCode));
		wrapper.appendChild(header);

		// Create editor container
		const editorDiv = document.createElement('div');
		editorDiv.className = 'cm-container';
		wrapper.appendChild(editorDiv);

		// Replace pre with wrapper
		preEl.parentNode?.replaceChild(wrapper, preEl);

		// Store code and wrapper for theme switching
		codeBlocks.push({ wrapper, code: trimmedCode });

		// Create CodeMirror editor
		const view = new cmModules.EditorView({
			doc: trimmedCode,
			extensions: createEditorExtensions(cmModules, isDark, { readOnly: true }),
			parent: editorDiv
		});

		editorViews.push(view);
	}
}

/**
 * Update code block themes (call when theme changes)
 */
export async function updateCodeBlockTheme(): Promise<void> {
	if (!cmModules || codeBlocks.length === 0) return;

	const isDark = document.documentElement.getAttribute('data-theme') !== 'light';

	// Destroy old editors
	for (const view of editorViews) {
		view.destroy();
	}
	editorViews = [];

	// Recreate editors with new theme
	for (const { wrapper, code } of codeBlocks) {
		const editorDiv = wrapper.querySelector('.cm-container');
		if (!editorDiv) continue;

		// Clear old editor content
		editorDiv.innerHTML = '';

		// Create new editor with updated theme
		const view = new cmModules.EditorView({
			doc: code,
			extensions: createEditorExtensions(cmModules, isDark, { readOnly: true }),
			parent: editorDiv as HTMLElement
		});

		editorViews.push(view);
	}
}

/**
 * Clean up CodeMirror editors (call on component destroy)
 */
export function cleanupCodeBlocks(): void {
	for (const view of editorViews) {
		view.destroy();
	}
	editorViews = [];
	codeBlocks = [];
}

// Re-export for convenience
export { getKatexCssUrl } from './katexLoader';
