/**
 * The bridge to Google Analytics: Consent Mode v2 commands, queued on the
 * dataLayer. gtag.js reads the queue whenever it loads, so this works before
 * GA exists and needs no measurement ID.
 *
 * To switch GA on, load `https://www.googletagmanager.com/gtag/js?id=G-…` in
 * app.html; the default below keeps every cookie off until the visitor agrees.
 */
declare global {
	interface Window {
		dataLayer?: unknown[];
	}
}

function gtag(..._: unknown[]): void;
function gtag() {
	// gtag.js recognises a command by its Arguments object, not by an array.
	// eslint-disable-next-line prefer-rest-params
	(window.dataLayer ??= []).push(arguments);
}

let defaulted = false;

/** Tells GA whether analytics cookies may be set. Advertising stays denied. */
export function syncAnalyticsConsent(granted: boolean) {
	if (!defaulted) {
		gtag('consent', 'default', {
			ad_storage: 'denied',
			ad_user_data: 'denied',
			ad_personalization: 'denied',
			analytics_storage: 'denied'
		});
		defaulted = true;
	}
	gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' });
}
