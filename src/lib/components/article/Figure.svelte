<script lang="ts">
	import type { ImageSize } from '$lib/content';
	import { imageUrl } from '$lib/content';
	import { cn } from '$lib/utils.js';

	/**
	 * An image with its caption. `column` fills the reading column, `small`
	 * sits in a corner of it with the caption on a black strip, and `wide`
	 * spans the page with the caption back in the reading column. An image
	 * left empty shows a grey frame in the size the image would take.
	 */
	let {
		image,
		alt = '',
		caption,
		size = 'column',
		loading = 'lazy'
	}: {
		image?: string;
		alt?: string;
		caption?: string;
		size?: ImageSize;
		loading?: 'lazy' | 'eager';
	} = $props();

	const src = $derived(imageUrl(image));
	const frame = $derived(
		size === 'wide' ? 'aspect-cover' : size === 'small' ? 'aspect-square' : 'aspect-video'
	);
</script>

{#snippet picture()}
	<div class={cn('w-full bg-brand-grey', !src && frame)}>
		{#if src}
			<img {src} {alt} class={cn('w-full', size === 'wide' ? 'aspect-cover object-cover' : 'h-auto')} {loading} />
		{/if}
	</div>
{/snippet}

{#if size === 'wide'}
	<figure class="flex flex-col gap-3">
		<div class="mx-auto w-full max-w-page px-gutter">{@render picture()}</div>
		{#if caption}
			<figcaption class="mx-auto w-full max-w-page px-gutter">
				<span class="mx-auto block max-w-measure text-base font-medium text-brand-muted">{caption}</span>
			</figcaption>
		{/if}
	</figure>
{:else}
	<figure class={cn('flex flex-col', size === 'small' ? 'max-w-56' : 'gap-3')}>
		{@render picture()}
		{#if caption}
			<figcaption
				class={size === 'small'
					? 'bg-foreground px-2 py-1 text-sm font-semibold text-background'
					: 'text-base font-medium text-brand-muted'}
			>
				{caption}
			</figcaption>
		{/if}
	</figure>
{/if}
