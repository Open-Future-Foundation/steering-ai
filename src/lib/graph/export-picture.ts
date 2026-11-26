/**
 * A drawing on the page as a file: an SVG that opens on its own (in Figma, a
 * browser, an editor) or a PNG. The map and the timeline style their marks
 * with classes and CSS variables, which a file on its own does not have, so
 * each element's computed style is written onto it, every colour as plain
 * rgb(), and what is not displayed is left out.
 */

/** The presentation properties the map and the timeline set through CSS. */
const PROPERTIES = [
	'fill',
	'fill-opacity',
	'stroke',
	'stroke-width',
	'stroke-opacity',
	'stroke-dasharray',
	'stroke-linecap',
	'stroke-linejoin',
	'opacity',
	'paint-order',
	'vector-effect'
] as const;

const COLOURED = new Set(['fill', 'stroke']);

/**
 * Any CSS colour (oklch, color-mix, a named colour) as rgb() or rgba(),
 * read back from a pixel, which is the one form every reader understands.
 */
let pixel: CanvasRenderingContext2D | null = null;
const rgbCache = new Map<string, string>();
function toRgb(colour: string): string {
	if (!colour || colour === 'none') return colour;
	// A pattern or gradient, kept as a reference within the file rather than to the page.
	if (colour.startsWith('url(')) return colour.replace(/url\("?[^#")]*#([^")]+)"?\)/, 'url(#$1)');
	const hit = rgbCache.get(colour);
	if (hit) return hit;
	pixel ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
	if (!pixel) return colour;
	pixel.clearRect(0, 0, 1, 1);
	pixel.fillStyle = colour;
	pixel.fillRect(0, 0, 1, 1);
	const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
	const rgb = a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
	rgbCache.set(colour, rgb);
	return rgb;
}

/** The drawing as a self-contained SVG document, optionally on a background colour. */
function svgDocument(svg: SVGSVGElement, background: string | null): string {
	const clone = svg.cloneNode(true) as SVGSVGElement;
	const originals = [svg, ...svg.querySelectorAll('*')];
	const copies = [clone, ...clone.querySelectorAll('*')];
	const dropped: Element[] = [];
	originals.forEach((element, i) => {
		const copy = copies[i];
		const style = getComputedStyle(element);
		if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
			dropped.push(copy);
			return;
		}
		const declarations = PROPERTIES.map((property) => {
			const value = style.getPropertyValue(property);
			return value ? `${property}:${COLOURED.has(property) ? toRgb(value) : value}` : '';
		}).filter(Boolean);
		copy.setAttribute('style', declarations.join(';'));
		copy.removeAttribute('class');
		// Attributes that hold a colour directly, as a pattern's line does.
		for (const attribute of ['fill', 'stroke', 'stop-color']) {
			const value = copy.getAttribute(attribute);
			if (value) copy.setAttribute(attribute, toRgb(style.getPropertyValue(attribute) || value));
		}
	});
	for (const element of dropped) element.remove();
	clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	if (background) {
		const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
		const viewBox = clone.viewBox.baseVal;
		const box = viewBox && viewBox.width ? viewBox : { x: 0, y: 0, width: svg.width.baseVal.value, height: svg.height.baseVal.value };
		rect.setAttribute('x', String(box.x));
		rect.setAttribute('y', String(box.y));
		rect.setAttribute('width', String(box.width));
		rect.setAttribute('height', String(box.height));
		rect.setAttribute('fill', toRgb(background));
		clone.insertBefore(rect, clone.firstChild);
	}
	return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
}

function save(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSvg(svg: SVGSVGElement, name: string, background: string | null) {
	save(new Blob([svgDocument(svg, background)], { type: 'image/svg+xml' }), `${name}.svg`);
}

/** The drawing as a PNG at twice its size on screen. */
export async function downloadPng(svg: SVGSVGElement, name: string, background: string | null) {
	const scale = 2;
	const width = svg.width.baseVal.value;
	const height = svg.height.baseVal.value;
	const url = URL.createObjectURL(
		new Blob([svgDocument(svg, background)], { type: 'image/svg+xml' })
	);
	try {
		const image = new Image();
		image.src = url;
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(width * scale);
		canvas.height = Math.round(height * scale);
		const context = canvas.getContext('2d');
		if (!context) return;
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
		if (blob) save(blob, `${name}.png`);
	} finally {
		URL.revokeObjectURL(url);
	}
}
