<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import NetworkGraph from '$lib/components/network/NetworkGraph.svelte';
	import LaneTimeline from '$lib/components/network/LaneTimeline.svelte';
	import { GraphState } from '$lib/graph/graph-view.svelte.js';
	import { downloadPng, downloadSvg } from '$lib/graph/export-picture';

	/**
	 * A hidden page for making share cards: the map or the timeline with its
	 * marks alone, no names or chrome, in a frame of a share card's size, and
	 * buttons that save it as a PNG or an SVG. Not linked from anywhere and
	 * kept out of search. The map pans and zooms, so the picture can be
	 * framed before saving; the timeline saves whole.
	 */
	const view = new GraphState();

	type Kind = 'network' | 'timeline';
	const SIZES = [
		{ id: 'og', label: 'Link preview 1200 × 630', w: 1200, h: 630 },
		{ id: 'square', label: 'Square 1080 × 1080', w: 1080, h: 1080 },
		{ id: 'wide', label: 'Wide 1600 × 900', w: 1600, h: 900 }
	];

	let kind = $state<Kind>('network');
	let size = $state(SIZES[0]);
	let transparent = $state(false);
	let graph = $state<NetworkGraph | null>(null);
	let timeline = $state<LaneTimeline | null>(null);

	// The page is prerendered, so the address is read once in the browser.
	$effect(() => {
		const params = new URLSearchParams(location.search);
		if (params.get('view') === 'timeline') kind = 'timeline';
		size = SIZES.find((s) => s.id === params.get('size')) ?? SIZES[0];
	});

	const drawing = () => (kind === 'network' ? graph?.drawing() : timeline?.drawing()) ?? null;
	const name = () => `steering-ai-${kind}-${size.w}x${size.h}`;
	/** The page's own background colour, as the picture's, unless it is to be transparent. */
	const background = () =>
		transparent
			? null
			: getComputedStyle(document.documentElement).getPropertyValue('--color-background').trim() ||
				'#ffffff';

	function savePng() {
		const svg = drawing();
		if (svg) downloadPng(svg, name(), background());
	}
	function saveSvg() {
		const svg = drawing();
		if (svg) downloadSvg(svg, name(), background());
	}
</script>

<svelte:head>
	<title>Share card · Steering AI Observatory</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-dvh flex-col items-center gap-6 bg-muted p-6 text-sm">
	<div class="flex flex-wrap items-center justify-center gap-2">
		{#each ['network', 'timeline'] as const as k (k)}
			<Button variant={kind === k ? 'default' : 'outline'} size="sm" onclick={() => (kind = k)}>
				{k === 'network' ? 'Network' : 'Timeline'}
			</Button>
		{/each}
		<span class="mx-2 h-6 w-px bg-border"></span>
		{#each SIZES as s (s.id)}
			<Button variant={size.id === s.id ? 'default' : 'outline'} size="sm" onclick={() => (size = s)}>
				{s.label}
			</Button>
		{/each}
		<span class="mx-2 h-6 w-px bg-border"></span>
		<label class="flex items-center gap-2">
			<input type="checkbox" bind:checked={transparent} />
			Transparent background
		</label>
		<span class="mx-2 h-6 w-px bg-border"></span>
		<Button size="sm" onclick={savePng}>Save PNG (2×)</Button>
		<Button size="sm" variant="outline" onclick={saveSvg}>Save SVG</Button>
	</div>
	<p class="text-muted-foreground">
		{kind === 'network'
			? 'Drag and scroll to frame the map; the picture is what the frame shows.'
			: 'The timeline is saved whole; the frame shows its start.'}
	</p>

	<!-- The frame is the picture, at its exact size. -->
	{#key `${kind}-${size.id}`}
		<div
			class="relative shrink-0 overflow-hidden bg-background shadow-sm"
			style:width="{size.w}px"
			style:height="{size.h}px"
		>
			{#if kind === 'network'}
				<NetworkGraph bind:this={graph} {view} bare />
			{:else}
				<LaneTimeline bind:this={timeline} {view} bare />
			{/if}
		</div>
	{/key}
</div>
