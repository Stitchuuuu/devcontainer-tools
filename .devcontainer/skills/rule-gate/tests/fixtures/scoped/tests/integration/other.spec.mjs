// The unrelated file, at the integration layer.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { twice } from '../../src/other.mjs'

test('twice doubles', () => {
	assert.equal(twice(2), 4)
})
