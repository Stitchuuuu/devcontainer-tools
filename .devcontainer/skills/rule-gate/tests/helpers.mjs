// What the test files share : where things are, how a program is run, and a
// throw-away copy of a fixture.

import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const FIXTURES = path.join(ROOT, 'tests/fixtures')
export const GATE = path.join(ROOT, 'kit/tools/gate')

/**
 * Runs a program with node and returns what it printed and its exit code. The
 * kit runs git : no `GIT_` variable reaches it.
 * @param {string} cwd
 * @param {string} program
 * @param {string[]} args
 * @param {Record<string, string>} [env] Added to the environment
 * @returns {{ code: number | null, out: string, err: string }}
 */
export function run(cwd, program, args = [], env = {}) {
	// The test view is off unless a test turns it on : a fixture run must not write the real history.
	const result = spawnSync(process.execPath, [program, ...args], {
		cwd,
		env: { ...gitEnv(), TEST_VIEW_ADAPTER: '', ...env },
		encoding: 'utf8',
	})
	return { code: result.status, out: result.stdout, err: result.stderr }
}

/**
 * Copies a fixture into a fresh temporary folder, removed when the test ends.
 * @param {import('node:test').TestContext} t
 * @param {string} fixture Path under tests/fixtures
 * @returns {string} The copy
 */
export function tempCopy(t, fixture) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rule-gate-'))
	t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
	fs.cpSync(path.join(FIXTURES, fixture), dir, { recursive: true })
	return dir
}

/**
 * Gives a temporary app the skill's node_modules, as `npm install` would.
 * @param {string} dir
 */
export function linkModules(dir) {
	fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir')
}

/**
 * The environment for a git a test starts : no `GIT_` variable, since under a
 * hook `GIT_DIR` would point it at the repository being committed.
 * @returns {Record<string, string | undefined>}
 */
export function gitEnv() {
	const env = { ...process.env }
	for (const key in env) if (key.startsWith('GIT_')) delete env[key]
	return env
}

/**
 * Runs git in a folder, with an identity, and returns what it printed.
 * @param {string} cwd
 * @param {...string} args
 * @returns {string}
 */
export const git = (cwd, ...args) =>
	execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', ...args], {
		cwd,
		env: gitEnv(),
		encoding: 'utf8',
	})

/**
 * A temporary copy of a fixture made a git repository, its files committed.
 * @param {import('node:test').TestContext} t
 * @param {string} fixture
 * @returns {string} The copy
 */
export function tempRepo(t, fixture) {
	const dir = tempCopy(t, fixture)
	git(dir, 'init', '-q')
	git(dir, 'add', '-A')
	git(dir, 'commit', '-q', '-m', 'start')
	return dir
}
