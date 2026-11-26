/**
 * The homepage's news: the newest entries from Open Future's Steering AI
 * page, read while the site is built (every deploy, a CMS edit included).
 * Each entry keeps only its kind (Publication, Opinion…), not the topic
 * tags the site adds after it (#Digital Commons), and takes its authors from
 * its own page. If the site cannot be reached, the build carries on with no
 * news and says so in the log, rather than failing a deploy.
 */

import { NEWS_SOURCE, type NewsItem } from '$lib/content/news';

const HOW_MANY = 4;
const TIMEOUT_MS = 10_000;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decode(text: string): string {
	return text
		.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
		.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
		.replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}
const plain = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** A teaser of about two lines, cut at a word. */
function shorten(text: string, max = 240): string {
	if (text.length <= max) return text;
	const cut = text.slice(0, max);
	return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:.]$/, '')}…`;
}

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

async function get(url: string): Promise<string> {
	const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
	if (!response.ok) throw new Error(`${url}: ${response.status}`);
	return response.text();
}

/** The entries on the listing, newest first, without authors. */
function readListing(html: string): Omit<NewsItem, 'authors'>[] {
	const start = html.indexOf('tag_header text-2xl');
	if (start < 0) return [];
	// Entries are parted by an empty spacer row.
	const chunks = html.slice(start).split(/<div class="col-span-12 h-6 lg:h-9[^"]*">/);
	const items: Omit<NewsItem, 'authors'>[] = [];
	for (const chunk of chunks) {
		const date = chunk.match(/id="(\d{4}-\d{2}-\d{2})"[^>]*>([^<]+)</);
		const heading =
			chunk.match(/font-chaney text-xl[^"]*"><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/) ??
			chunk.match(/font-chaney mb-4 text-lg"[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
		if (!date || !heading) continue;
		const badge = chunk.match(/absolute bg-black font-chaney[^"]*">([\s\S]*?)<\/div>/);
		const teaser =
			chunk.match(/<div class="hidden lg:block mt-5">([\s\S]*?)<\/div>/)?.[1] ??
			chunk.match(/<p>([\s\S]*?)<\/p>/)?.[1] ??
			'';
		items.push({
			title: plain(heading[2]),
			url: heading[1],
			kind: badge ? capitalise(plain(badge[1])) : 'Note',
			date: date[1],
			dateLabel: plain(date[2]),
			teaser: shorten(plain(teaser))
		});
	}
	return items;
}

function readAuthors(html: string): string[] {
	const block = html.match(/<div class="authors[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/)?.[0] ?? '';
	return [...block.matchAll(/<div class="font-chaney text-black[^"]*">([^<]+)<\/div>/g)].map((m) =>
		plain(m[1])
	);
}

export async function loadNews(): Promise<NewsItem[]> {
	try {
		const items = readListing(await get(NEWS_SOURCE)).slice(0, HOW_MANY);
		return await Promise.all(
			items.map(async (item) => {
				try {
					return { ...item, authors: readAuthors(await get(item.url)) };
				} catch {
					return { ...item, authors: [] };
				}
			})
		);
	} catch (error) {
		console.warn(`News: could not read ${NEWS_SOURCE}; the homepage is built without it.`, error);
		return [];
	}
}
