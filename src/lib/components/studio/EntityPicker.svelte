<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Command from '$lib/components/ui/command';
	import * as Popover from '$lib/components/ui/popover';
	import { categorySlug } from '$lib/graph/build';
	import type { Studio } from '$lib/studio/studio.svelte';
	import Dot from './Dot.svelte';

	// Find an entity by what people call it; whoever opened the picker gets its id.
	let {
		studio,
		onPick,
		children,
		class: className = '',
		label,
		align = 'start',
		open = $bindable(false)
	}: {
		studio: Studio;
		onPick: (id: string) => void;
		children: Snippet;
		class?: string;
		/** What the trigger does, when it is only an icon. */
		label?: string;
		align?: 'start' | 'end';
		open?: boolean;
	} = $props();
</script>

<Popover.Root bind:open>
	<Popover.Trigger class={className} aria-label={label} title={label}>{@render children()}</Popover.Trigger>
	<Popover.Content class="w-80 p-0" {align}>
		<Command.Root>
			<Command.Input placeholder="Search" />
			<!-- No taller than the room the popover has, so it never opens past the edge of the page. -->
			<Command.List class="max-h-[min(18rem,calc(var(--bits-popover-content-available-height)-3rem))]">
				<Command.Empty>No results</Command.Empty>
				{#each studio.book.entities as e (e.id)}
					<Command.Item
						value={e.id}
						keywords={[e.name ?? '', e.aliases ?? '']}
						class="text-ui"
						onSelect={() => {
							onPick(e.id);
							open = false;
						}}
					>
						<Dot category={categorySlug(e.category)} />
						<span class="flex-1 truncate">{e.name || 'Untitled'}</span>
						<span class="text-xs text-muted-foreground tabular-nums">{e.id}</span>
					</Command.Item>
				{/each}
			</Command.List>
		</Command.Root>
	</Popover.Content>
</Popover.Root>
