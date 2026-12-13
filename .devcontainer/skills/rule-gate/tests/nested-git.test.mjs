// The gate run from outside an app leaves what is nested in it as it found it :
// a git repository inside the app, untracked, keeps its index to the byte.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { ROOT, git, linkModules, run, tempCopy } from './helpers.mjs'

const CLI = path.join(ROOT, 'rule-gate.mjs')

/**
 * The fixture app, a repository, with an untracked repository inside whose index
 * holds a stale stat entry : the one a `git status` would refresh.
 * @param {import('node:test').TestContext} t
 * @returns {{ app: string, index: string }}
 */
function appWithNested(t) {
	const app = tempCopy(t, 'nested')
	linkModules(app)
	git(app, 'init', '-q')
	fs.writeFileSync(path.join(app, '.gitignore'), 'node_modules\n')
	git(app, 'add', '-A')
	git(app, 'commit', '-q', '-m', 'the app')
	const inner = path.join(app, 'archive/inner')
	fs.mkdirSync(inner, { recursive: true })
	git(inner, 'init', '-q')
	fs.writeFileSync(path.join(inner, 'a.txt'), 'hi\n')
	git(inner, 'add', '-A')
	git(inner, 'commit', '-q', '-m', 'inner')
	const later = new Date(Date.now() + 5000)
	fs.utimesSync(path.join(inner, 'a.txt'), later, later)
	return { app, index: path.join(inner, '.git/index') }
}

/** Sha256 of a file's content */
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')

test('`check` from outside leaves the index of a nested repository unchanged, tests that run git included', (t) => {
	const { app, index } = appWithNested(t)
	const before = hash(index)
	const { code, out } = run(app, CLI, ['check', app, '--all'])
	assert.equal(code, 0, out)
	assert.match(out, /2 pass · 0 fail/)
	assert.equal(hash(index), before)
})

test('the fixture sees the write it guards against : the same tests run straight, not from outside', (t) => {
	const { app, index } = appWithNested(t)
	const before = hash(index)
	const gate = path.join(ROOT, 'kit/tools/gate/run-tests.mjs')
	// This file may itself run under `check`, which sets the variable.
	const env = { ...process.env }
	delete env.GIT_OPTIONAL_LOCKS
	const result = spawnSync(process.execPath, [gate, '--all', '--config', 'rules.config.mjs'], {
		cwd: app,
		encoding: 'utf8',
		env,
	})
	assert.equal(result.status, 0, result.stdout)
	assert.notEqual(hash(index), before)
})
