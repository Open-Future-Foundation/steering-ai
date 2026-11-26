<script lang="ts">
	/**
	 * A pull quote: each line of the quotation sits on its own black block,
	 * white on black, with the quotation marks added here so the editor need
	 * not type them.
	 */
	let { text, attribution }: { text: string; attribution?: string } = $props();
</script>

<figure class="py-4">
	<blockquote class="font-display text-3xl font-semibold leading-tight sm:text-4xl">
		<span class="box-decoration-clone bg-foreground px-1.5 py-1 text-background">“{text}”</span>
	</blockquote>
	{#if attribution}
		<figcaption class="mt-5 font-display text-base font-semibold uppercase text-brand-muted">
			{attribution}
		</figcaption>
	{/if}
</figure>
