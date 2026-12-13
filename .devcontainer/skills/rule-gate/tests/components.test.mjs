// Components : a `.svelte` file formatted by Prettier's Svelte plugin, its
// `<script>` blocks judged by the style rules with the component's own line
// numbers, one switch per rule in the config, and a stack file the kit does
// not judge reported as « not measured » — never as a pass.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { FIXTURES, GATE, ROOT, run, tempCopy } from './helpers.mjs'

const FORMAT = path.join(GATE, 'format.mjs')
const STYLE = path.join(GATE, 'style-gate.mjs')
const FIXTURES_SVELTE = path.join(FIXTURES, 'svelte')

/**
 * Writes a rules config into the app : the kit's, with these component switches.
 * It sits in a dot-folder, so no step judges it.
 * @param {string} dir
 * @param {Record<string, boolean>} switches
 * @returns {string[]} The `--config` arguments
 */
function switched(dir, switches) {
	const kit = JSON.stringify(path.join(GATE, 'rules.config.mjs'))
	const text = `import kit from ${kit}\nexport default { ...kit, components: { ...kit.components, ...${JSON.stringify(switches)} } }\n`
	fs.mkdirSync(path.join(dir, '.gate'), { recursive: true })
	fs.writeFileSync(path.join(dir, '.gate/rules.config.mjs'), text)
	return ['--config', '.gate/rules.config.mjs']
}

/**
 * The fixture with its own copy of the kit and Prettier, and no Svelte plugin.
 * @param {import('node:test').TestContext} t
 * @returns {string}
 */
function withoutPlugin(t) {
	const dir = tempCopy(t, 'svelte')
	fs.cpSync(GATE, path.join(dir, 'tools/gate'), { recursive: true })
	fs.copyFileSync(path.join(ROOT, 'kit/.prettierrc'), path.join(dir, '.prettierrc'))
	fs.mkdirSync(path.join(dir, 'node_modules'))
	fs.symlinkSync(path.join(ROOT, 'node_modules/prettier'), path.join(dir, 'node_modules/prettier'), 'dir')
	return dir
}

test('format : a badly formatted component is refused, the others pass, and --write fixes it', (t) => {
	const dir = tempCopy(t, 'svelte')
	const before = run(dir, FORMAT, ['--all', '--json'])
	assert.equal(before.code, 1, before.err)
	const report = JSON.parse(before.out)
	assert.equal(report.checked, 4)
	assert.deepEqual(report.unformatted, ['src/Ugly.svelte'])
	assert.deepEqual(report.not_measured, [])

	assert.equal(run(dir, FORMAT, ['--all', '--write']).code, 0)
	assert.equal(
		fs.readFileSync(path.join(dir, 'src/Ugly.svelte'), 'utf8'),
		"<script>\n\tlet greeting = 'hello'\n</script>\n\n<p>{greeting}</p>\n",
	)
	assert.equal(run(dir, FORMAT, ['--all']).code, 0)
})

test('style : a component’s `<script>` blocks are judged, at the lines of the `.svelte` file', (t) => {
	const dir = tempCopy(t, 'svelte')
	const { code, out } = run(dir, STYLE, ['--all', '--json'])
	assert.equal(code, 1)
	const report = JSON.parse(out)
	const found = report.breaches.map(({ rule, file, line, detail }) => [rule, file, line, detail.split(' — ')[0]])
	assert.deepEqual(found, [
		['ts/jsdoc-form', 'src/Bare.svelte', 10, 'function `shout` has no JSDoc'],
		['ts/jsdoc-form', 'src/Shared.svelte', 2, 'function `count` has no JSDoc'],
	])
	assert.equal(report.stats.components, 4)
	assert.deepEqual(report.not_measured, [])

	const text = run(dir, STYLE, ['--all']).out
	assert.match(text, /^ts\/jsdoc-form — 2 refused\n {2}src\/Bare\.svelte:10\n/m)
	assert.match(text, /markup and `<style>` of a component/)
})

