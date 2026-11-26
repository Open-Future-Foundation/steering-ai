import { categories, data, drawnLinks, nodeById } from './graph-view.svelte.js';
import { CATEGORY_INK, isSpan } from './marks';
import { THEMES, themeEntry, themesOf } from './themes';
import type { CategoryId, GraphLink, GraphNode } from './types';

/**
 * The timeline is a chart of lifespans, after Priestley's Chart of Biography:
 * one lane per category, time running left to right, and everything that lasts
 * drawn as a bar from the day it enters the story to the day it ends. Acts and
 * announcements are events, dots at their date. By theme, budget frameworks
 * are eras, bands behind every lane, as they belong to no one story; by
 * category they sit in the Policy milestones lane like any other act.
 *
 * Within a lane, marks are packed into rows: each one takes the first row in
 * which it (and its name) clears whatever is already there. Three shapes keep
 * related bars together instead:
 *
 * - A successor runs on in its predecessor's row (Horizon 2020, Horizon
 *   Europe, Horizon Europe 2028–2034), the older bar stopping where the newer
 *   one starts.
 * - Programmes merged into one stack on consecutive rows and pour into it
 *   (four programmes into the European Competitiveness Fund).
 * - A fund's many company investments fold behind one bar ("Scaleup Europe
 *   Fund investments → 7 entities"), opened on a click.
 *
 * A collapsed lane is one strip, with every mark on it and no names.
 *
 * By theme, the lanes are the record's seven stories instead of its
 * categories. An entity sits in every theme it has, from the day it enters
 * that story, and inside a theme the entities are banded by category.
 */

/** How the lanes are cut: one per category, or one per theme. */
export type Grouping = 'category' | 'theme';

type MarkKind = 'span' | 'event';

export interface TimelineMark {
	node: GraphNode;
	/** The mark's own key: an entity in several themes has a mark in each. */
	key: string;
	kind: MarkKind;
	/** Start and end along x. An event has x0 === x1. */
	x0: number;
	x1: number;
	lane: number;
	/** Row centre along y. */
	y: number;
	/** False when the mark sits in a collapsed lane, where there is no room for names. */
	named: boolean;
	/** Name sits before the mark instead of after it, when the chart ends too soon. */
	flip: boolean;
	/** A successor follows in the same row: the name is cut to the bar instead of running on. */
	clipped: boolean;
	/** Drawn a step in, under its group's bar. */
	child: boolean;
}

/** Programmes merged into one: where each pours into the successor's bar. */
interface TimelineMerge {
	target: TimelineMark;
	sources: TimelineMark[];
}

/** A fund's investments, folded behind one bar. */
export interface TimelineGroup {
	id: string;
	label: string;
	count: number;
	open: boolean;
	x0: number;
	x1: number;
	y: number;
	lane: number;
	named: boolean;
	memberIds: string[];
}

interface TimelineLane {
	/** A category's id, or `theme:` and the theme's. */
	id: string;
	label: string;
	/** What the lane is about, for a theme. */
	description: string | null;
	color: string;
	/** The colour its name is set in. */
	ink: string;
	count: number;
	collapsed: boolean;
	y0: number;
	height: number;
	/**
	 * Named rows inside the lane, each mark level with its band's name: the
	 * kinds of policy milestone, or a theme's categories.
	 */
	bands: TimelineBand[];
}

interface TimelineBand {
	/** A milestone kind, or a category's id. */
	key: string;
	label: string;
	/** A category's colour, for a theme's category bands. */
	color: string | null;
	y0: number;
	height: number;
}

interface TimelineEra {
	node: GraphNode;
	x0: number;
	x1: number;
	open: boolean;
}

interface YearMark {
	year: number;
	x: number;
}

/** Where a line to an entity lands: its own mark, or its folded group's bar. */
export interface Anchor {
	id: string;
	kind: MarkKind;
	x0: number;
	x1: number;
	y: number;
	lane: number;
}

