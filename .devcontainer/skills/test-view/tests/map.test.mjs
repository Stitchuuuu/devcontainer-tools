import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { mapOf, notTestedOf, renderMap } from '../map.mjs'

/**
 * A throw-away app (no git : the tree is walked).
 * @param {import('node:test').TestContext} t
 * @param {Record<string, string>} files
 * @returns {string}
 */
function app(t, files) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'test-view-map-'))
	t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
	for (const name in files) {
		fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
		fs.writeFileSync(path.join(dir, name), files[name])
	}
	return dir
}

const TREE = {
	'package.json': '{ "name": "demo" }',
	'server/chat.mjs': "import { log } from './log.mjs'\nexport const chat = () => log()\n",
	'server/log.mjs': 'export const log = () => 1\n',
	'server/unused.mjs': 'export const x = 1\n',
	'web/app.js': 'export const app = 1\n',
	'scripts/tool.sh': 'echo hi\n',
	'test/chat.test.mjs': "import { chat } from '../server/chat.mjs'\n",
	'test/dom.test.mjs': "const html = read('web', 'app.js')\n",
	'docs/TESTING.md':
		'# Testing\n\n## Not tested\n\n- **The images** : no test builds the\n  Dockerfile. Second sentence.\n- The real export.\n\n## Other\n\n- not a statement\n',
}

test('by top folder when the app has no map : reached through imports and by name, the rest listed', (t) => {
	const map = mapOf(app(t, TREE))
	assert.equal(map.from, 'dossiers du code')
	const server = map.features.find((f) => f.name === 'server')
	assert.deepEqual(
		server.files.map((f) => [f.file, f.tests]),
		[
			['server/chat.mjs', ['test/chat.test.mjs']],
			['server/log.mjs', ['test/chat.test.mjs']],
			['server/unused.mjs', []],
		],
	)
	// log.mjs is reached through chat.mjs, but only chat.test.mjs aims at the server.
	assert.deepEqual(server.tests, ['test/chat.test.mjs'])
	assert.deepEqual(map.features.find((f) => f.name === 'web').files, [
		{ file: 'web/app.js', tests: ['test/dom.test.mjs'] },
	])
	assert.deepEqual(map.unreached, ['scripts/tool.sh', 'server/unused.mjs'])
	assert.deepEqual(map.notTested, {
		from: 'docs/TESTING.md',
		items: ['The images : no test builds the Dockerfile.', 'The real export.'],
	})
	const screen = renderMap(map, 200)
	assert.match(
		screen,
		/^demo — ce qui est testé, par fonctionnalité \(d’après dossiers du code\) · 2 fichiers de test$/m,
	)
	assert.match(screen, /^server {4}█{11}░{5} {4}2\/3 {3}fichiers atteints · 1 fichiers de test$/m)
	assert.match(screen, /^ {2}server {4}server\/unused\.mjs$/m)
	assert.match(screen, /^ {2}- The images : no test builds the Dockerfile\.$/m)
})

test('features.json : its features own the files (a folder entry ends in /), the rest is « hors carte »', (t) => {
	const dir = app(t, {
		...TREE,
		'docs/features/features.json': JSON.stringify({
			features: { chat: { files: ['server/chat.mjs', 'server/log.mjs'] }, page: { files: ['web/'] } },
			shared: { files: ['scripts/tool.sh'] },
		}),
	})
	const map = mapOf(dir)
	assert.equal(map.from, 'docs/features/features.json')
	assert.deepEqual(
		map.features.map((f) => [f.name, f.files.map((x) => x.file)]),
		[
			['chat', ['server/chat.mjs', 'server/log.mjs']],
			['page', ['web/app.js']],
			['shared', ['scripts/tool.sh']],
			['(hors carte)', ['server/unused.mjs']],
		],
	)
})

test('test/<feature>/ folders : a feature is what its folder reaches, and its tests are the folder', (t) => {
	const tree = { ...TREE }
	delete tree['test/chat.test.mjs']
	delete tree['test/dom.test.mjs']
	tree['test/chat/send.test.mjs'] = "import { chat } from '../../server/chat.mjs'\n"
	tree['test/chat/helpers.mjs'] = 'export const h = 1\n'
	tree['test/page/dom.test.mjs'] = "read('web', 'app.js')\n"
	const map = mapOf(app(t, tree))
	assert.equal(map.from, 'test/<dossier>/')
	const chat = map.features.find((f) => f.name === 'chat')
	assert.deepEqual(
		chat.files.map((f) => f.file),
		['server/chat.mjs', 'server/log.mjs'],
	)
	assert.deepEqual(chat.tests, ['test/chat/send.test.mjs'])
	assert.deepEqual(map.features.find((f) => f.name === 'page').tests, ['test/page/dom.test.mjs'])
	assert.deepEqual(
		map.features.find((f) => f.name === '(aucun dossier de test)').files.map((f) => f.file),
		['scripts/tool.sh', 'server/unused.mjs'],
	)
})

test('a TESTING page in French : « Non testé » heading', () => {
	assert.deepEqual(notTestedOf('## Ce qui est testé\n\n* La 3D. Rien.\n'), [])
	assert.deepEqual(notTestedOf('## Ce qui n’est pas testé\n\n* La 3D. Rien.\n'), ['La 3D.'])
	assert.deepEqual(notTestedOf('## Non testé\n\n* La 3D. Rien.\n'), ['La 3D.'])
})
