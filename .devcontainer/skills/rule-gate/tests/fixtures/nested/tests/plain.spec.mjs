// A test that runs no git.

import assert from 'node:assert/strict'
import { test } from 'node:test'

test('one is one', () => {
	assert.equal(1, 1)
})
