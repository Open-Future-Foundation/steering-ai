/**
 * The network map's rules, as Open Future set them out on 21 November 2026
 * ("Network map: rules for the developers"). Rule numbers in the comments
 * refer to that document. This module decides, from the data alone, what
 * the map shows on arrival, where every entity sits and how big it is
 * drawn; the component draws it and decides what to name on screen.
 *
 * It reads relationships the way the rules do: a line's kind follows its
 * verb (funds is Funding; establishes, comprises and governs are
 * Structural), and a stamp is any adoption, proposal, consultation or
 * consent, whoever makes it.
 */

import { forceCollide, forceLink, forceManyBody, forceRadial, forceSimulation } from 'd3-force';
import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import type { EdgeTierId, GraphData, GraphLink, GraphNode } from './types';

/** A line's kind, by its verb (rule 1). */
const TIER_BY_TYPE: Record<string, EdgeTierId> = {
	funds: 'pay',
	establishes: 'build',
	comprises: 'build',
	governs: 'build',
	adopts: 'law',
	proposes: 'law',
	amends: 'law',
	consults: 'law',
	consents: 'law',
	supersedes: 'note',
	references: 'note',
	advises: 'note'
};
const STAMP_VERBS = new Set(['adopts', 'proposes', 'consults', 'consents']);

export const tierOf = (link: Pick<GraphLink, 'type' | 'tier'>): EdgeTierId =>
	TIER_BY_TYPE[link.type] ?? link.tier;
/** An institution adopting, proposing, consulting or consenting: not drawn until asked for. */
export const isStamp = (link: Pick<GraphLink, 'type'>) => STAMP_VERBS.has(link.type);

/** Committed and announced money, the largest figure of each kind. */
export function moneyOf(node: Pick<GraphNode, 'budgetFacts'>) {
	let committed = 0;
	let announced = 0;
	for (const fact of node.budgetFacts) {
		const amount = fact.amountEur ?? 0;
		if (fact.kind === 'announced') announced = Math.max(announced, amount);
		else committed = Math.max(committed, amount);
	}
	return { committed, announced };
}

const isPrivate = (n: GraphNode) => {
	const type = n.type ?? '';
	return type.startsWith('Private actor') || type.toLowerCase().includes('company') || type === 'Investor';
};
const isCompany = (n: GraphNode) => (n.type ?? '').toLowerCase().includes('company');
/** The funding programmes: the circle in the middle (rule 17). */
const isProgramme = (n: GraphNode) => n.category === 'capital' && !isPrivate(n);
/** EU institutions and the Member States keep their own place and never move to a home. */
const isHub = (n: GraphNode) => n.type === 'EU institution' || n.type === 'Member States';
const isPast = (n: GraphNode) => n.status === 'superseded' || n.status === 'ended';
const LAW_TYPES = new Set(['Regulation', 'Legislative proposal', 'Decision']);

/** The year an entity enters the story, as precise as the record has it. */
const yearOf = (n: GraphNode) =>
	Number((n.enters ?? n.dateEstablished ?? n.dateProposed ?? '').slice(0, 4)) || 0;

/**
 * Drawn size (rule 14): the square root keeps large amounts in proportion,
 * the logarithm still separates millions from billions.
 */
function moneyRadius(amountEur: number, scale: 'rules' | 'sqrt' = 'rules') {
	if (!(amountEur > 0)) return 0;
	if (scale === 'sqrt') return sqrtRadius(amountEur);
	const bn = amountEur / 1e9;
	return 2.5 + 1.25 * Math.sqrt(bn) + 2.2 * Math.log10(1 + bn * 100);
}
/**
 * The site's default instead of rule 14: area in proportion to money, a
 * €1,000bn circle 58 across the radius, and nothing smaller than an EU
 * institution's dot (7), so under about €15bn every circle is that size and
 * the figure is left to the name.
 */
