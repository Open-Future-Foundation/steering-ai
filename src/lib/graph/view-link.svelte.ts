import { onMount, tick } from 'svelte';
import { replaceState } from '$app/navigation';
import type { GraphState } from './graph-view.svelte.js';

/**
 * Keep the address in step with the view, so any view can be linked to and
 * reloading keeps it: ?focus=investeu opens InvestEU with its panel open,
 * ?category=capital&money=committed restores those filters, and closing the
 * panel takes the focus back out of the address.
 *
 * The page is prerendered, so the address is read once, in the browser,
 * before the map first frames itself; from then on every change is written
 * back without adding to the history. Call during component setup.
 */
export function linkViewToUrl(view: GraphState, { years = false } = {}) {
	let ready = $state(false);

	onMount(async () => {
		view.fromParams(new URLSearchParams(location.search), { years });
		// The router is not ready to take an address until the page has mounted.
		await tick();
		ready = true;
	});

	$effect(() => {
		if (!ready) return;
		const url = new URL(location.href);
		view.toParams(url.searchParams, { years });
		if (url.href !== location.href) replaceState(url, {});
	});
}

/** Put the current view's address on the clipboard; false when the browser refuses. */
export async function copyViewLink(): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(location.href);
		return true;
	} catch {
		return false;
	}
}

const PANEL_KEY = 'observatory:panel-width';

/** The panel width this reader last dragged to, if any; storage can be unavailable. */
export function storedPanelWidth(): number | null {
	try {
		const value = Number(localStorage.getItem(PANEL_KEY));
		return Number.isFinite(value) && value > 0 ? value : null;
	} catch {
		return null;
	}
}

export function storePanelWidth(width: number) {
	try {
		localStorage.setItem(PANEL_KEY, String(Math.round(width)));
	} catch {
		// Remembered for this visit only.
	}
}
