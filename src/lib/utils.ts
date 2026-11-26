import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * Tailwind's class merger, told about the tokens app.css adds, so that
 * `text-intro` is kept as a size next to a text colour and the aspect and
 * shadow tokens merge with their own kind.
 */
const twMerge = extendTailwindMerge({
	extend: {
		theme: {
			text: ['intro', 'figure', 'display', 'title', 'lede', 'headline', 'lede-sm', 'ui'],
			aspect: ['cover', 'tile', 'view', 'essay', 'hero', 'hero-phone'],
			shadow: ['bar', 'hard-sm', 'hard'],
			spacing: [
				'gutter',
				'rail',
				'control',
				'tool',
				'canvas',
				'toolbar',
				'safe-bottom',
				'stack',
				'page',
				'measure',
				'list',
				'showcase',
				'band',
				'hero',
				'hero-headline',
				'headroom',
				'flow'
			]
		}
	}
});

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChild<T> = T extends { child?: any } ? Omit<T, 'child'> : T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WithoutChildren<T> = T extends { children?: any } ? Omit<T, 'children'> : T;
export type WithoutChildrenOrChild<T> = WithoutChildren<WithoutChild<T>>;
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
