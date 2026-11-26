import {
	CATEGORIES,
	buildGraph,
	probablyNeedsEnd,
	upgradeWorkbook,
	type Row,
	type Workbook
} from '$lib/graph/build';
import type { CategoryId } from '$lib/graph/types';
import { published, readDraft, writeDraft } from './draft';
import { GitHubError, loadRemote, saveRemote, type Remote } from './github';
import { fingerprint, merge } from './merge';
import { readXlsx, writeXlsx } from './xlsx';

export type Sheet = 'entities' | 'budget_facts' | 'relationships';

interface Issue {
	entityId: string;
	text: string;
}

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/** Write one cell; a blank value removes it, the way an empty Sheet cell reads. */
export function setCell(row: Row, key: string, value: string) {
	if (value.trim()) row[key] = value;
	else delete row[key];
}

const isNumber = (value: string | undefined) => !!value && Number.isFinite(Number(value));

function nextId(rows: Row[], prefix: string) {
	const pattern = new RegExp(`^${prefix}(\\d+)$`);
	const top = Math.max(0, ...rows.map((r) => Number(r.id?.match(pattern)?.[1] ?? 0)));
	return prefix + String(top + 1).padStart(3, '0');
}

/** Date the entities that were edited, as the Sheet's last_updated column expects. */
function stamp(book: Workbook, ids: Iterable<string>) {
	const today = new Date().toISOString().slice(0, 10);
	const edited = new Set(ids);
	for (const entity of book.entities) if (edited.has(entity.id)) entity.last_updated = today;
	return today;
}

async function loadSite(): Promise<Remote> {
	const remote = await loadRemote();
	return { ...remote, book: upgradeWorkbook(remote.book) };
}

/** Rows that someone else saved a different version of, since this draft started. */
export class ClashError extends Error {
	clashes: string[];
	constructor(clashes: string[]) {
		super('Changed by someone else too');
		this.clashes = clashes;
	}
}

/**
 * The studio's working copy of the workbook. It lives in this browser (saved
 * as it changes, which is also what redraws the preview tab) until it is
 * saved to the site.
 *
 * `base` is always the site's data as the repository held it at `sha`, so the
 * changes are exactly what a save would add to the site.
 */
export class Studio {
	/** Without a sign-in (local development) there is nowhere to save to, only Export. */
	readonly canSave: boolean;
	book = $state<Workbook>(published);
	base = $state.raw<Workbook>(published);
	#sha: string | undefined;

