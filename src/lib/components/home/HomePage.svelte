<script lang="ts">
	import { resolve } from '$app/paths';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import SiteHeader from './SiteHeader.svelte';
	import SiteFooter from './SiteFooter.svelte';
	import SectionLabel from './SectionLabel.svelte';
	import EssayCard from './EssayCard.svelte';
	import ArrowButton from './ArrowButton.svelte';
	import ShowcaseFrame from './ShowcaseFrame.svelte';
	import HeroNetwork from './HeroNetwork.svelte';
	import NewsSection from './NewsSection.svelte';
	import { NEWS_SOURCE, type NewsItem } from '$lib/content/news';
	import type { Home } from '$lib/content';
	import { imageUrl, linkHref, publishedEssays, renderMarkdown } from '$lib/content';
	import ShareMeta from '$lib/components/ShareMeta.svelte';

	/**
	 * The homepage, drawn from the Homepage settings. The route and the CMS
	 * preview both render it; the news is read at build time, so the preview
	 * has none.
	 */
	let { home, news = [] }: { home: Home; news?: NewsItem[] } = $props();

	const HOME_ESSAYS = 3;
	const published = publishedEssays();
	const essays = published.slice(0, HOME_ESSAYS);

	// No mailing-list provider is wired up yet, so the form only keeps the page in place.
	function subscribe(event: SubmitEvent) {
		event.preventDefault();
	}
</script>

<svelte:head>
	<title>{home.seo.title}</title>
	<meta name="description" content={home.seo.description} />
</svelte:head>
<ShareMeta
	title={home.seo.title}
	description={home.seo.description}
	image={imageUrl(home.seo.image)}
/>

