<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import CookieBanner from '$lib/components/home/CookieBanner.svelte';
	import { syncAnalyticsConsent } from '$lib/consent/analytics';
	import { consent } from '$lib/consent/consent.svelte.js';

	let { children } = $props();

	// Google Analytics, once it is loaded, follows the visitor's answer.
	$effect(() => syncAnalyticsConsent(consent.analytics));
</script>

{@render children()}
<!-- The CMS preview and the studio are for editors and the share-card page is for making pictures, not for visitors, so none of them asks about cookies. -->
{#if page.route.id !== '/preview' && page.route.id !== '/sharecard' && !page.route.id?.startsWith('/studio')}<CookieBanner />{/if}
