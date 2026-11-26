<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Essay } from '$lib/content';
	import { imageUrl, kicker } from '$lib/content';

	/** A small card for another essay: its cover in a hard-shadowed frame, then the kicker, title and teaser. */
	let { essay }: { essay: Essay } = $props();

	const src = $derived(imageUrl(essay.cover.image));
	const head = $derived(kicker(essay));
</script>

<a href={resolve('/essays/[slug]', { slug: essay.slug })} class="group flex flex-col gap-5">
	<div
		class="aspect-tile w-full border-2 border-foreground bg-background p-2.5 shadow-hard transition-[translate,box-shadow] group-hover:translate-x-px group-hover:translate-y-px group-hover:shadow-hard-sm"
	>
		<div class="size-full bg-brand-grey">
			{#if src}<img {src} alt="" class="size-full object-cover" loading="lazy" />{/if}
		</div>
	</div>
	<div class="flex flex-col gap-1 text-base leading-snug">
		{#if head}<p class="mb-1 font-semibold uppercase text-brand-muted">{head}</p>{/if}
		<p class="font-bold group-hover:underline">{essay.title}</p>
		{#if essay.teaser}<p>{essay.teaser}</p>{/if}
	</div>
</a>
