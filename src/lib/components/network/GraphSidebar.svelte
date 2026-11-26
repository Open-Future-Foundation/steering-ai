<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import InfoIcon from '@lucide/svelte/icons/info';
	import CircleQuestionMarkIcon from '@lucide/svelte/icons/circle-question-mark';
	import ListFilterIcon from '@lucide/svelte/icons/list-filter';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { Toggle } from '$lib/components/ui/toggle';
	import * as InputGroup from '$lib/components/ui/input-group';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { Separator } from '$lib/components/ui/separator';
	import Prose from '$lib/components/article/Prose.svelte';
	import { about } from '$lib/content';
	import EdgeSwatch from './EdgeSwatch.svelte';
	import MoneyKey from './MoneyKey.svelte';
	import { OPENING_TIERS, headlineCaption } from '$lib/graph/marks';
	import NodeDot from './NodeDot.svelte';
	import StatusKey from './StatusKey.svelte';
	import {
		categories,
		data,
		edgeTiers,
		nodeById,
		type GraphState
	} from '$lib/graph/graph-view.svelte.js';
	import type { ExploreView } from './ViewSwitch.svelte';
	import { fly } from 'svelte/transition';
	import type { Snippet } from 'svelte';
	import { DRAWER_IN, DRAWER_OUT } from '$lib/motion';

	let {
		view,
		onFocusNode,
		/** Folds the rail away on a phone, where it covers the canvas. On a desktop the canvas has the button. */
		onClose,
		/** Come and go without sliding, when it is done from the keyboard. */
		instant = false,
		/** The timeline reads the keys as a legend: no filters, and only what it draws. */
		mode = 'network',
		/** Start the guided tour again, from "How to read the map". */
		onTour
	}: {
		view: GraphState;
		mode?: ExploreView;
		onFocusNode?: (id: string) => void;
		onClose?: () => void;
		instant?: boolean;
		onTour?: () => void;
	} = $props();

	const timeline = $derived(mode === 'timeline');

	/** How the timeline draws where an entity stands: square swatches, one per bar style. */
	const timelineStatuses = [
		{ id: 'active', label: 'Active' },
		{ id: 'ended', label: 'Ended' },
		{ id: 'dropped', label: 'Dropped' },
		{ id: 'planned', label: 'Planned' }
	] as const;

	let searchEl = $state<HTMLInputElement | null>(null);

	/** Put the cursor in the search box, for the search button on a phone. */
	export function focusSearch() {
		searchEl?.focus();
	}

	/** Everything the observatory tracks, by category, A to Z within each. */
	const catalogue = categories.map((category) => {
		const members = data.nodes
			.filter((n) => n.category === category.id)
			.sort((a, b) => a.name.localeCompare(b.name));
		return { category, members };
	});

	/** Top search hits, so a query is a way to travel and not just to dim. */
	const results = $derived.by(() => {
		if (!view.matches.size) return [];
		return [...view.matches]
			.map((id) => nodeById.get(id)!)
			.sort((a, b) => b.degree - a.degree)
			.slice(0, 8);
	});

	/** Open an entity. A search is done once it has found one, so closing the entity returns to the whole map. */
	function goTo(id: string) {
		// Clearing the search takes the row away before the pointer can leave it.
		view.hoveredId = null;
		view.search = '';
		view.selectedId = id;
		onFocusNode?.(id);
	}

	const methodology = about().methodology;

	/** The rows at the foot that open or fold: the methodology, how to read the view, and the list. */
	const fold =
		'flex w-full items-center justify-between gap-3 text-left text-sm text-foreground/75 transition-colors hover:text-foreground';
</script>

