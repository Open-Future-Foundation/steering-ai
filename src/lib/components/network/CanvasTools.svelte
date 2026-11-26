<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';
	import ListFilterIcon from '@lucide/svelte/icons/list-filter';
	import type { Snippet } from 'svelte';
	import { Button } from '$lib/components/ui/button';
	import ToolIcon from './ToolIcon.svelte';
	import ZoomControls, { type ZoomKey } from './ZoomControls.svelte';

	/**
	 * The row along the top of the canvas. On the left, on a desktop: the
	 * square that folds the rail away (and brings it back), the zoom squares,
	 * and whatever the page adds beside them. On a phone, where the rail is
	 * off screen and zoom is a pinch: search and filters instead, each a tap
	 * that brings the rail over the canvas. The row floats over the map,
	 * kept clear of the detail panel.
	 */
	let {
		onZoom,
		canZoomIn,
		canZoomOut,
		fitLabel,
		showReset = false,
		onSearch,
		onFilters,
		onToggleRail,
		railHidden = false,
		inset = 0,
		children,
		trailing
	}: {
		onZoom: (key: ZoomKey) => void;
		canZoomIn: boolean;
		canZoomOut: boolean;
		fitLabel?: string;
		showReset?: boolean;
		onSearch: () => void;
		onFilters: () => void;
		onToggleRail: () => void;
		railHidden?: boolean;
		/** The detail panel's width over the canvas, which the row keeps clear of. */
		inset?: number;
		children?: Snippet;
		/** Pinned to the row's right end: the switch between the map and the timeline. */
		trailing?: Snippet;
	} = $props();

	const railLabel = $derived(railHidden ? 'Show filters ([)' : 'Hide filters ([)');
</script>

<div
	class="pointer-events-none absolute inset-x-0 top-canvas z-10 flex items-start gap-3 px-canvas transition-[padding] duration-320 ease-drawer"
	style:padding-right={inset ? `calc(${inset}px + var(--spacing-canvas))` : undefined}
>
	<div class="pointer-events-auto flex items-start gap-2">
		<div class="flex gap-2 md:hidden">
			<Button variant="canvas" size="control" class="size-tool" onclick={onSearch} aria-label="Search" title="Search">
				<SearchIcon class="size-4" strokeWidth={1.5} />
			</Button>
			<Button
				variant="canvas"
				size="control"
				class="size-tool"
				onclick={onFilters}
				aria-label="Show filters"
				title="Show filters"
			>
				<ListFilterIcon class="size-4" strokeWidth={1.5} />
			</Button>
		</div>
		<Button
			variant="canvas"
			size="control"
			class="hidden size-tool md:inline-flex"
			onclick={onToggleRail}
			aria-label={railLabel}
			aria-expanded={!railHidden}
			title={railLabel}
		>
			<ToolIcon tool="rail" class="transition-transform {railHidden ? 'rotate-180' : ''}" />
		</Button>
		<ZoomControls class="hidden md:flex" {onZoom} {canZoomIn} {canZoomOut} {fitLabel} {showReset} />
		{@render children?.()}
	</div>
	{#if trailing}
		<div class="pointer-events-auto ml-auto">{@render trailing()}</div>
	{/if}
</div>
