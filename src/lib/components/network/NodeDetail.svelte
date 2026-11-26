<script lang="ts" module>
	/** The width the panel opens at, from the design. */
	export const PANEL_DEFAULT = 444;
	const PANEL_MIN = 320;

	/**
	 * Keep a dragged width readable: never narrower than the panel's own
	 * content, never so wide that less than a strip of map is left beside it.
	 */
	export function clampPanel(width: number) {
		const room = typeof window === 'undefined' ? 1280 : window.innerWidth;
		return Math.round(Math.max(PANEL_MIN, Math.min(width, room * 0.6, 960)));
	}
</script>

<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { Button } from '$lib/components/ui/button';
	import { Toggle } from '$lib/components/ui/toggle';
	import ArrowButton from '$lib/components/home/ArrowButton.svelte';
	import EdgeSwatch from './EdgeSwatch.svelte';
	import NodeDot from './NodeDot.svelte';
	import {
		categoryById,
		data,
		edgeTierById,
		edgeTiers,
		incidentLinks,
		moneyTrail,
		neighbours,
		nodeById,
		stampById,
		type GraphState
	} from '$lib/graph/graph-view.svelte.js';
	import {
		BUDGET_KIND_LABEL,
		STATUS_LABEL,
		establishedLabel,
		formatAmount,
		formatDate,
		formatEuro,
		formatYears,
		linkify
	} from '$lib/graph/format';
	import { cn } from '$lib/utils.js';
	import { edgeVerb } from '$lib/graph/build';
	import { stampSentence } from '$lib/graph/marks';
	import { fly } from 'svelte/transition';
	import { untrack } from 'svelte';
	import { DRAWER_IN, DRAWER_OUT } from '$lib/motion';
	import { IsMobile } from '$lib/hooks/is-mobile.svelte.js';
	import type { BudgetFact, EdgeTierId, GraphLink } from '$lib/graph/types';
	import type { ExploreView } from './ViewSwitch.svelte';

	let {
		view,
		/**
		 * The panel's width beside the canvas, owned by the page so the canvas
		 * can frame clear of it the moment an entity is picked. Dragging the
		 * panel's left edge changes it.
		 */
		width = $bindable(PANEL_DEFAULT),
		/** Covering the map, for reading an entity in full. Leaving it keeps the entity selected. */
		fullscreen = $bindable(false),
		onFocusNode,
		/** Come and go without sliding, when it is done from the keyboard. */
		instant = false,
		/** Which view the panel sits beside; its button offers the other one. */
		mode = 'network',
		onSwitchView
	}: {
		view: GraphState;
		width?: number;
		fullscreen?: boolean;
		onFocusNode?: (id: string) => void;
		instant?: boolean;
		mode?: ExploreView;
		/** Open the selected entity in the other view. */
		onSwitchView?: () => void;
	} = $props();

	/** Dragging the panel's edge: from the pointer's start and the width it had then. */
	let resizing: { x: number; width: number } | null = null;
	function startResize(event: PointerEvent) {
		if (event.button !== 0) return;
		(event.currentTarget as Element).setPointerCapture(event.pointerId);
		resizing = { x: event.clientX, width };
	}
	function resize(event: PointerEvent) {
		if (!resizing) return;
		width = clampPanel(resizing.width + resizing.x - event.clientX);
	}
	function stopResize() {
		resizing = null;
	}
	function nudge(event: KeyboardEvent) {
		const step = event.shiftKey ? 64 : 16;
		if (event.key === 'ArrowLeft') width = clampPanel(width + step);
		else if (event.key === 'ArrowRight') width = clampPanel(width - step);
		else return;
		event.preventDefault();
	}

	let scroller = $state<HTMLElement | null>(null);

	/**
	 * A hub like the Commission has dozens of ties; a group longer than this
	 * shows its first few and folds the rest behind a count.
	 */
	const FOLD_AFTER = 6;
	let unfolded = $state<Set<EdgeTierId>>(new Set());

	/**
	 * On a phone the panel covers the map. "View on map" and lighting the
	 * funding chain step it aside, the entity still selected, so the map can
	 * be read; a button at the bottom brings the panel back. Switching to
	 * the timeline steps it aside on any screen (see the explore page).
	 */
	const isMobile = new IsMobile();
	function showMap(id: string) {
		fullscreen = false;
		if (isMobile.current) view.panelAside = true;
		onFocusNode?.(id);
	}

	// Jumping between entities should start you at the top of the new one.
	// Only a new selection does: lighting the chain leaves the panel where it is.
	$effect(() => {
		void view.selectedId;
		untrack(() => {
			scroller?.scrollTo({ top: 0 });
			unfolded = new Set();
			showEarlier = new Set();
			// The tour opens its entity with the panel aside, and says when to bring it in.
			// On a phone, an entity tapped on the map or the timeline opens aside too.
			if (!view.touring) view.panelAside = view.pickedOnCanvas && isMobile.current;
			view.pickedOnCanvas = false;
			// A link can open an entity with its chain lit; anything else starts unlit.
			if (view.chainId !== view.selectedId) view.chainId = null;
		});
	});

	$effect(() => {
		if (!view.selectedId) fullscreen = false;
	});

	const node = $derived(view.selectedNode);
	const category = $derived(node ? categoryById.get(node.category) : null);

	type Row = {
		id: string;
		other: string;
		outgoing: boolean;
		/** "funds" on the giver's panel, "funded by" on the receiver's. */
		verb: string;
		/** The figure the line carries, with its own source, not the line's. */
		fact: BudgetFact | null;
		years: string;
		/** Alive at some point in the selected years; the rest fold away as earlier. */
		current: boolean;
		/** Ended before this year: past money, listed after what still flows. */
		past: boolean;
		/** The most recent year the line names, for putting the newest first. */
		latest: number;
		/** How many relationships the entity at the other end has, as a measure of its weight. */
		weight: number;
	};

	/** The year the data was taken: a line that ended before it is past. */
	const THIS_YEAR = Number(data.meta.asOf.slice(0, 4));

	/** Whether a line is alive at some point in the selected years. */
	const isCurrent = (link: GraphLink) =>
		(link.startYear === null || link.startYear <= view.yearTo) &&
		(link.endYear === null || link.endYear >= view.yearFrom);

	/**
	 * Incident edges grouped by story verb, each read from this entity's side
	 * ("funds EuroHPC" here, "funded by Horizon 2020" there). A line that
	 * carries a figure shows it on the row, with the figure's own reference
	 * and link: that is where the number comes from, which the line's source
	 * (showing only that the relationship exists) is not. Outgoing ties come
	 * first; lines outside the selected years are folded under "earlier".
	 */
	const connections = $derived.by(() => {
		if (!node) return [];
		const buckets = new Map<EdgeTierId, { label: string; tierId: EdgeTierId; rows: Row[] }>();
		for (const link of incidentLinks.get(node.id) ?? []) {
			const tier = edgeTierById.get(link.tier);
			if (!tier) continue;
			const outgoing = link.source === node.id;
			const bucket = buckets.get(tier.id) ?? { label: tier.label, tierId: tier.id, rows: [] };
			bucket.rows.push({
				id: link.id,
				other: outgoing ? link.target : link.source,
				outgoing,
				verb: edgeVerb(link.type, outgoing ? 'out' : 'in'),
				fact: link.budgetFact?.amountEur ? link.budgetFact : null,
				years: formatYears(link.startYear, link.endYear),
				current: isCurrent(link),
				past: link.endYear !== null && link.endYear < THIS_YEAR,
				latest: Math.max(link.startYear ?? 0, link.endYear ?? 0),
				weight: nodeById.get(outgoing ? link.target : link.source)?.degree ?? 0
			});
			buckets.set(tier.id, bucket);
		}
		// The rows that carry the most come first: the largest sums, then the
		// newest, then ties to the busiest entities. Lines outside the selected
		// years always come last. Money is listed as active money coming in,
		// then active money going out, then past money, so a fund's backers are
		// never split up by what it pays on.
		for (const bucket of buckets.values()) {
			const money = bucket.tierId === 'pay';
			bucket.rows.sort(
				(a, b) =>
					Number(b.current) - Number(a.current) ||
					(money ? Number(a.past) - Number(b.past) : 0) ||
					(money && !a.past ? Number(a.outgoing) - Number(b.outgoing) : 0) ||
					(b.fact?.amountEur ?? 0) - (a.fact?.amountEur ?? 0) ||
					b.latest - a.latest ||
					b.weight - a.weight
			);
		}
		return edgeTiers.map((t) => buckets.get(t.id)).filter((b) => b !== undefined);
	});

	const stampLine = $derived(
		node?.stamps.length
			? stampSentence(node.stamps, (key) => stampById.get(key)?.label ?? key)
			: null
	);

	/**
	 * The money the entity holds, as the headline names it: the committed
	 * figure, then the announced one, each with the fact it comes from. No
	 * other figure is listed.
	 */
	const headlineRows = $derived(
		[node?.budget, node?.announced]
			.filter((h) => h !== null && h !== undefined)
			.map((h) => ({ ...h, fact: node?.budgetFacts.find((f) => f.id === h.factId) ?? null }))
	);

	const priceLabel = (priceBase: string | null) =>
		priceBase && priceBase !== 'current' ? `${priceBase} prices` : 'Current prices';

	/** Buckets whose earlier (out-of-range) rows have been unfolded. */
	let showEarlier = $state<Set<EdgeTierId>>(new Set());

	/**
	 * Whether lighting the funding chain shows more than selecting the entity
	 * already does. An investor's chain is often just the companies it backs,
	 * which are lit anyway; there the button would do nothing.
	 */
	const chainReachesFurther = $derived.by(() => {
		if (!node) return false;
		const trail = moneyTrail(node.id);
		const near = neighbours.get(node.id);
		return !!trail && [...trail.nodes].some((id) => id !== node.id && !near?.has(id));
	});

	function jumpTo(id: string) {
		view.selectedId = id;
		onFocusNode?.(id);
	}
