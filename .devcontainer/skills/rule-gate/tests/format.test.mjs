// The format check : Prettier under the kit's .prettierrc, on a file written
// against every one of its settings.
//
// A wrapper that swallows Prettier's list reports green on anything : the red
// case is what proves the check reads it.

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { GATE, run, tempCopy } from './helpers.mjs'

const PROGRAM = path.join(GATE, 'format.mjs')

test('a file with `;`, double quotes and spaces is refused, then passes once written', (t) => {
	const dir = tempCopy(t, 'format')
	const file = path.join(dir, 'ugly.mjs')

	const before = run(dir, PROGRAM, ['--all'])
	assert.equal(before.code, 1)
	assert.match(before.out, /^format — 1 file\(s\) refused, of 1 checked \(prettier \d+\.\d+\.\d+\)\n {2}ugly\.mjs$/m)

	const json = JSON.parse(run(dir, PROGRAM, ['--all', '--json']).out)
	assert.deepEqual(json.totals, { errors: 1, warnings: 0, infos: 0 })
	assert.deepEqual(json.unformatted, ['ugly.mjs'])

	assert.equal(run(dir, PROGRAM, ['--all', '--write']).code, 0)
	assert.equal(
		fs.readFileSync(file, 'utf8'),
		"const greeting = 'hello'\nfunction greet(name) {\n\treturn greeting + ' ' + name\n}\n",
	)

	const after = run(dir, PROGRAM, ['--all'])
	assert.equal(after.code, 0)
	assert.match(after.out, /^format : 1 file\(s\) checked — all in the app's format/)
})

test('a file Prettier cannot parse is « not measured », never a pass', (t) => {
	const dir = tempCopy(t, 'format')
	fs.writeFileSync(path.join(dir, 'broken.mjs'), 'const = (\n')
	const { code, err } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 2)
	assert.match(err, /format\.mjs : prettier \d+\.\d+\.\d+ failed :\n.*broken\.mjs/)
})

test('Svelte and Vue files are left to a stack pack', (t) => {
	const dir = tempCopy(t, 'format')
	fs.rmSync(path.join(dir, 'ugly.mjs'))
	fs.writeFileSync(path.join(dir, 'Page.svelte'), '<script>\nlet a = "b";\n</script>\n')
	fs.writeFileSync(path.join(dir, 'Page.vue'), '<script>\nlet a = "b";\n</script>\n')
	const { code, out } = run(dir, PROGRAM, ['--all'])
	assert.equal(code, 0)
	assert.match(out, /^format : 0 file\(s\) checked/)
})