<div class="bg-background font-display text-foreground">
	<SiteHeader />
	<!--
		The hero keeps the design's proportions: a wide band, or on a phone a
		full-bleed one taller than wide. It fills its section from the edges
		rather than by height, which a phone's browser can leave unresolved.
	-->
	<div class="mx-auto w-full max-w-page sm:px-gutter">
		<section data-field="hero" class="relative aspect-hero-phone w-full sm:aspect-hero sm:min-h-hero">
			<HeroNetwork
				headline={home.hero.headline}
				button={home.hero.button_label && home.hero.link
					? { label: home.hero.button_label, href: linkHref(home.hero.link) }
					: undefined}
			/>
		</section>
	</div>

	<!-- Closer under the hero than the other bands, so its heading shows on the first screen and says there is more below. -->
	<section id="about" data-field="mission" class="scroll-mt-8 px-gutter pt-15 pb-band md:pt-18">
		<!-- On a phone the button follows the text, centred, as the mobile design has it. -->
		<div class="mx-auto flex max-w-195 flex-col gap-7 md:flex-row md:gap-20">
			<div class="contents md:flex md:w-85 md:shrink-0 md:flex-col md:items-start md:gap-10">
				<h2 class="text-headline font-bold sm:text-display">
					{#each home.mission.heading.split('\n') as line, i (i)}{line}<br />{/each}
					{#if home.mission.heading_accent}
						<span class="text-brand-muted">{home.mission.heading_accent}</span>
					{/if}
				</h2>
				{#if home.mission.button_label && home.mission.link}
					<ArrowButton
						href={linkHref(home.mission.link)}
						label={home.mission.button_label}
						class="order-last self-center md:order-none md:self-start"
					/>
				{/if}
			</div>
			<div class="space-y-[1.24em] font-sans text-lede-sm sm:text-lede md:w-90">
				{@html renderMarkdown(home.mission.body)}
			</div>
		</div>
	</section>

	<section id="explore" data-field="explore" class="scroll-mt-8 bg-brand-grey py-15 sm:py-26">
		<div class="mx-auto w-full max-w-page px-gutter">
			<div class="mx-auto max-w-showcase">
				<SectionLabel>{home.explore.heading}</SectionLabel>
			</div>
			<div class="-mt-0.5 flex flex-col gap-20 bg-background px-5 py-10 sm:gap-30 sm:px-8 sm:pt-28 sm:pb-38">
				{#each home.explore.views as view, i (i)}
					<div
						class="mx-auto flex w-full max-w-showcase flex-col gap-10 lg:flex-row lg:items-start lg:gap-21"
					>
						<div class="flex flex-col items-start gap-8 sm:gap-10 lg:w-84 lg:shrink-0">
							<div class="flex flex-col gap-5">
								<h3 class="text-headline font-bold sm:text-display">{view.title}</h3>
								<p class="font-sans text-lede-sm sm:text-lede">{view.description}</p>
							</div>
							<ArrowButton href={linkHref(view.link)} label={view.button_label} class="max-sm:self-center" />
						</div>
						<div class="-order-1 w-full lg:order-none lg:max-w-143">
							<ShowcaseFrame image={imageUrl(view.image)} aspect="view" />
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<div aria-hidden="true" class="hatch-rule h-4.5 bg-brand-grey"></div>

	{#if home.essays.show && essays.length}
		<section id="essays" data-field="essays" class="scroll-mt-8 px-gutter py-band">
			<div class="mx-auto flex max-w-showcase flex-col gap-6 sm:gap-13">
				<SectionLabel class="self-start">{home.essays.heading}</SectionLabel>
				<div class="flex flex-col gap-15 sm:gap-25">
					{#each essays as essay (essay.slug)}
						<EssayCard
							title={essay.title}
							teaser={essay.teaser}
							href={resolve('/essays/[slug]', { slug: essay.slug })}
							image={imageUrl(essay.cover.image)}
							cta={home.essays.button_label}
						/>
					{/each}
				</div>
				{#if published.length > essays.length}
					<ArrowButton href={resolve('/essays')} label="All essays" class="self-start" />
				{/if}
			</div>
		</section>

		<div aria-hidden="true" class="hatch-rule h-4.5"></div>
	{/if}

	{#if news.length}
		<NewsSection {news} source={NEWS_SOURCE} />
		<div aria-hidden="true" class="hatch-rule h-4.5"></div>
	{/if}

	{#if home.newsletter.show}
		<section
			id="newsletter"
			data-field="newsletter"
			class="scroll-mt-8 bg-brand-blue px-4 py-10 sm:px-8 lg:p-[72px]"
		>
			<div class="flex items-center bg-background px-4 py-14 sm:px-8 lg:min-h-[420px]">
				<div
					class="mx-auto flex w-full max-w-[966px] flex-col gap-10 lg:flex-row lg:items-center lg:justify-between"
				>
					<form class="flex w-full max-w-[490px] flex-col gap-12" onsubmit={subscribe}>
						<div class="flex flex-col gap-1">
							<h2 class="text-[32px] font-bold leading-tight sm:text-[40px]">{home.newsletter.heading}</h2>
							<p class="text-xl leading-[1.24] sm:text-2xl">{home.newsletter.description}</p>
						</div>
						<div class="flex flex-col items-start gap-8">
							<div class="w-full">
								<Label for="newsletter-email" class="sr-only">Your email</Label>
								<Input
									id="newsletter-email"
									type="email"
									name="email"
									autocomplete="email"
									required
									placeholder="Your email"
									class="h-auto rounded-none border-0 border-b-2 border-foreground bg-transparent px-0 pb-1 text-sm font-bold tracking-[0.01em] placeholder:text-foreground/30 focus-visible:border-foreground focus-visible:ring-0 md:text-sm"
								/>
							</div>
							<ArrowButton type="submit" label={home.newsletter.button_label} />
						</div>
					</form>
					{#if home.newsletter.image}
						<img
							src={imageUrl(home.newsletter.image)}
							alt=""
							width="420"
							height="303"
							class="aspect-[420/303] w-full max-w-[420px] object-cover dark:invert"
							loading="lazy"
						/>
					{/if}
				</div>
			</div>
		</section>
	{/if}

	<SiteFooter />
</div>
