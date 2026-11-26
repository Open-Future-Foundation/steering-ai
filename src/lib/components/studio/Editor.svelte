<script lang="ts">
	import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';
	import { asset, resolve } from '$app/paths';
	import ConfirmDialog from '$lib/components/studio/ConfirmDialog.svelte';
	import Dot from '$lib/components/studio/Dot.svelte';
	import EntityForm from '$lib/components/studio/EntityForm.svelte';
	import * as Breadcrumb from '$lib/components/ui/breadcrumb';
	import { Button } from '$lib/components/ui/button';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu';
	import * as Empty from '$lib/components/ui/empty';
	import * as InputGroup from '$lib/components/ui/input-group';
	import * as Resizable from '$lib/components/ui/resizable';
	import { ScrollArea } from '$lib/components/ui/scroll-area';
	import { Toaster } from '$lib/components/ui/sonner';
	import { Spinner } from '$lib/components/ui/spinner';
	import { Toggle } from '$lib/components/ui/toggle';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import { CATEGORIES, categorySlug } from '$lib/graph/build';
	import { asker } from '$lib/studio/confirm.svelte';
	import type { Remote } from '$lib/studio/github';
	import { ClashError, Studio } from '$lib/studio/studio.svelte';
	import { toast } from 'svelte-sonner';

	/** The site's data as the gate found it (null when working offline), and who is signed in. */
	let {
		remote,
		login,
		onSignOut
	}: { remote: Remote | null; login: string; onSignOut: () => void } = $props();

	const cms = asset('/admin/index.html');
	const ring = 'outline-none focus-visible:ring-2 focus-visible:ring-ring/40';

	// The gate mounts a fresh editor for each sign-in, so the first value is the only one.
	// svelte-ignore state_referenced_locally
	const studio = new Studio(remote);

	// The open entity lives in the hash, so back/forward retrace a path through
	// the relationships and a link opens the same entity.
	let selected = $state(location.hash.slice(1));
	const open = (id: string) => (location.hash = id);
	const current = $derived(studio.entity(selected));

	let search = $state('');
	let attentionOnly = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);

	const flagged = $derived(new Set(studio.issues.map((i) => i.entityId)));
	const groups = $derived.by(() => {
		const q = search.trim().toLowerCase();
		return CATEGORIES.map((c) => ({
			...c,
			rows: studio.book.entities.filter(
				(e) =>
					categorySlug(e.category) === c.id &&
					(!attentionOnly || flagged.has(e.id)) &&
					(!q || [e.id, e.name, e.aliases].some((v) => v?.toLowerCase().includes(q)))
			)
		})).filter((g) => g.rows.length);
	});

	/**
	 * The map as the draft would draw it, beside the form. It is the preview
	 * page in a frame: that page redraws itself whenever the draft is saved to
	 * this browser, and opens on the entity being edited.
	 */
	const previewUrl = $derived(`${resolve('/studio/preview')}${selected ? `?focus=${selected}` : ''}`);
	/** In the pane, the entity is lit on the map with its panel aside, so the map itself shows. */
	const paneUrl = $derived(selected ? `${previewUrl}&panel=aside` : previewUrl);
	let previewing = $state(false);
	/** A frame swallows the pointer; while the divider is dragged it has to let go. */
	let dragging = $state(false);
	const popOut = () => window.open(previewUrl, 'open-future-preview');

	async function importFile(file: File | undefined) {
		if (!file) return;
		const replace =
			!studio.changed.size ||
			(await asker.ask({
				title: 'Replace your changes with this file?',
				description: `${file.name} takes the place of everything you have changed here.`,
				action: 'Replace',
				destructive: true
			}));
		if (!replace) return;
		try {
			await studio.importFile(file);
			toast.success(`Imported ${file.name}`);
		} catch (error) {
			toast.error(`Couldn't read ${file.name}: ${(error as Error).message}`);
		}
	}

	function exportXlsx() {
		studio.exportXlsx();
		toast.success('Exported', {
			description: 'A copy for Google Sheets. Your changes stay here until you save them.'
		});
	}

	let saving = $state(false);

	/** Saving changes the public site, so it asks first, saying how much is about to go out. */
	async function confirmSave() {
		const n = studio.changed.size;
		const yes = await asker.ask({
			title: `Save ${n} ${n === 1 ? 'change' : 'changes'} to the site?`,
			description: 'The site is rebuilt with the new data, and visitors see it once that is done.',
			action: 'Save'
		});
		if (yes) await save();
	}

	async function save(overwrite = false) {
		saving = true;
		try {
			await studio.save(overwrite);
			toast.success('Saved', { description: "Your changes are in the site's repository." });
		} catch (error) {
			if (!(error instanceof ClashError)) return toast.error((error as Error).message);
			// Never settled quietly: the person who would overwrite the other save decides.
			const names = error.clashes.slice(0, 5).join(', ');
			const more = error.clashes.length > 5 ? ` and ${error.clashes.length - 5} more` : '';
			saving = false;
			const mine = await asker.ask({
				title: 'Someone else changed the same rows',
				description: `${names}${more} changed on the site since you started. Saving puts your version over theirs.`,
				action: 'Save mine',
				destructive: true
			});
			if (mine) await save(true);
		} finally {
			saving = false;
		}
	}

	async function discard() {
		const yes = await asker.ask({
			title: 'Discard all changes?',
			description: "The studio goes back to the site's data as it is now.",
			action: 'Discard',
			destructive: true
		});
		if (!yes) return;
		try {
			await studio.reset();
		} catch (error) {
			toast.error((error as Error).message);
		}
	}
