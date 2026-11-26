<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { SvelteSet } from 'svelte/reactivity';
	import { browser } from '$app/environment';
	import { replaceState } from '$app/navigation';
	import * as Select from '$lib/components/ui/select';
	import { YEAR_MAX, categoryById, nodeById, type GraphState } from '$lib/graph/graph-view.svelte.js';
	import { TIER_STYLE, timelineStanding } from '$lib/graph/marks';
	import {
		AXIS_YEARS,
		BAR,
		CHILD_ROW,
		ROW,
		STRIP,
		TICK,
		buildTimeline,
		connectorsFor,
		nameWidth,
		type Anchor,
		type Grouping,
		type TimelineConnector,
		type TimelineGroup,
		type TimelineMark
	} from '$lib/graph/timeline-layout';
	import type { GraphNode } from '$lib/graph/types';

	let {
		view,
		/** The marks alone, for a picture (the hidden share-card page): no names, no lane names or years. */
		bare = false
	}: { view: GraphState; bare?: boolean } = $props();

	/**
	 * Time runs left to right at every width. On a desktop the record fits the
	 * screen; below a comfortable width per year it scrolls sideways instead,
	 * with the lane names pinned on the left and the years pinned on top.
	 */
	let scroller = $state<HTMLElement | null>(null);
	let scrollLeft = $state(0);
	let width = $state(0);
	let height = $state(0);

	const narrow = $derived(width < 640);
	const LANE_LABEL = $derived(bare ? 0 : narrow ? 128 : 196);
	const AXIS = 60;
	const PAD_END = 20;
	const PAD_BOTTOM = 48;
	const MIN_PER_YEAR = 80;

	/**
	 * A pinch, or ⌘/ctrl and the wheel, magnifies the chart as a whole, like a
	 * map; the fit button takes it back to the whole record. The years and the
	 * lane names stay at screen size so they remain readable.
	 */
	const MIN_ZOOM = 1;
	const MAX_ZOOM = 4;
	let zoomK = $state(1);

	const perYear = $derived(
		Math.max(MIN_PER_YEAR, (width - LANE_LABEL - PAD_END) / (AXIS_YEARS + 0.1))
	);

	async function zoomBy(factor: number, aroundClientX: number, aroundClientY: number) {
		if (!scroller) return;
		// A hand on the zoom: any glide stops, and the zoom is the reader's to keep.
		framing++;
		framedIn = false;
		const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoomK * factor));
		if (next === zoomK) return;
		const rect = scroller.getBoundingClientRect();
		const screenX = aroundClientX - rect.left - LANE_LABEL;
		const screenY = aroundClientY - rect.top - AXIS;
		const chartX = (scroller.scrollLeft + screenX) / zoomK;
		const chartY = (scroller.scrollTop + screenY) / zoomK;
		zoomK = next;
		await tick();
		scroller.scrollLeft = Math.max(0, chartX * next - screenX);
		scroller.scrollTop = Math.max(0, chartY * next - screenY);
		scrollLeft = scroller.scrollLeft;
	}

	/** Zoom a step in or out about the middle of the view, from the zoom buttons. */
	export function zoomStep(factor: number) {
		if (!scroller) return;
		const rect = scroller.getBoundingClientRect();
		zoomBy(factor, rect.left + LANE_LABEL + (rect.width - LANE_LABEL) / 2, rect.top + AXIS + (rect.height - AXIS) / 2);
	}

	export const controls = {
		get canZoomIn() {
			return zoomK < MAX_ZOOM - 0.01;
		},
		get canZoomOut() {
			return zoomK > MIN_ZOOM + 0.01;
		}
	};

	/** The whole record across the screen again, from its first year. */
	export async function fit() {
		framing++;
		framedIn = false;
		zoomK = 1;
		await tick();
		scroller?.scrollTo({ left: 0, behavior: 'smooth' });
	}

	// Registered by hand: the handler must not be passive, or the browser
	// zooms the whole page as well.
	$effect(() => {
		const el = scroller;
		if (!el) return;
		const onWheel = (event: WheelEvent) => {
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			zoomBy(Math.exp(-event.deltaY * 0.01), event.clientX, event.clientY);
		};
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});

	/** Category lanes go by a shorter name on a phone; themes keep theirs. */
	const SHORT_LABEL: Record<string, string> = {
		institutions: 'Institutions',
		legal: 'Milestones',
		capital: 'Capital',
		infrastructure: 'Infrastructure'
	};

	const collapsed = new SvelteSet<string>();
	const openGroups = new SvelteSet<string>();

	/**
	 * A lane is at least as tall as its name, measured at screen size, so in
	 * chart units it shrinks as the chart is zoomed.
	 */
	let headHeights = $state<Record<string, number>>({});

	/**
	 * One lane per category, or one per theme. Kept in the URL (?by=theme) so
	 * a link opens the timeline it was sent from.
	 */
	let grouping = $state<Grouping>(
		browser && new URLSearchParams(location.search).get('by') === 'theme' ? 'theme' : 'category'
	);
	const GROUPINGS: { value: Grouping; label: string }[] = [
		{ value: 'category', label: 'By category' },
		{ value: 'theme', label: 'By theme' }
	];
	function regroup(next: Grouping) {
		grouping = next;
		const url = new URL(location.href);
		if (next === 'theme') url.searchParams.set('by', 'theme');
		else url.searchParams.delete('by');
		replaceState(url, {});
	}

	/** A banded lane's bands start below its name, however many lines the name takes. */
	const headRoom = (id: string) => Math.max(0, (headHeights[id] ?? 0) - 8) / zoomK;
	const layout = $derived(
		width ? buildTimeline(perYear, collapsed, openGroups, grouping, headRoom) : null
	);
	/**
	 * The chart draws itself in when it first opens, each entity arriving in
	 * the order it began: the earliest years first, the latest last, the story
	 * told in order. Entities that began together arrive together, a beat
	 * apart down the rows. Each is a CSS animation the compositor runs, so it
	 * stays smooth while the chart is still being laid out (see `.entering`).
	 * Once only; not when it opens on an entity, and cut short the moment one
	 * is picked. Under reduced motion the chart only fades in.
	 */
	/** The years the arrivals spread over: from the first on screen to the last. */
	const STAGGER_SPAN = 900;
	/** Down the rows, within one year. */
	const STAGGER_ROWS = 160;
	/** How long each entity takes to arrive. */
	const ARRIVE = 420;
	/** What is on screen when the chart opens, in chart units, while it draws in; null once drawn. */
	let entering = $state<{ x: number; width: number; height: number } | null>(null);
	let entered = false;
	$effect(() => {
		if (entered || !layout) return;
		entered = true;
		untrack(() => {
			// Arriving with an entity open, the chart is there at once, the entity framed.
			if (bare || view.selectedId) return;
			entering = { x: chartLeft, width: (width - LANE_LABEL) / zoomK, height: chartHeight };
			setTimeout(() => (entering = null), STAGGER_SPAN + STAGGER_ROWS + ARRIVE);
		});
	});
	$effect(() => {
		if (view.selectedId && entering) entering = null;
	});
	/** When an entity starting at `x`, on row `y`, arrives. */
	function arrival(x: number, y: number) {
		if (!entering) return 0;
		const when = Math.min(1, Math.max(0, (x - entering.x) / entering.width));
		const row = Math.min(1, Math.max(0, y / entering.height));
		return Math.round(when * STAGGER_SPAN + row * STAGGER_ROWS);
	}

	let chart = $state<SVGSVGElement | null>(null);
	/** The chart itself, for exporting as a picture. */
	export function drawing() {
		return chart;
	}

	const laneHeight = (id: string, own: number) =>
		Math.max(own * zoomK, (headHeights[id] ?? 0) + 16);
	const laneBoxes = $derived.by(() => {
		const boxes = new Map<string, { top: number; height: number; shift: number }>();
		if (!layout) return boxes;
		let top = 0;
		for (const lane of layout.lanes) {
			const h = laneHeight(lane.id, lane.height);
			boxes.set(lane.id, { top, height: h, shift: top - lane.y0 * zoomK });
			top += h;
		}
		return boxes;
	});
	const screenHeight = $derived([...laneBoxes.values()].reduce((s, b) => s + b.height, 0));
	/** Where a chart y lands on screen, the lanes stretched to their names. */
	const laneShift = (lane: number) =>
		layout ? (laneBoxes.get(layout.lanes[lane].id)?.shift ?? 0) / zoomK : 0;

	const chartWidth = $derived((layout?.width ?? 0) + PAD_END);
	const chartHeight = $derived(
		Math.max((height - AXIS) / zoomK, screenHeight / zoomK + PAD_BOTTOM)
	);
	const chartLeft = $derived(scrollLeft / zoomK);

	function toggleLane(id: string) {
		if (collapsed.has(id)) collapsed.delete(id);
		else collapsed.add(id);
	}

	function toggleGroup(id: string) {
		if (openGroups.has(id)) openGroups.delete(id);
		else openGroups.add(id);
	}

	// A phone opens on the latest years, where most of the record is.
	let opened = false;
	$effect(() => {
		if (opened || !layout || !scroller) return;
		opened = true;
		if (narrow) scroller.scrollLeft = layout.x(Date.parse(`${YEAR_MAX - 2}-01-01`));
	});

	// An investment picked from the search opens its group, so it can be seen.
	$effect(() => {
		const id = view.selectedId;
		for (const group of (id && layout?.foldedInto.get(id)) || []) openGroups.add(group);
	});

	/**
	 * The timeline has no filters of its own: what you are looking at, and the
	 * search, light their entities and dim the rest.
	 */
	function emphasised(id: string) {
		if (view.focusNeighbourhood) return view.focusNeighbourhood.has(id);
		if (view.matches.size) return view.matches.has(id);
		return true;
	}
	const dimming = $derived(view.focusNeighbourhood !== null || view.matches.size > 0);
	const isActive = (id: string) => view.selectedId === id || view.hoveredId === id;
	const colorOf = (node: GraphNode) => categoryById.get(node.category)?.color ?? 'currentColor';

	/** Only the entity you are looking at has lines; the default view has none. */
	const connectors = $derived(layout && view.focusId ? connectorsFor(layout, view.focusId) : []);

	const ARROW_LENGTH = 7.2;
	const halfHeight = (a: Anchor) => (a.kind === 'event' ? 5 : BAR / 2);
	const yOf = (a: Anchor) => a.y + laneShift(a.lane);

	function startY(c: TimelineConnector) {
		const ya = yOf(c.a);
		const yb = yOf(c.b);
		if (Math.abs(c.xa - c.xb) < 2) return ya;
		return ya + (yb > ya ? 1 : -1) * halfHeight(c.a);
	}

	/**
	 * Lines keep off the names. Between two entities at the same moment, a
	 * line swings out into the time before either begins and comes in from
	 * the left; between two moments, it leaves one mark's edge and lands on
	 * the other's.
	 */
	function connectorPath(c: TimelineConnector) {
		const { xa, xb } = c;
		const ya = yOf(c.a);
		const yb = yOf(c.b);
		const down = yb > ya ? 1 : -1;
		if (Math.abs(xa - xb) < 2) {
			const k = Math.min(70, Math.abs(yb - ya) * 0.3 + 12) + c.fan * 8;
			const tip = xb - (c.b.kind === 'event' ? halfHeight(c.b) : 1);
			const end = tip - ARROW_LENGTH;
			return `M${xa},${ya} C${xa - k},${ya} ${end - k},${yb} ${end},${yb}`;
		}
		const start = startY(c);
		const end = yb - down * (halfHeight(c.b) + ARROW_LENGTH);
		const my = (start + end) / 2;
		return `M${xa},${start} C${xa},${my} ${xb},${my} ${xb},${end}`;
	}

	/**
	 * A bar whose start has scrolled off the left edge keeps its name at the
	 * edge for as long as the rest of the bar is in view.
	 */
	function spanNameX(m: TimelineMark) {
		const start = m.x0 + (m.child ? 0 : TICK) + 4;
		if (m.clipped) return start;
		const last = m.x1 - nameWidth(m.node.name) - 6;
		return Math.max(start, Math.min(chartLeft + 6, last));
	}

	/** A name cut to its bar, when a successor follows in the same row. */
	function fitted(m: TimelineMark) {
		const name = m.node.name;
		if (!m.clipped) return name;
		const room = m.x1 - spanNameX(m) - 4;
		if (nameWidth(name) <= room) return name;
		let n = name.length;
		while (n > 1 && nameWidth(`${name.slice(0, n)}…`) > room) n--;
		return room < 16 ? '' : `${name.slice(0, n).trimEnd()}…`;
	}

	type Rect = { x0: number; y0: number; x1: number; y1: number };
	const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

	/** A collapsed lane names only what you are looking at, where the name fits. */
	const floating = $derived.by(() => {
		const out = new Map<string, Rect>();
		if (!layout) return out;
		const placed: Rect[] = [];
		const wanted = layout.marks.filter(
			(m) => !m.named && (isActive(m.node.id) || (dimming && emphasised(m.node.id)))
		);
		wanted.sort((a, b) => Number(isActive(b.node.id)) - Number(isActive(a.node.id)));
		for (const m of wanted) {
			const w = nameWidth(m.node.name);
			const y = m.y + laneShift(m.lane);
			const box = { x0: m.x0 + 7, y0: y - 8, x1: m.x0 + 7 + w, y1: y + 8 };
			if (!isActive(m.node.id) && placed.some((p) => overlaps(box, p))) continue;
			placed.push(box);
			out.set(m.key, box);
		}
		return out;
	});

	function pick(node: GraphNode) {
		if (view.selectedId === node.id) {
			// The open entity again: brings back its panel if it was stepped aside, or else closes it.
			if (view.panelAside) view.panelAside = false;
			else view.selectedId = null;
			return;
		}
		view.openFromCanvas(node.id);
		focusNode(node.id);
	}

	/** Bumped by every glide and every hand on the zoom: a glide that is no longer the latest stops. */
	let framing = 0;
	/** Whether the zoom now is one framing an entity chose, rather than the reader. */
	let framedIn = false;

	/**
	 * Closing an entity the timeline zoomed in on zooms back out to the whole
	 * record, about the middle of the view, so the rest of the timeline is
	 * there again. A zoom the reader chose stays.
	 */
	$effect(() => {
		if (view.selectedId || !framedIn || !scroller) return;
		untrack(() => {
			framedIn = false;
			const viewW = scroller!.clientWidth - LANE_LABEL;
			const viewH = scroller!.clientHeight - AXIS;
			const midX = (scroller!.scrollLeft + viewW / 2) / zoomK;
			const midY = (scroller!.scrollTop + viewH / 2) / zoomK;
			glide(
				MIN_ZOOM,
				() => ({
					left: Math.max(0, midX * zoomK - viewW / 2),
					top: Math.max(0, midY * zoomK - viewH / 2)
				}),
				++framing
			);
		});
	});
	/** Framing an entity zooms in no further than this: past it the names grow larger than they help. */
	const FRAME_MAX_ZOOM = 2;
	/**
	 * Frame an entity: centred on screen, zoomed (up to twice the whole-record
	 * scale) so it and the ends of its lines fill the view as fully as they can. Where they cannot all fit
	 * even at the whole-record zoom, the entity itself is centred. The zoom
	 * and the scroll glide together; under reduced motion they jump.
	 */
	export async function focusNode(id: string) {
		const groups = layout?.foldedInto.get(id) ?? [];
		if (groups.length) {
			for (const group of groups) openGroups.add(group);
			await tick();
		}
		const run = ++framing;
		// Opening the panel narrows the chart a frame or two later, and the
		// rows re-pack to the new width: frame what is there once it settles.
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		if (!layout || !scroller || run !== framing) return;
		if (!layout.marks.some((mark) => mark.node.id === id)) return;
		let viewW = scroller.clientWidth - LANE_LABEL;
		let viewH = scroller.clientHeight - AXIS;

		/** What to frame, in chart units along time and in screen pixels down the lanes at the zoom now. */
		const extent = () => {
			// Looked up afresh: the layout is rebuilt whenever the zoom or the width changes.
			const m = layout!.marks.find((mark) => mark.node.id === id)!;
			const own = m.kind === 'event' ? m.x0 + 8 + nameWidth(m.node.name) : Math.max(m.x1, m.x0 + 120);
			const ownY = (m.y + laneShift(m.lane)) * zoomK;
			let x0 = m.x0;
			let x1 = own;
			let y0 = ownY;
			let y1 = ownY;
			for (const c of layout ? connectorsFor(layout, id) : []) {
				const [far, x] = c.a.id === m.key || c.link.source === id ? [c.b, c.xb] : [c.a, c.xa];
				x0 = Math.min(x0, x);
				x1 = Math.max(x1, x + 60);
				const y = (far.y + laneShift(far.lane)) * zoomK;
				y0 = Math.min(y0, y);
				y1 = Math.max(y1, y);
			}
			return { x0, x1, y0, y1, ownX: (m.x0 + Math.min(own, m.x0 + viewW / zoomK)) / 2, ownY };
		};

		const PAD = 48;
		const box = extent();
		const fitX = (viewW - PAD * 2) / Math.max(1, box.x1 - box.x0);
		const fitY = (viewH - PAD * 2) / Math.max(1, (box.y1 - box.y0) / zoomK + ROW * 2);
		const target = Math.min(FRAME_MAX_ZOOM, Math.max(MIN_ZOOM, Math.min(fitX, fitY)));

		/** Where the scroll should be at a zoom: the box centred, or the entity when the box does not fit. */
		const aim = () => {
			viewW = scroller!.clientWidth - LANE_LABEL;
			viewH = scroller!.clientHeight - AXIS;
			const e = extent();
			const fits = (e.x1 - e.x0) * zoomK <= viewW - PAD && e.y1 - e.y0 <= viewH - PAD;
			const cx = fits ? ((e.x0 + e.x1) / 2) * zoomK : e.ownX * zoomK;
			const cy = fits ? (e.y0 + e.y1) / 2 : e.ownY;
			return { left: Math.max(0, cx - viewW / 2), top: Math.max(0, cy - viewH / 2) };
		};

		framedIn = target > MIN_ZOOM + 0.01;
		glide(target, aim, run);
	}

	/**
	 * Zoom and scroll together to `target`, ending wherever `aim` says at that
	 * zoom, from the middle of the view as it is now. Under reduced motion it
	 * jumps there. A later glide or a hand on the zoom stops it.
	 */
	function glide(
		target: number,
		aim: () => { left: number; top: number },
		run: number
	) {
		if (!scroller) return;
		const viewW = scroller.clientWidth - LANE_LABEL;
		const viewH = scroller.clientHeight - AXIS;
		const from = { k: zoomK, left: scroller.scrollLeft, top: scroller.scrollTop };
		// The chart point at the middle of the view when the glide starts.
		const midX = (from.left + viewW / 2) / from.k;
		const midY = (from.top + viewH / 2) / from.k;
		const place = async (t: number) => {
			zoomK = from.k + (target - from.k) * t;
			await tick();
			if (!scroller || run !== framing) return;
			const end = aim();
			const startLeft = midX * zoomK - viewW / 2;
			const startTop = midY * zoomK - viewH / 2;
			scroller.scrollLeft = Math.max(0, startLeft + (end.left - startLeft) * t);
			scroller.scrollTop = Math.max(0, startTop + (end.top - startTop) * t);
			scrollLeft = scroller.scrollLeft;
		};
		if (prefersReducedMotion.current) return place(1);
		const DURATION = 520;
		const start = performance.now();
		const ease = (t: number) => 1 - (1 - t) ** 3;
		const step = async (now: number) => {
			if (run !== framing) return;
			const t = Math.min(1, (now - start) / DURATION);
			await place(ease(t));
			if (t < 1) requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	}

	function hitBox(m: TimelineMark): Rect {
		const h = m.named ? (m.child ? CHILD_ROW : ROW) : STRIP;
		const y = m.y + laneShift(m.lane);
		const name = m.named && !m.clipped ? nameWidth(m.node.name) + 12 : 0;
		const y0 = y - h / 2;
		const y1 = y + h / 2;
		if (m.flip) return { x0: m.x0 - name, y0, x1: m.x0 + 7, y1 };
		if (m.kind === 'event') return { x0: m.x0 - 7, y0, x1: m.x0 + Math.max(7, name), y1 };
		return { x0: m.x0, y0, x1: Math.max(m.x1, m.x0 + name), y1 };
	}

	const groupEmphasised = (g: TimelineGroup) => g.memberIds.some(emphasised);

	/** The merged bars pour into their successor through a ribbon, one per bar. */
	function pourPath(from: TimelineMark, into: TimelineMark) {
		const ya = from.y + laneShift(from.lane);
		const yb = into.y + laneShift(into.lane);
		const h = BAR / 2;
		const xa = from.x1;
		const xb = into.x0;
		const mid = (xa + xb) / 2;
		return `M${xa},${ya - h} C${mid},${ya - h} ${mid},${yb - h} ${xb},${yb - h} V${yb + h} C${mid},${yb + h} ${mid},${ya + h} ${xa},${ya + h} Z`;
	}

	const categoryIds = ['institutions', 'legal', 'capital', 'infrastructure'] as const;
</script>

{#snippet hit(node: GraphNode, box: Rect)}
	<rect
		x={box.x0}
		y={box.y0}
		width={box.x1 - box.x0}
		height={box.y1 - box.y0}
		fill="transparent"
		class="cursor-pointer focus:outline-none"
		role="button"
		tabindex="0"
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
		onmouseenter={() => (view.hoveredId = node.id)}
		onmouseleave={() => (view.hoveredId = null)}
		onfocus={() => (view.hoveredId = node.id)}
		onblur={() => (view.hoveredId = null)}
	/>
{/snippet}

<div
	bind:this={scroller}
	bind:clientWidth={width}
	bind:clientHeight={height}
	class={[
		'relative isolate h-full w-full overflow-auto overscroll-contain bg-background',
		!bare && 'border-t border-brand-line/50'
	]}
	class:bare
	onscroll={() => (scrollLeft = scroller?.scrollLeft ?? 0)}
>
	{#if layout}
		<div class="relative" style:width="{LANE_LABEL + chartWidth * zoomK}px">
			<div class="sticky top-0 z-20 flex border-b border-brand-line/50 bg-background" class:hidden={bare}>
				<!-- How the lanes are cut: by category, or by theme. -->
				<div class="sticky left-0 z-10 flex shrink-0 items-center border-r border-brand-line/50 bg-background px-2 md:px-3" style:width="{LANE_LABEL}px">
					<Select.Root type="single" value={grouping} onValueChange={(next) => regroup(next as Grouping)}>
						<Select.Trigger variant="canvas" aria-label="Group the timeline">
							{GROUPINGS.find((g) => g.value === grouping)?.label}
						</Select.Trigger>
						<Select.Content variant="canvas" align="start">
							{#each GROUPINGS as g (g.value)}
								<Select.Item value={g.value} label={g.label} />
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
				<svg width={chartWidth * zoomK} height={AXIS} class="block shrink-0">
					<g aria-hidden="true">
						{#each layout.years as mark (mark.year)}
							<line x1={mark.x * zoomK} x2={mark.x * zoomK} y1="0" y2={AXIS} class="year-rule" />
							<text x={mark.x * zoomK + 6} y="24" class="year-label">{mark.year}</text>
						{/each}
					</g>
					{#each layout.eras as era (era.node.id)}
						{@const x0 = era.x0 * zoomK}
						{@const x1 = era.x1 * zoomK}
						{@const label = era.node.aliases[0] ?? era.node.name}
						<path
							d="M{x0},{AXIS} V{AXIS - 15} H{x1 - 1}{era.open ? '' : ` V${AXIS}`}"
							class="era-bracket"
							class:on={isActive(era.node.id)}
						/>
						<text
							x={Math.max(x0 + 8, Math.min(scrollLeft + 8, x1 - nameWidth(label) - 8))}
							y={AXIS - 11}
							class="era-label"
							class:on={isActive(era.node.id)}
							paint-order="stroke"
							role="button"
							tabindex="0"
							aria-label="{era.node.name}: select the budget framework"
							onclick={() => pick(era.node)}
							onkeydown={(event) => {
								if (event.key === 'Enter' || event.key === ' ') {
									event.preventDefault();
									pick(era.node);
								}
							}}
							onmouseenter={() => (view.hoveredId = era.node.id)}
							onmouseleave={() => (view.hoveredId = null)}
							onfocus={() => (view.hoveredId = era.node.id)}
							onblur={() => (view.hoveredId = null)}
						>
							{label}
						</text>
					{/each}
					<!-- Where the record stands today -->
					<line x1={layout.today * zoomK} x2={layout.today * zoomK} y1="30" y2={AXIS} class="today-rule" />
					<text x={layout.today * zoomK - 4} y="40" text-anchor="end" class="today-label">Today</text>
				</svg>
			</div>

			<div class="flex">
				<div
					class:hidden={bare}
					class="sticky left-0 z-10 shrink-0 border-r border-brand-line/50 bg-background"
					style:width="{LANE_LABEL}px"
					style:height="{chartHeight * zoomK}px"
				>
					{#each layout.lanes as lane, i (lane.id)}
						{@const box = laneBoxes.get(lane.id)}
						<div
							class="absolute inset-x-0 border-b border-brand-line/50"
							class:bg-muted={i % 2 === 1}
							style:top="{box?.top ?? 0}px"
							style:height="{box?.height ?? 0}px"
						>
							<div bind:offsetHeight={headHeights[lane.id]} class="flex flex-col gap-3 px-2 pt-3 md:px-3">
								<button
									type="button"
									class="group/lane flex items-start gap-2 text-left"
									onclick={() => toggleLane(lane.id)}
									aria-expanded={!lane.collapsed}
									title={lane.description ?? (lane.collapsed ? 'Show every entry' : 'Collapse to one strip')}
								>
									<ChevronDownIcon
										class="mt-0.5 size-4 shrink-0 text-foreground/60 transition-transform {lane.collapsed ? '-rotate-90' : ''}"
										strokeWidth={1.5}
									/>
									<span
										class="min-w-0 text-sm leading-tight font-semibold text-balance group-hover/lane:underline"
										style:color={lane.ink}
									>
										{narrow ? (SHORT_LABEL[lane.id] ?? lane.label) : lane.label}
										<span class="ml-0.5 font-normal text-foreground/50 tabular-nums">{lane.count}</span>
									</span>
								</button>
							</div>
							<!-- The kinds of policy milestone, or a theme's categories: names, not buttons, each level with the first row of its band. -->
							{#each lane.bands as band, j (band.key)}
								<div
									class={[
										'absolute right-0 left-2 flex items-start pt-0.5 text-xs leading-snug',
										band.color ? 'md:left-3' : 'md:left-9',
										j < lane.bands.length - 1 && 'border-b border-brand-line/50'
									]}
									style:top="{(band.y0 - lane.y0) * zoomK}px"
									style:height="{band.height * zoomK}px"
								>
									{#if band.color}
										<span class="mt-1.5 mr-2 size-2 shrink-0 rounded-full" style:background-color={band.color}></span>
									{/if}
									<span class="truncate pr-2" title={band.label}>
										{narrow && band.color ? (SHORT_LABEL[band.key] ?? band.label) : band.label}
									</span>
								</div>
							{/each}
						</div>
					{/each}
				</div>

				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
				<svg
					bind:this={chart}
					width={chartWidth * zoomK}
					height={chartHeight * zoomK}
					viewBox="0 0 {chartWidth} {chartHeight}"
					role="application"
					aria-label="Timeline of the EU's AI industrial policy"
					class="block shrink-0"
					onclick={(event) => {
						// A click, not a press: scrolling the chart by touch must not close the entity.
						if ((event.target as Element).tagName === 'svg') view.selectedId = null;
					}}
				>
					<defs>
						{#each ['edge', 'pay'] as kind (kind)}
							<marker
								id="timeline-arrow-{kind}"
								viewBox="0 0 10 10"
								refX="0"
								refY="5"
								markerUnits="userSpaceOnUse"
								markerWidth="8"
								markerHeight="8"
								orient="auto-start-reverse"
							>
								<path d="M0,1 L9,5 L0,9 z" class="arrow {kind}" />
							</marker>
						{/each}
						{#each categoryIds as id (id)}
							{@const color = categoryById.get(id)?.color}
							<pattern id="dropped-{id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
								<line x1="0" y1="0" x2="0" y2="5" stroke={color} stroke-opacity="0.5" stroke-width="1.5" />
							</pattern>
							<!-- A ribbon picks up its bar's own tint, so there is no seam where the bar ends, and deepens into the successor. -->
							<linearGradient id="pour-{id}" x1="0" x2="1" y1="0" y2="0">
								<stop offset="0" stop-color={color} stop-opacity="0.25" />
								<stop offset="1" stop-color={color} />
							</linearGradient>
						{/each}
					</defs>

					{#each layout.lanes as lane, i (lane.id)}
						{@const box = laneBoxes.get(lane.id)}
						<rect
							x="0"
							y={(box?.top ?? 0) / zoomK}
							width={chartWidth}
							height={(box?.height ?? 0) / zoomK}
							class="lane"
							class:alt={i % 2 === 1}
						/>
						<line x1="0" x2={chartWidth} y1={((box?.top ?? 0) + (box?.height ?? 0)) / zoomK} y2={((box?.top ?? 0) + (box?.height ?? 0)) / zoomK} class="lane-rule" />
					{/each}

					<!-- Budget frameworks: the period the programmes live inside -->
					{#each layout.eras as era (era.node.id)}
						<g class="era" class:on={isActive(era.node.id)} class:off={dimming && !emphasised(era.node.id)}>
							<rect x={era.x0} y="0" width={era.x1 - era.x0} height={screenHeight / zoomK} class="era-band" />
							<line x1={era.x0} x2={era.x0} y1="0" y2={screenHeight / zoomK} class="era-edge" />
							{#if !era.open}
								<line x1={era.x1} x2={era.x1} y1="0" y2={screenHeight / zoomK} class="era-edge" />
							{/if}
						</g>
					{/each}

					{#each layout.years as mark (mark.year)}
						<line x1={mark.x} x2={mark.x} y1="0" y2={screenHeight / zoomK} class="year-rule" />
					{/each}
					<line x1={layout.today} x2={layout.today} y1="0" y2={screenHeight / zoomK} class="today-rule" />

					<g pointer-events="none">
						{#each layout.merges as merge (merge.target.node.id)}
							{#each merge.sources as source (source.node.id)}
								<path
									d={pourPath(source, merge.target)}
									fill="url(#pour-{merge.target.node.category})"
									class="mark {dimming && !emphasised(merge.target.node.id) ? 'off' : ''}"
									class:entering={!!entering}
									style:animation-delay="{arrival(merge.target.x0, merge.target.y)}ms"
								/>
							{/each}
						{/each}
					</g>

					{#each layout.groups as g (g.id)}
						{@const y = g.y + laneShift(g.lane)}
						{@const color = categoryById.get(nodeById.get(g.memberIds[0])?.category ?? 'capital')?.color}
						{@const tx = Math.max(g.x0 + TICK + 4, Math.min(chartLeft + 6, g.x1 - nameWidth(g.label) - 80))}
						{@const ax = tx + nameWidth(g.label) + 5}
						{@const cx = ax + 12 + nameWidth(`${g.count} entities`) + 5}
						<g
							class="mark group-bar cursor-pointer focus:outline-none {dimming && !groupEmphasised(g) ? 'off' : ''}"
							class:entering={!!entering}
							style:animation-delay="{arrival(g.x0, y)}ms"
							role="button"
							tabindex="0"
							aria-expanded={g.open}
							aria-label="{g.label}: {g.count} entities. {g.open ? 'Fold' : 'Show'} them"
							onclick={() => toggleGroup(g.id)}
							onkeydown={(event) => {
								if (event.key === 'Enter' || event.key === ' ') {
									event.preventDefault();
									toggleGroup(g.id);
								}
							}}
						>
							<rect x={g.x0} y={y - BAR / 2} width={g.x1 - g.x0} height={BAR} fill={color} fill-opacity="0.25" />
							<rect x={g.x0} y={y - BAR / 2} width={TICK} height={BAR} fill={color} />
							<text x={tx} y={y + 4} class="name">{g.label}</text>
							<!-- An arrow and the count, then the chevron that opens or folds them -->
							<path d="M{ax},{y} h7 M{ax + 4.5},{y - 2.5} l2.5,2.5 l-2.5,2.5" class="glyph" />
							<text x={ax + 12} y={y + 4} class="name quiet">{g.count} entities</text>
							<path
								d={g.open ? `M${cx},${y + 1.5} l3,-3 l3,3` : `M${cx},${y - 1.5} l3,3 l3,-3`}
								class="glyph"
							/>
						</g>
					{/each}

					<g pointer-events="none">
						{#each layout.marks as m (m.key)}
							{@const color = colorOf(m.node)}
							{@const active = isActive(m.node.id)}
							{@const standing = timelineStanding(m.node)}
							{@const y = m.y + laneShift(m.lane)}
							{@const h = m.named ? BAR : BAR - 6}
							{@const off = dimming && !emphasised(m.node.id)}
							<g
								class="mark {standing}"
								class:off
								class:faint={!m.named}
								class:entering={!!entering}
								style:animation-delay="{arrival(m.x0, y)}ms"
							>
								{#if m.kind === 'span'}
									{#if standing === 'planned'}
										<path
											d="M{m.x0},{y - h / 2 + 0.5} H{m.x1} M{m.x0},{y + h / 2 - 0.5} H{m.x1}"
											stroke={color}
											stroke-dasharray="3 2"
										/>
									{:else}
										<rect
											x={m.x0}
											y={y - h / 2}
											width={m.x1 - m.x0}
											height={h}
											fill={standing === 'dropped' ? `url(#dropped-${m.node.category})` : color}
											fill-opacity={standing === 'dropped' ? 1 : standing === 'ended' ? 0.1 : active ? 0.4 : 0.25}
										/>
									{/if}
									{#if !m.child}
										<rect
											x={m.x0}
											y={y - h / 2}
											width={TICK}
											height={h}
											fill={color}
											fill-opacity={standing === 'ended' ? 0.25 : standing === 'dropped' ? 0.5 : 1}
										/>
									{/if}
									{#if active}
										<rect x={m.x0} y={y - h / 2} width={m.x1 - m.x0} height={h} fill="none" stroke={color} stroke-width="1" />
									{/if}
									{#if m.named}
										<text
											x={m.flip ? m.x0 - 5 : spanNameX(m)}
											y={y + 4}
											text-anchor={m.flip ? 'end' : undefined}
											class="name"
											class:font-semibold={active}
										>
											{fitted(m)}
										</text>
									{/if}
								{:else}
									{#if active}
										<circle cx={m.x0} cy={y} r="8" fill={color} opacity="0.22" />
									{/if}
									<circle
										cx={m.x0}
										cy={y}
										r={m.named ? 4 : 3.5}
										fill={standing === 'planned' ? 'var(--color-background)' : color}
										stroke={standing === 'planned' ? color : 'none'}
										stroke-width="1.5"
									/>
									{#if m.named}
										<text
											x={m.flip ? m.x0 - 8 : m.x0 + 8}
											y={y + 4}
											text-anchor={m.flip ? 'end' : undefined}
											class="name"
											class:font-semibold={active}
										>
											{m.node.name}
										</text>
									{/if}
								{/if}
							</g>
						{/each}
					</g>

					<g fill="none" pointer-events="none">
						{#each connectors as c (c.link.id)}
							<path
								class="link {c.link.tier}"
								d={connectorPath(c)}
								stroke-dasharray={TIER_STYLE[c.link.tier].dash || undefined}
								stroke-width="1.4"
								stroke-linecap={c.link.tier === 'note' ? 'round' : undefined}
								marker-end="url(#timeline-arrow-{c.link.tier === 'pay' ? 'pay' : 'edge'})"
							/>
							<circle cx={c.xa} cy={startY(c)} r="2.5" class="link-end {c.link.tier}" />
						{/each}
					</g>

					<g pointer-events="none">
						{#each layout.marks as m (m.key)}
							{@const box = floating.get(m.key)}
							{#if box}
								<text
									x={box.x0}
									y={(box.y0 + box.y1) / 2 + 4}
									class="name floating"
									class:font-semibold={isActive(m.node.id)}
									paint-order="stroke"
								>
									{m.node.name}
								</text>
							{/if}
						{/each}
					</g>

					<g>
						{#each layout.marks as m (m.key)}
							{@render hit(m.node, hitBox(m))}
						{/each}
					</g>
				</svg>
			</div>
		</div>
	{/if}
</div>

<style>
	.lane {
		fill: transparent;
	}
	.lane.alt {
		fill: var(--color-muted);
	}
	.lane-rule {
		stroke: color-mix(in oklab, var(--color-brand-line) 50%, transparent);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	/* Today: a dashed rule down the chart, named on the axis. */
	.today-rule {
		stroke: var(--color-brand-orange);
		stroke-width: 1;
		stroke-dasharray: 3 3;
		vector-effect: non-scaling-stroke;
	}
	.today-label {
		fill: var(--color-brand-orange);
		font-size: 11px;
		font-weight: 600;
	}

	.year-rule {
		stroke: var(--color-border);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	.year-label {
		fill: var(--color-muted-foreground);
		font-size: 14px;
		font-weight: 600;
		letter-spacing: 0.02em;
		font-variant-numeric: tabular-nums;
	}

	.era-band {
		fill: var(--color-graph-era);
		transition: fill 260ms ease;
	}
	.era-edge {
		stroke: var(--color-graph-era-edge);
		stroke-width: 1;
		stroke-dasharray: 4 3;
		vector-effect: non-scaling-stroke;
	}
	.era.on .era-band {
		fill: var(--color-graph-era-strong);
	}
	.era.off {
		opacity: 0.4;
	}
	.era-bracket {
		fill: none;
		stroke: var(--color-graph-era-edge);
		stroke-width: 1;
	}
	.era-bracket.on {
		stroke: var(--color-foreground);
	}
	.era-label {
		cursor: pointer;
		fill: var(--color-muted-foreground);
		stroke: var(--color-background);
		stroke-width: 4px;
		stroke-linejoin: round;
		font-size: 12px;
		font-weight: 500;
		outline: none;
	}
	.era-label:hover,
	.era-label:focus-visible,
	.era-label.on {
		fill: var(--color-foreground);
	}

	.mark {
		transition: opacity 260ms ease;
	}
	.mark.off {
		opacity: 0.2;
	}
	.mark.faint:not(.off) {
		opacity: 0.75;
	}
	/* Ended and planned names sit a step back from what runs. */
	.mark.ended .name,
	.mark.planned .name,
	.name.quiet {
		fill: color-mix(in oklab, var(--color-foreground) 75%, transparent);
	}
	.group-bar:hover .name:first-of-type,
	.group-bar:focus-visible .name:first-of-type {
		text-decoration: underline;
	}
	.glyph {
		fill: none;
		stroke: color-mix(in oklab, var(--color-foreground) 75%, transparent);
		stroke-width: 1;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.name {
		fill: var(--color-foreground);
		font-size: 12px;
		font-weight: 400;
		user-select: none;
	}
	/* What you are looking at, in every lane it sits in. */
	.name.font-semibold {
		font-weight: 600;
	}
	.name.floating {
		stroke: var(--color-background);
		stroke-width: 3px;
		stroke-linejoin: round;
	}

	/* A picture of the marks alone: no names, nor a folded group's arrow and chevron. */
	.bare text,
	.bare .glyph {
		display: none;
	}

	/*
	 * An entity arriving as the chart draws in (see `arrival`): it fades up
	 * and settles a few units rightward into its place, as if laid down along
	 * the years. Held hidden until its turn; afterwards its own opacity (dimmed
	 * or not) takes over again, since nothing is kept from the animation.
	 */
	.entering {
		animation: arrive 420ms var(--ease-out) backwards;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: translateX(-6px);
		}
	}
	/* Under reduced motion nothing travels or waits its turn: the chart fades up at once. */
	@media (prefers-reduced-motion: reduce) {
		.entering {
			animation: arrive-still 200ms var(--ease-out) backwards;
			animation-delay: 0ms !important;
		}
	}
	@keyframes arrive-still {
		from {
			opacity: 0;
		}
	}

	.link {
		stroke: var(--color-graph-edge-strong);
	}
	.link.pay {
		stroke: var(--color-graph-money-strong);
	}
	.link-end,
	.arrow {
		fill: var(--color-graph-edge-strong);
	}
	.link-end.pay,
	.arrow.pay {
		fill: var(--color-graph-money-strong);
	}
</style>
