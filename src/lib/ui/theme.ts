/* SPDX-License-Identifier: MIT */
export type Theme = 'dark' | 'light';

function initialTheme(key: string): Theme {
	if (typeof window === 'undefined') return 'dark';
	const override = new URL(window.location.href).searchParams.get('theme');
	if (override === 'light' || override === 'dark') return override;
	try {
		const saved = window.localStorage.getItem(key);
		if (saved === 'light' || saved === 'dark') return saved;
	} catch {
		// Embedded pages may have no access to storage.
	}
	return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function createTheme(key: string) {
	let value = initialTheme(key);
	const listeners = new Set<(value: Theme) => void>();

	function set(next: Theme) {
		value = next;
		if (typeof document !== 'undefined') {
			document.documentElement.dataset.theme = value;
			try {
				window.localStorage.setItem(key, value);
			} catch {
				// The theme still works for the life of this page.
			}
		}
		for (const listener of listeners) listener(value);
	}

	set(value);
	const toggle = () => set(value === 'dark' ? 'light' : 'dark');

	function toggleWithTransition(event?: MouseEvent, origin?: HTMLElement) {
		if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			toggle();
			return;
		}

		const anchor = origin ?? (event?.currentTarget instanceof HTMLElement ? event.currentTarget : null);
		let x: number, y: number;
		if (event && event.detail !== 0) {
			x = event.clientX;
			y = event.clientY;
		} else if (anchor) {
			const rect = anchor.getBoundingClientRect();
			x = rect.left + rect.width / 2;
			y = rect.top + rect.height / 2;
		} else {
			toggle();
			return;
		}

		// Percentages keep the circle centered on high-density snapshots.
		const farthest = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
		const center = `${100 * x / innerWidth}% ${100 * y / innerHeight}%`;
		const radius = 100 * farthest / (Math.hypot(innerWidth, innerHeight) / Math.SQRT2);
		const transition = document.startViewTransition(toggle);
		transition.ready.then(() => {
			document.documentElement.animate(
				{ clipPath: [`circle(0% at ${center})`, `circle(${radius}% at ${center})`] },
				{ duration: 500, easing: 'ease-out', pseudoElement: '::view-transition-new(root)' }
			);
		}, () => {
			// A second toggle can skip the animation while the update still runs.
		});
	}

	return {
		get: () => value,
		subscribe(listener: (value: Theme) => void) {
			listeners.add(listener);
			listener(value);
			return () => { listeners.delete(listener); };
		},
		set,
		toggle,
		toggleWithTransition
	};
}
