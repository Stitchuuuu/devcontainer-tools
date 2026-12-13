// Passes only when the package's `--import` ran before it.

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('the preload of package one ran', () => {
	assert.equal(globalThis.PRELOADED, 'one')
})
