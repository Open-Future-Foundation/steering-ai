import type { GigafactoriesView } from '$lib/content';

/**
 * Where every factory stands in each view, measured from the Figma frames
 * ("Introductory Scrolly", frames 4 to 7). All numbers are in the design's
 * pixels: a screen 1440 wide and 860 tall, whose foot is the foot of ours.
 */
export const DESIGN = { width: 1440, height: 860 };

/** Left, top and scale against the exported drawing. */
export type Place = [x: number, y: number, scale: number];
type FactoryView = Exclude<GigafactoriesView, 'dots'>;
type Places = Record<FactoryView, Place>;

const same = (skyline: Place, windows: Place, rooms: Place): Places => ({ skyline, windows, rooms, closed: rooms });

/** Room kept around each of these drawings, so lines at their edges are not cut. */
export const BLEED = 4;

/** The factories around the middle one, from the back row to the front. They part as it comes closer. */
export const NEIGHBOURS = {
	'factory-4': same([113, 446, 1], [-1171.75, 32, 2], [-1261.75, 32, 2]),
	'factory-5': same([424, 439, 1], [-549.75, 18, 2], [-639.75, 18, 2]),
	'factory-6': same([730, 457, 1], [1372.25, 54, 2], [1462.25, 54, 2]),
	'factory-7': same([1037, 430, 1], [1986.25, 0, 2], [2076.25, 0, 2]),
	'factory-1': same([8.5, 549, 1], [-830.75, 238, 2], [-980.75, 238, 2]),
	'factory-3': same([961.5, 524, 1], [1315.25, 188, 2], [1455.25, 188, 2])
} as const;

/** The middle factory, drawn at the size it has when it is open. */
export const CENTRE = same([485, 533, 0.4], [248, 206, 0.8], [113, 42, 1]);

/** How much of the design's width a phone shows: the middle of the skyline, then the whole of the one factory. */
export const PHONE_WIDTH: Record<GigafactoriesView, number> = {
	dots: 720,
	skyline: 720,
	windows: 990,
	rooms: 1230,
	closed: 1230
};

/** Twenty windows to a floor, five floors: a hundred windows for every €100. */
const COLUMNS = 20;
const FLOORS = 5;
const cell = (n: number) => ({ column: n % COLUMNS, floor: Math.floor(n / COLUMNS) });
/** What each side can spend out of every €100, as lit windows. They fill the last of the hundred. */
const SHARE = 17;
const FIRST = COLUMNS * FLOORS - 2 * SHARE;
export const LIT = Array.from({ length: 2 * SHARE }, (_, i) => ({
	...cell(FIRST + i),
	payer: i < SHARE ? ('eu' as const) : ('member-states' as const)
}));
