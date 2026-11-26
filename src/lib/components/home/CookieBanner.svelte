<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { consent } from '$lib/consent/consent.svelte.js';
	import { DRAWER_IN, DRAWER_OUT, fromBelow } from '$lib/motion';

	/**
	 * Asks once about analytics cookies, as an editorial card in the page's
	 * left margin (on a phone, the tour card's size and place, at the foot on
	 * the right), and leaves when answered. Both answers are drawn alike, so
	 * neither is the one the page nudges towards. The footer's "Cookies" link
	 * brings it back.
	 */
</script>

{#if consent.open}
	<aside
		aria-label="Cookies"
		class="fixed inset-x-gutter bottom-safe-bottom z-40 ml-auto flex max-w-80 flex-col items-start gap-4 border-2 border-foreground bg-background px-4 py-3 text-foreground shadow-hard sm:right-auto sm:ml-0 sm:w-121 sm:max-w-none sm:gap-6 sm:px-6 sm:py-5"
		in:fromBelow={DRAWER_IN}
		out:fromBelow={DRAWER_OUT}
	>
		<p class="font-sans text-sm leading-snug sm:text-base">
			We’d like to use analytics cookies to see how the Observatory is used. Nothing is set until
			you agree, and you can change your mind at any time from the footer.
		</p>
		<div class="flex gap-5">
			<Button variant="cta" size="cta" onclick={() => consent.grant()}>Accept</Button>
			<Button variant="cta" size="cta" onclick={() => consent.deny()}>Decline</Button>
		</div>
	</aside>
{/if}
