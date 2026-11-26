<script lang="ts">
	import { CATEGORIES } from '$lib/graph/build';
	import type { CategoryId } from '$lib/graph/types';

	let { category }: { category: CategoryId } = $props();
</script>

<span
	class="size-2 shrink-0 rounded-full"
	style:background-color={CATEGORIES.find((c) => c.id === category)?.color}
></span>
