<script lang="ts">
	import type { TimelineStory } from '$lib/content';
	import Scrolly from '../Scrolly.svelte';
	import StepCard from '../StepCard.svelte';
	import TimelineScene from './TimelineScene.svelte';
	import { LEAVING, passed, stepLength } from './layout';

	/**
	 * The timeline scroll story: what industry asked of the EU, and what the
	 * EU then did, on two timelines that share their months. All of its words
	 * and dates come from the CMS.
	 */
	let { steps = [], timelines = [], legend, field }: TimelineStory & { field: string } = $props();
</script>

{#if steps.length}
	<Scrolly {steps} field="{field}.steps" length={stepLength}>
		{#snippet scene(active, scrolled)}
			<TimelineScene
				view={steps[active]?.view || 'dots'}
				progress={passed(steps[active], scrolled)}
				leaving={scrolled >= LEAVING}
				{timelines}
				{legend}
			/>
		{/snippet}
		{#snippet step(step)}
			{#if step.text}<StepCard text={step.text} />{/if}
		{/snippet}
	</Scrolly>
{/if}
