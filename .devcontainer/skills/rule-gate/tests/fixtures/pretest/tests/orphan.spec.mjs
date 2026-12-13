// Imports a file that does not exist, with no `pretest` anywhere above it.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gone } from './gone.mjs'

test('the gone file is there', () => {
	assert.equal(gone, true)
})