const sqrtRadius = (amountEur: number) => Math.max(7, 58 * Math.sqrt(amountEur / 1e12));
/** Without money, by kind: institutions largest, companies and investors smallest. */
const roleRadius = (n: GraphNode) =>
	isPrivate(n) ? 4 : isHub(n) ? 7 : n.category === 'institutions' || LAW_TYPES.has(n.type ?? '') ? 6 : 5;
/** A fund's investors and companies are drawn small, around it. */
const MEMBER_RADIUS = 5;

/** Spacing for placement: the compressed sizes, so large circles get room. */
const spacingRadius = (amountEur: number) => 17.5 + Math.log10(1 + amountEur / 1e8) * 8.5;
const spacingRole = (n: GraphNode) =>
	isPrivate(n) ? 9 : isHub(n) ? 15 : n.category === 'institutions' || LAW_TYPES.has(n.type ?? '') ? 13 : 11;

/** d3's linear congruential generator, so the layout comes out the same on every load. */
function lcg(seed: number) {
	const mul = 0x19660d;
	const inc = 0x3c6ef35f;
	const eps = 1 / 0x100000000;
	let state = (0 <= seed && seed < 1 ? seed / eps : Math.abs(seed)) | 0;
	return () => ((state = (mul * state + inc) | 0), eps * (state >>> 0));
}

/**
 * Not in the rules: a pass that turns the placement to cut line crossings,
 * to compare with the layout as written. 'rings' turns entities along their
 * own ring (rules 17-23 still hold); 'centre' reorders the programmes inside
 * the circle, which the rules list as considered and not taken.
 */
export type Untangle = 'rings' | 'centre';

/**
 * How much room placement leaves. 'rules' is the map rules' own numbers;
 * 'roomy' (the site's default) gives every entity more space, makes the
 * circle of programmes and the gaps between rings larger, and keeps room
 * round a fund for its investors and companies, so names fit and lines part.
 */
export type Spacing = 'rules' | 'roomy';
const SPACING: Record<
	Spacing,
	{
		circle: number;
		circlePad: number;
		firstRing: number;
		ringStep: number;
		inCircle: number;
		outside: number;
		faded: number;
		cluster: number;
	}
> = {
	rules: { circle: 1.25, circlePad: 40, firstRing: 60, ringStep: 150, inCircle: 34, outside: 46, faded: 18, cluster: 0 },
	roomy: { circle: 1.55, circlePad: 60, firstRing: 90, ringStep: 185, inCircle: 54, outside: 64, faded: 24, cluster: 60 }
};

/**
 * How the site places the map unless the address asks otherwise: the map
 * rules' own spacing, no sorting. The address can ask for the others
 * (see `PLACEMENT` in layout.ts).
 */
export const SITE_PLACEMENT: { spacing: Spacing; passes: Record<'x' | 'y', readonly Untangle[]> } = {
	spacing: 'rules',
	passes: { x: [], y: [] }
};

/** Finished positions, worked out while the site is built, by entity. */
export type Placed = Record<string, [number, number]>;

type Body = SimulationNodeDatum & { id: string; r: number; ra: number };
type Tie = SimulationLinkDatum<Body> & { home?: boolean };

export interface MapRules {
	/** Rule 2: the entities in full colour on arrival, by priority (1 first). */
	priority: Map<string, number>;
	/** Rule 21: an investor or company placed around its fund, by fund. */
	memberOf: Map<string, string>;
	/** Each fund with a cluster: its investors and its companies. */
	clusters: Map<string, { backers: string[]; holdings: string[] }>;
	/** The funding programmes in the circle (rule 17). */
	programmes: Set<string>;
	/** Where each entity sits and how big it is drawn: the circle for committed money, the ring for announced. */
	place: Map<string, { x: number; y: number; r: number; ra: number }>;
	/** The order names are given in: rule 2's priorities, then the rest. */
	rank: (id: string) => number;
}