interface TimelineLayout {
	marks: TimelineMark[];
	groups: TimelineGroup[];
	merges: TimelineMerge[];
	lanes: TimelineLane[];
	eras: TimelineEra[];
	years: YearMark[];
	/** Every entity on the chart, by id, once for each lane it is in; a folded investment answers with its group's bar. */
	anchors: Map<string, Anchor[]>;
	/** The groups an entity is folded into, while it is folded. */
	foldedInto: Map<string, string[]>;
	/** x of the data's "today". */
	today: number;
	width: number;
	height: number;
	/** Screen x for a point in time (ms since epoch). */
	x: (ms: number) => number;
}

/** A bar's height, and the row it sits in: the bar plus the gap below it. */
export const BAR = 15;
export const ROW = 21;
/** A group's investments sit closer, a list under its bar. */
export const CHILD_ROW = 17;
/** The left edge of every bar, in its category's colour at full strength. */
export const TICK = 4;
/** Investments sit this far in under their group's bar. */
const INDENT = 7;
/** The room a merge pours through, between the merged bars and their successor. */
const POUR = 28;
export const STRIP = 36;
const LANE_PAD = 12;
/** Room under a banded lane's name before its first band, unless the name needs more. */
const BAND_HEAD = 24;
const GAP = 10;
/** A group folds behind one bar once a fund has this many investments in a lane. */
const GROUP_MIN = 4;

const LANE_ORDER: CategoryId[] = ['institutions', 'legal', 'capital', 'infrastructure'];

const YEAR_MS = 365.2425 * 24 * 3600 * 1000;

const ms = (iso: string) => new Date(`${iso}T00:00:00Z`).getTime();

function timeOf(node: GraphNode): number {
	return ms(node.enters ?? `${node.entersYear ?? 2017}-01-01`);
}

/** The width of a name at the chart's 12px, measured once per name in the browser. */
const widths = new Map<string, number>();
let context: CanvasRenderingContext2D | null | undefined;
export function nameWidth(name: string): number {
	let w = widths.get(name);
	if (w !== undefined) return w;
	if (context === undefined && typeof document !== 'undefined') {
		context = document.createElement('canvas').getContext('2d');
		if (context) context.font = '400 12px "Inter Variable", sans-serif';
	}
	w = context ? context.measureText(name).width : name.length * 6.6;
	widths.set(name, w);
	return w;
}

export const [AXIS_START] = data.meta.yearRange;
/**
 * The axis runs to two years past today, not to the last end date on
 * record: the Chips and EuroHPC Joint Undertakings run to 2031 and 2033,
 * and years of empty chart to reach them would squeeze the story. Their
 * bars run on off the right edge.
 */
const AS_OF_YEAR = Number(data.meta.asOf.slice(0, 4));
const AXIS_END = Math.min(
	data.meta.axisEnd,
	Math.max(data.meta.yearRange[1], AS_OF_YEAR + 2)
);
export const AXIS_YEARS = AXIS_END - AXIS_START + 1;

/**
 * The rows of the Policy milestones lane: the three kinds there are many of,
 * and one row for the few of every other kind (a decision, declarations, an
 * agreement, an announcement, reports).
 */
const MILESTONE_KIND: Record<string, string> = {
	'Communication or strategy': 'Communication',
	'Legislative proposal': 'Legislative proposal',
	Regulation: 'Regulation'
};
const milestoneKind = (node: Pick<GraphNode, 'type'>) =>
	(node.type && MILESTONE_KIND[node.type]) || 'Others';

const MILESTONE_KINDS = [...Object.values(MILESTONE_KIND), 'Others'].filter((kind) =>
	data.nodes.some((n) => n.category === 'legal' && milestoneKind(n) === kind)
);

/** Successors and predecessors, from the workbook's "supersedes" rows. */
const successorsOf = new Map<string, string[]>();
const predecessorsOf = new Map<string, string[]>();
for (const link of data.links) {
	if (link.type !== 'supersedes') continue;
	// "A supersedes B": B came first.
	successorsOf.set(link.target, [...(successorsOf.get(link.target) ?? []), link.source]);
	predecessorsOf.set(link.source, [...(predecessorsOf.get(link.source) ?? []), link.target]);
}

