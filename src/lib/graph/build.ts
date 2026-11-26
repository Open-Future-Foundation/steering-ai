/**
 * Turn the workbook's three sheets into the graph the app draws.
 *
 * Runs in the browser (the site and the studio's live preview build from rows
 * on load) and in Node (`scripts/import-workbook.ts`), so it imports nothing
 * but types.
 */

import type {
	BudgetFact,
	CategoryId,
	EdgeGroupId,
	EdgeTierId,
	GraphData,
	GraphLink,
	GraphNode,
	NodeStatus,
	StampKey,
	StampVerb
} from './types';

/** One spreadsheet row, keyed by the sheet's own header. */
export type Row = Record<string, string>;

export interface Workbook {
	/** File the rows came from, and the day they were taken: the timeline's "today". */
	source: string;
	asOf: string;
	/** Header order per sheet, so an export puts the columns back where they were. */
	columns: { entities: string[]; budget_facts: string[]; relationships: string[] };
	entities: Row[];
	budget_facts: Row[];
	relationships: Row[];
}

/**
 * Colours from the refined map design. Capital takes the brand orange, the
 * colour money flows in, so a programme and the lines it pays out read as
 * one; infrastructure, where the money lands, is indigo. Institutions are
 * the data-viz green and policy milestones the brand blue. `prefix` starts
 * each new entity id.
 */
export const CATEGORIES: { id: CategoryId; label: string; color: string; prefix: string }[] = [
	{ id: 'institutions', label: 'Institutions & Governance', color: '#02B76B', prefix: 'I' },
	{ id: 'legal', label: 'Policy milestones', color: '#50A9ED', prefix: 'L' },
	{ id: 'capital', label: 'Capital & Programmes', color: '#FF582E', prefix: 'C' },
	{ id: 'infrastructure', label: 'Infrastructure & Beneficiaries', color: '#4C53D9', prefix: 'B' }
];

/**
 * Category names the workbook has used before, so an older copy of the Sheet
 * still sorts every entity. Governance bodies and the private ecosystem were
 * folded into Institutions & Governance; Legal & Policy Events became Policy
 * milestones.
 */
const CATEGORY_ALIASES: Record<string, CategoryId> = {
	institutions: 'institutions',
	'legal & policy events': 'legal',
	'legal and policy events': 'legal',
	'intermediaries & governance': 'institutions',
	'private ecosystem': 'institutions'
};

/**
 * The kinds of entity each category holds, for the studio's Type menu. A
 * value the Sheet already uses that is not listed here still shows up, so
 * nothing is lost when the list is tightened.
 */
export const TYPES_BY_CATEGORY: Record<CategoryId, string[]> = {
	institutions: [
		'EU institution',
		'EU body or agency',
		'Member States',
		'Joint Undertaking',
		'Governing body',
		'European Digital Infrastructure Consortium',
		'Private actor: industry association',
		'Private actor: private equity firm'
	],
	legal: [
		'Conclusions or declaration',
		'Communication or strategy',
		'Legislative proposal',
		'Regulation',
		'Decision',
		'Agreement',
		'Report',
		'Announcement'
	],
	capital: [
		'EU spending programme',
		'Fund within a programme',
		'Investment fund or fund-of-funds',
		'Policy umbrella',
		'Initiative or label',
		'Private actor: investor coalition',
		'Investor'
	],
	infrastructure: ['Infrastructure network', 'Facility', 'Project', 'Private actor: company']
};

/**
 * The legend groups the workbook's edge types into a handful of readable
 * families. `dash` is the SVG stroke-dasharray used both on the canvas and in
 * the legend swatch; `marker` picks the arrow head.
 */
const EDGE_GROUPS: [EdgeGroupId, string, string[], string, 'arrow' | 'none'][] = [
	['adopt', 'adopt', ['adopts'], '', 'arrow'],
	['propose', 'propose', ['proposes'], '4 3', 'arrow'],
	['consult', 'consult', ['consults'], '1 4', 'arrow'],
	['consent', 'consent', ['consents'], '1 4', 'arrow'],
	['structural', 'structural', ['establishes', 'comprises', 'governs'], '', 'none'],
	['fund', 'fund', ['funds'], '8 3', 'arrow'],
	['replace', 'replace', ['supersedes'], '10 3 2 3', 'arrow'],
	['amend', 'amend', ['amends'], '2 3', 'arrow'],
	['reference', 'reference', ['references'], '1 5', 'none'],
	// A non-voting advisory seat is a footnote, not law-making.
	['advise', 'advise', ['advises'], '1 5', 'arrow'],
	// Catch-all for any edge type the workbook grows that has no family yet, so
	// a new verb shows up as "other" instead of silently posing as a citation.
	['other', 'other', [], '1 5', 'none']
];

