<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import { consent } from '$lib/consent/consent.svelte.js';
	import { imageUrl, linkHref, renderInline } from '$lib/content';
	import { site } from '$lib/content/site.svelte';

	// The four marks are cut from one Figma artboard, so each keeps its own viewBox window.
	// Keyed by the network chosen in Site settings.
	const icons: Record<string, { label: string; viewBox: string; d: string }> = {
		linkedin: {
			label: 'LinkedIn',
			viewBox: '0 0 26 26',
			d: 'M24.0764 0H1.91844C1.91151 0 1.90371 0 1.89504 0C0.855628 0 0.0121366 0.83569 0 1.87163V24.1266C0.0121366 25.1634 0.855628 26 1.89504 26C1.90371 26 1.91151 26 1.92018 26H24.0738C24.0807 26 24.0894 26 24.098 26C25.1383 26 25.9835 25.1652 26 24.1284V24.1266V1.87337C25.9835 0.835689 25.1383 0 24.0972 0C24.0885 0 24.0807 0 24.072 0H24.0764ZM7.71106 22.1562H3.84989V9.75H7.71106V22.1562ZM5.78134 8.05261C4.54601 8.05261 3.54561 7.05135 3.54561 5.81688C3.54561 4.58242 4.54688 3.58116 5.78134 3.58116C7.0158 3.58116 8.01707 4.58155 8.01707 5.81602C8.01707 5.81688 8.01707 5.81775 8.01707 5.81949C8.01707 7.05308 7.01667 8.05348 5.78308 8.05348C5.78221 8.05348 5.78134 8.05348 5.78047 8.05348L5.78134 8.05261ZM22.1501 22.1562H18.3002V16.1234C18.3002 14.6844 18.2707 12.8336 16.2942 12.8336C14.2865 12.8336 13.9805 14.3992 13.9805 16.0177V22.157H10.1306V9.75087H13.8288V11.4422H13.879C14.5968 10.2329 15.8954 9.43532 17.3804 9.43532C17.4333 9.43532 17.4853 9.43618 17.5373 9.43792H17.5295C21.4306 9.43792 22.1518 12.0057 22.1518 15.3476V22.157L22.1501 22.1562Z'
		},
		bluesky: {
			label: 'Bluesky',
			viewBox: '38 0 27 26',
			d: 'M51.5 12.6495C50.2771 10.2712 46.9483 5.83975 43.8523 3.65498C40.8868 1.56133 39.7561 1.92358 39.0148 2.25996C38.1564 2.64584 38 3.96436 38 4.73837C38 5.51463 38.4253 11.0947 38.702 12.0273C39.6189 15.1054 42.8791 16.1449 45.8829 15.8119C46.0359 15.7894 46.1922 15.768 46.3497 15.7489C46.1945 15.7736 46.0392 15.7939 45.8829 15.8119C41.4819 16.4644 37.5725 18.0675 42.6991 23.7747C48.3388 29.6135 50.4279 22.5226 51.5 18.9282C52.5721 22.5226 53.8062 29.3582 60.1996 23.7747C65 18.9282 61.5181 16.4644 57.1171 15.8119C56.961 15.7946 56.8053 15.7736 56.6502 15.7489C56.8077 15.768 56.9641 15.7894 57.1171 15.8119C60.1209 16.146 63.3811 15.1054 64.298 12.0273C64.5747 11.0958 65 5.5135 65 4.73949C65 3.96323 64.8436 2.64584 63.9852 2.25771C63.2439 1.92246 62.1133 1.5602 59.1478 3.65273C56.0518 5.84088 52.7229 10.2723 51.5 12.6495Z'
		},
		mastodon: {
			label: 'Mastodon',
			viewBox: '77 0 24.6 26',
			d: 'M93.7165 22.9005L93.796 25.0476C90.672 26.2919 87.6725 26.1225 84.4559 25.6327C78.9466 24.7934 77.337 20.0202 77.1331 14.6221C76.9451 9.60256 76.3521 3.33877 80.8342 1.33467C84.8503 -0.462925 93.7351 -0.409977 97.7247 1.29231C99.9697 2.25068 101.27 4.78955 101.447 7.22253C101.661 10.1585 101.638 13.1951 100.82 16.0623C100.301 17.881 97.9418 19.0644 96.2236 19.5171C92.1625 20.592 88.1993 20.269 84.0799 19.5595C83.7384 23.8827 89.1365 23.7768 93.7139 22.9005H93.7165ZM90.5476 9.31134C90.5476 8.20737 91.22 7.27548 92.1863 7.18017C93.0176 7.0981 94.3122 7.46345 94.3254 8.54359L94.4049 15.7499L97.0867 15.8134L97.0285 8.23384C97.0152 6.51832 95.4824 4.85839 93.9575 4.56982C91.731 4.14888 90.0525 5.08342 89.2768 7.29136C88.6441 5.74792 87.601 4.64924 85.9755 4.49304C83.6961 4.27595 81.5305 5.60496 81.5067 8.04058L81.4299 15.8319L84.1144 15.6413L84.1752 8.54359C84.1858 7.34431 85.5784 6.98956 86.5632 7.21459C87.3442 7.39197 87.9584 8.31591 87.9637 9.29811L87.9849 13.2745L90.5449 13.211V9.31134H90.5476Z'
		},
		rss: {
			label: 'RSS',
			viewBox: '113.56 0 26 26',
			d: 'M137.56 0.000976562C138.665 0.00116396 139.56 0.896523 139.56 2.00098V24C139.56 25.1044 138.665 25.9998 137.56 26H115.561C114.457 26 113.561 25.1045 113.561 24V2.00098C113.561 0.896408 114.457 0.000976562 115.561 0.000976562H137.56ZM117.528 9.95703C117.252 9.94617 117.028 10.1704 117.028 10.4463V13.0889C117.028 13.3648 117.252 13.587 117.527 13.6025C119.717 13.7245 121.771 14.6454 123.336 16.21C124.902 17.7757 125.81 19.8316 125.935 22.0352C125.951 22.31 126.173 22.533 126.448 22.5332H129.105C129.382 22.5332 129.607 22.3085 129.596 22.0322C129.461 18.7608 128.082 15.8094 125.913 13.6406C123.744 11.4717 120.799 10.0859 117.528 9.95703ZM117.535 3.47363C117.259 3.46658 117.035 3.69168 117.035 3.96777V6.60938C117.035 6.88537 117.26 7.10823 117.536 7.11719C125.636 7.3774 132.169 13.9245 132.435 22.0322C132.444 22.308 132.668 22.5332 132.944 22.5332H135.593C135.869 22.5332 136.094 22.3085 136.087 22.0322C135.949 16.9734 133.839 12.4061 130.501 9.06055C127.162 5.71472 122.594 3.60443 117.535 3.47363ZM119.56 17.4541C118.86 17.4541 118.234 17.7366 117.772 18.1982C117.311 18.66 117.028 19.2863 117.028 19.9863C117.028 20.6787 117.311 21.3039 117.772 21.7656C118.234 22.2199 118.86 22.5039 119.56 22.5039C120.26 22.5038 120.893 22.2273 121.354 21.7656C121.809 21.3114 122.092 20.6863 122.092 19.9863C122.092 19.2863 121.809 18.66 121.348 18.1982C120.893 17.7367 120.26 17.4542 119.56 17.4541Z'
		}
	};

	const social = $derived(
		site.current.social.filter((s) => icons[s.network]).map((s) => ({ ...icons[s.network], href: s.link }))
	);
