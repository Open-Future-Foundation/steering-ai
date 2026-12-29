<script lang="ts" generics="Step">
	import type { Snippet } from 'svelte';

	/**
	 * A scroll story: a scene that fills the screen and stays there while the
	 * steps scroll over it. `scene` is told which step has arrived, and how far
	 * it has scrolled since, and changes the picture to suit; `step` draws what
	 * scrolls past. Another story only needs its own two snippets.
	 */
	let {
		steps,
		field,
		length = () => 1.2,
		scene,
		step: content
	}: {
		steps: Step[];
		/** The CMS field the steps come from, so the editor's preview can scroll to each. */
		field: string;
		/** How long a step lasts, in heights of the screen. Its card is in the first 1.2 of them. */
		length?: (step: Step) => number;
		scene: Snippet<[active: number, scrolled: number]>;
		step: Snippet<[step: Step, index: number]>;
	} = $props();

	let active = $state(0);
	/** Steps can be removed while the CMS preview is open. */
	const current = $derived(Math.min(active, steps.length - 1));

	let nodes = $state<(HTMLElement | null)[]>([]);
	/** How far the active step has scrolled since it arrived, in heights of the screen. */
	let scrolled = $state(0);

	/**
	 * A step arrives when its top passes the middle of the screen, a moment
	 * before its card shows. The last to arrive is the active one, however far
	 * the page jumped.
	 */
	const follow = () => {
		const past = nodes.slice(0, steps.length).map((node) => innerHeight / 2 - (node?.getBoundingClientRect().top ?? Infinity));
		active = Math.max(0, past.findLastIndex((distance) => distance >= 0));
		scrolled = Math.max(0, past[active] ?? 0) / innerHeight;
	};
	$effect(follow);
</script>

<svelte:window onscroll={follow} onresize={follow} />

<section class="relative" data-field={field}>
	<div class="sticky top-0 h-dvh overflow-hidden bg-background">
		{@render scene(current, scrolled)}
	</div>
	<!-- The scene comes out of the white of the page above it. This scrolls away with that page. -->
	<div class="pointer-events-none absolute inset-x-0 top-0 h-[60dvh] bg-linear-to-b from-background to-transparent"></div>
	<!-- Pulled up over the scene. Only the cards take the pointer, so the scene stays usable between them. -->
	<div class="pointer-events-none relative -mt-[100dvh]">
		{#each steps as step, i (i)}
			<div bind:this={nodes[i]} style:min-height="{length(step) * 100}dvh" data-field="{field}.{i}">
				<div
					class="flex items-center justify-center px-gutter py-10"
					style:min-height="{Math.min(length(step), 1.2) * 100}dvh"
				>
					{@render content(step, i)}
				</div>
			</div>
		{/each}
	</div>
</section>
