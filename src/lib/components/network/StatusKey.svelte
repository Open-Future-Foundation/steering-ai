<script lang="ts">
	import type { GraphState } from '$lib/graph/graph-view.svelte.js';
	import { STANDING_LABEL } from '$lib/graph/format';
	import type { Standing } from '$lib/graph/types';
	import MarkIcon from './MarkIcon.svelte';
	import { Toggle } from '$lib/components/ui/toggle';

	// Where an entity stands is how its circle is drawn: filled while active,
	// an outline round a diamond while still a proposal, hatched once
	// superseded or ended. Those two look the same, so they are one option.
	// Picking one lights up the entities in that state; picking it again
	// clears it.
	let { view }: { view: GraphState } = $props();

	const statuses: Standing[] = ['active', 'proposed', 'past'];
</script>

<ul class="-mx-2 flex flex-col gap-0.5">
	{#each statuses as status (status)}
		{@const picked = view.highlightedStatus === status}
		{@const active = view.highlightedStatus === null || picked}
		<li>
			<Toggle
				variant="key"
				size="key"
				bind:pressed={() => picked, () => view.highlightStatus(status)}
			>
				<MarkIcon mark={status} class={active ? '' : 'opacity-40'} />
				<span class="flex-1" class:text-muted-foreground={!active}>{STANDING_LABEL[status]}</span>
			</Toggle>
		</li>
	{/each}
</ul>
