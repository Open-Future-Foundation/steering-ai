<script lang="ts">
	import type { GigafactoriesView } from '$lib/content';
	import { cn } from '$lib/utils.js';
	import { BLEED, CENTRE, DESIGN, LIT, NEIGHBOURS, PHONE_WIDTH, type Place } from './layout';

	/**
	 * The factories, in the layers the Figma drawings are made of. Changing
	 * `view` moves them: up into the skyline, closer to the middle one as its
	 * windows light, its front sliding away to show three rooms, its doors
	 * closing. The words in the rooms are text, so editors can change them.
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
	/** The rooms' names, where the design has them: from the top floor down. */
	const ROOMS = [
		{ top: 239.75, width: 446 },
		{ top: 447.75, width: 477 },
		{ top: 660.75, width: 327 }
	];
</script>

<div class="absolute inset-0" bind:clientWidth={width}>
	<div class={cn('dots absolute inset-0', MOVE, standing && 'opacity-10')}></div>

	<div
		class="absolute bottom-0 left-1/2 origin-bottom transition-transform duration-500 ease-out motion-reduce:transition-none"
		style:width="{DESIGN.width}px"
		style:height="{DESIGN.height}px"
		style:transform="translateX(-50%) scale({scale}) translateY({standing ? 0 : 450}px)"
	>
		{#snippet neighbour(name: keyof typeof NEIGHBOURS)}
			<img src={src(`${name}.svg`)} alt="" class={cn('layer', MOVE)} style:transform="{place(NEIGHBOURS[name][at])} translate(-{BLEED}px, -{BLEED}px)" />
		{/snippet}

		{@render neighbour('factory-4')}
		{@render neighbour('factory-5')}
		{@render neighbour('factory-6')}
		{@render neighbour('factory-7')}
		{@render neighbour('factory-1')}

		<div class={cn('layer', MOVE)} style:transform={place(CENTRE[at])}>
			<img src={src('shell.svg')} alt="" class="layer" />

			<div class="layer interior" aria-hidden={view !== 'rooms'}>
				<img src={src('rooms.svg')} alt="" class="layer" />
				<img src={src('door-left.png')} alt="" class={cn('door left-0', view !== 'closed' && '-translate-x-full')} />
				<img src={src('door-right.png')} alt="" class={cn('door right-0', view !== 'closed' && 'translate-x-full')} />
			</div>
			{#each rooms.slice(0, ROOMS.length) as name, i (i)}
				<p
					class={cn('room font-display font-bold', MOVE, view !== 'rooms' && 'opacity-0')}
					style:top="{ROOMS[i].top}px"
					style:width="{ROOMS[i].width}px"
					data-field="rooms"
				>
					{name}
				</p>
			{/each}

			<!-- The front: it slides down until its top ledge is the ground floor's. Drawn at the size of the lit view. -->
			<div class={cn('layer front', MOVE)} style:transform="translateY({open ? 635.5 : 0}px) scale(1.25)">
				<div class="layer wall"></div>
				<img src={src('windows-far.svg')} alt="" class="layer" style:transform="translate(7px, 154px) scale(2)" />
				<img src={src('windows.svg')} alt="" class={cn('layer', MOVE, view === 'skyline' && 'opacity-0')} />
				{#each LIT as { column, floor, payer }, i (i)}
					<img
						src={src(`window-${payer}.svg`)}
						alt=""
						class={cn('layer transition-opacity duration-300 motion-reduce:transition-none', view !== 'windows' && !open && 'opacity-0')}
						style:left="{12.5 + 46.4 * column}px"
						style:top="{153.5 + 102 * floor}px"
						style:transition-delay={view === 'windows' ? `${400 + i * 20}ms` : '0ms'}
					/>
				{/each}
				<img src={src('beams.svg')} alt="" class="layer" />
			</div>
		</div>

		{@render neighbour('factory-3')}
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
	/* Behind the windows, so the rooms never show between them. */
	.wall {
		top: 134px;
		left: 7px;
		width: 940px;
		height: 520px;
		background: #e5e5e5;
		border-inline: 2px solid var(--color-foreground);
	}
	/* The opening the doors run across. */
	.interior {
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
		transition: translate 1s var(--ease-out);
	}
	.room {
		left: 77.875px;
		font-size: 48px;
		line-height: 58px;
	}
	@media (prefers-reduced-motion: reduce) {
		.door {
			transition: none;
		}
	}
</style>
