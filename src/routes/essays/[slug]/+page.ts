import { error, redirect } from '@sveltejs/kit';
import { ESSAYS_LIVE, essay, essays, moreEssays } from '$lib/content';
import type { EntryGenerator, PageLoad } from './$types';

export const prerender = true;

// Every essay is built, drafts included, so one can be checked at its address before it is
// published.
export const entries: EntryGenerator = () => essays().map(({ slug }) => ({ slug }));

export const load: PageLoad = ({ params }) => {
	if (!ESSAYS_LIVE) redirect(307, '/');
	const current = essay(params.slug);
	if (!current) error(404, 'Essay not found');
	return { essay: current, more: moreEssays(current) };
};
