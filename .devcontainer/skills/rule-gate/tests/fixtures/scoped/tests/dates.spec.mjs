// The leaf, directly.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { day } from '../src/model/dates.mjs'

test('day reads the day of the month', () => {
	assert.equal(day(new Date('2026-12-12')), 12)
})
