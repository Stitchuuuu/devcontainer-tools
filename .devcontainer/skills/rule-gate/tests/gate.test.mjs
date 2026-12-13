// The wiring end to end : the kit installed into a git copy of the fixture app,
// one breach planted per step of the gate — red with the step named, green
// once fixed — and the pre-commit hook refusing a commit on a breach.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { GATE, ROOT, git, gitEnv, linkModules, run, tempCopy, tempRepo } from './helpers.mjs'

const CLI = path.join(ROOT, 'rule-gate.mjs')

/**
 * The fixture app as a git repository with the kit installed and committed.
 * @param {import('node:test').TestContext} t
 * @returns {string}
 */
function installed(t) {
	const app = tempCopy(t, 'app')
	git(app, 'init', '-q')
	const { code, out } = run(app, CLI, ['install', app])
	assert.equal(code, 0, out)
	linkModules(app)
	fs.writeFileSync(path.join(app, '.gitignore'), 'node_modules\n')
	git(app, 'add', '-A')
	git(app, 'commit', '-q', '-m', 'the app, with its kit')
	return app
}

/**
 * `npm run gate -- --base HEAD` in the app.
 * @param {string} app
 * @returns {{ code: number | null, out: string }}
 */
function npmGate(app) {
	const result = spawnSync('npm', ['run', '--silent', 'gate', '--', '--base', 'HEAD'], { cwd: app, encoding: 'utf8' })
	return { code: result.status, out: result.stdout + result.stderr }
}

/**
 * Plants a breach, sees the gate red on its step, puts the file back.
 * @param {string} app
 * @param {string} file
 * @param {(text: string) => string} breach
 * @returns {string} What the red run printed
 */
function redOnce(app, file, breach) {
	const at = path.join(app, file)
	const before = fs.readFileSync(at, 'utf8')
	fs.writeFileSync(at, breach(before))
	const red = npmGate(app)
	fs.writeFileSync(at, before)
	assert.equal(red.code, 1, red.out)
	return red.out
}

test('install writes the gate script and a pre-commit hook', (t) => {
	const app = installed(t)
	const manifest = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'))
	assert.equal(manifest.scripts.gate, 'node tools/gate/gate.mjs')
	const hook = fs.readFileSync(path.join(app, '.git/hooks/pre-commit'), 'utf8')
	assert.match(hook, /^exec node tools\/gate\/gate\.mjs --staged$/m)
	assert.equal(fs.statSync(path.join(app, '.git/hooks/pre-commit')).mode & 0o111, 0o111)
})

test('npm run gate is red on each step with the step named, green once fixed', (t) => {
	const app = installed(t)
	const green = npmGate(app)
	assert.equal(green.code, 0, green.out)
	assert.match(green.out, /\ngate : green\n$/)

	const format = redOnce(app, 'src/greet.mjs', (text) => text.replace("'hello'", "'hello';"))
	assert.match(format, /^format — 1 file\(s\) refused/m)
	assert.match(format, /\ngate : RED — format\n$/)

	const style = redOnce(app, 'src/greet.mjs', (text) => `${text}\nexport function bare() {\n\treturn 1\n}\n`)
	assert.match(style, /^ts\/jsdoc-form — 1 refused\n {2}src\/greet\.mjs:16/m)
	assert.match(style, /\ngate : RED — style\n$/)

	const refs = redOnce(app, 'docs/guide.md', (text) => `${text}\nThe greeting is built in \`src/greet.mjs:99\`.\n`)
	assert.match(refs, /^FAIL {2}docs\/guide\.md:\d+ -> src\/greet\.mjs:99 — src\/greet\.mjs has only 15 lines$/m)
	assert.match(refs, /\ngate : RED — doc refs\n$/)

	const tests = redOnce(app, 'src/greet.spec.mjs', (text) => text.replace("'hello Kev'", "'hi Kev'"))
	assert.match(tests, /^ {4}› greet names the person$/m)
	assert.match(tests, /\ngate : RED — tests\n$/)

	const again = npmGate(app)
	assert.equal(again.code, 0, again.out)
	assert.match(again.out, /\ngate : green\n$/)
})

