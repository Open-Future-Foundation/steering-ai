<script lang="ts">
	import ShareMeta from '$lib/components/ShareMeta.svelte';
	const EXPLORE_DESCRIPTION =
		"An interactive map and timeline of the money, programmes, institutions and legal acts that make up the EU's AI industrial policy, 2017–2026.";
	import CheckIcon from '@lucide/svelte/icons/check';
	import LinkIcon from '@lucide/svelte/icons/link';
	import { tick } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { Button } from '$lib/components/ui/button';
	import ExploreHeader from '$lib/components/network/ExploreHeader.svelte';
	import GraphSidebar from '$lib/components/network/GraphSidebar.svelte';
	import NetworkGraph from '$lib/components/network/NetworkGraph.svelte';
	import LaneTimeline from '$lib/components/network/LaneTimeline.svelte';
	import ViewSwitch, { type ExploreView } from '$lib/components/network/ViewSwitch.svelte';
	import NodeDetail, { PANEL_DEFAULT, clampPanel } from '$lib/components/network/NodeDetail.svelte';
	import CanvasTools from '$lib/components/network/CanvasTools.svelte';
	import GuidedTour from '$lib/components/network/GuidedTour.svelte';
	import type { ZoomKey } from '$lib/components/network/ZoomControls.svelte';
	import { GraphState, data } from '$lib/graph/graph-view.svelte.js';
	import type { Placed } from '$lib/graph/map-rules';
	import {
		copyViewLink,
		linkViewToUrl,
		storePanelWidth,
		storedPanelWidth
	} from '$lib/graph/view-link.svelte.js';
	import { IsMobile } from '$lib/hooks/is-mobile.svelte.js';

	/**
	 * The page's own data: the map's positions, worked out while the site was
	 * built. The studio's preview draws this page for a draft without them.
	 */
	let { data: page }: { data?: { placed?: { x: Placed; y: Placed } } } = $props();
	const view = new GraphState();
	linkViewToUrl(view);

	/**
	 * The same record as a network map or as a timeline, with one selection
	 * between them, so an entity opened in one can be looked at in the other.
	 * Kept in the URL (?view=timeline) so a link opens the view it was sent from.
	 */
	let mode = $state<ExploreView>('network');

	// The page is prerendered, so the URL is read once in the browser.
	$effect(() => {
		const params = new URLSearchParams(location.search);
		if (params.get('view') === 'timeline') {
			mode = 'timeline';
			revealOnTimeline();
		}
	});

	/** Frame the selected entity on the timeline once its lanes have been laid out. */
	function revealOnTimeline() {
		requestAnimationFrame(() =>
			requestAnimationFrame(() => {
				if (view.selectedId) timeline?.focusNode(view.selectedId);
			})
		);
	}

	async function switchView(next: ExploreView) {
		if (next === mode) return;
		mode = next;
		// The timeline opens with its whole width, the entity lit but its panel aside.
		if (next === 'timeline' && view.selectedId) view.panelAside = true;
		const url = new URL(location.href);
		if (next === 'network') url.searchParams.delete('view');
		else url.searchParams.set('view', next);
		replaceState(url, {});
		await tick();
		if (next === 'timeline') revealOnTimeline();
		else if (view.selectedId) graph?.focusNode(view.selectedId);
	}

	let graph = $state<NetworkGraph | null>(null);
	let timeline = $state<LaneTimeline | null>(null);
	let sidebar = $state<GraphSidebar | null>(null);

	/** The rail stands beside a desktop canvas, and can be folded away; on a phone it waits behind the search and filter buttons. */
	const isMobile = new IsMobile();
	let showSidebar = $derived(!isMobile.current);
	/** A panel toggled from the keyboard comes and goes at once; a click still slides it. */
	let byKey = $state(false);

	/** Toggle a panel from the keyboard, then let the next click slide it again. */
	async function byKeyboard(toggle: () => void) {
		byKey = true;
		toggle();
		await tick();
		byKey = false;
	}

	function toggleRail() {
		byKey = false;
		showSidebar = !showSidebar;
	}

	async function openRail(search = false) {
		byKey = false;
		showSidebar = true;
		if (!search) return;
		await tick();
		sidebar?.focusSearch();
	}

	/**
	 * The detail panel's width is kept here, not measured, so the canvas can
	 * frame an entity clear of the panel the moment it is picked. A width the
	 * reader dragged to is remembered on this browser.
	 */
	let panelWidth = $state(PANEL_DEFAULT);
	let fullscreen = $state(false);
	$effect(() => {
		const stored = storedPanelWidth();
		if (stored) panelWidth = clampPanel(stored);
	});
	$effect(() => {
		if (panelWidth !== PANEL_DEFAULT) storePanelWidth(panelWidth);
	});

	/** On a phone the panel covers the canvas rather than sitting beside it; stepped aside, it takes no room. */
	const panelInset = $derived(
		view.selectedId && !view.panelAside && !isMobile.current ? panelWidth : 0
	);

	/**
	 * The guided tour, on a reader's first visit to the network map. Not for
	 * someone sent a link to an entity or a view, who came to see that; and
	 * never again on this browser once it has started. Storage can be
	 * unavailable, in which case it comes back next visit.
	 */
	const TOUR_KEY = 'observatory:toured';
	const LINKED = ['focus', 'q', 'category', 'relationship', 'money', 'status', 'stamps', 'chain', 'view'];
	let touring = $state(false);
	/** How much of the map's foot the tour's card covers (on a phone), so the map frames above it. */
	let tourCover = $state(0);
	$effect(() => {
		const params = new URLSearchParams(location.search);
		if (LINKED.some((key) => params.has(key))) return;
		try {
			if (localStorage.getItem(TOUR_KEY) === '1') return;
			localStorage.setItem(TOUR_KEY, '1');
		} catch {
			// Shown this visit; remembered when storage allows.
		}
		touring = true;
	});

	/** Bring an entity into view in whichever view is showing. */
	function focusNode(id: string) {
		if (mode === 'timeline') timeline?.focusNode(id);
		else graph?.focusNode(id);
	}

	let copied = $state(false);
	async function copyLink() {
		copied = await copyViewLink();
		if (copied) setTimeout(() => (copied = false), 2000);
	}

	/**
	 * "Reset view": the map as it first opens. The open entity closes, every
	 * filter and the search clear, and the camera goes back to the opening
	 * view; the address follows, so it is bare again.
	 */
	function resetView() {
		view.clearFilters();
		view.chainId = null;
		view.selectedId = null;
		graph?.resetView();
	}
	/** Anything the reader changed since the map opened: a move, an open entity, a filter or a search. */
	const changed = $derived(
		(graph?.controls.moved ?? false) || !!view.selectedId || view.isHighlighting || !!view.search.trim()
	);

	function onZoom(key: ZoomKey) {
		if (mode === 'timeline') {
			if (key === 'in' || key === 'out') timeline?.zoomStep(key === 'in' ? 1.35 : 1 / 1.35);
			else timeline?.fit();
		} else if (key === 'reset') resetView();
		else if (key === 'fit') graph?.fitToVisible();
		else graph?.zoomBy(key === 'in' ? 1.35 : 1 / 1.35);
	}

	function onKeydown(event: KeyboardEvent) {
		const typing = (event.target as HTMLElement)?.closest('input, textarea');
		if (event.key === 'Escape') {
			// The tour ends itself on Escape.
			if (touring) return;
			if (fullscreen) fullscreen = false;
			else if (view.selectedId) byKeyboard(() => (view.selectedId = null));
			else if (isMobile.current) showSidebar = false;
			return;
		}
		if (typing) return;
		if (event.key === 'f') onZoom('fit');
		if (event.key === '[') byKeyboard(() => (showSidebar = !showSidebar));
	}
