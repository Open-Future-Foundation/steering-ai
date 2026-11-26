import { data } from '$lib/graph/graph-view.svelte.js';
import { SITE_PLACEMENT, solveMapRules, type Placed } from '$lib/graph/map-rules';

export const prerender = true;

/**
 * Where every entity sits on the map, for a wide screen and a tall one,
 * worked out while the site is built: sorting the placement to cut line
 * crossings takes too long to repeat in every visitor's browser.
 */
export function load() {
	const placedFor = (long: 'x' | 'y'): Placed => {
		const { place } = solveMapRules(data, {
			long,
			spacing: SITE_PLACEMENT.spacing,
			untangle: SITE_PLACEMENT.passes[long]
		});
		return Object.fromEntries([...place].map(([id, p]) => [id, [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]]));
	};
	// Without sorting the browser solves the map as fast as it can draw it.
	if (!SITE_PLACEMENT.passes.x.length && !SITE_PLACEMENT.passes.y.length) return { placed: undefined };
	return { placed: { x: placedFor('x'), y: placedFor('y') } };
}
