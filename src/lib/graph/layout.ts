import { browser } from '$app/environment';
import { data, moneyLayer } from './graph-view.svelte.js';
import type { GraphLink, GraphNode } from './types';
import {
	isStamp,
	SITE_PLACEMENT,
	solveMapRules,
	tierOf,
	type MapRules,
	type Placed,
	type Spacing,
	type Untangle
} from './map-rules';

/**
 * An entity on the network map as Open Future's rules place and size it
 * (see map-rules.ts). `r` is the outer edge, what lines and names keep
 * clear of: the announced ring when there is one, else the circle.
 */
export type MapNode = GraphNode & {
	x: number;
	y: number;
	r: number;
	/** Step in the funding chain (0 = where the money starts), or null for context. */
	layer: number | null;
	/** The circle: committed money, or the entity's kind when it has none. */
	core: number;
	/** The dashed ring for announced money larger than committed, or 0. */
	ring: number;
};
export type MapLink = Omit<GraphLink, 'source' | 'target'> & { source: MapNode; target: MapNode };

interface RulesLayout {
	nodes: MapNode[];
	/** Every relationship, stamps included, read by its verb as the rules do. */
	links: MapLink[];
	byId: Map<string, MapNode>;
	bounds: { minX: number; minY: number; maxX: number; maxY: number };
	rules: MapRules;
}

const solvedLayouts = new Map<string, RulesLayout>();

/**
 * The placement the address asks for, else the site's: ?spacing=roomy for
 * more space (?spacing=rules for the map rules' own numbers), ?layout=none,
 * centre, rings or centre,rings for which sorting steps run, and ?scale=sqrt
 * to size circles by area instead of by rule 14.
 */
const address = browser ? new URLSearchParams(location.search) : null;
const askedPasses = address?.get('layout') ?? null;
const scale = address?.get('scale') === 'sqrt' ? 'sqrt' : 'rules';
export const PLACEMENT: { spacing: Spacing; passes: readonly Untangle[] | null; asked: boolean } = {
	spacing: (['rules', 'roomy'] as const).find((v) => v === address?.get('spacing')) ?? SITE_PLACEMENT.spacing,
	passes:
		askedPasses === null
			? null
			: askedPasses.split(',').filter((pass): pass is Untangle => pass === 'rings' || pass === 'centre'),
	asked: askedPasses !== null || address?.has('spacing') === true
};

/**
 * The network map, laid out by Open Future's rules. Solved once per screen
 * shape and placement, then frozen and shared, since solving takes a
 * noticeable moment. The sorting steps take longest, so for the site's own
 * placement the positions worked out while the site was built (`placed`) are
 * used instead of sorting again in the browser.
 */
export function rulesLayout(long: 'x' | 'y' = 'x', placed?: Placed): RulesLayout {
	if (!solvedLayouts.has(long)) {
		const passes = PLACEMENT.passes ?? SITE_PLACEMENT.passes[long];
		solvedLayouts.set(long, solveRulesLayout(long, passes, PLACEMENT.spacing, placed));
	}
	return solvedLayouts.get(long)!;
}

function solveRulesLayout(
	long: 'x' | 'y',
	passes: readonly Untangle[],
	spacing: Spacing,
	placed?: Placed
): RulesLayout {
	const rules = solveMapRules(data, {
		long,
		untangle: placed ? [] : passes,
		scale,
		spacing
	});
	if (placed)
		for (const [id, at] of rules.place) {
			const xy = placed[id];
			if (xy) [at.x, at.y] = xy;
		}
	const nodes: MapNode[] = data.nodes.map((n: GraphNode) => {
		const at = rules.place.get(n.id)!;
		return {
			...n,
			x: at.x,
			y: at.y,
			r: Math.max(at.r, at.ra),
			core: at.r,
			ring: at.ra,
			layer: moneyLayer.get(n.id) ?? null
		};
	});
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const links: MapLink[] = data.links
		.filter((l) => byId.has(l.source) && byId.has(l.target))
		.map((l) => ({
			...l,
			tier: tierOf(l),
			stamped: isStamp(l),
			source: byId.get(l.source)!,
			target: byId.get(l.target)!
		}));
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (const n of nodes) {
		minX = Math.min(minX, n.x - n.r);
		minY = Math.min(minY, n.y - n.r);
		maxX = Math.max(maxX, n.x + n.r);
		maxY = Math.max(maxY, n.y + n.r);
	}
	return { nodes, links, byId, bounds: { minX, minY, maxX, maxY }, rules };
}
