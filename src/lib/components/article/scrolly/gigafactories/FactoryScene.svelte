<script lang="ts">
	import type { GigafactoriesView } from '$lib/content';
	import { cn } from '$lib/utils.js';
	import { BLEED, CENTRE, DESIGN, LIT, NEIGHBOURS, PHONE_WIDTH, type Place } from './layout';

	/**
	 * The factories, in the layers the Figma drawings are made of. Changing
	 * `view` moves them: up into the skyline, the front row faster than the back, closer to the middle one as its
	 * windows light, its front sliding away to show three rooms, a
	 * shutter rising over each and the doors closing on them. The words in the rooms are text, so editors can change them.
	 */
	let { view, rooms = [] }: { view: GigafactoriesView; rooms?: string[] } = $props();

	const art = import.meta.glob<string>('$lib/assets/scrolly/gigafactories/*', {
		eager: true,
		query: '?url',
		import: 'default'
	});
	const src = (file: string) => art[`/src/lib/assets/scrolly/gigafactories/${file}`];

	let width = $state(0);
	const PHONE = 640;
	/** The design's width fills the screen; on a phone, the part of it that matters does. */
	const scale = $derived((width || DESIGN.width) / (width && width < PHONE ? PHONE_WIDTH[view] : DESIGN.width));

	const standing = $derived(view !== 'dots');
	/** Before they rise, the factories wait below the screen in their skyline places. */
	const at = $derived(view === 'dots' ? 'skyline' : view);
	const open = $derived(view === 'rooms' || view === 'closed');
	const place = ([x, y, s]: Place) => `translate(${x}px, ${y}px) scale(${s})`;

	const MOVE = 'transition duration-500 ease-out motion-reduce:transition-none';
	/** When each side's windows slide up, all of a side's together: once the factory is close, the EU's first. */
	const RISES = { eu: '0.4s', 'member-states': '0.8s' };
	/** The rooms from the top floor down: where each starts, and where the design has its name. */
	const ROOMS = [
		{ top: 0, name: 57, width: 446 },
		{ top: 210, name: 265, width: 477 },
		{ top: 420, name: 478, width: 327 }
	];
</script>

