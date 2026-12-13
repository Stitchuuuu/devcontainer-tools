<script module>
	/** How loud a shout is */
	export const LOUDNESS = 3
</script>

<!-- a <script> block below : // 🎨 is markup, not a comment of the script -->
<script>
	let { name } = $props()

	function shout() {
		return name.toUpperCase().repeat(LOUDNESS)
	}
</script>

<p>{shout()}</p>
