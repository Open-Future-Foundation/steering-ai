<script lang="ts">
	import MenuIcon from '@lucide/svelte/icons/menu';
	import XIcon from '@lucide/svelte/icons/x';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button } from '$lib/components/ui/button';
	import { ESSAYS_LIVE, imageUrl, linkHref } from '$lib/content';
	import { site } from '$lib/content/site.svelte';
	import mark from '$lib/assets/images/mark.svg';
	import markWebm from '$lib/assets/images/mark.webm';
	import markMp4 from '$lib/assets/images/mark.mp4';

	/**
	 * The masthead: the wordmark on the left, the section links and the logo
	 * mark on the right, above the orange rule that opens every page. It runs
	 * across the full browser width with a narrow edge on every page, as on
	 * the data pages; what is below it keeps its own grid.
	 * Below a desktop width the mark leads the wordmark and the links fold
	 * behind a menu button, so they never wrap; the rule stays. The logo and
	 * links come from Site settings. It sets its own type, so the menu is the
	 * same size on every page whatever the page around it is set in.
	 */
	let open = $state(false);

	/**
	 * The mark's eyes glance about on their own clock. They keep at it on the
	 * homepage and the data pages, where there is no text to read; on the
	 * editorial pages they look round once and rest, so they never pull the
	 * eye from reading. With reduced motion they stay still. The clip is only
	 * the glance; the long rest between glances, held still in the designer's
	 * cut, is kept here instead of as frames.
	 */
	const lively = $derived(page.url.pathname === '/' || page.url.pathname.startsWith('/explore'));
	const EYE_REST_MS = 40000;
	let markEl = $state<HTMLVideoElement>();
	$effect(() => {
		const el = markEl;
		if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		el.play().catch(() => {});
		let rest: ReturnType<typeof setTimeout> | undefined;
		const again = () => {
			if (!lively) return;
			rest = setTimeout(() => {
				el.currentTime = 0;
				el.play().catch(() => {});
			}, EYE_REST_MS);
		};
		el.addEventListener('ended', again);
		return () => {
			clearTimeout(rest);
			el.removeEventListener('ended', again);
		};
	});

	// See ESSAYS_LIVE.
	const menu = $derived(
		site.current.menu.filter((link) => ESSAYS_LIVE || !link.link.startsWith('/essays'))
	);

	const current = (link: string) =>
		(link === '/' ? page.url.pathname === '/' : link.startsWith('/') && page.url.pathname.startsWith(link))
			? 'page'
			: undefined;
</script>

<header data-field="name logo menu" class="relative w-full font-sans">
	<div
		class="flex min-h-16 items-center gap-4 border-b-4 border-brand-orange px-gutter py-3 md:gap-6 md:border-b-[7px] md:px-7 md:py-5 lg:gap-15"
	>
		<!-- Black on white: multiplied onto the page, and inverted and screened onto a dark one. On a phone it leads the wordmark a size smaller, so the two read as a pair. -->
		<video
			bind:this={markEl}
			poster={mark}
			muted
			playsinline
			preload="auto"
			aria-hidden="true"
			width="100"
			height="24"
			class="pointer-events-none h-4 w-auto shrink-0 mix-blend-multiply dark:invert dark:mix-blend-screen md:order-last md:h-6"
		>
			<source src={markWebm} type="video/webm" />
			<source src={markMp4} type="video/mp4" />
		</video>

		<a href={resolve('/')} class="mr-auto shrink-0" aria-label="{site.current.name}, home">
			<img
				src={imageUrl(site.current.logo)}
				alt={site.current.name}
				width="191"
				height="57"
				class="h-8 w-auto md:h-13"
			/>
		</a>

		<nav
			id="site-nav"
			aria-label="Primary"
			class={[
				'lg:static lg:block lg:border-0 lg:p-0 lg:shadow-none',
				open
					? 'absolute inset-x-0 top-full z-40 border-b border-brand-line bg-background px-gutter py-6 shadow-bar'
					: 'hidden'
			]}
		>
			<ul
				class="flex flex-col items-end gap-6 text-xl font-bold uppercase lg:flex-row lg:items-center lg:gap-4 lg:text-base xl:gap-5 xl:text-lg"
			>
				{#each menu as link, i (i)}
					{#if i > 0}
						<li aria-hidden="true" class="hidden size-2 bg-brand-grey lg:block"></li>
					{/if}
					<li>
						<a
							href={linkHref(link.link)}
							aria-current={current(link.link)}
							class="whitespace-nowrap text-brand-muted transition-colors hover:text-foreground focus-visible:text-foreground aria-[current=page]:text-foreground"
							onclick={() => (open = false)}
						>
							{link.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>

		<Button
			variant="ghost"
			size="icon-sm"
			class="rounded-none lg:hidden"
			aria-expanded={open}
			aria-controls="site-nav"
			aria-label={open ? 'Close menu' : 'Open menu'}
			onclick={() => (open = !open)}
		>
			{#if open}<XIcon class="size-6" strokeWidth={1.5} />{:else}<MenuIcon class="size-6" strokeWidth={1.5} />{/if}
		</Button>
	</div>
</header>
