<script lang="ts">
	import type { Page } from '$lib/content';
	import { formatDate } from '$lib/content';
	import ArticleLayout from './ArticleLayout.svelte';
	import Column from './Column.svelte';
	import ArticleHeader from './ArticleHeader.svelte';
	import Prose from './Prose.svelte';
	import PageBanner from './PageBanner.svelte';
	import ShareMeta from '$lib/components/ShareMeta.svelte';

	/**
	 * A plain page such as About us: title, an effective date when there is
	 * one, sectioned text, and the methodology when there is one. The About
	 * page shows its title on a banner across the top.
	 */
	let { page }: { page: Page } = $props();
	const banner = $derived(page.slug === 'about');
</script>

<svelte:head>
	<title>{page.title} · Steering AI Observatory</title>
</svelte:head>
<ShareMeta title="{page.title} · Steering AI Observatory" />

<ArticleLayout>
	<article class="flex flex-col gap-14">
		{#if banner}
			<!-- Edge to edge, straight under the masthead, as designed. -->
			<div class="-mt-headroom w-full" data-field="title"><PageBanner title={page.title} /></div>
		{/if}
		<Column>
			<div data-field={banner ? 'date' : 'title date'}>
				<ArticleHeader
					title={banner ? undefined : page.title}
					dateline={page.date ? `Effective date: ${formatDate(page.date)}` : undefined}
				/>
			</div>
			<div data-field="body"><Prose variant="page" markdown={page.body} class="mt-14" /></div>
			{#if page.methodology}
				<!-- The Explore page's rail shows the same text under Methodology. -->
				<section id="methodology" data-field="methodology" class="scroll-mt-8">
					<Prose
						variant="page"
						markdown={`## ${page.methodology.heading}\n\n${page.methodology.body}`}
						class="mt-14"
					/>
				</section>
			{/if}
		</Column>
	</article>
</ArticleLayout>
