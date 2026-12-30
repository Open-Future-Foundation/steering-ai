/**
 * The editorial content that Sveltia CMS writes to src/lib/content/: the
 * essays, one JSON file each, and the About page. Everything is
 * read at build time through Vite's glob imports, so a page is a function of
 * its file. Image fields hold the repository path the CMS stores (its
 * `public_folder`); `imageUrl` turns that into the bundled asset.
 */
import { marked } from 'marked';
import { dev } from '$app/environment';
import { resolve } from '$app/paths';
import homeFile from './home.json';

/** One block of an essay's body, in the order the editor arranged them. */
export type Block =
	| { type: 'text'; body: string }
	| { type: 'quote'; text: string; attribution?: string }
	| { type: 'figures'; items: Figure[] }
	| { type: 'image'; image?: string; description?: string; caption?: string; size?: ImageSize }
	| { type: 'chart'; image?: string; description?: string; title?: string; text?: string }
	| ({ type: 'gigafactories' } & GigafactoriesStory)
	| ({ type: 'timeline' } & TimelineStory);

/** The gigafactories scroll story: its steps in order, and the names of the open factory's three rooms. */
export type GigafactoriesStory = { steps?: GigafactoriesStep[]; rooms?: string[] };
/** The picture pinned behind a card. */
export type GigafactoriesView = 'dots' | 'skyline' | 'windows' | 'rooms' | 'closed';
export type GigafactoriesStep =
	| { type: 'card'; view?: GigafactoriesView; text: string }
	| { type: 'video'; video?: string; captions?: string; name?: string; caption?: string }
	| ({ type: 'funding'; view?: GigafactoriesView; text: string } & Funding);
/** Amounts in billions of euros; `secured` is the part of the public money already committed. */
export type Funding = {
	public?: { label?: string; note?: string; amount?: number; secured?: number };
	private?: { label?: string; note?: string; amount?: number };
};

/** The timeline scroll story: its steps in order, the two timelines, and what their colours mean. */
export type TimelineStory = {
	steps?: TimelineStep[];
	timelines?: Timeline[];
	legend?: { title?: string; industry?: string; eu?: string };
};
/** The background alone; the first timeline; that one small, to make room; the second under it; both small. */
export type TimelineView = 'dots' | 'first' | 'next' | 'second' | 'both';
/** A step without text shows no card, only the timelines. */
export type TimelineStep = { view?: TimelineView; text?: string };
export type Timeline = { label?: string; events?: TimelineEvent[] };
/** Only the month of the date is shown. */
export type TimelineEvent = { date: string; by: 'industry' | 'eu'; text?: string };

export type ImageSize = 'column' | 'wide' | 'small';
export type Figure = { value: string; label: string; image?: string };
export type Reference = { title: string; description?: string; link?: string; link_label?: string };
export type Cover = { image?: string; description?: string; caption?: string };

export type Essay = {
	slug: string;
	title: string;
	published: boolean;
	date: string;
	author: string;
	number?: number;
	theme?: string;
	tags: string[];
	teaser: string;
	cover: Cover;
	/** Markdown: bold marks the words shown in black. */
	intro: string;
	blocks: Block[];
	references: Reference[];
};

export type Page = {
	slug: string;
	title: string;
	date?: string;
	body: string;
	/** How the data were put together. Edited with the About page, shown under Methodology on the Explore rail. */
	methodology?: { heading: string; body: string };
};

type Raw = Record<string, unknown>;

const essayFiles = import.meta.glob<Raw>('/src/lib/content/essays/*.json', {
	eager: true,
	import: 'default'
});
const imageFiles = import.meta.glob<string>('/src/lib/assets/images/**/*', {
	eager: true,
	query: '?url',
	import: 'default'
});

const slugOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.json$/, '');
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Shapes an entry as the CMS saved it, filling in what an older or hand-written file may lack. */
export function normalizeEssay(slug: string, raw: Raw): Essay {
	const cover = (raw.cover ?? {}) as Cover;
	return {
		slug,
		title: text(raw.title),
		published: raw.published === true,
		date: text(raw.date),
		author: text(raw.author),
		number: typeof raw.number === 'number' ? raw.number : undefined,
		theme: text(raw.theme) || undefined,
		tags: list<string>(raw.tags).filter(Boolean),
		teaser: text(raw.teaser),
		cover: { image: text(cover.image), description: text(cover.description), caption: text(cover.caption) },
		intro: text(raw.intro),
		blocks: list<Block>(raw.blocks).filter((b) => b && typeof b.type === 'string'),
		references: list<Reference>(raw.references).filter((r) => r && r.title)
	};
}