/**
 * How each relationship reads from either end: "funds X" on the giver's
 * panel, "funded by Y" on the receiver's. Shared by the studio and the map's
 * detail panel so the two never word a line differently.
 */
const EDGE_VERBS: Record<string, { out: string; in: string }> = {
	adopts: { out: 'adopts', in: 'adopted by' },
	proposes: { out: 'proposes', in: 'proposed by' },
	consults: { out: 'consulted on', in: 'consulted' },
	consents: { out: 'consents to', in: 'consent of' },
	amends: { out: 'amends', in: 'amended by' },
	establishes: { out: 'establishes', in: 'established by' },
	comprises: { out: 'comprises', in: 'part of' },
	governs: { out: 'governs', in: 'governed by' },
	funds: { out: 'funds', in: 'funded by' },
	supersedes: { out: 'supersedes', in: 'superseded by' },
	references: { out: 'references', in: 'referenced by' },
	advises: { out: 'advises', in: 'advised by' }
};

export function edgeVerb(type: string | undefined, direction: 'out' | 'in'): string {
	if (!type) return '';
	return EDGE_VERBS[type]?.[direction] ?? type;
}

export const EDGE_TYPES = EDGE_GROUPS.flatMap(([, , types]) => types);
const EDGE_TYPE_TO_GROUP = new Map(
	EDGE_GROUPS.flatMap(([id, , types]) => types.map((t) => [t, id]))
);

/**
 * The families collapse into the verbs the story is actually about, plus
 * footnotes. Only these tiers are drawn distinctly on the canvas; the finer
 * family survives in the detail panel as text, where it is legible.
 */
const EDGE_TIERS: [EdgeTierId, string, EdgeGroupId[]][] = [
	['pay', 'Funding', ['fund']],
	['build', 'Structural', ['structural']],
	// "adopts" covers laws and policy documents alike, so this is policy-making, not legislation.
	['law', 'Policy-making', ['adopt', 'propose', 'amend', 'consult', 'consent']],
	['note', 'Other', ['replace', 'reference', 'advise', 'other']]
];
const GROUP_TO_TIER = new Map(EDGE_TIERS.flatMap(([id, , groups]) => groups.map((g) => [g, id])));

/**
 * The legislative triad appears on almost half of all edges. Those edges carry
 * no information the reader lacks (an institution pointing at an act adopts it
 * by definition), so instead of spokes to three hubs they become stamps on the
 * act itself: a fixed-order row of Commission | Parliament | Council marks.
 */
const STAMP_INSTITUTIONS: [StampKey, string, string, string][] = [
	['commission', 'I002', 'European Commission', 'C'],
	['parliament', 'I004', 'European Parliament', 'P'],
	['council', 'I003', 'Council of the EU', 'Cl']
];
const STAMP_BY_ENTITY = new Map(STAMP_INSTITUTIONS.map(([key, eid]) => [eid, key]));

const STAMP_VERB: Record<string, StampVerb> = {
	adopts: 'adopt',
	proposes: 'propose',
	consults: 'consult',
	consents: 'consent'
};
/** When one institution has several ties to an act, the stamp keeps the strongest. */
const STAMP_RANK: Record<StampVerb, number> = { adopt: 4, consent: 3, propose: 2, consult: 1 };

/**
 * Budget frameworks are the period everything else happens inside. By
 * theme, the timeline draws them as a band behind all lanes, as they belong
 * to no one story; by category, they sit in the Policy milestones lane with
 * the other regulations, where readers look for them.
 */
const ERA_ENTITIES = new Set(['L010']);

/**
 * Entities the map always names, whether or not money passes through them.
 * Once the workbook has a `featured` column, it decides instead.
 */
const FEATURED_ENTITIES = new Set(['I002', 'G001', 'G005', 'L024', 'B007', 'B009']);

/**
 * Verbs that carry money when the line cites a figure and its source holds
 * money (see markMoney); `funds` always does.
 */
