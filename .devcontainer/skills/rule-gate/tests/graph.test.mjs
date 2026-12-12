// The import graph : which file reaches which, read from the source text.

import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import config from '../kit/tools/gate/rules.config.mjs'
import { buildGraph, dependantsOf, readSpecifiers } from '../kit/tools/gate/graph.mjs'
import { FIXTURES } from './helpers.mjs'

process.chdir(path.join(FIXTURES, 'graph'))
const graph = buildGraph(config)

test('a test importing the leaf through another file is one of its dependants', () => {
	assert.deepEqual(dependantsOf(graph, ['src/a.mjs']), {
		'src/b.mjs': 'src/a.mjs',
		'src/e.mjs': 'src/a.mjs',
		'tests/b.spec.mjs': 'src/a.mjs',
	})
})

test('a bare package import is no edge, and no error', () => {
	assert.deepEqual(graph.imports['src/c.mjs'], [])
	assert.deepEqual(graph.unresolved, [])
	assert.deepEqual(dependantsOf(graph, ['src/c.mjs']), { 'src/e.mjs': 'src/c.mjs', 'tests/c.spec.mjs': 'src/c.mjs' })
})

test('package.json `imports`, a side effect, a dynamic import and a re-export are edges', () => {
	assert.deepEqual(graph.imports['tests/d.spec.mjs'], ['src/lib/d.mjs'])
	assert.deepEqual(graph.imports['src/e.mjs'], ['src/c.mjs', 'src/lib/d.mjs', 'src/a.mjs'])
})

test('an import in a comment or in a string is not read', () => {
	const text = [
		"// import a from './x.mjs', or import('./y.mjs')",
		'/*',
		"import b from './z.mjs'",
		'*/',
		'const s = "import(\'./w.mjs\')"',
		'const t = `',
		"import c from './v.mjs'",
		'`',
		'',
	].join('\n')
	assert.deepEqual(readSpecifiers(text), [])
	assert.deepEqual(graph.imports['src/b.mjs'], ['src/a.mjs'])
})

test('a deleted file is reached through the specifiers that no longer resolve', () => {
	const broken = { ...graph, unresolved: [['src/b.mjs', './gone.mjs']] }
	assert.deepEqual(dependantsOf(broken, [], ['src/gone.mjs']), {
		'src/b.mjs': 'src/gone.mjs',
		'tests/b.spec.mjs': 'src/gone.mjs',
	})
})