export function normalizePage(slug: string, raw: Raw): Page {
	const method = (raw.methodology ?? {}) as Raw;
	const methodology = text(method.body)
		? { heading: text(method.heading) || 'Methodology', body: text(method.body) }
		: undefined;
	return {
		slug,
		title: text(raw.title),
		date: text(raw.date) || undefined,
		body: text(raw.body),
		methodology
	};
}

export type Home = typeof homeFile;

/** A link as the CMS stores it. `#section` points into the home page, so it is spelled out to work from any page. */
export const linkHref = (link: string) => (link.startsWith('#') ? `${resolve('/')}${link}` : link);

const byDateDesc = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);

/** Every essay, newest first, drafts included; the lists on the site filter on `published`. */
export function essays(): Essay[] {
	return Object.entries(essayFiles)
		.map(([path, raw]) => normalizeEssay(slugOf(path), raw))
		.sort(byDateDesc);
}

export const essay = (slug: string) => essays().find((e) => e.slug === slug);

/**
 * Whether the essays are open to readers. Until the first one is ready they
 * are hidden: no Essays link in the menu, no essay pages built, and /essays
 * leads home. The dev server always shows them, so they can be worked on, and
 * so does the Netlify preview, which is built with VITE_SHOW_ESSAYS=true.
 * Set it to true to bring them all back on the live site.
 */
export const ESSAYS_LIVE = dev || import.meta.env.VITE_SHOW_ESSAYS === 'true';

/** The essays readers can see listed, newest first: on the homepage and at /essays. */
export const publishedEssays = () => essays().filter((e) => e.published);

/** The published essays to read next: the newest ones other than the current. */
export function moreEssays(current: Essay): Essay[] {
	return essays()
		.filter((e) => e.published && e.slug !== current.slug)
		.slice(0, 2);
}

const aboutFile = import.meta.glob<Raw>('/src/lib/content/about.json', { eager: true, import: 'default' });

/** The About page: title, an optional effective date, and sectioned text. */
export const about = (): Page => normalizePage('about', Object.values(aboutFile)[0] ?? {});

/** The URL an image field resolves to: a bundled asset, or an address the CMS preview handed over as is. */
export function imageUrl(path?: string): string | undefined {
	if (!path) return undefined;
	if (/^(blob:|data:|https?:)/.test(path)) return path;
	return imageFiles[path] ?? path;
}

/**
 * The CMS's rich text as HTML. Single line breaks become <br>, as in the
 * CMS's own preview. The Markdown comes from the repository's own editors,
 * so it is trusted and not sanitised.
 */
export function renderMarkdown(markdown?: string): string {
	if (!markdown) return '';
	return marked.parse(markdown, { breaks: true, async: false }) as string;
}

/** One line of rich text, such as the footer note, without a wrapping paragraph. */
export const renderInline = (markdown?: string) =>
	markdown ? (marked.parseInline(markdown, { async: false }) as string) : '';

const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);

/** "October 2026", for an essay's byline. */
export function formatMonth(iso: string): string {
	return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(iso));
}

/** "13 October 2026", for a page's effective date. */
export function formatDate(iso: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(utc(iso));
}

/** The grey line above an essay's title: "Essay 02 · Funding flows", or whichever half is filled in. */
export function kicker(essay: Pick<Essay, 'number' | 'theme'>): string | undefined {
	const parts = [
		essay.number !== undefined && `Essay ${String(essay.number).padStart(2, '0')}`,
		essay.theme
	].filter(Boolean);
	return parts.length ? parts.join(' · ') : undefined;
}

/** Minutes to read the essay at 200 words a minute, never less than one. */
export function readingTime(essay: Essay): number {
	const words = [
		essay.intro,
		...essay.blocks.map((b) => {
			if (b.type === 'text') return b.body;
			if (b.type === 'quote') return b.text;
			if (b.type === 'gigafactories') return (b.steps ?? []).map((s) => ('text' in s ? s.text : '')).join(' ');
			if (b.type === 'timeline')
				return [...(b.steps ?? []), ...(b.timelines ?? []).flatMap((t) => t.events ?? [])].map((s) => s?.text ?? '').join(' ');
			return '';
		})
	]
		.join(' ')
		.split(/\s+/)
		.filter(Boolean).length;
	return Math.max(1, Math.round(words / 200));
}