</script>

{#snippet prose(text: string)}
	{#each linkify(text) as part, i (i)}
		{#if part.href}
			<a href={part.href} target="_blank" rel="noreferrer" class="underline underline-offset-2 hover:text-foreground">{part.text}</a>
		{:else}{part.text}{/if}
	{/each}
{/snippet}

<!-- A small square label: a tag, a kind of money, a price base. -->
{#snippet chip(text: string)}
	<span class="border border-brand-line bg-background/50 px-2 py-1 text-xs leading-snug whitespace-nowrap">{text}</span>
{/snippet}

<!-- Where a figure comes from: its reference, linked to the source when there is one. -->
{#snippet source(fact: BudgetFact)}
	{#if fact.reference || fact.url}
		<p class="text-xs leading-snug text-foreground/75">
			{#if fact.url}
				<a href={fact.url} target="_blank" rel="noreferrer" class="underline underline-offset-2 hover:text-foreground">
					{fact.reference ?? 'Source'}
				</a>
			{:else}
				{fact.reference}
			{/if}
		</p>
	{/if}
{/snippet}

{#snippet fact(label: string, value: string, quiet = false)}
	<div class="flex gap-5">
		<dt class="w-37.5 shrink-0 text-foreground/75">{label}</dt>
		<dd class={cn('min-w-0 flex-1', quiet && 'text-foreground/75')}>{value}</dd>
	</div>
{/snippet}

<!--
	The panel at the canvas's right edge: what the entity is, its dates and
	sources, its money and its relationships. Hairlines part the sections.
	Its width is read back to the page, which frames the canvas clear of it.
-->
{#if node && view.panelAside}
	<!-- The tour keeps the panel out of the way altogether until it talks about it. -->
	{#if !view.touring}
		<!-- The panel stepped aside: one tap brings the entity back, the cross closes it. Full width on a phone, a short bar in the corner on a wider screen. -->
		<div
			class="absolute inset-x-canvas bottom-safe-bottom z-40 flex md:left-auto md:w-80"
			in:fly={{ y: 16, duration: 200 }}
		>
			<Button variant="panel" size="bar" class="min-w-0 flex-1 justify-start text-left" onclick={() => (view.panelAside = false)}>
				<span class="size-2.5 shrink-0 rounded-full" style:background-color={category?.color}></span>
				<span class="min-w-0 flex-1 truncate font-bold">{node.name}</span>
				<span class="shrink-0 text-xs font-normal text-foreground/75">Show details</span>
			</Button>
			<Button variant="panel" size="bar" class="border-l-0" onclick={() => (view.selectedId = null)} aria-label="Close {node.name}">
				<svg viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true">
					<path d="M10.9 0L12 1.1L7.1 6L12 10.9L10.9 12L6 7.1L1.1 12L0 10.9L4.9 6L0 1.1L1.1 0L6 4.9Z" />
				</svg>
			</Button>
		</div>
	{/if}
{:else if node}
	<aside
		class="absolute inset-y-0 right-0 z-40 flex w-full flex-col border-l border-brand-line bg-background {fullscreen
			? 'left-0'
			: 'md:w-(--panel-width)'}"
		style:--panel-width="{width}px"
		aria-label="Entity detail"
		in:fly={{ x: '100%', ...DRAWER_IN, duration: instant ? 0 : DRAWER_IN.duration }}
		out:fly={{ x: '100%', ...DRAWER_OUT, duration: instant ? 0 : DRAWER_OUT.duration }}
	>
		{#if !fullscreen}
			<!-- Drag the edge to widen the panel; arrow keys do the same. A focusable separator is the ARIA window splitter. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				class="group/edge absolute inset-y-0 -left-1.5 z-20 hidden w-3 cursor-col-resize touch-none focus-visible:outline-none md:block"
				role="separator"
				aria-orientation="vertical"
				aria-label="Resize panel"
				aria-valuenow={width}
				tabindex="0"
				onpointerdown={startResize}
				onpointermove={resize}
				onpointerup={stopResize}
				onpointercancel={stopResize}
				onkeydown={nudge}
				ondblclick={() => (width = PANEL_DEFAULT)}
			>
				<span
					class="absolute inset-y-0 left-1.5 w-px bg-transparent transition-colors group-hover/edge:bg-foreground group-focus-visible/edge:bg-foreground"
				></span>
			</div>
		{/if}

		<!-- Full screen and close: bare glyphs in the corner, each with a generous target, on white so scrolled text never shows through. -->
		<div class="absolute top-4 right-2 z-10 flex items-center gap-1 bg-background md:top-5.5 md:right-5">
			<Button
				variant="bare"
				size="icon"
				class="hidden md:inline-flex"
				onclick={() => (fullscreen = !fullscreen)}
				aria-label={fullscreen ? 'Back to the map' : 'Open full screen'}
				title={fullscreen ? 'Back to the map' : 'Open full screen'}
				aria-pressed={fullscreen}
			>
				<svg viewBox="0 0 13.5 13.5" class="size-3 overflow-visible" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
					{#if fullscreen}
						<path d="M0.75 4.97H4.97V0.75M12.75 4.97H8.53V0.75M0.75 8.53H4.97V12.75M12.75 8.53H8.53V12.75" />
					{:else}
						<path d="M5.72 0.75H0.75V5.89M7.78 0.75H12.75V5.89M5.72 12.75H0.75V7.61M7.78 12.75H12.75V7.61" />
					{/if}
				</svg>
			</Button>
			<Button variant="bare" size="icon" onclick={() => (view.selectedId = null)} aria-label="Close detail panel">
				<svg viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true">
					<path d="M10.9 0L12 1.1L7.1 6L12 10.9L10.9 12L6 7.1L1.1 12L0 10.9L4.9 6L0 1.1L1.1 0L6 4.9Z" />
				</svg>
			</Button>
		</div>

		<ScrollArea class="min-h-0 flex-1" bind:viewportRef={scroller}>
			<div
				class="flex flex-col gap-7 p-gutter text-sm md:p-7"
				class:mx-auto={fullscreen}
				class:max-w-measure={fullscreen}
			>
				<header class="flex flex-col gap-2 pr-16">
					<h2 class="font-display text-2xl font-bold text-balance">{node.name}</h2>
					<p class="flex items-center gap-2 text-xs leading-snug">
						<span class="size-2.5 shrink-0 rounded-full" style:background-color={category?.color}></span>
						{category?.label}
					</p>
				</header>

				<section class="-mt-1 flex flex-col gap-5">
					{#if node.status || node.aiSpecific !== 'No' || node.type}
						<div class="flex flex-wrap gap-2">
							{#if node.status}{@render chip(STATUS_LABEL[node.status] ?? node.status)}{/if}
							{#if node.aiSpecific !== 'No'}{@render chip(node.aiSpecific === 'Yes' ? 'AI-specific' : 'Partly AI')}{/if}
							{#if node.type}{@render chip(node.type)}{/if}
						</div>
					{/if}
					{#if node.aliases.length}
						<p class="text-xs leading-snug text-foreground/75">Also known as {node.aliases.join(', ')}</p>
					{/if}
					{#if headlineRows.length}
						<!-- The headline money: each figure with its kind, then its price basis and where it comes from. -->
						<div class="flex flex-col gap-2">
							<ul class="flex flex-col gap-3">
								{#each headlineRows as figure (figure.factId)}
									<li class="flex flex-col gap-1">
										<span class="flex items-center justify-between gap-3">
											<span class="text-xl leading-snug font-bold tabular-nums">{formatEuro(figure.amountEur)}</span>
											{@render chip(BUDGET_KIND_LABEL[figure.kind ?? ''] ?? 'Figure')}
										</span>
										<p class="text-xs leading-snug text-foreground/75">
											{priceLabel(figure.priceBase)}{#if figure.fact?.reference || figure.fact?.url}
												<span class="mx-1 text-foreground/50">·</span>{#if figure.fact.url}<a
														href={figure.fact.url}
														target="_blank"
														rel="noreferrer"
														class="underline underline-offset-2 hover:text-foreground">{figure.fact.reference ?? 'Source'}</a
													>{:else}{figure.fact.reference}{/if}
											{/if}
										</p>
									</li>
								{/each}
							</ul>
							{#if node.aiSpecific !== 'Yes'}
								<p class="text-xs leading-snug text-foreground/75">For the whole entity, not only its AI share.</p>
							{/if}
						</div>
					{/if}
					{#if node.description}
						<p class="leading-snug font-medium whitespace-pre-line">{@render prose(node.description)}</p>
					{/if}
					{#if stampLine}
						<p class="text-xs leading-snug text-foreground/75">{stampLine}</p>
					{/if}
				</section>

				{#if node.dateProposed || node.dateEstablished || node.entryIntoForce || node.ends || node.procedure}
					<!-- Only the dates the entity has: when it was proposed, made, in force and ended. -->
					<dl class="flex flex-col gap-2 border-t border-brand-line/50 pt-7">
						{#if node.dateProposed}{@render fact('Proposed', formatDate(node.dateProposed))}{/if}
						{#if node.dateEstablished}
							{@render fact(establishedLabel(node.category, node.type), formatDate(node.dateEstablished))}
						{/if}
						{#if node.entryIntoForce}{@render fact('In force', formatDate(node.entryIntoForce))}{/if}
						{#if node.ends}{@render fact('Ends', formatDate(node.endsLabel ?? node.ends))}{/if}
						{#if node.procedure}{@render fact('Procedure', node.procedure)}{/if}
					</dl>
				{/if}

				{#if connections.length}
					<section class="border-t border-brand-line/50 pt-7">
						<h3 class="text-foreground/75">
							Relationships ({(incidentLinks.get(node.id) ?? []).length})
						</h3>
						<!-- The actions sit in one row under the heading, wrapping together in a narrow panel rather than splitting round it. -->
						<div class="mt-3 flex flex-wrap items-center gap-2">
							{#if chainReachesFurther}
								<!-- Lights the whole chain the money runs along, upstream and downstream. -->
								<Toggle
									variant="chain"
									size="chip"
									bind:pressed={
										() => view.chainId === node.id,
										(on) => {
											view.chainId = on ? node.id : null;
											if (on) showMap(node.id);
											else onFocusNode?.(node.id);
										}
									}
								>
									View funding chain
								</Toggle>
							{/if}
							<!-- The same entity in the other view, selected and framed there; the panel steps aside for it on a phone, and on any screen for the timeline. -->
							{#if onSwitchView}
								<Button
									variant="panel-strong"
									size="chip"
									onclick={() => {
										fullscreen = false;
										if (isMobile.current) view.panelAside = true;
										onSwitchView();
									}}
								>
									View on {mode === 'timeline' ? 'network' : 'timeline'}
								</Button>
							{/if}
							<!-- On a phone the panel covers the view: this steps it aside, the view framed on the entity. -->
							<Button variant="panel" size="chip" class="md:hidden" onclick={() => showMap(node.id)}>
								{mode === 'timeline' ? 'View on timeline' : 'View on map'}
							</Button>
						</div>
						<div class="mt-5 flex flex-col gap-7">
							{#each connections as bucket (bucket.tierId)}
								{@const current = bucket.rows.filter((r) => r.current)}
								{@const earlier = bucket.rows.filter((r) => !r.current)}
								{@const shown = showEarlier.has(bucket.tierId) ? bucket.rows : current}
								{@const folded = shown.length > FOLD_AFTER && !unfolded.has(bucket.tierId)}
								<div>
									<h4 class="flex items-center gap-2 leading-snug text-foreground/75">
										<EdgeSwatch tier={bucket.tierId} />
										{bucket.label}
									</h4>
									<ul class="-mx-2 mt-1.5 flex flex-col gap-1">
										{#each folded ? shown.slice(0, FOLD_AFTER - 1) : shown as row (row.id)}
											{@const other = nodeById.get(row.other)}
											<li>
												<Button
													variant="row"
													size="row"
													class={['w-full flex-col items-stretch gap-1 py-1.5', !row.current && 'opacity-60']}
													onclick={() => jumpTo(row.other)}
													onmouseenter={() => (view.hoveredId = row.other)}
													onmouseleave={() => (view.hoveredId = null)}
												>
													<span class="flex items-center gap-2 leading-snug">
														<!-- Which way the relationship runs: out from this entity, or in to it. -->
														<svg width="10" height="8" viewBox="0 0 10 8" class="shrink-0 overflow-visible" class:rotate-180={!row.outgoing} aria-hidden="true">
															<path d="M0 4H8.5M6 1L9 4L6 7" fill="none" stroke="currentColor" stroke-width="1.2" />
														</svg>
														<span class="sr-only">{row.outgoing ? 'To' : 'From'}</span>
														{#if other}<NodeDot node={other} />{/if}
														<span class="min-w-0 flex-1">{other?.name}</span>
													</span>
													<span class="flex flex-wrap items-center gap-x-1.5 text-xs leading-snug">
														<span>{row.verb}</span>
														{#if row.fact}
															<!-- Whether the money is secured or only promised, then how much: "Committed · €1bn". -->
															{#if row.fact.kind}
																<span class="text-foreground/50">·</span>
																<span>{BUDGET_KIND_LABEL[row.fact.kind]}</span>
															{/if}
															<span class="text-foreground/50">·</span>
															<span class="font-semibold tabular-nums">
																{formatAmount(row.fact.amountEur, row.fact.priceBase)}
															</span>
														{/if}
														{#if row.years}
															<span class="text-sm" aria-hidden="true">•</span>
															<span class="text-foreground/75">{row.years}</span>
														{/if}
													</span>
													{#if row.fact}{@render source(row.fact)}{/if}
												</Button>
											</li>
										{/each}
									</ul>
									{#if folded}
										<Button
											variant="panel-strong"
											size="chip"
											class="mx-auto mt-2 flex"
											aria-label="See all {shown.length} {bucket.label.toLowerCase()} relationships"
											onclick={() => (unfolded = new Set([...unfolded, bucket.tierId]))}
										>
											See all
											<ChevronDownIcon class="size-3" strokeWidth={2} aria-hidden="true" />
										</Button>
									{/if}
									{#if earlier.length && !showEarlier.has(bucket.tierId)}
										<!-- Lines outside the selected years: ended before, or not yet begun. -->
										<Button
											variant="quiet"
											size="text"
											class="mt-1"
											onclick={() => (showEarlier = new Set([...showEarlier, bucket.tierId]))}
										>
											{bucket.tierId === 'pay'
												? `${earlier.length} earlier ${earlier.length === 1 ? 'amount' : 'amounts'}`
												: `${earlier.length} outside the selected years`}
										</Button>
									{/if}
								</div>
							{/each}
						</div>
					</section>
				{/if}

				{#if node.notes}
					<section class="flex flex-col gap-2 border-t border-brand-line/50 pt-7">
						<h3 class="text-foreground/75">Notes</h3>
						<p class="leading-snug whitespace-pre-line">{@render prose(node.notes)}</p>
					</section>
				{/if}

				{#if node.lastUpdated}
					<p class={['text-foreground/75', !node.notes && 'border-t border-brand-line/50 pt-7']}>
						Last updated: {formatDate(node.lastUpdated)}
					</p>
				{/if}

				{#if node.legalSource}
					<!-- The document "Open main source" opens, ruled off from the notes above it as every section is. -->
					<dl class="-mb-3 border-t border-brand-line/50 pt-7">
						{@render fact('Source', node.legalSource)}
					</dl>
				{/if}
				{#if node.url}
					<ArrowButton href={node.url} target="_blank" rel="noreferrer" label="Open main source" class="self-start text-sm" />
				{/if}
			</div>
		</ScrollArea>
	</aside>
{/if}
