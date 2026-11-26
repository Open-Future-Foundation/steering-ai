<script lang="ts" module>
	/**
	 * The marks a circle can carry, as the keys and the panel draw them. Money:
	 * a thick ring of fine ticks is committed, a dashed rim announced. Status:
	 * a tinted disc is active, an outline with a diamond inside is proposed,
	 * hatched is no longer active, each with a plain solid rim.
	 */
	type Mark = 'committed' | 'announced' | 'active' | 'proposed' | 'past';
</script>

<script lang="ts">
	let {
		mark,
		color = 'var(--color-foreground)',
		size = 16,
		class: className = ''
	}: { mark: Mark; color?: string; size?: number; class?: string } = $props();

	const uid = $props.id();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 16 16"
	aria-hidden="true"
	class="shrink-0 overflow-visible {className}"
>
	{#if mark === 'committed'}
		<!-- A thick ring of fine ticks, so committed money never reads as the plain rim of an active entity. -->
		<circle
			cx="8"
			cy="8"
			r="5.75"
			fill="var(--color-background)"
			stroke={color}
			stroke-width="4.5"
			pathLength="48"
			stroke-dasharray="1 1"
		/>
	{:else if mark === 'announced'}
		<circle
			cx="8"
			cy="8"
			r="7"
			fill="var(--color-background)"
			stroke={color}
			stroke-width="2"
			stroke-dasharray="2.75 2.75"
		/>
	{:else if mark === 'active'}
		<!-- Status marks share a solid rim; the fill says which status it is. -->
		<circle cx="8" cy="8" r="7" fill={color} fill-opacity="0.2" stroke={color} stroke-opacity="0.5" stroke-width="2" />
	{:else if mark === 'proposed'}
		<circle cx="8" cy="8" r="7" fill="var(--color-background)" stroke={color} stroke-opacity="0.5" stroke-width="2" />
		<path d="M8 4L12 8L8 12L4 8Z" fill={color} />
	{:else}
		<defs>
			<pattern
				id="past-{uid}"
				width="3.5"
				height="3.5"
				patternUnits="userSpaceOnUse"
				patternTransform="rotate(45)"
			>
				<line x1="0" y1="0" x2="0" y2="3.5" stroke={color} stroke-width="1" />
			</pattern>
		</defs>
		<circle cx="8" cy="8" r="7" fill="url(#past-{uid})" fill-opacity="0.75" stroke={color} stroke-opacity="0.5" stroke-width="2" />
	{/if}
</svg>
