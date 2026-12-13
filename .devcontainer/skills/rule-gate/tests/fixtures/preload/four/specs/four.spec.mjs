// A package with no flag runs as before.

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('no preload ran', () => {
	assert.equal(globalThis.PRELOADED, undefined)
})
