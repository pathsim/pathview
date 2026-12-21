import type { BusStructure, PortDirection, PortPolicy, PortDefinition } from '$lib/types/nodes';

/**
 * Ports of a pathsim block in one direction from its introspected port labels:
 * a list gives ports named by their labels, fixed, or derived for a block whose
 * ports depend on its parameters, `null` variable ports
 */
export function portsFromLabels(
	labels: string[] | null | undefined,
	portParameters?: string[]
): { names: string[] | undefined; policy: PortPolicy } {
	if (labels == null) return { names: undefined, policy: 'variable' };
	return { names: labels, policy: portParameters?.length ? 'derived' : 'fixed' };
}

/** Preserve the runtime key separately from the editable display name. */
export function portDefinitions(
	direction: PortDirection, names: string[], color: string,
	labeled: boolean, buses: Record<string, BusStructure>
): PortDefinition[] {
	return names.map(name => ({
		name, direction, color,
		...(labeled ? { key: name } : {}),
		...(buses[name] ? { bus: buses[name] } : {})
	}));
}
