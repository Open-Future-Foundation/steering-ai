<script lang="ts">
	import type { Block } from '$lib/content';
	import Column from './Column.svelte';
	import Prose from './Prose.svelte';
	import PullQuote from './PullQuote.svelte';
	import KeyFigures from './KeyFigures.svelte';
	import Figure from './Figure.svelte';
	import ChartBlock from './ChartBlock.svelte';
	import GigafactoriesScrolly from './scrolly/gigafactories/GigafactoriesScrolly.svelte';
	import TimelineScrolly from './scrolly/timeline/TimelineScrolly.svelte';

	/** An essay's body, block by block, each in the reading column except an image set to span the page and the scroll stories. */
	let { blocks }: { blocks: Block[] } = $props();
</script>

{#each blocks as block, i (i)}
	{#if block.type === 'image' && block.size === 'wide'}
		<div data-field="blocks.{i}">
			<Figure image={block.image} alt={block.description} caption={block.caption} size="wide" />
		</div>
	{:else if block.type === 'gigafactories'}
		<GigafactoriesScrolly steps={block.steps} rooms={block.rooms} field="blocks.{i}" />
	{:else if block.type === 'timeline'}
		<TimelineScrolly steps={block.steps} timelines={block.timelines} legend={block.legend} field="blocks.{i}" />
	{:else}
		<Column field="blocks.{i}">
			{#if block.type === 'text'}
				<Prose markdown={block.body} />
			{:else if block.type === 'quote'}
				<PullQuote text={block.text} attribution={block.attribution} />
			{:else if block.type === 'figures'}
				<KeyFigures items={block.items ?? []} />
			{:else if block.type === 'image'}
				<Figure image={block.image} alt={block.description} caption={block.caption} size={block.size} />
			{:else if block.type === 'chart'}
				<ChartBlock image={block.image} description={block.description} title={block.title} text={block.text} />
			{/if}
		</Column>
	{/if}
{/each}
