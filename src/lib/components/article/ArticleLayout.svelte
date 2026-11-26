<script lang="ts">
	import type { Snippet } from 'svelte';
	import SiteHeader from '$lib/components/home/SiteHeader.svelte';
	import SiteFooter from '$lib/components/home/SiteFooter.svelte';

	/** The frame every editorial page shares: the masthead, the article, the grey footer. */
	let { children }: { children: Snippet } = $props();
</script>

<div class="bg-background text-foreground">
	<SiteHeader />
	<main class="flex flex-col gap-flow py-headroom">
		{@render children()}
	</main>
	<SiteFooter />
</div>
