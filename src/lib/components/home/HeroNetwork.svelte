<script lang="ts">
	import { onMount } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { categories, categoryById } from '$lib/graph/graph-view.svelte.js';
	import { rulesLayout, type MapLink, type MapNode } from '$lib/graph/layout';
	import { moneyOf } from '$lib/graph/map-rules';
	import { CATEGORY_INK, TIER_STYLE, headlineCaption, isHollow, isPast, linkWidth } from '$lib/graph/marks';
	import ArrowButton from './ArrowButton.svelte';

	/**
	 * The homepage's opening: every entity on the map, placed as on the map,
	 * as the same grey dot with no lines, and a magnifying glass over them.
	 * Through the glass the same scene is larger and drawn as the map draws
	 * it: circles in their category's colour sized by money, with their rims,
	 * the relationships, names and money. The glass follows the pointer and settles back where it
	 * started when the pointer leaves; the headline and its button sit in the
	 * scene, so they magnify too. An entity under the pointer grows and takes
	 * its colour, and a click opens it on the map.
	 */
	let {
		headline,
		button
	}: { headline: string[]; button?: { label: string; href: string } } = $props();

	/** How much larger the scene is through the glass. */
	const ZOOM = 1.8;
	/** The lens as drawn in the design, in its own units: rim to rim, and the clear glass inside the rim. */
	const LENS_OUTER = 222.5;
	const LENS_GLASS = 164;
	/** The lens's tilt, its handle running down and to the left. */
	const LENS_TILT = 28.39;
	/** Where the glass rests, as a share of the hero: well left of centre, its handle running off the bottom. */
	const REST = { x: 0.224, y: 0.5 };
	/**
	 * A phone draws the hero as the mobile design does: taller than wide, the
	 * map in grey with its lines and no stripes, a bigger glass high on the
	 * left, and the headline set in stacked boxes across the foot.
	 */
	/** The `sm` breakpoint, so the drawing switches where the page's styles do. */
	const isPhone = new MediaQuery('max-width: 639.98px', false);
	const REST_PHONE = { x: 0.38, y: 0.27 };
	/** On a phone the glass's rim spans this share of the hero's width. */
	const LENS_PHONE = 0.36;
	/** On a phone the map is drawn this much closer, so its lines cross the whole hero. */
	const FIT_PHONE = 1.8;
	/** Dots in the quiet layer, and how close the pointer must come to wake one. */
	const DOT = 4.5;
	const DOT_HOVER = 8;
	const REACH = 14;
	const LABEL = 12;
	/** How quickly the glass catches the pointer: it closes about 63% of the gap every 75ms. */
	const FOLLOW_MS = 75;

	let width = $state(0);
	let height = $state(0);
	/** Set once the page has painted: the map's placement is solved then, for a wide hero or a phone's tall one. */
	let solved = $state(false);
	let hoveredId = $state<string | null>(null);
	const uid = $props.id();

	/**
	 * The glass centre, and where it is heading. Kept out of state: it moves
	 * every frame, so `place` writes it straight onto the layers.
	 */
	let lens = { x: 0, y: 0 };
	let target: { x: number; y: number } | null = null;
	let placed = false;
	let reduceMotion = false;
	/** Where the names were last laid out: they follow the glass in steps, not every frame. */
	let namesAt = $state({ x: 0, y: 0 });
	const NAMES_STEP = 24;

	/** The window onto the magnified scene, the scene inside it, and the drawn lens. */
	let windowEl = $state<HTMLDivElement>();
	let sceneEl = $state<HTMLDivElement>();
	let frameEl = $state<SVGSVGElement>();

	/**
	 * Put the glass at a point. The window moves with it, and the magnified
	 * scene inside moves the other way, so a point P in the scene lands at
	 * lens + (P - lens) * ZOOM, the same place a zoom about the lens would put it.
	 * The scale itself sits on a layer that never moves, so the scene is drawn
	 * sharp at its magnified size rather than stretched.
	 */
	function place(x: number, y: number) {
		if (!windowEl || !sceneEl || !frameEl) return;
		windowEl.style.transform = `translate(${x - glass}px, ${y - glass}px)`;
		sceneEl.style.transform = `translate(${glass - x * ZOOM}px, ${glass - y * ZOOM}px)`;
		frameEl.style.transform = `translate(${x - outer}px, ${y - outer}px)`;
	}

	/**
	 * Give the three layers their own surface while the glass moves, so moving
	 * them skips layout and paint, and drop it once the glass settles: a layer
	 * kept from the first paint can stay drawn at the wrong scale, and blur.
	 */
	function lift(moving: boolean) {
		for (const el of [windowEl, sceneEl, frameEl])
			if (el) el.style.willChange = moving ? 'transform' : '';
	}

	onMount(() => {
		reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const solve = () => (solved = true);
		const idle = window.requestIdleCallback?.(solve, { timeout: 600 });
		const timer = idle === undefined ? setTimeout(solve, 50) : undefined;
		return () => {
			if (idle !== undefined) window.cancelIdleCallback(idle);
			clearTimeout(timer);
		};
	});

	const phone = $derived(isPhone.current);
	const layout = $derived(solved ? rulesLayout(phone ? 'y' : 'x') : null);
	const rest = $derived.by(() => {
		const at = phone ? REST_PHONE : REST;
		return { x: width * at.x, y: height * at.y };
	});
	// The lens scales with the hero, and stays clear of the edges of a narrow one.
	const outer = $derived(
		phone
			? Math.min(240, width * LENS_PHONE)
			: Math.min(240, Math.max(96, Math.min(height * 0.385, width * 0.3)))
	);
	const glass = $derived((outer * LENS_GLASS) / LENS_OUTER);

	$effect(() => {
		if (!width || !height || !windowEl || !sceneEl || !frameEl) return;
		lens = { ...rest };
		namesAt = { ...rest };
		placed = true;
		place(rest.x, rest.y);
	});

	/**
	 * Fit the map to the middle of the hero, the bulk of it a little larger
	 * than the hero, so the outer rings run off the edges. The few entities
	 * far out on their own are left out of the fit, or they would shrink the
	 * rest into the middle and leave the glass resting over nothing.
	 */
	const FIT = 1.45;
	const FIT_SHARE = 0.9;
	/** On a wide hero, how far right the bulk of the map reaches: a share of the hero's width. */
	const SPREAD_EDGE = 0.97;
	const bulk = $derived.by(() => {
		if (!layout) return null;
		const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
		const mx = median(layout.nodes.map((n) => n.x));
		const my = median(layout.nodes.map((n) => n.y));
		const near = [...layout.nodes]
			.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))
			.slice(0, Math.ceil(layout.nodes.length * FIT_SHARE));
		return {
			minX: Math.min(...near.map((n) => n.x)),
			maxX: Math.max(...near.map((n) => n.x)),
			minY: Math.min(...near.map((n) => n.y)),
			maxY: Math.max(...near.map((n) => n.y))
		};
	});
	/** The middle of the funding circle: the programmes the money flows through. */
	const heart = $derived.by(() => {
		if (!layout) return null;
		const core = layout.nodes.filter((n) => layout.rules.programmes.has(n.id));
		if (!core.length) return null;
		return {
			x: core.reduce((sum, n) => sum + n.x, 0) / core.length,
			y: core.reduce((sum, n) => sum + n.y, 0) / core.length
		};
	});
	const view = $derived.by(() => {
		if (!bulk || !width || !height) return null;
		const bounds = bulk;
		const k =
			(phone ? FIT_PHONE : FIT) *
			Math.min(width / (bounds.maxX - bounds.minX), height / (bounds.maxY - bounds.minY));
		const cx = (bounds.minX + bounds.maxX) / 2;
		const cy = (bounds.minY + bounds.maxY) / 2;
		if (phone || !heart) return { k, kx: k, x: width / 2 - cx * k, y: height / 2 - cy * k };
		// On a wide hero the glass rests left of centre: the heart of the map, the
		// programmes in its funding circle, sits under it, so it opens on something.
		// The map is drawn wider than it is tall, so the rest of it reaches the
		// right-hand edge instead of leaving that side empty.
		const kx = Math.max(k, (width * SPREAD_EDGE - rest.x) / Math.max(1, bounds.maxX - heart.x));
		return { k, kx, x: rest.x - heart.x * kx, y: rest.y - heart.y * k };
	});

	/**
	 * Each entity on the hero: `r` its whole extent, `core` its circle and
	 * `ring` its announced money's dashed ring, as on the map (rule 14).
	 */
	type Dot = { node: MapNode; x: number; y: number; r: number; core: number; ring: number; committed: boolean };
	const dots = $derived.by((): Dot[] => {
		if (!layout || !view) return [];
		const least = 2.5 / ZOOM;
		return layout.nodes.map((node) => ({
			node,
			x: node.x * view.kx + view.x,
			y: node.y * view.k + view.y,
			r: Math.max(least, node.r * view.k),
			core: Math.max(least, node.core * view.k),
			ring: node.ring * view.k,
			committed: moneyOf(node).committed > 0
		}));
	});
	/** A light tint of a colour, as the map fills its circles. */
	const tint = (color: string | undefined, share: number) =>
		`color-mix(in srgb, ${color} ${share}%, var(--color-background))`;
	/** Lines through the glass as on the map's opening view: funding and structure in their colours, the rest in the background grey. */
	const lineLook = (link: MapLink) =>
		link.tier === 'pay'
			? { color: TIER_STYLE.pay.color, opacity: 0.7 }
			: link.tier === 'build'
				? { color: TIER_STYLE.build.color, opacity: 0.5 }
				: { color: '#8a8a8a', opacity: 0.3 };
	const dotById = $derived(new Map(dots.map((d) => [d.node.id, d])));

	/** Every relationship as an arc, bending clockwise from its source, as on the map. */
	const arcs = $derived.by(() => {
		if (!layout) return [];
		return layout.links.flatMap((link: MapLink) => {
			if (link.stamped) return [];
			const a = dotById.get(link.source.id);
			const b = dotById.get(link.target.id);
			if (!a || !b) return [];
			const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
			const R = d * 1.6;
			return [{ link, d: `M${a.x},${a.y}A${R},${R} 0 0 1 ${b.x},${b.y}` }];
		});
	});

	/**
	 * Names through the glass: the entities inside it, busiest first, each
	 * kept only if it clears the names already placed. Worked out in the
	 * magnified scene's own units, so they stay legible at any lens size.
	 */
	const named = $derived.by(() => {
		const reach = glass / ZOOM;
		const size = LABEL / ZOOM;
		const hot = (d: Dot) => Number(d.node.id === hoveredId);
		const inside = dots
			.filter((d) => Math.hypot(d.x - namesAt.x, d.y - namesAt.y) < reach + d.r)
			.sort((a, b) => hot(b) - hot(a) || b.node.degree - a.node.degree);
		const taken: { x0: number; x1: number; y0: number; y1: number }[] = [];
		const out: { dot: Dot; amount: string | null }[] = [];
		for (const dot of inside) {
			// As on the map, no price base under a name; it stays in the description.
			const { budget, announced } = dot.node;
			const amount = headlineCaption({
				budget: budget && { ...budget, priceBase: null },
				announced: announced && { ...announced, priceBase: null }
			});
			const half = (Math.max(dot.node.name.length, amount?.length ?? 0) * size * 0.56) / 2;
			const lines = amount ? 2 : 1;
			const box = {
				x0: dot.x - half,
				x1: dot.x + half,
				y0: dot.y - dot.r - size * (lines * 1.2 + 0.3),
				y1: dot.y - dot.r
			};
			const clash = taken.some((t) => box.x0 < t.x1 && box.x1 > t.x0 && box.y0 < t.y1 && box.y1 > t.y0);
			if (clash) continue;
			taken.push(box);
			out.push({ dot, amount });
		}
		return out;
	});

	let frame = 0;
	/** When the last step was drawn, so the glass moves by time, not by frames. */
	let last = 0;
	function follow(now: number) {
		frame = 0;
		if (!target) return;
		const dt = last ? Math.min(64, now - last) : 16.7;
		last = now;
		const ease = reduceMotion ? 1 : 1 - Math.exp(-dt / FOLLOW_MS);
		const x = lens.x + (target.x - lens.x) * ease;
		const y = lens.y + (target.y - lens.y) * ease;
		const settled = Math.hypot(target.x - x, target.y - y) < 0.5;
		lens = settled ? { ...target } : { x, y };
		place(lens.x, lens.y);
		if (settled || Math.hypot(lens.x - namesAt.x, lens.y - namesAt.y) > NAMES_STEP)
			namesAt = { ...lens };
		if (settled) {
			last = 0;
			lift(false);
		} else frame = requestAnimationFrame(follow);
	}
	function steer(to: { x: number; y: number }) {
		target = to;
		if (frame || !placed) return;
		last = 0;
		lift(true);
		frame = requestAnimationFrame(follow);
	}
	$effect(() => () => cancelAnimationFrame(frame));

	function onPointerMove(event: PointerEvent) {
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const p = { x: event.clientX - box.left, y: event.clientY - box.top };
		steer(p);
		let best: Dot | null = null;
		let bestDistance: number = REACH;
		for (const dot of dots) {
			const distance = Math.hypot(dot.x - p.x, dot.y - p.y) - dot.r;
			if (distance < bestDistance) {
				best = dot;
				bestDistance = distance;
			}
		}
		hoveredId = best?.node.id ?? null;
	}

	function onPointerLeave(event: PointerEvent) {
		// A finger lifting is not leaving: the glass stays where it was put down.
		if (event.pointerType === 'touch') return;
		hoveredId = null;
		steer(rest);
	}

	function onClick() {
		const dot = hoveredId ? dotById.get(hoveredId) : null;
		if (dot) goto(`${resolve('/explore')}?focus=${dot.node.slug}`);
	}
