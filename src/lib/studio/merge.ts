/**
 * Two people editing at once: bring the rows someone else saved into a draft
 * that started from an older copy. A row only one side touched takes that
 * side's version; a row both touched differently is a clash, which is handed
 * back for a person to decide and never settled quietly.
 *
 * Ids are handed out in sequence, so two people adding rows at once get the
 * same one. Those are two additions, not a clash: mine takes the next free id,
 * and my rows that point at it follow.
 */

import type { Row, Workbook } from '../graph/build';

const SHEETS = ['entities', 'budget_facts', 'relationships'] as const;
type Sheet = (typeof SHEETS)[number];

/**
 * A row's content regardless of key order or blank cells, for spotting real
 * edits. The date a save stamps on a row is not an edit of its own.
 */
export const fingerprint = (row: Row | undefined) =>
	row
		? JSON.stringify(
				Object.entries(row)
					.filter(([k, v]) => v !== '' && v != null && k !== 'last_updated')
					.sort()
			)
		: '';

const index = (rows: Row[]) => new Map(rows.map((r) => [r.id, r]));

const REFERENCES: Record<Sheet, [Sheet, string][]> = {
	entities: [
		['budget_facts', 'entity_id'],
		['relationships', 'source_entity_id'],
		['relationships', 'target_entity_id']
	],
	budget_facts: [['relationships', 'budget_fact_ref']],
	relationships: []
};

/** The id after the highest one in use with the same letters: R118 -> R119. */
function nextFree(id: string, taken: Set<string>) {
	const prefix = id.replace(/\d+$/, '');
	const numbers = [...taken].filter((t) => t.replace(/\d+$/, '') === prefix);
	const top = Math.max(0, ...numbers.map((t) => Number(t.slice(prefix.length)) || 0));
	return prefix + String(top + 1).padStart(3, '0');
}

/**
 * My copy with the rows I added moved off any id that someone else's new row
 * took first. Entities go first, so a new fact or relationship is compared
 * with theirs after it points at the entity's new id.
 */
function renumber(base: Workbook, mine: Workbook, theirs: Workbook) {
	const book = { ...mine };
	const renamed = new Map<string, string>();
	for (const sheet of SHEETS) {
		const [b, t] = [index(base[sheet]), index(theirs[sheet])];
		const taken = new Set([...t.keys(), ...book[sheet].map((r) => r.id)]);
		const moves = new Map<string, string>();
		for (const row of book[sheet]) {
			const their = t.get(row.id);
			if (b.has(row.id) || !their || fingerprint(their) === fingerprint(row)) continue;
			const id = nextFree(row.id, taken);
			taken.add(id);
			moves.set(row.id, id);
		}
		if (!moves.size) continue;
		book[sheet] = book[sheet].map((r) => (moves.has(r.id) ? { ...r, id: moves.get(r.id)! } : r));
		// Only my rows can point at an id the site's data never had.
		for (const [other, key] of REFERENCES[sheet])
			book[other] = book[other].map((r) =>
				moves.has(r[key]) ? { ...r, [key]: moves.get(r[key])! } : r
			);
		for (const [from, to] of moves) renamed.set(from, to);
	}
	return { book, renamed };
}

interface Merged {
	/** Their workbook with my edits on top. In a clash, mine. */
	book: Workbook;
	/** What both sides changed, named for a person: an entity's name, or a row id. */
	clashes: string[];
	/** Rows I added that took a new id, old id to new. */
	renamed: Map<string, string>;
}

export function merge(base: Workbook, draft: Workbook, theirs: Workbook): Merged {
	const { book: mine, renamed } = renumber(base, draft, theirs);
	const clashes: string[] = [];
	const book = { ...theirs, columns: { ...theirs.columns } };

	for (const sheet of SHEETS) {
		const [b, m, t] = [index(base[sheet]), index(mine[sheet]), index(theirs[sheet])];
		const ids = [...t.keys(), ...[...m.keys()].filter((id) => !t.has(id))];
		book[sheet] = ids
			.map((id) => {
				const [was, my, their] = [b, m, t].map((rows) => fingerprint(rows.get(id)));
				if (my === was) return t.get(id);
				if (their !== was && their !== my)
					clashes.push((sheet === 'entities' && (m.get(id) ?? t.get(id))?.name) || id);
				return m.get(id);
			})
			.filter((row): row is Row => !!row);
		book.columns[sheet] = [
			...theirs.columns[sheet],
			...mine.columns[sheet].filter((c) => !theirs.columns[sheet].includes(c))
		];
	}
	return { book, clashes, renamed };
}