const MONEY_VERBS = new Set(['establishes', 'comprises']);

/** The record starts in 2017; an earlier date on a row does not stretch the axis. */
const FIRST_YEAR = 2017;

/**
 * Committed: set in law or by a formal decision. Announced: a target or pledge.
 * Older workbooks said "legislated" or "approximate" for committed money; both
 * still read as committed until re-tagged.
 */
function commitment(type: string | undefined): BudgetFact['kind'] {
	if (!type) return null;
	return type.toLowerCase() === 'announced' ? 'announced' : 'committed';
}

/** Allowed values the workbook README documents, for the studio's selects. */
export const STATUSES: NodeStatus[] = ['active', 'proposed', 'superseded', 'ended'];
export const AI_SPECIFIC = ['Yes', 'Partly', 'No'];
export const FACT_KINDS = ['committed', 'announced'];
export const PRICE_BASES = ['current', '2018'];

/** Values older workbooks used, read as their current equivalents. */
const STATUS_ALIASES: Record<string, NodeStatus> = { in_force: 'active' };
const FACT_KIND_ALIASES: Record<string, string> = { legislated: 'committed' };
const CATEGORY_RENAMES: Record<string, string> = { 'Legal & Policy Events': 'Policy milestones' };

function parseStatus(value: string | undefined): NodeStatus | null {
	const text = value?.trim().toLowerCase() ?? '';
	if (!text) return null;
	if ((STATUSES as string[]).includes(text)) return text as NodeStatus;
	return STATUS_ALIASES[text] ?? null;
}

/**
 * A column the Sheet should have, placed after `after`, so it is there to be
 * filled in even before any row uses it.
 */
function withColumn(columns: string[], name: string, after: string): string[] {
	if (columns.includes(name)) return columns;
	const at = columns.indexOf(after);
	return at < 0 ? [...columns, name] : [...columns.slice(0, at + 1), name, ...columns.slice(at + 1)];
}

/**
 * Bring a workbook written under older conventions up to date: "in_force"
 * became "active", "legislated" became "committed", the category "Legal &
 * Policy Events" became "Policy milestones", and the essay-chapter column
 * `story_section` is no longer used. The `headline` (budget facts) and
 * `date_proposed` (entities) columns are added where missing. Rows already
 * current are left alone.
 */
export function upgradeWorkbook(book: Workbook): Workbook {
	const entities = book.entities.map((row) => {
		const next = { ...row };
		delete next.story_section;
		if (next.status && STATUS_ALIASES[next.status.trim().toLowerCase()])
			next.status = STATUS_ALIASES[next.status.trim().toLowerCase()];
		if (next.category && CATEGORY_RENAMES[next.category.trim()])
			next.category = CATEGORY_RENAMES[next.category.trim()];
		return next;
	});
	const budget_facts = book.budget_facts.map((row) => {
		const next = { ...row };
		if (next.type && FACT_KIND_ALIASES[next.type.trim().toLowerCase()])
			next.type = FACT_KIND_ALIASES[next.type.trim().toLowerCase()];
		return next;
	});
	return {
		...book,
		columns: {
			...book.columns,
			entities: withColumn(
				book.columns.entities.filter((c) => c !== 'story_section'),
				'date_proposed',
				'date_established'
			),
			budget_facts: withColumn(book.columns.budget_facts, 'headline', 'type')
		},
		entities,
		budget_facts
	};
}

/** So "" reads as missing. */
function tidy(rows: Row[]): Row[] {
	return rows
		.map((row) => {
			const out: Row = {};
			for (const [key, value] of Object.entries(row)) {
				const text = String(value ?? '').trim();
				if (key && text) out[key] = text;
			}
			return out;
		})
		.filter((row) => Object.keys(row).length);
}

/**
 * Normalise whitespace and the smart quotes the workbook uses in prose.
 * Paragraph breaks are kept: a cell's line breaks are shown as line breaks.
 */
