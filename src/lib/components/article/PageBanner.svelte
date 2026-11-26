<script lang="ts">
	/**
	 * A page's title on a strip of pattern tiles, as designed for the About
	 * page: broken grey hatching, dots, dense and wide black hatching and small
	 * black squares on a white ground, the title in a black box with an orange
	 * offset. It runs edge to edge and scales as one picture, so tiles, squares
	 * and patterns stay where the design puts them at any width: on a wide
	 * screen the 1440-wide layout, on a phone the 430-wide one. Every measure
	 * is in the design's pixels (--u, one of them at the current width).
	 */
	import hatch from '$lib/assets/images/banner-hatch.png';

	let { title }: { title: string } = $props();

	type Tile = { x: number; w: number; row: 0 | 1; kind: 'broken' | 'dots' | 'dense' | 'wide' | 'grey' };
	const ROWS = [
		{ top: 0, h: 124 },
		{ top: 124, h: 126 }
	];
	type Square = { x: number; y: number };

	const WIDE: { tiles: Tile[]; squares: Square[] } = {
		tiles: [
			{ x: 0, w: 125, row: 0, kind: 'broken' },
			{ x: 249, w: 800, row: 0, kind: 'dots' },
			{ x: 1309, w: 131, row: 0, kind: 'wide' },
			{ x: 125, w: 249, row: 1, kind: 'dense' },
			{ x: 374, w: 449, row: 1, kind: 'wide' },
			{ x: 1049, w: 130, row: 1, kind: 'broken' },
			{ x: 1179, w: 130, row: 1, kind: 'broken' },
			{ x: 1309, w: 131, row: 1, kind: 'grey' }
		],
		squares: [
			{ x: 0, y: 0 },
			{ x: 354, y: 124 },
			{ x: 1309, y: 104 },
			{ x: 1029, y: 230 }
		]
	};
	const NARROW: { tiles: Tile[]; squares: Square[] } = {
		tiles: [
			{ x: 0, w: 125, row: 0, kind: 'broken' },
			{ x: 295, w: 135, row: 0, kind: 'dots' },
			{ x: 125, w: 125, row: 1, kind: 'dense' },
			{ x: 250, w: 180, row: 1, kind: 'wide' }
		],
		squares: [
			{ x: 125, y: 0 },
			{ x: 410, y: 230 }
		]
	};
</script>

{#snippet strip(layout: typeof WIDE, across: number, className: string)}
	<div class="strip {className}" aria-hidden="true">
		{#each layout.tiles as t, i (i)}
			<div
				class="tile {t.kind}"
				style:left="{(t.x / across) * 100}%"
				style:width="{(t.w / across) * 100}%"
				style:top="{(ROWS[t.row].top / 250) * 100}%"
				style:height="{(ROWS[t.row].h / 250) * 100}%"
			></div>
		{/each}
		{#each layout.squares as s, i (i)}
			<div class="square" style:left="{(s.x / across) * 100}%" style:top="{(s.y / 250) * 100}%"></div>
		{/each}
	</div>
{/snippet}

<div class="banner" style:--hatch="url({hatch})">
	{@render strip(WIDE, 1440, 'wide-layout')}
	{@render strip(NARROW, 430, 'narrow-layout')}
	<h1 class="title font-display font-bold">{title}</h1>
</div>

<style>
	.banner {
		position: relative;
		overflow: hidden;
		container-type: inline-size;
		aspect-ratio: 1440 / 250;
		background: var(--color-background);
	}
	.strip {
		position: absolute;
		inset: 0;
		--u: calc(100cqw / 1440);
	}
	.narrow-layout {
		display: none;
		--u: calc(100cqw / 430);
	}
	@media (width < 40rem) {
		.banner {
			aspect-ratio: 430 / 250;
		}
		.wide-layout {
			display: none;
		}
		.narrow-layout {
			display: block;
		}
	}
	.tile {
		position: absolute;
	}
	/* Broken hatching, rising to the right: the design's own tile, as a mask, so it takes the text colour. */
	.broken {
		background: var(--color-foreground);
		mask: var(--hatch) calc(-4 * var(--u)) calc(-8 * var(--u)) / calc(140 * var(--u)) calc(136 * var(--u))
			no-repeat;
	}
	.dots {
		background: radial-gradient(circle, var(--color-foreground) calc(1.25 * var(--u)), transparent calc(1.75 * var(--u)))
			0 0 / calc(14 * var(--u)) calc(14 * var(--u));
	}
	.dense {
		background: repeating-linear-gradient(
			-45deg,
			var(--color-foreground) 0 calc(1.25 * var(--u)),
			transparent calc(1.25 * var(--u)) calc(5.5 * var(--u))
		);
	}
	.wide {
		background: repeating-linear-gradient(
			-45deg,
			var(--color-foreground) 0 calc(3 * var(--u)),
			transparent calc(3 * var(--u)) calc(16 * var(--u))
		);
	}
	.grey {
		background: color-mix(in oklab, var(--color-foreground) 8%, transparent);
	}
	.square {
		position: absolute;
		width: calc(20 * var(--u));
		height: calc(20 * var(--u));
		background: var(--color-foreground);
	}
	.title {
		position: absolute;
		top: 50%;
		left: 50%;
		translate: -50% -50%;
		/* The design's 40px title, 16px and 12px padding and 6px offset, growing with the strip past 1440 wide. */
		--t: max(1px, calc(100cqw / 1440));
		padding: calc(16 * var(--t)) calc(12 * var(--t));
		white-space: nowrap;
		font-size: calc(40 * var(--t));
		line-height: 1.15;
		background: var(--color-foreground);
		color: var(--color-background);
		box-shadow: calc(6 * var(--t)) calc(6 * var(--t)) 0 var(--color-brand-orange);
	}
	/* Between a phone and the design's width the strip is shorter: a smaller box. */
	@media (width < 64rem) {
		.title {
			padding: 0.5rem 0.75rem;
			font-size: 1.875rem;
			box-shadow: 0.375rem 0.375rem 0 var(--color-brand-orange);
		}
	}
	@media (width < 40rem) {
		.title {
			left: 17%;
			translate: 0 -50%;
		}
	}
</style>
