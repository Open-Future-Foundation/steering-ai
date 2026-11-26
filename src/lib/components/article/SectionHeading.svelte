<script lang="ts">
	/** A running head for the sections after an essay: a hairline, then an uppercase title with an optional grey line under it. */
	let { title, subtitle }: { title: string; subtitle?: string } = $props();
</script>

<div class="border-t border-foreground pt-3">
	<h2 class="font-display text-2xl font-semibold uppercase leading-snug">{title}</h2>
	{#if subtitle}
		<p class="mt-1 text-base font-medium uppercase text-brand-muted">{subtitle}</p>
	{/if}
</div>
