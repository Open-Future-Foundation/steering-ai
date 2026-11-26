<script lang="ts" module>
	/** The share cards in static/share, 1200 × 630, from the design. */
	export type ShareCard = 'home' | 'network' | 'timeline';
	const ALT: Record<ShareCard, string> = {
		home: 'Steering AI Observatory: making public investment in AI transparent and accountable',
		network: 'Steering AI Observatory: the network of the EU’s AI industrial policy',
		timeline: 'Steering AI Observatory: the timeline of the EU’s AI industrial policy'
	};
</script>

<script lang="ts">
	import { page } from '$app/state';

	/**
	 * What a link to the page shows when it is shared: its title, description
	 * and a share card. `image` is an editor's own picture, which replaces the
	 * card. Link previews need full addresses: the build takes the site's
	 * address from SITE_URL (see svelte.config.js).
	 */
	let {
		title,
		description,
		card = 'home',
		image
	}: { title: string; description?: string; card?: ShareCard; image?: string } = $props();

	/** Without SITE_URL, prerendering runs on a placeholder address: paths are left as they are. */
	const PLACEHOLDER = 'http://sveltekit-prerender';
	const absolute = (path: string) =>
		/^https?:/.test(path) || page.url.origin === PLACEHOLDER ? path : new URL(path, page.url.origin).href;

	const src = $derived(absolute(image || `/share/${card}.png`));
</script>

<svelte:head>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Steering AI Observatory" />
	<meta property="og:title" content={title} />
	{#if description}<meta property="og:description" content={description} />{/if}
	<meta property="og:url" content={absolute(page.url.pathname)} />
	<meta property="og:image" content={src} />
	{#if !image}
		<meta property="og:image:width" content="1200" />
		<meta property="og:image:height" content="630" />
		<meta property="og:image:alt" content={ALT[card]} />
	{/if}
	<meta name="twitter:card" content="summary_large_image" />
</svelte:head>
