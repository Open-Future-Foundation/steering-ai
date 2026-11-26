<script lang="ts">
	import type { GraphState } from '$lib/graph/graph-view.svelte.js';
	import MarkIcon from './MarkIcon.svelte';
	import { Toggle } from '$lib/components/ui/toggle';

	// How a figure is drawn says how firm it is: a circle's thick ring of fine
	// ticks is committed, a dashed rim announced; a line is solid or dashed
	// the same way. Picking one
	// lights up the entities holding money of that kind; picking it again
	// clears it.
	let { view }: { view: GraphState } = $props();

	const kinds = [
		{ id: 'committed', label: 'Committed' },
		{ id: 'announced', label: 'Announced' }
	] as const;
</script>

<ul class="-mx-2 flex flex-col gap-0.5">
	{#each kinds as kind (kind.id)}
		{@const picked = view.highlightedMoney === kind.id}
		{@const active = view.highlightedMoney === null || picked}
		<li>
			<Toggle
				variant="key"
				size="key"
				bind:pressed={() => picked, () => view.highlightMoney(kind.id)}
			>
				<MarkIcon mark={kind.id} class={active ? '' : 'opacity-40'} />
				<span class="flex-1" class:text-muted-foreground={!active}>{kind.label}</span>
			</Toggle>
		</li>
	{/each}
</ul>
