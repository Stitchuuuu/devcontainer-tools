// What the test files share : a small app written into a temporary git
// repository, a plans folder beside it, and a snapshot of a folder.

import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const CLI = path.join(ROOT, 'project-audit.mjs')

const APP = {
	'package.json': '{ "name": "fixture", "type": "module", "scripts": { "test": "node --test" } }\n',
	'README.md': '# Fixture\n\nSee [the stack](docs/STACK.md).\n',
	'docs/STACK.md': '# Stack\n\nNode.\n',
	'docs/WHERE.md': '# Where\n\n- `src/model` : the sums\n- `src/gone` : moved away\n',
	'src/model/sum.mjs': '/** Adds two numbers */\nexport function sum(a, b) {\n\treturn a + b;\n}\n',
	'src/view/show.mjs':
		"import { sum } from '../model/sum.mjs'\nimport { pad } from '../lib/pad.mjs'\n\n/** Shows a sum */\nexport function show(a, b) {\n\treturn pad(String(sum(a, b)))\n}\n",
	'src/lib/pad.mjs': '/** Pads a text */\nexport function pad(text) {\n\treturn ` ${text}`\n}\n',
	'tests/sum.test.mjs':
		"import assert from 'node:assert/strict'\nimport { test } from 'node:test'\nimport { sum } from '../src/model/sum.mjs'\n\ntest('sum adds', () => assert.equal(sum(1, 2), 3))\n",
}

/**
 * Writes files under a folder
 * @param {string} dir
 * @param {Object<string, string>} files
 */
export function writeTree(dir, files) {
	for (const rel in files) {
		fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
		fs.writeFileSync(path.join(dir, rel), files[rel])
	}
}

/**
 * A temporary folder, removed when the test ends
 * @param {import('node:test').TestContext | { after: Function }} t
 * @returns {string}
 */
export function tempDir(t) {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-audit-'))
	t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
	return dir
}

/**
 * The environment with no `GIT_` variable : a hook's `GIT_DIR` never sends a
 * fixture's git to another repository
 * @returns {NodeJS.ProcessEnv}
 */
export function gitEnv() {
	const env = {}
	for (const k in process.env) if (!k.startsWith('GIT_')) env[k] = process.env[k]
	return env
}

/**
 * Makes a folder a git repository holding all its files in one commit
 * @param {string} app
 * @returns {string} The folder
 */
export function commitAll(app) {
	/** One git command in the folder, as the test identity */
	const git = (...args) =>
		execFileSync('git', ['-C', app, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
			stdio: 'ignore',
			env: gitEnv(),
		})
	git('init', '-q')
	git('add', '-A')
	git('commit', '-q', '-m', 'fixture')
	return app
}

/**
 * The fixture app in a fresh git repository, one commit
 * @param {import('node:test').TestContext | { after: Function }} t
 * @returns {string}
 */
export function fixtureApp(t) {
	const app = path.join(tempDir(t), 'fixture')
	writeTree(app, APP)
	return commitAll(app)
}

/**
 * Every file of a folder (.git out) with its size and modification time, and git's status
 * @param {string} dir
 * @returns {string}
 */
export function snapshot(dir) {
	const lines = []
	/** Lists one folder into `lines` */
	const walk = (rel) => {
		for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
			if (e.name === '.git') continue
			const child = path.join(rel, e.name)
			const st = fs.lstatSync(path.join(dir, child))
			lines.push(`${child} ${e.isDirectory() ? 'dir' : st.size} ${st.mtimeMs}`)
			if (e.isDirectory()) walk(child)
		}
	}
	walk('')
	const status = execFileSync('git', ['-C', dir, 'status', '--porcelain', '--ignored'], {
		encoding: 'utf8',
		env: gitEnv(),
	})
	return `${status}\n${lines.sort().join('\n')}`
}

/**
 * Runs the CLI and returns what it printed and its exit code
 * @param {string[]} args
 * @returns {{ code: number | null, out: string, err: string }}
 */
export function cli(args) {
	const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: gitEnv() })
	return { code: r.status, out: r.stdout, err: r.stderr }
}
