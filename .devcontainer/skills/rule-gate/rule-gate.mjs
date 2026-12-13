#!/usr/bin/env node
// The rule kit's CLI : copies the kit into an app, and runs its gate.
//
//   rule-gate.mjs install <app-dir>      copy the kit and the pre-commit hook, once
//   rule-gate.mjs check <app-dir> [--base <ref> | --staged | --release <ref> | --all]
//                                        format, style, doc references, tests
//
// Nothing here needs a model : a person, a hook or an orchestrator calls it
// the same way. Exit 0 green, 1 refused, 2 not measured.

import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const KIT = path.join(HERE, 'kit')
const MANIFEST = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'))

// What install adds to the app's package.json.
const SCRIPTS = {
	format: 'node tools/gate/format.mjs --all',
	style: 'node tools/gate/style-gate.mjs --all',
	gate: 'node tools/gate/gate.mjs',
}

const HELP = `rule-gate.mjs <command> <app-dir>

  install <app-dir>
      Copies the kit into the app : tools/gate/ (the programs and their config),
      docs/dev/rules/ (the five rules : comments, code style,
      structure, tests, dependencies, each with its French twin
      <name>.fr.md) and .prettierrc. Adds the
      \`format\`, \`style\` and \`gate\` scripts and the pinned prettier to its
      package.json — with prettier-plugin-svelte when the app uses Svelte —,
      and a git pre-commit hook running \`gate.mjs --staged\`.
      An existing file or hook is never overwritten : it is listed, and nothing
      is written.

  check <app-dir> [--base <ref> | --staged | --release <ref> | --all]
      Runs the gate : format, style, doc references, tests. \`--all\` (the
      default) is the whole tree and the whole suite. Uses the app's own copy
      of the kit ; an app without one is judged with this folder's.
`

/**
 * Stops on a usage or setup error : exit 2, which is never a verdict.
 * @param {string} message
 */
function fail(message) {
	process.stderr.write(`rule-gate.mjs : ${message}\n`)
	process.exit(2)
}

/**
 * Every file under `dir`, relative to it.
 * @param {string} dir
 * @param {string} prefix
 * @returns {string[]}
 */
function listFiles(dir, prefix = '') {
	const files = []
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const name = entry.name
		const rel = prefix === '' ? name : `${prefix}/${name}`
		if (entry.isDirectory()) files.push(...listFiles(path.join(dir, name), rel))
		else files.push(rel)
	}
	return files.sort()
}

/**
 * Where the app's pre-commit hook goes and what it says ; null when the app
 * is in no git repository.
 * @param {string} app
 * @returns {{ file: string, text: string } | null}
 */
function hookFor(app) {
	/** One line of git's answer, from the app's folder */
	const ask = (args) => {
		try {
			return execFileSync('git', args, {
				cwd: app,
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore'],
			}).trim()
		} catch {
			return null
		}
	}
	const prefix = ask(['rev-parse', '--show-prefix'])
	const hooks = ask(['rev-parse', '--git-path', 'hooks'])
	if (prefix === null || hooks === null) return null
	const where = (prefix === '' ? '.' : prefix).replaceAll("'", "'\\''")
	const text = [
		'#!/bin/sh',
		'# The rule gate before every commit : format, style, doc references and the',
		'# tests the staged change reaches. Installed by rule-gate.',
		'cd "$(git rev-parse --show-toplevel)" || exit 2',
		`cd '${where}' || exit 2`,
		'exec node tools/gate/gate.mjs --staged',
		'',
	].join('\n')
	return { file: path.join(path.resolve(app, hooks), 'pre-commit'), text }
}

/**
 * Does the app use Svelte : a `.svelte` file, or `svelte` in the dependencies
 * of one of its `package.json` ? node_modules and dot-folders are not read.
 * @param {string} dir
 * @returns {boolean}
 */
function usesSvelte(dir) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const name = entry.name
		if (name.startsWith('.') || name === 'node_modules') continue
		const full = path.join(dir, name)
		if (entry.isDirectory()) {
			if (usesSvelte(full)) return true
		} else if (name.endsWith('.svelte')) return true
		else if (name === 'package.json') {
			let manifest = null
			try {
				manifest = JSON.parse(fs.readFileSync(full, 'utf8'))
			} catch {
				continue
			}
			for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
				if (manifest[field]?.svelte !== undefined) return true
			}
		}
	}
	return false
}

/**
 * Copies the kit into an app. Checks everything first, so a refusal leaves the
 * app untouched.
 * @param {string} app
 * @returns {number} The exit code
 */
