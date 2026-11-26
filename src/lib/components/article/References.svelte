<script lang="ts">
	import type { Reference } from '$lib/content';
	import SectionHeading from './SectionHeading.svelte';

	/** The sources an essay cites: a black dot, the title in bold, a line on what it is, and a grey link. */
	let { items }: { items: Reference[] } = $props();
</script>

<section aria-labelledby="references">
	<SectionHeading title="References & further reading" subtitle="Sources cited in this essay" />
	<ol class="mt-10 flex flex-col gap-5 sm:pl-11">
		{#each items as r (r.title)}
			<li class="flex gap-5 font-sans text-xl leading-snug">
				<span aria-hidden="true" class="mt-1.5 size-5 shrink-0 rounded-full bg-foreground"></span>
				<div>
					<p class="font-bold">{r.title}</p>
					{#if r.description}<p>{r.description}</p>{/if}
					{#if r.link}
						<a
							href={r.link}
							target="_blank"
							rel="noopener"
							class="mt-1 inline-block text-brand-muted underline underline-offset-4 transition-colors hover:text-foreground"
						>
							{r.link_label || 'Visit source'}
						</a>
					{/if}
				</div>
			</li>
		{/each}
	</ol>
</section>
