// Three app shapes the audits met : a Python and shell app with fixtures, a
// root plan with checkboxes and plan-side tests, a test-heavy app whose plan is
// done — one fixture each, every row they need asserted with its value.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { before, test } from 'node:test'
import { measure } from '../measure.mjs'
import { pickFiles } from '../page.mjs'
import { cli, commitAll, tempDir, writeTree } from './helpers.mjs'

const NO_GATE = { code: 2, command: 'not run', json: null }
const scope = { after: (f) => process.on('exit', f) }
const MARCH = new Date('2026-03-04T12:00:00Z')

/**
 * A text of n lines
 * @param {number} n
 * @param {string} line
 * @returns {string}
 */
const lines = (n, line) => `${line}\n`.repeat(n)

/**
 * The value of one row of one axis of a result
 * @param {object} result
 * @param {string} axis
 * @param {RegExp} what
 * @returns {string}
 */
function value(result, axis, what) {
	const row = result.axes.find((a) => a.name === axis).rows.find((r) => what.test(r.what))
	assert.ok(row, `${axis} has a row ${what}`)
	return row.value
}

/**
 * Whether an axis has a row
 * @param {object} result
 * @param {string} axis
 * @param {RegExp} what
 * @returns {boolean}
 */
function has(result, axis, what) {
	return result.axes.find((a) => a.name === axis).rows.some((r) => what.test(r.what))
}

let python
let remote
let done

before(() => {
	// A Python and shell app : fixtures, a benchmark folder of its own, a git-ignored bench.
	const app = path.join(tempDir(scope), 'studio')
	writeTree(app, {
		'.gitignore': 'bench/\n',
		'package.json': '{ "type": "module", "scripts": { "test": "node --test" } }\n',
		'CLAUDE.md': '# Rules\n',
		'.claude/rules/style.md': '# Style\n',
		'template/.claude/CLAUDE.md': '# The guide shipped to users\n',
		'scripts/gateway.py': lines(10, 'x = 1'),
		'scripts/run.sh': lines(4, 'echo run'),
		'scripts/menu.zsh': lines(2, 'echo menu'),
		'claude-ll/cli.mjs': lines(3, 'export const a = 1'),
		'tests/cli.test.mjs': "import { a } from '../claude-ll/cli.mjs'\nimport 'node:test'\nvoid a\n",
		'tests/gateway.test.py': lines(3, 'assert True'),
		'tests/run-all.sh': lines(2, 'bash tests/x.sh'),
		'tests/fixtures/agents/big.mjs': lines(50, 'export const big = 1'),
		'tests/fixtures/agents/CLAUDE.md': '# A fixture agent\n',
		'scripts/quality-tasks/t1/solve.py': lines(40, 'y = 2'),
		'scripts/quality-tasks/t1/CLAUDE.md': '# A task\n',
		'scripts/quality-tasks/t1/app.test.mjs': lines(5, 'void 0'),
		'bench/huge.mjs': lines(100, 'export const h = 1'),
	})
	commitAll(app)
	const studioPlans = tempDir(scope)
	writeTree(studioPlans, {
		'POST-REBOOT.md':
			'# After a reboot\n\n| # | Check | Command |\n|---|---|---|\n| R1 | Ollama up | `wtf check` |\n| R2 | Gateway up | ✅ done |\n| R3 | Keys | `wtf keys` |\n',
		'studio/STATUS.md': '| # | Status |\n|---|---|\n| 1 | 🚧 |\n',
		'studio/HOST-CHECKS.md':
			'# Host checks\n\n- **6 — tokens/s** : measured\n  on a long turn.\n- **1 — sandbox** : ✅ done\n- **Gateway open mode off**\n',
	})
	python = measure(app, { plans: studioPlans, recaps: tempDir(scope), gate: NO_GATE, kept: ['scripts/quality-tasks/'] })

	// A root plan : STATUS.md at the plans folder's top, checkboxes, a suite importing the app, CI on one package.
	const parent = tempDir(scope)
	const remoteApp = path.join(parent, 'apps/remote')
	writeTree(remoteApp, {
		'server/package.json': '{ "scripts": { "test": "node --test" } }\n',
		'server/src/peer.mjs': '/** A peer */\nexport const peer = 1\n',
		'server/test/peer.test.mjs': "import { peer } from '../src/peer.mjs'\nvoid peer\n",
		'web/package.json': '{ "scripts": { "test": "node --test" } }\n',
		'web/src/view.mjs': '/** A view */\nexport const view = 1\n',
		'web/test/view.test.mjs': "import { view } from '../src/view.mjs'\nvoid view\n",
		'deploy/agent.sh': lines(6, 'echo agent'),
		'deploy/Bar.swift': lines(4, 'let a = 1'),
		'.github/workflows/pages.yml':
			"name: pages\non:\n  push:\n    paths: ['web/**']\njobs:\n  build:\n    runs-on: ubuntu-latest\n    defaults:\n      run:\n        working-directory: web\n    steps:\n      - uses: actions/checkout@v7\n      - run: npm ci\n      - run: npm test\n      - run: npm run build\n  deploy:\n    needs: build\n    steps:\n      - uses: actions/deploy-pages@v5\n",
	})
	commitAll(remoteApp)
	const remotePlans = path.join(parent, 'plans/remote')
	writeTree(remotePlans, {
		'STATUS.md':
			'| # | Status |\n|---|---|\n| 7 | 📋 |\n| 6 | ✅ |\n\n## TODO\n\n- [ ] Rotate the token\n- [x] Reload frpc\n- [ ] Smoke 6\n',
		'LOG.md': '# Log\n',
		'TEST-PLAN-1.md': '# Test plan\n\n- [ ] S2 · [ ] S3\n- [ ] A1\n',
		'UPDATE-6.2.md': '# Update\n\n- [ ] Deploy\n',
		'sessions/s1.md': 'Do it.\n',
		'suites/node-loop.test.mjs': "import { start } from './fake-server.mjs'\nimport 'node:test'\nvoid start\n",
		'suites/fake-server.mjs':
			"import { peer } from '../../../apps/remote/server/src/peer.mjs'\nexport const start = peer\n",
		'suites/agent.py': lines(7, 'z = 3'),
	})
	for (const f of ['STATUS.md', 'LOG.md', 'TEST-PLAN-1.md', 'UPDATE-6.2.md'])
		fs.utimesSync(path.join(remotePlans, f), MARCH, MARCH)
	remote = measure(remoteApp, { plans: remotePlans, recaps: tempDir(scope), gate: NO_GATE })

	// A finished plan whose cells carry an older mark, its recap named for the project, a backups folder.
	const doneApp = path.join(tempDir(scope), 'anim')
	writeTree(doneApp, { 'src/a.mjs': '/** A */\nexport const a = 1\n' })
	commitAll(doneApp)
	const donePlans = path.join(tempDir(scope), 'anim')
	writeTree(donePlans, {
		'release-0-1/STATUS.md': '| # | Status |\n|---|---|\n| 1 | ✅ (was : 🚧) |\n| 2 | ✅ |\n| 3 | 📋 → ✅ moved |\n',
		'release-0-1/LOG.md': '# Log\n',
		'backups/state-1/notes.json': '{}\n',
		'release-0-1-1/proof.md': 'A proof.\n',
	})
	const recaps = tempDir(scope)
	fs.mkdirSync(path.join(recaps, 'anim'))
	done = measure(doneApp, { plans: donePlans, recaps, gate: NO_GATE })
})

