/**
 * The dataset in and out of the site's repository, on the CMS's sign-in.
 *
 * The CMS (/admin) keeps the editor's GitHub token in this browser. The studio
 * is on the same address, so it reads that sign-in rather than asking again,
 * and saves the workbook as a commit, which is what rebuilds the site.
 *
 * The token is read where it is used and sent to GitHub only: it is never
 * copied into the draft, a message or an address.
 */

import type { Workbook } from '../graph/build';

/** Where the CMS commits (static/admin/config.yml). Keep the two in step. */
const REPO = 'Open-Future-Foundation/steering-ai';
const BRANCH = 'main';
const PATH = 'src/lib/data/workbook.json';

/** The CMS's own key. It is not a public interface, so anything unexpected in it reads as signed out. */
export const SESSION_KEY = 'sveltia-cms.user';

const API = 'https://api.github.com';

interface Session {
	token: string;
	login: string;
}

/** The workbook as the repository holds it, and the id of that exact file. */
export interface Remote {
	book: Workbook;
	sha: string;
}

export class GitHubError extends Error {
	status: number;
	constructor(status: number) {
		super(MESSAGES[status] ?? `GitHub answered ${status}. Try again in a moment.`);
		this.status = status;
	}
}

const NO_ACCESS =
	"This sign-in can't change the site's data. The token needs read and write access to Contents on the site's repository.";
const MESSAGES: Record<number, string> = {
	0: "Couldn't reach GitHub. Check your connection and try again.",
	401: 'Your sign-in has expired. Sign in to the CMS again.',
	403: NO_ACCESS,
	404: NO_ACCESS,
	409: 'The data changed on the site while you were saving. Try again.'
};

export function readSession(): Session | null {
	try {
		const user = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
		if (user?.backendName !== 'github' || typeof user.token !== 'string' || !user.token) return null;
		return { token: user.token, login: typeof user.login === 'string' ? user.login : '' };
	} catch {
		return null;
	}
}

/**
 * Forget the sign-in in this browser, the way the CMS's own Sign Out leaves
 * it. The studio and the CMS share it, so this signs out of both.
 */
export function signOut() {
	localStorage.setItem(SESSION_KEY, '{}');
}

async function api(path: string, init: RequestInit = {}) {
	const session = readSession();
	if (!session) throw new GitHubError(401);
	let response: Response;
	try {
		response = await fetch(`${API}/repos/${REPO}${path}`, {
			...init,
			// A cached answer would hand back the file as it was before the last save.
			cache: 'no-store',
			headers: {
				Accept: 'application/vnd.github+json',
				'X-GitHub-Api-Version': '2022-11-28',
				...init.headers,
				Authorization: `Bearer ${session.token}`
			}
		});
	} catch {
		throw new GitHubError(0);
	}
	if (!response.ok) throw new GitHubError(response.status);
	return response;
}

/**
 * Whether the signed-in person may write to the repository. A token narrower
 * than its owner can still be refused at the save, which says so then.
 */
export async function canWrite() {
	const repo = await (await api('')).json();
	return repo?.permissions?.push === true;
}

/** The exact text the import script writes, so a save only changes the rows that were edited. */
const serialize = (book: Workbook) => JSON.stringify(book, null, '\t') + '\n';

/** Git's id for a file with these bytes, which is what a save has to quote to replace it. */
async function blobSha(bytes: Uint8Array) {
	const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
	const data = new Uint8Array(header.length + bytes.length);
	data.set(header);
	data.set(bytes, header.length);
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', data));
	return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Base64 of the text as UTF-8; btoa alone breaks on é and €. */
function toBase64(text: string) {
	const bytes = new TextEncoder().encode(text);
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(binary);
}

export async function loadRemote(): Promise<Remote> {
	// The raw file, since the usual answer leaves the contents out once the file passes 1 MB.
	const response = await api(`/contents/${PATH}?ref=${BRANCH}`, {
		headers: { Accept: 'application/vnd.github.raw+json' }
	});
	const bytes = new Uint8Array(await response.arrayBuffer());
	return { book: JSON.parse(new TextDecoder().decode(bytes)), sha: await blobSha(bytes) };
}

/**
 * Commit the workbook in place of the file with this sha. GitHub refuses (409)
 * when the file has changed since, so a save can never bury someone else's.
 */
export async function saveRemote(book: Workbook, sha: string, message: string) {
	const text = serialize(book);
	await api(`/contents/${PATH}`, {
		method: 'PUT',
		body: JSON.stringify({ message, content: toBase64(text), sha, branch: BRANCH })
	});
	return blobSha(new TextEncoder().encode(text));
}
