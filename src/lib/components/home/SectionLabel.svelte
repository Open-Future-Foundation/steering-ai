<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/utils.js';

	/** A small uppercase running head with the orange bar beneath it. */
	let { children, class: className }: { children: Snippet; class?: string } = $props();
</script>

<h2 class={cn('inline-flex flex-col items-start', className)}>
	<span class="font-semibold uppercase text-sm leading-7 tracking-[0.1em] sm:text-xl sm:leading-[35px]">
		{@render children()}
	</span>
	<span aria-hidden="true" class="mt-px w-full bg-brand-orange h-[7px]"></span>
</h2>
