/**
 * Client side of the docstring HTML shared by PathView and the PathSim
 * documentation. The HTML comes from docstring_html.py (rst_to_html).
 *
 * The same file lives in both repositories (pathsim/pathview and pathsim/docs)
 * and has no imports from either, so that it can move into a shared package
 * unchanged. Keep the copies identical.
 */

/**
 * Restructure the docutils definition lists (Parameters, Inputs, Outputs, ...)
 * into parameter lists. Each <dt> becomes the name, followed by the type if the
 * entry has one, and the <dd> stays the description below it:
 *
 *   <dl class="param-list">
 *     <dt><span class="param-name">name</span><span class="param-type">type</span></dt>
 *     <dd>description</dd>
 *   </dl>
 *
 * The markup of the name and of the description is kept. Lists that were
 * already restructured are skipped, so the function can run more than once.
 */
export function formatParameterLists(container: HTMLElement): void {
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
