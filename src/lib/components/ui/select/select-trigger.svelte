<script lang="ts">
	import { Select as SelectPrimitive } from "bits-ui";
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { cn, type WithoutChild } from "$lib/utils.js";

	let {
		ref = $bindable(null),
		class: className,
		children,
		size = "default",
		variant = "default",
		...restProps
	}: WithoutChild<SelectPrimitive.TriggerProps> & {
		size?: "sm" | "default";
		/** `canvas`: the data pages' square, a hairline box like the canvas buttons, the size of a tool. */
		variant?: "default" | "canvas";
	} = $props();
</script>

<SelectPrimitive.Trigger
	bind:ref
	data-slot="select-trigger"
	data-size={size}
	data-variant={variant}
	class={cn(
		"gap-1.5 rounded-2xl border border-transparent bg-input/50 px-3 py-2 text-sm transition-[color,box-shadow] duration-200 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground data-[size=default]:h-8 data-[size=sm]:h-7 *:data-[slot=select-value]:flex *:data-[slot=select-value]:gap-1.5 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg:not([class*='size-'])]:size-4 flex w-fit items-center justify-between whitespace-nowrap outline-none disabled:cursor-not-allowed disabled:opacity-50 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
		variant === "canvas" &&
			"rounded-none border-brand-line bg-background px-2 hover:bg-muted aria-expanded:bg-muted focus-visible:border-foreground focus-visible:ring-0 data-[size=default]:h-tool",
		className
	)}
	{...restProps}
>
	{@render children?.()}
	<ChevronDownIcon
		class={cn("size-4 text-muted-foreground pointer-events-none", variant === "canvas" && "size-3.5 text-foreground")}
		strokeWidth={variant === "canvas" ? 1.5 : 2}
	/>
</SelectPrimitive.Trigger>
