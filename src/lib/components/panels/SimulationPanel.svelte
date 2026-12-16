<script lang="ts">
	import FormField from '$lib/ui/FormField.svelte';
	import { onDestroy } from 'svelte';
	import { settingsStore } from '$lib/stores/settings';
	import { tooltip } from '$lib/ui/Tooltip.svelte';
	import { paramInput } from '$lib/actions/paramInput';
	import { truncateResultHistory } from '$lib/pyodide/bridge';
	import type { SolverType } from '$lib/nodes/types';
	import { DEFAULT_SIMULATION_SETTINGS } from '$lib/nodes/types';

	// Local state from store
	let settings = $state(settingsStore.get());

	const unsubscribe = settingsStore.subscribe((s) => {
		settings = s;
	});

	onDestroy(unsubscribe);

	// Solver matrix: [row][col] = solvers
	// Rows: Adaptive, Fixed
	// Cols: Explicit, Implicit
	const solverMatrix: { adaptive: { explicit: SolverType[]; implicit: SolverType[] }; fixed: { explicit: SolverType[]; implicit: SolverType[] } } = {
		adaptive: {
			explicit: ['RKBS32', 'RKCK54'],
			implicit: ['GEAR52A', 'ESDIRK43']
		},
		fixed: {
			explicit: ['SSPRK22', 'RK4'],
			implicit: ['BDF2']
		}
	};

	// Help text for all parameters
	const helpText = {
		// Solver matrix
		adaptive: 'Automatically adjusts step size for accuracy and speed',
		fixed: 'Uses constant step size (dt) throughout simulation',
		explicit: 'Fast, direct computation. Best for non-stiff systems',
		implicit: 'Solves equations iteratively. Handles stiff systems',
		// Main settings
		duration: 'Total simulation time in seconds',
		dt: 'Initial/fixed time step size in seconds',
		// Tolerances
		rtol: 'Relative error tolerance for adaptive solvers',
		atol: 'Absolute error tolerance for adaptive solvers',
		ftol: 'Fixed-point iteration tolerance for implicit solvers and algebraic loops',
		// Timestep limits
		dt_min: 'Minimum allowed timestep for adaptive solvers',
		dt_max: 'Maximum allowed timestep for adaptive solvers',
		// Visualization
		ghostTraces: 'Number of previous simulation traces to show faded'
	};

	// Update settings
	function updateSetting<K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) {
		settingsStore.update({ [key]: value });
	}

	function selectSolver(solver: SolverType) {
		updateSetting('solver', solver);
	}

	function setGhostTraces(n: number) {
		if (n < settings.ghostTraces) {
			// Truncate history when reducing (keeps newest, drops oldest)
			truncateResultHistory(n);
		}
		updateSetting('ghostTraces', n);
	}
</script>

