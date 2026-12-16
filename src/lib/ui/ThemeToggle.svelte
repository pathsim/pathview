<!-- SPDX-License-Identifier: MIT -->
<script lang="ts">
	import Icon from './Icon.svelte';
	import { tooltip } from './Tooltip.svelte';
	import type { createTheme } from './theme';

	let { theme, shortcut, tour }: { theme: ReturnType<typeof createTheme>; shortcut?: string; tour?: string } = $props();
	let button: HTMLButtonElement;

	export function toggle(event?: MouseEvent) {
		theme.toggleWithTransition(event, button);
	}
</script>

<button
	type="button"
	class="icon-btn"
	bind:this={button}
	onclick={toggle}
	use:tooltip={{ text: $theme === 'dark' ? 'Light mode' : 'Dark mode', shortcut }}
	aria-label="Toggle theme"
	aria-pressed={$theme === 'dark'}
	data-tour={tour}
>
	<Icon name={$theme === 'dark' ? 'sun' : 'moon'} />
</button>
