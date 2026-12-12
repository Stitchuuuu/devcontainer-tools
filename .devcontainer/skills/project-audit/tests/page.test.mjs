// The code-check page : its five cards from the tree, the files picked by rule,
// WHERE.md compared with the tree, and the page served as the review server does.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { before, test } from 'node:test'
import { measure } from '../measure.mjs'
import { buildCards, pickFiles, twoLevels, whereGaps, writePage } from '../page.mjs'
import { cli, fixtureApp, tempDir } from './helpers.mjs'

const QUESTIONS = [1, 2, 3, 4, 5].map((n) => ({
	question: `Où changer ${n} ?`,
	answer: 'les docs ne le disent pas',
	docs: n === 1 ? 'docs/STACK.md' : undefined,
}))
const scope = { after: (f) => process.on('exit', f) }
let result

before(() => {
	result = measure(fixtureApp(scope), { plans: null })
})

/**
 * One request to the page's handler, as the review server makes it
 * @param {string} dir  The page folder
 * @param {string} route
 * @returns {Promise<{ code: number, type: string, body: string }>}
 */
async function serve(dir, route) {
	const { handle } = await import(path.join(dir, 'draft.mjs'))
	const res = { code: 0, type: '', body: '' }
	await handle(
		{ method: 'GET' },
		{
			/** The status and headers */
			writeHead(code, headers) {
				res.code = code
				res.type = headers['content-type']
			},
			/** The body */
			end(body) {
				res.body = String(body)
			},
		},
		route,
	)
	return res
}

test('five cards, in the order of the page, each with the four answers', () => {
	const cards = buildCards(result, QUESTIONS, 7)
	assert.deepEqual(
		cards.map((c) => c.id),
		['tree', 'where', 'files', 'rules', 'tests'],
	)
	for (const c of cards)
		assert.deepEqual(
			c.options.map((o) => o.id),
			['fine', 'add-rule', 're-order', 'question'],
		)
	assert.match(cards[1].context, /\*\*5\. Où changer 5 \?\*\*/)
	assert.deepEqual(cards[1].files, ['docs/STACK.md'])
	assert.match(cards[3].blocks[0].text, /^format \(Prettier\) {2}1 fichiers hors format, sur 4$/m)
	assert.match(cards[3].blocks[0].text, /^ts\/jsdoc-form +0$/m)
	assert.match(cards[4].blocks[1].text, /^src\/lib\/pad\.mjs\nsrc\/view\/show\.mjs$/)
})

test('the files are picked by rule, distinct, and the random one follows its seed', () => {
	const facts = {
		files: [
			'a/big.mjs',
			'a/used.mjs',
			'a/new.mjs',
			'a/one.mjs',
			'a/two.mjs',
			'a/three.mjs',
			'tests/x.test.mjs',
			'tests/y.test.mjs',
		],
		lines: { 'a/big.mjs': 900, 'a/used.mjs': 10 },
		importers: { 'a/used.mjs': 6, 'a/big.mjs': 1 },
		changed: { 'a/new.mjs': 300, 'tests/y.test.mjs': 200, 'tests/x.test.mjs': 100 },
	}
	const picks = pickFiles(facts, 7)
	assert.deepEqual(
		picks.slice(0, 4).map((p) => p.file),
		['a/big.mjs', 'a/used.mjs', 'a/new.mjs', 'tests/y.test.mjs'],
	)
	assert.equal(picks.length, 5)
	assert.match(picks[4].file, /^(a\/one|a\/two|a\/three)\.mjs$|^tests\/x\.test\.mjs$/)
	assert.match(picks[4].why, /graine 7$/)
	assert.deepEqual(pickFiles(facts, 7), picks)
	const draws = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9].map((seed) => pickFiles(facts, seed)[4].file))
	assert.ok(draws.size > 1, 'another seed draws another file')
})

test('WHERE.md against the tree : the folders it does not name, the paths that are gone', () => {
	const files = ['src/model/a.mjs', 'src/view/b.mjs', 'docs/x.md']
	assert.deepEqual(whereGaps(files, '`src/model` and `src/gone/`'), {
		unnamed: ['docs', 'src/view'],
		dead: ['src/gone'],
	})
	assert.deepEqual(
		twoLevels(files)
			.split('\n')
			.map((l) => l.replace(/ +/g, ' ')),
		['docs/ 1', 'src/ 2', ' src/model/ 1', ' src/view/ 1'],
	)
	assert.equal(
		new Set(
			twoLevels(files)
				.split('\n')
				.map((l) => l.lastIndexOf(' ')),
		).size,
		1,
	)
})

test('the page serves its five cards and the card files only', async (t) => {
	const dir = tempDir(t)
	const out = path.join(dir, 'page')
	const page = writePage(result, { out, questions: QUESTIONS, seed: 7, pages: path.join(dir, 'drafts') })
	assert.equal(page.url, 'http://localhost:25100/drafts/audit-fixture/')
	const data = await serve(out, '/data')
	assert.equal(data.code, 200)
	const cards = JSON.parse(data.body)
	assert.equal(cards.length, 5)
	assert.match(
		cards[0].context,
		/<strong><code>docs\/WHERE.md<\/code><\/strong> : 4 dossiers [^(]*\(<strong>docs<\/strong>, <strong>src\/lib<\/strong>, <strong>src\/view<\/strong>, <strong>tests<\/strong>\) ; 1 chemins [^(]*\(<strong>src\/gone<\/strong>\)/,
	)
	const shown = await serve(out, '/file/docs/STACK.md')
	assert.equal(shown.code, 200)
	assert.equal(shown.body, '# Stack\n\nNode.\n')
	assert.equal((await serve(out, '/file/package.json')).code, 404)
})

test('the CLI refuses a missing folder and a question count other than five', (t) => {
	assert.equal(cli(['measure', '/nowhere/at/all']).code, 2)
	const dir = tempDir(t)
	const bad = path.join(dir, 'q.json')
	fs.writeFileSync(bad, '[]')
	const r = cli(['page', dir, '--out', dir, '--questions', bad])
	assert.equal(r.code, 2)
	assert.match(r.err, /exactly five questions/)
})
