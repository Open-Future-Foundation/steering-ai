<script lang="ts">
	import { cubicOut } from 'svelte/easing';
	import { MediaQuery } from 'svelte/reactivity';
	import { Tween } from 'svelte/motion';
	import type { TimelineStory, TimelineView } from '$lib/content';
	import { formatMonth } from '$lib/content';
	import { cn } from '$lib/utils.js';
	import Dots from '../Dots.svelte';
	import { dated, isDrawn, isLarge, layout, span } from './layout';

	/**
	 * Two timelines, drawn from their events. The name of each comes first,
	 * then its line. A thick line runs along that to its last event as time
	 * passes, and each event appears when it gets there. Changing `view` moves
	 * the timelines: the first is large, then makes room for the second, and
	 * at the end both stand small under each other. What industry asked
	 * for is above a line and grey, what the EU did below it and orange.
	 */
	let {
		view,
		progress,
		leaving,
		timelines = [],
		legend
	}: Omit<TimelineStory, 'steps'> & {
		view: TimelineView;
		/** How far the thick line has got: 1 at the first event, 2 at the last. */
		progress: number;
		/** Whether the step's card is about to leave the screen. */
		leaving: boolean;
	} = $props();

	let width = $state(0);
	let height = $state(0);

	const pair = $derived(timelines.slice(0, 2));
	const months = $derived(span(pair));
	const place = $derived(layout(width, height, months.count));
	const standing = $derived(view !== 'dots');

	/** The month each timeline has got to, in months from the first one's. Lines start a little before it. */
	const target = (timeline: number) => {
		const start = (place.start - place.at(0)) / (place.at(1) - place.at(0)) || -1;
		const events = dated(pair[timeline]).map(months.index);
		if (!events.length || !isDrawn(timeline, view)) return start;
		const [first, last] = [events[0], events[events.length - 1]];
		const got = view === (timeline === 0 ? 'first' : 'second') ? progress : 2;
		return got <= 1 ? start + (first - start) * got : first + (last - first) * (got - 1);
	};
	const still = new MediaQuery('prefers-reduced-motion: reduce');
	/** Follows the scrolling smoothly, as a mouse wheel moves the page in jumps. */
	const smooth = { duration: () => (still.current ? 0 : 300), easing: cubicOut };
	const now = [Tween.of(() => target(0), smooth), Tween.of(() => target(1), smooth)];
	const covered = (timeline: number) =>
		Math.min(1, Math.max(0, (place.at(now[timeline].current) - place.start) / (place.end - place.start)));

	const named = (timeline: number) =>
		isDrawn(timeline, view) || (leaving && view === (timeline === 0 ? 'dots' : 'next'));

	/** Left and top of a point, whichever way the timelines run. */
	const point = (along: number, across: number) => (place.down ? [across, along] : [along, across]);

	/** Shows the line as far as time has got, and nothing before it starts. */
	const passedClip = (timeline: number) => {
		const part = covered(timeline);
		const rest = part ? `${(1 - part) * 100}%` : 'calc(100% + 10px)';
		return place.down ? `inset(-10px -10px ${rest} -10px)` : `inset(-10px ${rest} -10px -10px)`;
	};

	/** The line and its months, from where the line starts. */
	const line = $derived.by(() => {
		const { down, start, end, at } = place;
		const ticks = Array.from({ length: months.count }, (_, i) => at(i) - start);
		return down
			? `M0 0V${end - start}` + ticks.map((t) => `M-6 ${t}H6`).join('')
			: `M0 0H${end - start}` + ticks.map((t) => `M${t} -6V6`).join('');
	});

	const FILL = { industry: 'bg-brand-muted/35', eu: 'bg-brand-orange/35' };
</script>

