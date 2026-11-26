import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter(),
		prerender: {
			// The site's own address, for the full links that link previews need (ShareMeta).
			...(process.env.SITE_URL ? { origin: process.env.SITE_URL } : {}),
			// Editors change pages in the CMS: a link to a section since removed
			// is worth a warning in the build log, not a failed deploy.
			handleMissingId: 'warn'
		}
	}
};

export default config;
