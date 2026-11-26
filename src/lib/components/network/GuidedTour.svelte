<script lang="ts">
	import XIcon from '@lucide/svelte/icons/x';
	import { onMount, tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { Button } from '$lib/components/ui/button';
	import ArrowButton from '$lib/components/home/ArrowButton.svelte';
	import { CATEGORY_INK, keyColor } from '$lib/graph/marks';
	import { categoryById, type GraphState } from '$lib/graph/graph-view.svelte.js';
	import type { EdgeTierId } from '$lib/graph/types';
	import EdgeSwatch from './EdgeSwatch.svelte';
	import MarkIcon from './MarkIcon.svelte';
	import { IsMobile } from '$lib/hooks/is-mobile.svelte.js';
	import { consent } from '$lib/consent/consent.svelte.js';

	/**
	 * A first visit's walk through the network map, nine cards in the
	 * corner of the canvas: what the map is, one entity (the EuroHPC Joint
	 * Undertaking), what a circle's colour, size and rim say, the three kinds of line,
	 * what a click opens, and then the map is the reader's. Each card sets
	 * the map and the rail to what it talks about. "Skip intro" or Escape
	 * ends it at any point; the page decides when it is shown.
	 *
	 * On a phone the card sits at the foot of the canvas, smaller, as the
	 * mobile design draws it, and reports its height (`cover`) so the map
	 * frames what the card talks about in the space above it.
	 */
	let {
		view,
		/** The canvas clear of the panel on the right, so "Skip intro" stays beside it. */
		inset = 0,
		/** How much of the canvas's foot the card covers on a phone; nothing on a wider screen. */
		cover = $bindable(0),
		/** Back to where the map opens. */
		onReset,
		onDone
	}: {
		view: GraphState;
		inset?: number;
		cover?: number;
		onReset: () => void;
		onDone: () => void;
	} = $props();

	const isMobile = new IsMobile();
	let cardHeight = $state(0);
	$effect(() => {
		cover = isMobile.current ? cardHeight + CARD_CLEARANCE : 0;
	});
	$effect(() => () => (cover = 0));

	/** The entity the tour shows. */
	const ENTITY = 'G001';
	/** On a phone, the room kept between the card's top and what the map frames above it. */
	const CARD_CLEARANCE = 24;

	type Step = {
		/** Open the entity, with its panel aside or in. */
		entity?: 'aside' | 'panel';
		key?: GraphState['tourKey'];
		tiers?: EdgeTierId[];
		last?: boolean;
	};
	const STEPS: Step[] = [
		{},
		{ entity: 'aside', key: 'none' },
		{ entity: 'aside', key: 'category' },
		{ entity: 'aside', key: 'money' },
		{ entity: 'aside', key: 'relationship', tiers: ['pay'] },
		{ entity: 'aside', key: 'relationship', tiers: ['build'] },
		{ entity: 'aside', key: 'relationship', tiers: ['law', 'note'] },
		{ entity: 'panel' },
		{ last: true }
	];

	let step = $state(0);
	const institutions = categoryById.get('institutions');

	/** Set the map and the rail to what a card talks about. */
	async function show(index: number) {
		const s = STEPS[index];
		view.touring = true;
		view.tourKey = s.key ?? null;
		view.tourTiers = s.tiers ?? null;
		view.tourFrame = isMobile.current;
		if (s.entity) {
			view.panelAside = s.entity === 'aside';
			if (view.selectedId !== ENTITY) {
				view.search = '';
				view.selectedId = ENTITY;
			}
		} else if (view.selectedId) {
			view.selectedId = null;
			view.panelAside = false;
			await tick();
			onReset();
		}
	}

	onMount(() => {
		// The cookie question waits until the tour is over, so the two never share the screen.
		consent.held = true;
		show(0);
		return () => {
			consent.held = false;
			finish();
		};
	});

	function next() {
		if (STEPS[step].last) return end();
		step += 1;
		show(step);
	}

	/** Leave the map as a first visit would find it. */
	function finish() {
		view.touring = false;
		view.tourKey = null;
		view.tourTiers = null;
		view.tourFrame = false;
		view.panelAside = false;
		if (view.selectedId === ENTITY) view.selectedId = null;
	}

	function end() {
		finish();
		onReset();
		onDone();
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') end();
	}}
/>

<!-- The card sits above the panel, so the last steps can talk about it: under the toolbar on a wide screen, at the foot on the right on a phone. -->
<div
	class="pointer-events-none absolute inset-x-canvas bottom-safe-bottom z-50 flex justify-end md:top-toolbar md:bottom-auto md:justify-start"
	bind:clientHeight={cardHeight}