/**
 * Funds with enough company investments in one lane to fold them: each
 * company sits under the first such fund that backs it.
 */
const groupOf = new Map<string, { id: string; label: string }>();
{
	const byNode = new Map(data.nodes.map((n) => [n.id, n]));
	const backed = new Map<string, string[]>();
	for (const link of data.links) {
		if (link.type !== 'funds') continue;
		const target = byNode.get(link.target);
		if (!target?.type?.toLowerCase().includes('company')) continue;
		backed.set(link.source, [...new Set([...(backed.get(link.source) ?? []), link.target])]);
	}
	const funds = [...backed].sort((a, b) => b[1].length - a[1].length);
	for (const [fund, companies] of funds) {
		const free = companies.filter((id) => !groupOf.has(id));
		if (free.length < GROUP_MIN) continue;
		const group = { id: `group:${fund}`, label: `${byNode.get(fund)!.name} investments` };
		for (const id of free) groupOf.set(id, group);
	}
}

/** A mark before it has a row. */
type Placed = Omit<TimelineMark, 'key' | 'y' | 'named' | 'flip' | 'clipped' | 'child' | 'lane'>;

/**
 * What packs into rows as one piece: a run of successors on one row, merged
 * runs on consecutive rows pouring into the first, or a group's bar with its
 * investments under it.
 */
type Block =
	| { kind: 'run'; runs: Placed[][]; merge: Placed | null; tail: Placed[] }
	| { kind: 'group'; group: { id: string; label: string }; members: Placed[] };

/** The lanes for a grouping: who is in each, from when, and how it is banded. */
interface LaneSpec {
	id: string;
	label: string;
	description: string | null;
	color: string;
	ink: string;
	members: GraphNode[];
	/** When an entity enters this lane's story. */
	from: (node: GraphNode) => number;
	/** Named bands, in order, and which band an entity goes in; none for an unbanded lane. */
	bands: { key: string; label: string; color: string | null }[] | null;
	bandOf: (node: GraphNode) => string;
}

/**
 * @param pxPerYear  horizontal scale.
 * @param collapsed  lanes drawn as one strip, by lane id.
 * @param openGroups groups shown with their investments.
 * @param by         one lane per category, or one per theme.
 * @param headRoom   room a banded lane's name takes before its first band, by lane id.
 */
