// What a gate program judges : its arguments, the config, the files of a run.
//
// Three modes, the same in every program of this folder. `--base <ref>` takes
// what changed since the ref, `--staged` what the next commit holds, `--all`
// the whole tree under the roots.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const JS_EXT = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx']

// A component : its `<script>` blocks are judged like a source, and Prettier
// formats it through the plugin of its stack.
export const COMPONENT_EXT = ['.svelte']

// Files of a stack the kit does not judge : a run that holds one is « not
// measured », never a pass.
export const UNJUDGED_EXT = ['.vue', '.astro']

// What a component gets, each switched in the config's `components` : on unless
// the app turns it off there.
export const COMPONENT_RULES = [
	'format',
	'ts/comment-ratio',
	'ts/jsdoc-form',
	'comments/colour-glyph',
	'docs/see-anchor',
]

// Never judged, wherever they sit : what a build or an install writes.
const SKIPPED_DIRS = ['node_modules', 'dist', 'build', 'coverage']

/**
 * @typedef {object} Config
 * @property {string[]} roots Folders holding source, relative to the app
 * @property {string[]} ignore Path prefixes left out of every rule
 * @property {string[]} docs Folders whose `.md` pages carry the page budget
 * @property {{ lines: number, exempt: string[] }} pageBudget
 * @property {{ file: string, columns: number }} lessons
 * @property {{ max: number, floor: number }} commentRatio
 * @property {{ proseLines: number, oneLine: number }} jsdoc
 * @property {string[]} measured Rule ids counted and printed, never failing
 * @property {{ layers: Record<string, string[]>, map: Record<string, string[]>, wide: string[], tagPrefix?: string }} tests
 * @property {{ top: boolean, folders: string[], skip: string[] }} docRefs
 * @property {Record<string, boolean>} [components] A rule turned off for components is `false`
 */

/**
 * Stops on a usage or setup error : exit 2, which is never a verdict.
 * @param {string} program
 * @param {string} message
 */
export function fail(program, message) {
	process.stderr.write(`${program} : ${message}\n`)
	process.exit(2)
}

// Flags followed by a value ; every other flag is a switch.
const VALUED = ['--base', '--changed', '--release', '--config']

/**
 * Reads the command line shared by the gate programs. Exactly one of `modes`
 * is required : a run judges a diff or the tree, never a guess.
 * @param {string} program
 * @param {string} help
 * @param {string[]} extra Switches of this program only
 * @param {string[]} modes The mode flags this program takes
 * @returns {Record<string, string | boolean>}
 */
export function parseArgs(program, help, extra = [], modes = ['--base', '--staged', '--all']) {
	const argv = process.argv.slice(2)
	if (argv.includes('--help')) {
		process.stdout.write(help)
		process.exit(0)
	}
	const known = [...modes, '--config', '--json', ...extra]
	const args = {}
	for (let i = 0; i < argv.length; i++) {
		const flag = argv[i]
		if (!known.includes(flag)) fail(program, `unknown argument ${flag} (--help)`)
		const key = flag.slice(2)
		if (!VALUED.includes(flag)) {
			args[key] = true
			continue
		}
		const value = argv[++i]
		if (value === undefined || value.startsWith('--')) fail(program, `${flag} needs a value`)
		args[key] = value
	}
	const given = modes.filter((mode) => args[mode.slice(2)] !== undefined)
	if (given.length === 0) {
		const names = modes.map((mode) => (VALUED.includes(mode) ? `${mode} <ref>` : mode))
		const list = `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`
		fail(program, `${list} is required : judge a diff or judge the tree, never a guess`)
	}
	if (given.length > 1) fail(program, `${given.join(' and ')} are exclusive`)
	return args
}

/**
 * Loads the rules config : the given path, else the file beside this one.
 * @param {string} program
 * @param {string | undefined} given
 * @returns {Promise<Config>}
 */
