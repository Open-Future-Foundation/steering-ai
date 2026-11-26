<script lang="ts">
	import { browser } from '$app/environment';
	import { select } from 'd3-selection';
	import { untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { MediaQuery } from 'svelte/reactivity';
	// Registers `selection.transition()`, used by every viewport move below.
	import 'd3-transition';
	import {
		zoom as d3Zoom,
		zoomIdentity,
		type D3ZoomEvent,
		type ZoomBehavior,
		type ZoomTransform
	} from 'd3-zoom';
	import {
		categories,
		categoryById,
		moneyTrail,
		incidentLinks,
		type GraphState
	} from '$lib/graph/graph-view.svelte.js';
	import { PLACEMENT, rulesLayout, type MapLink, type MapNode } from '$lib/graph/layout';
	import type { Placed } from '$lib/graph/map-rules';
	import { moneyOf } from '$lib/graph/map-rules';
	import {
		CATEGORY_INK,
		TIER_STYLE,
		labelledCaption,
		isHollow,
		isPast,
		linkWidth,
		standingOf
	} from '$lib/graph/marks';
	import type { EdgeTierId } from '$lib/graph/types';
	import NodeDot from './NodeDot.svelte';

	let {
		view,
		/** Width of the detail panel overlaying the canvas, so framing can dodge it. */
		panelInset = 0,
		/** Height of whatever overlays the foot of the canvas (the guided tour's card on a phone), so framing keeps above it. */
		bottomInset = 0,
		/**
		 * The marks alone, for a picture (the hidden share-card page): no names,
		 * nothing that answers the pointer. The map still pans and zooms, so the
		 * picture can be framed.
		 */
		bare = false,
		/** The site's own placement, worked out while the site was built (see explore/+page.server.ts). */
		placed
	}: {
		view: GraphState;
		panelInset?: number;
		bottomInset?: number;
		bare?: boolean;
		placed?: { x: Placed; y: Placed };
	} = $props();

	/*
	 * The map follows the rules Open Future set out on 21 November 2026 ("Network
	 * map: rules for the developers"); rule numbers below refer to that document.
	 * Where every entity sits, how big it is and what is in full colour on arrival
	 * come from map-rules.ts; this component decides what is lit under the
	 * filters, how strongly each line is drawn and which names fit on screen.
	 */

	const MAX_ZOOM = 8;
	/** Screen pixels of breathing room kept around the map when panned to its edge. */
	const EDGE_PADDING = 160;
	/** Screen pixels kept clear around anything the camera frames. */
	const FIT_PADDING = 80;
	/** The row of tools across the top of the canvas, which names keep clear of. */
	const TOOLBAR = 64;
	/** Rule 9: a fitted view keeps this much room (layout units) round what it fits, and comes no closer than 4 times. */
	const FIT_MARGIN = 90;
	const FIT_MAX = 4;

	/**
	 * Solved once, then frozen: filtering fades things in and out of a map that
	 * stays put. On a screen taller than wide the map spreads down it rather
	 * than across (rule 19). The page is prerendered for a wide screen, so the
	 * marks are drawn only once the browser has said which it is.
	 */
	const portrait = browser && matchMedia('(orientation: portrait)').matches;
	/**
	 * Calmer arrival views, to compare with the rules as written (?calm=web,amounts,money):
	 * web: lines that touch a faded entity wait for the first zoom step;
	 * amounts: amounts only under the anchors and the programmes in the middle until zoomed in;
	 * money: funding between programmes inside the circle at 40%;
	 * ink: amounts lighter than names, and funding at 70% except from the two budgets (MFF, NextGenerationEU).
	 */
	const calm = new Set(browser ? (new URLSearchParams(location.search).get('calm') ?? '').split(',') : []);
	/**
	 * With an entity open, the names of entities not tied to it (?unfocused=):
	 * hide (the default): gone, and a name shows only while the pointer is on
	 * its entity; show: pale, as at rest; dim: fainter still.
	 */
	const unfocusedAsked = browser ? new URLSearchParams(location.search).get('unfocused') : null;
	const UNFOCUSED: 'show' | 'dim' | 'hide' =
		unfocusedAsked === 'dim' || unfocusedAsked === 'show' ? unfocusedAsked : 'hide';
	/** Under ?unfocused=hide, the entity outside the open one's ties whose name the pointer brings up. */
	let peekId = $state<string | null>(null);
	/** The two budgets the money comes from. */
	const BUDGETS = new Set(['L010', 'L011']);
	/** With more space, names keep off the lines where they can. */
	const clearOfLines = PLACEMENT.spacing === 'roomy';
	// svelte-ignore state_referenced_locally
	const layout = rulesLayout(
		portrait ? 'y' : 'x',
		// Positions worked out at build time hold only for the site's own placement.
		PLACEMENT.asked ? undefined : placed?.[portrait ? 'y' : 'x']
	);
	let mounted = $state(false);
	$effect(() => {
		mounted = true;
	});
	const rules = layout.rules;
	const bounds = layout.bounds;
	const money = new Map(layout.nodes.map((n) => [n.id, moneyOf(n)]));

	// The map keeps still under the pointer: hovering lights only the entity's
	// own lines (see `linkLook`), and the timeline gets its hover back after.
	$effect(() => {
		view.hoverFocus = false;
		return () => (view.hoverFocus = true);
	});

	let svgEl = $state<SVGSVGElement | null>(null);
	let width = $state(0);
	let height = $state(0);
	let transform = $state.raw<ZoomTransform>(zoomIdentity);

	let zoomBehavior: ZoomBehavior<SVGSVGElement, unknown> | null = null;
	let hasFramed = $state(false);
	let minZoom = $state(0.1);
	/** True while a hand is dragging the map; only then may the view stretch past its edge. */
	let gesturing = false;
	/**
	 * Whether the reader has zoomed or moved the map since it opened, which
	 * is when "Reset view" is worth offering. The camera's own moves (to a
	 * selection, to what a filter picks) do not count.
	 */
	let moved = $state(false);
	/** Whether the camera is where an opened entity framed it, rather than where the reader moved it. */
	let framedIn = false;

	/** Screen-constant sizing: divide any pixel measure by the zoom scale. */
	const inv = $derived(1 / transform.k);

	/** The canvas clear of the detail panel, where framing puts what it frames. */
	const usableWidth = $derived(Math.max(240, width - panelInset));
	/** The canvas clear of anything over its foot; what the camera frames sits in it. */
	const usableHeight = $derived(Math.max(160, height - bottomInset));

	/** Every dot keeps at least this radius on screen, so the smallest is never lost. */
	const MIN_DOT = 2;
	const radiusOf = (node: MapNode) => Math.max(node.r, MIN_DOT * inv);

	$effect(() => {
		if (!svgEl) return;
		const selection = select(svgEl);

		zoomBehavior = d3Zoom<SVGSVGElement, unknown>()
			// The fence sets the real floor once the canvas is measured.
			.scaleExtent([0.01, MAX_ZOOM])
			.constrain(rubberBand)
			// A press anywhere pans the map, on an entity too; entities themselves
			// stay put. A pan that ends on an entity does not also select it.
			.filter(
				(event: Event & { button?: number; ctrlKey?: boolean }) =>
					(!event.ctrlKey || event.type === 'wheel') && !event.button
			)
			// Only a hand dragging the map stretches past the fence. The wheel is
			// clamped outright: d3 builds each wheel step on the last one, so a
			// stretched view would compound, and a spring-back would fire mid-scroll.
			.on('start', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
				const type = event.sourceEvent?.type;
				gesturing = type === 'mousedown' || type === 'touchstart';
			})
			.on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
				transform = event.transform;
				// A drag or a wheel moves the map; a press that ends as a click does not.
				if (event.sourceEvent) {
					moved = true;
					framedIn = false;
				}
			})
			.on('end', () => {
				if (!gesturing) return;
				gesturing = false;
				springBack();
			});

		selection.call(zoomBehavior).on('dblclick.zoom', null);
		return () => {
			selection.on('.zoom', null);
		};
	});

	// Open on the arrival view as soon as the real viewport size is known, so
	// the map arrives in place rather than sliding into it. A link to a view
	// (an entity, or filters) opens on that view instead.
	$effect(() => {
		if (hasFramed || !svgEl || !zoomBehavior || !width || !height) return;
		hasFramed = true;
		fenceIn();
		untrack(() => {
			framedKey = filterKey;
			if (view.selectedId) focusNode(view.selectedId, 0);
			else if (view.isHighlighting) frameHighlighted(0);
			else openingView(0);
		});
	});

	// The fence follows the canvas: opening the panel or resizing the window
	// changes how far out "everything fits" is.
	$effect(() => {
		if (hasFramed) fenceIn();
	});

	/**
	 * The map follows the space it has: when the side rail folds away or
	 * the window is resized, a map nobody has moved goes back to its opening
	 * view (or to what a filter picks) for the new size, and one the reader
	 * has moved keeps the same spot in the middle. An open entity is kept in
	 * view. The detail panel is handled apart (see `keepInView`).
	 */
	let lastSize: [number, number] | null = null;
	$effect(() => {
		const size: [number, number] = [width, height];
		if (!hasFramed || !size[0] || !size[1]) return;
		untrack(() => {
			const prev = lastSize;
			lastSize = size;
			if (!prev || (prev[0] === size[0] && prev[1] === size[1]) || gesturing) return;
			const id = view.selectedId;
			if (!moved && !id) {
				if (view.isHighlighting) frameHighlighted(320);
				else openingView(320);
				return;
			}
			if (svgEl && zoomBehavior) {
				const t = transform;
				const dx = (size[0] - prev[0]) / 2;
				const dy = (size[1] - prev[1]) / 2;
				select(svgEl).call(zoomBehavior.transform, zoomIdentity.translate(t.x + dx, t.y + dy).scale(t.k));
			}
			if (id) keepInView(id);
		});
	});

	function fenceIn() {
		if (!zoomBehavior) return;
		const fit = fitScale(bounds);
		const floor = Math.min(fit, openingScale) * 0.8;
		minZoom = floor;
		const pad = EDGE_PADDING / fit;
		// The viewport is the canvas clear of the panel: the fence keeps the map
		// in that part, and buttons zoom about its middle.
		zoomBehavior
			.extent([
				[0, 0],
				[usableWidth, height]
			])
			.scaleExtent([floor, MAX_ZOOM])
			.translateExtent([
				[bounds.minX - pad, bounds.minY - pad],
				[bounds.maxX + pad, bounds.maxY + pad]
			]);
		// A narrower canvas (the panel open) let you zoom out further; once it
		// widens again, the map settles back up to the new floor.
		if (svgEl && !gesturing && untrack(() => transform.k) < floor - 1e-6) {
			if (prefersReducedMotion.current) select(svgEl).call(zoomBehavior.scaleTo, floor);
			else select(svgEl).transition().duration(520).ease(spring).call(zoomBehavior.scaleTo, floor);
		}
	}

	type Extent = [[number, number], [number, number]];

	/** d3's own clamp: keep the viewport inside the fence, centring if it is smaller. */
	function clampTo(t: ZoomTransform, extent: Extent, fence: Extent) {
		const dx0 = t.invertX(extent[0][0]) - fence[0][0];
		const dx1 = t.invertX(extent[1][0]) - fence[1][0];
		const dy0 = t.invertY(extent[0][1]) - fence[0][1];
		const dy1 = t.invertY(extent[1][1]) - fence[1][1];
		return t.translate(
			dx1 > dx0 ? (dx0 + dx1) / 2 : Math.min(0, dx0) || Math.max(0, dx1),
			dy1 > dy0 ? (dy0 + dy1) / 2 : Math.min(0, dy0) || Math.max(0, dy1)
		);
	}

	/**
	 * Past the fence the map resists rather than stopping dead: the further you
	 * pull, the less it follows (the iOS rubber band), and it springs back when
	 * you let go. Programmatic moves never stretch.
	 */
	function rubberBand(t: ZoomTransform, extent: Extent, fence: Extent) {
		const hard = clampTo(t, extent, fence);
		if (!gesturing) return hard;
		const stretch = (overflow: number, span: number) =>
			Math.sign(overflow) * (1 - 1 / ((Math.abs(overflow) * 0.55) / span + 1)) * span;
		const w = extent[1][0] - extent[0][0];
		const h = extent[1][1] - extent[0][1];
		return zoomIdentity
			.translate(hard.x + stretch(t.x - hard.x, w), hard.y + stretch(t.y - hard.y, h))
			.scale(t.k);
	}

	/**
	 * A critically damped spring: quick to settle, no wobble. Every camera move
	 * uses it, so the map moves as one object.
	 */
	const spring = (t: number) => (1 - (1 + 7 * t) * Math.exp(-7 * t)) / (1 - 8 * Math.exp(-7));

	function springBack() {
		if (!svgEl || !zoomBehavior) return;
		const extent: Extent = [
			[0, 0],
			[usableWidth, height]
		];
		const settled = clampTo(transform, extent, zoomBehavior.translateExtent());
		if (Math.abs(settled.x - transform.x) < 0.5 && Math.abs(settled.y - transform.y) < 0.5) return;
		if (prefersReducedMotion.current) select(svgEl).call(zoomBehavior.transform, settled);
		else select(svgEl).transition().duration(520).ease(spring).call(zoomBehavior.transform, settled);
	}

	function moveTo(next: ZoomTransform, duration = 480) {
		if (!svgEl || !zoomBehavior) return;
		const selection = select(svgEl);
		if (duration === 0 || prefersReducedMotion.current) {
			selection.call(zoomBehavior.transform, next);
			return;
		}
		selection.transition().duration(duration).ease(spring).call(zoomBehavior.transform, next);
	}

	type Box = { minX: number; minY: number; maxX: number; maxY: number };

	function boundsOf(nodes: MapNode[]): Box {
		let minX = Infinity;
		let minY = Infinity;
		let maxX = -Infinity;
		let maxY = -Infinity;
		for (const n of nodes) {
			minX = Math.min(minX, n.x - n.r);
			minY = Math.min(minY, n.y - n.r);
			maxX = Math.max(maxX, n.x + n.r);
			maxY = Math.max(maxY, n.y + n.r);
		}
		return { minX, minY, maxX, maxY };
	}

	/**
	 * The scale at which a box just fits the canvas, clear of the detail panel.
	 * Never zero or negative, however small the canvas gets.
	 */
	function fitScale(box: Box, pad = FIT_PADDING, maxScale = MAX_ZOOM) {
		return Math.min(
			maxScale,
			Math.max(
				0.01,
				Math.min(
					(usableWidth - pad * 2) / Math.max(1, box.maxX - box.minX),
					(usableHeight - pad * 2) / Math.max(1, box.maxY - box.minY)
				)
			)
		);
	}

	/** Centre a point on the canvas at a scale, clear of the detail panel. */
	function centreOn(cx: number, cy: number, scale: number, duration = 480) {
		moveTo(
			zoomIdentity.translate(usableWidth / 2 - cx * scale, usableHeight / 2 - cy * scale).scale(scale),
			duration
		);
	}

	/** Fit a bounding box into the canvas, leaving room for the detail panel. */
	function frame(box: Box, duration = 480, pad = FIT_PADDING, maxScale = MAX_ZOOM) {
		if (!width || !height) return;
		const scale = fitScale(box, pad, maxScale);
		centreOn((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, scale, duration);
	}

	/** Rule 9: what fits a set of entities whole, with room round them, never closer than 4 times. */
	function fitOf(ids: Iterable<string>) {
		const nodes = [...ids].map((id) => layout.byId.get(id)).filter((n): n is MapNode => !!n);
		if (!nodes.length) return null;
		const box = boundsOf(nodes);
		const w = box.maxX - box.minX + FIT_MARGIN * 2;
		const h = box.maxY - box.minY + FIT_MARGIN * 2;
		const k = Math.min(FIT_MAX, usableWidth / w, usableHeight / h);
		return { k, x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
	}
	function fitTo(ids: Iterable<string>, duration = 600) {
		const fit = fitOf(ids);
		if (!fit || !width || !height) return;
		centreOn(fit.x, fit.y, fit.k, duration);
	}

	/** What is in full colour on arrival (rule 2), which the arrival view fits. */
	const arrival = [...rules.priority.keys()];
	/**
	 * The arrival view's scale, the reference for "zoomed in" (rule 12): the
	 * names of what is in the background come in from 1.3 times it.
	 */
	const openingScale = $derived(fitOf(arrival)?.k ?? 1);
	const zoomedIn = $derived(transform.k >= openingScale * 1.3);

	/** Where the map opens: everything in full colour on arrival, whole (rule 9). */
	function openingView(duration = 600) {
		fitTo(arrival, duration);
	}

	/** The drawing itself, for exporting as a picture. */
	export function drawing() {
		return svgEl;
	}

	export function zoomBy(factor: number) {
		if (!svgEl || !zoomBehavior) return;
		moved = true;
		framedIn = false;
		if (prefersReducedMotion.current) select(svgEl).call(zoomBehavior.scaleBy, factor);
		else select(svgEl).transition().duration(220).ease(spring).call(zoomBehavior.scaleBy, factor);
	}

	/**
	 * Frame what is shown, as it was framed when it came up: an open entity
	 * and its ties, a search's matches, what a filter picks, or else the
	 * opening view.
	 */
	function frameShown(duration = 600) {
		if (view.selectedId) return focusNode(view.selectedId, duration);
		framedIn = false;
		if (view.matches.size) return fitTo(view.matches, duration);
		if (view.isHighlighting) return frameHighlighted(duration);
		openingView(duration);
	}

	export function fitToVisible() {
		moved = false;
		frameShown();
	}

	/** "Reset view": the page clears the view first, so this frames the opening view. */
	export const resetView = fitToVisible;

	/** Rule 9: a filter fits what it picks on screen, whole: in full colour and in the middle shade. */
	function frameHighlighted(duration = 600) {
		const { full, second } = mapView;
		if (!full.size && !second.size) return openingView(duration);
		fitTo([...full, ...second], duration);
	}

	/**
	 * Keep the selected entity on screen beside the panel: when the panel
	 * opens wider, or the window narrows, and the entity would end up under
	 * the panel or off the edge, the map slides it back into the clear.
	 */
	function keepInView(id: string) {
		const node = layout.byId.get(id);
		if (!node || !width || !height) return;
		const t = transform;
		const x = node.x * t.k + t.x;
		const y = node.y * t.k + t.y;
		const margin = radiusOf(node) * t.k + 60;
		if (x > margin && x < usableWidth - margin && y > margin && y < usableHeight - margin) return;
		centreOn(node.x, node.y, t.k, 420);
	}

	/** The entity the camera last framed, so a selection made elsewhere (a link) is framed too. */
	let framedId: string | null = null;
	/**
	 * Closing an entity the camera flew to flies back out, to the opening
	 * view or to what the filters pick, so the whole map is there again. A
	 * spot the reader moved to since stays.
	 */
	$effect(() => {
		const id = view.selectedId;
		if (id) {
			if (hasFramed && id !== framedId) untrack(() => focusNode(id));
			return;
		}
		framedId = null;
		if (!framedIn) return;
		framedIn = false;
		untrack(() => (view.isHighlighting ? frameHighlighted() : openingView(700)));
	});

	/** On a phone, how far round its entity the tour frames when it closes in, in map units: its nearest ties and their names. */
	const TOUR_CLOSE_REACH = 520;
	/** Room left round an open entity and its ties, in pixels: enough for the names at the edge. */
	const FOCUS_PADDING = 64;
	/** The tour, on a phone, frames its entity close in, among its nearest neighbours (see `tourFrame`). */
	function frameForTour(id: string, duration: number) {
		const node = layout.byId.get(id);
		if (!node) return;
		const reach = TOUR_CLOSE_REACH;
		frame({ minX: node.x - reach, maxX: node.x + reach, minY: node.y - reach, maxY: node.y + reach }, duration, 16);
	}
	$effect(() => {
		const id = view.selectedId;
		if (!hasFramed || !view.tourFrame || !id) return;
		untrack(() => {
			framedId = id;
			framedIn = true;
			frameForTour(id, 520);
		});
	});

	/**
	 * Opening an entity (rule 11, as before): fly to it together with its
	 * immediate connections and, for money, the whole trail it sits on. The
	 * scale is capped so a leaf with one link does not fill the canvas.
	 */
	export function focusNode(id: string, duration = 520) {
		framedId = id;
		framedIn = true;
		if (view.touring && view.tourFrame) return frameForTour(id, duration);
		// A fund with a cluster frames the cluster, close enough to name each
		// backer and holding; its other ties run off towards the rest of the map.
		const cluster = layout.nodes.filter((n) => rules.memberOf.get(n.id) === id);
		if (cluster.length && view.chainId !== id) {
			frame(boundsOf([...cluster, layout.byId.get(id)!]), duration, FOCUS_PADDING, openingScale * 8);
			return;
		}
		const ids = new Set([id]);
		for (const link of incidentLinks.get(id) ?? []) ids.add(link.source).add(link.target);
		if (view.chainId === id) for (const n of moneyTrail(id)?.nodes ?? []) ids.add(n);
		const subject = layout.nodes.filter((n) => ids.has(n.id));
		if (subject.length) frame(boundsOf(subject), duration, FOCUS_PADDING, Math.max(2.2, openingScale * 4));
	}

	const canZoomIn = $derived(transform.k < MAX_ZOOM - 0.01);
	const canZoomOut = $derived(transform.k > minZoom + 0.01);
	export const controls = {
		get canZoomIn() {
			return canZoomIn;
		},
		get canZoomOut() {
			return canZoomOut;
		},
		get moved() {
			return moved;
		}
	};

	/**
	 * A filter moves the map to what it picks, and clearing every filter
	 * brings back the opening view. While an entity is selected the camera
	 * stays on it; the filter only changes what is lit around it.
	 */
	const filterKey = $derived(
		[
			[...view.highlightedCategories].sort(),
			[...view.highlightedTiers].sort(),
			view.highlightedMoney,
			view.highlightedStatus
		].join('|')
	);
	/** The filters the camera last moved for; set when the map first opens. */
	let framedKey = '';
	$effect(() => {
		const key = filterKey;
		if (!hasFramed || key === framedKey) return;
		framedKey = key;
		if (untrack(() => view.selectedId)) return;
		moved = false;
		if (untrack(() => view.isHighlighting)) frameHighlighted();
		else openingView(700);
	});

	// Something coming over the foot of the canvas (the tour's card on a
	// phone) moves what the camera framed up into the space left above it.
	let lastBottom = 0;
	$effect(() => {
		const inset = bottomInset;
		if (!hasFramed || inset === lastBottom) return;
		lastBottom = inset;
		untrack(() => {
			if (moved && !view.selectedId) return;
			if (view.selectedId) focusNode(view.selectedId, 320);
			else if (view.isHighlighting) frameHighlighted(320);
			else openingView(320);
		});
	});

	// The panel being resized (or leaving full screen) must not cover what it
	// describes. A new selection is framed by `focusNode` already, clear of
	// the panel, so the panel opening for it is left alone.
	let insetFor: string | null = null;
	$effect(() => {
		void panelInset;
		const id = untrack(() => view.selectedId);
		const resized = id === insetFor;
		insetFor = id;
		if (hasFramed && id && resized) untrack(() => keepInView(id));
	});

	/** Whether an entity passes the category, money and status filters (rule 7). */
	function passesEntityFilters(node: MapNode) {
		const cats = view.highlightedCategories;
		if (cats.size && !cats.has(node.category)) return false;
		const kind = view.highlightedMoney;
		if (kind) {
			const m = money.get(node.id)!;
			if (!(kind === 'committed' ? m.committed > 0 : m.announced > 0)) return false;
		}
		if (view.highlightedStatus && standingOf(node) !== view.highlightedStatus) return false;
		return true;
	}

	/**
	 * What the filters show (rules 1–8): the lines drawn, the entities in full
	 * colour, and those in the middle shade, at the far end of a line from
	 * what a category picks, so no line ends in nothing.
	 *
	 * - Nothing pressed (arrival): every line but the stamps; in full colour
	 *   what rule 2 picks.
	 * - A relationship type: its lines, stamps included for Policy-making, and
	 *   everything on them.
	 * - A category (or money, or status) alone: its entities, with every line
	 *   faded behind them.
	 * - Both: the entities of the category with lines of the type, those
	 *   lines, and the other ends in the middle shade.
	 */
	const mapView = $derived.by(() => {
		const tiers = view.highlightedTiers;
		const entities =
			view.highlightedCategories.size > 0 || view.highlightedMoney !== null || view.highlightedStatus !== null;
		const visible = (l: MapLink) => view.visibleLinks.has(l.id);
		const ofTier = (l: MapLink) => tiers.has(l.tier) && (!l.stamped || tiers.has('law'));
		const full = new Set<string>();
		const second = new Set<string>();
		const lines = new Set<string>();
		let mode: 'arrival' | 'tiers' | 'entities' | 'both' = 'arrival';
		if (entities) {
			const picked = new Set(layout.nodes.filter(passesEntityFilters).map((n) => n.id));
			if (!tiers.size) {
				mode = 'entities';
				for (const id of picked) full.add(id);
				for (const l of layout.links) if (!l.stamped && visible(l)) lines.add(l.id);
			} else {
				mode = 'both';
				for (const l of layout.links) {
					if (!visible(l) || !ofTier(l)) continue;
					if (!picked.has(l.source.id) && !picked.has(l.target.id)) continue;
					lines.add(l.id);
					for (const end of [l.source.id, l.target.id]) if (picked.has(end)) full.add(end);
				}
				for (const l of layout.links)
					if (lines.has(l.id))
						for (const end of [l.source.id, l.target.id]) if (!full.has(end)) second.add(end);
			}
		} else if (tiers.size) {
			mode = 'tiers';
			for (const l of layout.links)
				if (visible(l) && ofTier(l)) {
					lines.add(l.id);
					full.add(l.source.id);
					full.add(l.target.id);
				}
		} else {
			for (const l of layout.links) if (!l.stamped && visible(l)) lines.add(l.id);
			for (const id of rules.priority.keys()) full.add(id);
		}
		return { mode, lines, full, second };
	});

	/** What is lit right now: an open entity's neighbourhood, a search's matches, or what the filters show. */
	const lit = $derived.by(() => {
		if (view.focusNeighbourhood) return { full: view.focusNeighbourhood, second: new Set<string>() };
		if (view.matches.size) return { full: view.matches, second: new Set<string>() };
		return { full: mapView.full, second: mapView.second };
	});

	/** Rule 16: full colour, the middle shade (45%), or faded (18%). */
	function nodeState(id: string) {
		if (!view.visibleNodes.has(id)) return 'hidden';
		if (lit.full.has(id)) return 'on';
		if (lit.second.has(id)) return 'mid';
		// What recedes still answers the pointer, unless an entity is open.
		return !view.focusNeighbourhood && id === view.hoveredId ? 'on' : 'off';
	}

	/**
	 * How strongly each line is drawn (rule 1, rule 7, rule 12). An open
	 * entity (rule 11) and the pointer (rule 13) work as before: the open
	 * entity's own lines, stamps included, in full; the rest faded or hidden.
	 *
	 * Lines in the background (`back`) are drawn in one light grey, solid,
	 * without arrowheads and 74% as wide (Open Future, 23 November): every
	 * policy-making and other line on arrival, every line under a category,
	 * money or status filter alone, the lines that touch a faded entity, and
	 * the other funding and structural lines behind an open entity. A line
	 * keeps its colour, pattern and arrowhead when it is the open entity's
	 * own, or of a relationship type chosen in the left panel.
	 */
	type LinkLook = { state: 'hidden' | 'on' | 'base'; opacity: number; back?: boolean };
	function linkLook(link: MapLink): LinkLook {
		const hidden = { state: 'hidden', opacity: 0 } as const;
		if (!view.visibleLinks.has(link.id)) return hidden;
		const background = link.tier === 'law' || link.tier === 'note';
		/** A background line: policy-making and other at 18% (24% between two entities in full colour), the rest at 10%; zoomed in, the first two 1.5 times stronger. */
		const back = (betweenFull = false, zoom = zoomedIn): LinkLook => ({
			state: 'base',
			opacity: background ? (betweenFull ? 0.24 : 0.18) * (zoom ? 1.5 : 1) : 0.1,
			back: true
		});
		if (view.focusLinks) {
			if (view.focusLinks.has(link.id)) {
				// The tour is talking about one kind of line: the open entity's others step back.
				if (view.tourTiers && !link.stamped && !view.tourTiers.includes(link.tier)) return { state: 'base', opacity: 0.12 };
				return { state: 'on', opacity: 1 };
			}
			return link.stamped || background ? hidden : back();
		}
		const hovered = view.hoveredId;
		if (hovered && !link.stamped && (link.source.id === hovered || link.target.id === hovered))
			return { state: 'on', opacity: 1 };
		if (view.matches.size) {
			if (link.stamped) return hidden;
			const touches = view.matches.has(link.source.id) || view.matches.has(link.target.id);
			return touches ? { state: 'on', opacity: 1 } : back();
		}
		const { mode, lines, full } = mapView;
		if (!lines.has(link.id)) return hidden;
		if (mode === 'entities') return back(false, false);
		if (mode !== 'arrival') return { state: 'base', opacity: 0.8 };
		const both = full.has(link.source.id) && full.has(link.target.id);
		if (calm.has('web') && !both && !zoomedIn) return hidden;
		if (both) {
			if (
				link.tier === 'pay' &&
				calm.has('money') &&
				rules.programmes.has(link.source.id) &&
				rules.programmes.has(link.target.id)
			)
				return { state: 'base', opacity: 0.4 };
			if (link.tier === 'pay')
				return {
					state: 'base',
					opacity:
						calm.has('ink') && !BUDGETS.has(link.source.id) && !BUDGETS.has(link.target.id) ? 0.7 : 0.85
				};
			if (link.tier === 'build') return { state: 'base', opacity: 0.6 };
			return back(true);
		}
		return back();
	}

	/** Rule 10: the funding circle, around the programmes in the middle. */
	const programmes = layout.nodes.filter((n) => rules.programmes.has(n.id));
	const fundingCircle = (() => {
		const x = programmes.reduce((s, n) => s + n.x, 0) / programmes.length;
		const y = programmes.reduce((s, n) => s + n.y, 0) / programmes.length;
		const r = Math.max(...programmes.map((n) => Math.hypot(n.x - x, n.y - y) + n.core)) + 30;
		return { x, y, r };
	})();
	/** Drawn only while a programme in the middle is in full colour or the middle shade. */
	const fundingCircleShown = $derived(
		programmes.some((n) => lit.full.has(n.id) || lit.second.has(n.id))
	);
	/** Kept only by programmes in the middle shade, it is mostly empty: half as strong. */
	const fundingCircleFaint = $derived(!programmes.some((n) => lit.full.has(n.id)));

	/**
	 * Rule 5's amounts, rounded on the map so labels stay narrow: whole billions
	 * from €10bn ("€1,080bn", "€86bn"), one decimal below ("€8.2bn", "€1bn"),
	 * whole millions ("€37m"). The panel keeps the exact figures.
	 */
	const fmt = (amount: number) => {
		const bn = amount / 1e9;
		// From a trillion, cut rather than round, so €1,079.5bn reads as the €1,079bn it is known as.
		if (bn >= 1000) return `€${Math.floor(bn).toLocaleString('en')}bn`;
		if (bn >= 9.95) return `€${Math.round(bn).toLocaleString('en')}bn`;
		if (amount >= 999.5e6) return `€${bn.toLocaleString('en', { maximumFractionDigits: 1 })}bn`;
		if (amount >= 1e6) return `€${Math.round(amount / 1e6).toLocaleString('en')}m`;
		return `€${(amount / 1e6).toLocaleString('en', { maximumFractionDigits: 1 })}m`;
	};
	/** A line's caption with an entity open: its verb and, for money, the amount, with no price base (rule 5). */
	const lineCaption = (link: MapLink) =>
		link.tier === 'pay' && link.budgetFact?.amountEur ? `${link.type} ${fmt(link.budgetFact.amountEur)}` : link.type;

	/** Rule 5: committed, then announced, on two lines; none for a fund's investors and companies. */
	function ownAmounts(node: MapNode) {
		if (rules.memberOf.has(node.id)) return [];
		const arriving = mapView.mode === 'arrival' && !view.matches.size && !view.focusNeighbourhood;
		if (calm.has('amounts') && arriving && !zoomedIn && rules.rank(node.id) > 2) return [];
		const m = money.get(node.id)!;
		const lines: string[] = [];
		if (m.committed) lines.push(fmt(m.committed));
		if (m.announced > m.committed) lines.push(`${fmt(m.announced)} announced`);
		return lines;
	}

	/**
	 * With an entity open, each entity tied to it shows the money on the line
	 * between them rather than its own (what Horizon Europe gives EuroHPC,
	 * not Horizon Europe's whole budget). Several lines over time take the
	 * most recent; several at the same time are listed, not summed.
	 */
	function amountsBetween(node: MapNode, focus: string) {
		const between = layout.links.filter(
			(l) =>
				l.tier === 'pay' &&
				l.budgetFact?.amountEur &&
				view.visibleLinks.has(l.id) &&
				((l.source.id === focus && l.target.id === node.id) ||
					(l.target.id === focus && l.source.id === node.id))
		);
		if (!between.length) return [];
		const latest = Math.max(...between.map((l) => l.startYear ?? -Infinity));
		const now = between.filter((l) => (l.startYear ?? -Infinity) === latest);
		return [
			now
				.map((l) => fmt(l.budgetFact!.amountEur!) + (l.budgetFact!.kind === 'announced' ? ' announced' : ''))
				.join(' + ')
		];
	}

	const NAME_FONT = '500 11.5px "Inter Variable", sans-serif';
	const AMOUNT_FONT = '600 11px "Inter Variable", sans-serif';
	const TAG_FONT = '500 10px "Inter Variable", sans-serif';
	const NAME_LINE = 14;
	const AMOUNT_LINE = 13;

	/** A line of text's width as the browser draws it, measured once. */
	const measured = new Map<string, number>();
	let measurer: CanvasRenderingContext2D | null | undefined;
	function textWidth(text: string, font: string) {
		const key = `${font}|${text}`;
		const hit = measured.get(key);
		if (hit !== undefined) return hit;
		if (measurer === undefined && typeof document !== 'undefined')
			measurer = document.createElement('canvas').getContext('2d');
		let w = text.length * 6.2;
		if (measurer) {
			measurer.font = font;
			w = measurer.measureText(text).width;
		}
		measured.set(key, w);
		return w;
	}
	// Once the web font has loaded, measure again with it.
	let fontsReady = $state(0);
	$effect(() => {
		document.fonts?.ready.then(() => {
			measured.clear();
			fontsReady++;
		});
	});

	/** Names wrap at 24 characters, so labels stay narrow. */
	function wrap(text: string) {
		if (text.length <= 24) return [text];
		const lines = [''];
		for (const word of text.split(' ')) {
			const next = `${lines.at(-1)} ${word}`.trim();
			if (next.length > 24 && lines.at(-1)) lines.push(word);
			else lines[lines.length - 1] = next;
		}
		return lines;
	}

	/**
	 * Rule 4: twelve spots round each dot, at three distances: below, right,
	 * left, above, then shifted and diagonal. A large dot (22 pixels or more
	 * on screen) tries beside first and below last.
	 */
	const spots = (r: number, w: number, h: number): [number, number][] => [
		[0, r + h / 2 + 1],
		[r + w / 2 + 3, 0],
		[-r - w / 2 - 3, 0],
		[0, -r - h / 2 - 1],
		[-w / 2 + 8, r + h / 2 + 1],
		[w / 2 - 8, r + h / 2 + 1],
		[-w / 2 + 8, -r - h / 2 - 1],
		[w / 2 - 8, -r - h / 2 - 1],
		[r * 0.75 + w / 2, r * 0.75 + h / 2],
		[-r * 0.75 - w / 2, r * 0.75 + h / 2],
		[r * 0.75 + w / 2, -r * 0.75 - h / 2],
		[-r * 0.75 - w / 2, -r * 0.75 - h / 2]
	];
	const BESIDE_FIRST = [1, 2, 10, 8, 11, 9, 3, 7, 6, 0, 5, 4];

	type Rect = { x0: number; y0: number; x1: number; y1: number };
	type Name = {
		id: string;
		lines: string[];
		amounts: string[];
		box: Rect;
		pale: boolean;
		anchor: 'start' | 'middle' | 'end';
	};

	/** Further out than this share of the arrival view, the canvas is a map, not a diagram: no line captions. */
	const EDGE_LABEL_MIN_ZOOM = 0.6;

	/**
	 * Which names fit on screen, placed again at every zoom so they never
	 * overlap (rules 4, 5, 6, 12). Every entity in full colour is tried, in
	 * order: the open entity, then the centres of groups under a relationship
	 * filter, then rule 2's order, the most money first. A name that does not
	 * fit is left out; its entity stays in full colour. The anchors and the
	 * programmes in the middle may sit over a dot rather than lose their name.
	 * Then the middle shade's names, pale; and zoomed in, the background's.
	 */
	const captions = $derived.by(() => {
		void fontsReady;
		const names: Name[] = [];
		const tags: { id: string; text: string; x: number; y: number }[] = [];
		if (bare) return { names, tags };
		const k = transform.k;
		const sx = (n: MapNode) => n.x * k + transform.x;
		const sy = (n: MapNode) => n.y * k + transform.y;
		const { full, second } = lit;
		const focus = view.focusNeighbourhood ? view.focusId : null;
		/** A fund's cluster an entity belongs to: the fund itself, or the fund it is an investor or company of. */
		const groupOf = (id: string) => rules.memberOf.get(id) ?? (rules.clusters.has(id) ? id : null);
		const boxes: (Rect & { group: string | null })[] = [];
		// The tools over the canvas: the zoom and link buttons on the left, the
		// view switch on the right (a single row across a phone). Names keep clear.
		const tools: Rect[] =
			width < 640
				? [{ x0: 0, y0: 0, x1: width, y1: TOOLBAR }]
				: [
						{ x0: 0, y0: 0, x1: Math.min(360, usableWidth), y1: TOOLBAR },
						{ x0: usableWidth - 240, y0: 0, x1: usableWidth, y1: TOOLBAR }
					];
		const meets = (a: Rect, o: Rect, gx = 0, gy = 0) =>
			a.x0 < o.x1 + gx && a.x1 > o.x0 - gx && a.y0 < o.y1 + gy && a.y1 > o.y0 - gy;
		/**
		 * Off the canvas (or under the open panel or anything over its foot),
		 * under a tool, or touching another name. Names keep 2 pixels apart
		 * sideways and 3 up and down, so two never read as one; the names of
		 * a fund's investors and companies, read as a group, may sit flush with
		 * each other.
		 */
		const blocked = (b: Rect, group: string | null = null) =>
			b.x0 < 0 ||
			b.y0 < 0 ||
			b.x1 > usableWidth ||
			b.y1 > usableHeight ||
			tools.some((t) => meets(b, t)) ||
			boxes.some((o) => {
				const kin = !!group && o.group === group;
				return meets(b, o, kin ? 0 : 2, kin ? 0 : 3);
			});
		// Faded dots never block a name.
		const circles = layout.nodes
			.filter((n) => full.has(n.id))
			.map((n) => ({ x: sx(n), y: sy(n), r: n.r * k }));
		const gapTo = (b: Rect, c: { x: number; y: number; r: number }) =>
			Math.hypot(Math.max(b.x0, Math.min(c.x, b.x1)) - c.x, Math.max(b.y0, Math.min(c.y, b.y1)) - c.y) - c.r;
		/** How far a name reaches into dots in full colour, in pixels: none when it clears them all. */
		const overDots = (b: Rect) => circles.reduce((sum, c) => sum + Math.max(0, -gapTo(b, c) + 1), 0);
		// The dots a name could be taken as belonging to: every dot on screen at
		// rest; while something is lit, only what is lit, as faded dots then read
		// as background.
		const narrowing = !!view.focusNeighbourhood || view.matches.size > 0 || view.isHighlighting;
		const dots = layout.nodes
			.filter((n) => view.visibleNodes.has(n.id) && (!narrowing || full.has(n.id) || second.has(n.id)))
			.map((n) => ({ id: n.id, x: sx(n), y: sy(n), r: radiusOf(n) * k }));
		/**
		 * How much nearer another dot a name sits than its own, in pixels (0 when
		 * it is nearest its own, by a 2-pixel margin): such a name would read as
		 * the other one's. A fund and its investors and companies are packed
		 * together, so for any of them the whole cluster counts as its own, and
		 * as the cluster sits in front of the faded entities behind it, only
		 * dots in full colour count against it.
		 */
		const strays = (b: Rect, id: string) => {
			const group = groupOf(id);
			const kin = (d: { id: string }) => d.id === id || (!!group && groupOf(d.id) === group);
			const near = dots.filter(kin);
			if (!near.length) return 0;
			const own = Math.min(...near.map((d) => gapTo(b, d)));
			const rivals = (group ? dots.filter((d) => full.has(d.id)) : dots).filter((d) => !kin(d));
			const nearest = rivals.length ? Math.min(...rivals.map((d) => gapTo(b, d))) : Infinity;
			return Math.max(0, own - (nearest + 2));
		};
		/**
		 * The lines drawn strongly on screen, as short straight pieces. With more
		 * space (?spacing=roomy), a name placed across one is hard to read, so a
		 * spot that no line runs through is taken first; under the map rules'
		 * own spacing, rule 4's order holds.
		 */
		const strokes = (clearOfLines ? drawn : [])
			.filter(({ look }) => look.state !== 'hidden' && look.opacity >= 0.5)
			.map(({ link }) => arc(link)?.trace().map((p) => ({ x: p.x * k + transform.x, y: p.y * k + transform.y })))
			.filter((pts) => !!pts)
			.map((pts) => ({
				pts,
				x0: Math.min(...pts.map((p) => p.x)),
				x1: Math.max(...pts.map((p) => p.x)),
				y0: Math.min(...pts.map((p) => p.y)),
				y1: Math.max(...pts.map((p) => p.y))
			}));
		/** Whether the piece from p to q passes through the box (Liang–Barsky clipping). */
		const cuts = (b: Rect, p: { x: number; y: number }, q: { x: number; y: number }) => {
			let t0 = 0;
			let t1 = 1;
			const dx = q.x - p.x;
			const dy = q.y - p.y;
			for (const [edge, dist] of [
				[-dx, p.x - b.x0],
				[dx, b.x1 - p.x],
				[-dy, p.y - b.y0],
				[dy, b.y1 - p.y]
			]) {
				if (edge === 0) {
					if (dist < 0) return false;
					continue;
				}
				const t = dist / edge;
				if (edge < 0) t0 = Math.max(t0, t);
				else t1 = Math.min(t1, t);
				if (t0 > t1) return false;
			}
			return true;
		};
		/** How many strong lines run through a name. */
		const lineHits = (b: Rect) => {
			let hits = 0;
			for (const s of strokes) {
				if (s.x1 < b.x0 || s.x0 > b.x1 || s.y1 < b.y0 || s.y0 > b.y1) continue;
				for (let i = 0; i < s.pts.length - 1; i++)
					if (cuts(b, s.pts[i], s.pts[i + 1])) {
						hits++;
						break;
					}
			}
			return hits;
		};

		/**
		 * Rule 4: the first of the spots round a dot that is free (clear of names,
		 * tools and dots in full colour, and nearest its own dot). The anchors,
		 * the programmes in the middle and the open entity are named all the same
		 * where nothing is free: at the spot that reaches least into other dots,
		 * nearest its own dot where it can be.
		 */
		const place = (n: MapNode, pale: boolean, insist = false) => {
			const x = sx(n);
			const y = sy(n);
			const lines = wrap(n.name);
			const amounts = pale
				? []
				: focus && n.id !== focus
					? amountsBetween(n, focus)
					: ownAmounts(n);
			const w =
				Math.max(...lines.map((l) => textWidth(l, NAME_FONT)), ...amounts.map((a) => textWidth(a, AMOUNT_FONT))) + 6;
			const h = lines.length * NAME_LINE + amounts.length * AMOUNT_LINE;
			const R = radiusOf(n) * k + 4;
			let best: { box: Rect; score: number } | null = null;
			/** The free spot with the fewest lines through it; moving one step further out counts as a little over half a line. */
			let clear: { box: Rect; score: number } | null = null;
			const group = groupOf(n.id);
			// A fund's investors and companies are packed tight, and a name that must be given looks further for a clear spot: one more distance out.
			const gaps = rules.memberOf.has(n.id) || insist ? [0, 8, 18, 30] : [0, 8, 18];
			gaps: for (const [step, gap] of gaps.entries()) {
				let options = spots(R + gap, w, h);
				if (R >= 26) options = BESIDE_FIRST.map((i) => options[i]);
				for (const [dx, dy] of options) {
					const box = { x0: x + dx - w / 2, x1: x + dx + w / 2, y0: y + dy - h / 2, y1: y + dy + h / 2 };
					if (blocked(box, group)) continue;
					const over = overDots(box);
					const stray = strays(box, n.id);
					if (!over && !stray) {
						const score = lineHits(box) + step * 0.6;
						if (!clear || score < clear.score) clear = { box, score };
						if (score === step * 0.6) break gaps;
						continue;
					}
					if (!insist || clear) continue;
					// A spot nearer another dot is taken only when no other spot is free at all, and then the least misleading one.
					const score = over + (stray ? 1e6 + 100 * stray : 0);
					if (!best || score < best.score) best = { box, score };
				}
			}
			if (clear) best = clear;
			if (!best) return false;
			const { box } = best;
			boxes.push({ ...box, group });
			// A name beside a dot starts right next to it.
			const anchor = box.x0 >= x ? 'start' : box.x1 <= x ? 'end' : 'middle';
			names.push({ id: n.id, lines, amounts, box, pale, anchor });
			return true;
		};

		// Rule 6: under a relationship filter, the centres of groups (three or more of its lines) first.
		const count = new Map<string, number>();
		if (!view.focusNeighbourhood && !view.matches.size && view.highlightedTiers.size)
			for (const l of layout.links)
				if (mapView.lines.has(l.id)) {
					count.set(l.source.id, (count.get(l.source.id) ?? 0) + 1);
					count.set(l.target.id, (count.get(l.target.id) ?? 0) + 1);
				}
		const centre = (id: string) => ((count.get(id) ?? 0) >= 3 ? count.get(id)! : 0);
		const amount = (id: string) => {
			const m = money.get(id)!;
			return Math.max(m.committed, m.announced);
		};
		const degree = (id: string) => layout.byId.get(id)!.degree;
		// A group's centre in the middle shade (rule 8: a fund its companies' lines run to) is named with the first, pale.
		const order = [...full, ...[...second].filter((id) => centre(id) > 0)]
			.filter((id) => layout.byId.has(id) && view.visibleNodes.has(id))
			.sort(
				(a, b) =>
					(a === focus ? -1 : b === focus ? 1 : 0) ||
					centre(b) - centre(a) ||
					rules.rank(a) - rules.rank(b) ||
					amount(b) - amount(a) ||
					degree(b) - degree(a)
			);
		const named = new Set<string>();
		for (const id of order) {
			const pale = !full.has(id);
			if (place(layout.byId.get(id)!, pale, !pale && (rules.rank(id) <= 2 || id === focus))) named.add(id);
		}
		for (const id of [...second].sort((a, b) => degree(b) - degree(a)))
			if (!named.has(id)) place(layout.byId.get(id)!, true);
		// Rule 12: zoomed in, the background's names come in, pale: the ten best connected, then all that fit.
		if (zoomedIn) {
			const cap = k >= openingScale * 1.6 ? Infinity : 10;
			let named = 0;
			for (const n of [...layout.nodes].sort((a, b) => b.degree - a.degree)) {
				if (named >= cap) break;
				if (full.has(n.id) || second.has(n.id) || rules.memberOf.has(n.id)) continue;
				if (!view.visibleNodes.has(n.id)) continue;
				if (focus && UNFOCUSED === 'hide') continue;
				if (place(n, true)) named++;
			}
		}
		const peek = focus && UNFOCUSED === 'hide' && peekId ? layout.byId.get(peekId) : undefined;
		if (peek && !full.has(peek.id) && view.visibleNodes.has(peek.id)) place(peek, true, true);

		// With an entity open, what each of its lines means, in its middle, when the line is long enough on screen.
		if (focus && k >= openingScale * EDGE_LABEL_MIN_ZOOM && !view.tourFrame) {
			for (const link of layout.links) {
				if (linkLook(link).state !== 'on') continue;
				const g = arc(link);
				if (!g) continue;
				const text = lineCaption(link);
				const w = textWidth(text, TAG_FONT) + 4;
				if (g.len * k < w + 40) continue;
				const mx = g.mid.x * k + transform.x;
				const my = g.mid.y * k + transform.y;
				const box = { x0: mx - w / 2, x1: mx + w / 2, y0: my - 7, y1: my + 7 };
				if (blocked(box)) continue;
				boxes.push({ ...box, group: null });
				tags.push({ id: link.id, text, x: mx, y: my + 3.5 });
			}
		}
		return { names, tags };
	});

	/** When two lines join the same two entities in the same direction, the second bends more, so both stay visible. */
	const twin = new Map<string, number>();
	{
		const seen = new Map<string, number>();
		for (const l of layout.links) {
			const key = `${l.source.id}>${l.target.id}`;
			const i = seen.get(key) ?? 0;
			twin.set(l.id, i);
			seen.set(key, i + 1);
		}
	}

	const ARROW = 7;

	/**
	 * Every line is an arc from rim to rim (radius 1.6 times the distance;
	 * 0.85 for a second line between the same pair), bending clockwise from
	 * its source, and stops short of the rim by its arrowhead. A line in the
	 * background has none, so it runs to the rim.
	 */
	function arc(link: MapLink, arrow = true) {
		const s = link.source;
		const t = link.target;
		const dx = t.x - s.x;
		const dy = t.y - s.y;
		const d = Math.hypot(dx, dy) || 1;
		const R = d * (twin.get(link.id) ? 0.85 : 1.6);
		const ux = dx / d;
		const uy = dy / d;
		const h = Math.sqrt(Math.max(0, R * R - (d * d) / 4));
		const cx = (s.x + t.x) / 2 - uy * h;
		const cy = (s.y + t.y) / 2 + ux * h;
		const a0 = Math.atan2(s.y - cy, s.x - cx);
		let a1 = Math.atan2(t.y - cy, t.x - cx);
		while (a1 < a0) a1 += 2 * Math.PI;
		const b0 = a0 + (radiusOf(link.source) + inv) / R;
		const b1 = a1 - (radiusOf(link.target) + 2 * inv + (arrow ? ARROW * inv * 0.9 : 0)) / R;
		if (b1 <= b0) return null;
		const point = (a: number) => ({ x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
		const p0 = point(b0);
		const p1 = point(b1);
		return {
			d: `M${p0.x},${p0.y}A${R},${R} 0 0,1 ${p1.x},${p1.y}`,
			mid: point((b0 + b1) / 2),
			len: R * (b1 - b0),
			/** The arc as a few points along it, for finding what it runs through. */
			trace: () => Array.from({ length: 11 }, (_, i) => point(b0 + ((b1 - b0) * i) / 10))
		};
	}

	/**
	 * The order lines are painted in: faded ones under those in full colour,
	 * and within each, policy-making and other under structure under funding,
	 * the broad funding lines before the thin, so a small flow is never buried.
	 */
	const TIER_ORDER: Record<EdgeTierId, number> = { note: 0, law: 1, build: 2, pay: 3 };
	const drawn = $derived.by(() =>
		layout.links
			.map((link) => ({ link, look: linkLook(link) }))
			.filter(({ look }) => look.state !== 'hidden')
			.sort(
				(a, b) =>
					Number(a.look.opacity >= 0.5) - Number(b.look.opacity >= 0.5) ||
					TIER_ORDER[a.link.tier] - TIER_ORDER[b.link.tier] ||
					linkWidth(b.link) - linkWidth(a.link)
			)
	);
	/**
	 * Rule 15's widths, divided by the square root of the zoom. Funding and
	 * structure never fall under a pixel on screen; policy-making and other
	 * lines may, as in Open Future's prototype, so the background stays faint.
	 */
	const strokeOf = (link: MapLink) => {
		const w = linkWidth(link) / Math.sqrt(transform.k);
		return link.tier === 'pay' || link.tier === 'build' ? Math.max(w, 1 / transform.k) : w;
	};

	const BACK_GREY = '#8a8a8a';
	const BACK_WIDTH = 0.74;

	/** Rule 15: policy-making dashed, other relationships dotted. */
	const DASH: Record<EdgeTierId, string | undefined> = { pay: undefined, build: undefined, law: '5 4', note: '2 3' };
	const MARKER_TIERS: EdgeTierId[] = ['pay', 'build', 'law', 'note'];

	/** The card's widest (its max-w-64) and a generous height, for keeping it on screen. */
	const CARD_WIDTH = 256;
	const CARD_HALF_HEIGHT = 48;
	/** The row of tools across the top of the canvas; a card is kept below it. */
	const CARD_TOP = 96;
	/** How long the hover waits after the pointer leaves, so passing between circles does not flicker. */
	const CARD_LINGER_MS = 160;
	/**
	 * How long the pointer must rest on an entity before it reacts. A pointer
	 * passing over the map on its way somewhere lights nothing; moving from
	 * one entity straight to the next answers quicker.
	 */
	const HOVER_INTENT_MS = 140;
	const HOVER_NEXT_MS = 70;
	/** Only a pointer that hovers gets the card; a tap opens the panel instead. */
	const canHover = new MediaQuery('(hover: hover) and (pointer: fine)', true);

	/**
	 * A small card beside the entity under the pointer (rule 13, as before):
	 * its name, what it is and its money. A click opens the rest in the panel.
	 * Not for the selected entity, whose panel is open, and never on a touch
	 * screen.
	 */
	const hoverCard = $derived.by(() => {
		const id = view.hoveredId;
		if (!canHover.current) return null;
		if (!id || id === view.selectedId || !view.visibleNodes.has(id)) return null;
		const node = layout.byId.get(id);
		if (!node) return null;
		const x = node.x * transform.k + transform.x;
		const y = node.y * transform.k + transform.y;
		if (x < 0 || y < 0 || x > usableWidth || y > height) return null;
		const gap = radiusOf(node) * transform.k + 12;
		const right = x + gap + CARD_WIDTH <= usableWidth - 8 || x - gap - CARD_WIDTH < 8;
		return {
			node,
			left: right ? x + gap : x - gap,
			top: Math.min(Math.max(y, CARD_TOP + CARD_HALF_HEIGHT), height - 8 - CARD_HALF_HEIGHT),
			right
		};
	});

	let lingerTimer: ReturnType<typeof setTimeout> | undefined;
	let intentTimer: ReturnType<typeof setTimeout> | undefined;

	/**
	 * Hover an entity once the pointer rests on it; leaving it lets go after
	 * a beat, so crossing to the next does not flicker. With an entity open,
	 * only what it is tied to answers the pointer.
	 */
	function hoverIn(id: string) {
		clearTimeout(lingerTimer);
		clearTimeout(intentTimer);
		if (view.selectedId && !view.focusNeighbourhood?.has(id)) {
			view.hoveredId = null;
			if (UNFOCUSED === 'hide') peekId = id;
			return;
		}
		intentTimer = setTimeout(
			() => (view.hoveredId = id),
			view.hoveredId ? HOVER_NEXT_MS : HOVER_INTENT_MS
		);
	}
	function hoverOut() {
		peekId = null;
		clearTimeout(intentTimer);
		clearTimeout(lingerTimer);
		lingerTimer = setTimeout(() => (view.hoveredId = null), CARD_LINGER_MS);
	}

	function pick(node: MapNode) {
		if (view.selectedId === node.id) {
			// The open entity again: brings back its panel if it was stepped aside, or else closes it.
			if (view.panelAside) view.panelAside = false;
			else view.selectedId = null;
			return;
		}
		view.openFromCanvas(node.id);
		focusNode(node.id);
	}

	/** Rule 16: a light tint of the category's colour. */
	const tint = (color: string | undefined, share: number) =>
		`color-mix(in srgb, ${color} ${share}%, var(--color-background))`;
</script>

<div
	bind:clientWidth={width}
	bind:clientHeight={height}
	class="relative h-full w-full overflow-hidden bg-background"
>
	<!-- Clicking empty map closes the open entity; from the keyboard, Escape does (see the explore page). -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<svg
		bind:this={svgEl}
		{width}
		{height}
		role="application"
		aria-label="Network of the EU AI investment architecture"
		class="block h-full w-full cursor-grab touch-none transition-opacity duration-500 active:cursor-grabbing"
		class:opacity-0={!hasFramed}
		onclick={(event) => {
			// A click on empty map closes the open entity. A press is also how a
			// pan starts, so it waits for the click, which d3-zoom swallows after
			// a drag: moving the map only moves it.
			if (event.target === svgEl) view.selectedId = null;
		}}
	>
		<defs>
			<!-- One arrowhead per kind of line, in its colour: 7 pixels on screen at any zoom -->
			{#each MARKER_TIERS as tier (tier)}
				<marker
					id="edge-arrow-{tier}"
					viewBox="0 0 10 10"
					refX="0"
					refY="5"
					markerUnits="userSpaceOnUse"
					markerWidth={ARROW * inv}
					markerHeight={ARROW * inv}
					orient="auto-start-reverse"
				>
					<path d="M0,1 L9,5 L0,9 z" fill={TIER_STYLE[tier].color} />
				</marker>
			{/each}
			<!-- What is superseded or ended is hatched in its category's colour, at screen size -->
			{#each categories as category (category.id)}
				<pattern
					id="past-{category.id}"
					width={4 * inv}
					height={4 * inv}
					patternUnits="userSpaceOnUse"
					patternTransform="rotate(45)"
				>
					<rect width={4 * inv} height={4 * inv} fill="var(--color-background)" />
					<line x1="0" y1="0" x2="0" y2={4 * inv} stroke={category.color} stroke-width={1.2 * inv} />
				</pattern>
			{/each}
		</defs>

		{#if mounted}
		<g transform="translate({transform.x},{transform.y}) scale({transform.k})">
			<!-- Rule 10: the funding circle, behind the programmes, while one of them is in view -->
			<circle
				class="funding-circle"
				class:shown={fundingCircleShown}
				class:faint={fundingCircleFaint}
				cx={fundingCircle.x}
				cy={fundingCircle.y}
				r={fundingCircle.r}
				pointer-events="none"
			/>

			<!-- Lines: arcs from rim to rim, each with its arrowhead (rule 15) -->
			<g fill="none">
				{#each drawn as { link, look } (link.id)}
					{@const geometry = arc(link, !look.back)}
					{#if geometry}
						{@const width = strokeOf(link) * (look.back ? BACK_WIDTH : 1)}
						<!-- Each funding line in full colour is cased in the background, so where two cross they read as two. -->
						{#if link.tier === 'pay' && look.opacity >= 0.5}
							<path
								class="casing"
								d={geometry.d}
								stroke-width={width + 1.5 * inv}
								opacity={0.9 * look.opacity}
							/>
						{/if}
						<path
							class="link {link.tier}"
							d={geometry.d}
							style:--edge={look.back ? BACK_GREY : TIER_STYLE[link.tier].color}
							opacity={look.opacity}
							stroke-dasharray={look.back ? undefined : DASH[link.tier]}
							stroke-width={width}
							stroke-linecap={!look.back && link.tier === 'note' ? 'round' : undefined}
							marker-end={look.back ? undefined : `url(#edge-arrow-${link.tier})`}
						/>
					{/if}
				{/each}
			</g>

			<g pointer-events="none">
				{#each layout.nodes as node (node.id)}
					{@const category = categoryById.get(node.category)}
					{@const color = category?.color}
					{@const active = view.selectedId === node.id || view.hoveredId === node.id}
					{@const m = money.get(node.id)!}
					<!--
						Rule 14 and 16: the circle shows committed money, its rim ticked; announced
						money larger than that is the dashed ring around it, on the same scale. An
						entity with announced money only is that dashed circle. Without money, a
						plain rim. A proposal is white with a diamond; what is no longer active is
						hatched. Rims keep their width on screen at any zoom.
					-->
					{@const committed = m.committed > 0}
					{@const announcedOnly = !committed && node.ring > 0}
					{@const r = Math.max(announcedOnly ? node.ring : node.core, MIN_DOT * inv)}
					{@const grow = active ? 1.8 : 1}
					{@const fill = isPast(node)
						? `url(#past-${node.category})`
						: isHollow(node)
							? 'var(--color-background)'
							: tint(color, announcedOnly ? 14 : 34)}
					<g class="node {nodeState(node.id)}">
						{#if active}
							<circle cx={node.x} cy={node.y} r={radiusOf(node) + 6 * inv} fill={color} opacity="0.22" />
						{/if}
						{#if committed && node.ring > 0}
							<circle
								cx={node.x}
								cy={node.y}
								r={node.ring}
								fill={isPast(node) ? fill : isHollow(node) ? 'var(--color-background)' : tint(color, 14)}
								stroke={color}
								stroke-width={1.67 * inv * grow}
								stroke-dasharray="{2.5 * inv} {2.08 * inv}"
							/>
						{/if}
						<circle
							cx={node.x}
							cy={node.y}
							{r}
							{fill}
							stroke={color}
							stroke-opacity={committed || announcedOnly || isPast(node) ? 1 : 0.85}
							stroke-width={(committed ? 2.9 : announcedOnly ? 1.67 : 1.25) * inv * grow}
							stroke-dasharray={committed
								? `${inv} ${inv}`
								: announcedOnly
									? `${2.5 * inv} ${2.08 * inv}`
									: undefined}
						/>
						{#if isHollow(node)}
							<!-- The diamond is a mark of status, 2.5 to 6 pixels on screen, never a fill for a big circle. -->
							{@const q = Math.min(Math.max(r * 0.45, 2.5 * inv), 6 * inv, 13.5)}
							<path d="M{node.x},{node.y - q}L{node.x + q},{node.y}L{node.x},{node.y + q}L{node.x - q},{node.y}Z" fill={color} />
						{/if}
					</g>
				{/each}
			</g>

			<!-- Generous invisible hit targets, so small nodes stay easy to grab -->
			<g class:hidden={bare}>
				{#each layout.nodes as node (node.id)}
					{@const hidden = !view.visibleNodes.has(node.id)}
					<circle
						cx={node.x}
						cy={node.y}
						r={Math.max(node.r + 8 * inv, 14 * inv)}
						fill="transparent"
						class="node-hit cursor-pointer focus:outline-none"
						pointer-events={hidden ? 'none' : 'auto'}
						role="button"
						tabindex={hidden ? -1 : 0}
						aria-label="{node.name} — {categoryById.get(node.category)?.label}"
						onclick={(event) => {
							event.stopPropagation();
							pick(node);
						}}
						onkeydown={(event) => {
							if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								pick(node);
							}
						}}
						onmouseenter={() => hoverIn(node.id)}
						onmouseleave={hoverOut}
						onfocus={() => (view.hoveredId = node.id)}
						onblur={() => (view.hoveredId = null)}
					/>
				{/each}
			</g>
		</g>

		{/if}

		<!--
			Names last, above every mark, drawn in screen space at a fixed size:
			zooming only moves them, it never resizes or reflows text.
		-->
		<g pointer-events="none">
			{#each captions.tags as tag (tag.id)}
				<text class="edge-label" x={tag.x} y={tag.y} text-anchor="middle">{tag.text}</text>
			{/each}
			{#each captions.names as name (name.id)}
				{@const node = layout.byId.get(name.id)!}
				{@const x = name.anchor === 'start' ? name.box.x0 + 3 : name.anchor === 'end' ? name.box.x1 - 3 : (name.box.x0 + name.box.x1) / 2}
				<text
					class="label"
					class:pale={name.pale}
					class:dim={name.pale && UNFOCUSED === 'dim' && !!view.focusNeighbourhood}
					class:quiet-amounts={calm.has('ink')}
					text-anchor={name.anchor}
					fill={CATEGORY_INK[node.category]}
				>
					{#each name.lines as line, i (i)}
						<tspan {x} y={name.box.y0 + 12 + i * NAME_LINE}>{line}</tspan>
					{/each}
					{#each name.amounts as amount, j (j)}
						<tspan
							class="label-amount"
							{x}
							y={name.box.y0 + 12 + name.lines.length * NAME_LINE - 1 + j * AMOUNT_LINE}>{amount}</tspan
						>
					{/each}
				</text>
			{/each}
		</g>
	</svg>

	{#if hoverCard}
		{@const { node, left, top, right } = hoverCard}
		{@const amount = labelledCaption(node)}
		{#key node.id}
			<!-- Pointer only, and never in the way: the circle under it takes the click. -->
			<div
				class="hover-card pointer-events-none absolute z-10 flex max-w-64 flex-col gap-1 border border-foreground bg-background px-3 py-2 text-xs leading-snug"
				style:left="{left}px"
				style:top="{top}px"
				style:translate={right ? '0 -50%' : '-100% -50%'}
				aria-hidden="true"
			>
				<span class="font-display text-sm font-bold wrap-break-word">{node.name}</span>
				<span class="flex items-center gap-2 text-foreground/75">
					<NodeDot {node} />
					{categoryById.get(node.category)?.label}
				</span>
				{#if amount}
					<span class="font-semibold tabular-nums">{amount}</span>
				{/if}
			</div>
		{/key}
	{/if}
</div>

<style>
	/* Rule 10: the funding circle, the capital orange at 6%. */
	.funding-circle {
		fill: var(--color-graph-money);
		opacity: 0;
		transition: opacity 500ms ease;
	}
	.funding-circle.shown {
		opacity: 0.06;
	}
	.funding-circle.shown.faint {
		opacity: 0.03;
	}

	.casing {
		fill: none;
		stroke: var(--color-background);
		transition: opacity 260ms ease;
	}

	.hover-card {
		animation: card-in 140ms ease-out 160ms both;
	}
	@keyframes card-in {
		from {
			opacity: 0;
			transform: translateY(2px);
		}
	}

	/* In its kind's colour at every strength, as in Open Future's rules; only the opacity changes. */
	.link {
		stroke: var(--edge);
		/* No stroke-width here: widths follow the zoom every frame, and easing
		   them would make every line trail behind the map. */
		transition: opacity 260ms ease;
	}

	/* Rule 16: full colour, the middle shade at 45%, faded at 18%. */
	.node {
		transition: opacity 260ms ease;
	}
	.node.mid {
		opacity: 0.45;
	}
	.node.off {
		opacity: 0.18;
	}
	.node.hidden {
		opacity: 0;
	}

	.label {
		font-size: 11.5px;
		font-weight: 500;
		user-select: none;
		/* A knock-out halo keeps names legible wherever they cross a line. */
		paint-order: stroke;
		stroke: var(--color-background);
		stroke-width: 3px;
		stroke-linejoin: round;
		/* A name earned by zooming in fades up rather than popping in. */
		animation: label-in 220ms ease;
	}
	@keyframes label-in {
		from {
			opacity: 0;
		}
	}
	/* Rule 12: the background's names, and the middle shade's, in a paler colour. */
	.label.pale {
		opacity: 0.45;
	}
	/* ?unfocused=dim: with an entity open, the names of entities not tied to it. */
	.label.pale.dim {
		opacity: 0.1;
	}

	.label-amount {
		font-size: 11px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		fill: var(--color-foreground);
	}
	/* ?calm=ink: the amounts a step behind the names. */
	.quiet-amounts .label-amount {
		font-weight: 500;
		fill: var(--color-muted-foreground);
	}

	.edge-label {
		font-size: 10px;
		font-weight: 500;
		fill: var(--color-muted-foreground);
		paint-order: stroke;
		stroke: var(--color-background);
		stroke-width: 3px;
		stroke-linejoin: round;
	}
</style>
