// The page at phone width : long paths and code wrap inside a card, the file
// excerpts keep their own horizontal scroll.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { writePage } from '../page.mjs'
import { tempDir } from './helpers.mjs'

test('the written page wraps paths and code in cards, excerpts scroll on their own', (t) => {
	const dir = tempDir(t)
	const result = { app: dir, facts: { files: [], lines: {}, importers: {}, changed: {}, unreached: [], gate: {} } }
	const questions = [1, 2, 3, 4, 5].map((n) => ({ question: `Q${n}`, answer: 'a' }))
	writePage(result, { out: path.join(dir, 'page'), questions, seed: 1, pages: path.join(dir, 'drafts') })
	const html = fs.readFileSync(path.join(dir, 'page/page.html'), 'utf8')
	assert.match(html, /\.card \{[^}]*overflow-wrap: anywhere/)
	assert.match(html, /\.card code \{[^}]*overflow-wrap: anywhere/)
	assert.match(html, /details\.block pre \{[^}]*overflow: auto[^}]*white-space: pre[;\s]/)
	assert.match(html, /details\.block pre \{[^}]*overflow-wrap: normal/)
})
