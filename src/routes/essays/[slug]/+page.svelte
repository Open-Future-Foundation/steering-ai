<script lang="ts">
	import EssayPage from '$lib/components/article/EssayPage.svelte';

	let { data } = $props();
</script>

<EssayPage essay={data.essay} more={data.more} />