</script>

<svelte:head>
	<title>{mode === 'timeline' ? 'Timeline — ' : ''}Steering AI Observatory | {data.meta.title}</title>
	<meta
		name="description"
		content={EXPLORE_DESCRIPTION}
	/>
</svelte:head>
<ShareMeta
	title="{mode === 'timeline' ? 'Timeline — ' : ''}Steering AI Observatory | {data.meta.title}"
	description={EXPLORE_DESCRIPTION}
	card={mode}
/>

<svelte:window onkeydown={onKeydown} />

<div class="flex h-dvh w-full flex-col overflow-hidden">
	<ExploreHeader />

	<!-- The panel sits here rather than in the canvas, so full screen covers the rail too. -->
	<div class="relative flex min-h-0 flex-1">
		{#if showSidebar}
			<GraphSidebar
				bind:this={sidebar}
				{view}
				{mode}
				onFocusNode={focusNode}
				onClose={() => {
					byKey = false;
					showSidebar = false;
				}}
				instant={byKey}
				onTour={() => {
					// On a phone the rail covers the map the tour talks about.
					if (isMobile.current) showSidebar = false;
					touring = true;
				}}
			/>
		{/if}

		<main class="relative min-w-0 flex-1">
			{#if mode === 'network'}
				<NetworkGraph bind:this={graph} {view} {panelInset} bottomInset={tourCover} placed={page?.placed} />
			{:else}
				<!-- Below the row of squares, and clear of the panel. -->
				<div class="absolute inset-x-0 top-toolbar bottom-0" style:right="{panelInset}px">
					<LaneTimeline bind:this={timeline} {view} />
				</div>
			{/if}

			<CanvasTools
				{onZoom}
				fitLabel={mode === 'timeline' ? 'Fit to view (f)' : undefined}
				canZoomIn={(mode === 'timeline' ? timeline : graph)?.controls.canZoomIn ?? true}
				canZoomOut={(mode === 'timeline' ? timeline : graph)?.controls.canZoomOut ?? true}
				showReset={mode === 'network' && changed}
				onSearch={() => openRail(true)}
				onFilters={() => openRail()}
				onToggleRail={toggleRail}
				railHidden={!showSidebar}
				inset={panelInset}
			>
				{#snippet trailing()}
					<ViewSwitch value={mode} onchange={switchView} />
				{/snippet}
				<!-- Not in the final design, but asked for: a link that reopens these filters and this selection. -->
				<Button
					variant="canvas"
					size="control"
					class="size-tool"
					onclick={copyLink}
					aria-label={copied ? 'Link copied' : 'Copy link to this view'}
					title={copied ? 'Link copied' : 'Copy link to this view'}
				>
					{#if copied}<CheckIcon class="size-3.5" />{:else}<LinkIcon class="size-3.5" strokeWidth={1.5} />{/if}
				</Button>
			</CanvasTools>

			{#if touring && mode === 'network'}
				<GuidedTour
					{view}
					inset={panelInset}
					bind:cover={tourCover}
					onReset={() => graph?.resetView()}
					onDone={() => (touring = false)}
				/>
			{/if}
		</main>

		<NodeDetail
			{view}
			bind:width={panelWidth}
			bind:fullscreen
			onFocusNode={focusNode}
			instant={byKey}
			{mode}
			onSwitchView={() => switchView(mode === 'timeline' ? 'network' : 'timeline')}
		/>
	</div>
</div>
