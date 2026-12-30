/**
 * Build the site, push dev, and update the preview on Netlify.
 *
 *     pnpm push:preview
 *
 * Runs on the dev branch only: on any other branch it stops before it builds,
 * pushes or deploys anything. A push to main would publish the live site.
 *
 * Before the first run, link this folder to its Netlify project with
 * `netlify login` and then `netlify sites:create` or `netlify link`.
 */

import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const BRANCH = 'dev';
/** The start of the preview's address: preview--<project>.netlify.app. */
const ALIAS = 'preview';
const LINK = new URL('../.netlify/state.json', import.meta.url);

/** @param {string} command */
const read = (command) => execSync(command, { encoding: 'utf8' }).trim();

/** @param {string} command */
const run = (command) => {
	console.log(`\n> ${command}`);
	try {
		execSync(command, { stdio: 'inherit' });
	} catch {
		stop(`"${command}" failed, so nothing after it was run.`);
	}
};

/**
 * @param {string} message
 * @returns {never}
 */
function stop(message) {
	console.error(`\n${message}`);
	process.exit(1);
}

const branch = read('git branch --show-current');
if (branch !== BRANCH) {
	stop(`Preview not updated: you are on "${branch || 'no branch'}", not "${BRANCH}".`);
}

// The build uses the files on disk, so anything uncommitted would show in the
// preview without being in the push.
if (read('git status --porcelain')) {
	stop('Preview not updated: commit or stash your changes first.');
}

if (!existsSync(LINK) || !JSON.parse(readFileSync(LINK, 'utf8')).siteId) {
	stop('Preview not updated: link this folder to Netlify first, with "netlify link".');
}

// Older versions of the CLI don't have --no-build, and would fail after the push.
if (!read('netlify deploy --help').includes('--no-build')) {
	stop('Preview not updated: update the Netlify CLI with "npm install -g netlify-cli@latest".');
}

// Essays are hidden on the live site until they are ready (ESSAYS_LIVE in
// src/lib/content/index.ts). The preview shows them.
process.env.VITE_SHOW_ESSAYS = 'true';

run('pnpm build');
run(`git push origin ${BRANCH}`);
run(`netlify deploy --no-build --dir=build --alias=${ALIAS}`);
