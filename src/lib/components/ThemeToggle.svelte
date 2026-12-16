<script lang="ts">
	import Icon from '$lib/ui/Icon.svelte';
	import { tooltip } from '$lib/ui/Tooltip.svelte';
	import { themeStore } from '$lib/stores/theme';

	let { shortcut, tour }: { shortcut?: string; tour?: string } = $props();
	let button: HTMLButtonElement;

	export function toggle(event?: MouseEvent) {
		themeStore.toggleWithTransition(event, button);
	}
</script>

<button
	class="icon-btn"
	bind:this={button}
	onclick={toggle}
	use:tooltip={{ text: $themeStore === 'dark' ? 'Light mode' : 'Dark mode', shortcut }}
	aria-label="Toggle theme"
	data-tour={tour}
>
	<Icon name={$themeStore === 'dark' ? 'sun' : 'moon'} />
</button>