<div class="absolute inset-0" bind:clientWidth={width} bind:clientHeight={height}>
	<Dots faint={named(0)} />

	{#each pair as timeline, t (t)}
		{@const large = isLarge(t, view)}
		{@const drawn = isDrawn(t, view)}
		{@const across = place.across(t, view)}
		<div
			class="timeline"
			style:translate="{point(0, across).map((n) => `${n}px`).join(' ')}"
			data-field="timelines.{t}"
		>
			<p
				class={cn(
					'label absolute font-sans leading-tight font-bold',
					place.down ? 'flex w-24 items-end justify-center text-center text-sm' : 'text-right text-base',
					!named(t) && 'opacity-0'
				)}
				style:left="{place.down ? Math.max(8 - across, -48) : 0}px"
				style:top={place.down ? `${place.start - 48}px` : '0'}
				style:height={place.down ? '40px' : undefined}
				style:width={place.down ? undefined : `${Math.max(90, place.start * 0.9)}px`}
			>
				<span class={place.down ? undefined : 'ml-auto block max-w-35'}>{timeline.label}</span>
			</p>

			<!-- Drawn twice: the time ahead is fainter, and the time that has passed is over it. -->
			{#each ['ahead', 'passed'] as part (part)}
				<svg
					class={cn('line', part, place.down && 'down', !drawn && 'undrawn')}
					style:left="{point(place.start, 0)[0]}px"
					style:top="{point(place.start, 0)[1]}px"
					style:clip-path={part === 'passed' ? passedClip(t) : undefined}
					width={place.down ? 1 : place.end - place.start}
					height={place.down ? place.end - place.start : 1}
					aria-hidden="true"
				>
					<path d={line} stroke="currentColor" stroke-width="2" />
				</svg>
			{/each}
			<div
				class={cn('time', place.down && 'down', !large && 'thin')}
				style:left="{point(place.start, 0)[0]}px"
				style:top="{point(place.start, 0)[1]}px"
				style:width={place.down ? '4px' : `${place.end - place.start}px`}
				style:height={place.down ? `${place.end - place.start}px` : '4px'}
			>
				<div style:scale={place.down ? `1 ${covered(t)}` : `${covered(t)} 1`}></div>
			</div>

			<ol>
				{#each dated(timeline) as event, i (i)}
					{@const month = months.index(event)}
					{@const before = event.by === 'industry'}
					{@const reached = now[t].current >= month - 0.001}
					{@const told = large && reached}
					{@const [left, top] = point(place.at(month), 0)}
					{@const text = place.text(t, month, before)}
					{@const [textLeft, textTop] = point(text.along, text.across)}
					<li>
						<span
							class={cn('stem', told ? 'told' : place.down ? 'flat-down' : 'flat')}
							style:left="{left}px"
							style:top="{top}px"
							style:width={place.down ? `${place.stem(t, before)}px` : '2px'}
							style:height={place.down ? '2px' : `${place.stem(t, before)}px`}
							style:translate={place.down ? `${before ? '-100%' : '0'} -50%` : `-50% ${before ? '-100%' : '0'}`}
							style:transform-origin={place.down ? (before ? 'right' : 'left') : before ? 'bottom' : 'top'}
						></span>
						<span
							class={cn('circle', told && 'told', FILL[event.by] ?? FILL.eu)}
							style:left="{left}px"
							style:top="{top}px"
							style:width="{place.circle.large}px"
							style:scale={reached ? (large ? 1 : place.circle.small / place.circle.large) : 0}
						></span>
						<div
							class={cn(
								'text absolute flex flex-col gap-1.5 leading-tight',
								place.down && before && 'text-right',
								told ? 'told' : 'opacity-0'
							)}
							style:left="{textLeft}px"
							style:top="{textTop}px"
							style:width="{text.width}px"
							style:translate={text.shift}
						>
							<time class={cn('font-display font-bold', place.compact ? 'text-sm leading-tight' : place.down ? 'text-base leading-tight whitespace-nowrap' : 'text-xl leading-tight')} datetime={event.date.slice(0, 7)}>
								{formatMonth(event.date)}
							</time>
							<p class={cn('font-sans', place.compact ? 'text-xs leading-tight' : place.down ? 'text-sm leading-tight' : 'text-base leading-tight')}>{event.text}</p>
						</div>
					</li>
				{/each}
			</ol>
		</div>
	{/each}

	<div
		class={cn(
			'text absolute flex bg-background font-sans leading-tight',
			place.down
				? 'inset-x-0 top-0 flex-wrap gap-x-4 gap-y-1.5 px-4 py-3 text-sm'
				: 'top-5 right-[5%] flex-col gap-3 p-5 text-base',
			!standing && 'opacity-0'
		)}
		data-field="legend"
	>
		<p class={cn('font-bold', place.down && 'w-full')}>{legend?.title}</p>
		{#each ['industry', 'eu'] as const as by (by)}
			<p class="flex items-center gap-1.5">
				<span class={cn('size-5 shrink-0', FILL[by])}></span>
				{legend?.[by]}
			</p>
		{/each}
	</div>
</div>

<style>
	.timeline,
	.line,
	.time,
	.stem,
	.circle {
		position: absolute;
	}
	.timeline {
		top: 0;
		left: 0;
		transition: translate 0.8s var(--ease-out);
	}
	.label {
		transition:
			opacity 0.5s var(--ease-out),
			left 0.8s var(--ease-out);
	}
	.label:not(.flex) {
		translate: 0 -50%;
	}
	/* The clip leaves room for the months' marks on all sides. A line waits a moment for its name. */
	.line {
		overflow: visible;
		clip-path: inset(-10px);
		transition: clip-path 0.8s var(--ease-out) 0.3s;
	}
	.ahead {
		opacity: 0.5;
	}
	.passed {
		transition: none;
	}
	.undrawn {
		clip-path: inset(-10px 100% -10px -10px);
		transition-delay: 0s;
	}
	.down {
		clip-path: inset(-10px);
	}
	.down.undrawn {
		clip-path: inset(-10px -10px 100% -10px);
	}
	/* The time that has passed. Once it all has, it is no thicker than the line. */
	.time {
		translate: 0 -50%;
		transition: scale 0.8s var(--ease-out);
		div {
			height: 100%;
			background: var(--color-foreground);
			transform-origin: 0 0;
		}
		&.thin {
			scale: 1 0.5;
		}
		&.down {
			clip-path: none;
			translate: -50% 0;
		}
		&.down.thin {
			scale: 0.5 1;
		}
	}
	.stem {
		background: var(--color-foreground);
		transition: scale 0.5s var(--ease-out);
	}
	.flat {
		scale: 1 0;
	}
	.flat-down {
		scale: 0 1;
	}
	.circle {
		aspect-ratio: 1;
		border-radius: 50%;
		translate: -50% -50%;
		transition: scale 0.5s var(--ease-out);
	}
	.text {
		transition: opacity 0.5s var(--ease-out);
	}
	/* An event appears in turn: its circle pops in, its stem grows out of that, then come its words. */
	.circle.told {
		transition: scale 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.stem.told {
		transition-delay: 0.15s;
	}
	.text.told {
		transition-delay: 0.3s;
	}
	@media (prefers-reduced-motion: reduce) {
		.timeline,
		.label,
		.line,
		.time,
		.stem,
		.circle,
		.circle.told,
		.text {
			transition: none;
		}
	}
</style>
