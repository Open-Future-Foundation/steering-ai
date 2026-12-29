<script lang="ts">
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import PlayIcon from '@lucide/svelte/icons/play';
	import { imageUrl } from '$lib/content';
	import { cn } from '$lib/utils.js';

	/**
	 * A speech in a hatched frame, with who is speaking at the top and what is
	 * said at the foot. It plays without sound while its step is on screen, so
	 * its captions always show: they come from a WebVTT file and are drawn
	 * here, as the browser's own cannot take the design's style. A click or tap
	 * pauses it, and its controls show under the pointer, for the keyboard, and
	 * while it is paused. For a reader who asks for less motion it waits to be
	 * started.
	 */
	let {
		video,
		captions,
		name,
		caption,
		active
	}: { video?: string; captions?: string; name?: string; caption?: string; active: boolean } = $props();

	const src = $derived(imageUrl(video));
	const still = new MediaQuery('prefers-reduced-motion: reduce');
	let player = $state<HTMLVideoElement>();
	let paused = $state(true);
	let time = $state(0);
	let duration = $state(0);
	/** Left for the reader to start: they paused it, or the browser would not start it on its own. */
	let held = $state(false);

	const play = () =>
		player?.play().catch((error: DOMException) => {
			// Scrolling away before it has started also ends up here, and is no refusal.
			if (error.name === 'NotAllowedError') held = true;
		});

	$effect(() => {
		if (!player || !src) return;
		if (!active) player.pause();
		else if (!still.current && !untrack(() => held)) play();
	});

	const toggle = () => {
		held = !paused;
		if (held) player?.pause();
		else play();
	};

	const clock = (seconds: number) =>
		`${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

	type Words = { text: string; bold: boolean };
	let said = $state.raw<Words[]>([]);

	/** Follows the captions file: hidden, it keeps time without the browser drawing it. */
	const follow = (element: HTMLTrackElement) => {
		const { track } = element;
		const read = () => {
			said = [...(track.activeCues ?? [])].flatMap((cue) =>
				[...(cue as VTTCue).getCueAsHTML().childNodes].map((node) => ({
					text: node.textContent ?? '',
					bold: node.nodeName === 'B'
				}))
			);
		};
		track.mode = 'hidden';
		track.addEventListener('cuechange', read);
		return () => {
			track.removeEventListener('cuechange', read);
			said = [];
		};
	};
</script>

<div
	class={cn(
		'absolute inset-0 flex items-center justify-center px-gutter transition duration-500 ease-out motion-reduce:transition-none',
		!active && 'invisible translate-y-8 opacity-0'
	)}
>
	<div class="frame">
		<div
			class="picture @container relative aspect-speech w-full overflow-hidden bg-brand-grey"
			data-open={paused && (held || still.current) ? '' : undefined}
		>
			{#if src}
				<!-- Only the start of the file is fetched until it plays. -->
				<video
					bind:this={player}
					bind:paused
					bind:currentTime={time}
					bind:duration
					{src}
					class="size-full object-cover"
					muted
					loop
					playsinline
					preload="metadata"
					aria-label={name}
				>
					{#if captions}
						{#key captions}
							<track kind="captions" srclang="en" label="English" src={imageUrl(captions)} {@attach follow} />
						{/key}
					{/if}
				</video>
			{/if}

			<div class="pointer-events-none absolute top-0 left-0 flex max-w-full flex-col items-start">
				{#if name}
					<p class="bg-background px-2.5 py-1.5 font-display text-base font-bold text-brand-orange uppercase sm:py-2.5 sm:text-xl sm:leading-tight">
						{name}
					</p>
				{/if}
				{#each (caption ?? '').split('\n').filter(Boolean) as line, i (i)}
					<p class="-mt-px bg-background px-2.5 pb-1.5 font-sans text-xs leading-tight sm:text-base sm:leading-tight">{line}</p>
				{/each}
			</div>

			{#if said.length}
				<p
					class="said pointer-events-none absolute bottom-[3.6%] left-1/2 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 bg-scrolly-caption text-center font-sans font-semibold text-balance text-background"
				>
					{#each said as { text, bold }, i (i)}<span class={bold ? 'text-scrolly-spoken' : ''}>{text}</span>{/each}
				</p>
			{/if}

			{#if src}
				<!-- The whole picture is the button; the bar over it only shows what it does. -->
				<button
					type="button"
					class="absolute inset-0 cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-brand-orange focus-visible:ring-inset"
					aria-label={paused ? 'Play video' : 'Pause video'}
					onclick={toggle}
				></button>
				<div
					class="controls pointer-events-none absolute inset-x-0 bottom-0 flex h-10 items-center gap-3 bg-scrolly-caption px-3 text-background"
				>
					{#if paused}
						<PlayIcon class="size-5 shrink-0 fill-current" aria-hidden="true" />
					{:else}
						<PauseIcon class="size-5 shrink-0 fill-current" aria-hidden="true" />
					{/if}
					<input
						type="range"
						class="pointer-events-auto h-full min-w-0 flex-1 cursor-pointer accent-brand-orange"
						aria-label="Position in the video"
						aria-valuetext="{clock(time)} of {clock(duration || 0)}"
						min="0"
						max={duration || 0}
						step="0.5"
						bind:value={time}
					/>
					<span class="shrink-0 font-sans text-xs tabular-nums">{clock(time)} / {clock(duration || 0)}</span>
				</div>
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
	/* Sized with the video, and never too small to read on a phone. */
	.said {
		padding: 0.4em 0.55em;
		font-size: max(0.8125rem, 2.05cqw);
		line-height: 1.2;
	}
	.controls {
		opacity: 0;
	}
	.said,
	.controls {
		transition:
			opacity 0.2s,
			margin 0.2s;
	}
	/* The controls show, and the captions make room for them. */
	.picture:is([data-open], :has(:focus-visible)) {
		.controls {
			opacity: 1;
		}
		.said {
			margin-bottom: 2.5rem;
		}
	}
	/* Not on a touch screen, where a tap would leave them showing. */
	@media (hover: hover) {
		.picture:hover .controls {
			opacity: 1;
		}
		.picture:hover .said {
			margin-bottom: 2.5rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.said,
		.controls {
			transition: none;
		}
	}
</style>
