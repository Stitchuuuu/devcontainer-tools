// Imports a file that only the package's `pretest` would create.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linked } from '../linked.mjs'

test('the linked file is there', () => {
	assert.equal(linked, true)
})
