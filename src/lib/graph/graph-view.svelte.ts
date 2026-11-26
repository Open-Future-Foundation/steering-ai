import { browser } from '$app/environment';
import { published, readDraft } from '$lib/studio/draft';
import { buildGraph, slugify } from './build';
import { isSpan, OPENING_TIERS, standingOf } from './marks';
import { IsMobile } from '$lib/hooks/is-mobile.svelte.js';

/** A phone, where the detail panel would cover the whole view. */
const phone = new IsMobile();
import type {
	BudgetFact,
	CategoryId,
	EdgeTierId,
	GraphLink,
	GraphNode,
	Standing
} from './types';

// The studio's preview tab draws the unexported draft; every other page draws
// the workbook committed with the site.
const draft = browser && location.pathname.startsWith('/studio/preview') ? readDraft() : null;
export const data = buildGraph(draft?.book ?? published);

export const categories = data.categories;
export const edgeGroups = data.edgeGroups;

export const categoryById = new Map(categories.map((c) => [c.id, c]));
export const edgeTiers = data.edgeTiers;
export const edgeTierById = new Map(edgeTiers.map((t) => [t.id, t]));
export const stampInstitutions = data.stampInstitutions;
export const stampById = new Map(stampInstitutions.map((s) => [s.key, s]));

/** Only the edges that are drawn as lines; stamped ones live on their target node. */
export const drawnLinks = data.links.filter((l) => !l.stamped);
export const nodeById = new Map(data.nodes.map((n) => [n.id, n]));
const nodeBySlug = new Map(data.nodes.map((n) => [n.slug, n]));
// Links made before an entity took a short name (?focus=digital-europe-programme) still open it.
for (const n of data.nodes)
	for (const alias of [n.name, ...n.aliases]) {
		const slug = slugify(alias);
		if (slug && !nodeBySlug.has(slug)) nodeBySlug.set(slug, n);
	}

/**
 * The entity a link points at: by its readable address (?focus=investeu) or
 * by its id (?focus=C006, as the studio links its preview). Anything else,
 * an entity since removed included, is null and the map opens as usual.
 */
function resolveEntity(value: string | null): GraphNode | null {
	if (!value) return null;
	return nodeBySlug.get(value.toLowerCase()) ?? nodeById.get(value.toUpperCase()) ?? null;
}

/** How each filter is written in a link, so an address reads as words. */
const CATEGORY_PARAM: Record<CategoryId, string> = {
	institutions: 'institutions',
	legal: 'milestones',
	capital: 'capital',
	infrastructure: 'infrastructure'
};
const TIER_PARAM: Record<EdgeTierId, string> = {
	pay: 'funding',
	build: 'structural',
	law: 'policy-making',
	note: 'other'
};
const fromParam = <K extends string>(table: Record<K, string>, value: string) =>
	(Object.keys(table) as K[]).find((key) => table[key] === value);

export const [YEAR_MIN, YEAR_MAX] = data.meta.yearRange;

/**
 * Adjacency, so hover/selection can highlight a node's immediate world.
 * `neighbours` follows the drawn lines only, so lighting up an act does not
 * also light up the Commission across an empty gap; `incidentLinks` keeps every
 * relationship, stamps included, for the detail panel.
 */
export const neighbours = new Map<string, Set<string>>();
export const incidentLinks = new Map<string, GraphLink[]>();
for (const node of data.nodes) {
	neighbours.set(node.id, new Set());
	incidentLinks.set(node.id, []);
}
for (const link of data.links) {
	incidentLinks.get(link.source)?.push(link);
	incidentLinks.get(link.target)?.push(link);
	if (link.stamped) continue;
	neighbours.get(link.source)?.add(link.target);
	neighbours.get(link.target)?.add(link.source);
}

/**
 * The funding chain: every money edge, plus the structural ties that hand a
 * vehicle's money on to the infrastructure it runs (EuroHPC -> AI Factories).
 * It is what the map is laid out around and what a click traces.
 */
const chainLinks = drawnLinks.filter(
	(l) =>
		l.money ||
		(l.tier === 'build' &&
			nodeById.get(l.source)?.category !== 'legal' &&
			nodeById.get(l.target)?.category === 'infrastructure')
);

