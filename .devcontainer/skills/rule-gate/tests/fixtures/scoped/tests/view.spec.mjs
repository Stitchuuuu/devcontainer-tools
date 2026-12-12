// The leaf, through the view.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { show } from '../src/view.mjs'

test('show writes the day', () => {
	assert.equal(show(new Date('2026-12-12')), 'day 12')
})

test('a case left for later', { skip: 'no time zone yet' }, () => {})
