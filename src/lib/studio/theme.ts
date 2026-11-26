/**
 * Light or dark, as the CMS is: its own setting when the editor has chosen
 * one there, and otherwise the computer's. The setting is the CMS's, read
 * from where it keeps it in this browser.
 */

const PREFS_KEY = 'sveltia-cms.prefs';

function cmsTheme(): 'light' | 'dark' {
	let chosen: unknown;
	try {
		chosen = JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null')?.theme;
	} catch {
		// Anything unreadable there means no choice was made.
	}
	if (chosen === 'light' || chosen === 'dark') return chosen;
	return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Dress the page as the CMS for as long as the studio is open; returns the undo. */
export function wearCmsTheme() {
	const root = document.documentElement;
	const apply = () => root.classList.toggle('dark', cmsTheme() === 'dark');
	const onStorage = (event: StorageEvent) => event.key === PREFS_KEY && apply();
	const system = matchMedia('(prefers-color-scheme: dark)');
	root.classList.add('studio');
	apply();
	system.addEventListener('change', apply);
	addEventListener('storage', onStorage);
	return () => {
		system.removeEventListener('change', apply);
		removeEventListener('storage', onStorage);
		root.classList.remove('studio', 'dark');
	};
}
