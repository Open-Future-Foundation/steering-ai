<script lang="ts">
	import PlayIcon from '@lucide/svelte/icons/play';
	import { imageUrl, renderInline } from '$lib/content';
	import { cn } from '$lib/utils.js';

	/**
	 * A speech in a hatched frame, with who is speaking at the top and what is
	 * said at the foot. It plays without sound while its step is on screen.
	 * Until a video is added in the CMS, a grey frame stands in for it.
	 */
	let {
		video,
		name,
		caption,
		subtitle,
		active
	}: { video?: string; name?: string; caption?: string; subtitle?: string; active: boolean } = $props();

	const src = $derived(imageUrl(video));
	let player = $state<HTMLVideoElement>();

	$effect(() => {
		if (!player) return;
		// A browser that will not start it on its own leaves the first frame showing.
		if (active) player.play().catch(() => {});
		else player.pause();
	});
</script>

<div
	class={cn(
		'absolute inset-0 flex items-center justify-center px-gutter transition duration-500 ease-out motion-reduce:transition-none',
		!active && 'invisible translate-y-8 opacity-0'
	)}
>
	<div class="frame">
		<div class="relative aspect-speech w-full bg-brand-grey">
			{#if src}
				<video bind:this={player} {src} class="size-full object-cover" muted loop playsinline preload="metadata"></video>
			{:else}
				<div class="flex size-full flex-col items-center justify-center gap-3 font-sans text-base text-muted-foreground">
					<PlayIcon class="hidden size-10 sm:block" strokeWidth={1.5} aria-hidden="true" />
					Video placeholder
				</div>
			{/if}

			<div class="absolute top-0 left-0 flex max-w-full flex-col items-start">
				{#if name}
					<p class="bg-background px-2.5 py-1.5 font-display text-base font-bold text-brand-orange uppercase sm:py-2.5 sm:text-xl sm:leading-tight">
						{name}
					</p>
				{/if}
				{#each (caption ?? '').split('\n').filter(Boolean) as line, i (i)}
					<p class="-mt-px bg-background px-2.5 pb-1.5 font-sans text-xs leading-tight sm:text-base sm:leading-tight">{line}</p>
				{/each}
			</div>

			{#if subtitle}
				<p class="subtitle absolute inset-x-2 bottom-2 text-center font-display text-sm font-semibold sm:inset-x-10 sm:bottom-10 sm:text-xl">
					<span class="bg-foreground box-decoration-clone px-2.5 py-1.5 text-background">{@html renderInline(subtitle)}</span>
				</p>
			{/if}
		</div>
	</div>
</div>

<style>
	/* As wide as the design's 1006 pixels, or as the height of the screen allows. */
	.frame {
		width: min(100%, 62.875rem, (100dvh - 6rem) * 1.6);
		padding: clamp(0.5rem, 1.5vw, 1.25rem);
		background: repeating-linear-gradient(
			-45deg,
			var(--color-foreground) 0 0.6px,
			var(--color-background) 1.1px 4.3px,
			var(--color-foreground) 4.83px
		);
	}
	.subtitle {
		line-height: 1.9;
	}
	.subtitle :global(strong) {
		font-weight: inherit;
		color: #ff9b82;
	}
</style>
