import { loadNews } from '$lib/server/news';

export const prerender = true;

/** The news is read while the site is built; see `loadNews`. */
export async function load() {
	return { news: await loadNews() };
}
