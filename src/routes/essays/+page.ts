import { redirect } from '@sveltejs/kit';
import { ESSAYS_LIVE, publishedEssays } from '$lib/content';
import type { PageLoad } from './$types';

export const prerender = true;

export const load: PageLoad = () => {
	if (!ESSAYS_LIVE) redirect(307, '/');
	return { essays: publishedEssays() };
};
