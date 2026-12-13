// What an audit reads from an app's tree : its files, their lines, who imports
// whom, and git's dates. Reading only — nothing here writes a byte.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export const CODE_EXT = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.tsx', '.svelte', '.vue']
// Code the kit does not judge, by language
export const OTHER_LANG = {
	'.py': 'Python',
	'.sh': 'shell',
	'.bash': 'shell',
	'.zsh': 'shell',
	'.swift': 'Swift',
	'.go': 'Go',
	'.rb': 'Ruby',
	'.rs': 'Rust',
	'.php': 'PHP',
	'.lua': 'Lua',
	'.kt': 'Kotlin',
	'.java': 'Java',
}
const SKIPPED = ['node_modules', 'dist', 'build', 'coverage', '.git', '.svelte-kit', '.vite']
const WORKTREES = /(^|\/)\.claude\/worktrees(\/|$)/
export const KEPT = ['archive', 'archives', 'vendor', 'third_party']
export const FIXTURES = ['fixtures', '__fixtures__', 'testdata']
const SPEC =
	/(?:^|[\s;}])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|(?:^|[\s;])import\s+['"]([^'"]+)['"]/g

/**
 * A git command in the app, its output, or null when it is no repository
 * @param {string} app
 * @param {string[]} args
 * @returns {string | null}
 */
export function git(app, args) {
	try {
		return execFileSync('git', ['-C', app, ...args], {
			encoding: 'utf8',
			maxBuffer: 64 << 20,
			stdio: ['ignore', 'pipe', 'ignore'],
		})
	} catch {
		return null
	}
}

/**
 * Whether a relative path crosses a folder no audit reads
 * @param {string} rel
 * @returns {boolean}
 */
function skipped(rel) {
	return WORKTREES.test(rel) || rel.split('/').some((part) => SKIPPED.includes(part))
}

/**
 * The app's files, relative and sorted : git's list (tracked and not ignored)
 * in a repository, else a walk — always a walk for a folder git ignores (plans/)
 * @param {string} app
 * @param {boolean} [useGit]
 * @returns {string[]}
 */
