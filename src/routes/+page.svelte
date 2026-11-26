<script lang="ts">
	import HomePage from '$lib/components/home/HomePage.svelte';
	import home from '$lib/content/home.json';

	let { data } = $props();
</script>

<HomePage {home} news={data.news} />