export async function loadConfig(program, given) {
	const here = path.dirname(fileURLToPath(import.meta.url))
	const file = given === undefined ? path.join(here, 'rules.config.mjs') : path.resolve(given)
	if (!fs.existsSync(file)) fail(program, `no config at ${file}`)
	let config = null
	try {
		config = (await import(pathToFileURL(file).href)).default
	} catch (error) {
		fail(program, `${file} does not load : ${error.message}`)
	}
	if (!Array.isArray(config?.roots)) fail(program, `${file} exports no \`roots\` list`)
	return config
}

/**
 * The rules a component gets : every one of `COMPONENT_RULES`, less those the
 * config's `components` turns off. A key that names no rule stops the run.
 * @param {string} program
 * @param {Config} config
 * @returns {Record<string, boolean>}
 */
export function componentRules(program, config) {
	const given = config.components ?? {}
	const rules = {}
	for (const rule of COMPONENT_RULES) rules[rule] = given[rule] !== false
	for (const key in given) {
		if (!COMPONENT_RULES.includes(key))
			fail(program, `config \`components\` names '${key}', which is not a switch — ${COMPONENT_RULES.join(', ')}`)
	}
	return rules
}

/**
 * The lines that list the files a step could not judge, grouped by why.
 * @param {{ file: string, why: string }[]} items
 * @returns {string[]}
 */
export function notMeasuredLines(items) {
	const byWhy = {}
	for (const item of items) (byWhy[item.why] ??= []).push(item.file)
	const out = []
	for (const why in byWhy) {
		const files = byWhy[why]
		out.push(`  not measured : ${files.length} file(s) — ${why}`)
		for (const file of files) out.push(`    ${file}`)
	}
	return out
}

/**
 * Why the kit does not judge a stack file : the line `not measured` prints.
 * @param {string} file
 * @returns {string}
 */
export const unjudgedWhy = (file) => `the kit does not judge a ${path.extname(file)} file`

/**
 * Leaves a program's JSON report in the file `GATE_REPORT` names, whatever
 * the mode : how `gate.mjs` reads the totals of a run it shows as text.
 * @param {object} report
 */
export function saveReport(report) {
	const file = process.env.GATE_REPORT
	if (file) fs.writeFileSync(file, JSON.stringify(report))
}

/**
 * Runs git and returns its non-empty output lines ; a failure is no line. Git
 * takes no optional lock, so a read never refreshes an index it passes by.
 * @param {string[]} args
 * @returns {string[]}
 */
export function git(args) {
	try {
		return execFileSync('git', args, {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore'],
			env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
		})
			.split('\n')
			.filter((line) => line !== '')
	} catch {
		return []
	}
}

/** One spelling for a path : no `./`, no leading or trailing slash */
export const normalise = (value) => value.replace(/^(\.\/)+/, '').replace(/^\/+|\/+$/g, '')

/** Is `file` inside the folder `dir` ? `.` holds everything */
export const under = (dir, file) => dir === '.' || file.startsWith(`${normalise(dir)}/`)

/**
 * A test file, by its name alone : `*.test.*` or `*.spec.*`. The runner executes
 * what this accepts, so a helper or a fixture under `tests/` is not one — it is
 * source, and the style gate reads it as such.
 */
export const isTest = (file) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(file)

/**
 * What the gate sees in a file : `source`, `component`, `unjudged` (a stack file
 * the kit does not judge), `page`, `lessons`, or null when no rule applies to it.
 * @param {string} file Path relative to the app
 * @param {Config} config
 * @returns {'source' | 'component' | 'unjudged' | 'page' | 'lessons' | null}
 */
export function kindOf(file, config) {
	if (file === normalise(config.lessons.file)) return 'lessons'
	for (const part of file.split('/')) {
		if (part.startsWith('.') || SKIPPED_DIRS.includes(part)) return null
	}
	if (config.ignore.some((prefix) => under(prefix, file))) return null
	const ext = path.extname(file)
	if (ext === '.md') return config.docs.some((dir) => under(dir, file)) ? 'page' : null
	if (!config.roots.some((dir) => under(dir, file))) return null
	if (COMPONENT_EXT.includes(ext)) return 'component'
	if (UNJUDGED_EXT.includes(ext)) return 'unjudged'
	return JS_EXT.includes(ext) && !/\.d\.[cm]?ts$/.test(file) ? 'source' : null
}

