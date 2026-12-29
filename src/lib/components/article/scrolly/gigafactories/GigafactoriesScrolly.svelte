<script lang="ts">
	import type { GigafactoriesStep, GigafactoriesStory, GigafactoriesView } from '$lib/content';
	import Scrolly from '../Scrolly.svelte';
	import StepCard from '../StepCard.svelte';
	import FactoryScene from './FactoryScene.svelte';
	import FundingBar from './FundingBar.svelte';
	import SpeechVideo from './SpeechVideo.svelte';

	/**
	 * The introductory scroll story: from the speech that announced the AI
	 * gigafactories, to who pays for them, to the three shifts behind them.
	 * All of its words come from the CMS.
	 */
	let { steps = [], rooms = [], field }: GigafactoriesStory & { field: string } = $props();

	/** The video plays over the dotted background. */
	const viewOf = (step?: GigafactoriesStep): GigafactoriesView =>
		(step && step.type !== 'video' && step.view) || 'dots';
</script>

{#if steps.length}
	<Scrolly {steps} field="{field}.steps">
		{#snippet scene(active)}
			<FactoryScene view={viewOf(steps[active])} {rooms} />
			{#each steps as step, i (i)}
				{#if step.type === 'video'}<SpeechVideo {...step} active={i === active} />{/if}
			{/each}
		{/snippet}
		{#snippet step(step)}
			{#if step.type === 'card'}
				<StepCard text={step.text} />
			{:else if step.type === 'funding'}
				<StepCard text={step.text}><FundingBar public={step.public} private={step.private} /></StepCard>
			{/if}
		{/snippet}
	</Scrolly>
{/if}