</script>

{#snippet scene(magnified: boolean)}
	<!-- The map fades in once solved; the headline is there from the start. -->
	<svg
		{width}
		{height}
		class="absolute inset-0 overflow-visible transition-opacity duration-700"
		class:opacity-0={!layout}
		aria-hidden="true"
	>
		{#if magnified}
			<!-- What is no longer active is hatched in its category's colour, as on the map. -->
			<defs>
				{#each categories as category (category.id)}
					<pattern
						id="{uid}-past-{category.id}"
						width={4 / ZOOM}
						height={4 / ZOOM}
						patternUnits="userSpaceOnUse"
						patternTransform="rotate(45)"
					>
						<rect width={4 / ZOOM} height={4 / ZOOM} fill="var(--color-background)" />
						<line x1="0" y1="0" x2="0" y2={4 / ZOOM} stroke={category.color} stroke-width={1.2 / ZOOM} />
					</pattern>
				{/each}
			</defs>
		{/if}
		<!-- Relationships through the glass; outside it the map is dots alone, or on a phone dots and grey lines. -->
		{#if magnified}
			<g fill="none">
				{#each arcs as { link, d } (link.id)}
					{@const look = lineLook(link)}
					<path
						{d}
						stroke={look.color}
						stroke-opacity={look.opacity}
						stroke-width={(Math.min(2.5, linkWidth(link)) * 0.6) / ZOOM}
					/>
				{/each}
			</g>
		{:else if phone}
			<g fill="none" stroke="var(--color-hero-dot)" stroke-opacity="0.35" stroke-width="0.8">
				{#each arcs as { link, d } (link.id)}
					<path {d} />
				{/each}
			</g>
		{/if}
		{#each dots as dot (dot.node.id)}
			{@const hot = dot.node.id === hoveredId}
			{@const color = categoryById.get(dot.node.category)?.color}
			{#if magnified}
				<!--
					As on the map: committed money is the circle, its rim ticked; announced
					money larger than that the dashed ring around it; a proposal white with a
					diamond; what is no longer active hatched in its colour.
				-->
				{@const announcedOnly = !dot.committed && dot.ring > 0}
				{@const r = announcedOnly ? Math.max(dot.ring, dot.core) : dot.core}
				{@const u = 1 / ZOOM}
				{@const grow = hot ? 1.8 : 1}
				{@const fill = isPast(dot.node)
					? `url(#${uid}-past-${dot.node.category})`
					: isHollow(dot.node)
						? 'var(--color-background)'
						: tint(color, hot ? 55 : announcedOnly ? 14 : 34)}
				{#if dot.committed && dot.ring > dot.core}
					<circle
						cx={dot.x}
						cy={dot.y}
						r={dot.ring}
						fill={isHollow(dot.node) ? 'var(--color-background)' : tint(color, 14)}
						stroke={color}
						stroke-width={1.67 * u * grow}
						stroke-dasharray="{2.5 * u} {2.08 * u}"
					/>
				{/if}
				<circle
					cx={dot.x}
					cy={dot.y}
					{r}
					{fill}
					stroke={color}
					stroke-width={(dot.committed ? 2.9 : announcedOnly ? 1.67 : 1.25) * u * grow}
					stroke-dasharray={dot.committed ? `${u} ${u}` : announcedOnly ? `${2.5 * u} ${2.08 * u}` : undefined}
				/>
				{#if isHollow(dot.node)}
					{@const q = Math.min(Math.max(r * 0.45, 2.5 * u), 6 * u)}
					<path d="M{dot.x},{dot.y - q}L{dot.x + q},{dot.y}L{dot.x},{dot.y + q}L{dot.x - q},{dot.y}Z" fill={color} />
				{/if}
			{:else}
				<circle
					class="transition-[r,fill] duration-150 motion-reduce:transition-none"
					cx={dot.x}
					cy={dot.y}
					r={hot ? DOT_HOVER : DOT}
					fill={hot ? color : 'var(--color-hero-dot)'}
				/>
			{/if}
		{/each}
		{#if magnified}
			{#each named as { dot, amount } (dot.node.id)}
				{@const size = LABEL / ZOOM}
				<text
					x={dot.x}
					y={dot.y - dot.r - size * (amount ? 1.5 : 0.4)}
					text-anchor="middle"
					font-size={size}
					fill={CATEGORY_INK[dot.node.category]}
					stroke="var(--color-background)"
					stroke-width={3 / ZOOM}
					paint-order="stroke"
					class="lens-name"
					class:font-semibold={dot.node.id === hoveredId}
				>
					{dot.node.name}
					{#if amount}
						<tspan x={dot.x} dy={size * 1.15} class="font-bold" fill="var(--color-foreground)">
							{amount}
						</tspan>
					{/if}
				</text>
			{/each}
		{:else if hoveredId && dotById.get(hoveredId)}
			{@const dot = dotById.get(hoveredId)!}
			<text
				x={dot.x}
				y={dot.y - DOT_HOVER - 6}
				text-anchor="middle"
				font-size={LABEL}
				fill={CATEGORY_INK[dot.node.category]}
				stroke="var(--color-background)"
				stroke-width="3"
				paint-order="stroke"
			>
				{dot.node.name}
			</text>
		{/if}
	</svg>

	<!-- The headline and its button belong to the scene, so the glass magnifies them with the map. -->
	<div class="absolute inset-x-5 bottom-6 flex flex-col items-end gap-5 sm:left-auto sm:right-6 lg:right-10 lg:bottom-12">
		<!--
			On a wide screen each line of the headline is a black box of its own.
			A phone is too narrow for the lines as written: they run on as one,
			each line the text breaks into boxed in black.
		-->
		<svelte:element
			this={magnified ? 'div' : 'h1'}
			class="max-w-hero-headline text-right sm:flex sm:max-w-none sm:flex-col sm:items-end"
		>
			<!-- The phone's run and the boxed lines are both in the DOM; the hidden one is not read. -->
			<span
				class="headline-run bg-foreground px-2 py-1.5 font-display text-title font-bold text-background sm:hidden"
				>{headline.join(' ')}</span
			>
			{#each headline as line, i (i)}
				<span
					class="-mb-3 block bg-foreground px-3 py-3 font-display text-3xl font-bold whitespace-nowrap text-background last:mb-0 max-sm:hidden lg:text-display"
				>
					{line}
				</span>
			{/each}
		</svelte:element>
		{#if button}
			<!-- The copy under the glass is a picture of the button, never a second one to tab to. -->
			<ArrowButton
				light
				href={button.href}
				label={button.label}
				tabindex={magnified ? -1 : undefined}
				class="max-sm:whitespace-normal max-sm:text-left"
				onclick={(event: MouseEvent) => event.stopPropagation()}
			/>
		{/if}
	</div>
{/snippet}

<div
	role="presentation"
	class="absolute inset-0 touch-pan-y overflow-hidden select-none"
	class:cursor-pointer={hoveredId}
	bind:clientWidth={width}
	bind:clientHeight={height}
	onpointermove={onPointerMove}
	onpointerdown={onPointerMove}
	onpointerleave={onPointerLeave}
	onclick={onClick}
>
	<!-- Faint diagonal stripes behind the dots, each a thin line broken by longer thick dashes; a phone draws the lines instead. -->
	<svg aria-hidden="true" class="absolute inset-0 size-full text-foreground opacity-25 max-sm:hidden">
		<defs>
			<pattern
				id="stripes-{uid}"
				width="8"
				height="23"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<rect x="3.625" width="0.75" height="23" fill="currentColor" />
				<rect x="2.875" y="3.5" width="2.25" height="16" rx="1.125" fill="currentColor" />
			</pattern>
		</defs>
		<rect width="100%" height="100%" fill="url(#stripes-{uid})" />
	</svg>

	{@render scene(false)}

	{#if width && height}
		<!-- Through the glass: the same scene, larger, around the point under the lens. -->
		<div
			bind:this={windowEl}
			aria-hidden="true"
			class="pointer-events-none absolute top-0 left-0 overflow-hidden rounded-full"
			style:width="{glass * 2}px"
			style:height="{glass * 2}px"
		>
			<div bind:this={sceneEl} class="absolute top-0 left-0">
				<div
					class="absolute top-0 left-0 bg-background"
					style:width="{width}px"
					style:height="{height}px"
					style:transform-origin="0 0"
					style:transform="scale({ZOOM})"
				>
					{@render scene(true)}
				</div>
			</div>
		</div>

		<!-- The lens itself, drawn in the design's units and scaled to the hero. -->
		<svg
			bind:this={frameEl}
			aria-hidden="true"
			class="pointer-events-none absolute top-0 left-0 overflow-visible"
			width={outer * 2}
			height={outer * 2}
			viewBox="{-LENS_OUTER} {-LENS_OUTER} {LENS_OUTER * 2} {LENS_OUTER * 2}"
		>
			<defs>
				<!-- The grip's stripes: 2px lines, 9 apart down the handle, running across it on the slant. -->
				<pattern
					id="grip-{uid}"
					width="6.36"
					height="10"
					patternUnits="userSpaceOnUse"
					patternTransform="rotate(45)"
				>
					<line x1="0" y1="0" x2="0" y2="10" stroke="var(--color-foreground)" stroke-width="2" />
				</pattern>
			</defs>
			<g transform="rotate({LENS_TILT})">
				<!-- Handle: a neck, a band of fine grey ticks, and a striped grip running off the hero. -->
				<rect x="-17" y="219.8" width="34" height="29" fill="var(--color-foreground)" />
				<line x1="-34" y1="256.8" x2="34" y2="256.8" stroke="var(--color-background)" stroke-width="16" />
				<line
					x1="-34"
					y1="256.8"
					x2="34"
					y2="256.8"
					stroke="var(--color-brand-muted)"
					stroke-width="16"
					stroke-dasharray="0.986 1.971"
					stroke-dashoffset="0.493"
				/>
				<rect x="-34" y="264.8" width="68" height="288" fill="var(--color-background)" />
				<!-- Outlined, so the grip's stripes never run into the stripes behind it. -->
				<rect
					x="-34"
					y="264.8"
					width="68"
					height="288"
					fill="url(#grip-{uid})"
					stroke="var(--color-foreground)"
					stroke-width="2"
				/>
			</g>
			<!-- The rim: white from the glass out, an orange band of fine ticks, a thin white ring inside it, and a black edge. -->
			<circle r="191.25" fill="none" stroke="var(--color-background)" stroke-width="54.5" />
			<circle
				r="193.5"
				fill="none"
				stroke="var(--color-brand-orange)"
				stroke-width="36"
				stroke-dasharray="2.4 1"
			/>
			<circle r="173" fill="none" stroke="var(--color-background)" stroke-width="4" />
			<circle r="220.5" fill="none" stroke="var(--color-foreground)" stroke-width="4" />
			<!-- A glint along the top right of the glass. -->
			<g transform="rotate({LENS_TILT}) translate(7.95 -164)" fill="var(--color-background)">
				<path
					d="M96.8584 48.1299C70.1492 24.0205 35.9342 9.84767 0 8.00977V0C38.057 1.85151 74.3037 16.865 102.523 42.4658L96.8584 48.1299Z"
				/>
				<path
					d="M105.094 44.8444C108.665 48.2254 112.07 51.7541 115.304 55.4157L109.049 60.4196C106.135 57.1369 103.076 53.9673 99.8761 50.9226L105.094 44.8444Z"
				/>
			</g>
		</svg>
	{/if}
</div>

<style>
	/* On a phone, every line the headline breaks into gets its own box. */
	.headline-run {
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}
	/* Names fade up as they come under the glass, as the map's labels do. */
	.lens-name {
		animation: lens-name-in 220ms ease;
	}
	@keyframes lens-name-in {
		from {
			opacity: 0;
		}
	}
</style>
