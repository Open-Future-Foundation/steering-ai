import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vite';

/**
 * Vite's static server does not resolve a folder to its index.html, so the CMS
 * at static/admin/ would 404 under `vite dev` while working on any real host.
 */
const adminIndex: Plugin = {
	name: 'admin-index',
	enforce: 'pre',
	configureServer(server) {
		server.middlewares.use((req, _res, next) => {
			if (req.url === '/admin' || req.url === '/admin/') req.url = '/admin/index.html';
			next();
		});
	}
};

export default defineConfig({
	plugins: [adminIndex, tailwindcss(), sveltekit()]
});
