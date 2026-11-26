/**
 * The timeline's themes: seven stories the record can be read as, each
 * entity in its main theme and in any others it plays a part in. They come
 * from the themes workbook (`npm run themes`), and only the timeline's
 * "By theme" view uses them; the map and the default timeline ignore them.
 */

import themesFile from '$lib/data/themes.json';
import type { GraphLink, GraphNode } from './types';

export interface Theme {
	id: string;
	name: string;
	description: string;
}

type Assignment = { main: string | null; other: string[] };

const slug = (name: string) =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

export const THEMES: Theme[] = themesFile.themes.map((t) => ({ ...t, id: slug(t.name) }));
const idByName = new Map(THEMES.map((t) => [t.name, t.id]));
const assigned = themesFile.entities as Record<string, Assignment>;

const mainTheme = (id: string): string | null => {
	const main = assigned[id]?.main;
	return main ? (idByName.get(main) ?? null) : null;
};

export function themesOf(id: string): string[] {
	const a = assigned[id];
	if (!a) return [];
	return [a.main, ...a.other].filter((t): t is string => !!t).map((t) => idByName.get(t)!);
}

const utc = (iso: string) => {
	const [y, m = '01', d = '01'] = iso.split('-');
	return Date.UTC(+y, +m - 1, +d);
};
/** The entity's own timeline date, where the category view puts it. */
const ownTime = (node: GraphNode) => utc(node.enters ?? `${node.entersYear ?? 2017}`);

const isCompany = (node: GraphNode) => !!node.type?.toLowerCase().includes('company');

/**
 * When an entity enters a theme's story, as the themes workbook sets it out.
 * A policy milestone, and any entity in its main theme, sits at its own
 * date. In another theme it starts at its first relationship to that story:
 * to an entity whose main theme it is, or to a policy milestone in it. While
 * relationships carry only a year, the date is the connected entity's own
 * date (or its established date) in that year, or else 1 January. Never
 * before the entity's own date; relationships between two companies do not
 * count. With no such relationship it sits at its own date.
 */
export function themeEntry(
	node: GraphNode,
	theme: string,
	links: readonly GraphLink[],
	byId: ReadonlyMap<string, GraphNode>
): number {
	const own = ownTime(node);
	if (node.category === 'legal' || mainTheme(node.id) === theme) return own;
	const inStory = (other: GraphNode) =>
		mainTheme(other.id) === theme ||
		(other.category === 'legal' && themesOf(other.id).includes(theme));
	let first = Infinity;
	for (const link of links) {
		const otherId = link.source === node.id ? link.target : link.target === node.id ? link.source : null;
		if (!otherId) continue;
		const other = byId.get(otherId);
		if (!other || !inStory(other) || (isCompany(node) && isCompany(other))) continue;
		const year = link.startYear;
		let at: number;
		if (year === null) at = ownTime(other);
		else {
			const inYear = [other.enters, other.dateEstablished].find((d) => d?.startsWith(`${year}`));
			at = inYear ? utc(inYear) : Date.UTC(year, 0, 1);
		}
		first = Math.min(first, at);
	}
	return first === Infinity ? own : Math.max(own, first);
}
