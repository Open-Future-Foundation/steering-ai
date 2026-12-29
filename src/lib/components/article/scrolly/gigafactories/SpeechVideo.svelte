<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import PauseIcon from '@lucide/svelte/icons/pause';
	import PlayIcon from '@lucide/svelte/icons/play';
	import SoundIcon from '@lucide/svelte/icons/volume-2';
	import MutedIcon from '@lucide/svelte/icons/volume-x';
	import { imageUrl } from '$lib/content';
	import { cn } from '$lib/utils.js';

	/**
	 * A speech in a hatched frame, with who is speaking at the top and what is
	 * said at the foot. It plays while its step is on screen, muted until the
	 * reader turns the sound on, as browsers start no video that can be heard.
	 * So its captions always show: they come from a WebVTT file and are drawn
	 * here, as the browser's own cannot take the design's style. A click or tap
	 * pauses it. Its controls show for a moment as it arrives, to tell that the
	 * sound is off, then under the pointer, for the keyboard, and while it is
	 * paused. For a reader who asks for less motion it waits to be started.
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
	let muted = $state(true);
	/** The first seconds on screen, when the controls show by themselves. */
	let arriving = $state(false);

	$effect(() => {
		if (!active || !untrack(() => muted)) return;
		arriving = true;
		const timer = setTimeout(() => (arriving = false), 5000);
		return () => {
			clearTimeout(timer);
			arriving = false;
		};
	});

	const play = async (): Promise<void> => {
		try {
			await player?.play();
		} catch (error) {
			// Scrolling away before it has started also ends up here, and is no refusal.
			if ((error as DOMException).name !== 'NotAllowedError') return;
			if (muted) {
				held = true;
				return;
			}
			// Some browsers start it again only without its sound.
			muted = true;
			await tick();
			if (active) await play();
		}
	};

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

	/** Asking for the sound is asking to hear it, so it also starts a video that waits. */
	const toggleSound = () => {
		muted = !muted;
		if (!muted && paused) toggle();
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
			data-open={arriving || (paused && (held || still.current)) ? '' : undefined}
		>
			{#if src}
				<!--
					Only the start of the file is fetched until it plays. `muted` is bound, not
					passed: passed, a change to it also writes `src` again, whose address the
					built page spells differently, and the video starts over. The check for
					captions does not see into the `if` below.
				-->
				<!-- svelte-ignore a11y_media_has_caption -->
				<video
					bind:this={player}
					bind:paused
					bind:currentTime={time}
					bind:duration
					bind:muted
					{src}
					class="size-full object-cover"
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
						class="h-full min-w-0 flex-1 cursor-pointer accent-brand-orange"
						aria-label="Position in the video"
						aria-valuetext="{clock(time)} of {clock(duration || 0)}"
						min="0"
						max={duration || 0}
						step="0.5"
						bind:value={time}
					/>
					<span class="shrink-0 font-sans text-xs tabular-nums">{clock(time)} / {clock(duration || 0)}</span>
					<button
						type="button"
						role="switch"
						aria-checked={!muted}
						class={cn(
							'flex h-full min-w-22 shrink-0 cursor-pointer items-center gap-1.5 border-l border-background/25 pl-3 font-sans text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand-orange',
							muted && 'text-scrolly-spoken'
						)}
						onclick={toggleSound}
					>
						{#if muted}
							<MutedIcon class="size-5 shrink-0" aria-hidden="true" />
						{:else}
							<SoundIcon class="size-5 shrink-0" aria-hidden="true" />
						{/if}
						<!-- A screen reader hears the state from the switch itself. -->
						<span>Sound <span aria-hidden="true">{muted ? 'off' : 'on'}</span></span>
					</button>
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
	/* Unseen, they let a tap through to the picture. */
	.controls {
		opacity: 0;
		> :is(input, button) {
			pointer-events: none;
		}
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
			> :is(input, button) {
				pointer-events: auto;
			}
		}
		.said {
			margin-bottom: 2.5rem;
		}
	}
	/* Not on a touch screen, where a tap would leave them showing. */
	@media (hover: hover) {
		.picture:hover .controls {
			opacity: 1;
			> :is(input, button) {
				pointer-events: auto;
			}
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