function install(app) {
	const manifestPath = path.join(app, 'package.json')
	if (!fs.existsSync(manifestPath)) fail(`${app} has no package.json — create the app first (\`npm init\`)`)
	const raw = fs.readFileSync(manifestPath, 'utf8')
	const manifest = JSON.parse(raw)
	const scripts = (manifest.scripts ??= {})
	const dev = (manifest.devDependencies ??= {})
	const pinned = MANIFEST.devDependencies
	const svelte = usesSvelte(app)

	const files = listFiles(KIT)
	const blocking = files.filter((file) => fs.existsSync(path.join(app, file)))
	if (fs.existsSync(path.join(app, 'tools/gate/KIT'))) blocking.push('tools/gate/KIT')
	const hook = hookFor(app)
	if (hook !== null && fs.existsSync(hook.file)) blocking.push(`${hook.file} — a pre-commit hook is already there`)
	for (const name in SCRIPTS) {
		const current = scripts[name]
		if (current !== undefined && current !== SCRIPTS[name])
			blocking.push(`package.json — script \`${name}\` : ${current}`)
	}
	const count = blocking.length
	if (count > 0) {
		const out = [`rule-gate install : ${count} thing(s) already there — nothing was written`]
		for (const item of blocking) out.push(`  ${item}`)
		out.push('Move or merge them by hand, then run install again : the kit never overwrites.')
		process.stdout.write(`${out.join('\n')}\n`)
		return 1
	}

	for (const file of files) {
		const target = path.join(app, file)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(KIT, file), target)
	}
	const today = new Date().toISOString().slice(0, 10)
	fs.writeFileSync(
		path.join(app, 'tools/gate/KIT'),
		`kit version : ${MANIFEST.version} · rule-gate · installed ${today}\n`,
	)
	if (hook !== null) {
		fs.mkdirSync(path.dirname(hook.file), { recursive: true })
		fs.writeFileSync(hook.file, hook.text, { mode: 0o755 })
	}
	for (const name in SCRIPTS) scripts[name] = SCRIPTS[name]
	dev.prettier ??= pinned.prettier
	if (svelte) dev['prettier-plugin-svelte'] ??= pinned['prettier-plugin-svelte']
	// The app's own indentation is kept : its package.json is not ours to restyle.
	const indent = /^( +)"/m.exec(raw)?.[1] ?? '\t'
	fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, indent)}\n`)

	const out = [`rule-gate install : kit ${MANIFEST.version} copied into ${app}`]
	for (const file of files) out.push(`  ${file}`)
	out.push('  tools/gate/KIT')
	const plugin = svelte ? `, prettier-plugin-svelte ${dev['prettier-plugin-svelte']}` : ''
	out.push(`  package.json — scripts \`format\`, \`style\`, \`gate\` ; devDependency prettier ${dev.prettier}${plugin}`)
	out.push(
		hook === null
			? '  no git repository : no pre-commit hook'
			: `  ${hook.file} — runs the gate on what a commit holds`,
	)
	out.push('Next : `npm install` in the app, then plant a breach and see the gate red once —')
	out.push('a gate that has never been red has never been tested.')
	process.stdout.write(`${out.join('\n')}\n`)
	return 0
}

/**
 * Runs the gate in an app : its own copy of the kit, else this folder's.
 * @param {string} app
 * @param {string[]} mode `--base <ref>`, `--staged`, `--release <ref>` or `--all`
 * @returns {number} The exit code
 */
function check(app, mode) {
	const own = fs.existsSync(path.join(app, 'tools/gate/gate.mjs'))
	const gate = own ? path.join(app, 'tools/gate') : path.join(KIT, 'tools/gate')
	const local = path.join(app, 'rules.config.mjs')
	const config = !own && fs.existsSync(local) ? ['--config', local] : []
	if (!own)
		(mode.includes('--json') ? process.stderr : process.stdout).write(
			`rule-gate check : no kit in ${app} — judged with the skill's copy\n\n`,
		)
	const run = spawnSync(process.execPath, [path.join(gate, 'gate.mjs'), ...mode, ...config], {
		cwd: app,
		stdio: 'inherit',
		// Read-only : git, and the tests that run it, take no optional lock, so
		// a repository nested in the app keeps its index.
		env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
	})
	return run.status ?? 2
}

/** Reads the command line and runs the command */
function main() {
	const [command, dir, ...rest] = process.argv.slice(2)
	if (command === undefined || command === '--help') {
		process.stdout.write(HELP)
		process.exit(command === undefined ? 2 : 0)
	}
	if (command !== 'install' && command !== 'check') fail(`unknown command ${command} (--help)`)
	if (dir === undefined || dir.startsWith('--')) fail(`${command} needs the app's folder`)
	const app = path.resolve(dir)
	if (!fs.existsSync(app)) fail(`${app} does not exist`)
	if (command === 'install') {
		if (rest.length > 0) fail(`install takes the app's folder and nothing else — got ${rest.join(' ')}`)
		process.exitCode = install(app)
		return
	}
	process.exitCode = check(app, rest.length === 0 ? ['--all'] : rest)
}

main()
