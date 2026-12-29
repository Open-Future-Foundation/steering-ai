<script lang="ts">
	import type { ScrollyStep } from '$lib/content';
	import Prose from './Prose.svelte';
	import { visuals } from './scrolly';

	/** A visual that stays in view while the steps scroll past and change it. */
	let { visual, steps, field }: { visual?: string; steps: ScrollyStep[]; field: string } = $props();

	const Visual = $derived(visuals[visual ?? '']);
	let active = $state(0);

	/** A step becomes active as it crosses a line: mid-screen, or lower on a phone, where the visual fills the top half. */
	const activate = (index: number) => (node: HTMLElement) => {
		const line = matchMedia('(width < 48rem)').matches ? 80 : 50;
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) active = index;
			},
			// `root: document` measures against the preview's frame, not the whole CMS window.
			{ root: document, rootMargin: `-${line}% 0px -${100 - line}% 0px` }
		);
		observer.observe(node);
		return () => observer.disconnect();
	};
</script>

<section class="mx-auto w-full max-w-page px-gutter md:grid md:grid-cols-2 md:gap-16" data-field={field}>
	{#if Visual}
		<div class="sticky top-0 z-10 flex h-[50dvh] items-center justify-center bg-background md:h-dvh">
			<Visual view={steps[active]?.view} />
		</div>
	{/if}
	<div class={!Visual ? 'md:col-span-2' : ''}>
		{#each steps as step, i (i)}
			<div
				class="flex min-h-[60dvh] items-start md:min-h-dvh md:items-center"
				data-field="{field}.steps.{i}"
				{@attach activate(i)}
			>
				<Prose markdown={step.text} />
			</div>
		{/each}
	</div>
</section>
