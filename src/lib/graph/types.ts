/** Shapes `buildGraph` (src/lib/graph/build.ts) makes from the workbook rows. */

export type CategoryId = 'institutions' | 'legal' | 'capital' | 'infrastructure';

export type EdgeGroupId =
	| 'adopt'
	| 'propose'
	| 'consult'
	| 'consent'
	| 'structural'
	| 'fund'
	| 'replace'
	| 'amend'
	| 'reference'
	| 'advise'
	| 'other';

type AiSpecific = 'Yes' | 'Partly' | 'No';

/** The story verbs drawn distinctly on the canvas, plus footnotes. */
export type EdgeTierId = 'pay' | 'build' | 'law' | 'note';

export type StampKey = 'commission' | 'parliament' | 'council';
export type StampVerb = 'adopt' | 'propose' | 'consult' | 'consent';

/**
 * Where an entity stands. Active: applies or operates now. Proposed: not yet
 * adopted or launched. Superseded: replaced by something newer. Ended: expired
 * or withdrawn without a replacement. Policy documents carry no status.
 */
export type NodeStatus = 'active' | 'proposed' | 'superseded' | 'ended';

/**
 * How the Status filter groups entities. Superseded and ended look the same
 * on the map, so they are one option, "No longer active"; the panel still
 * says which of the two applies.
 */
export type Standing = 'active' | 'proposed' | 'past';

/** An institution's mark on an act: who proposed, adopted, consented to or was consulted on it. */
export interface Stamp {
	institution: StampKey;
	verb: StampVerb;
	year: number | null;
}

export interface BudgetFact {
	id: string;
	entityId: string;
	amountEur: number | null;
	priceBase: string | null;
	/** Committed: set in law or by a formal decision. Announced: a target or pledge. */
	kind: 'committed' | 'announced' | null;
	reference: string | null;
	url: string | null;
	notes: string | null;
	/** The workbook asked for this figure to be the entity's headline. */
	headline: boolean;
}

export interface Headline {
	amountEur: number;
	kind: BudgetFact['kind'];
	priceBase: string | null;
	factId: string;
}

export interface GraphNode {
	id: string;
	name: string;
	aliases: string[];
	category: CategoryId;
	type: string | null;
	status: NodeStatus | null;
	aiSpecific: AiSpecific;
	/**
	 * Dates as precise as the workbook gives them: '2023', '2025-02' or
	 * '2025-02-14'. They are for reading; `enters` and `ends` are the full
	 * ISO dates the timeline places things by.
	 */
	dateEstablished: string | null;
	/** When the Commission proposed the act that creates, or would create, the entity. */
	dateProposed: string | null;
	entryIntoForce: string | null;
	procedure: string | null;
	/** ISO date on which the entity enters the story: its timeline date, or else when it was established. */
	enters: string | null;
	entersYear: number | null;
	/** ISO date the entity ends, when the workbook says; null means ongoing. */
	ends: string | null;
	/** The end date as precise as the workbook gives it, for reading. */
	endsLabel: string | null;
	/** The timeline date as precise as the workbook gives it, for reading. */
	entersLabel: string | null;
	endsYear: number | null;
	/** A budget framework, drawn on the timeline by theme as a band behind every lane. */
	era: boolean;
	description: string | null;
	notes: string | null;
	legalSource: string | null;
	url: string | null;
	budgetFacts: BudgetFact[];
	/**
	 * The one figure that heads the entity: its committed envelope, never a
	 * sum of parts, or with nothing committed its announced one. It sizes the
	 * circle (committed only) and names the amount on the map.
	 */
	budget: Headline | null;
	/**
	 * The announced figure shown beside a committed headline, so the gap
	 * between what was promised and what was secured stays visible. Null
	 * when nothing is announced, or when the announced figure is `budget`.
	 */
	announced: Headline | null;
	/** Always named on the map, money or not. */
	featured: boolean;
	/** ISO date the entity's row, figures or relationships last changed, when recorded. */
	lastUpdated: string | null;
	/** All incident relationships, stamped ones included. */
	degree: number;
	/** Relationships drawn as lines (stamped ones excluded). */
	linkDegree: number;
	stamps: Stamp[];
	/**
	 * False for an institution whose every tie is a stamp. The network map
	 * always gives the Commission, the Council and Parliament a place; the
	 * timeline leaves such an institution out, having no lines to draw.
	 */
	onTimeline: boolean;
	/** A readable address for links to the entity: ?focus=investeu. Unique. */
	slug: string;
}

export interface GraphLink {
	id: string;
	source: string;
	target: string;
	type: string;
	group: EdgeGroupId;
	tier: EdgeTierId;
	/** True when this edge is rendered as a stamp on the target instead of a line. */
	stamped: boolean;
	startYear: number | null;
	endYear: number | null;
	budgetFact: BudgetFact | null;
	notes: string | null;
	url: string | null;
	/** 0 for the first edge of a (source, target, type) triple, then 1, 2 … */
	parallelIndex: number;
	/** Money travels along this edge; it is drawn as Funding whatever its verb. */
	money: boolean;
}

export interface Category {
	id: CategoryId;
	label: string;
	color: string;
	count: number;
}

interface EdgeGroup {
	id: EdgeGroupId;
	label: string;
	types: string[];
	dash: string;
	marker: 'arrow' | 'none';
}

interface EdgeTier {
	id: EdgeTierId;
	label: string;
	groups: EdgeGroupId[];
}

interface StampInstitution {
	key: StampKey;
	entityId: string;
	label: string;
	short: string;
}

export interface GraphData {
	meta: {
		title: string;
		source: string;
		yearRange: [number, number];
		/** Last year any entity reaches, so a framework can run past the record. */
		axisEnd: number;
		/** ISO date the data was built; the timeline's "today". */
		asOf: string;
		nodeCount: number;
		linkCount: number;
	};
	categories: Category[];
	edgeGroups: EdgeGroup[];
	edgeTiers: EdgeTier[];
	stampInstitutions: StampInstitution[];
	nodes: GraphNode[];
	links: GraphLink[];
}
