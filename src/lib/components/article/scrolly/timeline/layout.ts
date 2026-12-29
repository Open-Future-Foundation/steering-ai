import type { Timeline, TimelineEvent, TimelineStep, TimelineView } from '$lib/content';

/**
 * Where everything on the timelines goes, in screen pixels, after the Figma
 * frames ("Timeline Scrolly", frames 24 to 28), which are 1440 by 860. The
 * timelines run across the screen. On a screen that is narrow and tall they
 * run down it instead, and what is above the line there is left of it here.
 *
 * `along` is a distance in the direction of time, `across` one at a right
 * angle to it.
 */
const DESIGN = { width: 1440, height: 860 };
const NARROW = 900;

const monthOf = (date: string) => {
	const [year, month] = date.split('-').map(Number);
	return year * 12 + month - 1;
};

/** The events that can be drawn, those with a date, in the order they happened. */
export const dated = (timeline?: Timeline): TimelineEvent[] =>
	(timeline?.events ?? [])
		.filter((e) => /^\d{4}-\d{2}/.test(e?.date ?? ''))
		.sort((a, b) => a.date.localeCompare(b.date));

/**
 * Time passes in the steps that show a timeline large: a thick line runs along
 * it as the page scrolls, without stopping, from its start to its last event.
 * It gets to the first event while the step's card is on the screen. All of
 * these are in heights of the screen.
 */
const SETS_OFF = 0.1;
const TO_FIRST = 0.4;
const TO_LAST = 1.4;
/** How long the last event stays before the timeline shrinks. */
const REST = 1;
/** When a step's card is about to leave the screen. The name of the timeline that comes next appears then. */
export const LEAVING = 0.75;
/** When the card has left it, which ends a step where no time passes. */
const LEFT = 1.2;

const timePasses = (step?: TimelineStep) => step?.view === 'first' || step?.view === 'second';

export const stepLength = (step: TimelineStep) =>
	timePasses(step) ? SETS_OFF + TO_FIRST + TO_LAST + REST : LEFT;

/** How far the line has got: from 0 to 1 on the way to the first event, from 1 to 2 on the way to the last. */
export const passed = (step: TimelineStep | undefined, scrolled: number) => {
	if (!timePasses(step)) return 0;
	const part = (from: number, length: number) => Math.min(1, Math.max(0, (scrolled - from) / length));
	return part(SETS_OFF, TO_FIRST) + part(SETS_OFF + TO_FIRST, TO_LAST);
};

/** The months all the timelines share: from the first event to two months after the last. */
export function span(timelines: Timeline[]) {
	const months = timelines.flatMap(dated).map((e) => monthOf(e.date));
	const first = months.length ? Math.min(...months) : 0;
	const count = months.length ? Math.max(...months) - first + 3 : 13;
	return { count, index: (event: TimelineEvent) => monthOf(event.date) - first };
}

/** A timeline is large, with its events told, or small, with only their circles. */
export const isLarge = (timeline: number, view: TimelineView) =>
	view !== 'both' && (timeline > 0 || (view !== 'next' && view !== 'second'));

/** The second timeline's line appears a step after its name. */
export const isDrawn = (timeline: number, view: TimelineView) =>
	timeline === 0 ? view !== 'dots' : view === 'second' || view === 'both';

type Layout = {
	/** Whether the timelines run down the screen. */
	down: boolean;
	compact: boolean;
	/** Where every line starts and ends, and where a month is on it. */
	start: number;
	end: number;
	at: (month: number) => number;
	/** The circles' diameters. */
	circle: { large: number; small: number };
	across: (timeline: number, view: TimelineView) => number;
	/** `before` is above the line, or left of it. */
	stem: (timeline: number, before: boolean) => number;
	text: (timeline: number, month: number, before: boolean) => { along: number; across: number; width: number; shift: string };
};

export function layout(width: number, height: number, count: number): Layout {
	const w = width || DESIGN.width;
	const h = height || DESIGN.height;
	const down = w < NARROW && h > w;

	if (down) {
		/** On a small phone everything is drawn smaller, or the texts run into each other. */
		const compact = h < 740;
		const start = 124;
		const first = 150;
		const gap = (h - first - 90) / (count - 1);
		const margin = 16;
		/** From the line to an event's text. */
		const reach = compact ? 32 : 44;
		const small = 44;
		return {
			down,
			start,
			end: h - 90,
			at: (month: number) => first + month * gap,
			compact,
			circle: { large: compact ? 56 : 80, small: compact ? 24 : 32 },
			across: (timeline: number, view: TimelineView) => {
				if (view === 'both') return w * (timeline === 0 ? 0.3 : 0.7);
				if (timeline === 0) return isLarge(0, view) ? w / 2 : small;
				return w * 0.56;
			},
			stem: () => reach - 4,
			/** Late events have less room under them, so their text moves up beside the line. */
			text: (timeline: number, month: number, before: boolean) => {
				const line = timeline === 0 ? w / 2 : w * 0.56;
				const room = before ? line - reach - (timeline === 0 ? margin : small + 26) : w - margin - line - reach;
				const size = Math.min(242, room);
				return {
					along: first + month * gap - 12,
					across: before ? -reach - size : reach,
					width: size,
					shift: `0 ${(-55 * month) / (count - 1)}%`
				};
			}
		};
	}

	const s = w / DESIGN.width;
	/** The drawing gets less tall on a low screen, and no taller on a high one. */
	const v = Math.min(1, Math.max(0.7, h / DESIGN.height));
	const first = 378 * s;
	const gap = (990 * s) / (count - 1);
	const middle = h / 2;
	return {
		down,
		compact: false,
		start: 237 * s,
		end: first + 990 * s,
		at: (month: number) => first + month * gap,
		circle: { large: 160 * v * Math.min(1, Math.max(0.6, s)), small: 60 * v * Math.min(1, Math.max(0.6, s)) },
		across: (timeline: number, view: TimelineView) => {
			if (view === 'both') return middle + (timeline === 0 ? -70 : 70) * v;
			if (timeline === 0) return isLarge(0, view) ? middle : middle - 221 * v;
			return middle + 70 * v;
		},
		stem: (timeline: number, before: boolean) => (before || timeline === 0 ? 211 : 108) * v,
		/** Beside its stem, or under it on the second timeline, and never past the edge of the page. */
		text: (timeline: number, month: number, before: boolean) => {
			const size = Math.min(242, Math.max(165, 242 * s));
			const beside = before ? 24 : timeline === 0 ? 12 : -80;
			return {
				along: Math.min(first + month * gap + beside, w - 72 * s - size),
				across: (before ? -211 : 120) * v,
				width: size,
				shift: '0 0'
			};
		}
	};
}
