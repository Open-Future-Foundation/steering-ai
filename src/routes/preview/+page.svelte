<script lang="ts">
	import { onMount } from 'svelte';
	import type { Home } from '$lib/content';
	import { essays, normalizeEssay, normalizePage } from '$lib/content';
	import home from '$lib/content/home.json';
	import { site, type Site } from '$lib/content/site.svelte';
	import EssayPage from '$lib/components/article/EssayPage.svelte';
	import ContentPage from '$lib/components/article/ContentPage.svelte';
	import HomePage from '$lib/components/home/HomePage.svelte';

	type Message = {
		type: 'sveltia-preview';
		kind: 'essay' | 'page' | 'home' | 'site';
		slug?: string;
		data: Record<string, unknown>;
	};

	let message = $state<Message | null>(null);

	const slug = $derived(message?.slug || 'preview');
	const essay = $derived(
		message?.kind === 'essay' ? normalizeEssay(slug, message.data) : undefined
	);
	const page = $derived(
		message?.kind === 'page' ? normalizePage(slug, message.data) : undefined
	);
	// The tiles under a draft show what a reader would see next: the newest published essays.
	const more = $derived(
		essays()
			.filter((e) => e.published && e.slug !== slug)
			.slice(0, 2)
	);

	/**
	 * Keeps the page in step with the form: the editor sends the field at the
	 * top of the form and how far through it the form is scrolled, and the page
	 * scrolls to the part marked with that field (`data-field`), or the nearest
	 * part that holds it, so `blocks.3.body` falls back to `blocks.3`.
	 */
	function scrollToField({ keyPath, ratio }: { keyPath: string; ratio: number }) {
		const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
		if (!keyPath) return window.scrollTo({ top: 0, behavior });
		const parts = keyPath.split('.');
		for (let n = parts.length; n > 0; n--) {
			const key = CSS.escape(parts.slice(0, n).join('.'));
			const el = document.querySelector<HTMLElement>(`[data-field~="${key}"]`);
			if (!el) continue;
			const { top, height } = el.getBoundingClientRect();
			window.scrollTo({ top: window.scrollY + top + (n === parts.length ? ratio * height : 0), behavior });
			return;
		}
	}

	onMount(() => {
		const onMessage = (event: MessageEvent) => {
			if (event.origin !== location.origin) return;
			if (event.data?.type === 'sveltia-preview:scroll') return scrollToField(event.data);
			if (event.data?.type !== 'sveltia-preview') return;
			message = event.data as Message;
			// Site settings frame every page, so they replace the saved ones and the homepage shows them.
			if (message.kind === 'site') site.current = message.data as Site;
		};
		window.addEventListener('message', onMessage);
		// Tell the editor the frame is ready, so it sends what is already typed.
		window.parent?.postMessage({ type: 'sveltia-preview:ready' }, location.origin);
		return () => window.removeEventListener('message', onMessage);
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	{#if !message}<title>Preview</title>{/if}
</svelte:head>

{#if essay}
	<EssayPage {essay} {more} />
{:else if page}
	<ContentPage {page} />
{:else if message?.kind === 'home'}
	<HomePage home={message.data as Home} />
{:else if message?.kind === 'site'}
	<HomePage {home} />
{:else}
	<p class="p-gutter font-sans text-base text-brand-muted">
		This page shows the entry open in the content editor. Open an entry at /admin/ to use it.
	</p>
{/if}
