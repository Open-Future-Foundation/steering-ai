<script lang="ts">
	import type { Snippet } from 'svelte';
	import { DRAFT_KEY } from '$lib/studio/draft';

	// The studio tab saves the draft as it is edited; redraw from it each time,
	// keeping whatever the URL already says (view, arrangement, focus).
	let { children }: { children: Snippet } = $props();

	// Inside the studio's own pane the studio says what to show: a redraw goes
	// back to the entity being edited, even after a wander around the map.
	const opened = location.href;
	const embedded = window.parent !== window;
	const redraw = () => (embedded ? location.replace(opened) : location.reload());
</script>

<svelte:head><meta name="robots" content="noindex" /></svelte:head>
<svelte:window onstorage={(e) => e.key === DRAFT_KEY && redraw()} />

{@render children()}
<!-- The studio's pane says it is a draft in its own header; a tab of its own needs the tag. -->
{#if !embedded}
<div
	class="pointer-events-none fixed right-3 bottom-3 z-50 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-medium text-amber-950 shadow"
>
	Draft
</div>
{/if}
