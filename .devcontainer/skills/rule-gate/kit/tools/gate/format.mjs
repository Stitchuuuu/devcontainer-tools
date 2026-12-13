#!/usr/bin/env node
// The format check : tabs, no `;`, single quotes — the app's .prettierrc,
// applied by Prettier to the files of a run.
//
//   format.mjs --base <ref>     the files changed since <ref>
//   format.mjs --all            the whole tree
//   format.mjs --all --write    rewrite them instead of refusing
//
// A component (`.svelte`) goes through Prettier's Svelte plugin : the one its
// nearest `package.json` resolves, else the app's root one, else the kit's.
// Exit 0 all formatted, 1 a file is not, 2 Prettier could not run or a file could not be judged — which is « not measured », never a pass.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
	componentRules,
	fail,
	kindOf,
	loadConfig,
	notMeasuredLines,
	parseArgs,
	saveReport,
	selectFiles,
	unjudgedWhy,
} from './files.mjs'

const PROGRAM = 'format.mjs'

const HELP = `format.mjs <--base <ref> | --staged | --all> [--write] [--json] [--config <file>]

  --base <ref>     Check the source files changed since <ref>.
  --staged         Check the source files the next commit holds.
  --all            Check every source file under the config's roots.
  --write          Rewrite the files in the app's format instead of refusing them.
  --json           Machine-readable output ; \`totals.errors\` counts the files.
  --config <file>  Another rules config than the rules.config.mjs beside this file.
  --help
`

/**
 * Finds the installed Prettier, resolved from this file's folder upwards.
 * @returns {{ bin: string, version: string } | null}
 */
function findPrettier() {
	try {
		const manifest = createRequire(import.meta.url).resolve('prettier/package.json')
		const { version } = JSON.parse(fs.readFileSync(manifest, 'utf8'))
		return { bin: path.join(path.dirname(manifest), 'bin/prettier.cjs'), version }
	} catch {
		return null
	}
}

/**
 * Finds Prettier's Svelte plugin for a component : the one its nearest
 * `package.json` (walking up to the app's root) can resolve, else the app's
 * root one, else the one beside this file.
 * @param {string} file The component, relative to the app's root
 * @returns {string | null} The plugin's entry
 */
function findSveltePlugin(file) {
	const root = path.resolve('.')
	const starts = []
	for (let dir = path.dirname(path.resolve(file)); dir.startsWith(root); dir = path.dirname(dir)) {
		if (fs.existsSync(path.join(dir, 'package.json'))) {
			starts.push(path.join(dir, 'package.json'))
			break
		}
		if (dir === root) break
	}
	starts.push(path.join(root, 'package.json'), fileURLToPath(import.meta.url))
	for (const from of starts) {
		try {
			return createRequire(from).resolve('prettier-plugin-svelte')
		} catch {
			// Not installed from there : the next place, or none.
		}
	}
	return null
}

/** Reads the command line, runs Prettier on the selected files, reports */
async function main() {
	const args = parseArgs(PROGRAM, HELP, ['--write'])
	const config = await loadConfig(PROGRAM, args.config)
	const formatComponents = componentRules(PROGRAM, config).format
	const files = []
	const components = []
	const notMeasured = []
	for (const file of selectFiles(PROGRAM, args, config)) {
		const kind = kindOf(file, config)
		if (kind === 'source') files.push(file)
		else if (kind === 'component') components.push(file)
		else if (kind === 'unjudged') notMeasured.push({ file, why: unjudgedWhy(file) })
	}
	// One Prettier run per plugin : each component resolves its own.
	const groups = { '': files }
	if (formatComponents) {
		const why = 'prettier-plugin-svelte is not installed — `npm install -D prettier-plugin-svelte` in the app'
		for (const file of components) {
			const plugin = findSveltePlugin(file)
			if (plugin === null) notMeasured.push({ file, why })
			else (groups[plugin] ??= []).push(file)
		}
	}
	const off = formatComponents ? [] : components
	let checked = 0
	for (const plugin in groups) checked += groups[plugin].length
	const prettier = findPrettier()
	if (prettier === null)
		fail(PROGRAM, 'prettier is not installed — run `npm install` in the app ; nothing was measured')
	const version = prettier.version

	const unformatted = []
	if (checked > 0) {
		// The app's own .prettierrc when it has one, else the one shipped with this folder.
		const here = path.dirname(fileURLToPath(import.meta.url))
		const rc = fs.existsSync('.prettierrc') ? [] : ['--config', path.resolve(here, '../../.prettierrc')]
		const mode = args.write ? '--write' : '--list-different'
		for (const plugin in groups) {
			const group = groups[plugin]
			if (group.length === 0) continue
			const plugins = plugin === '' ? [] : ['--plugin', plugin]
			const run = spawnSync(process.execPath, [prettier.bin, mode, ...rc, ...plugins, ...group], {
				encoding: 'utf8',
				maxBuffer: 64 * 1024 * 1024,
			})
			// Exit 2 is Prettier's own failure : a file it cannot parse, a broken config.
			if (run.status !== 0 && run.status !== 1)
				fail(PROGRAM, `prettier ${version} failed :\n${run.stderr || run.stdout}`)
			if (!args.write) unformatted.push(...run.stdout.split('\n').filter((line) => line !== ''))
		}
	}

	const errors = unformatted.length
	const report = {
		totals: { errors, warnings: 0, infos: 0 },
		checked,
		prettier: version,
		unformatted,
		not_measured: notMeasured,
		off_by_config: off,
	}
	saveReport(report)
	if (args.json) {
		process.stdout.write(`${JSON.stringify(report, null, '\t')}\n`)
	} else {
		let out = [`format : ${checked} file(s) checked — all in the app's format (prettier ${version})`]
		if (args.write) out = [`format : ${checked} file(s) written in the app's format (prettier ${version})`]
		else if (errors > 0) {
			out = [`format — ${errors} file(s) refused, of ${checked} checked (prettier ${version})`]
			for (const file of unformatted) out.push(`  ${file}`)
			out.push('  → node tools/gate/format.mjs --all --write rewrites them : tabs, no `;`, single quotes.')
		}
		out.push(...notMeasuredLines(notMeasured))
		if (off.length > 0) out.push(`  off by config : format on ${off.length} component(s) (config \`components\`)`)
		process.stdout.write(`${out.join('\n')}\n`)
	}
	if (errors > 0) process.exitCode = 1
	else process.exitCode = notMeasured.length > 0 ? 2 : 0
}

await main()
