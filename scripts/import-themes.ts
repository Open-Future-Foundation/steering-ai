/**
 * Pull the timeline's themes into the repo as src/lib/data/themes.json, which
 * the timeline's "By theme" view reads.
 *
 *     npm run themes -- path/to/timeline-themes.xlsx
 *
 * Reads two sheets of the themes workbook: "Themes" (Theme, Description) and
 * "Entities" (ID, Main theme, Other themes, the other themes split by ";").
 * The "Entity themes" sheet is not read: the date an entity enters each
 * theme is worked out from the relationships on the site, so it stays right
 * as the data changes.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import * as XLSX from 'xlsx';
import { buildGraph } from '../src/lib/graph/build.ts';

const OUT = new URL('../src/lib/data/themes.json', import.meta.url);
const WORKBOOK = new URL('../src/lib/data/workbook.json', import.meta.url);
const arg = process.argv[2];
if (!arg) {
	console.error('Usage: npm run themes -- <timeline-themes.xlsx>');
	process.exit(1);
}

const book = XLSX.read(await readFile(arg));
const sheet = (name: string) => {
	const found = book.Sheets[name];
	if (!found) throw new Error(`The workbook has no "${name}" sheet.`);
	return XLSX.utils.sheet_to_json<Record<string, unknown>>(found, { defval: '' });
};
const text = (value: unknown) => String(value ?? '').trim();

const themes = sheet('Themes')
	.map((row) => ({ name: text(row['Theme']), description: text(row['Description']) }))
	.filter((t) => t.name);
const names = new Set(themes.map((t) => t.name));

const entities: Record<string, { main: string | null; other: string[] }> = {};
const unknown = new Set<string>();
for (const row of sheet('Entities')) {
	const id = text(row['ID']);
	if (!id) continue;
	const main = text(row['Main theme']) || null;
	const other = text(row['Other themes'])
		.split(';')
		.map((t) => t.trim())
		.filter((t) => t && t !== main);
	for (const t of [main, ...other]) if (t && !names.has(t)) unknown.add(t);
	if (main || other.length) entities[id] = { main, other };
}
if (unknown.size) throw new Error(`Themes not on the Themes sheet: ${[...unknown].join(', ')}`);

await writeFile(
	OUT,
	JSON.stringify({ source: basename(arg), themes, entities }, null, '\t') + '\n'
);
console.log(
	`wrote src/lib/data/themes.json — ${themes.length} themes, ${Object.keys(entities).length} entities with a theme`
);

// What the site has that the themes do not name, so it can be given a theme.
const graph = buildGraph(JSON.parse(await readFile(WORKBOOK, 'utf8')));
const unthemed = graph.nodes.filter((n) => !entities[n.id] && !n.era);
if (unthemed.length) {
	console.log(`\n${unthemed.length} entities on the site have no theme, so the theme view leaves them out:`);
	for (const n of unthemed) console.log(`  ${n.id.padEnd(6)} ${n.name}`);
}
const gone = Object.keys(entities).filter((id) => !graph.nodes.some((n) => n.id === id));
if (gone.length) console.log(`\nIn the themes but not on the site: ${gone.join(', ')}`);
