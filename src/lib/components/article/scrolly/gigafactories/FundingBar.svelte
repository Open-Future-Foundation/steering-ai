<script lang="ts">
	import type { Funding } from '$lib/content';
	import publicHatch from '$lib/assets/scrolly/gigafactories/bar-public.svg?url';
	import privateHatch from '$lib/assets/scrolly/gigafactories/bar-private.svg?url';

	/** Public against private money, each as wide as its amount, with the secured part of the public money filled in. */
	let { public: pub, private: priv }: Funding = $props();

	const amount = (n?: number) => Math.max(0, n ?? 0);
	const secured = $derived(
		amount(pub?.amount) ? Math.min(100, (100 * amount(pub?.secured)) / amount(pub?.amount)) : 0
	);
</script>

{#snippet part(label: string | undefined, note: string | undefined, hatch: string, filled = 0)}
	<div class="border-l border-brand-grey">
		<div class="h-10 bg-left" style:background-image={`url("${hatch}")`}>
			{#if filled}<div class="h-full bg-brand-orange/60" style:width="{filled}%"></div>{/if}
		</div>
		<p class="px-2.5 pt-2 text-sm leading-tight">
			<strong class="block font-bold">{label}</strong>
			{note}
		</p>
	</div>
{/snippet}

<div
	class="grid font-sans"
	style:grid-template-columns="minmax(0, {amount(pub?.amount) || 1}fr) minmax(0, {amount(priv?.amount) || 1}fr)"
>
	{@render part(pub?.label, pub?.note, publicHatch, secured)}
	{@render part(priv?.label, priv?.note, privateHatch)}
</div>
