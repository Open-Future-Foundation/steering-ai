<script lang="ts">
	import ContentPage from '$lib/components/article/ContentPage.svelte';

	let { data } = $props();
</script>

<ContentPage page={data.page} />
