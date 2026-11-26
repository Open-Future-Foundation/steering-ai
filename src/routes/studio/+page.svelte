<script lang="ts">
	import ArrowUpRightIcon from '@lucide/svelte/icons/arrow-up-right';
	import { dev } from '$app/environment';
	import { asset } from '$app/paths';
	import '@fontsource-variable/source-sans-3';
	import Editor from '$lib/components/studio/Editor.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Spinner } from '$lib/components/ui/spinner';
	import {
		GitHubError,
		SESSION_KEY,
		canWrite,
		loadRemote,
		readSession,
		signOut,
		type Remote
	} from '$lib/studio/github';
	import { wearCmsTheme } from '$lib/studio/theme';

	/**
	 * The studio opens on the CMS's sign-in: whoever may save to the site's
	 * repository there may edit the dataset here. This screen is a courtesy,
	 * not the lock. The lock is GitHub, which refuses a save from anyone else.
	 */
	type Gate =
		| { state: 'checking' }
		| { state: 'signed-out'; expired?: boolean }
		| { state: 'denied' }
		| { state: 'error'; message: string }
		| { state: 'open'; remote: Remote | null; login: string };

	$effect(wearCmsTheme);

	let gate = $state.raw<Gate>({ state: 'checking' });
	/** The sign-in the gate last answered for, to tell a new one from the CMS tidying its storage. */
	let checked: string | undefined;

	async function check() {
		const session = readSession();
		checked = session?.token;
		if (!session) {
			// Local development has no sign-in: edit the build's own copy, and Export instead of Save.
			gate = dev ? { state: 'open', remote: null, login: '' } : { state: 'signed-out' };
			return;
		}
		gate = { state: 'checking' };
		try {
			const allowed = await canWrite();
			const next: Gate = allowed
				? { state: 'open', remote: await loadRemote(), login: session.login }
				: { state: 'denied' };
			// Signed out or in as someone else while GitHub was answering: that check has the say.
			if (checked === session.token) gate = next;
		} catch (error) {
			if (checked !== session.token) return;
			const status = error instanceof GitHubError ? error.status : -1;
			if (status === 401) gate = { state: 'signed-out', expired: true };
			else if (status === 403 || status === 404) gate = { state: 'denied' };
			else gate = { state: 'error', message: (error as Error).message };
		}
	}
	check();

	/** The sign-in is the CMS's, kept in this browser: leaving here leaves there too. The draft stays. */
	function leave() {
		signOut();
		check();
	}

	/** Signing in or out in the CMS tab opens or closes this one. */
	function onstorage(event: StorageEvent) {
		if (event.key !== null && event.key !== SESSION_KEY) return;
		if (readSession()?.token !== checked) check();
	}
</script>

<svelte:head>
	<title>Studio — Steering AI Observatory</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<svelte:window {onstorage} />

{#if gate.state === 'open'}
	{#key gate}
		<Editor remote={gate.remote} login={gate.login} onSignOut={leave} />
	{/key}
{:else}
	<!-- Laid out as the CMS's own sign-in is: the mark, the site's name, one wide button, a line under it. -->
	<main class="flex h-dvh flex-col items-center justify-center gap-8 p-6 text-foreground">
		<img src={asset('/favicon.svg')} alt="" class="size-28" />
		<h1 class="text-3xl font-bold tracking-tight">Steering AI Observatory</h1>
		{#if gate.state === 'checking'}
			<Spinner class="h-8 text-muted-foreground" />
		{:else}
			<div class="grid w-80 max-w-full gap-4 text-center">
				{#if gate.state === 'error'}
					<Button class="w-full text-ui" onclick={check}>Try again</Button>
				{:else if gate.state === 'denied'}
					<Button class="w-full text-ui" onclick={leave}>Sign out</Button>
				{:else}
					<Button class="w-full text-ui" href={asset('/admin/index.html')} target="_blank">
						Sign in with the CMS <ArrowUpRightIcon data-icon="inline-end" />
					</Button>
				{/if}
				<p class="text-ui text-pretty text-muted-foreground">
					{#if gate.state === 'signed-out'}
						{gate.expired ? 'Your sign-in has expired. ' : ''}The Studio uses your CMS sign-in. Sign in
						there first.
					{:else if gate.state === 'denied'}
						This sign-in can't edit the dataset. The token needs read and write access to Contents
						on the site's repository.
					{:else}
						{gate.message}
					{/if}
				</p>
			</div>
		{/if}
		<p class="absolute bottom-6 text-xs text-muted-foreground">Studio</p>
	</main>
{/if}
