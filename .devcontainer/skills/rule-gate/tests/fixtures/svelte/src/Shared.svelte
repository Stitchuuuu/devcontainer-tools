<script module>
	export function count(list) {
		return list.length
	}
</script>

<script lang="ts">
	let { list }: { list: string[] } = $props()

	/** The list's size, in words */
	function size(): string {
		return `${count(list)} items`
	}
</script>

<p>{size()}</p>
