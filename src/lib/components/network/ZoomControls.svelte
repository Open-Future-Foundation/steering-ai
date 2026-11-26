<script lang="ts" module>
	export type ZoomKey = 'in' | 'out' | 'fit' | 'reset';
</script>

<script lang="ts">
	import { fade } from 'svelte/transition';
	import { Button } from '$lib/components/ui/button';
	import { cn } from '$lib/utils.js';
	import ToolIcon from './ToolIcon.svelte';

	/**
	 * Square buttons sharing their edges: zoom in, zoom out, fit what is
	 * shown, and, once the reader has moved the view, a way back to where it
	 * opened.
	 */
	let {
		onZoom,
		canZoomIn,
		canZoomOut,
		fitLabel = 'Fit what is shown',
		showReset = false,
		class: className
	}: {
		onZoom: (key: ZoomKey) => void;
		canZoomIn: boolean;
		canZoomOut: boolean;
		fitLabel?: string;
		/** Only once the reader has changed the view (moved it, opened an entity, filtered or searched): before that it is already where it opened. */
		showReset?: boolean;
		class?: string;
	} = $props();

	const controls = $derived([
		{ key: 'in', label: 'Zoom in', enabled: canZoomIn },
		{ key: 'out', label: 'Zoom out', enabled: canZoomOut },
		{ key: 'fit', label: fitLabel, enabled: true }
	] as const);

	const square = 'size-tool not-first:-ml-px focus-visible:relative focus-visible:z-10';
</script>

<div role="group" aria-label="Zoom" class={cn('flex items-stretch', className)}>
	{#each controls as { key, label, enabled } (key)}
		<Button
			variant="canvas"
			size="control"
			class={square}
			disabled={!enabled}
			onclick={() => onZoom(key)}
			aria-label={label}
			title={label}
		>
			<ToolIcon tool={key} />
		</Button>
	{/each}
	{#if showReset}
		<div class="-ml-px flex" transition:fade={{ duration: 150 }}>
			<Button
				variant="canvas"
				size="control"
				class="size-tool focus-visible:relative focus-visible:z-10"
				onclick={() => onZoom('reset')}
				aria-label="Reset view"
				title="Reset view"
			>
				<ToolIcon tool="reset" />
			</Button>
		</div>
	{/if}
</div>
