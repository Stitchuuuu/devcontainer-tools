#!/usr/bin/env node
// The format check : tabs, no `;`, single quotes — the app's .prettierrc,
// applied by Prettier to the files of a run.
//
//   format.mjs --base <ref>     the files changed since <ref>
//   format.mjs --all            the whole tree
//   format.mjs --all --write    rewrite them instead of refusing
//
// Exit 0 all formatted, 1 a file is not, 2 Prettier could not run — which is
// « not measured », never a pass.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fail, kindOf, loadConfig, parseArgs, saveReport, selectFiles } from './files.mjs'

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

/** Reads the command line, runs Prettier on the selected files, reports */
async function main() {
	const args = parseArgs(PROGRAM, HELP, ['--write'])
	const config = await loadConfig(PROGRAM, args.config)
	const files = selectFiles(PROGRAM, args, config).filter((file) => kindOf(file, config) === 'source')
	const checked = files.length
	const prettier = findPrettier()
	if (prettier === null)
		fail(PROGRAM, 'prettier is not installed — run `npm install` in the app ; nothing was measured')
	const version = prettier.version

	let unformatted = []
	if (checked > 0) {
		// The app's own .prettierrc when it has one, else the one shipped with this folder.
		const here = path.dirname(fileURLToPath(import.meta.url))
		const rc = fs.existsSync('.prettierrc') ? [] : ['--config', path.resolve(here, '../../.prettierrc')]
		const mode = args.write ? '--write' : '--list-different'
		const run = spawnSync(process.execPath, [prettier.bin, mode, ...rc, ...files], {
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024,
		})
		// Exit 2 is Prettier's own failure : a file it cannot parse, a broken config.
		if (run.status !== 0 && run.status !== 1) fail(PROGRAM, `prettier ${version} failed :\n${run.stderr || run.stdout}`)
		if (!args.write) unformatted = run.stdout.split('\n').filter((line) => line !== '')
	}

	const errors = unformatted.length
	const report = { totals: { errors, warnings: 0, infos: 0 }, checked, prettier: version, unformatted }
	saveReport(report)
	if (args.json) {
		process.stdout.write(`${JSON.stringify(report, null, '\t')}\n`)
	} else if (args.write) {
		process.stdout.write(`format : ${checked} file(s) written in the app's format (prettier ${version})\n`)
	} else if (errors === 0) {
		process.stdout.write(`format : ${checked} file(s) checked — all in the app's format (prettier ${version})\n`)
	} else {
		const out = [`format — ${errors} file(s) refused, of ${checked} checked (prettier ${version})`]
		for (const file of unformatted) out.push(`  ${file}`)
		out.push('  → node tools/gate/format.mjs --all --write rewrites them : tabs, no `;`, single quotes.')
		process.stdout.write(`${out.join('\n')}\n`)
	}
	process.exitCode = errors > 0 ? 1 : 0
}

await main()
