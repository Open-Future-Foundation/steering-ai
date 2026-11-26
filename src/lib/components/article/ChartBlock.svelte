<script lang="ts">
	import { imageUrl } from '$lib/content';

	/** A chart exported as an image, with a bold title and a line or two of reading beneath it. */
	let {
		image,
		description = '',
		title,
		text
	}: { image?: string; description?: string; title?: string; text?: string } = $props();

	const src = $derived(imageUrl(image));
</script>

<figure class="flex flex-col gap-8">
	<div class="w-full bg-brand-grey">
		{#if src}
			<img {src} alt={description} class="h-auto w-full" loading="lazy" />
		{:else}
			<div class="aspect-square"></div>
		{/if}
	</div>
	{#if title || text}
		<figcaption class="font-sans text-xl leading-snug">
			{#if title}<strong class="block font-bold">{title}</strong>{/if}
			{#if text}<span class="block">{text}</span>{/if}
		</figcaption>
	{/if}
</figure>