export function buildTimeline(
	pxPerYear: number,
	collapsed: ReadonlySet<string>,
	openGroups: ReadonlySet<string>,
	by: Grouping = 'category',
	headRoom: (laneId: string) => number = () => BAND_HEAD
): TimelineLayout {
	const t0 = Date.UTC(AXIS_START, 0, 1);
	const x = (t: number) => ((t - t0) / YEAR_MS) * pxPerYear;
	const width = x(Date.UTC(AXIS_END + 1, 0, 1));
	const today = Math.min(width, x(ms(data.meta.asOf)));

	const extent = (node: GraphNode, from = timeOf(node)): Placed => {
		const x0 = x(from);
		if (!isSpan(node)) return { node, kind: 'event', x0, x1: x0 };
		const x1 = node.ends ? Math.min(width, x(ms(node.ends))) : today;
		return { node, kind: 'span', x0, x1: Math.max(x1, x0 + 6) };
	};

	const eras: TimelineEra[] = [];
	const onLanes: GraphNode[] = [];
	for (const node of data.nodes) {
		if (!node.onTimeline) continue;
		if (node.era && by === 'theme') {
			const { x0, x1 } = extent(node);
			eras.push({ node, x0, x1: node.ends ? x1 : width, open: !node.ends });
		} else onLanes.push(node);
	}

	const marks: TimelineMark[] = [];
	const groups: TimelineGroup[] = [];
	const merges: TimelineMerge[] = [];
	const lanes: TimelineLane[] = [];
	const anchors = new Map<string, Anchor[]>();
	const anchor = (id: string, a: Anchor) => anchors.set(id, [...(anchors.get(id) ?? []), a]);
	const foldedInto = new Map<string, string[]>();
	let cursor = 0;

	/** Room a mark takes along the axis, its name included. */
	const reach = (m: Placed) =>
		m.kind === 'event'
			? m.x0 + 8 + nameWidth(m.node.name)
			: Math.max(m.x1, m.x0 + TICK + 4 + nameWidth(m.node.name) + 4);

	const specs: LaneSpec[] =
		by === 'category'
			? LANE_ORDER.map((id) => {
					const category = categories.find((c) => c.id === id)!;
					return {
						id,
						label: category.label,
						description: null,
						color: category.color,
						ink: CATEGORY_INK[id],
						members: onLanes.filter((n) => n.category === id),
						from: timeOf,
						bands:
							id === 'legal' ? MILESTONE_KINDS.map((k) => ({ key: k, label: k, color: null })) : null,
						bandOf: milestoneKind
					};
				})
			: THEMES.map((theme) => {
					const members = onLanes.filter((n) => themesOf(n.id).includes(theme.id));
					return {
						id: `theme:${theme.id}`,
						label: theme.name,
						description: theme.description,
						color: 'var(--color-foreground)',
						ink: 'var(--color-foreground)',
						members,
						from: (n: GraphNode) => themeEntry(n, theme.id, data.links, nodeById),
						// Only the categories the theme has, in the usual order.
						bands: LANE_ORDER.filter((c) => members.some((n) => n.category === c)).map((c) => {
							const category = categories.find((k) => k.id === c)!;
							return { key: c, label: category.label, color: category.color };
						}),
						bandOf: (n: GraphNode) => n.category
					};
				});

	for (const [lane, spec] of specs.entries()) {
		const id = spec.id;
		const members = spec.members;
		const inLane = new Set(members.map((n) => n.id));
		const placed = new Map(members.map((n) => [n.id, extent(n, spec.from(n))]));
		const isCollapsed = collapsed.has(id);
		const keyOf = (nid: string) => `${id}:${nid}`;

		// Successors run on in one row: a bar in this lane, followed by the one
		// entity in the same row of the lane that replaces it, a bar or an
		// event (the EuroHPC Regulation of 2018, then the one of 2021).
		const spanIn = (nid: string) => placed.get(nid)?.kind === 'span';
		const next = (nid: string) => {
			if (!spanIn(nid)) return null;
			const head = placed.get(nid)!.node;
			const after = (successorsOf.get(nid) ?? []).filter(
				(sid) => placed.has(sid) && spec.bandOf(placed.get(sid)!.node) === spec.bandOf(head)
			);
			if (after.length !== 1) return null;
			const [succ] = after;
			return (predecessorsOf.get(succ) ?? []).filter(spanIn).length === 1 ? succ : null;
		};
		const mergeInto = (nid: string) => {
			const after = (successorsOf.get(nid) ?? []).filter(spanIn);
			if (after.length !== 1 || !spanIn(nid)) return null;
			const [succ] = after;
			return (predecessorsOf.get(succ) ?? []).filter(spanIn).length > 1 ? succ : null;
		};

		/** A run of successors starting at `head`, each bar stopping where the next begins. */
		const runFrom = (head: string): Placed[] => {
			const run = [placed.get(head)!];
			for (let at = next(head); at; at = next(at)) run.push(placed.get(at)!);
			return run;
		};
		/** The run that ends in `last`, walked back to its head. */
		const runEndingIn = (last: string): Placed[] => {
			let head = last;
			for (;;) {
				const before = (predecessorsOf.get(head) ?? []).filter((p) => next(p) === head);
				if (!before.length) break;
				head = before[0];
			}
			return runFrom(head);
		};
		const trim = (run: Placed[], until: number) => {
			for (let i = 0; i < run.length - 1; i++) {
				// An event keeps its date; the bar before it stops at its dot.
				if (run[i + 1].kind === 'event') {
					run[i].x1 = Math.max(run[i].x0 + 6, Math.min(run[i].x1, run[i + 1].x0 - 6));
					continue;
				}
				const boundary = run[i].node.ends ? run[i].x1 : run[i + 1].x0;
				run[i].x1 = Math.max(run[i].x0 + 6, boundary);
				run[i + 1].x0 = Math.max(run[i + 1].x0, run[i].x1);
				run[i + 1].x1 = Math.max(run[i + 1].x1, run[i + 1].x0 + 6);
			}
			const last = run.at(-1)!;
			if (last.kind === 'span') last.x1 = Math.max(last.x0 + 6, Math.min(last.x1, until));
		};

		const blocks: Block[] = [];
		const taken = new Set<string>();
		const groupBlocks = new Map<string, Block & { kind: 'group' }>();

		// Merges first: every merged run, and the successor's own run after it.
		for (const nid of inLane) {
			if (!spanIn(nid) || taken.has(nid)) continue;
			const sources = (predecessorsOf.get(nid) ?? []).filter((p) => mergeInto(p) === nid);
			if (sources.length < 2) continue;
			const target = placed.get(nid)!;
			const runs = sources.map(runEndingIn).sort((a, b) => a[0].x0 - b[0].x0);
			for (const run of runs) trim(run, target.x0 - POUR);
			const tail = runFrom(nid);
			trim(tail, Infinity);
			for (const m of [...runs.flat(), ...tail]) taken.add(m.node.id);
			blocks.push({ kind: 'run', runs, merge: target, tail: tail.slice(1) });
		}

		for (const n of members) {
			const nid = n.id;
			if (taken.has(nid)) continue;
			const fund = groupOf.get(nid);
			const group = fund && { id: `${fund.id}@${id}`, label: fund.label };
			if (group) {
				let block = groupBlocks.get(group.id);
				if (!block) {
					block = { kind: 'group', group, members: [] };
					groupBlocks.set(group.id, block);
					blocks.push(block);
				}
				block.members.push(placed.get(nid)!);
				taken.add(nid);
				continue;
			}
			// A run is packed from its head; its later bars come along.
			const isHead = !(predecessorsOf.get(nid) ?? []).some((p) => next(p) === nid);
			if (!isHead) continue;
			const run = runFrom(nid);
			trim(run, Infinity);
			for (const m of run) taken.add(m.node.id);
			blocks.push({ kind: 'run', runs: [run], merge: null, tail: [] });
		}

		const blockStart = (b: Block) =>
			b.kind === 'group'
				? Math.min(...b.members.map((m) => m.x0))
				: Math.min(...b.runs.map((r) => r[0].x0));
		const blockWeight = (b: Block) =>
			b.kind === 'group' ? 0 : b.runs[0][0].node.linkDegree;
		blocks.sort((a, b) => blockStart(a) - blockStart(b) || blockWeight(b) - blockWeight(a));

		const count = members.length;
		let height: number;
		const bands: TimelineBand[] = [];

		if (isCollapsed) {
			height = STRIP;
			const y = cursor + STRIP / 2;
			for (const b of blocks) {
				const all =
					b.kind === 'group'
						? b.members
						: [...b.runs.flat(), ...(b.merge ? [b.merge] : []), ...b.tail];
				for (const m of all) {
					const mark = { ...m, key: keyOf(m.node.id), lane, y, named: false, flip: false, clipped: false, child: false };
					marks.push(mark);
					anchor(m.node.id, { id: keyOf(m.node.id), kind: m.kind, x0: m.x0, x1: m.x1, y, lane });
				}
			}
		} else {
			/**
			 * First fit, from `top` down: a row is free from where its last mark
			 * and name end; a block of several rows needs them free side by side.
			 * Hands back where the last row ends.
			 */
			const pack = (list: Block[], top: number) => {
				const rowEnds: number[] = [];
				const rowHeights: number[] = [];
				const fits = (row: number, rows: number, start: number) => {
					for (let r = row; r < row + rows; r++) if ((rowEnds[r] ?? -Infinity) + GAP > start) return false;
					return true;
				};
				const claim = (start: number, rows: number, pitch: number[]) => {
					let row = 0;
					while (!fits(row, rows, start)) row++;
					for (let r = 0; r < rows; r++) {
						if (rowEnds[row + r] === undefined) {
							rowEnds[row + r] = -Infinity;
							rowHeights[row + r] = pitch[r];
						}
					}
					return row;
				};
				type Pending = { row: number; m: Placed; flip: boolean; clipped: boolean; child: boolean };
				const pending: Pending[] = [];
				const pendingGroups: { row: number; group: TimelineGroup }[] = [];
				const flipped = (m: Placed) => m.kind === 'event' && reach(m) > width;

				for (const b of list) {
					if (b.kind === 'group') {
						const x0 = Math.min(...b.members.map((m) => m.x0)) - INDENT;
						const x1 = Math.max(...b.members.map((m) => m.x1));
						const open = openGroups.has(b.group.id);
						const label = b.group.label;
						const headReach = Math.max(x1, x0 + TICK + 4 + nameWidth(label) + 80);
						const sorted = [...b.members].sort((a, c) => a.x0 - c.x0 || a.node.name.localeCompare(c.node.name));
						const rows = open ? 1 + sorted.length : 1;
						const row = claim(x0, rows, [ROW, ...sorted.map(() => CHILD_ROW)]);
						rowEnds[row] = headReach;
						const group: TimelineGroup = {
							id: b.group.id,
							label,
							count: sorted.length,
							open,
							x0,
							x1,
							y: 0,
							lane,
							named: true,
							memberIds: sorted.map((m) => m.node.id)
						};
						pendingGroups.push({ row, group });
						sorted.forEach((m, i) => {
							if (open) {
								rowEnds[row + 1 + i] = Math.max(x1, reach(m));
								pending.push({ row: row + 1 + i, m, flip: false, clipped: false, child: true });
							} else {
								foldedInto.set(m.node.id, [...(foldedInto.get(m.node.id) ?? []), group.id]);
							}
						});
						continue;
					}

					const rows = b.runs.length;
					// A name drawn to the left of its dot needs that room free too.
					const lead = (m: Placed) => (flipped(m) ? m.x0 - 8 - nameWidth(m.node.name) : m.x0);
					const start = Math.min(...b.runs.map((r) => lead(r[0])));
					const row = claim(start, rows, b.runs.map(() => ROW));
					b.runs.forEach((run, i) => {
						run.forEach((m, j) => {
							const last = j === run.length - 1;
							const clipped = !last || (b.merge !== null && last);
							pending.push({ row: row + i, m, flip: flipped(m), clipped, child: false });
							rowEnds[row + i] = Math.max(rowEnds[row + i], clipped ? m.x1 : reach(m));
						});
						// Nothing else lands where the merged bars pour into their successor.
						if (b.merge) rowEnds[row + i] = Math.max(rowEnds[row + i], b.merge.x0);
					});
					if (b.merge) {
						const tail = [b.merge, ...b.tail];
						tail.forEach((m, j) => {
							const last = j === tail.length - 1;
							pending.push({ row, m, flip: false, clipped: !last, child: false });
							rowEnds[row] = Math.max(rowEnds[row], last ? reach(m) : m.x1);
						});
					}
				}

				const rowY: number[] = [];
				let y = top;
				for (let r = 0; r < rowEnds.length; r++) {
					rowY[r] = y + rowHeights[r] / 2;
					y += rowHeights[r];
				}
				for (const p of pending) {
					const mark: TimelineMark = {
						...p.m,
						key: keyOf(p.m.node.id),
						lane,
						y: rowY[p.row],
						named: true,
						flip: p.flip,
						clipped: p.clipped,
						child: p.child
					};
					marks.push(mark);
					anchor(mark.node.id, { id: mark.key, kind: mark.kind, x0: mark.x0, x1: mark.x1, y: mark.y, lane });
				}
				for (const { row, group } of pendingGroups) {
					group.y = rowY[row];
					groups.push(group);
					for (const member of group.memberIds) {
						if (!foldedInto.get(member)?.includes(group.id)) continue;
						anchor(member, { id: group.id, kind: 'span', x0: group.x0, x1: group.x1, y: group.y, lane });
					}
				}
				return y;
			};

			if (spec.bands) {
				// Each band packs on its own, under its name.
				const first = (b: Block) => (b.kind === 'group' ? b.members[0] : b.runs[0][0]).node;
				let y = cursor + LANE_PAD + Math.max(BAND_HEAD, headRoom(id));
				for (const band of spec.bands) {
					const own = blocks.filter((b) => spec.bandOf(first(b)) === band.key);
					const h = Math.max(ROW, pack(own, y) - y);
					bands.push({ key: band.key, label: band.label, color: band.color, y0: y, height: h });
					y += h;
				}
				height = y - cursor + LANE_PAD;
			} else {
				const bottom = pack(blocks, cursor + LANE_PAD);
				height = LANE_PAD * 2 + Math.max(ROW, bottom - cursor - LANE_PAD);
			}
		}

		lanes.push({
			id,
			label: spec.label,
			description: spec.description,
			color: spec.color,
			ink: spec.ink,
			count,
			collapsed: isCollapsed,
			y0: cursor,
			height,
			bands
		});
		cursor += height;
	}

	// The merged bars pour into their successor's.
	const byKey = new Map(marks.map((m) => [m.key, m]));
	for (const target of marks) {
		if (!target.named) continue;
		const lanePrefix = target.key.slice(0, target.key.length - target.node.id.length);
		const sources = (predecessorsOf.get(target.node.id) ?? [])
			.map((id) => byKey.get(`${lanePrefix}${id}`))
			.filter((m): m is TimelineMark => !!m && m.named && m.kind === 'span' && m.lane === target.lane);
		if (sources.length > 1) merges.push({ target, sources });
	}

	const years: YearMark[] = [];
	for (let y = AXIS_START; y <= AXIS_END; y++) years.push({ year: y, x: x(Date.UTC(y, 0, 1)) });

	return {
		marks,
		groups,
		merges,
		lanes,
		eras,
		years,
		anchors,
		foldedInto,
		today,
		width,
		height: cursor,
		x
	};
}

