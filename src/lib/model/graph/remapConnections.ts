import type { Connection } from '$lib/types/nodes';
import { queueRemoveConnection } from '$lib/simulation/mutationQueue';

/** Returning null removes a wire from both the model and the running simulation. */
export function remapConnections(
	connections: Connection[],
	edit: (connection: Connection) => Connection | null
): Connection[] {
	const next: Connection[] = [];
	let changed = false;
	for (const connection of connections) {
		const updated = edit(connection);
		if (updated) next.push(updated);
		else queueRemoveConnection(connection.id);
		changed ||= updated !== connection;
	}
	return changed ? next : connections;
}
