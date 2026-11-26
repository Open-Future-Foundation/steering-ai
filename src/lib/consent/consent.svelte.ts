import { browser } from '$app/environment';

/**
 * What a visitor has said about analytics cookies, remembered in this
 * browser. One category is enough for now: Google Analytics, when it comes.
 * Nothing is set, and nothing loads, until the answer is yes.
 */
type Decision = 'granted' | 'denied';
type Status = Decision | 'undecided';

const KEY = 'observatory:consent';
/** Bump when what consent covers changes, so that everyone is asked again. */
const VERSION = 1;

function read(): Status {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
		if (saved?.v === VERSION) return saved.analytics ? 'granted' : 'denied';
	} catch {
		// Storage is unavailable or holds something else: ask.
	}
	return 'undecided';
}

function write(decision: Decision) {
	try {
		localStorage.setItem(KEY, JSON.stringify({ v: VERSION, analytics: decision === 'granted' }));
	} catch {
		// Remembered for this visit only.
	}
}

class Consent {
	/** Read once at load. The prerendered page has no visitor to ask. */
	private status = $state<Status>(browser ? read() : 'undecided');

	readonly analytics = $derived(this.status === 'granted');
	/**
	 * Set while something else holds the screen (the map's guided tour), so
	 * the question waits for it rather than crowding in beside it.
	 */
	held = $state(false);
	/** The banner is showing: only in the browser, so the prerendered page never flashes it. */
	readonly open = $derived(browser && this.status === 'undecided' && !this.held);

	grant() {
		this.decide('granted');
	}

	deny() {
		this.decide('denied');
	}

	/** Ask again. Analytics pauses until the new answer; the saved one still stands for the next visit. */
	reset() {
		this.status = 'undecided';
	}

	private decide(decision: Decision) {
		this.status = decision;
		write(decision);
	}
}

export const consent = new Consent();