const upstream = new Map<string, GraphLink[]>();
const downstream = new Map<string, GraphLink[]>();
for (const link of chainLinks) {
	upstream.set(link.target, [...(upstream.get(link.target) ?? []), link]);
	downstream.set(link.source, [...(downstream.get(link.source) ?? []), link]);
}

/**
 * Each chain entity's step from where its money starts: the longest path in,
 * so a programme funded both directly by the MFF and through another programme
 * sits below both. Relaxed a bounded number of times, so a stray cycle in the
 * workbook cannot hang the build.
 */
export const moneyLayer = new Map<string, number>();
for (const link of chainLinks) {
	moneyLayer.set(link.source, 0);
	moneyLayer.set(link.target, 0);
}
for (let pass = 0; pass < moneyLayer.size; pass++) {
	let changed = false;
	for (const link of chainLinks) {
		const next = moneyLayer.get(link.source)! + 1;
		if (next > moneyLayer.get(link.target)! && next < moneyLayer.size) {
			moneyLayer.set(link.target, next);
			changed = true;
		}
	}
	if (!changed) break;
}

function walk(from: string, edges: Map<string, GraphLink[]>, end: 'source' | 'target') {
	const seen = new Set<string>([from]);
	const via = new Set<string>();
	const queue = [from];
	while (queue.length) {
		for (const link of edges.get(queue.pop()!) ?? []) {
			via.add(link.id);
			const next = link[end];
			if (seen.has(next)) continue;
			seen.add(next);
			queue.push(next);
		}
	}
	return { nodes: seen, links: via };
}

/**
 * Whether an entity shows money of a kind, as its circle and caption do: the
 * headline's own kind, or an announced figure printed beside a committed one
 * ("€1bn · €30bn announced"). Older figures a later one replaced do not count.
 */
function holdsMoney(
	node: Pick<GraphNode, 'budget' | 'announced'>,
	kind: NonNullable<BudgetFact['kind']>
) {
	if (node.budget?.kind === kind) return true;
	return kind === 'announced' && !!node.announced;
}

const onChain = (id: string) => moneyLayer.has(id);

/** Where an entity's money comes from and where it goes, all the way along. */
export function moneyTrail(id: string) {
	if (!moneyLayer.has(id)) return null;
	const up = walk(id, upstream, 'source');
	const down = walk(id, downstream, 'target');
	return {
		nodes: new Set([...up.nodes, ...down.nodes]),
		links: new Set([...up.links, ...down.links])
	};
}

const normalise = (value: string) =>
	value
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '');

/** Everything a node can be matched on by the search box. */
const searchIndex = new Map(
	data.nodes.map((n) => [
		n.id,
		normalise([n.name, ...n.aliases, n.type ?? '', n.legalSource ?? ''].join(' '))
	])
);

/**
 * How the year window picks entities: the map shows what entered the story in
 * those years, the timeline what was alive at any point during them.
 */
type TimeMode = 'enters' | 'overlap';

export class GraphState {
	readonly timeMode: TimeMode;

	constructor({ timeMode = 'enters' }: { timeMode?: TimeMode } = {}) {
		this.timeMode = timeMode;
	}

	search = $state('');
	/**
	 * The filters highlight rather than remove: picking a category or a kind
	 * of relationship lights it up and dims the rest, which stays on the map
	 * for context. Picking it again clears it. Nothing is ever removed, so the
	 * money chain is never cut. Categories and relationships can be combined.
	 */
	highlightedCategories = $state<ReadonlySet<CategoryId>>(new Set());
	highlightedTiers = $state<ReadonlySet<EdgeTierId>>(new Set());
	/**
	 * Committed or announced money, read off the circle and its caption: the
	 * ticked rim and its headline for committed; the dashed rim, or an
	 * announced figure printed beside a committed one, for announced.
	 */
	highlightedMoney = $state<NonNullable<BudgetFact['kind']> | null>(null);
	/** Active, proposed, or no longer active (superseded or ended), as the circles show it. */
	highlightedStatus = $state<Standing | null>(null);
	/**
	 * The entity whose whole funding chain is lit, upstream and downstream. Off
	 * unless asked for in the detail panel, so a click lights the same entities
	 * the panel lists and nothing more.
	 */
	chainId = $state<string | null>(null);
	yearFrom = $state(YEAR_MIN);
	yearTo = $state(YEAR_MAX);
	selectedId = $state<string | null>(null);
	/**
	 * The detail panel stepped aside, the entity still selected: on a phone
	 * so the map can be read, and on switching to the timeline so it opens
	 * with the whole width. A bar brings it back, as does clicking the
	 * entity again. Opening another entity brings the panel back with it,
	 * except one tapped on the map or the timeline on a phone (see
	 * `pickedOnCanvas`).
	 */
	panelAside = $state(false);
	/**
	 * Set as an entity is picked on the map or the timeline itself. On a
	 * phone the panel would cover what was just tapped, so the entity opens
	 * with the panel aside: its ties lit, its name in a bar to open the rest.
	 */
	pickedOnCanvas = false;