/**
 * `long` is the screen's long side: rule 19 spreads the map sideways to fill a
 * wide screen, and on a screen taller than wide (a phone) the same spread
 * runs down it instead.
 */
export function solveMapRules(
	data: GraphData,
	{
		long = 'x',
		untangle = [],
		scale = 'rules',
		spacing = 'rules'
	}: {
		long?: 'x' | 'y';
		untangle?: readonly Untangle[];
		scale?: 'rules' | 'sqrt';
		spacing?: Spacing;
	} = {}
): MapRules {
	const nodes = data.nodes;
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const money = new Map(nodes.map((n) => [n.id, moneyOf(n)]));
	const amount = (n: GraphNode) => {
		const m = money.get(n.id)!;
		return Math.max(m.committed, m.announced);
	};
	const lines = data.links.filter((l) => !isStamp(l));

	// Funds (rule 21): a fund with four or more investors and companies in total.
	const clusters = new Map<string, { backers: string[]; holdings: string[] }>();
	const taken = new Set<string>();
	const clusterFor = (id: string) => {
		if (!clusters.has(id)) clusters.set(id, { backers: [], holdings: [] });
		return clusters.get(id)!;
	};
	for (const l of lines) {
		if (tierOf(l) !== 'pay') continue;
		const s = byId.get(l.source)!;
		const t = byId.get(l.target)!;
		if (s.type === 'Investor' && t.type !== 'Investor' && !taken.has(s.id)) {
			clusterFor(t.id).backers.push(s.id);
			taken.add(s.id);
		} else if (isCompany(t) && !isCompany(s) && !taken.has(t.id)) {
			clusterFor(s.id).holdings.push(t.id);
			taken.add(t.id);
		}
	}
	for (const [fund, c] of clusters) if (c.backers.length + c.holdings.length < 4) clusters.delete(fund);
	const memberOf = new Map<string, string>();
	for (const [fund, c] of clusters) for (const m of [...c.backers, ...c.holdings]) memberOf.set(m, fund);

	const ends = (tier: EdgeTierId) => {
		const set = new Set<string>();
		for (const l of lines)
			if (tierOf(l) === tier) {
				set.add(l.source);
				set.add(l.target);
			}
		return set;
	};
	const payEnds = ends('pay');
	const buildEnds = ends('build');

	// Full colour on arrival, in order of priority (rule 2).
	const priority = new Map<string, number>();
	for (const n of nodes) {
		const id = n.id;
		const year = yearOf(n);
		if (n.featured || id === 'L010' || id === 'L011') priority.set(id, 1);
		else if (isProgramme(n) && !memberOf.has(id) && payEnds.has(id) && amount(n) > 0 && !isPast(n))
			priority.set(id, 2);
		else if (n.category === 'infrastructure' && payEnds.has(id)) priority.set(id, 3);
		else if (n.category === 'institutions' && payEnds.has(id) && !isPrivate(n)) priority.set(id, 4);
		else if (
			n.category === 'legal' &&
			amount(n) > 0 &&
			year >= 2025 &&
			!isPast(n) &&
			(payEnds.has(id) || buildEnds.has(id))
		)
			priority.set(id, 5);
		else if (n.category === 'capital' && payEnds.has(id) && !isPast(n)) priority.set(id, 6);
	}
	const rank = (id: string) => priority.get(id) ?? (memberOf.has(id) ? 9 : 8);

	// Placement (rules 17–23). Spacing uses the compressed sizes.
	const bodies: Body[] = nodes.map((n) => {
		const m = money.get(n.id)!;
		const member = memberOf.has(n.id);
		return {
			id: n.id,
			r: member ? 6 : m.committed > 0 ? spacingRadius(m.committed) : spacingRole(n),
			ra: m.announced > m.committed && !member ? spacingRadius(m.announced) : 0
		};
	});
	const body = new Map(bodies.map((b) => [b.id, b]));
	const degree = (id: string) => byId.get(id)!.degree;

	// Rings: steps from the programmes, over every line but stamps; a line to
	// a fund's investor or company counts as a line to the fund.
	const via = (id: string) => memberOf.get(id) ?? id;
	const near = new Map(nodes.map((n) => [n.id, new Set<string>()]));
	for (const l of lines) {
		if (memberOf.has(l.source) && memberOf.has(l.target)) continue;
		const s = via(l.source);
		const t = via(l.target);
		if (s === t) continue;
		near.get(s)!.add(t);
		near.get(t)!.add(s);
	}
	const steps = new Map<string, number>();
	let frontier = nodes.filter((n) => isProgramme(n) && !memberOf.has(n.id)).map((n) => n.id);
	for (const id of frontier) steps.set(id, 0);
	for (let k = 1; frontier.length; k++) {
		const next: string[] = [];
		for (const id of frontier)
			for (const j of near.get(id)!)
				if (!steps.has(j)) {
					steps.set(j, k);
					next.push(j);
				}
		frontier = next;
	}
	const ring = (id: string) => {
		const s = steps.get(id);
		if (s === undefined) return 5;
		if (s === 0) return 0;
		if (s === 1) return [...near.get(id)!].filter((j) => steps.get(j) === 0).length > 1 ? 1 : 2;
		return Math.min(5, s + 1);
	};

	// Home (rule 20): governs, then comprises, then establishes; the smaller entity moves to the bigger one.
	const HOME_ORDER: Record<string, number> = { governs: 0, comprises: 1, establishes: 2 };
	const offers = new Map<string, GraphLink[]>();
	for (const l of lines)
		if (tierOf(l) === 'build') {
			if (!offers.has(l.target)) offers.set(l.target, []);
			offers.get(l.target)!.push(l);
		}
	const home = new Map<string, string>();
	for (const [id, ls] of offers) {
		if (memberOf.has(id)) continue;
		const best = [...ls].sort(
			(a, b) => HOME_ORDER[a.type] - HOME_ORDER[b.type] || degree(b.source) - degree(a.source)
		)[0];
		let mover = byId.get(id)!;
		let anchor = byId.get(best.source)!;
		if (mover.degree > anchor.degree) [mover, anchor] = [anchor, mover];
		if (isProgramme(mover) || isHub(mover) || home.has(mover.id)) continue;
		home.set(mover.id, anchor.id);
	}

	const core = bodies.filter((b) => !memberOf.has(b.id));
	const room = SPACING[spacing];
	const R0 =
		room.circle *
		Math.sqrt(core.filter((b) => ring(b.id) === 0).reduce((s, b) => s + (b.r + room.circlePad) ** 2, 0));
	const ringRadius = (b: Body) => {
		const k = ring(b.id);
		return k === 0 ? 0 : R0 + room.firstRing + (k - 1) * room.ringStep;
	};
	{
		const rnd = lcg(7);
		for (const b of core) {
			const a = rnd() * 2 * Math.PI;
			const r = ringRadius(b) || R0 * Math.sqrt(rnd()) * 0.8;
			b.x = Math.cos(a) * r;
			b.y = Math.sin(a) * r;
		}
		const ties: Tie[] = lines
			.filter((l) => !(memberOf.has(l.source) && memberOf.has(l.target)) && via(l.source) !== via(l.target))
			.map((l) => ({ source: via(l.source), target: via(l.target) }));
		for (const [m, h] of home) ties.push({ source: m, target: h, home: true });
		const inCircle = (b: Body) => ring(b.id) === 0;
		forceSimulation<Body>(core)
			.randomSource(lcg(3))
			.force(
				'link',
				forceLink<Body, Tie>(ties)
					.id((d) => d.id)
					.distance((l) => {
						const s = l.source as Body;
						const t = l.target as Body;
						if (l.home) return s.r + t.r + 55;
						return inCircle(s) && inCircle(t) ? s.r + t.r + room.circlePad : s.r + t.r + 170;
					})
					.strength((l) => {
						if (l.home) return 1;
						return inCircle(l.source as Body) && inCircle(l.target as Body) ? 0.5 : 0.06;
					})
			)
			.force(
				'charge',
				forceManyBody<Body>()
					.strength((b) => (inCircle(b) ? -30 : -520 - b.r * 8))
					.distanceMax(1400)
			)
			.force(
				'collide',
				forceCollide<Body>(
					(b) =>
						Math.max(b.r, b.ra) +
						(clusters.has(b.id) ? room.cluster : 0) +
						(priority.has(b.id) ? (inCircle(b) ? room.inCircle : room.outside) : room.faded)
				)
					.strength(0.9)
					.iterations(3)
			)
			.force(
				'ring',
				forceRadial<Body>(ringRadius, 0, 0).strength((b) => (home.has(b.id) ? 0.02 : inCircle(b) ? 0.3 : 0.85))
			)
			.alphaDecay(0.012)
			.stop()
			.tick(900);
	}

	// Single line (rule 22): an entity with one partner sits just outside it, on its side.
	const single = new Map<string, string>();
	const singleSpot = (b: Body, m: Body) => {
		const a = Math.atan2(m.y!, m.x!);
		const r = Math.max(R0 + room.firstRing, Math.hypot(m.x!, m.y!) + m.r + b.r + 70);
		b.x = Math.cos(a) * r;
		b.y = Math.sin(a) * r;
	};
	{
		for (const b of core) {
			const n = byId.get(b.id)!;
			if (isProgramme(n) || isHub(n)) continue;
			const partners = [
				...new Set(
					lines
						.filter((l) => l.source === b.id || l.target === b.id)
						.map((l) => via(l.source === b.id ? l.target : l.source))
				)
			].filter((j) => j !== b.id);
			if (partners.length !== 1) continue;
			singleSpot(b, body.get(partners[0])!);
			single.set(b.id, partners[0]);
		}
		for (const b of core)
			if (!single.has(b.id)) {
				b.fx = b.x;
				b.fy = b.y;
			}
		forceSimulation<Body>(core)
			.force(
				'collide',
				forceCollide<Body>(
					(b) =>
						Math.max(b.r, b.ra) +
						(clusters.has(b.id) ? room.cluster : 0) +
						(priority.has(b.id) ? room.outside - 6 : room.faded - 2)
				).iterations(3)
			)
			.stop()
			.tick(120);
		for (const b of core) {
			b.fx = null;
			b.fy = null;
			b.vx = 0;
			b.vy = 0;
		}
	}

	// Wider than tall (rule 19): the circle stays round; the rings spread along the long side, less so further out.
	const STRETCH = [0, 1.45, 1.35, 1.25, 1.15, 1.15];
	const PORTRAIT_STRETCH = 1.35;
	const spread = (id: string) => {
		const k = ring(id);
		return k === 0 ? 1 : long === 'x' ? STRETCH[k] : STRETCH[k] * PORTRAIT_STRETCH;
	};

	if (untangle.length)
		untangleMap({
			core,
			body,
			ring,
			lines: lines.map((l) => ({
				s: via(l.source),
				t: via(l.target),
				w: priority.has(via(l.source)) && priority.has(via(l.target)) ? (tierOf(l) === 'pay' ? 4 : 2) : 1
			})),
			fixed: (id) => isHub(byId.get(id)!),
			lit: (id) => priority.has(id),
			home,
			single,
			singleSpot,
			spread,
			long,
			passes: untangle
		});

	// EU institutions (rule 23): on the outer edge towards their most recent
	// act; what they govern moves with them; side by side when they point the same way.
	{
		const outer = Math.max(...core.map((b) => Math.hypot(b.x!, b.y!)));
		const used: number[] = [];
		for (const n of nodes.filter((n) => n.type === 'EU institution')) {
			const acts = data.links
				.filter((l) => isStamp(l) && l.source === n.id)
				.map((l) => byId.get(l.target)!)
				.filter((a) => yearOf(a));
			if (!acts.length) continue;
			const latest = Math.max(...acts.map(yearOf));
			const recent = acts.filter((a) => yearOf(a) === latest).map((a) => body.get(a.id)!);
			const mean = (f: (b: Body) => number) => recent.reduce((s, b) => s + f(b), 0) / recent.length;
			let a = Math.atan2(mean((b) => b.y!), mean((b) => b.x!));
			let k = 0;
			while (used.some((u) => Math.abs(Math.atan2(Math.sin(u - a), Math.cos(u - a))) < 0.12) && k < 8) {
				a += (k % 2 ? -1 : 1) * 0.14 * (k + 1);
				k++;
			}
			used.push(a);
			const b = body.get(n.id)!;
			b.x = Math.cos(a) * (outer + room.firstRing);
			b.y = Math.sin(a) * (outer + room.firstRing);
			let i = 0;
			for (const [child, h] of home)
				if (h === n.id) {
					const m = body.get(child)!;
					const t = a + (i % 2 ? 1 : -1) * (0.08 + 0.06 * Math.floor(i / 2));
					m.x = Math.cos(t) * (outer - 30);
					m.y = Math.sin(t) * (outer - 30);
					i++;
				}
		}
	}

	// Funds (rule 21): investors on one side, companies on the other.
	const placeMembers = () => {
		for (const [fund, c] of clusters) {
			const F = body.get(fund)!;
			const out = Math.atan2(F.y!, F.x!);
			const put = (ids: string[], base: number) =>
				ids.forEach((id, i) => {
					const spread = Math.min(1.6, ids.length * 0.17);
					const a = base - spread / 2 + (ids.length > 1 ? (i * spread) / (ids.length - 1) : 0);
					const d = F.r + 30 + (i % 2) * 24;
					const m = body.get(id)!;
					m.x = F.x! + Math.cos(a) * d;
					m.y = F.y! + Math.sin(a) * d;
				});
			put(c.backers, out + Math.PI / 2);
			put(c.holdings, out - Math.PI / 2);
		}
	};
	placeMembers();
	// A phone is much taller than wide, so down it the rings spread further.
	for (const b of core) {
		if (long === 'x') b.x! *= spread(b.id);
		else b.y! *= spread(b.id);
	}
	placeMembers();

	// Drawn size (rule 14): committed money, announced money as the ring on the same scale.
	const place = new Map<string, { x: number; y: number; r: number; ra: number }>();
	for (const n of nodes) {
		const b = body.get(n.id)!;
		const m = money.get(n.id)!;
		const member = memberOf.has(n.id);
		place.set(n.id, {
			x: b.x!,
			y: b.y!,
			r: member ? MEMBER_RADIUS : m.committed > 0 ? moneyRadius(m.committed, scale) : roleRadius(n),
			ra: m.announced > m.committed && !member ? moneyRadius(m.announced, scale) : 0
		});
	}

	const programmes = new Set(nodes.filter((n) => isProgramme(n) && !memberOf.has(n.id)).map((n) => n.id));
	return { priority, memberOf, clusters, programmes, place, rank };
}

