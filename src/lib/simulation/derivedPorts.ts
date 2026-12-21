/**
 * Graph store - Derived ports
 *
 * The ports of a block whose ports depend on its parameters (`portParameters`
 * of its type) come from the pathsim block built with the parameters of the
 * node, when one of them is committed.
 */

import { get } from 'svelte/store';
import type { NodeInstance } from '$lib/nodes/types';
import { nodeRegistry } from '$lib/nodes/registry';
import { generateParamString, blockImportPath } from '$lib/pyodide/codeBuilder';
import { introspectBlockPorts } from '$lib/toolbox/installer';
import { codeContextStore } from '$lib/stores/codeContext';
import { consoleStore } from '$lib/stores/console';
import { currentPath, graphAt } from '$lib/model/graph/state';
import { setDerivedPorts } from '$lib/model/graph/ports';

export async function deriveChangedPorts(nodeId: string, changes: string[]): Promise<void> {
	const path = get(currentPath);
	const lookup = () => graphAt(path).nodes.find(n => n.id === nodeId);
	const node = lookup();
	if (!node) return;
	const definition = nodeRegistry.get(node.type);
	if (!definition?.portParameters?.some(name => changes.includes(name))) return;

	const names = new Set(definition.params.map(p => p.name));
	const argsFor = (block: NodeInstance) => generateParamString(block.params, names, { skipInternal: true });
	const args = argsFor(node);
	const block = definition.blockClass;
	try {
		const ports = await introspectBlockPorts(blockImportPath(block), block, args, codeContextStore.getCode());

		// Python can finish after another parameter edit or a change of subsystem.
		const current = lookup();
		if (!current || current.type !== node.type || argsFor(current) !== args) return;
		setDerivedPorts(path, nodeId, ports);
	} catch (e) {
		consoleStore.warn(`[ports] ${node.name}: ports kept, ${e instanceof Error ? e.message : String(e)}`);
	}
}
