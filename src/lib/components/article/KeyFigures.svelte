<script lang="ts">
	import type { Figure } from '$lib/content';
	import { imageUrl } from '$lib/content';

	/**
	 * Headline numbers between double rules, two to a row, each with a short
	 * line on what it measures and, when the editor added one, a small image
	 * above the number.
	 */
	let { items }: { items: Figure[] } = $props();

	const rows = $derived(
		items.reduce<Figure[][]>((acc, f, i) => {
			if (i % 2 === 0) acc.push([]);
			acc[acc.length - 1].push(f);
			return acc;
		}, [])
	);
</script>

<section class="py-4" aria-label="Key figures">
	<div aria-hidden="true" class="h-4 border-t-4 border-b border-foreground"></div>
	{#each rows as row, i (i)}
		{#if i > 0}
			<div aria-hidden="true" class="h-4 border-t-4 border-b border-foreground"></div>
		{/if}
		<ul class="grid gap-8 py-8 font-display sm:grid-cols-2">
			{#each row as f (f.value + f.label)}
				<li class="flex flex-col gap-14">
					{#if f.image}
						<img src={imageUrl(f.image)} alt="" class="size-60 object-contain" loading="lazy" />
					{/if}
					<p>
						<span class="block text-figure">{f.value}</span>
						<span class="block text-2xl leading-snug">{f.label}</span>
					</p>
				</li>
			{/each}
		</ul>
	{/each}
	<div aria-hidden="true" class="h-4 border-t border-b-4 border-foreground"></div>
</section>
