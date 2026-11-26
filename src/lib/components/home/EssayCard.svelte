<script lang="ts">
	import ArrowButton from './ArrowButton.svelte';
	import ShowcaseFrame from './ShowcaseFrame.svelte';

	/**
	 * One row of the essays list: the cover in the same framed thumbnail as
	 * the explore views, and the question the essay answers beside it with its
	 * teaser running on in grey.
	 */
	let {
		title,
		teaser,
		href,
		image,
		cta = 'Read'
	}: { title: string; teaser?: string; href: string; image?: string; cta?: string } = $props();
</script>

<article class="grid items-start gap-10 md:grid-cols-[484fr_454fr] md:gap-x-16 lg:gap-x-27">
	<ShowcaseFrame {image} aspect="essay" />

	<div class="flex flex-col items-start gap-7 sm:gap-10">
		<h3 class="font-display text-headline font-bold sm:text-title">
			{title}
			{#if teaser}
				<span class="text-brand-muted">{teaser}</span>
			{/if}
		</h3>
		<ArrowButton {href} label={cta} />
	</div>
</article>
