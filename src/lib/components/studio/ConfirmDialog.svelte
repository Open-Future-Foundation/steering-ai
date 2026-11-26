<script lang="ts">
	import * as AlertDialog from '$lib/components/ui/alert-dialog';
	import { asker, type Question } from '$lib/studio/confirm.svelte';

	// The words stay up while the dialog fades out, after the question is answered.
	let shown = $state.raw<Question | null>(null);
	$effect(() => {
		if (asker.current) shown = asker.current;
	});
</script>

<AlertDialog.Root open={!!asker.current} onOpenChange={(open) => !open && asker.answer(false)}>
	<AlertDialog.Content size="sm">
		<AlertDialog.Header>
			<AlertDialog.Title>{shown?.title}</AlertDialog.Title>
			{#if shown?.description}
				<AlertDialog.Description class="text-pretty">{shown.description}</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
			<AlertDialog.Action
				variant={shown?.destructive ? 'destructive' : 'default'}
				onclick={() => asker.answer(true)}
			>
				{shown?.action}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