</script>

<footer data-field="footer_logo footer_menu social footer_note" class="bg-brand-grey">
	<div
		class="mx-auto flex w-full max-w-page flex-col gap-10 px-4 pb-[34px] pt-[70px] sm:px-8 md:flex-row md:items-end md:justify-between lg:px-[72px] lg:pt-[190px]"
	>
		<a href={resolve('/')} aria-label="{site.current.name}, home" class="shrink-0">
			<img src={imageUrl(site.current.footer_logo)} alt={site.current.name} width="230" height="120" class="dark:invert" />
		</a>

		<div class="flex flex-col gap-6 md:items-end">
			<ul class="flex items-center gap-3" aria-label="Social">
				{#each social as s (s.label)}
					<li>
						<a href={s.href} aria-label={s.label} class="block text-foreground transition-opacity hover:opacity-70">
							<svg viewBox={s.viewBox} class="size-[26px]" fill="currentColor" aria-hidden="true">
								<path d={s.d} />
							</svg>
						</a>
					</li>
				{/each}
			</ul>

			<nav aria-label="Footer">
				{#snippet divider()}
					<li aria-hidden="true" class="h-[17px]">
						<Separator orientation="vertical" class="w-[1.5px] bg-foreground" />
					</li>
				{/snippet}
				<ul class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold uppercase tracking-[0.1em]">
					{#each site.current.footer_menu as link, i (i)}
						{#if i > 0}
							{@render divider()}
						{/if}
						<li><a href={linkHref(link.link)} class="hover:underline">{link.label}</a></li>
					{/each}
					{@render divider()}
					<!-- Brings the cookie banner back, so a choice can be changed as easily as it was made. -->
					<li>
						<Button
							variant="link"
							size="inline"
							class="font-semibold tracking-widest text-foreground uppercase underline-offset-auto"
							onclick={() => consent.reset()}
						>
							Cookies
						</Button>
					</li>
				</ul>
			</nav>

			<p class="note text-xs font-medium tracking-[0.06em] md:text-right">
				{@html renderInline(site.current.footer_note)}
			</p>
		</div>
	</div>
</footer>

<style>
	.note :global(a) {
		text-decoration: underline;
		text-underline-offset: 2px;
	}
</style>
