<script lang="ts">
	import type { Snippet } from 'svelte';
	import Prose from '../Prose.svelte';

	/** A scroll story's text: a white card with the hard shadow, and room under the text for a small chart. */
	let { text, children }: { text?: string; children?: Snippet } = $props();

	/** Each ■ becomes a square in the story's colours, in order: the first orange, the second pale. */
	const keyed = $derived.by(() => {
		let n = 0;
		return (text ?? '').replace(/■/g, () => `<span class="key" data-key="${++n}"></span>`);
	});
</script>

<div
	class="pointer-events-auto flex w-full max-w-159 flex-col gap-5 border-2 border-foreground bg-background p-4.5 shadow-hard"
>
	<Prose markdown={keyed} variant="card" />
	{@render children?.()}
</div>

<style>
	div :global(.key) {
		display: inline-block;
		width: 0.875rem;
		height: 0.875rem;
		margin-inline: 0.125rem;
		vertical-align: -0.0625rem;
		background: var(--color-brand-orange);
	}
	div :global(.key[data-key='2']) {
		background: var(--color-scrolly-pale);
	}
</style>
