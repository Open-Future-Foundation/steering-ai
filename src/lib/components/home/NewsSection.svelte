<script lang="ts">
	import type { NewsItem } from '$lib/content/news';
	import ArrowButton from './ArrowButton.svelte';
	import SectionLabel from './SectionLabel.svelte';

	/**
	 * The newest from Open Future's Steering AI page, read at build time. On a
	 * desktop the entries sit two to a row, the columns parted by a slim orange
	 * rule and the rows by a band of diagonal stripes; each row's buttons line
	 * up. On a phone they are one column. "Read more" and "More news" lead to
	 * Open Future's site.
	 */
	let { news, source }: { news: NewsItem[]; source: string } = $props();

	const external = { target: '_blank', rel: 'noopener noreferrer' };
</script>

<section id="news" data-field="news" class="scroll-mt-8 px-gutter py-band">
	<div class="mx-auto flex max-w-showcase flex-col gap-6 sm:gap-13">
		<SectionLabel class="self-start">News</SectionLabel>

		<div class="relative grid lg:grid-cols-2 lg:gap-x-20">
			<div
				aria-hidden="true"
				class="absolute inset-y-0 left-1/2 z-10 hidden w-0.5 -translate-x-1/2 bg-brand-orange lg:block"
			></div>
			{#each news as item, i (item.url)}
				{#if i > 0}
					<div
						aria-hidden="true"
						class={['hatch-rule h-4.5', i % 2 === 1 ? 'lg:hidden' : 'lg:col-span-2']}
					></div>
				{/if}
				<article
					class={['flex flex-col items-start gap-8 py-10', i === 0 && 'pt-0', i === 1 && 'lg:pt-0']}
				>
					<div class="flex flex-col gap-5">
						<h3 class="text-headline font-bold text-balance sm:text-title">{item.title}</h3>
						<!-- On a phone the tag takes a line of its own above the date and authors, as the mobile design has it. -->
						<div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs tracking-[0.02em] sm:text-sm">
							<span class="border border-brand-orange px-2 py-0.5 font-sans text-xs leading-snug">
								{item.kind}
							</span>
							<span aria-hidden="true" class="basis-full sm:hidden"></span>
							<time datetime={item.date} class="font-bold">{item.dateLabel}</time>
							{#if item.authors.length}
								<span aria-hidden="true">·</span>
								<span>{item.authors.join(' & ')}</span>
							{/if}
						</div>
					</div>
					<p class="line-clamp-3 font-sans text-lede-sm sm:text-lede">{item.teaser}</p>
					<ArrowButton
						href={item.url}
						label="Read more"
						class="mt-auto"
						{...external}
						aria-label="Read more: {item.title}"
					/>
				</article>
			{/each}
		</div>

		<div class="flex flex-col items-center gap-5 text-center">
			<p class="text-sm font-semibold tracking-[0.1em] uppercase">Steering AI is an Open Future project</p>
			<ArrowButton href={source} label="More news" {...external} />
		</div>
	</div>
</section>
