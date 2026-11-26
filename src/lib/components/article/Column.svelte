<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '$lib/utils.js';

	/**
	 * Centres content on the page. `measure` is the reading column that the
	 * text, quotes and figures sit in; `list` the wider column of essay
	 * cards. `field` names the CMS fields the content shows, so the editor's
	 * preview can scroll to it.
	 */
	let {
		width = 'measure',
		field,
		children
	}: {
		width?: 'measure' | 'list';
		field?: string;
		children: Snippet;
	} = $props();
</script>

<div class="mx-auto w-full max-w-page px-gutter" data-field={field}>
	<div class={cn('mx-auto', width === 'measure' && 'max-w-measure', width === 'list' && 'max-w-list')}>
		{@render children()}
	</div>
</div>
