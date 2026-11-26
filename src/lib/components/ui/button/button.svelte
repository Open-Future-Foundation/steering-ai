<script lang="ts" module>
	import { type VariantProps, tv } from "tailwind-variants";
	import { cn, type WithElementRef } from "$lib/utils.js";
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";

	export const buttonVariants = tv({
		base: "rounded-2xl border border-transparent bg-clip-padding text-sm font-medium focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg:not([class*='size-'])]:size-4 group/button inline-flex shrink-0 items-center justify-center whitespace-nowrap transition-all outline-none select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/80",
				outline: "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-transparent dark:hover:bg-input/30",
				secondary: "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
				ghost: "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
				destructive: "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
				link: "text-primary underline-offset-4 hover:underline",
				// Editorial pages: square, hairline border, hard offset shadow that the button sinks into on press.
				brand: "rounded-none border-foreground bg-background font-display font-medium tracking-[0.05em] text-foreground uppercase shadow-hard transition-[translate,box-shadow] hover:translate-x-px hover:translate-y-px hover:shadow-hard-sm active:translate-x-1.5 active:shadow-none active:not-aria-[haspopup]:translate-y-1.5",
				// Data pages: a square with a hairline, sitting on the canvas or in a bar. Pressed or active, it fills.
				canvas: "rounded-none border-brand-line bg-background font-normal text-foreground hover:bg-muted aria-pressed:bg-muted data-[active=true]:bg-muted",
				// Homepage calls to action: a black block that turns orange under the pointer. Pair with ArrowButton for the arrow.
				cta: "rounded-none bg-foreground font-display font-bold text-background transition-colors hover:bg-brand-orange focus-visible:bg-brand-orange",
				// The quieter half of a pair of calls to action: the same block in outline, for the answer that weighs the same but isn't the lead.
				"cta-outline": "rounded-none border-foreground bg-background font-display font-normal text-foreground transition-colors hover:bg-muted",
				// Data pages' panels: a small outlined square chip, for a secondary action.
				panel: "rounded-none border-foreground bg-background font-normal text-foreground hover:bg-muted",
				// The panel's lead action: the same chip in black, turning orange under the pointer.
				"panel-strong": "rounded-none border-foreground bg-foreground font-bold text-background transition-colors hover:border-brand-orange hover:bg-brand-orange",
				// A row in a list that opens what it names: full width, text to the left, tinted under the pointer.
				row: "justify-start rounded-none text-left font-normal whitespace-normal text-foreground hover:bg-muted",
				// An icon on its own on a data page: square, no border, tinted under the pointer.
				bare: "rounded-none text-foreground hover:bg-muted",
				// A quiet text action, underlined under the pointer.
				quiet: "rounded-none font-normal text-foreground/75 underline-offset-2 hover:text-foreground hover:underline",
			},
			size: {
				default: "h-8 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
				xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
				sm: "h-7 gap-1 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				lg: "h-9 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
				icon: "size-8",
				"icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
				"icon-sm": "size-7",
				"icon-lg": "size-9",
				/* The data pages' square: zoom, play, and anything else that sits on the canvas. */
				control: "size-control",
				xl: "h-auto gap-2 px-5 py-4 text-base",
				/* Smaller on a phone, as the mobile design draws every call to action. */
				cta: "h-auto gap-2.5 px-2 py-1.5 text-sm sm:px-3 sm:py-2.5 sm:text-base",
				/* A small chip: a panel's actions, a filter's Clear all. */
				chip: "h-auto gap-1.5 px-2 py-1 text-xs leading-snug",
				/* A list row; icons keep the size they are given. */
				row: "h-auto gap-2 px-2 py-1 [&_svg:not([class*='size-'])]:size-auto",
				/* A bar across the foot of the screen on a phone. */
				bar: "h-auto gap-2 px-4 py-3 text-sm leading-snug",
				/* Text only, no box. */
				text: "h-auto px-0 py-1 text-xs",
				/* In a line of links: no box and no padding, so it sits level with them. */
				inline: "h-auto gap-1 rounded-none p-0",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	});

	export type ButtonVariant = VariantProps<typeof buttonVariants>["variant"];
	export type ButtonSize = VariantProps<typeof buttonVariants>["size"];

	export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
		WithElementRef<HTMLAnchorAttributes> & {
			variant?: ButtonVariant;
			size?: ButtonSize;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = "default",
		size = "default",
		ref = $bindable(null),
		href = undefined,
		type = "button",
		disabled,
		children,
		...restProps
	}: ButtonProps = $props();
</script>

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		href={disabled ? undefined : href}
		aria-disabled={disabled}
		role={disabled ? "link" : undefined}
		tabindex={disabled ? -1 : undefined}
		{...restProps}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant, size }), className)}
		{type}
		{disabled}
		{...restProps}
	>
		{@render children?.()}
	</button>
{/if}
