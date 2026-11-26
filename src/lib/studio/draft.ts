import workbook from '$lib/data/workbook.json';
import { upgradeWorkbook, type Workbook } from '$lib/graph/build';

/**
 * The workbook this build of the site was made from. It trails the repository
 * by a build, so the studio only falls back on it when working offline.
 */
export const published = workbook as unknown as Workbook;

/** The studio's working copy lives in this browser until it is saved. */
export const DRAFT_KEY = 'open-future:studio-draft';

interface Draft {
	book: Workbook;
	/** The site's data the draft started from: what "changes" count against. */
	base: Workbook;
	/** Which saved copy of the site's data `base` is. Drafts from before saving have none. */
	sha?: string;
}

export function readDraft(): Draft | null {
	try {
		const text = localStorage.getItem(DRAFT_KEY);
		if (!text) return null;
		// A draft saved under older conventions is brought up to date as it is read.
		const draft = JSON.parse(text) as Draft;
		return { ...draft, book: upgradeWorkbook(draft.book), base: upgradeWorkbook(draft.base) };
	} catch {
		return null;
	}
}

export function writeDraft(text: string) {
	try {
		localStorage.setItem(DRAFT_KEY, text);
	} catch {
		// Private windows and full storage: the draft just won't outlive the tab.
	}
}
