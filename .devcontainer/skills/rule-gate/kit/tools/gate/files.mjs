// What a gate program judges : its arguments, the config, the files of a run.
//
// Two modes, the same in every program of this folder. `--base <ref>` takes
// what changed since the ref, `--all` takes the whole tree under the roots.

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const JS_EXT = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx']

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

/**
 * Reads the command line shared by the gate programs.
 * @param {string} program
 * @param {string} help
 * @param {string[]} extra Boolean flags of this program only
 * @returns {Record<string, string | boolean>}
 */
export function parseArgs(program, help, extra = []) {
	const argv = process.argv.slice(2)
	if (argv.includes('--help')) {
		process.stdout.write(help)
		process.exit(0)
	}
	const valued = ['--base', '--config']
	const known = [...valued, '--all', '--json', ...extra]
	const args = {}
	for (let i = 0; i < argv.length; i++) {
		const flag = argv[i]
		if (!known.includes(flag)) fail(program, `unknown argument ${flag} (--help)`)
		const key = flag.slice(2)
		if (!valued.includes(flag)) {
			args[key] = true
			continue
		}
		const value = argv[++i]
		if (value === undefined || value.startsWith('--')) fail(program, `${flag} needs a value`)
		args[key] = value
	}
	const base = args.base
	if (base === undefined && !args.all)
		fail(program, '--base <ref> or --all is required : judge a diff or judge the tree, never a guess')
	if (base !== undefined && args.all) fail(program, '--base and --all are exclusive')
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
	const config = (await import(pathToFileURL(file).href)).default
	if (!Array.isArray(config?.roots)) fail(program, `${file} exports no \`roots\` list`)
	return config
}

/**
 * Runs git and returns its non-empty output lines ; a failure is no line.
 * @param {string[]} args
 * @returns {string[]}
 */
export function git(args) {
	try {
		return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
			.split('\n')
			.filter((line) => line !== '')
	} catch {
		return []
	}
}

/** One spelling for a path : no `./`, no leading or trailing slash */
export const normalise = (value) => value.replace(/^(\.\/)+/, '').replace(/^\/+|\/+$/g, '')

/** Is `file` inside the folder `dir` ? `.` holds everything */
const under = (dir, file) => dir === '.' || file.startsWith(`${normalise(dir)}/`)

/** A test file, by its folder or by its name */
export const isTest = (file) =>
	/(^|\/)(tests?|__tests__)\//.test(file) || /\.(test|spec|suite)\.[cm]?[jt]sx?$/.test(file)

/**
 * What the gate sees in a file : `source`, `page`, `lessons`, or null when no
 * rule applies to it.
 * @param {string} file Path relative to the app
 * @param {Config} config
 * @returns {'source' | 'page' | 'lessons' | null}
 */
export function kindOf(file, config) {
	if (file === normalise(config.lessons.file)) return 'lessons'
	for (const part of file.split('/')) {
		if (part.startsWith('.') || SKIPPED_DIRS.includes(part)) return null
	}
	if (config.ignore.some((prefix) => under(prefix, file))) return null
	const ext = path.extname(file)
	if (ext === '.md') return config.docs.some((dir) => under(dir, file)) ? 'page' : null
	if (!JS_EXT.includes(ext) || /\.d\.[cm]?ts$/.test(file)) return null
	return config.roots.some((dir) => under(dir, file)) ? 'source' : null
}

/**
 * What changed since `base` : committed against it, staged, unstaged and
 * untracked, relative to the current folder and limited to it.
 * @param {string} program
 * @param {string} base
 * @returns {string[]}
 */
function changedFiles(program, base) {
	if (git(['rev-parse', '--verify', '--quiet', `${base}^{commit}`]).length === 0)
		fail(program, `--base ${base} is not a commit of this repository`)
	return [
		...git(['diff', '--name-only', '--relative', '--diff-filter=ACMR', `${base}...HEAD`]),
		...git(['diff', '--name-only', '--relative', '--diff-filter=ACMR', 'HEAD']),
		...git(['ls-files', '--others', '--exclude-standard']),
	]
}

/**
 * Every file under `dirs`, relative to the current folder.
 * @param {string[]} dirs
 * @returns {string[]}
 */
function walk(dirs) {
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
			if (entry.isDirectory()) visit(full)
			else files.push(normalise(full))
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
		: changedFiles(program, args.base)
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
