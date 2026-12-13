// A bare specifier is loaded as it is : the package's folder does not rewrite it.

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('no preload of another package leaked in', () => {
	assert.equal(globalThis.PRELOADED, undefined)
})
