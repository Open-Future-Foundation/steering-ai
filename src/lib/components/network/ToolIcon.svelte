<script lang="ts" module>
	type Tool = 'rail' | 'in' | 'out' | 'fit' | 'reset';
</script>

<script lang="ts">
	// The canvas squares' glyphs, drawn from the design at 12px in a 1.5px
	// near-black line: the rail's edge with an arrow off it, plus, minus, four
	// corners for "fit", and a return arrow for "back to where it opened".
	let { tool, class: className = '' }: { tool: Tool; class?: string } = $props();
</script>

<svg
	viewBox={tool === 'rail' ? '0 0 15 12' : '0 0 13.5 13.5'}
	class="h-3 w-auto shrink-0 overflow-visible {className}"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	aria-hidden="true"
>
	{#if tool === 'rail'}
		<path d="M0.75 0V12M3.75 6H14.04M6.32 3L3.32 6L6.32 9" />
	{:else if tool === 'in'}
		<path d="M0.75 6.75H12.75M6.75 0.75V12.75" stroke-width="1.2" />
	{:else if tool === 'out'}
		<path d="M0.75 6.75H12.75" stroke-width="1.2" />
	{:else if tool === 'fit'}
		<path
			d="M5.72 0.75H0.75V5.89M7.78 0.75H12.75V5.89M5.72 12.75H0.75V7.61M7.78 12.75H12.75V7.61"
		/>
	{:else}
		<path d="M4.43 12.72H12.75V3.28H0.75M3.25 5.78L0.75 3.28L3.25 0.78" />
	{/if}
</svg>
