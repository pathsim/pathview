// SPDX-License-Identifier: MIT
import { writable } from 'svelte/store';

export interface ConfirmationOptions {
	title: string;
	message: string;
	confirmText?: string;
	cancelText?: string;
}

const store = writable<ConfirmationOptions | null>(null);
let resolvePending: ((confirmed: boolean) => void) | undefined;

function finish(confirmed: boolean) {
	resolvePending?.(confirmed);
	resolvePending = undefined;
	store.set(null);
}

export const confirmationStore = {
	subscribe: store.subscribe,
	show(options: ConfirmationOptions): Promise<boolean> {
		// A replacement must also settle the previous caller's promise.
		resolvePending?.(false);
		return new Promise((resolve) => {
			resolvePending = resolve;
			store.set({ confirmText: 'Confirm', cancelText: 'Cancel', ...options });
		});
	},
	confirm: () => finish(true),
	cancel: () => finish(false)
};
