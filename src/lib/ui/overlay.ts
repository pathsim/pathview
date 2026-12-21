// SPDX-License-Identifier: MIT
const layers: HTMLElement[] = [];

function focusInitial(node: HTMLElement) {
	// A nested popover can still contain a marked control while closed.
	for (const target of node.querySelectorAll<HTMLElement>('[data-initial-focus], [role="menuitem"]:enabled')) {
		target.focus({ preventScroll: true });
		if (document.activeElement === target) return;
	}
	node.focus({ preventScroll: true });
}

// A control can consume Escape before it reaches the document. Only the
// frontmost layer handles keys that would otherwise reach editor shortcuts.
export function activateOverlay(node: HTMLElement, handleKey: (event: KeyboardEvent) => void) {
	const previous = document.activeElement;
	layers.push(node);
	focusInitial(node);

	function keydown(event: KeyboardEvent) {
		if (layers.at(-1) !== node) return;
		event.stopPropagation();
		if (!event.defaultPrevented && !event.isComposing) handleKey(event);
	}

	document.addEventListener('keydown', keydown);
	return () => {
		document.removeEventListener('keydown', keydown);
		layers.splice(layers.indexOf(node), 1);
		if (previous instanceof HTMLElement && (node.contains(document.activeElement) || document.activeElement === document.body)) {
			previous.focus({ preventScroll: true });
		}
	};
}

export function containTab(node: HTMLElement, event: KeyboardEvent) {
	const controls = Array.from(node.querySelectorAll<HTMLElement>(
		'button, input, textarea, select, a[href], [tabindex], [contenteditable="true"]'
	)).filter(el => el.tabIndex >= 0 && !el.matches(':disabled, [inert], [inert] *')
		&& el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
	const first = controls[0] ?? node;
	const last = controls.at(-1) ?? node;
	const active = document.activeElement;
	if (!node.contains(active) || active === node || active === (event.shiftKey ? first : last)) {
		event.preventDefault();
		(event.shiftKey ? last : first).focus();
	}
}
