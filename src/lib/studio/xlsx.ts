/**
 * The workbook in and out of .xlsx, so it can round-trip through Google Sheets
 * (File → Download → .xlsx, and File → Import → Replace spreadsheet).
 */

import * as XLSX from 'xlsx';
import type { Row, Workbook } from '../graph/build';

const SHEETS = ['entities', 'budget_facts', 'relationships'] as const;

/** Every cell as the text a person typed: dates as ISO, numbers without formatting. */
function sheetRows(sheet: XLSX.WorkSheet | undefined): string[][] {
	if (!sheet?.['!ref']) return [];
	const range = XLSX.utils.decode_range(sheet['!ref']);
	const rows: string[][] = [];
	for (let r = range.s.r; r <= range.e.r; r++) {
		const row: string[] = [];
		for (let c = range.s.c; c <= range.e.c; c++) {
			const cell = sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
			if (cell?.v == null) row.push('');
			else if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
				row.push(XLSX.SSF.format('yyyy-mm-dd', cell.v));
			} else row.push(String(cell.v));
		}
		rows.push(row);
	}
	// Sheets pads its export to the grid size; drop the blank tail.
	while (rows.length && rows.at(-1)!.every((cell) => !cell)) rows.pop();
	return rows;
}

function records(rows: string[][]): { columns: string[]; rows: Row[] } {
	const [header = [], ...body] = rows;
	const columns = header.map((h) => h.trim());
	const out = body
		.map((cells) => {
			const row: Row = {};
			columns.forEach((key, i) => {
				const value = cells[i]?.trim();
				if (key && value) row[key] = value;
			});
			return row;
		})
		.filter((row) => Object.keys(row).length);
	return { columns: columns.filter(Boolean), rows: out };
}

export function readXlsx(data: ArrayBuffer | Uint8Array, source: string): Workbook {
	const wb = XLSX.read(data, { type: 'array' });
	const missing = SHEETS.filter((name) => !wb.Sheets[name]);
	if (missing.length) throw new Error(`The workbook has no ${missing.join(', ')} sheet`);
	const [entities, facts, rels] = SHEETS.map((name) => records(sheetRows(wb.Sheets[name])));
	return {
		source,
		asOf: new Date().toISOString().slice(0, 10),
		columns: {
			entities: entities.columns,
			budget_facts: facts.columns,
			relationships: rels.columns
		},
		entities: entities.rows,
		budget_facts: facts.rows,
		relationships: rels.rows
	};
}

/** Plain numbers go back as numbers, so the Sheet can sum and sort them. */
const cell = (value: string | undefined) =>
	value && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(value) ? Number(value) : (value ?? '');

export function writeXlsx(book: Workbook): ArrayBuffer {
	// The *_name columns are labels for people reading the Sheet; refresh them
	// from the ids so they can never drift from what the map draws.
	const name = new Map(book.entities.map((e) => [e.id, e.name ?? '']));
	const label = {
		entities: (r: Row) => r,
		budget_facts: (r: Row) => ({ ...r, entity_name: name.get(r.entity_id) ?? '' }),
		relationships: (r: Row) => ({
			...r,
			source_name: name.get(r.source_entity_id) ?? '',
			target_name: name.get(r.target_entity_id) ?? ''
		})
	};

	// Only the three data sheets go out; a README sheet in an imported copy is left behind.
	const wb = XLSX.utils.book_new();
	for (const sheet of SHEETS) {
		const rows = book[sheet].map(label[sheet]);
		const columns = [...book.columns[sheet]];
		for (const row of rows)
			for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);
		const aoa = [columns, ...rows.map((row) => columns.map((key) => cell(row[key])))];
		XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), sheet);
	}
	return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
}
