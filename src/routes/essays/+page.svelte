<script lang="ts">
	import { resolve } from '$app/paths';
	import { imageUrl } from '$lib/content';
	import ArticleLayout from '$lib/components/article/ArticleLayout.svelte';
	import ArticleHeader from '$lib/components/article/ArticleHeader.svelte';
	import Column from '$lib/components/article/Column.svelte';
	import EssayCard from '$lib/components/home/EssayCard.svelte';

	/** Every published essay, newest first, in the homepage's card style. */
	let { data } = $props();
</script>

<svelte:head>
	<title>Visual essays · Steering AI Observatory</title>
	<meta name="description" content="Visual essays from the Steering AI Observatory on who funds AI in Europe and who decides what gets built." />
</svelte:head>

<ArticleLayout>
	<Column width="list">
		<ArticleHeader title="Visual essays" />
		{#if data.essays.length}
			<ul class="mt-14 flex flex-col gap-20">
				{#each data.essays as essay (essay.slug)}
					<li>
						<EssayCard
							title={essay.title}
							teaser={essay.teaser}
							href={resolve('/essays/[slug]', { slug: essay.slug })}
							image={imageUrl(essay.cover.image)}
						/>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-14 text-xl text-brand-muted">The first essays are on their way.</p>
		{/if}
	</Column>
</ArticleLayout>
