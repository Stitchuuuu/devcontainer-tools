// The CLI end to end : install the kit into a copy of the fixture app, see the
// gate red on a planted breach, green once it is fixed.
//
// A gate that has never been red has never been tested.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { ROOT, linkModules, run, tempCopy } from './helpers.mjs'

const CLI = path.join(ROOT, 'rule-gate.mjs')

test('install copies the kit, writes its version, and adds the scripts in the app’s indentation', (t) => {
	const app = tempCopy(t, 'app')
	const { code, out } = run(app, CLI, ['install', app])
	assert.equal(code, 0)
	assert.match(out, /^rule-gate install : kit 0\.1\.0 copied into /)

	for (const file of [
		'.prettierrc',
		'docs/dev/rules/comments.md',
		'docs/dev/rules/comments.fr.md',
		'docs/dev/rules/code-style.md',
		'docs/dev/rules/code-style.fr.md',
		'docs/dev/rules/structure.md',
		'docs/dev/rules/structure.fr.md',
		'docs/dev/rules/tests.md',
		'docs/dev/rules/tests.fr.md',
		'docs/dev/rules/dependencies.md',
		'docs/dev/rules/dependencies.fr.md',
		'tools/gate/style-gate.mjs',
		'tools/gate/format.mjs',
	])
		assert.ok(fs.existsSync(path.join(app, file)), `${file} was copied`)
	assert.match(
		fs.readFileSync(path.join(app, 'tools/gate/KIT'), 'utf8'),
		/^kit version : 0\.1\.0 · rule-gate · installed \d{4}-\d\d-\d\d\n$/,
	)

	const raw = fs.readFileSync(path.join(app, 'package.json'), 'utf8')
	const manifest = JSON.parse(raw)
	assert.deepEqual(manifest.scripts, {
		start: 'node src/greet.mjs',
		format: 'node tools/gate/format.mjs --all',
		style: 'node tools/gate/style-gate.mjs --all',
		gate: 'node tools/gate/gate.mjs',
	})
	assert.match(manifest.devDependencies.prettier, /^\d+\.\d+\.\d+$/)
	assert.match(raw, /^ {2}"name": "fixture-app",$/m)
})

test('install never overwrites : it lists what is there and writes nothing', (t) => {
	const app = tempCopy(t, 'app')
	fs.writeFileSync(path.join(app, '.prettierrc'), '{ "semi": true }\n')
	const { code, out } = run(app, CLI, ['install', app])
	assert.equal(code, 1)
	assert.match(out, /^rule-gate install : 1 thing\(s\) already there — nothing was written\n {2}\.prettierrc$/m)
	assert.equal(fs.readFileSync(path.join(app, '.prettierrc'), 'utf8'), '{ "semi": true }\n')
	assert.equal(fs.existsSync(path.join(app, 'tools')), false)
	assert.equal(JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8')).scripts.style, undefined)
})

test('a second install stops on the first one’s files', (t) => {
	const app = tempCopy(t, 'app')
	assert.equal(run(app, CLI, ['install', app]).code, 0)
	const { code, out } = run(app, CLI, ['install', app])
	assert.equal(code, 1)
	assert.match(out, /already there — nothing was written/)
	assert.match(out, /^ {2}tools\/gate\/style-gate\.mjs$/m)
})

test('check is red once on a planted breach, green after the fix', (t) => {
	const app = tempCopy(t, 'app')
	assert.equal(run(app, CLI, ['install', app]).code, 0)
	linkModules(app)

	const clean = run(app, CLI, ['check', app, '--all'])
	assert.match(clean.out, /\ngate : green\n$/)
	assert.equal(clean.code, 0)

	const planted = path.join(app, 'src/planted.mjs')
	fs.writeFileSync(planted, '// A planted breach.\n\nexport function planted() {\n\treturn "red";\n}\n')
	const red = run(app, CLI, ['check', app, '--all'])
	assert.equal(red.code, 1)
	assert.match(red.out, /^format — 1 file\(s\) refused, of \d+ checked .*\n {2}src\/planted\.mjs$/m)
	assert.match(red.out, /^ts\/jsdoc-form — 1 refused\n {2}src\/planted\.mjs:3\n {4}function `planted` has no JSDoc/m)
	assert.match(red.out, /\ngate : RED — format, style\n$/)

	fs.writeFileSync(
		planted,
		"// A planted breach, fixed.\n\n/** Says it is green */\nexport function planted() {\n\treturn 'green'\n}\n",
	)
	const green = run(app, CLI, ['check', app])
	assert.equal(green.code, 0)
	assert.match(green.out, /\ngate : green\n$/)
})

test('check without Prettier installed is « not measured », exit 2', (t) => {
	const app = tempCopy(t, 'app')
	assert.equal(run(app, CLI, ['install', app]).code, 0)
	const { code, out, err } = run(app, CLI, ['check', app])
	assert.equal(code, 2)
	assert.match(err, /format\.mjs : prettier is not installed/)
	assert.match(out, /^ {2}format {4}NOT MEASURED {2}no report$/m)
	assert.match(out, /\ngate : NOT MEASURED — format\nNOT MEASURED is not a pass/)
})

test('the app’s own scripts run the two programs', (t) => {
	const app = tempCopy(t, 'app')
	assert.equal(run(app, CLI, ['install', app]).code, 0)
	linkModules(app)
	const scripts = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8')).scripts
	for (const name of ['format', 'style']) {
		const [, program, ...args] = scripts[name].split(' ')
		assert.equal(run(app, program, args).code, 0, `npm run ${name}`)
	}
})

test('install adds the pinned Svelte plugin only to an app that uses Svelte', (t) => {
	/** The devDependencies install leaves in a copy of the fixture app, after `prepare` */
	const installedDev = (prepare) => {
		const app = tempCopy(t, 'app')
		prepare(app)
		assert.equal(run(app, CLI, ['install', app]).code, 0)
		return JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8')).devDependencies
	}
	const pinned = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).devDependencies

	assert.equal(installedDev(() => {})['prettier-plugin-svelte'], undefined)
	const byFile = installedDev((app) => fs.writeFileSync(path.join(app, 'src/Card.svelte'), '<p>card</p>\n'))
	assert.equal(byFile['prettier-plugin-svelte'], pinned['prettier-plugin-svelte'])
	const byManifest = installedDev((app) => {
		fs.mkdirSync(path.join(app, 'web'))
		fs.writeFileSync(path.join(app, 'web/package.json'), '{ "devDependencies": { "svelte": "5.61.0" } }\n')
	})
	assert.equal(byManifest['prettier-plugin-svelte'], pinned['prettier-plugin-svelte'])
})

test('check --json on an app with no kit : the notice on stderr, stdout JSON alone', (t) => {
	const app = tempCopy(t, 'app')
	const { out, err } = run(app, CLI, ['check', app, '--all', '--json'])
	assert.match(err, /^rule-gate check : no kit in .* — judged with the skill's copy$/m)
	assert.ok(JSON.parse(out).steps, 'stdout parses whole')
})