test('fixtures and a kept folder of its own : counted apart, out of the live counts and the picks', () => {
	assert.equal(value(python, 'Layout', /^Fixture code/), '3 files, 95 lines : scripts/quality-tasks, tests/fixtures')
	assert.ok(!Object.keys(python.facts.lines).some((f) => /fixtures|quality-tasks/.test(f)))
	assert.ok(!python.facts.files.some((f) => f.startsWith('bench/')), 'git-ignored bench/ is not listed')
	for (const seed of [1, 2, 3, 4, 5, 6, 7, 8])
		assert.ok(pickFiles(python.facts, seed).every((p) => !/fixtures|quality-tasks/.test(p.file)))
})

test('agent rule files : dot folders read, fixtures out, a template’s guide listed apart', () => {
	assert.equal(value(python, 'Rules', /^Agent rule files \(/), '2 : .claude/rules/style.md, CLAUDE.md')
	assert.equal(value(python, 'Rules', /^Agent rule files shipped/), '1 : template/.claude/CLAUDE.md')
})

test('Python and shell : a Layout row, the largest files, the share the gate does not measure', () => {
	assert.equal(
		value(python, 'Layout', /^Code the kit does not judge/),
		'5 files, 21 lines : Python 2 files 13 lines · shell 3 files 8 lines',
	)
	assert.match(value(python, 'Layout', /^Largest/), /^scripts\/gateway\.py 10 · scripts\/run\.sh 4 · /)
	assert.equal(value(python, 'Gate', /^Live code the kit does not judge/), '21 of 27 live code lines (78 %)')
	assert.equal(python.facts.lines['scripts/gateway.py'], 10)
})

test('a suite the kit does not run is named, with its command, and not measured', () => {
	assert.equal(
		value(python, 'Tests', /^Suites the kit does not run/),
		'not measured — 1 : `bash tests/run-all.sh` (tests/run-all.sh)',
	)
	assert.equal(value(python, 'Tests', /^Test files in other languages/), '2 : Python 1 · shell 1')
})

test('host steps : R<n> rows and bullets read as steps', () => {
	assert.equal(value(python, 'Plans', /^Host steps `POST-REBOOT\.md`/), '2 of 3 pending')
	assert.equal(value(python, 'Plans', /^Host steps `studio\/HOST-CHECKS\.md`/), '2 of 3 pending')
})

test('a root plan : its subfolders belong to it, its boxes and test plans counted', () => {
	assert.equal(value(remote, 'Plans', /^Plan folders with no STATUS/), '0')
	assert.match(value(remote, 'Plans', /^`\.`/), /^2 rows : 1 ✅ · 0 🚧 · 1 📋/)
	assert.equal(value(remote, 'Plans', /^Open boxes `STATUS\.md`/), '2 open · 1 ticked')
	assert.equal(value(remote, 'Plans', /^Open boxes `TEST-PLAN-1\.md`/), '3 open · 0 ticked')
	assert.equal(value(remote, 'Plans', /^Open boxes `UPDATE-6\.2\.md`/), '1 open · 0 ticked')
})

test('plan age : the newest `.md` of each plan folder', () => {
	assert.equal(value(remote, 'Plans', /^Last written/), '. 2026-03-04')
})

test('a plan-side test importing the app is listed, never run', () => {
	assert.equal(
		value(remote, 'Tests', /^Plan-side tests importing the app/),
		'1 : suites/node-loop.test.mjs (with suites/fake-server.mjs) — 2 files, 5 lines, not run',
	)
})

test('CI : what each workflow tests, and the packages no workflow tests', () => {
	assert.equal(value(remote, 'Tests', /^CI `\.github\/workflows\/pages\.yml`/), '`npm test` in web/')
	assert.equal(value(remote, 'Tests', /^Packages whose tests no workflow runs/), '1 : server/package.json')
	assert.ok(!has(python, 'Tests', /^Packages whose tests no workflow runs/), 'no workflow, no row')
	assert.equal(
		value(remote, 'Layout', /^Code the kit does not judge/),
		'2 files, 10 lines : shell 1 files 6 lines · Swift 1 files 4 lines',
	)
})

test('the first mark of a cell decides ; the recap is found by the project’s name ; a backups folder is no plan', () => {
	assert.equal(value(done, 'Plans', /^`release-0-1`/), '3 rows : 2 ✅ · 0 🚧 · 1 📋 · 0 ⚠ — not finished')
	assert.equal(value(done, 'Plans', /^Plan folders with no STATUS/), '1 : release-0-1-1')
	assert.equal(value(done, 'Plans', /^Copy folders/), '1 : backups')
})

test('a finished plan whose recap carries the project’s name has its recap', (t) => {
	const plans = path.join(tempDir(t), 'plans-of-anim')
	writeTree(plans, { 'release-0-1/STATUS.md': '| # | Status |\n|---|---|\n| 1 | ✅ |\n' })
	const recaps = tempDir(t)
	fs.mkdirSync(path.join(recaps, 'anim'))
	const found = measure(done.app, { plans, recaps, gate: NO_GATE })
	assert.equal(value(found, 'Plans', /^`release-0-1`/), '1 rows : 1 ✅ · 0 🚧 · 0 📋 · 0 ⚠ — recap written')
})

test('recent and random picks among source files ; the test card keeps its own', () => {
	const facts = {
		files: ['src/a.mjs', 'src/b.mjs', 'test/1.test.mjs', 'test/2.test.mjs', 'test/helper.mjs'],
		lines: { 'src/a.mjs': 90, 'src/b.mjs': 10 },
		importers: { 'src/b.mjs': 3 },
		changed: { 'test/2.test.mjs': 500, 'test/helper.mjs': 400, 'src/b.mjs': 300, 'src/a.mjs': 100 },
	}
	for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
		const picks = pickFiles(facts, seed)
		const recent = picks.find((p) => p.why === 'le plus récemment changé')
		assert.equal(recent?.file ?? null, null, 'both sources are already picked : no test stands in')
		assert.equal(picks.find((p) => /^un test/.test(p.why)).file, 'test/2.test.mjs')
		assert.ok(!picks.some((p) => p.why.startsWith('tiré') && p.file.startsWith('test/')))
	}
	const more = { ...facts, files: [...facts.files, 'src/c.mjs'], changed: { ...facts.changed, 'src/c.mjs': 200 } }
	assert.equal(pickFiles(more, 1).find((p) => p.why === 'le plus récemment changé').file, 'src/c.mjs')
})

test('a saved run of an older program still renders and still picks', (t) => {
	const old = { ...python, facts: { ...python.facts } }
	delete old.facts.live
	const file = path.join(tempDir(t), 'measures.json')
	fs.writeFileSync(file, JSON.stringify(old))
	const r = cli(['measure', python.app, '--measures', file])
	assert.equal(r.code, 0, r.err)
	assert.equal(pickFiles(old.facts, 3)[0].file, 'claude-ll/cli.mjs')
})

test('measure --json prints JSON alone, the gate run from outside included', (t) => {
	const app = path.join(tempDir(t), 'tiny')
	writeTree(app, { 'src/a.mjs': '/** A */\nexport const a = 1\n' })
	commitAll(app)
	const r = cli(['measure', app, '--json', '--plans', tempDir(t)])
	assert.equal(r.code, 0, r.err)
	const parsed = JSON.parse(r.out)
	assert.ok(parsed.facts.gate.json, 'the gate JSON is parsed from stdout whole')
})