>
	{#key step}
		<div
			role="dialog"
			aria-label="Introduction to the map, step {step + 1} of {STEPS.length}"
			class="pointer-events-auto relative flex w-80 max-w-full flex-col items-start gap-4 border-2 border-foreground bg-background px-4 py-3 shadow-hard md:w-85 md:gap-6 md:px-6 md:py-5"
			in:fade={{ duration: 160 }}
		>
			<Button
				variant="bare"
				size="icon-sm"
				class="absolute top-1.5 right-1.5"
				aria-label="Close the introduction"
				onclick={end}
			>
				<XIcon class="size-4" strokeWidth={2} aria-hidden="true" />
			</Button>
			<div class="pr-4 font-sans text-lede-sm md:text-lede">
				{#if step === 0}
					<p class="font-bold">This is the Steering AI Observatory network.</p>
					<p class="mt-5">
						It is a curated selection of entities behind the EU’s industrial policy for AI from 2017
						onwards: the laws, policies, institutions, funds, infrastructure and companies that shape
						it, as well as the relationships that connect them.
					</p>
				{:else if step === 1}
					<p>
						Here is one such entity: the <strong>EuroHPC Joint Undertaking</strong>. It manages
						Europe’s shared supercomputing infrastructure.
					</p>
				{:else if step === 2}
					<p>
						The
						<span class="inline-flex items-baseline gap-1 font-semibold" style:color={CATEGORY_INK.institutions}>
							<span class="size-3 self-center rounded-full" style:background-color={institutions?.color}></span>
							colour
						</span>
						of the circle represents which category an entity falls under.
					</p>
				{:else if step === 3}
					<p>
						Its <strong>size</strong> grows with the <strong>money</strong> committed to it. Its rim says how
						firm its money is:
						<span class="inline-flex align-middle"><MarkIcon mark="committed" /></span>
						<strong>ticked</strong> when the money is <strong>committed</strong>,
						<span class="inline-flex align-middle"><MarkIcon mark="announced" /></span>
						<strong>dashed</strong> when it is only <strong>announced</strong>, and one inside the other
						when part of what was announced is committed.
					</p>
				{:else if step === 4}
					<p>
						<span class="mr-1 inline-flex align-middle"><EdgeSwatch tier="pay" /></span>
						<strong style:color={keyColor('pay')}>Orange lines</strong> indicate various
						<strong style:color={keyColor('pay')}>funding channels</strong> linking entities in the network.
					</p>
				{:else if step === 5}
					<p>
						<span class="mr-1 inline-flex align-middle"><EdgeSwatch tier="build" /></span>
						<strong>Solid grey lines</strong> indicate
						<strong>structural connections</strong> between entities. For example, the EuroHPC JU has
						been governing AI factories since 2024.
					</p>
				{:else if step === 6}
					<p>
						<span class="mr-1 inline-flex align-middle"><EdgeSwatch tier="law" /></span>
						<strong style:color={keyColor('law')}>Blue dashed lines</strong> indicate
						<strong style:color={keyColor('law')}>policy-making</strong> (for example, “adopts”).
						<span class="mr-1 ml-1 inline-flex align-middle"><EdgeSwatch tier="note" /></span>
						<strong class="text-muted-foreground">Dotted grey lines</strong> indicate
						<strong class="text-muted-foreground">other relationships</strong> between entities (for
						example, “advises”, “references”).
					</p>
				{:else if step === 7}
					<p>
						{isMobile.current ? 'Tapping' : 'Clicking'} on an entity opens a detailed view, where you can
						read more about its funding, status, relationships and sources.
					</p>
				{:else}
					<p>
						{isMobile.current ? 'Tap any circle' : 'Hover over the network'} to explore the EU’s AI Industrial
						Policy for yourself!
					</p>
				{/if}
			</div>
			<ArrowButton label={STEPS[step].last ? 'Explore' : 'Next'} onclick={next} />
		</div>
	{/key}
</div>

<!-- On a phone the card's own cross ends it; the button would sit under the card. -->
{#if !STEPS[step].last}
	<div class="absolute bottom-safe-bottom z-50 max-md:hidden" style:right="calc({inset}px + var(--spacing-canvas))">
		<Button variant="canvas" class="h-auto gap-2 border-foreground px-2.5 py-1.5 text-base" onclick={end}>
			<XIcon class="size-3" strokeWidth={2} aria-hidden="true" />
			Skip intro
		</Button>
	</div>
{/if}