	/**
	 * Open an entity picked on the map or the timeline. Opening one ends a
	 * search, so closing it returns to the whole view. On a phone the panel
	 * starts aside, decided here with the selection itself, so it is never
	 * drawn open for a moment first.
	 */
	openFromCanvas(id: string) {
		this.search = '';
		this.pickedOnCanvas = true;
		this.panelAside = phone.current;
		this.selectedId = id;
	}
	/**
	 * The guided tour (see GuidedTour.svelte): while it runs, which part of
	 * the rail it is talking about (the rest of the rail steps back; 'none'
	 * steps all of it back) and which kind of line (the open entity's other
	 * lines step back).
	 */
	touring = $state(false);
	tourKey = $state<'none' | 'category' | 'money' | 'relationship' | null>(null);
	tourTiers = $state<readonly EdgeTierId[] | null>(null);
	/**
	 * Set while the tour walks a phone through the map. Its entity's ties
	 * reach too far to frame on a narrow screen, so the map closes in on the
	 * entity and its nearest neighbours instead, without line captions.
	 */
	tourFrame = $state(false);
	hoveredId = $state<string | null>(null);
	/**
	 * Whether pointing at an entity lights its neighbourhood and dims the
	 * rest. The timeline does; the network map keeps still under the pointer
	 * and lights only the entity's own lines, so a passing cursor does not
	 * make the whole map flicker.
	 */
	hoverFocus = $state(true);
	playing = $state(false);

	query = $derived(normalise(this.search.trim()));

	/** Ids matching the search box. Empty query means "no search running". */
	matches = $derived.by(() => {
		const matched = new Set<string>();
		if (!this.query) return matched;
		for (const [id, haystack] of searchIndex) {
			if (haystack.includes(this.query)) matched.add(id);
		}
		return matched;
	});

	visibleNodes = $derived.by(() => {
		const visible = new Set<string>();
		for (const node of data.nodes) {
			const year = node.entersYear;
			if (year !== null && year > this.yearTo) continue;
			// A span is still in the window after the year it entered; an event is not.
			const last = this.timeMode === 'overlap' && isSpan(node) ? node.endsYear : year;
			if (last !== null && last < this.yearFrom) continue;
			visible.add(node.id);
		}
		return visible;
	});

	visibleLinks = $derived.by(() => {
		const nodes = this.visibleNodes;
		const visible = new Set<string>();
		for (const link of data.links) {
			if (!nodes.has(link.source) || !nodes.has(link.target)) continue;
			if (link.startYear !== null && link.startYear > this.yearTo) continue;
			if (link.endYear !== null && link.endYear < this.yearFrom) continue;
			visible.add(link.id);
		}
		return visible;
	});

	/** The node whose neighbourhood is currently lit up, if any. */
	focusId = $derived((this.hoverFocus ? this.hoveredId : null) ?? this.selectedId);

	/** The funding chain, when it has been asked for on the focused entity. */
	focusTrail = $derived(
		this.focusId && this.focusId === this.chainId ? moneyTrail(this.focusId) : null
	);

	/** Every entity the focused one has a relationship with (stamps included), as the panel lists them. */
	focusNeighbourhood = $derived.by(() => {
		if (!this.focusId) return null;
		const set = new Set([this.focusId]);
		for (const link of incidentLinks.get(this.focusId) ?? []) {
			set.add(link.source);
			set.add(link.target);
		}
		for (const id of this.focusTrail?.nodes ?? []) set.add(id);
		return set;
	});

