<script lang="ts">
	import type { Snippet } from 'svelte';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { Badge } from '$lib/components/ui/badge';
	import { Button, buttonVariants } from '$lib/components/ui/button';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import {
		AI_SPECIFIC,
		CATEGORIES,
		EDGE_TYPES,
		FACT_KINDS,
		PRICE_BASES,
		STATUSES,
		TYPES_BY_CATEGORY,
		categorySlug,
		edgeVerb,
		type Row
	} from '$lib/graph/build';
	import { STATUS_LABEL, formatAmount, formatEuro } from '$lib/graph/format';
	import { asker } from '$lib/studio/confirm.svelte';
	import { setCell, type Studio } from '$lib/studio/studio.svelte';
	import Dot from './Dot.svelte';
	import EntityPicker from './EntityPicker.svelte';
	import FactPicker from './FactPicker.svelte';
	import Prop, { control } from './Prop.svelte';

	let {
		studio,
		id,
		onJump,
		onPreview
	}: { studio: Studio; id: string; onJump: (id: string) => void; onPreview: () => void } = $props();

	const row = $derived(studio.entity(id)!);
	const node = $derived(studio.nodeById.get(id));
	const facts = $derived(studio.factsOf(id));
	const outgoing = $derived(studio.outgoing(id));
	const incoming = $derived(studio.incoming(id));
	const issues = $derived(studio.issuesFor(id));

	/** The one row opened for editing; everything else reads as a single line. */
	let expanded = $state<string | null>(null);
	const opened = (rowId: string) => (open: boolean) => (expanded = open ? rowId : null);
	/** An opened row may sit below the fold, a new one especially. */
	const reveal = (el: HTMLElement) => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

	const ring = 'outline-none focus-visible:ring-2 focus-visible:ring-ring/40';
	const addButton = buttonVariants({ variant: 'ghost', size: 'icon-xs', class: 'ml-auto' });

	const STATUS: [string, string][] = STATUSES.map((s) => [s, STATUS_LABEL[s]]);

	const category = $derived(categorySlug(row.category));
	/** Procedure and entry into force only mean something for a legal act. */
	const isAct = $derived(category === 'legal');

	/** Free-text columns where reusing an existing value keeps the Sheet consistent. */
	const suggestions = (key: string) =>
		[...new Set(studio.book.entities.map((e) => e[key]).filter(Boolean))].sort();

	/**
	 * A list the editor can grow: the values the map knows, then every other
	 * value the workbook already uses, so a type added once (a new kind of
	 * private actor) is offered from then on.
	 */
	const grown = (known: string[], used: (string | undefined)[]) => [
		...known,
		...[...new Set(used.filter((v): v is string => !!v && !known.includes(v)))].sort()
	];
	const typeOptions = $derived(
		grown(
			TYPES_BY_CATEGORY[category],
			studio.book.entities.filter((e) => categorySlug(e.category) === category).map((e) => e.type)
		)
	);
	const priceBases = $derived(
		grown(
			PRICE_BASES,
			studio.book.budget_facts.map((f) => f.price_base)
		)
	);
	const edgeTypes = $derived(
		grown(
			EDGE_TYPES,
			studio.book.relationships.map((r) => r.edge_type)
		)
	);

	/** Which figures head the entity on the map: its committed one, and an announced one beside it. */
	const headlineIds = $derived(new Set([node?.budget?.factId, node?.announced?.factId]));

	const amount = (value: string | undefined) => (value ? Number(value) : null);

	function drawnAs(r: Row) {
		const link = studio.linkById.get(r.id);
		if (!link) return 'Not drawn';
		if (link.stamped) return 'Stamp';
		return `${studio.graph.edgeTiers.find((t) => t.id === link.tier)?.label} line`;
	}

	function factLabel(factId: string) {
		const f = studio.book.budget_facts.find((x) => x.id === factId);
		if (!f) return `${factId} (missing)`;
		const holder = studio.entity(f.entity_id)?.name ?? f.entity_id;
		return `${formatAmount(amount(f.amount_eur), f.price_base)} · ${holder}`;
	}

	function addRelation(dir: 'out' | 'in', other: string) {
		expanded = dir === 'out' ? studio.addRelation(id, other) : studio.addRelation(other, id);
	}

	/** A figure a line cites must not vanish from under it without a word. */
	async function removeFact(f: Row) {
		const lines = studio.linesUsing(f.id);
		const yes = await asker.ask({
			title: `Delete ${f.id}?`,
			description: lines.length
				? `It is used by ${lines.length === 1 ? 'line' : 'lines'} ${lines.map((r) => r.id).join(', ')}, which would lose their amount.`
				: undefined,
			action: 'Delete',
			destructive: true
		});
		if (yes) studio.remove('budget_facts', f);
	}

	async function removeRelation(r: Row) {
		if (await asker.ask({ title: `Delete ${r.id}?`, action: 'Delete', destructive: true }))
			studio.remove('relationships', r);
	}

	async function removeEntity() {
		const n = facts.length + outgoing.length + incoming.length;
		const yes = await asker.ask({
			title: `Delete ${row.name || id}?`,
			description: n ? `Its ${n} figures and relationships go with it.` : undefined,
			action: 'Delete',
			destructive: true
		});
		if (yes) {
			studio.removeEntity(id);
			onJump('');
		}
	}
