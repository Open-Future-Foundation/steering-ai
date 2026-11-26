<script lang="ts">
	import SiteHeader from '$lib/components/home/SiteHeader.svelte';

	/**
	 * The chrome the data pages share: the site's masthead, run across the
	 * full browser width. What the views show is named at the top of the rail;
	 * the page's heading is here, so it is there whether the rail is open or
	 * folded away.
	 */
</script>

<div class="relative z-30 shrink-0 bg-background font-display">
	<SiteHeader />
	<h1 class="sr-only">Explore the EU’s AI industrial policy</h1>
</div>