	/** Lines to light: every one of the focused entity's own (stamps included), plus the funding chain when it is on. */
	focusLinks = $derived.by(() => {
		const id = this.focusId;
		if (!id) return null;
		const set = new Set(this.focusTrail?.links ?? []);
		for (const link of data.links) {
			if (link.source === id || link.target === id) set.add(link.id);
		}
		return set;
	});

	selectedNode = $derived<GraphNode | null>(
		this.selectedId ? (nodeById.get(this.selectedId) ?? null) : null
	);

	/** Whether a line is of a highlighted kind. A stamp counts as Policy-making (a proposal, an adoption, a consent or a consultation). */
	private passesTier(link: Pick<GraphLink, 'tier'>) {
		const tiers = this.highlightedTiers;
		return !tiers.size || tiers.has(link.tier);
	}

	/** Entities at either end of a visible line of a highlighted kind, stamps included. */
	tierMembers = $derived.by(() => {
		const members = new Set<string>();
		if (!this.highlightedTiers.size) return members;
		for (const link of data.links) {
			if (link.stamped && !this.highlightedTiers.has('law')) continue;
			if (!this.passesTier(link) || !this.visibleLinks.has(link.id)) continue;
			members.add(link.source);
			members.add(link.target);
		}
		return members;
	});

	/**
	 * Entities at either end of a visible funding or structural line: what the
	 * map opens on. The rest (a report or a strategy tied to the map only by
	 * references or policy-making) recede at rest and go unnamed, as they do
	 * with the Funding and Structural filters on, rather than hang in the
	 * middle of the map with no line to anything. A featured entity is the
	 * story, so it is always lit, money or not (the European Competitiveness
	 * Fund is announced and has no lines yet).
	 */
	openingMembers = $derived.by(() => {
		const members = new Set<string>(data.nodes.filter((n) => n.featured).map((n) => n.id));
		for (const link of data.links) {
			if (link.stamped || !OPENING_TIERS.has(link.tier) || !this.visibleLinks.has(link.id)) continue;
			members.add(link.source);
			members.add(link.target);
		}
		return members;
	});

	isHighlighting = $derived(
		this.highlightedCategories.size > 0 ||
			this.highlightedTiers.size > 0 ||
			this.highlightedMoney !== null ||
			this.highlightedStatus !== null
	);

	isDimming = $derived(
		this.matches.size > 0 || this.focusNeighbourhood !== null || this.isHighlighting
	);

	private passesHighlights(id: string) {
		const node = nodeById.get(id);
		if (!node) return false;
		const categories = this.highlightedCategories;
		if (categories.size && !categories.has(node.category)) return false;
		if (this.highlightedTiers.size && !this.tierMembers.has(id)) return false;
		if (this.highlightedMoney && !holdsMoney(node, this.highlightedMoney)) return false;
		if (this.highlightedStatus && standingOf(node) !== this.highlightedStatus) return false;
		return true;
	}

	isEmphasised(id: string) {
		if (this.focusNeighbourhood) return this.focusNeighbourhood.has(id);
		if (this.matches.size > 0) return this.matches.has(id);
		if (!this.isHighlighting) return this.openingMembers.has(id);
		return this.passesHighlights(id);
	}

	/**
	 * Whether a line stays lit under the highlights: it must be of a
	 * highlighted kind, touch a highlighted category (a programme's money
	 * arriving from the MFF still counts), and carry money of the highlighted
	 * kind. A stamp is drawn only while Policy-making is on.
	 */
	isLinkHighlighted(link: Pick<GraphLink, 'source' | 'target' | 'tier' | 'stamped' | 'budgetFact'>) {
		const source = nodeById.get(link.source);
		const target = nodeById.get(link.target);
		if (!source || !target) return false;
		if (link.stamped && !this.highlightedTiers.has('law')) return false;
		if (!this.passesTier(link)) return false;
		const categories = this.highlightedCategories;
		if (categories.size && !categories.has(source.category) && !categories.has(target.category))
			return false;
		if (this.highlightedMoney && link.budgetFact?.kind !== this.highlightedMoney) return false;
		const status = this.highlightedStatus;
		if (status && standingOf(source) !== status && standingOf(target) !== status) return false;
		return true;
	}

