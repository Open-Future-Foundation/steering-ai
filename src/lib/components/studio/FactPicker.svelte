<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Command from '$lib/components/ui/command';
	import * as Popover from '$lib/components/ui/popover';
	import { categorySlug } from '$lib/graph/build';
	import { formatAmount } from '$lib/graph/format';
	import type { Studio } from '$lib/studio/studio.svelte';
	import Dot from './Dot.svelte';

	// Find any figure in the workbook by its amount, the entity holding it, its
	// id or its reference. A line may cite a figure held by a third entity (the
	// regulation that set the amount), so nothing is filtered out.
	let {
		studio,
		onPick,
		children,
		class: className = '',
		open = $bindable(false)
	}: {
		studio: Studio;
		onPick: (id: string) => void;
		children: Snippet;
		class?: string;
		open?: boolean;
	} = $props();

	const amount = (value: string | undefined) => (value ? Number(value) : null);
</script>

<Popover.Root bind:open>
	<Popover.Trigger class={className}>{@render children()}</Popover.Trigger>
	<Popover.Content class="w-96 p-0" align="start">
		<Command.Root>
			<Command.Input placeholder="Search figures" />
			<!-- No taller than the room the popover has, so it never opens past the edge of the page. -->
			<Command.List class="max-h-[min(18rem,calc(var(--bits-popover-content-available-height)-3rem))]">
				<Command.Empty>No results</Command.Empty>
				<Command.Item
					value="__none"
					keywords={['none', 'no figure', 'clear']}
					class="text-ui text-muted-foreground"
					onSelect={() => {
						onPick('');
						open = false;
					}}
				>
					None
				</Command.Item>
				{#each studio.book.budget_facts as f (f.id)}
					{@const holder = studio.entity(f.entity_id)}
					<Command.Item
						value={f.id}
						keywords={[holder?.name ?? '', f.source_reference ?? '', formatAmount(amount(f.amount_eur), f.price_base)]}
						class="text-ui"
						onSelect={() => {
							onPick(f.id);
							open = false;
						}}
					>
						<span class="w-28 shrink-0 font-medium whitespace-nowrap tabular-nums">
							{formatAmount(amount(f.amount_eur), f.price_base)}
						</span>
						{#if holder}
							<Dot category={categorySlug(holder.category)} />
						{/if}
						<span class="min-w-0 flex-1 truncate">{holder?.name ?? f.entity_id}</span>
						<span class="text-xs text-muted-foreground tabular-nums">{f.id}</span>
					</Command.Item>
				{/each}
			</Command.List>
		</Command.Root>
	</Popover.Content>
</Popover.Root>
