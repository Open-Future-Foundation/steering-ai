import type {
	CategoryId,
	GraphLink,
	GraphNode,
	Stamp,
	StampKey,
	StampVerb,
	Standing
} from './types';
import { formatAmount } from './format';

/**
 * How each story verb is drawn. Money is an orange ribbon weighted by its
 * euros. Structure is a solid hairline and policy-making a dashed one, both
 * near-black in focus, so the two are told apart by the dash. Footnotes are
 * grey dots. Every flow ends in an arrowhead, so the direction reads the
 * same way on each. `color` and `strong` are the line at rest and in focus;
 * the legend draws `strong`, except money, whose resting orange is its
 * colour. The legend swatch and both canvases read from here so they can
 * never disagree.
 */
export const TIER_STYLE = {
	pay: {
		dash: '',
		width: 2,
		arrow: true,
		color: 'var(--color-graph-money)',
		strong: 'var(--color-graph-money-strong)'
	},
	build: {
		dash: '',
		width: 1.6,
		arrow: true,
		color: 'var(--color-graph-edge)',
		strong: 'var(--color-graph-edge-strong)'
	},
	law: {
		dash: '4 4',
		width: 1.6,
		arrow: true,
		color: 'var(--color-graph-law)',
		strong: 'var(--color-graph-law-strong)'
	},
	note: {
		dash: '1 4',
		width: 1.6,
		arrow: true,
		color: 'var(--color-graph-note)',
		strong: 'var(--color-graph-note-strong)'
	}
} as const;

/**
 * The relationships the network map opens on: the money and the structure
 * it runs through. Policy-making and Other are there for precision and are
 * drawn once an entity is open or their filter is on.
 */
export const OPENING_TIERS: ReadonlySet<keyof typeof TIER_STYLE> = new Set(['pay', 'build']);

/** The colour a key draws a tier in: money's own orange, the rest as they look in focus. */
export function keyColor(tier: keyof typeof TIER_STYLE): string {
	return tier === 'pay' ? TIER_STYLE.pay.color : TIER_STYLE[tier].strong;
}

/**
 * Each category's hue, darkened for words. A fill that reads on a circle is
 * too pale for text on white, so names on the map and lane titles on the
 * timeline take this ink instead. Indigo is dark enough already.
 */
export const CATEGORY_INK: Record<CategoryId, string> = {
	institutions: '#01854E',
	legal: '#2F78B3',
	capital: '#C8431F',
	infrastructure: '#4C53D9'
};

/**
 * Line widths on the network map (rule 15 of Open Future's map rules):
 * money from 1.4 to 3.5 by the euros it carries, never thinner than
 * structure and capped so the largest flows do not dominate; structure 1.3;
 * policy-making and other relationships 1.2.
 */
export function linkWidth(link: Pick<GraphLink, 'tier' | 'budgetFact'>): number {
	if (link.tier === 'build') return 1.3;
	if (link.tier !== 'pay') return 1.2;
	const amount = link.budgetFact?.amountEur ?? 0;
	return Math.min(3.5, Math.max(1.4, 1.1 + Math.sqrt(amount / 1e9) * 0.35));
}

/**
 * The amount printed under an entity's name: its headline, with an
 * announced figure marked as such ("€4bn announced") so a pledge never reads
 * as a budget, and an announced figure beside a committed one kept beside
 * it ("€1bn · €30bn announced"), so the gap stays in view.
 */
export function headlineCaption(node: Pick<GraphNode, 'budget' | 'announced'>): string | null {
	const { budget, announced } = node;
	if (!budget) return null;
	const first = formatAmount(budget.amountEur, budget.priceBase);
	if (budget.kind === 'announced') return `${first} announced`;
	if (!announced) return first;
	return `${first} · ${formatAmount(announced.amountEur, announced.priceBase)} announced`;
}

/**
 * The headline with its kind always named, for the hover card, which has
 * the room: "€4.12bn committed", "€1bn committed · €30bn announced",
 * "€20bn announced". On the map a bare figure stays committed, to keep the
 * names short.
 */
export function labelledCaption(node: Pick<GraphNode, 'budget' | 'announced'>): string | null {
	const { budget, announced } = node;
	if (!budget) return null;
	const first = `${formatAmount(budget.amountEur, budget.priceBase)} ${budget.kind === 'announced' ? 'announced' : 'committed'}`;
	if (budget.kind === 'announced' || !announced) return first;
	return `${first} · ${formatAmount(announced.amountEur, announced.priceBase)} announced`;
}

/** Categories whose members last: they are drawn on the timeline as bars. */
const LASTING: ReadonlySet<CategoryId> = new Set(['institutions', 'capital', 'infrastructure']);

/**
 * On the timeline, anything that lasts is a span from the day it enters to the
 * day it ends (or today, when it has not); a communication or an announcement
 * is an event, a tick at its date. An act the workbook gives an end date to is
 * a span too.
 */
export function isSpan(node: Pick<GraphNode, 'category' | 'ends'>): boolean {
	return node.ends !== null || LASTING.has(node.category);
}

/**
 * The circle carries the entity's status: solid while active, hollow with a
 * diamond at its centre while still a proposal, hatched once superseded or
 * ended. An entity with no status (a policy document) is drawn as active.
 */
export function standingOf(node: Pick<GraphNode, 'status'>): Standing {
	if (node.status === 'superseded' || node.status === 'ended') return 'past';
	return node.status ?? 'active';
}

export function isHollow(node: Pick<GraphNode, 'status'>): boolean {
	return node.status === 'proposed';
}

export function isPast(node: Pick<GraphNode, 'status'>): boolean {
	return node.status === 'superseded' || node.status === 'ended';
}

/**
 * How a bar on the timeline is drawn. Active: a solid tint. Ended: faded,
 * superseded or expired. Dropped: hatched, a proposal withdrawn before it
 * became anything. Planned: an outline, a proposal still under way.
 */
type TimelineStanding = 'active' | 'ended' | 'dropped' | 'planned';

export function timelineStanding(
	node: Pick<GraphNode, 'status' | 'dateEstablished'>
): TimelineStanding {
	if (node.status === 'proposed') return 'planned';
	if (node.status === 'ended' && !node.dateEstablished) return 'dropped';
	if (isPast(node)) return 'ended';
	return 'active';
}

/**
 * Who proposed, adopted, consented to or was consulted on an act is a
 * sentence in the detail panel, not a glyph on the canvas. In reading order.
 */
const STAMP_PHRASE: Record<StampVerb, (who: string, when: string) => string> = {
	propose: (who, when) => `Proposed by ${who}${when}`,
	adopt: (who, when) => `Adopted by ${who}${when}`,
	consent: (who, when) => `Consent: ${who}${when}`,
	consult: (who, when) => `${who} consulted${when}`
};

/** "Proposed by Commission 2021 · Adopted by Parliament and Council 2024 · Consent: Parliament 2020". */
export function stampSentence(stamps: Stamp[], labelOf: (key: StampKey) => string): string {
	const parts: string[] = [];
	for (const [verb, phrase] of Object.entries(STAMP_PHRASE) as [StampVerb, typeof STAMP_PHRASE.adopt][]) {
		const group = stamps.filter((s) => s.verb === verb);
		if (!group.length) continue;
		const names = group.map((s) => labelOf(s.institution));
		const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
		const years = [...new Set(group.map((s) => s.year).filter(Boolean))];
		parts.push(phrase(who, years.length ? ` ${years.join('/')}` : ''));
	}
	return parts.join(' · ');
}
