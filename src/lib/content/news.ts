/** The homepage's news, as read from Open Future's site (see `loadNews` in $lib/server/news). */

export const NEWS_SOURCE = 'https://openfuture.eu/our-work/steering-ai-investment/';

export interface NewsItem {
	title: string;
	url: string;
	/** What the entry is: Publication, Opinion, Note… */
	kind: string;
	/** ISO date, for ordering and for <time>. */
	date: string;
	/** The date as the site writes it: "June 23, 2026". */
	dateLabel: string;
	authors: string[];
	teaser: string;
}