</script>

{#snippet section(title: string, count: number, add: Snippet)}
	<div class="mt-10 mb-1 flex h-8 items-center gap-2 border-b">
		<h2 class="text-ui font-medium">{title}</h2>
		{#if count}<span class="text-ui text-muted-foreground tabular-nums">{count}</span>{/if}
		{@render add()}
	</div>
{/snippet}

{#snippet none()}
	<p class="px-2 py-2 text-ui text-muted-foreground/60">None</p>
{/snippet}

{#snippet details(footer: string, onDelete: () => void, fields: Snippet)}
	<div class="mt-1 mb-3 ml-3 grid scroll-mb-8 gap-px border-l pl-3" {@attach reveal}>
		{@render fields()}
		<div class="flex items-center gap-2 py-1.5 pl-2 text-xs text-muted-foreground">
			<span>{footer}</span>
			<Button variant="ghost" size="xs" class="ml-auto font-normal hover:bg-destructive/10 hover:text-destructive" onclick={onDelete}>
				Delete
			</Button>
		</div>
	</div>
{/snippet}

{#snippet relation(r: Row, dir: 'out' | 'in')}
	{@const otherId = dir === 'out' ? r.target_entity_id : r.source_entity_id}
	{@const other = otherId ? studio.entity(otherId) : undefined}
	{@const fact = r.budget_fact_ref ? studio.book.budget_facts.find((f) => f.id === r.budget_fact_ref) : undefined}
	<Collapsible.Root open={expanded === r.id} onOpenChange={opened(r.id)}>
	<div class="group/row flex h-9 items-center rounded-2xl hover:bg-muted/60 {expanded === r.id ? 'bg-muted/60' : ''}">
		<Collapsible.Trigger class="flex h-full min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 text-left text-ui {ring}">
			<span class="w-28 shrink-0 truncate {r.edge_type ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'}">
				{edgeVerb(r.edge_type, dir) || 'No type'}
			</span>
			{#if other}
				<Dot category={categorySlug(other.category)} />
				<span class="truncate">{other.name || 'Untitled'}</span>
			{:else}
				<span class="text-amber-600 dark:text-amber-400">{otherId ? `Unknown: ${otherId}` : 'No entity'}</span>
			{/if}
			<span class="ml-auto flex shrink-0 items-center gap-3 pl-3 text-muted-foreground tabular-nums">
				{#if fact}<span>{formatEuro(amount(fact.amount_eur))}</span>{/if}
				<span class="w-20 text-right">{r.starts_year ?? ''}{r.ends_year ? `–${r.ends_year}` : ''}</span>
			</span>
		</Collapsible.Trigger>
		{#if other}
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="icon-xs"
							class="mr-1 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"
							onclick={() => onJump(other.id)}
							aria-label="Open {other.name}"
						>
							<ArrowRightIcon />
						</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>Open {other.name || 'Untitled'}</Tooltip.Content>
			</Tooltip.Root>
		{/if}
	</div>
	<Collapsible.Content>
	{#if expanded === r.id}
		{#snippet fields()}
			<Prop label={dir === 'out' ? 'To' : 'From'}>
				<EntityPicker
					{studio}
					class="{control} flex items-center gap-2 text-left"
					onPick={(e) => setCell(r, dir === 'out' ? 'target_entity_id' : 'source_entity_id', e)}
				>
					{#if other}
						<Dot category={categorySlug(other.category)} />{other.name || 'Untitled'}
					{:else}
						<span class="text-muted-foreground/50">Select</span>
					{/if}
				</EntityPicker>
			</Prop>
			<Prop
				label="Type"
				row={r}
				key="edge_type"
				placeholder="Select"
				options={edgeTypes.map((t): [string, string] => [t, edgeVerb(t, dir)])}
				extensible
			/>
			<Prop label="Start year" row={r} key="starts_year" placeholder="YYYY" />
			<Prop label="End year" row={r} key="ends_year" placeholder="YYYY" />
			<Prop label="Figure">
				<FactPicker
					{studio}
					class="{control} flex items-center gap-2 text-left"
					onPick={(factId) => setCell(r, 'budget_fact_ref', factId)}
				>
					{#if r.budget_fact_ref}
						{factLabel(r.budget_fact_ref)}
						<span class="ml-auto text-xs text-muted-foreground tabular-nums">{r.budget_fact_ref}</span>
					{:else}
						<span class="text-muted-foreground/50">None</span>
					{/if}
				</FactPicker>
			</Prop>
			<Prop label="Source URL" row={r} key="source_url" link />
			<Prop label="Notes" row={r} key="notes" long />
		{/snippet}
		{@render details(`${r.id} · ${drawnAs(r)}`, () => removeRelation(r), fields)}
	{/if}
	</Collapsible.Content>
	</Collapsible.Root>
{/snippet}

<!-- Side by side when the pane has the room, which the preview beside it can take away. -->
<div class="flex min-h-full flex-col @4xl:flex-row">
	<article class="min-w-0 flex-1 px-6 pt-12 pb-24 @4xl:px-16">
		<div class="mx-auto max-w-2xl">
			<div class="flex items-start gap-2">
				<!-- A long name wraps rather than running out of sight; a name has no line breaks of its own. -->
				<textarea
					class="min-w-0 flex-1 resize-none overflow-hidden bg-transparent text-2xl font-semibold tracking-tight text-balance field-sizing-content outline-none placeholder:text-muted-foreground/40"
					rows={1}
					value={row.name ?? ''}
					placeholder="Untitled"
					oninput={(e) => setCell(row, 'name', e.currentTarget.value.replace(/\s*\n\s*/g, ' '))}
					onkeydown={(e) => e.key === 'Enter' && e.preventDefault()}
					aria-label="Name"
				></textarea>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" size="icon-sm" aria-label="More">
								<EllipsisIcon />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end">
						<DropdownMenu.Item class="text-ui" onclick={onPreview}>Show on map</DropdownMenu.Item>
						<DropdownMenu.Item class="text-ui" variant="destructive" onclick={removeEntity}>Delete</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>

			{#if issues.length}
				<ul class="mt-4 grid gap-1">
					{#each issues as issue (issue.text)}
						<li class="flex items-center gap-2 text-ui text-amber-700 dark:text-amber-400">
							<CircleAlertIcon class="size-3.5 shrink-0" />{issue.text}
						</li>
					{/each}
				</ul>
			{/if}

			{#snippet addFact()}
				<Tooltip.Root>
					<Tooltip.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="ghost"
								size="icon-xs"
								class="ml-auto"
								onclick={() => (expanded = studio.addFact(id))}
								aria-label="Add a figure"
							>
								<PlusIcon />
							</Button>
						{/snippet}
					</Tooltip.Trigger>
					<Tooltip.Content>Add a figure</Tooltip.Content>
				</Tooltip.Root>
			{/snippet}
			{@render section('Budget', facts.length, addFact)}
			{#each facts as f (f.id)}
				<Collapsible.Root open={expanded === f.id} onOpenChange={opened(f.id)}>
				<Collapsible.Trigger
					class="flex h-9 w-full items-center gap-3 rounded-2xl px-2 text-left text-ui hover:bg-muted/60 {ring} {expanded === f.id ? 'bg-muted/60' : ''}"
				>
					<span class="w-16 shrink-0 font-medium tabular-nums {f.amount_eur ? '' : 'text-amber-600 dark:text-amber-400'}">
						{f.amount_eur ? formatEuro(amount(f.amount_eur)) : 'No amount'}
					</span>
					<span class="w-40 shrink-0 truncate text-muted-foreground">
						{f.type ?? ''}{f.price_base && f.price_base !== 'current' ? ` · ${f.price_base} prices` : ''}
					</span>
					<span class="min-w-0 flex-1 truncate text-muted-foreground/60">{f.source_reference ?? ''}</span>
					{#if studio.linesUsing(f.id).length > 1}
						<Badge variant="warning" title="One figure on several lines reads as several times the money">
							{studio.linesUsing(f.id).length} lines
						</Badge>
					{/if}
					{#if headlineIds.has(f.id)}
						<Badge variant="secondary" class="font-normal text-muted-foreground">Headline</Badge>
					{/if}
				</Collapsible.Trigger>
				<Collapsible.Content>
				{#if expanded === f.id}
					{#snippet fields()}
						<Prop label="Entity">
							<!-- Moving a figure to the entity whose act set the amount. -->
							<EntityPicker
								{studio}
								class="{control} flex items-center gap-2 text-left"
								onPick={(e) => setCell(f, 'entity_id', e)}
							>
								<Dot {category} />{row.name || 'Untitled'}
							</EntityPicker>
						</Prop>
						<Prop label="Amount (€)" row={f} key="amount_eur" placeholder="e.g. 86000000000" />
						<Prop label="Kind" row={f} key="type" options={FACT_KINDS} />
						<Prop label="Price base" row={f} key="price_base" options={priceBases} extensible />
						<!-- One committed and one announced figure can head the entity; without a mark, the largest of each kind does. -->
						<Prop label="Headline" row={f} key="headline" placeholder="Automatic" toggle />
						<Prop label="Reference" row={f} key="source_reference" />
						<Prop label="Source URL" row={f} key="source_url" link />
						<Prop label="Notes" row={f} key="notes" long />
					{/snippet}
					{@render details(
						`${f.id} · ${formatEuro(amount(f.amount_eur))}${studio.linesUsing(f.id).length ? ` · on ${studio.linesUsing(f.id).map((r) => r.id).join(', ')}` : ''}`,
						() => removeFact(f),
						fields
					)}
				{/if}
				</Collapsible.Content>
				</Collapsible.Root>
			{:else}
				{@render none()}
			{/each}

			{#each [{ dir: 'out', rows: outgoing, label: 'Outgoing' }, { dir: 'in', rows: incoming, label: 'Incoming' }] as group (group.dir)}
				{@const dir = group.dir as 'out' | 'in'}
				{#snippet addRow()}
					<EntityPicker
						{studio}
						align="end"
						class={addButton}
						label="Add {group.label.toLowerCase()} relationship"
						onPick={(other) => addRelation(dir, other)}
					>
						<PlusIcon />
					</EntityPicker>
				{/snippet}
				{@render section(`${group.label} relationships`, group.rows.length, addRow)}
				{#each group.rows as r (r.id)}
					{@render relation(r, dir)}
				{:else}
					{@render none()}
				{/each}
			{/each}
		</div>
	</article>

	<aside class="w-full shrink-0 border-t px-4 py-10 @4xl:w-88 @4xl:border-t-0 @4xl:border-l">
		<!-- Columns, not grids: a grid track would grow to its longest value and push the panel off the page. -->
		<div class="flex flex-col gap-8">
			<section class="flex flex-col gap-px">
				<h3 class="mb-1 text-xs font-medium text-muted-foreground">Properties</h3>
				<Prop label="Category" row={row} key="category" options={CATEGORIES.map((c) => c.label)} />
				<Prop label="Type" row={row} key="type" options={typeOptions} extensible />
				<Prop label="Status" row={row} key="status" placeholder="None (policy document)" options={STATUS} />
				<Prop label="AI specific" row={row} key="ai_specific" options={AI_SPECIFIC} />
				<Prop label="Featured" row={row} key="featured" toggle />
				<Prop label="Aliases" row={row} key="aliases" placeholder="a / b" />
				{#if isAct}
					<Prop label="Procedure" row={row} key="procedure" list="suggest-procedure" />
				{/if}
				<Prop label="Description" row={row} key="short_description" long />
			</section>
			<section class="flex flex-col gap-px">
				<h3 class="mb-1 text-xs font-medium text-muted-foreground">Dates</h3>
				<!-- A year, a month or a day: the map shows each as entered ("2023", "February 2025"). -->
				<!-- The day the Commission proposed the act that creates, or would create, the entity. -->
				<Prop label="Proposed" row={row} key="date_proposed" placeholder="Year or YYYY-MM-DD" date />
				<Prop label="Established" row={row} key="date_established" placeholder="Year or YYYY-MM-DD" date />
				{#if isAct}
					<Prop label="In force" row={row} key="entry_into_force" placeholder="Year or YYYY-MM-DD" date />
				{/if}
				<Prop label="End date" row={row} key="date_end" placeholder="Ongoing" date />
				<!-- Only when the entity should enter the story on a different day than it was established. -->
				<Prop label="Timeline date" row={row} key="date_enters_picture" placeholder="Same as Established" date />
				<Prop label="Last updated" row={row} key="last_updated" placeholder="Set on save" />
			</section>
			<section class="flex flex-col gap-px">
				<h3 class="mb-1 text-xs font-medium text-muted-foreground">Sources</h3>
				<Prop label="Legal source" row={row} key="legal_source" long />
				<Prop label="Source URL" row={row} key="source_url" link />
				<Prop label="Notes" row={row} key="notes" long />
			</section>
			<p class="text-xs text-muted-foreground/60 tabular-nums">{id}</p>
		</div>
		<datalist id="suggest-procedure">
			{#each suggestions('procedure') as s (s)}<option value={s}></option>{/each}
		</datalist>
	</aside>
</div>
