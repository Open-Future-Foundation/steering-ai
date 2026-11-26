<script lang="ts">
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import { formatMonth } from '$lib/content';

	/**
	 * The top of an article: an optional grey kicker over a hairline, the tags
	 * as black labels, the title, then an essay's byline (author in orange,
	 * month, reading time) or a page's dateline.
	 */
	let {
		kicker,
		tags = [],
		title,
		author,
		date,
		minutes,
		dateline
	}: {
		kicker?: string;
		tags?: string[];
		/** Left out when the page shows its title in a banner above. */
		title?: string;
		author?: string;
		date?: string;
		minutes?: number;
		dateline?: string;
	} = $props();
</script>

<header class="flex flex-col items-start gap-6">
	{#if kicker}
		<p class="w-full border-b border-foreground pb-4 text-base font-semibold uppercase text-brand-muted">
			{kicker}
		</p>
	{/if}

	{#if tags.length}
		<ul class="flex flex-wrap gap-2 font-display text-sm font-bold uppercase tracking-wide" aria-label="Topics">
			{#each tags as tag (tag)}
				<li class="flex h-8 items-center bg-foreground px-3 text-background">{tag}</li>
			{/each}
		</ul>
	{/if}

	{#if title}
		<h1 class="font-display text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{title}</h1>
	{/if}

	{#if author || date}
		<p class="flex flex-wrap items-center gap-x-4 gap-y-1 font-display text-base font-semibold">
			{#if author}<span class="uppercase text-brand-orange">{author}</span>{/if}
			{#if date}
				<span class="inline-flex items-center gap-2">
					<CalendarIcon class="size-4" strokeWidth={2} aria-hidden="true" />
					<time datetime={date}>{formatMonth(date)}</time>
					{#if minutes}
						<span aria-hidden="true">·</span>
						<span>{minutes} min read</span>
					{/if}
				</span>
			{/if}
		</p>
	{:else if dateline}
		<p class:-mt-3={!!title} class="font-display text-base font-semibold uppercase tracking-widest">{dateline}</p>
	{/if}
</header>
