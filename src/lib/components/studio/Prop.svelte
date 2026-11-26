<script lang="ts" module>
	/** Borderless until hovered or focused, so a record reads as text, not as a form. */
	export const control =
		'h-auto min-h-0 w-full min-w-0 rounded-2xl border-0 bg-transparent px-2 py-1.5 text-ui shadow-none outline-none transition-colors duration-150 placeholder:text-muted-foreground/50 hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 md:text-ui';
	/** A small action that sits in a field's corner and shows with the pointer or the keyboard. */
	const corner =
		'absolute top-1 right-1 rounded p-1 text-muted-foreground opacity-0 outline-none group-hover/prop:opacity-100 hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/40 aria-expanded:opacity-100';
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { CalendarDate, parseDate, type DateValue } from '@internationalized/date';
	import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import { Calendar } from '$lib/components/ui/calendar';
	import { Input } from '$lib/components/ui/input';
	import * as Popover from '$lib/components/ui/popover';
	import * as Select from '$lib/components/ui/select';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import { isYes, type Row } from '$lib/graph/build';
	import { setCell } from '$lib/studio/studio.svelte';

	type Option = string | [value: string, label: string];

	// One label/value line of a record. Pass `row` and `key` for a plain cell,
	// or `children` for a custom control. An `extensible` list ends in "Add
	// new…", which turns the menu into a box for a value not on it yet.
	let {
		label,
		row,
		key = '',
		options,
		extensible = false,
		long = false,
		link = false,
		date = false,
		toggle = false,
		placeholder = 'Empty',
		list,
		children
	}: {
		label: string;
		row?: Row;
		key?: string;
		options?: Option[];
		extensible?: boolean;
		long?: boolean;
		link?: boolean;
		/** A year, a month or a day, typed; the calendar fills in a full day. */
		date?: boolean;
		/** A yes-or-blank cell. Its placeholder says what blank means, beside the switch. */
		toggle?: boolean;
		placeholder?: string;
		list?: string;
		children?: Snippet;
	} = $props();

	const value = $derived(row?.[key] ?? '');
	const write = (text: string) => row && setCell(row, key, text);
	const set = (e: Event) => write((e.currentTarget as HTMLInputElement).value);

	/** Menu entries that are not values: the way to clear the cell, and the way to type a new one. */
	const NONE = '\u0000none';
	const ADD = '\u0000add';
	let adding = $state(false);
	function choose(picked: string) {
		if (picked === ADD) adding = true;
		else write(picked === NONE ? '' : picked);
	}
	function commit(input: HTMLInputElement) {
		const text = input.value.trim();
		if (text) write(text);
		adding = false;
	}
	const focus = (el: HTMLInputElement) => el.focus();
	// Keep a value the Sheet already holds even when it isn't one of the choices.
	const choices = $derived.by(() => {
		const all = (options ?? []).map((o) => (typeof o === 'string' ? [o, o] : o));
		return value && !all.some(([v]) => v === value) ? [...all, [value, value]] : all;
	});
	const chosen = $derived(choices.find(([v]) => v === value)?.[1]);

	/** The day the cell holds, or the month or year it names, for the calendar to open on. */
	let picking = $state(false);
	const day = $derived.by((): DateValue | undefined => {
		try {
			return /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDate(value) : undefined;
		} catch {
			return undefined;
		}
	});
	const month = $derived.by((): DateValue | undefined => {
		const [, y, m] = value.match(/^(\d{4})(?:-(\d{2}))?/) ?? [];
		return y ? new CalendarDate(Number(y), Math.min(Math.max(Number(m) || 1, 1), 12), 1) : undefined;
	});
</script>

<label class="group/prop flex items-start gap-1">
	<span class="w-28 shrink-0 truncate py-1.5 text-ui text-muted-foreground">{label}</span>
	<span class="relative flex min-w-0 flex-1 items-start">
		{#if children}
			{@render children()}
		{:else if toggle}
			<span class="flex h-8 items-center gap-2 px-2 text-ui">
				<Switch size="sm" checked={isYes(value)} onCheckedChange={(on) => write(on ? 'yes' : '')} />
				{#if !isYes(value) && placeholder !== 'Empty'}
					<span class="text-muted-foreground/50">{placeholder}</span>
				{/if}
			</span>
		{:else if options && adding}
			<Input
				class={control}
				placeholder="New {label.toLowerCase()}, then Enter"
				{@attach focus}
				onkeydown={(e) => {
					if (e.key === 'Enter') commit(e.currentTarget);
					if (e.key === 'Escape') adding = false;
				}}
				onblur={(e) => commit(e.currentTarget)}
			/>
		{:else if options}
			<Select.Root type="single" bind:value={() => value, choose}>
				<!-- The chevron shows with the pointer, so a list of properties isn't a column of arrows. -->
				<Select.Trigger
					class="{control} [&>svg]:opacity-0 hover:[&>svg]:opacity-100 focus-visible:[&>svg]:opacity-100 aria-expanded:bg-muted aria-expanded:[&>svg]:opacity-100"
				>
					<span class="truncate {chosen ? '' : 'text-muted-foreground/50'}">{chosen ?? placeholder}</span>
				</Select.Trigger>
				<Select.Content>
					{#if value}
						<Select.Item value={NONE} label={placeholder} class="text-ui text-muted-foreground" />
						<Select.Separator />
					{/if}
					{#each choices as [v, l] (v)}
						<Select.Item value={v} label={l} class="text-ui" />
					{/each}
					{#if extensible}
						<Select.Separator />
						<Select.Item value={ADD} label="Add new…" class="text-ui" />
					{/if}
				</Select.Content>
			</Select.Root>
		{:else if long}
			<!-- Three lines at rest (top padding + 3 × 20px; the 4th line starts at the clip edge), all of it while editing. -->
			<Textarea
				class="{control} max-h-[4.125rem] overflow-hidden leading-5 focus:max-h-96 focus:overflow-auto"
				rows={1}
				{value}
				{placeholder}
				oninput={set}
			/>
		{:else}
			<Input
				class="{control} text-ellipsis {date || (link && value) ? 'pr-8' : ''}"
				{value}
				{placeholder}
				{list}
				oninput={set}
			/>
			{#if date}
				<Popover.Root bind:open={picking}>
					<Popover.Trigger class={corner} aria-label="Pick a day" title="Pick a day">
						<CalendarIcon class="size-3.5" />
					</Popover.Trigger>
					<Popover.Content class="w-auto p-0" align="end">
						<Calendar
							type="single"
							captionLayout="dropdown"
							value={day}
							placeholder={day ?? month}
							onValueChange={(picked) => {
								if (picked) write(picked.toString());
								picking = false;
							}}
						/>
					</Popover.Content>
				</Popover.Root>
			{:else if link && value}
				<Tooltip.Root>
					<Tooltip.Trigger>
						{#snippet child({ props })}
							<a {...props} href={value} target="_blank" rel="noreferrer" class={corner} aria-label="Open link">
								<ArrowUpRightIcon class="size-3.5" />
							</a>
						{/snippet}
					</Tooltip.Trigger>
					<Tooltip.Content>Open link</Tooltip.Content>
				</Tooltip.Root>
			{/if}
		{/if}
	</span>
</label>