/**
 * What changed, relative to the current folder and limited to it : since
 * `base` (committed against it, staged, unstaged and untracked), or what is
 * staged when `base` is null.
 * @param {string} program
 * @param {string | null} base
 * @param {string} filter git's `--diff-filter` : `ACMR` the files on disk, `D` the deleted ones
 * @returns {string[]}
 */
export function changedFiles(program, base, filter = 'ACMR') {
	const diff = ['diff', '--name-only', '--relative', `--diff-filter=${filter}`]
	if (base === null) return git([...diff, '--cached'])
	if (git(['rev-parse', '--verify', '--quiet', `${base}^{commit}`]).length === 0)
		fail(program, `--base ${base} is not a commit of this repository`)
	const files = [...git([...diff, `${base}...HEAD`]), ...git([...diff, 'HEAD'])]
	if (filter.includes('A')) files.push(...git(['ls-files', '--others', '--exclude-standard']))
	return files
}

// What git ignores under the current folder, read once per run.
let ignored = null

/**
 * The paths git ignores under the current folder, untracked ones only, an
 * ignored folder as one entry. Outside a repository, nothing.
 * @returns {Record<string, true>}
 */
function ignoredPaths() {
	if (ignored !== null) return ignored
	ignored = {}
	const args = ['-c', 'core.quotePath=false', 'ls-files', '--others', '--ignored', '--exclude-standard', '--directory']
	for (const line of git(args)) {
		const entry = normalise(line)
		// The current folder itself ignored by an outer repository is still the app.
		if (entry !== '' && entry !== '.') ignored[entry] = true
	}
	return ignored
}

/**
 * Every file under `dirs`, relative to the current folder ; dot-folders, what a
 * build or an install writes, and what git ignores are left out — the one file
 * list every step of a run reads.
 * @param {string[]} dirs
 * @returns {string[]}
 */
export function walk(dirs) {
	const skip = ignoredPaths()
	const files = []
	/** Lists one folder, then its sub-folders */
	const visit = (dir) => {
		let entries = []
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true })
		} catch {
			return
		}
		for (const entry of entries) {
			const name = entry.name
			if (name.startsWith('.') || SKIPPED_DIRS.includes(name)) continue
			const full = path.join(dir, name)
			const rel = normalise(full)
			if (skip[rel]) continue
			if (entry.isDirectory()) visit(full)
			else files.push(rel)
		}
	}
	for (const dir of dirs) visit(dir)
	return files
}

/**
 * The files of a run that a rule applies to, sorted, each once.
 * @param {string} program
 * @param {Record<string, string | boolean>} args
 * @param {Config} config
 * @returns {string[]}
 */
export function selectFiles(program, args, config) {
	const candidates = args.all
		? [...walk([...config.roots, ...config.docs]), config.lessons.file]
		: changedFiles(program, args.staged ? null : args.base)
	const seen = {}
	for (const candidate of candidates) {
		const file = normalise(candidate)
		// A rename's old half is in the diff and no longer on disk.
		if (kindOf(file, config) !== null && fs.existsSync(file)) seen[file] = true
	}
	return Object.keys(seen).sort()
}

/**
 * The lines a diff touched in one file, or null when the whole file is new.
 * @param {string} file
 * @param {string} base
 * @returns {number[][] | null}
 */
export function changedHunks(file, base) {
	if (git(['ls-files', '--', file]).length === 0) return null
	const ranges = []
	/** Collects the `+from,count` side of every hunk header */
	const collect = (args) => {
		for (const line of git(args)) {
			const m = line.match(/^@@ -\S+ \+(\d+)(?:,(\d+))?/)
			if (m === null) continue
			const from = Number(m[1])
			const count = m[2] === undefined ? 1 : Number(m[2])
			if (count > 0) ranges.push([from, from + count - 1])
		}
	}
	collect(['diff', '-U0', '--no-color', `${base}...HEAD`, '--', file])
	collect(['diff', '-U0', '--no-color', 'HEAD', '--', file])
	return ranges
}
