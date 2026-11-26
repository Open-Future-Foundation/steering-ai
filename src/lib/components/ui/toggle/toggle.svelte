<script lang="ts" module>
	import { type VariantProps, tv } from "tailwind-variants";

	export const toggleVariants = tv({
		base: "gap-1 rounded-2xl text-sm font-medium transition-colors hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-muted dark:aria-invalid:ring-destructive/40 [&_svg:not([class*='size-'])]:size-4 group/toggle inline-flex items-center justify-center whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
		variants: {
			variant: {
				default: "bg-transparent",
				outline: "border border-input bg-transparent hover:bg-muted",
				// A row of a key in the map's rail: a swatch and a name, tinted while picked.
				key: "w-full justify-start gap-3 rounded-none text-left leading-snug font-normal whitespace-normal",
				// The panel's funding-chain chip: outlined, filled in the money's orange while on.
				chain: "rounded-none border border-foreground bg-background font-normal aria-pressed:border-graph-money aria-pressed:bg-graph-money aria-pressed:text-white aria-pressed:hover:bg-graph-money aria-pressed:hover:text-white",
				// Data pages' squares in a row: a hairline box, edged in black and tinted while on.
				canvas: "rounded-none border border-brand-line bg-background font-normal data-[state=on]:z-10 data-[state=on]:border-foreground data-[state=on]:bg-muted data-[state=on]:font-medium",
				// The view switch: the same squares, the one on filled pale orange inside an orange edge.
				switch: "rounded-none border border-brand-line bg-background font-normal data-[state=on]:z-10 data-[state=on]:border-2 data-[state=on]:border-brand-orange data-[state=on]:bg-brand-peach data-[state=on]:font-bold data-[state=on]:hover:bg-brand-peach",
			},
			size: {
				default: "h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				sm: "h-7 min-w-7 px-2.5 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
				lg: "h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
				/* A key row in the rail; its swatches keep the size they are drawn at. */
				key: "h-auto min-w-0 px-2 py-1 [&_svg:not([class*='size-'])]:size-auto",
				/* A small chip in a panel. */
				chip: "h-auto min-w-0 px-2 py-1 text-xs leading-snug",
				/* The height of the canvas squares. */
				tool: "h-tool min-w-0 px-2 leading-snug",
				/* A small cell in a grid of choices. */
				cell: "h-7 min-w-0 px-2 text-xs",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	});

	export type ToggleVariant = VariantProps<typeof toggleVariants>["variant"];
	export type ToggleSize = VariantProps<typeof toggleVariants>["size"];
	export type ToggleVariants = VariantProps<typeof toggleVariants>;
</script>

<script lang="ts">
	import { Toggle as TogglePrimitive } from "bits-ui";
	import { cn } from "$lib/utils.js";

	let {
		ref = $bindable(null),
		pressed = $bindable(false),
		class: className,
		size = "default",
		variant = "default",
		...restProps
	}: TogglePrimitive.RootProps & {
		variant?: ToggleVariant;
		size?: ToggleSize;
	} = $props();
</script>

<TogglePrimitive.Root
	bind:ref
	bind:pressed
	data-slot="toggle"
	class={cn(toggleVariants({ variant, size }), className)}
	{...restProps}
/>
