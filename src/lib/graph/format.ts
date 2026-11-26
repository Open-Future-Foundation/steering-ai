/** Presentation helpers shared by the legend, timeline and detail panel. */

const EUR = new Intl.NumberFormat('en-GB', {
	style: 'currency',
	currency: 'EUR',
	maximumFractionDigits: 0
});

const SHORT = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

/**
 * €1.66bn / €86.1bn / €1,074.3bn / €150m — up to two decimals, so a figure
 * reads as the law sets it (€1.66 billion) and a rounded one never poses as a
 * round figure the law never set.
 */
export function formatEuro(amount: number | null | undefined): string {
	if (amount == null) return '—';
	if (amount >= 1e9) return `€${SHORT.format(amount / 1e9)}bn`;
	if (amount >= 1e6) return `€${SHORT.format(amount / 1e6)}m`;
	return EUR.format(amount);
}

/**
 * A figure with its price base where that is not the usual one: amounts in
 * 2018 prices sit next to current-price ones, and the difference is real
 * money. Current prices stay unmarked to keep labels short.
 */
export function formatAmount(amount: number | null | undefined, priceBase?: string | null): string {
	const text = formatEuro(amount);
	return priceBase && priceBase !== 'current' ? `${text} (${priceBase} prices)` : text;
}

/** "2021–2025", "since 2021", "until 2020", or nothing. */
export function formatYears(start: number | null, end: number | null): string {
	if (start && end) return start === end ? String(start) : `${start}–${end}`;
	if (start) return `since ${start}`;
	if (end) return `until ${end}`;
	return '';
}

const DATE = new Intl.DateTimeFormat('en-GB', {
	day: 'numeric',
	month: 'short',
	year: 'numeric',
	timeZone: 'UTC'
});

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/**
 * A date as precise as it was entered: "2023", "February 2025" or
 * "14 Feb 2025". A year alone is never shown as 1 January.
 */
export function formatDate(iso: string | null | undefined): string {
	if (!iso) return '—';
	if (/^\d{4}$/.test(iso)) return iso;
	const month = /^\d{4}-\d{2}$/.test(iso);
	const date = new Date(`${month ? `${iso}-01` : iso}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return iso;
	return (month ? MONTH : DATE).format(date);
}

/** What the founding date means for each kind of policy milestone. */
const MILESTONE_DATE: Record<string, string> = {
	Regulation: 'Adopted',
	Decision: 'Adopted',
	'Communication or strategy': 'Adopted',
	'Conclusions or declaration': 'Adopted',
	Report: 'Published',
	Agreement: 'Signed',
	Announcement: 'Announced'
};

/**
 * The name the panel gives `date_established`, by what the entity is: a law
 * is adopted, a report published, a company founded, an initiative
 * launched, a programme or body set up.
 */
export function establishedLabel(category: string, type: string | null): string {
	if (category === 'legal') return MILESTONE_DATE[type ?? ''] ?? 'Date';
	if (type === 'Investor' || type?.startsWith('Private actor')) return 'Founded';
	if (type === 'Initiative or label') return 'Launched';
	return 'Set up';
}

export const STATUS_LABEL: Record<string, string> = {
	active: 'Active',
	proposed: 'Proposed',
	superseded: 'Superseded',
	ended: 'Ended'
};

/** The Status filter's options: superseded and ended share one, as they share a look. */
export const STANDING_LABEL: Record<string, string> = {
	active: 'Active',
	proposed: 'Proposed',
	past: 'No longer active'
};

export const BUDGET_KIND_LABEL: Record<string, string> = {
	committed: 'Committed',
	announced: 'Announced'
};

type Segment = { text: string; href?: string };

const LINK = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|(https?:\/\/[^\s)]*[^\s).,;:])/g;

/** Prose from the workbook as text and links: `[label](url)` or a bare URL. */
export function linkify(text: string): Segment[] {
	const out: Segment[] = [];
	let last = 0;
	for (const m of text.matchAll(LINK)) {
		if (m.index > last) out.push({ text: text.slice(last, m.index) });
		out.push(m[1] ? { text: m[1], href: m[2] } : { text: m[3], href: m[3] });
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push({ text: text.slice(last) });
	return out;
}
