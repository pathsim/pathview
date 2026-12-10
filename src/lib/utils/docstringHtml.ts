/**
 * Client side of the docstring HTML shared by PathView and the PathSim
 * documentation. The HTML comes from docstring_html.py (rst_to_html).
 *
 * The same file lives in both repositories (pathsim/pathview and pathsim/docs)
 * and has no imports from either, so that it can move into a shared package
 * unchanged. Keep the copies identical.
 */

/**
 * Restructure the docutils lists of a rendered docstring into parameter lists,
 * the definition lists (Parameters, Inputs, Outputs, ...) and the footnotes
 * (References). Lists that were already restructured are skipped, so the
 * function can run more than once.
 */
export function formatDocstring(container: HTMLElement): void {
	formatDefinitionLists(container);
	formatFootnotes(container);
}

/**
 * Each <dt> of a definition list becomes the name, followed by the type if the
 * entry has one, and the <dd> stays the description below it:
 *
 *   <dl class="param-list">
 *     <dt><span class="param-name">name</span><span class="param-type">type</span></dt>
 *     <dd>description</dd>
 *   </dl>
 *
 * The markup of the name and of the description is kept.
 */
function formatDefinitionLists(container: HTMLElement): void {
	for (const dl of container.querySelectorAll('dl.docutils')) {
		dl.classList.replace('docutils', 'param-list');
		for (const dt of dl.querySelectorAll(':scope > dt')) {
			const name = document.createElement('span');
			name.className = 'param-name';
			const types: string[] = [];
			for (const node of Array.from(dt.childNodes)) {
				if (node instanceof Element && node.classList.contains('classifier')) {
					types.push(node.textContent?.trim() ?? '');
				} else if (!(node instanceof Element && node.classList.contains('classifier-delimiter'))) {
					name.append(node);
				}
			}
			name.normalize();
			if (name.firstChild?.nodeType === Node.TEXT_NODE) {
				name.firstChild.textContent = name.firstChild.textContent?.trimStart() ?? '';
			}
			if (name.lastChild?.nodeType === Node.TEXT_NODE) {
				name.lastChild.textContent = name.lastChild.textContent?.trimEnd() ?? '';
			}
			dt.replaceChildren(name);
			const type = types.filter(Boolean).join(' : ');
			if (type) {
				const typeEl = document.createElement('span');
				typeEl.className = 'param-type';
				typeEl.textContent = type;
				dt.append(typeEl);
			}
		}
	}
}

/**
 * Each run of footnote tables (one table per footnote) becomes one parameter
 * list with the label as the name and the citation as the description:
 *
 *   <dl class="param-list">
 *     <dt><span class="param-name">[1]</span></dt>
 *     <dd>citation</dd>
 *   </dl>
 *
 * The links between the footnotes and their references in the text are
 * removed, because docutils numbers the footnotes of every docstring from 1
 * and a page that shows several docstrings would link to the wrong one.
 */
function formatFootnotes(container: HTMLElement): void {
	for (const reference of container.querySelectorAll('a.footnote-reference')) {
		reference.replaceWith(reference.textContent ?? '');
	}
	for (const table of container.querySelectorAll('table.footnote')) {
		if (!table.isConnected) continue;
		const dl = document.createElement('dl');
		dl.className = 'param-list';
		table.before(dl);
		let next: Element | null = table;
		while (next?.matches('table.footnote')) {
			const footnote: Element = next;
			next = footnote.nextElementSibling;
			const [label, citation] = footnote.querySelectorAll('td');
			const dt = document.createElement('dt');
			const name = document.createElement('span');
			name.className = 'param-name';
			name.textContent = label?.textContent?.trim() ?? '';
			dt.append(name);
			const dd = document.createElement('dd');
			if (citation) {
				// "(1, 2)" before the citation: the links back to the references
				const backlinks = citation.firstElementChild;
				if (backlinks?.matches('em') && backlinks.querySelector('a.fn-backref')) backlinks.remove();
				dd.append(...Array.from(citation.childNodes));
				if (dd.firstChild?.nodeType === Node.TEXT_NODE) {
					dd.firstChild.textContent = dd.firstChild.textContent?.trimStart() ?? '';
				}
			}
			dl.append(dt, dd);
			footnote.remove();
		}
	}
}