<div class="absolute inset-0" bind:clientWidth={width}>
	<div class={cn('dots absolute inset-0', MOVE, standing && 'opacity-10')}></div>

	<div
		class="absolute bottom-0 left-1/2 origin-bottom transition-transform duration-500 ease-out motion-reduce:transition-none"
		style:width="{DESIGN.width}px"
		style:height="{DESIGN.height}px"
		style:transform="translateX(-50%) scale({scale})"
	>
		{#snippet neighbour(name: keyof typeof NEIGHBOURS, row: 'front' | 'back')}
			<img src={src(`${name}.svg`)} alt="" class={cn('layer factory', row, !standing && 'waiting')} style:transform="{place(NEIGHBOURS[name][at])} translate(-{BLEED}px, -{BLEED}px)" />
		{/snippet}

		{@render neighbour('factory-4', 'back')}
		{@render neighbour('factory-5', 'back')}
		{@render neighbour('factory-6', 'back')}
		{@render neighbour('factory-7', 'back')}
		{@render neighbour('factory-1', 'front')}

		<div class={cn('layer factory', !standing && 'waiting')} style:transform={place(CENTRE[at])}>
			<img src={src('shell.svg')} alt="" class="layer" />

			<div class="layer interior">
				<img src={src('rooms.svg')} alt="" class="layer" />
				{#each rooms.slice(0, ROOMS.length) as name, i (i)}
					<p
						class={cn('room font-display font-bold', MOVE, !open && 'opacity-0')}
						style:top="{ROOMS[i].name}px"
						style:width="{ROOMS[i].width}px"
						data-field="rooms"
					>
						{name}
					</p>
				{/each}
				{#each ROOMS as { top }, i (top)}
					<div class="layer level" style:top="{top}px" style:--floor={i}>
						<img src={src('shutter.svg')} alt="" class={cn('layer shutter', view === 'closed' && 'up')} />
					</div>
				{/each}
				<img src={src('door-left.png')} alt="" class={cn('door left-0', view === 'closed' ? 'shut' : '-translate-x-full')} />
				<img src={src('door-right.png')} alt="" class={cn('door right-0', view === 'closed' ? 'shut' : 'translate-x-full')} />
			</div>

			<!-- The front: it slides down until its top ledge is the ground floor's. Drawn at the size of the lit view. -->
			<div class={cn('layer front', MOVE)} style:transform="translateY({open ? 635.5 : 0}px) scale(1.25)">
				<div class="layer wall"></div>
				<img src={src('windows-far.svg')} alt="" class="layer" style:transform="translate(7px, 154px) scale(2)" />
				<img src={src('windows.svg')} alt="" class={cn('layer', MOVE, view === 'skyline' && 'opacity-0')} />
				{#each LIT as { column, floor, payer }, i (i)}
					<!-- One drawing in two parts: the colour slides up to the raised blind, which is already there. -->
					<div class="layer window" style:left="{12.5 + 46.4 * column}px" style:top="{153.5 + 102 * floor}px">
						<img
							src={src(`window-${payer}.svg`)}
							alt=""
							class={cn('layer colour', view !== 'windows' && !open && 'down')}
							style:transition-delay={view === 'windows' ? RISES[payer] : '0s'}
						/>
						<img src={src(`window-${payer}.svg`)} alt="" class={cn('layer blind', MOVE, view === 'skyline' && 'opacity-0')} />
					</div>
				{/each}
				<img src={src('beams.svg')} alt="" class="layer" />
			</div>
		</div>

		{@render neighbour('factory-3', 'front')}
	</div>
</div>

<style>
	/* The design's dots: 4 pixels across, 17 apart. */
	.dots {
		background: radial-gradient(circle, var(--color-foreground) 2px, transparent 2.5px) center / 17px 17px;
	}
	.layer,
	.door,
	.room {
		position: absolute;
		max-width: none;
	}
	.layer {
		top: 0;
		left: 0;
		transform-origin: 0 0;
	}
	/* `transform` is a factory's place in the view, `translate` its rise from below the screen. */
	.factory {
		transition:
			transform 0.5s var(--ease-out),
			translate 0.8s var(--ease-out);
	}
	/*
		Both rows set off together. The back one is further away, so it rises slower.
		They leave at one pace: the front hides where the back row's drawings end.
	*/
	.back:not(.waiting) {
		transition-duration: 0.5s, 1.6s;
	}
	.waiting {
		translate: 0 450px;
	}
	/* Behind the windows, so the rooms never show between them. */
	.wall {
		top: 134px;
		left: 7px;
		width: 940px;
		height: 520px;
		background: #e5e5e5;
		border-inline: 2px solid var(--color-foreground);
	}
	/* One window's frame, which hides its colour until that slides up into it. The blind ends 16.23 pixels down. */
	.window {
		width: 48px;
		height: 83px;
		overflow: hidden;
		.colour {
			clip-path: inset(16.23px 0 0);
			transition: translate 0.6s var(--ease-out);
		}
		.down {
			translate: 0 67px;
		}
		.blind {
			clip-path: inset(0 0 calc(100% - 17.23px));
		}
	}
	/* The opening the doors run across. */
	.interior {
		/* Between one floor's shutter and the next. */
		--stagger: 0.12s;
		top: 182.75px;
		left: 23.375px;
		width: 1146.625px;
		height: 621.25px;
		overflow: hidden;
	}
	.door {
		top: 0;
		width: 573.5px;
		height: 100%;
		transition: translate 0.8s var(--ease-out) calc(var(--wait, 0s)*0.8);
	}
	/*
		The shutters go up, from the top floor to the bottom one, and the doors
		close a moment after the last sets off. On the way back it all runs in
		reverse.
	*/
	.shut {
		--wait: calc(0.25s + 2 * var(--stagger));
	}
	/* One room, its outline included, so the shutter's own outline lands on it. */
	.level {
		width: 978.25px;
		height: 201.25px;
		overflow: hidden;
	}
	.shutter {
		translate: 0 100%;
		transition: translate 0.5s var(--ease-out) var(--wait, calc(0.5s + (2 - var(--floor)) * var(--stagger)));
	}
	.up {
		--wait: calc(var(--floor) * var(--stagger));
		translate: 0 0;
	}
	.room {
		left: 54.5px;
		font-size: 48px;
		line-height: 58px;
	}
	@media (prefers-reduced-motion: reduce) {
		.factory,
		.window .colour,
		.shutter,
		.door {
			transition: none;
		}
	}
</style>
