<script lang="ts">
	import { renderMarkdown } from '$lib/content';
	import { cn } from '$lib/utils.js';

	/**
	 * Rich text from the CMS, set in the article's type. `essay` is the large
	 * running text with bold subheadings; `page` the plainer text of the
	 * About page, whose headings open a section; `intro` the
	 * grey opening of an essay, where bold shows in black instead; `card`
	 * the smaller text on a scroll story's cards.
	 */
	let {
		markdown,
		variant = 'essay',
		class: className
	}: { markdown?: string; variant?: 'essay' | 'page' | 'intro' | 'card'; class?: string } = $props();
</script>

<div
	class={cn(
		'prose',
		variant === 'essay' && 'font-sans text-xl leading-snug',
		variant === 'page' && 'font-sans text-base leading-normal',
		variant === 'card' && 'font-sans text-base leading-tight',
		variant === 'intro' && 'font-display text-intro font-bold text-brand-muted',
		className
	)}
	data-variant={variant}
>
	{@html renderMarkdown(markdown)}
</div>

<style>
	.prose :global(p + p),
	.prose :global(* + ul),
	.prose :global(* + ol) {
		margin-top: 0.5em;
	}
	.prose :global(h2),
	.prose :global(h3),
	.prose :global(strong) {
		font-weight: 700;
	}
	.prose :global(* + h2),
	.prose :global(* + h3) {
		margin-top: 1.5em;
	}
	.prose :global(a) {
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.prose :global(ul) {
		list-style: disc;
		padding-left: 1.25em;
	}
	.prose :global(ol) {
		list-style: decimal;
		padding-left: 1.25em;
	}
	.prose :global(li + li) {
		margin-top: 0.25em;
	}

	/* The intro is bold throughout, so bold there means black. */
	.prose[data-variant='intro'] :global(strong) {
		color: var(--foreground);
	}

	/* A card's: the design's 12 pixels between paragraphs, and lists set tight. */
	.prose[data-variant='card'] :global(* + p),
	.prose[data-variant='card'] :global(* + ul) {
		margin-top: 0.75em;
	}
	.prose[data-variant='card'] :global(li + li) {
		margin-top: 0;
	}

	/* A page's sections: a display heading with room above, then roomier paragraphs. */
	.prose[data-variant='page'] :global(p + p),
	.prose[data-variant='page'] :global(ul + p),
	.prose[data-variant='page'] :global(ol + p) {
		margin-top: 1em;
	}
	.prose[data-variant='page'] :global(h3) {
		margin-bottom: 0.25em;
	}
	.prose[data-variant='page'] :global(h2) {
		font-family: var(--font-display);
		font-size: var(--text-intro);
		line-height: var(--text-intro--line-height);
		margin-bottom: 0.75rem;
	}
	.prose[data-variant='page'] :global(* + h2) {
		margin-top: 3.5rem;
	}
</style>