</script>

<svelte:window onhashchange={() => (selected = location.hash.slice(1))} />

<Toaster position="bottom-right" />
<ConfirmDialog />
<input
	bind:this={fileInput}
	type="file"
	accept=".xlsx"
	class="hidden"
	onchange={(e) => importFile(e.currentTarget.files?.[0])}
/>

<Tooltip.Provider>
<div
	class="pointer-controls flex h-dvh text-ui text-foreground"
	role="region"
	aria-label="Studio"
	inert={saving}
	ondragover={(e) => e.preventDefault()}
	ondrop={(e) => {
		e.preventDefault();
		importFile(e.dataTransfer?.files[0]);
	}}
>
	<aside class="flex w-64 shrink-0 flex-col border-r bg-muted/30">
		<div class="flex h-12 items-center gap-2 px-4">
			<span class="font-semibold">Studio</span>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="icon-sm" class="ml-auto" aria-label="New entity" title="New entity">
							<PlusIcon />
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start" class="w-60">
					{#each CATEGORIES as c (c.id)}
						<DropdownMenu.Item class="text-ui" onclick={() => open(studio.addEntity(c.id))}>
							<Dot category={c.id} />
							{c.label}
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>

		<div class="px-2">
			<InputGroup.Root>
				<InputGroup.Addon><SearchIcon class="size-3.5" /></InputGroup.Addon>
				<InputGroup.Input bind:value={search} placeholder="Search" aria-label="Search entities" class="text-ui md:text-ui" />
			</InputGroup.Root>
			<!-- Nothing to filter by until a row needs attention. -->
			{#if flagged.size || attentionOnly}
				<Toggle
					bind:pressed={attentionOnly}
					class="mt-1 w-full justify-start gap-2 px-2 text-ui font-normal text-muted-foreground aria-pressed:text-foreground"
				>
					<CircleAlertIcon class="size-3.5" /> Issues
					<span class="ml-auto tabular-nums">{flagged.size}</span>
				</Toggle>
			{/if}
		</div>

		<ScrollArea class="mt-1 min-h-0 flex-1">
		<nav class="px-2 pb-4" aria-label="Entities">
			{#each groups as g (g.id)}
				<p class="mt-3 mb-0.5 px-2 text-xs text-muted-foreground">{g.label}</p>
				{#each g.rows as e (e.id)}
					<a
						href="#{e.id}"
						class="flex h-7 items-center gap-2 rounded-2xl px-2 hover:bg-muted aria-[current=true]:bg-muted aria-[current=true]:font-medium {ring}"
						aria-current={e.id === selected}
						title={e.name}
					>
						<Dot category={g.id} />
						<span class="truncate {e.name ? '' : 'text-muted-foreground'}">{e.name || 'Untitled'}</span>
						<span class="ml-auto flex shrink-0 gap-1">
							{#if studio.changed.has(e.id)}
								<span class="size-1.5 rounded-full bg-primary" title="Changed"></span>
							{/if}
							{#if flagged.has(e.id)}
								<span class="size-1.5 rounded-full bg-amber-500" title="Issues"></span>
							{/if}
						</span>
					</a>
				{/each}
			{:else}
				<p class="px-2 py-4 text-muted-foreground">No results</p>
			{/each}
		</nav>
		</ScrollArea>

		{#if login}
		<div class="border-t p-2">
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<button
								{...props}
								class="flex h-8 w-full items-center gap-2 rounded-2xl px-2 text-left hover:bg-muted aria-expanded:bg-muted {ring}"
							>
								<span class="truncate">{login}</span>
								<ChevronsUpDownIcon class="ml-auto size-3.5 shrink-0 text-muted-foreground" />
							</button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="start" side="top" class="w-(--bits-dropdown-menu-anchor-width)">
						<DropdownMenu.Item class="text-ui" onclick={onSignOut}>Sign out</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
		</div>
		{/if}
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<header class="flex h-12 shrink-0 items-center gap-1 border-b px-4">
			{#if current}
				<Breadcrumb.Root class="min-w-0">
					<Breadcrumb.List class="flex-nowrap text-ui sm:gap-1.5">
						<Breadcrumb.Item class="shrink-0">
							{CATEGORIES.find((c) => c.id === categorySlug(current.category))?.label}
						</Breadcrumb.Item>
						<Breadcrumb.Separator />
						<Breadcrumb.Item class="min-w-0">
							<Breadcrumb.Page class="truncate">{current.name || 'Untitled'}</Breadcrumb.Page>
						</Breadcrumb.Item>
					</Breadcrumb.List>
				</Breadcrumb.Root>
			{/if}
			<span class="ml-auto shrink-0 pr-2 text-xs text-muted-foreground tabular-nums">
				{studio.changed.size ? `${studio.changed.size} changed` : ''}
			</span>
			<Button variant="ghost" size="sm" class="text-ui" href={cms} target="_blank">
				CMS <ArrowUpRightIcon data-icon="inline-end" />
			</Button>
			<Button
				variant="outline"
				size="sm"
				class="text-ui aria-pressed:bg-muted"
				aria-pressed={previewing}
				onclick={() => (previewing = !previewing)}
			>
				Preview
			</Button>
			{#if studio.canSave}
				<Button size="sm" class="text-ui" disabled={saving || !studio.changed.size} onclick={confirmSave}>
					{#if saving}<Spinner data-icon="inline-start" />{/if}
					Save
				</Button>
			{:else}
				<Button size="sm" class="text-ui" onclick={exportXlsx}>Export</Button>
			{/if}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="icon-sm" aria-label="More">
							<EllipsisIcon />
						</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-56">
					<DropdownMenu.Item class="text-ui" onclick={() => fileInput?.click()}>Import spreadsheet…</DropdownMenu.Item>
					<DropdownMenu.Item class="text-ui" onclick={exportXlsx}>Export spreadsheet</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item
						class="text-ui"
						variant="destructive"
						onclick={discard}
					>
						Discard changes
					</DropdownMenu.Item>
					{#if login}
						<DropdownMenu.Separator />
						<DropdownMenu.Item class="text-ui" onclick={onSignOut}>Sign out</DropdownMenu.Item>
					{/if}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</header>

		<Resizable.PaneGroup direction="horizontal" class="min-h-0 flex-1" autoSaveId="open-future:studio-panes">
			<Resizable.Pane id="form" order={1} minSize={30}>
				<ScrollArea class="h-full">
				<main class="@container">
					{#if current}
						{#key selected}
							<EntityForm {studio} id={selected} onJump={open} onPreview={() => (previewing = true)} />
						{/key}
					{:else}
						<Empty.Root class="pt-32">
							<Empty.Header>
								<Empty.Title class="text-base">No entity open</Empty.Title>
								<Empty.Description class="text-ui">Pick one from the list, or add a new one with the plus above it.</Empty.Description>
							</Empty.Header>
						</Empty.Root>
					{/if}
				</main>
				</ScrollArea>
			</Resizable.Pane>
			{#if previewing}
				<Resizable.Handle onDraggingChange={(now) => (dragging = now)} />
				<Resizable.Pane id="preview" order={2} defaultSize={45} minSize={25}>
					<section class="flex h-full flex-col" aria-label="Preview">
						<div class="flex h-9 shrink-0 items-center gap-1 border-b pr-2 pl-4">
							<span class="text-xs text-muted-foreground">Preview of your draft</span>
							<Tooltip.Root>
								<Tooltip.Trigger>
									{#snippet child({ props })}
										<Button {...props} variant="ghost" size="icon-xs" class="ml-auto" aria-label="Open in a new tab" onclick={popOut}>
											<ArrowUpRightIcon />
										</Button>
									{/snippet}
								</Tooltip.Trigger>
								<Tooltip.Content>Open in a new tab</Tooltip.Content>
							</Tooltip.Root>
							<Tooltip.Root>
								<Tooltip.Trigger>
									{#snippet child({ props })}
										<Button {...props} variant="ghost" size="icon-xs" aria-label="Close preview" onclick={() => (previewing = false)}>
											<XIcon />
										</Button>
									{/snippet}
								</Tooltip.Trigger>
								<Tooltip.Content>Close preview</Tooltip.Content>
							</Tooltip.Root>
						</div>
						<iframe
							src={paneUrl}
							title="The map with your draft"
							class="min-h-0 w-full flex-1 bg-white {dragging ? 'pointer-events-none' : ''}"
						></iframe>
					</section>
				</Resizable.Pane>
			{/if}
		</Resizable.PaneGroup>
	</div>
</div>
</Tooltip.Provider>
