import { writable } from 'svelte/store';
import { graphStore } from './graph';
import { replaceGraph } from './graph/serialization';

type Snapshot = ReturnType<typeof graphStore.toJSON>;

const MAX_HISTORY = 50;
const undoStack: Snapshot[] = [];
const redoStack: Snapshot[] = [];
const store = writable({ canUndo: false, canRedo: false });
let pending: Snapshot | null = null;
let restoring = false;

function updateStore(): void {
	store.set({ canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 });
}

/**
 * Graph edits share untouched branches with the previous snapshot. Check only
 * the changed branches by value, ignoring absent optional fields and key order.
 */
function sameValue(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
	if (Array.isArray(a)) {
		return Array.isArray(b) && a.length === b.length && a.every((value, i) => sameValue(value, b[i]));
	}
	if (Array.isArray(b)) return false;

	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	return Object.keys(left).every(key => sameValue(left[key], right[key]))
		&& Object.keys(right).every(key => right[key] === undefined || Object.hasOwn(left, key));
}

function restore(snapshot: Snapshot): void {
	// Canvas effects must use the restored positions through the next render.
	restoring = true;
	try {
		replaceGraph(snapshot, graphStore.getCurrentPath());
	} finally {
		queueMicrotask(() => { restoring = false; });
	}
}

function beginEdit(): void {
	pending ??= graphStore.toJSON();
}

function endEdit(cancelled = false): void {
	const before = pending;
	pending = null;
	if (!before || sameValue(before, graphStore.toJSON())) return;
	if (cancelled) {
		restore(before);
		return;
	}

	undoStack.push(before);
	if (undoStack.length > MAX_HISTORY) undoStack.shift();
	redoStack.length = 0;
	updateStore();
}

/** Nested calls and edits during a drag belong to the outer edit. */
function mutate<T>(fn: () => T): T {
	if (pending) return fn();

	beginEdit();
	try {
		const result = fn();
		endEdit();
		return result;
	} catch (error) {
		endEdit(true);
		throw error;
	}
}

function step(from: Snapshot[], to: Snapshot[]): boolean {
	if (pending || !from.length) return false;
	const current = graphStore.toJSON();
	restore(from[from.length - 1]);
	from.pop();
	to.push(current);
	updateStore();
	return true;
}

function clear(): void {
	undoStack.length = 0;
	redoStack.length = 0;
	pending = null;
	updateStore();
}

export const historyStore = {
	subscribe: store.subscribe,
	mutate,
	beginDrag: beginEdit,
	endDrag: () => endEdit(),
	cancelDrag: () => endEdit(true),
	undo: () => step(undoStack, redoStack),
	redo: () => step(redoStack, undoStack),
	clear,
	isRestoringState: () => restoring
};