	/** The site's data as it is now; null when working offline from the build's own copy. */
	constructor(remote: Remote | null) {
		this.canSave = !!remote;
		const site = remote ? upgradeWorkbook(remote.book) : published;
		const draft = readDraft();
		this.book = copy(draft?.book ?? site);
		this.base = copy(site);
		this.#sha = remote?.sha;
		// A draft begun on an older copy of the site's data takes in what was
		// saved since, so its untouched rows can never put old data back. Where
		// that collides with the draft's own edits, the draft stays on its old
		// footing and the save asks.
		if (draft && draft.sha !== remote?.sha) {
			const merged = merge(draft.base, draft.book, site);
			if (!merged.clashes.length) this.book = merged.book;
			else {
				this.base = draft.base;
				this.#sha = draft.sha;
			}
		}

		$effect(() => {
			const text = JSON.stringify({ book: this.book, base: this.base, sha: this.#sha });
			const timer = setTimeout(() => writeDraft(text), 400);
			return () => clearTimeout(timer);
		});
	}

	/** What the map will make of the rows: headline figures, stamps, money lines. */
	graph = $derived(buildGraph(this.book));
	nodeById = $derived(new Map(this.graph.nodes.map((n) => [n.id, n])));
	linkById = $derived(new Map(this.graph.links.map((l) => [l.id, l])));

	entity = (id: string) => this.book.entities.find((e) => e.id === id);
	factsOf = (id: string) => this.book.budget_facts.filter((f) => f.entity_id === id);
	outgoing = (id: string) => this.book.relationships.filter((r) => r.source_entity_id === id);
	incoming = (id: string) => this.book.relationships.filter((r) => r.target_entity_id === id);

	/** Entities whose own row, facts or relationships differ from the site's data. */
	changed = $derived.by(() => {
		const ids = new Set<string>();
		const touches: Record<Sheet, (r: Row) => string[]> = {
			entities: (r) => [r.id],
			budget_facts: (r) => [r.entity_id],
			relationships: (r) => [r.source_entity_id, r.target_entity_id]
		};
		for (const sheet of Object.keys(touches) as Sheet[]) {
			const before = new Map(this.base[sheet].map((r) => [r.id, r]));
			const after = new Map(this.book[sheet].map((r) => [r.id, r]));
			for (const [id, row] of after) {
				const old = before.get(id);
				if (!old || fingerprint(old) !== fingerprint(row))
					touches[sheet](row).forEach((e) => ids.add(e));
			}
			for (const [id, row] of before) {
				if (!after.has(id)) touches[sheet](row).forEach((e) => ids.add(e));
			}
		}
		ids.delete(undefined as unknown as string);
		ids.delete('');
		return ids;
	});

	/** The relationships that cite a figure, so deleting or reusing one can be warned about. */
	linesUsing = (factId: string) =>
		this.book.relationships.filter((r) => r.budget_fact_ref === factId);

	/** Rows the map would silently drop or misdraw, filed under the entity to fix them from. */
	issues = $derived.by(() => {
		const out: Issue[] = [];
		const ids = new Set(this.book.entities.map((e) => e.id));
		const factOwner = new Map(this.book.budget_facts.map((f) => [f.id, f.entity_id]));
		const names = new Map<string, number>();
		for (const e of this.book.entities) {
			const key = e.name?.trim().toLowerCase();
			if (key) names.set(key, (names.get(key) ?? 0) + 1);
		}

		for (const e of this.book.entities) {
			const node = this.nodeById.get(e.id);
			if (!e.name?.trim()) out.push({ entityId: e.id, text: 'No name' });
			else if (names.get(e.name.trim().toLowerCase())! > 1)
				out.push({ entityId: e.id, text: 'Duplicate name' });
			// The timeline date falls back to Established; only both missing is a problem.
			if (!e.date_enters_picture && !e.date_established)
				out.push({ entityId: e.id, text: 'No date: set Established or Timeline date' });
			if (node && probablyNeedsEnd(node))
				out.push({ entityId: e.id, text: `No end date, although ${node.status}` });
			if (node && !node.degree) out.push({ entityId: e.id, text: 'No relationships' });
			// One committed and one announced figure may head an entity, not more of either.
			for (const kind of ['committed', 'announced']) {
				const marked = this.factsOf(e.id).filter(
					(f) => f.headline && (f.type ?? 'committed').toLowerCase() === kind
				);
				if (marked.length > 1)
					out.push({
						entityId: e.id,
						text: `${marked.length} ${kind} figures marked as headline (${marked.map((f) => f.id).join(', ')})`
					});
			}
		}
		for (const f of this.book.budget_facts) {
			if (!ids.has(f.entity_id))
				out.push({ entityId: f.entity_id ?? '', text: `${f.id}: unknown entity` });
			else if (!isNumber(f.amount_eur))
				out.push({ entityId: f.entity_id, text: `${f.id}: no amount` });
			// A total on two lines reads as double the money.
			const lines = this.linesUsing(f.id);
			if (lines.length > 1)
				out.push({
					entityId: f.entity_id,
					text: `${f.id}: on ${lines.length} lines (${lines.map((r) => r.id).join(', ')}), so it reads as ${lines.length}× the money`
				});
		}
		for (const r of this.book.relationships) {
			const { source_entity_id: s, target_entity_id: t } = r;
			const at = ids.has(s) ? s : t;
			if (!ids.has(s) || !ids.has(t))
				out.push({ entityId: at ?? '', text: `${r.id}: unknown entity` });
			else if (s === t) out.push({ entityId: s, text: `${r.id}: links to itself` });
			// A type the map has no family for yet is drawn as Other; only none at all is a problem.
			if (!r.edge_type) out.push({ entityId: at, text: `${r.id}: no type` });
			// A line may cite a figure held by a third entity (a regulation that
			// set the amount); only a figure that no longer exists is a problem.
			if (r.budget_fact_ref && !factOwner.has(r.budget_fact_ref))
				out.push({ entityId: at, text: `${r.id}: figure ${r.budget_fact_ref} no longer exists` });
		}
		return out;
	});

	issuesFor = (id: string) => this.issues.filter((i) => i.entityId === id);

	addEntity(category: CategoryId) {
		const { label, prefix } = CATEGORIES.find((c) => c.id === category)!;
		const id = nextId(this.book.entities, prefix);
		this.book.entities.push({ id, category: label, status: 'active', ai_specific: 'No' });
		return id;
	}

	addFact(entityId: string) {
		const id = nextId(this.book.budget_facts, 'BF');
		this.book.budget_facts.push({
			id,
			entity_id: entityId,
			type: 'committed',
			price_base: 'current'
		});
		return id;
	}

	addRelation(source: string, target: string) {
		const id = nextId(this.book.relationships, 'R');
		this.book.relationships.push({ id, source_entity_id: source, target_entity_id: target });
		return id;
	}

	remove(sheet: Sheet, row: Row) {
		this.book[sheet] = this.book[sheet].filter((r) => r.id !== row.id);
	}

	/** An entity goes with its facts and every relationship that touches it. */
	removeEntity(id: string) {
		this.book.entities = this.book.entities.filter((e) => e.id !== id);
		this.book.budget_facts = this.book.budget_facts.filter((f) => f.entity_id !== id);
		this.book.relationships = this.book.relationships.filter(
			(r) => r.source_entity_id !== id && r.target_entity_id !== id
		);
	}

	/** A file replaces the draft, not the footing: what differs from the site shows as changes. */
	async importFile(file: File) {
		this.book = upgradeWorkbook(readXlsx(new Uint8Array(await file.arrayBuffer()), file.name));
	}

	/** A copy for Google Sheets. The draft keeps its changes until they are saved. */
	exportXlsx() {
		stamp(this.book, this.changed);
		const blob = new Blob([writeXlsx(this.book)], {
			type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
		});
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = `EU_AI_Architecture_DB_${new Date().toISOString().slice(0, 10)}.xlsx`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	}

	/**
	 * Commit the draft as the site's data, which rebuilds the site. What others
	 * saved in the meantime is kept; rows they and this draft both changed
	 * throw a ClashError unless `overwrite` says this draft's version wins.
	 */
	async save(overwrite = false) {
		const count = this.changed.size;
		const subject =
			count === 1 ? this.entity([...this.changed][0])?.name || 'one entity' : `${count} entities`;
		let remote = await loadSite();
		for (let attempt = 0; ; attempt++) {
			let book = $state.snapshot(this.book) as Workbook;
			let edited = [...this.changed];
			if (remote.sha !== this.#sha) {
				const merged = merge(this.base, book, remote.book);
				if (merged.clashes.length && !overwrite) throw new ClashError(merged.clashes);
				book = merged.book;
				edited = edited.map((id) => merged.renamed.get(id) ?? id);
			}
			// Dated after the merge, so the date alone never collides with someone else's edit.
			const today = stamp(book, edited);
			// The day the rows were last settled is the timeline's "today".
			book = { ...book, source: 'Studio', asOf: today };
			try {
				const sha = await saveRemote(book, remote.sha, `data: update ${subject} in Studio`);
				this.book = book;
				this.base = copy(book);
				this.#sha = sha;
				return;
			} catch (error) {
				// Someone saved between the read and the write: take theirs in and go once more.
				if (!(error instanceof GitHubError && error.status === 409) || attempt) throw error;
				remote = await loadSite();
			}
		}
	}

	async reset() {
		const remote = this.canSave ? await loadSite() : null;
		this.book = copy(remote?.book ?? published);
		this.base = copy(remote?.book ?? published);
		this.#sha = remote?.sha;
	}
}
