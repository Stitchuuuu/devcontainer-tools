// The seed data : no import reaches it, a `map` line does.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

test('the seed is a list', () => {
	assert.ok(Array.isArray(JSON.parse(fs.readFileSync('data/seed.json', 'utf8'))))
})
