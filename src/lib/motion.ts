import { cubicOut, quintOut } from 'svelte/easing';

/**
 * How a drawer arrives and leaves, for `fly`: quick to appear and settling
 * gently, quicker still to go and moving from the first frame, and never
 * fading, since a panel is a solid thing. Add the direction (`x`) where it is
 * used.
 */
export const DRAWER_IN = { duration: 320, easing: quintOut, opacity: 1 } as const;
export const DRAWER_OUT = { duration: 200, easing: cubicOut, opacity: 1 } as const;

/**
 * For a card pinned to the foot of the screen (the cookie question): it
 * rises from below the edge and goes back the way it came, travelling the
 * whole way so it never pops in or out partway. The distance is measured
 * when it runs: its height, the gap under it and its hard shadow. Under
 * reduced motion it only fades.
 */
export function fromBelow(
	node: HTMLElement,
	{ duration, easing }: { duration: number; easing: (t: number) => number }
) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches)
		return { duration: Math.min(duration, 200), easing, css: (t: number) => `opacity: ${t}` };
	const box = node.getBoundingClientRect();
	const shadow = 8;
	const travel = window.innerHeight - box.top + shadow;
	return {
		duration,
		easing,
		css: (_t: number, u: number) => `transform: translateY(${u * travel}px)`
	};
}
