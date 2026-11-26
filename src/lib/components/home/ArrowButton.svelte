<script lang="ts">
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button, type ButtonProps } from '$lib/components/ui/button';
	import { cn } from '$lib/utils.js';

	/**
	 * The homepage's call to action: a label on black with the arrow in a
	 * small white chip, or with `light`, a label on white in a black outline
	 * with the chip in black. Under the pointer a new arrow slides in as the
	 * old one leaves, then rests before the next; the black block also turns orange.
	 * An arrow typed at the end of a label in the CMS is dropped, since the
	 * chip already draws one.
	 */
	let {
		label,
		light = false,
		class: className,
		...rest
	}: { label: string; light?: boolean } & Omit<ButtonProps, 'variant' | 'size'> = $props();

	const text = $derived(label.replace(/\s*(→|->)\s*$/, ''));
</script>

<Button
	variant={light ? 'cta-outline' : 'cta'}
	size="cta"
	class={cn(light && 'py-2 font-bold sm:py-3.5', className)}
	{...rest}
>
	{text}
	<span
		aria-hidden="true"
		class={cn('overflow-hidden px-1 py-0.75', light ? 'bg-foreground text-background' : 'bg-background text-foreground')}
	>
		<!-- The second arrow waits just left of the first, outside the chip, and takes its place. -->
		<span
			class="relative flex group-hover/button:animate-arrow-pass group-focus-visible/button:animate-arrow-pass motion-reduce:animate-none"
		>
			<ArrowRightIcon class="size-4" strokeWidth={2.5} />
			<ArrowRightIcon class="absolute right-full mr-1.5 size-4" strokeWidth={2.5} />
		</span>
	</span>
</Button>