export interface TimelineConnector {
	link: GraphLink;
	a: Anchor;
	b: Anchor;
	xa: number;
	xb: number;
	/** Which of several lines between the same two points this is, from 0. */
	fan: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The closest pair of marks between two entities, preferring two in the same lane. */
function nearest(as: Anchor[] | undefined, bs: Anchor[] | undefined): [Anchor, Anchor] | null {
	let best: [Anchor, Anchor] | null = null;
	let score = Infinity;
	for (const a of as ?? [])
		for (const b of bs ?? []) {
			if (a.id === b.id) continue;
			const s = (a.lane === b.lane ? 0 : 1e6) + Math.abs(a.y - b.y);
			if (s < score) {
				score = s;
				best = [a, b];
			}
		}
	return best;
}

/**
 * A relationship is a moment: it is drawn at the year it starts, pinned to
 * each end's extent. An event is its own moment, so a line to an act always
 * lands on the act. Links to an era are not drawn; the band already says it.
 * Succession is not drawn either: the bars already run on in one row.
 */
export function connectorsFor(layout: TimelineLayout, focusId: string): TimelineConnector[] {
	const out: TimelineConnector[] = [];
	for (const link of drawnLinks) {
		if (link.source !== focusId && link.target !== focusId) continue;
		if (link.type === 'supersedes') continue;
		// An entity in several themes has several marks: join the two nearest, a theme's own first.
		const pair = nearest(layout.anchors.get(link.source), layout.anchors.get(link.target));
		if (!pair) continue;
		const [a, b] = pair;
		const at =
			link.startYear !== null ? layout.x(Date.UTC(link.startYear, 0, 1)) : Math.max(a.x0, b.x0);
		out.push({ link, a, b, xa: clamp(at, a.x0, a.x1), xb: clamp(at, b.x0, b.x1), fan: 0 });
	}
	// Two relationships between the same pair in the same year would draw one
	// on top of the other; each further one bows a little wider.
	const seen = new Map<string, number>();
	for (const c of out) {
		const key = `${c.a.id}>${c.b.id}:${Math.round(c.xa)}:${Math.round(c.xb)}`;
		c.fan = seen.get(key) ?? 0;
		seen.set(key, c.fan + 1);
	}
	return out;
}