test('the pre-commit hook refuses a commit on a breach, and lets the fixed one through', (t) => {
	const app = installed(t)
	const head = git(app, 'rev-parse', 'HEAD')
	const file = path.join(app, 'src/greet.mjs')
	const before = fs.readFileSync(file, 'utf8')
	fs.writeFileSync(file, before.replace("'hello'", "'hello';"))
	git(app, 'add', 'src/greet.mjs')
	const refused = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', 'commit', '-m', 'a breach'], {
		cwd: app,
		env: gitEnv(),
		encoding: 'utf8',
	})
	assert.notEqual(refused.status, 0)
	assert.match(refused.stderr, /^gate --staged$/m)
	assert.match(refused.stderr, /\ngate : RED — format\n/)
	assert.equal(git(app, 'rev-parse', 'HEAD'), head)

	fs.writeFileSync(file, before.replace("'hello'", "'hi'"))
	fs.writeFileSync(
		path.join(app, 'src/greet.spec.mjs'),
		fs.readFileSync(path.join(app, 'src/greet.spec.mjs'), 'utf8').replace("'hello Kev'", "'hi Kev'"),
	)
	git(app, 'add', 'src')
	git(app, 'commit', '-q', '-m', 'a fixed change')
	assert.notEqual(git(app, 'rev-parse', 'HEAD'), head)
})

test('the hook will not judge a commit whose files changed again after staging', (t) => {
	const app = installed(t)
	const head = git(app, 'rev-parse', 'HEAD')
	const file = path.join(app, 'src/greet.mjs')
	const before = fs.readFileSync(file, 'utf8')
	fs.writeFileSync(file, before.replace("'hello'", "'hello';"))
	git(app, 'add', 'src/greet.mjs')
	fs.writeFileSync(file, before)
	const refused = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', 'commit', '-m', 'partial'], {
		cwd: app,
		env: gitEnv(),
		encoding: 'utf8',
	})
	assert.notEqual(refused.status, 0)
	assert.match(
		refused.stderr,
		/^gate --staged : NOT MEASURED — staged, and changed again since :\n {2}src\/greet\.mjs$/m,
	)
	assert.equal(git(app, 'rev-parse', 'HEAD'), head)
})

test('a config that does not load is « not measured », never a red verdict', (t) => {
	const app = installed(t)
	fs.writeFileSync(path.join(app, 'bad.mjs'), 'export default {\n')
	const { code, out, err } = run(app, path.join(app, 'tools/gate/gate.mjs'), ['--all', '--config', 'bad.mjs'])
	assert.equal(code, 2)
	assert.match(err, /bad\.mjs does not load/)
	assert.match(out, /\ngate : NOT MEASURED — format, style, doc refs, tests\n/)
})

test('install never writes over an existing pre-commit hook : it lists it and stops', (t) => {
	const app = tempCopy(t, 'app')
	git(app, 'init', '-q')
	const hook = path.join(app, '.git/hooks/pre-commit')
	fs.writeFileSync(hook, '#!/bin/sh\nexit 0\n')
	const { code, out } = run(app, CLI, ['install', app])
	assert.equal(code, 1)
	assert.match(out, /pre-commit — a pre-commit hook is already there$/m)
	assert.equal(fs.readFileSync(hook, 'utf8'), '#!/bin/sh\nexit 0\n')
	assert.equal(fs.existsSync(path.join(app, 'tools')), false)
})

test('--all leaves out what git ignores, in every step : one file list for format, style and tests', (t) => {
	const dir = tempRepo(t, 'scoped')
	fs.writeFileSync(path.join(dir, '.gitignore'), 'bench/\n')
	fs.mkdirSync(path.join(dir, 'bench'))
	fs.writeFileSync(path.join(dir, 'bench/loud.mjs'), 'export function loud(x) { return x + "!"; }\n')
	fs.writeFileSync(
		path.join(dir, 'bench/loud.spec.mjs'),
		"import assert from 'node:assert/strict'\nimport { test } from 'node:test'\ntest('bench', () => assert.fail('a bench copy ran'))\n",
	)
	const { code, out } = run(dir, path.join(GATE, 'gate.mjs'), ['--all', '--json', '--config', 'rules.config.mjs'])
	const report = JSON.parse(out)
	const steps = report.steps
	assert.deepEqual(steps.format.unformatted, [])
	assert.deepEqual(steps.style.breaches, [])
	const chosen = steps.tests.selection.chosen.map((item) => item.file)
	assert.equal(
		chosen.some((file) => file.startsWith('bench/')),
		false,
		chosen.join(' '),
	)
	assert.equal(steps.format.checked, 8)
	assert.equal(code, 0, out)
})
