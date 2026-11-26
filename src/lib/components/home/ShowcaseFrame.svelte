<script lang="ts">
	/**
	 * The homepage's framed picture: a white mat inside a black hairline,
	 * dropped on a hard black shadow. The explore views and the essay covers
	 * share it, each keeping its own proportions. With no image it stays an
	 * empty frame.
	 *
	 * A video plays silently on a loop while it is on screen, and rests on its
	 * first frame for readers who ask for less motion.
	 */
	let { image, aspect }: { image?: string; aspect: 'view' | 'essay' } = $props();

	// The CMS preview hands over unsaved uploads as blob addresses with the file's name after a #.
	const isVideo = $derived(!!image && /\.(mp4|webm|mov)([?#]|$)/i.test(image));

	let video = $state<HTMLVideoElement>();

	$effect(() => {
		const el = video;
		if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const observer = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting) el.play().catch(() => {});
			else el.pause();
		});
		observer.observe(el);
		return () => observer.disconnect();
	});
</script>

<div class="w-full border-2 border-foreground bg-background p-2.5 shadow-hard">
	<div class="w-full overflow-hidden {aspect === 'view' ? 'aspect-view' : 'aspect-essay'}">
		{#if image && isVideo}
			<video
				bind:this={video}
				src={image}
				muted
				loop
				playsinline
				preload="metadata"
				aria-hidden="true"
				class="size-full object-cover"
			></video>
		{:else if image}
			<img src={image} alt="" class="size-full object-cover" loading="lazy" />
		{/if}
	</div>
</div>