interface UntangleInput {
	core: Body[];
	body: Map<string, Body>;
	ring: (id: string) => number;
	/** Every line but stamps, between the entities as placed (a fund's members count as the fund). */
	lines: { s: string; t: string; w: number }[];
	/** Entities that keep their place: the EU institutions and the Member States. */
	fixed: (id: string) => boolean;
	/** In full colour on arrival: these stay inside the frame the opening view fits. */
	lit: (id: string) => boolean;
	home: Map<string, string>;
	single: Map<string, string>;
	singleSpot: (b: Body, partner: Body) => void;
	spread: (id: string) => number;
	long: 'x' | 'y';
	passes: readonly Untangle[];
}

/**
 * Hill-climbs on weighted crossings, as the lines are seen once the map is
 * spread to the screen. An entity moves with what sits at home next to it
 * (rule 20) and what has its single line to it (rule 22); a move that would
 * push it into a neighbour is not taken.
 */
function untangleMap({ core, body, ring, lines, fixed, lit, home, single, singleSpot, spread, long, passes }: UntangleInput) {
	const rootOf = (id: string): string => {
		const up = single.get(id) ?? home.get(id);
		return up && up !== id ? rootOf(up) : id;
	};
	const units = new Map<string, string[]>();
	for (const b of core) {
		const root = rootOf(b.id);
		if (!units.has(root)) units.set(root, []);
		units.get(root)!.push(b.id);
	}
	const movable = [...units.keys()].filter((id) => !fixed(id) && !core.some((b) => b.id === id && b.fx != null));
	const touching = new Map<string, number[]>();
	lines.forEach((l, i) => {
		if (l.s === l.t) return;
		for (const end of [l.s, l.t]) {
			if (!touching.has(end)) touching.set(end, []);
			touching.get(end)!.push(i);
		}
	});
	/** Where each entity is seen once the map is spread to the screen, kept up to date as entities move. */
	const seenX = new Map<string, number>();
	const seenY = new Map<string, number>();
	const see = (id: string) => {
		const b = body.get(id)!;
		const f = spread(id);
		seenX.set(id, long === 'x' ? b.x! * f : b.x!);
		seenY.set(id, long === 'x' ? b.y! : b.y! * f);
	};
	for (const b of core) see(b.id);
	// Turning must not make the map taller or wider than the rules leave it, or it fits the screen smaller.
	const edge = (m: Map<string, number>, ids: Iterable<string>) => Math.max(...[...ids].map((id) => Math.abs(m.get(id)!)));
	const everyone = [...seenX.keys()];
	const arriving = everyone.filter(lit);
	const edgeX = edge(seenX, everyone);
	const edgeY = edge(seenY, everyone);
	const litX = edge(seenX, arriving);
	const litY = edge(seenY, arriving);
	const inside = (id: string) =>
		Math.abs(seenX.get(id)!) <= (lit(id) ? litX : edgeX) && Math.abs(seenY.get(id)!) <= (lit(id) ? litY : edgeY);
	const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
		(bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
	const crosses = (i: number, j: number) => {
		const a = lines[i];
		const b = lines[j];
		if (a.s === b.s || a.s === b.t || a.t === b.s || a.t === b.t) return false;
		const px = seenX.get(a.s)!, py = seenY.get(a.s)!, qx = seenX.get(a.t)!, qy = seenY.get(a.t)!;
		const rx = seenX.get(b.s)!, ry = seenY.get(b.s)!, sx = seenX.get(b.t)!, sy = seenY.get(b.t)!;
		if (Math.max(px, qx) < Math.min(rx, sx) || Math.max(rx, sx) < Math.min(px, qx)) return false;
		if (Math.max(py, qy) < Math.min(ry, sy) || Math.max(ry, sy) < Math.min(py, qy)) return false;
		return (
			turn(px, py, qx, qy, rx, ry) * turn(px, py, qx, qy, sx, sy) < 0 &&
			turn(rx, ry, sx, sy, px, py) * turn(rx, ry, sx, sy, qx, qy) < 0
		);
	};
	const live = lines.map((l, i) => i).filter((i) => lines[i].s !== lines[i].t);
	/**
	 * Weighted crossings of the lines that touch these entities, plus their
	 * length (a crossing for every 150 units), so a crossing is not traded
	 * for a line across the whole map.
	 */
	const cost = (ids: string[]) => {
		const mine = new Set(ids.flatMap((id) => touching.get(id) ?? []));
		let c = 0;
		for (const i of mine) {
			const l = lines[i];
			c += (l.w * l.w * Math.hypot(seenX.get(l.s)! - seenX.get(l.t)!, seenY.get(l.s)! - seenY.get(l.t)!)) / 150;
		}
		for (const i of mine)
			for (const j of live)
				if ((!mine.has(j) || j > i) && crosses(i, j)) c += lines[i].w * lines[j].w;
		return c;
	};
	const R = (b: Body) => Math.max(b.r, b.ra);
	/** The closest any of these entities comes to an entity that is not moving, past both rims. */
	const clearance = (ids: string[]) => {
		const moving = new Set(ids);
		let worst = Infinity;
		for (const id of ids) {
			const m = body.get(id)!;
			for (const o of core)
				if (!moving.has(o.id)) worst = Math.min(worst, Math.hypot(m.x! - o.x!, m.y! - o.y!) - R(m) - R(o));
		}
		return worst;
	};
	const snapshot = (ids: string[]) => ids.map((id) => [body.get(id)!.x!, body.get(id)!.y!]);
	const restore = (ids: string[], at: number[][]) =>
		ids.forEach((id, i) => {
			[body.get(id)!.x, body.get(id)!.y] = at[i];
			see(id);
		});
	/** Moves a unit: its root by `move`, home entities rigidly with it, single-line ones by rule 22. */
	const shift = (root: string, move: (b: Body) => void) => {
		for (const id of units.get(root)!) if (!single.has(id)) move(body.get(id)!);
		for (const id of units.get(root)!) if (single.has(id)) singleSpot(body.get(id)!, body.get(single.get(id)!)!);
	};
	const rotate = (a: number) => (b: Body) => {
		const c = Math.cos(a);
		const s = Math.sin(a);
		[b.x, b.y] = [b.x! * c - b.y! * s, b.x! * s + b.y! * c];
	};
	const angle = (id: string) => Math.atan2(body.get(id)!.y!, body.get(id)!.x!);
	const tryMove = (roots: string[], apply: () => void) => {
		const ids = roots.flatMap((r) => units.get(r)!);
		const before = snapshot(ids);
		const c0 = cost(ids);
		const g0 = clearance(ids);
		apply();
		ids.forEach(see);
		const g1 = clearance(ids);
		if (!ids.every(inside) || (g1 < 8 && g1 < g0) || cost(ids) >= c0) {
			restore(ids, before);
			return false;
		}
		return true;
	};

	for (const pass of passes) {
		const pool = movable.filter((id) => (pass === 'centre' ? ring(id) === 0 : ring(id) > 0));
		for (let round = 0; round < 6; round++) {
			let moved = false;
			for (let i = 0; i < pool.length; i++)
				for (let j = i + 1; j < pool.length; j++) {
					const a = pool[i];
					const b = pool[j];
					if (ring(a) !== ring(b)) continue;
					if (pass === 'centre') {
						const A = body.get(a)!;
						const B = body.get(b)!;
						const dx = B.x! - A.x!;
						const dy = B.y! - A.y!;
						moved =
							tryMove([a, b], () => {
								shift(a, (n) => ((n.x! += dx), (n.y! += dy)));
								shift(b, (n) => ((n.x! -= dx), (n.y! -= dy)));
							}) || moved;
					} else {
						const d = angle(b) - angle(a);
						moved =
							tryMove([a, b], () => {
								shift(a, rotate(d));
								shift(b, rotate(-d));
							}) || moved;
					}
				}
			if (pass === 'rings')
				for (const a of pool)
					for (const step of [0.06, -0.06, 0.12, -0.12, 0.2, -0.2])
						if (tryMove([a], () => shift(a, rotate(step)))) {
							moved = true;
							break;
						}
			if (!moved) break;
		}
	}
}
