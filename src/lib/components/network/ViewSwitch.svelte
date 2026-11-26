<script lang="ts" module>
	export type ExploreView = 'network' | 'timeline';
</script>

<script lang="ts">
	import * as ToggleGroup from '$lib/components/ui/toggle-group';

	/**
	 * The two ways to read the record, side by side: the network map and the
	 * timeline. The one showing is filled in pale orange and edged in the brand
	 * orange. One is always showing: picking it again changes nothing.
	 */
	let { value, onchange }: { value: ExploreView; onchange: (next: ExploreView) => void } = $props();

	const views: { id: ExploreView; label: string }[] = [
		{ id: 'network', label: 'Network' },
		{ id: 'timeline', label: 'Timeline' }
	];
</script>

<ToggleGroup.Root
	type="single"
	variant="switch"
	size="tool"
	aria-label="View"
	bind:value={() => value, (next) => next && onchange(next as ExploreView)}
>
	{#each views as v (v.id)}
		<ToggleGroup.Item value={v.id} class="not-first:-ml-px">{v.label}</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
