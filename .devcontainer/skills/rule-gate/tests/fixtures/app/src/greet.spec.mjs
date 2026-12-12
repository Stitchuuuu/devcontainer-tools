// The greeting names the person.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { greet } from './greet.mjs'

test('greet names the person', () => {
	assert.equal(greet('Kev'), 'hello Kev')
})
