<script>
	let { items } = $props()

	/** The label of one item, trimmed */
	function label(item) {
		return item.name.trim()
	}
</script>

<!-- 🎨 a glyph in the markup is not a comment of the script -->
<ul>
	{#each items as item (item.id)}
		<li>{label(item)}</li>
	{/each}
</ul>

<style>
	/* 🎨 nor is one in the style */
	ul {
		margin: 0;
	}
</style>
