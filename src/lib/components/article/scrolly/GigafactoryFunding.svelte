<script lang="ts">
	/** Twenty squares, €1bn each. `view` says how many are filled in. */
	let { view = 'announced' }: { view?: string } = $props();

	const FILLED: Record<string, number> = { announced: 20, initial: 1, expansion: 5 };
	const filled = $derived(FILLED[view] ?? 20);
</script>

<div class="grid w-full max-w-md grid-cols-5 gap-2" role="img" aria-label="€{filled}bn of €20bn">
	{#each { length: 20 }, i (i)}
		<div
			class="aspect-square transition-colors duration-500 motion-reduce:transition-none {i < filled
				? 'bg-brand-orange'
				: 'bg-brand-grey'}"
		></div>
	{/each}
</div>
