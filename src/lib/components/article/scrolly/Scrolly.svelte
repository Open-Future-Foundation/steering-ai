<script lang="ts" generics="Step">
	import type { Snippet } from 'svelte';

	/**
	 * A scroll story: a scene that fills the screen and stays there while the
	 * steps scroll over it. `scene` is told which step has arrived and changes
	 * the picture to suit; `step` draws what scrolls past. The scene knows
	 * nothing about scrolling, so another story only needs its own two snippets.
	 */
	let {
		steps,
		field,
		scene,
		step: content
	}: {
		steps: Step[];
		/** The CMS field the steps come from, so the editor's preview can scroll to each. */
		field: string;
		scene: Snippet<[active: number]>;
		step: Snippet<[step: Step, index: number]>;
	} = $props();

	let active = $state(0);
	/** Steps can be removed while the CMS preview is open. */
	const current = $derived(Math.min(active, steps.length - 1));

	/** A step arrives when its top passes the middle of the screen, a moment before its card shows. */
	const watch = (index: number) => (node: HTMLElement) => {
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) active = index;
			},
			// `root: document` measures against the preview's own frame, not the whole CMS window.
			{ root: document, rootMargin: '-50% 0px -50% 0px' }
		);
		observer.observe(node);
		return () => observer.disconnect();
	};
</script>

<section class="relative" data-field={field}>
	<div class="sticky top-0 h-dvh overflow-hidden bg-background">
		{@render scene(current)}
	</div>
	<!-- The scene comes out of the white of the page above it. This scrolls away with that page. -->
	<div class="pointer-events-none absolute inset-x-0 top-0 h-[60dvh] bg-linear-to-b from-background to-transparent"></div>
	<!-- Pulled up over the scene. Only the cards take the pointer, so the scene stays usable between them. -->
	<div class="pointer-events-none relative -mt-[100dvh]">
		{#each steps as step, i (i)}
			<div
				class="flex min-h-[120dvh] items-center justify-center px-gutter py-10"
				data-field="{field}.{i}"
				{@attach watch(i)}
			>
				{@render content(step, i)}
			</div>
		{/each}
	</div>
</section>
