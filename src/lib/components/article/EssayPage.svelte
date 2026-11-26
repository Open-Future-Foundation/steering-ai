<script lang="ts">
	import type { Essay } from '$lib/content';
	import { kicker, readingTime } from '$lib/content';
	import ArticleLayout from './ArticleLayout.svelte';
	import Column from './Column.svelte';
	import ArticleHeader from './ArticleHeader.svelte';
	import Figure from './Figure.svelte';
	import Prose from './Prose.svelte';
	import Blocks from './Blocks.svelte';
	import References from './References.svelte';
	import SectionHeading from './SectionHeading.svelte';
	import EssayTile from './EssayTile.svelte';

	/**
	 * A visual essay from its entry: header, cover, the grey intro, the body
	 * blocks, the references, then tiles for the essays to read next. The
	 * route and the CMS preview both render through here.
	 */
	let { essay, more = [] }: { essay: Essay; more?: Essay[] } = $props();
</script>

<svelte:head>
	<title>{essay.title} · Steering AI Observatory</title>
	<meta name="description" content={essay.teaser} />
	{#if !essay.published}<meta name="robots" content="noindex" />{/if}
</svelte:head>

<ArticleLayout>
	<article class="flex flex-col gap-flow">
		<Column field="title published date author number theme tags teaser">
			<ArticleHeader
				kicker={kicker(essay)}
				tags={essay.tags}
				title={essay.title}
				author={essay.author}
				date={essay.date}
				minutes={readingTime(essay)}
			/>
		</Column>

		<div data-field="cover">
			<Figure
				image={essay.cover.image}
				alt={essay.cover.description}
				caption={essay.cover.caption}
				size="wide"
				loading="eager"
			/>
		</div>

		{#if essay.intro}
			<Column field="intro"><Prose variant="intro" markdown={essay.intro} /></Column>
		{/if}

		<Blocks blocks={essay.blocks} />

		{#if essay.references.length}
			<Column field="references"><References items={essay.references} /></Column>
		{/if}
	</article>

	{#if more.length}
		<aside aria-label="More essays" class="pt-flow">
			<Column>
				<SectionHeading title="More essays" />
				<ul class="mt-10 grid gap-8 sm:grid-cols-2">
					{#each more as e (e.slug)}
						<li><EssayTile essay={e} /></li>
					{/each}
				</ul>
			</Column>
		</aside>
	{/if}
</ArticleLayout>
