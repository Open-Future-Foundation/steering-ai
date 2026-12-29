<script lang="ts">
	/** The dotted ground of the scroll stories, faint once something stands on it. */
	let { faint = false }: { faint?: boolean } = $props();
</script>

<div
	class={[
		'dots absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none',
		faint && 'opacity-10'
	]}
></div>

<style>
	/* The design's dots: 4 pixels across, 17 apart. */
	.dots {
		background: radial-gradient(circle, var(--color-foreground) 2px, transparent 2.5px) center / 17px 17px;
	}
</style>