	highlightCategory(id: CategoryId) {
		const next = new Set(this.highlightedCategories);
		if (!next.delete(id)) next.add(id);
		this.highlightedCategories = next;
	}

	highlightMoney(kind: NonNullable<BudgetFact['kind']>) {
		this.highlightedMoney = this.highlightedMoney === kind ? null : kind;
	}

	highlightStatus(status: Standing) {
		this.highlightedStatus = this.highlightedStatus === status ? null : status;
	}

	/**
	 * Add a kind of relationship to the highlight, or take it out again. The
	 * filter works in story verbs rather than workbook families, because a
	 * money edge is Funding whatever its verb.
	 */
	highlightTier(id: EdgeTierId) {
		const next = new Set(this.highlightedTiers);
		if (!next.delete(id)) next.add(id);
		this.highlightedTiers = next;
	}

	/** Every filter back off; whatever is selected stays selected. */
	clearFilters() {
		this.search = '';
		this.highlightedCategories = new Set();
		this.highlightedTiers = new Set();
		this.highlightedMoney = null;
		this.highlightedStatus = null;
		this.yearFrom = YEAR_MIN;
		this.yearTo = YEAR_MAX;
		this.playing = false;
	}

	/**
	 * The view as a link: the selected entity, its funding chain, and every
	 * filter in force, in words (?focus=ai-factories&chain=1,
	 * ?category=capital&money=committed). The year window is the timeline's
	 * alone; the network map has no control to undo it, so it never reads one.
	 */
	toParams(params: URLSearchParams, { years = false } = {}) {
		const set = (key: string, value: string | null) => {
			if (value) params.set(key, value);
			else params.delete(key);
		};
		const node = this.selectedNode;
		set('focus', node?.slug ?? null);
		set('chain', node && this.chainId === node.id ? '1' : null);
		set('q', this.search.trim() || null);
		set('category', [...this.highlightedCategories].map((c) => CATEGORY_PARAM[c]).join(',') || null);
		set('relationship', [...this.highlightedTiers].map((t) => TIER_PARAM[t]).join(',') || null);
		set('money', this.highlightedMoney);
		set('status', this.highlightedStatus);
		const window = years && (this.yearFrom !== YEAR_MIN || this.yearTo !== YEAR_MAX);
		set('from', window ? String(this.yearFrom) : null);
		set('to', window ? String(this.yearTo) : null);
	}

	/** Restore a view from a link; values it does not recognise are ignored. */
	fromParams(params: URLSearchParams, { years = false } = {}) {
		const list = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean);
		this.search = params.get('q') ?? '';
		this.highlightedCategories = new Set(
			list('category')
				.map((v) => fromParam(CATEGORY_PARAM, v))
				.filter((c): c is CategoryId => !!c)
		);
		this.highlightedTiers = new Set(
			list('relationship')
				.map((v) => fromParam(TIER_PARAM, v))
				.filter((t): t is EdgeTierId => !!t)
		);
		const money = params.get('money');
		this.highlightedMoney = money === 'committed' || money === 'announced' ? money : null;
		const status = params.get('status');
		this.highlightedStatus =
			status === 'active' || status === 'proposed' || status === 'past' ? status : null;
		if (years) {
			const from = Number(params.get('from'));
			const to = Number(params.get('to'));
			if (from >= YEAR_MIN && to <= YEAR_MAX && from <= to) {
				this.yearFrom = from;
				this.yearTo = to;
			}
		}
		const node = resolveEntity(params.get('focus'));
		// The studio's preview pane is as narrow as a phone, where the panel would
		// cover the map: it asks for the entity lit with its panel aside, as a tap does.
		if (node && params.get('panel') === 'aside') this.pickedOnCanvas = true;
		this.selectedId = node?.id ?? null;
		this.chainId = node && params.get('chain') === '1' && onChain(node.id) ? node.id : null;
	}

	get isFiltered() {
		return (
			this.search !== '' ||
			this.isHighlighting ||
			this.yearFrom !== YEAR_MIN ||
			this.yearTo !== YEAR_MAX
		);
	}
}