export function listFiles(app, useGit = true) {
	const listed = useGit ? git(app, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']) : null
	if (listed !== null)
		return listed
			.split('\0')
			.filter((f) => f && !skipped(f) && fs.existsSync(path.join(app, f)))
			.sort()
	const out = []
	/** Walks one folder into `out` */
	const walk = (rel) => {
		for (const entry of fs.readdirSync(path.join(app, rel), { withFileTypes: true })) {
			const child = rel ? `${rel}/${entry.name}` : entry.name
			if (skipped(child)) continue
			if (entry.isDirectory()) walk(child)
			else if (entry.isFile()) out.push(child)
		}
	}
	walk('')
	return out.sort()
}

/**
 * Whether a file is code an audit counts
 * @param {string} rel
 * @returns {boolean}
 */
export function isCode(rel) {
	return CODE_EXT.includes(path.extname(rel))
}

/**
 * Whether a file is code in a language the kit does not judge
 * @param {string} rel
 * @returns {boolean}
 */
export function isOther(rel) {
	return OTHER_LANG[path.extname(rel)] !== undefined
}

/**
 * Why a file is kept but not live code : `kept` under an archive or vendored
 * folder, `fixture` under a fixtures folder or one of the app's own `dirs`
 * @param {string} rel
 * @param {string[]} [dirs]  Folders of the app given with `--kept`
 * @returns {'kept' | 'fixture' | null}
 */
export function keptBy(rel, dirs = []) {
	const parts = rel.split('/')
	if (parts.some((part) => KEPT.includes(part))) return 'kept'
	if (parts.some((part) => FIXTURES.includes(part)) || dirs.some((d) => rel.startsWith(`${d}/`))) return 'fixture'
	return null
}

/**
 * Whether a file is kept but not live code : archived, vendored or a fixture
 * @param {string} rel
 * @param {string[]} [dirs]  Folders of the app given with `--kept`
 * @returns {boolean}
 */
export function isKept(rel, dirs = []) {
	return keptBy(rel, dirs) !== null
}

/**
 * Whether a file is a test the kit's runner would take
 * @param {string} rel
 * @returns {boolean}
 */
export function isTest(rel) {
	return /\.(test|spec)\.[cm]?[jt]sx?$/.test(rel)
}

/**
 * Whether a file sits on the tests' side : a test, or a helper under a test folder
 * @param {string} rel
 * @returns {boolean}
 */
export function isTestSide(rel) {
	return (
		isTest(rel) ||
		/(^|\/)test_[^/]*\.py$|_test\.(py|go)$|\.test\.\w+$/.test(rel) ||
		rel.split('/').some((part) => part === 'test' || part === 'tests')
	)
}

/**
 * The text of a file, or an empty string when it cannot be read as text
 * @param {string} app
 * @param {string} rel
 * @returns {string}
 */
export function read(app, rel) {
	try {
		return fs.readFileSync(path.join(app, rel), 'utf8')
	} catch {
		return ''
	}
}

/**
 * The number of lines of a text
 * @param {string} text
 * @returns {number}
 */
export function lineCount(text) {
	if (!text) return 0
	return text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
}

/**
 * The relative specifiers a file imports
 * @param {string} text
 * @returns {string[]}
 */
export function specifiers(text) {
	const out = []
	for (const m of text.matchAll(SPEC)) {
		const spec = m[1] ?? m[2] ?? m[3]
		if (spec.startsWith('.')) out.push(spec.replace(/\?.*$/, ''))
	}
	return out
}

/**
 * Resolves a relative specifier against the files of the app
 * @param {Object<string, true>} known
 * @param {string} from
 * @param {string} spec
 * @returns {string | null}
 */
function resolve(known, from, spec) {
	const base = path.posix.normalize(path.posix.join(path.posix.dirname(from), spec))
	const tries = [base, ...CODE_EXT.map((e) => base + e), ...CODE_EXT.map((e) => `${base}/index${e}`)]
	return tries.find((t) => known[t]) ?? null
}

/**
 * Who imports whom among the app's code files
 * @param {string} app
 * @param {string[]} code
 * @returns {{ imports: Object<string, string[]>, importers: Object<string, string[]> }}
 */
export function importGraph(app, code) {
	const known = {}
	for (const f of code) known[f] = true
	const imports = {}
	const importers = {}
	for (const f of code) importers[f] = []
	for (const f of code) {
		const out = []
		for (const spec of specifiers(read(app, f))) {
			const target = resolve(known, f, spec)
			if (target && !out.includes(target)) out.push(target)
		}
		imports[f] = out
		for (const target of out) importers[target].push(f)
	}
	return { imports, importers }
}

/**
 * Every file reached from the starts through the imports, starts included
 * @param {Object<string, string[]>} imports
 * @param {string[]} starts
 * @returns {Object<string, true>}
 */
export function reached(imports, starts) {
	const seen = {}
	const queue = [...starts]
	while (queue.length) {
		const f = queue.pop()
		if (seen[f]) continue
		seen[f] = true
		for (const next of imports[f] ?? []) queue.push(next)
	}
	return seen
}

/**
 * The last commit time of each file, in seconds, from one `git log`
 * @param {string} app
 * @returns {Object<string, number>}
 */
export function lastChanged(app) {
	const log = git(app, ['log', '--format=@%ct', '--name-only', '--relative', '--no-renames'])
	const out = {}
	let stamp = 0
	for (const line of (log ?? '').split('\n')) {
		if (line.startsWith('@')) stamp = Number(line.slice(1))
		else if (line && !(line in out)) out[line] = stamp
	}
	return out
}

/**
 * A seeded random draw in [0, 1), the same for the same seed (mulberry32)
 * @param {number} seed
 * @returns {() => number}
 */
export function seeded(seed) {
	let a = seed >>> 0
	return () => {
		a = (a + 0x6d2b79f5) >>> 0
		let t = a
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}
