/**
 * A question that must be answered before something that can't be taken back:
 * `await asker.ask({...})` from anywhere in the studio, answered in the one dialog
 * the editor mounts (ConfirmDialog.svelte).
 */

export interface Question {
	title: string;
	description?: string;
	/** The button that goes ahead, named for what it does. */
	action: string;
	destructive?: boolean;
}

class Asker {
	current = $state.raw<(Question & { resolve: (yes: boolean) => void }) | null>(null);

	ask(question: Question) {
		this.current?.resolve(false);
		return new Promise<boolean>((resolve) => (this.current = { ...question, resolve }));
	}

	answer(yes: boolean) {
		this.current?.resolve(yes);
		this.current = null;
	}
}

export const asker = new Asker();
