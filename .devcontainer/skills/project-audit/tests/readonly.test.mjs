// The audit writes nothing inside the audited app : git's status and a file
// listing of the fixture app are identical before and after both commands.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { cli, fixtureApp, snapshot, tempDir } from './helpers.mjs'

const QUESTIONS = [1, 2, 3, 4, 5].map((n) => ({ question: `Où changer ${n} ?`, answer: 'les docs ne le disent pas' }))

test('measure and page leave the audited app exactly as they found it', (t) => {
	const app = fixtureApp(t)
	const work = tempDir(t)
	const before = snapshot(app)

	const measured = cli(['measure', app, '--json'])
	assert.equal(measured.code, 0, measured.err)
	const measures = path.join(work, 'measures.json')
	fs.writeFileSync(measures, measured.out)
	assert.equal(cli(['measure', app]).code, 0)

	const questions = path.join(work, 'where.json')
	fs.writeFileSync(questions, JSON.stringify(QUESTIONS))
	const out = path.join(work, 'page')
	const pages = path.join(work, 'drafts')
	const paged = cli([
		'page',
		app,
		'--out',
		out,
		'--questions',
		questions,
		'--measures',
		measures,
		'--seed',
		'7',
		'--pages',
		pages,
	])
	assert.equal(paged.code, 0, paged.err)
	assert.equal(cli(['page', app, '--out', out, '--questions', questions, '--seed', '7', '--pages', pages]).code, 0)

	assert.equal(snapshot(app), before)
	assert.deepEqual(fs.readdirSync(out).sort(), ['cards.mjs', 'draft.mjs', 'page.html'])
	assert.ok(fs.existsSync(path.join(pages, 'audit-fixture/draft.mjs')))
})

test('a planted write in the app would be seen by the snapshot', (t) => {
	const app = fixtureApp(t)
	const before = snapshot(app)
	fs.writeFileSync(path.join(app, 'src/model/sum.mjs'), 'changed\n')
	assert.notEqual(snapshot(app), before)
})