<div class="simulation-panel">
	<div class="settings-grid">
		<FormField id="duration" label="Duration" help={helpText.duration}>
			{#snippet children(control)}
				<div class="input-with-unit">
					<input
						{...control}
						type="text"
						class="code-input"
						value={settings.duration}
						placeholder={DEFAULT_SIMULATION_SETTINGS.duration}
						onchange={(e) => updateSetting('duration', e.currentTarget.value)}
						spellcheck="false"
						use:paramInput
					/>
					<span class="unit">s</span>
				</div>
			{/snippet}
		</FormField>

		<FormField id="dt" label="Time Step" help={helpText.dt}>
			{#snippet children(control)}
				<div class="input-with-unit">
					<input
						{...control}
						type="text"
						class="code-input"
						value={settings.dt}
						placeholder={DEFAULT_SIMULATION_SETTINGS.dt}
						onchange={(e) => updateSetting('dt', e.currentTarget.value)}
						spellcheck="false"
						use:paramInput
					/>
					<span class="unit">s</span>
				</div>
			{/snippet}
		</FormField>

	</div>

	<!-- Solver Matrix (transposed: rows=explicit/implicit, cols=adaptive/fixed) -->
	<div class="solver-section">
		<span class="section-label">Solver</span>
		<div class="solver-matrix">
			<!-- Column headers -->
			<div class="matrix-header corner"></div>
			<div class="matrix-header col-header">
				<span>Adaptive</span>
				<span class="help-icon" use:tooltip={helpText.adaptive}>?</span>
			</div>
			<div class="matrix-header col-header">
				<span>Fixed</span>
				<span class="help-icon" use:tooltip={helpText.fixed}>?</span>
			</div>

			<!-- Explicit row -->
			<div class="matrix-header row-header">
				<span class="rotated-text">Explicit</span>
				<span class="help-icon" use:tooltip={helpText.explicit}>?</span>
			</div>
			<div class="matrix-cell">
				{#each solverMatrix.adaptive.explicit as solver}
					<button
						class="pill small mono solver-pill"
						aria-pressed={settings.solver === solver}
						onclick={() => selectSolver(solver)}
					>
						<span>{solver}</span>
					</button>
				{/each}
			</div>
			<div class="matrix-cell">
				{#each solverMatrix.fixed.explicit as solver}
					<button
						class="pill small mono solver-pill"
						aria-pressed={settings.solver === solver}
						onclick={() => selectSolver(solver)}
					>
						<span>{solver}</span>
					</button>
				{/each}
			</div>

			<!-- Implicit row -->
			<div class="matrix-header row-header">
				<span class="rotated-text">Implicit</span>
				<span class="help-icon" use:tooltip={helpText.implicit}>?</span>
			</div>
			<div class="matrix-cell">
				{#each solverMatrix.adaptive.implicit as solver}
					<button
						class="pill small mono solver-pill"
						aria-pressed={settings.solver === solver}
						onclick={() => selectSolver(solver)}
					>
						<span>{solver}</span>
					</button>
				{/each}
			</div>
			<div class="matrix-cell">
				{#each solverMatrix.fixed.implicit as solver}
					<button
						class="pill small mono solver-pill"
						aria-pressed={settings.solver === solver}
						onclick={() => selectSolver(solver)}
					>
						<span>{solver}</span>
					</button>
				{/each}
			</div>
		</div>
	</div>

	<!-- Tolerances -->
	<div class="settings-grid">
		<FormField id="rtol" label="Rel. Tolerance" help={helpText.rtol}>
			{#snippet children(control)}
				<input
					{...control}
					type="text"
					class="code-input"
					value={settings.rtol}
					placeholder={DEFAULT_SIMULATION_SETTINGS.rtol}
					onchange={(e) => updateSetting('rtol', e.currentTarget.value)}
					spellcheck="false"
					use:paramInput
				/>
			{/snippet}
		</FormField>
		<FormField id="atol" label="Abs. Tolerance" help={helpText.atol}>
			{#snippet children(control)}
				<input
					{...control}
					type="text"
					class="code-input"
					value={settings.atol}
					placeholder={DEFAULT_SIMULATION_SETTINGS.atol}
					onchange={(e) => updateSetting('atol', e.currentTarget.value)}
					spellcheck="false"
					use:paramInput
				/>
			{/snippet}
		</FormField>
		<FormField id="ftol" label="FP Tolerance" help={helpText.ftol}>
			{#snippet children(control)}
				<input
					{...control}
					type="text"
					class="code-input"
					value={settings.ftol}
					placeholder={DEFAULT_SIMULATION_SETTINGS.ftol}
					onchange={(e) => updateSetting('ftol', e.currentTarget.value)}
					spellcheck="false"
					use:paramInput
				/>
			{/snippet}
		</FormField>
	</div>

	<!-- Timestep Limits -->
	<div class="settings-grid">
		<FormField id="dt_min" label="Min Timestep" help={helpText.dt_min}>
			{#snippet children(control)}
				<div class="input-with-unit">
					<input
						{...control}
						type="text"
						class="code-input"
						value={settings.dt_min}
						placeholder={DEFAULT_SIMULATION_SETTINGS.dt_min}
						onchange={(e) => updateSetting('dt_min', e.currentTarget.value)}
						spellcheck="false"
						use:paramInput
					/>
					<span class="unit">s</span>
				</div>
			{/snippet}
		</FormField>
		<FormField id="dt_max" label="Max Timestep" help={helpText.dt_max}>
			{#snippet children(control)}
				<div class="input-with-unit">
					<input
						{...control}
						type="text"
						class="code-input"
						value={settings.dt_max}
						placeholder={DEFAULT_SIMULATION_SETTINGS.dt_max}
						onchange={(e) => updateSetting('dt_max', e.currentTarget.value)}
						spellcheck="false"
						use:paramInput
					/>
					<span class="unit">s</span>
				</div>
			{/snippet}
		</FormField>
	</div>

	<!-- Visualization -->
	<div class="setting-item">
		<span class="setting-label section-label">
			<span>Ghost Traces</span>
			<span class="help-icon" use:tooltip={helpText.ghostTraces}>?</span>
		</span>
		<div class="ghost-selector">
			{#each [0, 1, 2, 3, 4, 5, 6, 7, 8] as n}
				<button
					class="pill small ghost-pill"
					aria-pressed={settings.ghostTraces === n}
					onclick={() => setGhostTraces(n)}
				>
					<span>{n}</span>
				</button>
			{/each}
		</div>
	</div>
</div>

<style>
	.simulation-panel {
		padding: var(--space-md);
		display: flex;
		flex-direction: column;
		gap: var(--space-md);
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}

	.setting-item {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}

	.setting-label {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
	}

	/* Code input styling for Python expressions */
	.code-input {
		font-family: var(--font-mono);
		letter-spacing: -0.02em;
	}

	/* Solver matrix */
	.solver-section {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}

	.solver-matrix {
		display: grid;
		grid-template-columns: auto 1fr 1fr;
		gap: 1px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: var(--space-xs);
	}

	.matrix-header {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
		font-size: var(--font-xs);
		color: var(--text-disabled);
		padding: var(--space-xs) var(--control-inset);
	}

	.matrix-header.col-header {
		justify-content: center;
		font-weight: 500;
		text-transform: uppercase;
		letter-spacing: var(--header-tracking);
	}

	.matrix-header.row-header {
		flex-direction: column;
		justify-content: center;
		align-items: center;
		font-weight: 500;
		padding: var(--control-inset) var(--space-xs);
		text-transform: uppercase;
		letter-spacing: var(--header-tracking);
	}

	.rotated-text {
		writing-mode: vertical-rl;
		text-orientation: mixed;
		transform: rotate(180deg);
		white-space: nowrap;
	}

	.matrix-cell {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-xs);
		padding: var(--space-xs);
		align-items: center;
		justify-content: center;
	}

	.solver-pill {
		width: var(--space-4xl);
		padding: 0;
		border-radius: var(--radius-sm);
	}

	.ghost-selector {
		display: flex;
		gap: var(--space-xs);
	}

	.ghost-pill {
		flex: 1;
		max-width: var(--icon-button-size);
		min-width: 0;
		padding: 0;
	}
</style>