{#snippet heading(text: string)}
	<h2 class="mb-4 text-sm text-foreground/75">{text}</h2>
{/snippet}

<!-- `turn` names the open state of the row's own group, written out so Tailwind sees it. -->
{#snippet chevron(turn: string)}
	<ChevronDownIcon
		class="size-4 shrink-0 text-foreground/60 transition-transform {turn}"
		strokeWidth={1.5}
	/>
{/snippet}

<!-- A row at the rail's foot: an icon and what it opens. -->
{#snippet footLabel(Icon: typeof InfoIcon, text: string)}
	<span class="flex items-center gap-2">
		<Icon class="size-4.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
		{text}
	</span>
{/snippet}

<!-- What the methodology and the timeline's notes say, opened from the foot. -->
{#snippet methodologyBody()}
	<Prose variant="page" markdown={methodology?.body} class="text-lede" />
{/snippet}

{#snippet timelineNotes()}
	<ul class="list-disc space-y-1 pl-5 text-lede">
		<li>Time runs left to right. Each category has its own lane; click a lane's name to fold it to one strip.</li>
		<li>A bar runs from the day an entity enters the story to the day it ends, or to today. A dot is a policy milestone on its date.</li>
		<li>A successor continues in its predecessor's row. Programmes merged into one flow into it.</li>
		<li>A fund's investments are grouped under one bar; click it to list them.</li>
		<li>The shaded band behind the lanes is the budget period, the Multiannual Financial Framework 2021–2027.</li>
		<li>Select a bar or a dot to draw its relationships and see its details.</li>
	</ul>
{/snippet}

<!-- A note opened from the foot: a card over a white wash, the same for the map and the timeline. -->
{#snippet sheet(title: string, body: Snippet)}
	<Dialog.Content
		showCloseButton={false}
		overlayClass="bg-background/85 supports-backdrop-filter:backdrop-blur-none"
		class="max-h-11/12 gap-4 overflow-y-auto rounded-none border-2 border-foreground bg-background p-7 text-foreground shadow-hard ring-0 sm:max-w-205"
		onEscapeKeydown={(event) => event.stopPropagation()}
	>
		<Dialog.Title class="text-center font-display text-xl leading-tight font-bold tracking-wide">
			{title}
		</Dialog.Title>
		{@render body()}
		<Dialog.Close>
			{#snippet child({ props })}
				<Button variant="bare" size="icon-sm" class="absolute top-3 right-3" aria-label="Close" {...props}>
					<XIcon class="size-3" strokeWidth={2} aria-hidden="true" />
				</Button>
			{/snippet}
		</Dialog.Close>
	</Dialog.Content>
{/snippet}

<!--
	The rail beside the canvas: what the views show, how to read them, the
	search and the keys that filter the map. On a phone it lies over the
	canvas instead of beside it.
-->
<aside
	class="pointer-controls relative z-10 flex h-full w-full shrink-0 flex-col border-r border-brand-line bg-background max-md:absolute max-md:inset-0 max-md:z-20 md:w-rail"
	in:fly={{ x: '-100%', ...DRAWER_IN, duration: instant ? 0 : DRAWER_IN.duration }}
	out:fly={{ x: '-100%', ...DRAWER_OUT, duration: instant ? 0 : DRAWER_OUT.duration }}
>
	<ScrollArea class="min-h-0 flex-1">
		<!-- While the tour talks about one part of the rail, the rest steps back (see the style below). -->
		<div class="tour-rail flex flex-col p-gutter md:p-7" data-tour={view.tourKey ?? undefined}>
			<div class="flex items-start gap-3" data-part="title">
				<!-- The page's heading is in the masthead for screen readers; this is its visible twin. -->
				<p aria-hidden="true" class="flex-1 text-xl leading-tight font-semibold">
					Explore the EU’s AI Industrial Policy
				</p>
				<Button
					variant="ghost"
					size="icon-sm"
					class="-mt-1 -mr-2 rounded-none md:hidden"
					onclick={onClose}
					aria-label="Hide filters"
				>
					<XIcon class="size-5" strokeWidth={1.5} />
				</Button>
			</div>

			<InputGroup.Root variant="canvas" class="mt-7" data-part="search">
				<InputGroup.Addon>
					<SearchIcon class="size-3 text-foreground" strokeWidth={2} aria-hidden="true" />
				</InputGroup.Addon>
				<InputGroup.Input
					bind:ref={searchEl}
					type="text"
					role="searchbox"
					placeholder="Search"
					bind:value={view.search}
					aria-label="Search acts, programmes, institutions"
					class="placeholder:text-foreground md:text-xs"
				/>
				{#if view.search}
					<InputGroup.Addon align="inline-end">
						<InputGroup.Button
							variant="bare"
							size="icon-xs"
							class="rounded-none text-muted-foreground hover:text-foreground"
							onclick={() => (view.search = '')}
							aria-label="Clear search"
						>
							<XIcon class="size-4" />
						</InputGroup.Button>
					</InputGroup.Addon>
				{/if}
			</InputGroup.Root>
			{#if view.search}
				<p class="mt-2 text-xs text-muted-foreground">
					{view.matches.size}
					{view.matches.size === 1 ? 'match' : 'matches'}
				</p>
				<ul class="-mx-2 mt-1">
					{#each results as node (node.id)}
						<li>
							<Button
								variant="row"
								size="row"
								class="w-full"
								onclick={() => goTo(node.id)}
								onmouseenter={() => (view.hoveredId = node.id)}
								onmouseleave={() => (view.hoveredId = null)}
							>
								<NodeDot {node} />
								<span class="min-w-0 flex-1 truncate">{node.name}</span>
							</Button>
						</li>
					{/each}
				</ul>
			{/if}

			{#if timeline}
				<!-- A legend only: what the lines and the bars mean. -->
				<div class="mt-5 flex flex-col gap-8">
					<section>
						{@render heading('Relationship')}
						<ul class="flex flex-col gap-2.5">
							{#each edgeTiers as tier (tier.id)}
								<li class="flex items-center gap-3 text-sm leading-snug">
									<EdgeSwatch tier={tier.id} timeline />
									{tier.label}
								</li>
							{/each}
						</ul>
					</section>
					<section>
						{@render heading('Status')}
						<ul class="flex flex-col gap-2.5">
							{#each timelineStatuses as status (status.id)}
								<li class="flex items-center gap-3 text-sm leading-snug">
									<span class="status-swatch {status.id} size-4 shrink-0" aria-hidden="true"></span>
									{status.label}
								</li>
							{/each}
						</ul>
					</section>
				</div>
			{:else}
				<!-- Clear all appears once a filter is picked; the row keeps its height either way. -->
				<div class="mt-4 flex min-h-6 items-center gap-4 text-xs text-foreground/75" data-part="filters">
					<ListFilterIcon class="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
					Filter by
					{#if view.isFiltered}
						<Button variant="canvas" size="chip" class="ml-auto text-foreground/75 hover:text-foreground" onclick={() => view.clearFilters()}>
							<XIcon class="size-2.5" strokeWidth={2} aria-hidden="true" />
							Clear all
						</Button>
					{/if}
				</div>

				<div class="mt-5 flex flex-col gap-8">
					<section data-part="category">
						{@render heading('Category')}
						<ul class="-mx-2 flex flex-col gap-1">
							{#each categories as category (category.id)}
								{@const picked = view.highlightedCategories.has(category.id)}
								{@const active = view.highlightedCategories.size === 0 || picked}
								<li>
									<Toggle
										variant="key"
										size="key"
										class="group relative"
										bind:pressed={() => picked, () => view.highlightCategory(category.id)}
									>
										<span
											class="size-4 shrink-0 rounded-full transition-[background-color,box-shadow,opacity] duration-150"
											style:background-color={active ? category.color : 'transparent'}
											style:box-shadow={active ? 'none' : `inset 0 0 0 1.5px ${category.color}`}
											style:opacity={active ? 1 : 0.5}
										></span>
										<span class="flex-1" class:text-muted-foreground={!active}>
											{category.label}
										</span>
										<!-- The count floats at the edge so the label keeps the full line. -->
										<span
											class="absolute right-2 bg-muted pl-1 text-xs tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
										>
											{category.count}
										</span>
									</Toggle>
								</li>
							{/each}
						</ul>
					</section>

					<section data-part="relationship">
						{@render heading('Relationship')}
						<ul class="-mx-2 flex flex-col gap-0.5">
							{#each edgeTiers as tier (tier.id)}
								{@const picked = view.highlightedTiers.has(tier.id)}
								<!-- The map opens on Funding and Structural; Policy-making and Other are drawn when asked for, so their keys read as off until then. -->
								{@const active = picked || (view.highlightedTiers.size === 0 && OPENING_TIERS.has(tier.id))}
								<li>
									<Toggle
										variant="key"
										size="key"
										bind:pressed={() => picked, () => view.highlightTier(tier.id)}
									>
										<EdgeSwatch tier={tier.id} muted={!active} />
										<span class="flex-1" class:text-muted-foreground={!active}>
											{tier.label}
										</span>
									</Toggle>
								</li>
							{/each}
						</ul>
					</section>

					<section data-part="money">
						{@render heading('Money')}
						<MoneyKey {view} />
					</section>

					<section data-part="status">
						{@render heading('Status')}
						<StatusKey {view} />
					</section>
				</div>
			{/if}

			<Separator class="mt-5 bg-brand-line/50" data-part="foot" />

			<!-- The methodology, edited with the About page in the CMS and shown only here. It opens over the map and the timeline alike. -->
			{#if methodology}
				<Dialog.Root>
					<Dialog.Trigger class="mt-5 {fold}" data-part="foot">
						{@render footLabel(CircleQuestionMarkIcon, methodology.heading)}
					</Dialog.Trigger>
					{@render sheet(methodology.heading, methodologyBody)}
				</Dialog.Root>
			{/if}

			<!-- The map's guide is its tour, started again. The timeline has no tour, so its notes open as the methodology does. -->
			{#if timeline}
				<Dialog.Root>
					<Dialog.Trigger class="{methodology ? 'mt-3' : 'mt-5'} {fold}" data-part="foot">
						{@render footLabel(InfoIcon, 'How to read the timeline')}
					</Dialog.Trigger>
					{@render sheet('How to read the timeline', timelineNotes)}
				</Dialog.Root>
			{:else}
				<button type="button" class="{methodology ? 'mt-3' : 'mt-5'} {fold}" data-part="foot" onclick={onTour}>
					{@render footLabel(InfoIcon, 'How to read the map')}
				</button>
			{/if}

			<Collapsible.Root class="mt-5" data-part="foot">
				<Collapsible.Trigger class="group/list {fold}">
					All entities ({data.nodes.length})
					{@render chevron('group-data-[state=open]/list:rotate-180')}
				</Collapsible.Trigger>
				<Collapsible.Content>
					<div class="mt-3 space-y-4">
						{#each catalogue as { category, members } (category.id)}
							<div>
								<h3 class="mb-1 flex items-center gap-2 text-xs font-medium">
									<span
										class="size-2 shrink-0 rounded-full"
										style:background-color={category.color}
									></span>
									{category.label}
								</h3>
								<ul class="-mx-2">
									{#each members as node (node.id)}
										<li>
											<Button
												variant="row"
												size="row"
												class="w-full items-baseline"
												onclick={() => goTo(node.id)}
												onmouseenter={() => (view.hoveredId = node.id)}
												onmouseleave={() => (view.hoveredId = null)}
											>
												<span class="min-w-0 flex-1 leading-snug">{node.name}</span>
												{#if node.budget}
													<span class="shrink-0 text-xs tabular-nums text-muted-foreground">
														{headlineCaption(node)}
													</span>
												{/if}
											</Button>
										</li>
									{/each}
								</ul>
							</div>
						{/each}
					</div>
				</Collapsible.Content>
			</Collapsible.Root>
		</div>
	</ScrollArea>
</aside>

<style>
	/* The timeline's bars, as squares: solid, faded, hatched, outlined. */
	.status-swatch.active {
		background: var(--color-foreground);
	}
	.status-swatch.ended {
		background: color-mix(in oklab, var(--color-foreground) 25%, transparent);
	}
	.status-swatch.dropped {
		background: repeating-linear-gradient(
			-45deg,
			color-mix(in oklab, var(--color-foreground) 30%, transparent) 0 1.5px,
			transparent 1.5px 4px
		);
	}
	.status-swatch.planned {
		border: 1.5px dashed var(--color-foreground);
	}

	/* The guided tour: every part of the rail steps back but the one it is talking about, and the heading with it. The lines keep the categories lit, as the map colours the circles they join. */
	.tour-rail[data-tour] :global([data-part]) {
		opacity: 0.35;
		transition: opacity 200ms ease;
	}
	.tour-rail[data-tour='category'] :global([data-part='category']),
	.tour-rail[data-tour='relationship'] :global([data-part='category']),
	.tour-rail[data-tour='money'] :global([data-part='money']),
	.tour-rail[data-tour='relationship'] :global([data-part='relationship']),
	.tour-rail[data-tour='category'] :global([data-part='title']),
	.tour-rail[data-tour='money'] :global([data-part='title']),
	.tour-rail[data-tour='relationship'] :global([data-part='title']) {
		opacity: 1;
	}
</style>