function clean(value: string | undefined): string | null {
	if (!value) return null;
	const text = value
		.replace(/\r\n?/g, '\n')
		.replace(/[ \t\f\v]+/g, ' ')
		.replace(/ ?\n ?/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
		.replace(/[“”]/g, '"')
		.replace(/[‘’]/g, "'");
	return text || null;
}

/** '2017.0' / '2017' / '2017-03-23' -> 2017. */
function parseYear(value: string | undefined): number | null {
	const match = value?.trim().match(/^(\d{4})/);
	return match ? Number(match[1]) : null;
}

/**
 * Normalise the several date shapes in the workbook to an ISO date. Handles
 * 'YYYY', 'YYYY-MM', 'YYYY-MM-DD' and the span form 'YYYY-YY' (e.g. '2019-20'),
 * which must not be read as month 20.
 */
function parseDate(value: string | undefined): string | null {
	if (!value) return null;
	const text = value.trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
	const month = text.match(/^(\d{4})-(\d{1,2})$/);
	if (month && Number(month[2]) >= 1 && Number(month[2]) <= 12) {
		return `${month[1]}-${month[2].padStart(2, '0')}-01`;
	}
	const year = text.match(/^(\d{4})/);
	return year ? `${year[1]}-01-01` : null;
}

/**
 * A date as precise as the workbook gives it: 'YYYY', 'YYYY-MM' or
 * 'YYYY-MM-DD'. Many dates are known only to the year (a company's
 * founding), and showing them as 1 January would claim a precision the
 * record does not have. The span form 'YYYY-YY' reads as its first year.
 */
function parsePartialDate(value: string | undefined): string | null {
	if (!value) return null;
	const text = value.trim();
	if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
	const month = text.match(/^(\d{4})-(\d{1,2})$/);
	if (month && Number(month[2]) >= 1 && Number(month[2]) <= 12) {
		return `${month[1]}-${month[2].padStart(2, '0')}`;
	}
	const year = text.match(/^(\d{4})/);
	return year ? year[1] : null;
}

function parseAmount(value: string | undefined): number | null {
	if (!value) return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

function splitAliases(value: string | undefined): string[] {
	if (!value) return [];
	return value
		.split(/\s*\/\s*|\s*;\s*/)
		.map((part) => part.trim())
		.filter(Boolean);
}

/**
 * The figures that head an entity. The workbook lists a total and then its
 * components (RRF: 672.5 = 312.5 grants + 360 loans), so summing double
 * counts. For each kind, a figure the workbook marks as a headline wins;
 * otherwise the largest is the envelope. The committed one heads the entity
 * and the announced one stands beside it, so a pledge of €30bn next to €1bn
 * secured shows the gap. With nothing committed, the announced figure heads
 * the entity, and the map marks it as announced so it never reads as a budget.
 */
function headlines(facts: BudgetFact[]): Pick<GraphNode, 'budget' | 'announced'> {
	const usable = facts.filter((f) => f.amountEur && f.amountEur > 0);
	const pick = (kind: BudgetFact['kind']) => {
		const own = usable.filter((f) => f.kind === kind);
		const fact =
			own.find((f) => f.headline) ??
			(own.length ? own.reduce((best, f) => (f.amountEur! > best.amountEur! ? f : best)) : null);
		return fact
			? { amountEur: fact.amountEur!, kind: fact.kind, priceBase: fact.priceBase, factId: fact.id }
			: null;
	};
	const committed = pick('committed');
	const announced = pick('announced');
	return { budget: committed ?? announced, announced: committed ? announced : null };
}

/**
 * The address an entity is linked by: its name in lower case, words joined
 * by hyphens ("InvestEU" -> investeu, "AI Factories" -> ai-factories). Two
 * entities with the same name keep apart by their ids.
 */
export function slugify(name: string): string {
	return name
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

export const isYes = (value: string | undefined) =>
	['yes', 'y', 'true', '1', 'x'].includes((value ?? '').trim().toLowerCase());

export function categorySlug(value: string | undefined): CategoryId {
	const label = value?.trim().toLowerCase() ?? '';
	return (
		CATEGORIES.find((c) => c.label.toLowerCase() === label)?.id ?? CATEGORY_ALIASES[label] ?? 'legal'
	);
}

/**
 * Flag the edges money actually travels along, and draw them as Funding.
 * Every `funds` edge carries money. So does an `establishes`/`comprises` edge
 * with a figure on it, but only when its source holds money itself: a
 * regulation that establishes a fund authorises the money, it is not where the
 * money comes from, and counting it would draw the same euros twice.
 */
function markMoney(links: GraphLink[], byId: Map<string, GraphNode>) {
	const holders = new Set(links.filter((l) => l.type === 'funds').map((l) => l.source));
	for (const [id, n] of byId) if (n.category !== 'legal') holders.add(id);
	for (const link of links) {
		if (link.type === 'funds') link.money = true;
		else if (MONEY_VERBS.has(link.type) && holders.has(link.source) && link.budgetFact?.amountEur) {
			link.money = true;
		}
		if (link.money) link.tier = 'pay';
	}
}

/**
 * Rows whose dates the timeline cannot show yet: something that has been
 * replaced or has ended, with no `date_end`. Running programmes and bodies
 * leave the end date empty on purpose.
 */
export function probablyNeedsEnd(node: GraphNode) {
	return !node.ends && (node.status === 'superseded' || node.status === 'ended');
}

/**
 * When an entity enters the story: its timeline date, or else the day it was
 * established. The record starts in 2017, so anything older enters then.
 */
function entryDate(row: Row): string | null {
	const date = parseDate(row.date_enters_picture) ?? parseDate(row.date_established);
	if (!date) return null;
	return Number(date.slice(0, 4)) < FIRST_YEAR ? `${FIRST_YEAR}-01-01` : date;
}

/**
 * The entry date as precise as the workbook gives it, for reading. Anything
 * older than the record enters in its first year.
 */
function partialEntry(row: Row): string | null {
	const raw = parsePartialDate(row.date_enters_picture) ?? parsePartialDate(row.date_established);
	if (!raw) return null;
	return Number(raw.slice(0, 4)) < FIRST_YEAR ? String(FIRST_YEAR) : raw;
}

export function buildGraph(book: Workbook): GraphData {
	const entities = tidy(book.entities).filter((r) => r.id);
	const budgetFacts = tidy(book.budget_facts).filter((r) => r.id && r.entity_id);
	const relationships = tidy(book.relationships).filter((r) => r.id);

	const factsByEntity = new Map<string, BudgetFact[]>();
	const factsById = new Map<string, BudgetFact>();
	for (const row of budgetFacts) {
		const fact: BudgetFact = {
			id: row.id,
			entityId: row.entity_id,
			amountEur: parseAmount(row.amount_eur),
			priceBase: row.price_base ?? null,
			kind: commitment(row.type),
			reference: clean(row.source_reference),
			url: row.source_url ?? null,
			notes: clean(row.notes),
			headline: isYes(row.headline)
		};
		factsById.set(fact.id, fact);
		factsByEntity.set(fact.entityId, [...(factsByEntity.get(fact.entityId) ?? []), fact]);
	}

	const nodes: GraphNode[] = [];
	const byId = new Map<string, GraphNode>();
	const hasFeaturedColumn = entities.some((row) => 'featured' in row);
	for (const row of entities) {
		const facts = factsByEntity.get(row.id) ?? [];
		const enters = entryDate(row);
		const node: GraphNode = {
			id: row.id,
			name: clean(row.name) ?? row.id,
			aliases: splitAliases(row.aliases),
			category: categorySlug(row.category),
			type: clean(row.type),
			status: parseStatus(row.status),
			aiSpecific: (row.ai_specific ?? 'No') as GraphNode['aiSpecific'],
			dateEstablished: parsePartialDate(row.date_established),
			dateProposed: parsePartialDate(row.date_proposed),
			entryIntoForce: parsePartialDate(row.entry_into_force),
			procedure: clean(row.procedure),
			enters,
			entersYear: parseYear(enters ?? undefined),
			// Optional: an entity that lasts is drawn as a span up to here, or
			// left open (ongoing) when the workbook has no end date for it.
			ends: parseDate(row.date_end),
			endsYear: parseYear(row.date_end),
			endsLabel: parsePartialDate(row.date_end),
			entersLabel: partialEntry(row),
			era: ERA_ENTITIES.has(row.id),
			description: clean(row.short_description),
			notes: clean(row.notes),
			legalSource: clean(row.legal_source),
			url: row.source_url ?? null,
			budgetFacts: facts,
			...headlines(facts),
			featured: hasFeaturedColumn ? isYes(row.featured) : FEATURED_ENTITIES.has(row.id),
			lastUpdated: parseDate(row.last_updated),
			degree: 0,
			linkDegree: 0,
			stamps: [],
			onTimeline: true,
			slug: ''
		};
		byId.set(node.id, node);
		nodes.push(node);
	}

	const links: GraphLink[] = [];
	const seenPairs = new Map<string, number>();
	for (const row of relationships) {
		const { source_entity_id: source, target_entity_id: target } = row;
		if (!byId.has(source) || !byId.has(target) || source === target) continue;
		const type = row.edge_type ?? '';
		// Several rows describe the same pair under one type (different acts or
		// years); keep them all but index them so the renderer can bow parallel
		// edges apart instead of drawing them on top of each other.
		const key = `${source}|${target}|${type}`;
		seenPairs.set(key, (seenPairs.get(key) ?? -1) + 1);
		const group = EDGE_TYPE_TO_GROUP.get(type) ?? 'other';
		const startYear = parseYear(row.starts_year);
		const stampKey = STAMP_BY_ENTITY.get(source);
		const verb = STAMP_VERB[type];
		const stamped = Boolean(stampKey && verb);
		if (stamped) {
			const stamps = byId.get(target)!.stamps;
			const existing = stamps.find((s) => s.institution === stampKey);
			if (!existing) stamps.push({ institution: stampKey!, verb, year: startYear });
			else if (STAMP_RANK[verb] > STAMP_RANK[existing.verb]) {
				existing.verb = verb;
				existing.year = startYear;
			}
		}
		links.push({
			id: row.id,
			source,
			target,
			type,
			group,
			tier: GROUP_TO_TIER.get(group)!,
			stamped,
			startYear,
			endYear: parseYear(row.ends_year),
			budgetFact: factsById.get(row.budget_fact_ref ?? '') ?? null,
			notes: clean(row.notes),
			url: row.source_url ?? null,
			parallelIndex: seenPairs.get(key)!,
			money: false
		});
		byId.get(source)!.degree += 1;
		byId.get(target)!.degree += 1;
		if (!stamped) {
			byId.get(source)!.linkDegree += 1;
			byId.get(target)!.linkDegree += 1;
		}
	}

	markMoney(links, byId);

	const stampOrder = new Map(STAMP_INSTITUTIONS.map(([key], i) => [key, i]));
	for (const node of nodes) {
		node.stamps.sort((a, b) => stampOrder.get(a.institution)! - stampOrder.get(b.institution)!);
		// The timeline draws no stamps, so an institution whose every tie is
		// one has nothing to show there. The network map always places it.
		node.onTimeline = !(STAMP_BY_ENTITY.has(node.id) && node.linkDegree === 0);
	}

	const slugCounts = new Map<string, number>();
	for (const node of nodes) {
		node.slug = slugify(node.name) || node.id.toLowerCase();
		slugCounts.set(node.slug, (slugCounts.get(node.slug) ?? 0) + 1);
	}
	for (const node of nodes) {
		if (slugCounts.get(node.slug)! > 1) node.slug = `${node.slug}-${node.id.toLowerCase()}`;
	}

	const years = [...nodes.map((n) => n.entersYear), ...links.map((l) => l.startYear)].filter(
		(y): y is number => !!y
	);
	const yearMin = Math.max(FIRST_YEAR, years.length ? Math.min(...years) : FIRST_YEAR);
	const yearMax = years.length ? Math.max(...years) : 2026;
	const axisEnd = Math.max(yearMax, ...nodes.map((n) => n.endsYear ?? 0));

	const counts = new Map<string, number>();
	for (const node of nodes) counts.set(node.category, (counts.get(node.category) ?? 0) + 1);

	return {
		meta: {
			title: 'Mapping EU AI industrial policy',
			source: book.source,
			yearRange: [yearMin, yearMax],
			axisEnd,
			asOf: book.asOf,
			nodeCount: nodes.length,
			linkCount: links.length
		},
		categories: CATEGORIES.map(({ id, label, color }) => ({
			id,
			label,
			color,
			count: counts.get(id) ?? 0
		})),
		edgeGroups: EDGE_GROUPS.map(([id, label, types, dash, marker]) => ({
			id,
			label,
			types,
			dash,
			marker
		})),
		edgeTiers: EDGE_TIERS.map(([id, label, groups]) => ({ id, label, groups })),
		stampInstitutions: STAMP_INSTITUTIONS.map(([key, entityId, label, short]) => ({
			key,
			entityId,
			label,
			short
		})),
		nodes,
		links
	};
}
