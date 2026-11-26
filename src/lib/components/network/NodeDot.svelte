<script lang="ts">
	import { categoryById } from '$lib/graph/graph-view.svelte.js';
	import { standingOf } from '$lib/graph/marks';
	import { STATUS_LABEL } from '$lib/graph/format';
	import type { GraphNode } from '$lib/graph/types';
	import MarkIcon from './MarkIcon.svelte';

	// The same bullet the canvas draws, in the category colour: filled while
	// active, an outline round a diamond while still a proposal, hatched once
	// superseded or ended.
	let { node }: { node: Pick<GraphNode, 'category' | 'status'> } = $props();

	const color = $derived(categoryById.get(node.category)?.color);
</script>

<span
	class="inline-flex shrink-0"
	title={node.status && node.status !== 'active' ? STATUS_LABEL[node.status] : undefined}
>
	<MarkIcon mark={standingOf(node)} {color} size={10} />
</span>
