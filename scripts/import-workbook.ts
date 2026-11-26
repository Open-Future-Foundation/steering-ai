/**
 * Pull the workbook into the repo as src/lib/data/workbook.json, which the
 * site builds its graph from.
 *
 *     npm run data -- path/to/workbook.xlsx
 *     npm run data -- <google sheet id or url>   (the Sheet must be shared by link)
 */

import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { buildGraph, probablyNeedsEnd, upgradeWorkbook } from '../src/lib/graph/build.ts';
import { readXlsx } from '../src/lib/studio/xlsx.ts';

const OUT = new URL('../src/lib/data/workbook.json', import.meta.url);
const arg = process.argv[2];
if (!arg) {
	console.error('Usage: npm run data -- <workbook.xlsx | google sheet id or url>');
	process.exit(1);
}

let data: Uint8Array;
let source: string;
if (arg.endsWith('.xlsx')) {
	data = await readFile(arg);
	source = basename(arg);
} else {
	const id = arg.match(/\/d\/([\w-]+)/)?.[1] ?? arg;
	const response = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`);
	if (!response.ok)
		throw new Error(`Google Sheets answered ${response.status}; is it shared by link?`);
	data = new Uint8Array(await response.arrayBuffer());
	source = 'Google Sheet';
}

const book = upgradeWorkbook(readXlsx(data, source));
await writeFile(OUT, JSON.stringify(book, null, '\t') + '\n');

const graph = buildGraph(book);
const { nodeCount, linkCount, yearRange } = graph.meta;
console.log(
	`wrote src/lib/data/workbook.json — ${nodeCount} nodes, ${linkCount} links, ${yearRange.join('–')}`
);

const missing = graph.nodes.filter(probablyNeedsEnd);
if (missing.length) {
	console.log(`\n${missing.length} entities probably need a date_end:`);
	for (const n of missing) console.log(`  ${n.id.padEnd(6)} ${n.name}`);
}
