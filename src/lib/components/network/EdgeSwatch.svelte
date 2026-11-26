<script lang="ts">
	import { keyColor } from '$lib/graph/marks';
	import type { EdgeTierId } from '$lib/graph/types';

	// Each row shows the line the canvas draws for that verb, ending in its
	// arrowhead: money solid orange, structure solid near-black, policy-making
	// dashed, footnotes dotted grey. Colours come from the same table as the
	// map, so the key and the map never disagree.
	// The timeline draws every line but money near-black, so its key does too.
	let { tier, muted = false, timeline = false }: { tier: EdgeTierId; muted?: boolean; timeline?: boolean } =
		$props();

	const color = $derived(timeline && tier !== 'pay' ? 'var(--color-graph-edge-strong)' : keyColor(tier));
</script>

<svg
	width="29"
	height="10"
	viewBox="0 0 29 10"
	aria-hidden="true"
	class="shrink-0 overflow-visible transition-opacity"
	class:opacity-30={muted}
>
	{#if tier === 'law'}
		<path
			d="M0 5H2.08M6.25 5H10.42M14.58 5H18.75M22.92 5H25"
			stroke={color}
			stroke-width="2"
			fill="none"
		/>
	{:else if tier === 'note'}
		<line
			x1="1"
			y1="5"
			x2="21"
			y2="5"
			stroke={color}
			stroke-width="2"
			stroke-linecap="round"
			stroke-dasharray="0.1 4.9"
		/>
	{:else}
		<line x1="0" y1="5" x2="25" y2="5" stroke={color} stroke-width="2" />
	{/if}
	<path d="M29 5L22 10V0Z" fill={color} />
</svg>