test('a `.vue` file is « not measured » by format and style : exit 2, never a pass', (t) => {
	const dir = tempCopy(t, 'svelte')
	for (const name of ['Bare', 'Shared', 'Ugly']) fs.rmSync(path.join(dir, `src/${name}.svelte`))
	fs.writeFileSync(path.join(dir, 'src/Page.vue'), '<script>\nlet a = "b";\n</script>\n')

	const style = run(dir, STYLE, ['--all'])
	assert.equal(style.code, 2, style.out)
	assert.match(style.out, /^ {2}not measured : 1 file\(s\) — the kit does not judge a \.vue file\n {4}src\/Page\.vue$/m)
	const format = run(dir, FORMAT, ['--all'])
	assert.equal(format.code, 2, format.out)
	assert.match(
		format.out,
		/^ {2}not measured : 1 file\(s\) — the kit does not judge a \.vue file\n {4}src\/Page\.vue$/m,
	)
	const json = JSON.parse(run(dir, FORMAT, ['--all', '--json']).out)
	assert.deepEqual(
		json.not_measured.map((item) => item.file),
		['src/Page.vue'],
	)

	fs.writeFileSync(path.join(dir, 'src/one.spec.mjs'), "import { test } from 'node:test'\ntest('one', () => {})\n")
	const gate = run(dir, path.join(GATE, 'gate.mjs'), ['--all'])
	assert.equal(gate.code, 2, gate.out)
	assert.match(gate.out, /^ {2}style {5}NOT MEASURED {2}3 file\(s\), 0 error\(s\) · 0 warning\(s\), 1 not measured$/m)
	assert.match(gate.out, /\ngate : NOT MEASURED — format, style\n/)
})

test('a rule switched off for components is « off by config », listed, and not a 2', (t) => {
	const dir = tempCopy(t, 'svelte')
	const config = switched(dir, { 'ts/jsdoc-form': false })
	const { code, out } = run(dir, STYLE, ['--all', ...config])
	assert.equal(code, 0, out)
	assert.match(out, /^ {2}off by config : ts\/jsdoc-form on 4 component\(s\) \(config `components`\)$/m)
	const report = JSON.parse(run(dir, STYLE, ['--all', '--json', ...config]).out)
	assert.deepEqual(report.breaches, [])
	assert.deepEqual(report.off_by_config, { rules: ['ts/jsdoc-form'], components: 4 })
})

test('format without the Svelte plugin : the components are « not measured », exit 2 ; off by config, not a 2', (t) => {
	const dir = withoutPlugin(t)
	fs.rmSync(path.join(dir, 'src/Ugly.svelte'))
	const program = path.join(dir, 'tools/gate/format.mjs')
	const missing = run(dir, program, ['--all'])
	assert.equal(missing.code, 2, missing.out + missing.err)
	assert.match(missing.out, /^ {2}not measured : 3 file\(s\) — prettier-plugin-svelte is not installed/m)

	const off = run(dir, program, ['--all', ...switched(dir, { format: false })])
	assert.equal(off.code, 0, off.out + off.err)
	assert.match(off.out, /^ {2}off by config : format on 3 component\(s\) \(config `components`\)$/m)
})

test("format : a component under a sub-folder finds the plugin in that folder's own package", (t) => {
	const dir = withoutPlugin(t)
	fs.rmSync(path.join(dir, 'src'), { recursive: true })
	fs.mkdirSync(path.join(dir, 'sub/node_modules'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'sub/package.json'), '{ "name": "sub", "private": true }\n')
	fs.symlinkSync(
		path.join(ROOT, 'node_modules/prettier-plugin-svelte'),
		path.join(dir, 'sub/node_modules/prettier-plugin-svelte'),
		'dir',
	)
	fs.mkdirSync(path.join(dir, 'sub/src'))
	fs.copyFileSync(path.join(FIXTURES_SVELTE, 'src/Ugly.svelte'), path.join(dir, 'sub/src/Ugly.svelte'))
	fs.copyFileSync(path.join(FIXTURES_SVELTE, 'src/Clean.svelte'), path.join(dir, 'sub/src/Clean.svelte'))
	const program = path.join(dir, 'tools/gate/format.mjs')
	const before = run(dir, program, ['--all', '--json'])
	assert.equal(before.code, 1, before.out + before.err)
	const report = JSON.parse(before.out)
	assert.deepEqual(report.unformatted, ['sub/src/Ugly.svelte'])
	assert.deepEqual(report.not_measured, [])

	assert.equal(run(dir, program, ['--all', '--write']).code, 0)
	assert.equal(
		fs.readFileSync(path.join(dir, 'sub/src/Ugly.svelte'), 'utf8'),
		"<script>\n\tlet greeting = 'hello'\n</script>\n\n<p>{greeting}</p>\n",
	)
	assert.equal(run(dir, program, ['--all']).code, 0)
})

test('a component switch that names no rule stops the run', (t) => {
	const dir = tempCopy(t, 'svelte')
	const { code, err } = run(dir, STYLE, ['--all', ...switched(dir, { 'ts/jsdoc': false })])
	assert.equal(code, 2)
	assert.match(err, /config `components` names 'ts\/jsdoc', which is not a switch/)
})
