// Passes only when the package's `-r` ran before it, and not package one's preload.

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('the preload of package two ran', () => {
	assert.equal(globalThis.PRELOADED, 'two')
})
