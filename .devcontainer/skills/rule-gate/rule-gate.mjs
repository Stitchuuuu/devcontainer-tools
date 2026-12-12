#!/usr/bin/env node
// The rule kit's CLI : copies the kit into an app, and runs its two checks.
//
//   rule-gate.mjs install <app-dir>                        copy the kit, once
//   rule-gate.mjs check <app-dir> [--base <ref> | --all]   format, then style
//
// Nothing here needs a model : a person, a hook or an orchestrator calls it
// the same way. Exit 0 green, 1 refused, 2 not measured.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const KIT = path.join(HERE, 'kit')
const MANIFEST = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'))

// What install adds to the app's package.json.
const SCRIPTS = { format: 'node tools/gate/format.mjs --all', style: 'node tools/gate/style-gate.mjs --all' }

const HELP = `rule-gate.mjs <command> <app-dir>

  install <app-dir>
      Copies the kit into the app : tools/gate/ (the programs and their config),
      docs/dev/rules/ (the rules, comments first) and .prettierrc. Adds the
      \`format\` and \`style\` scripts and the pinned prettier to its package.json.
      An existing file is never overwritten : it is listed, and nothing is written.

  check <app-dir> [--base <ref> | --all]
      Runs the format check, then the style gate, on the files changed since
      <ref> or on the whole tree (the default). Uses the app's own copy of the
      kit ; an app without one is judged with this folder's.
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
	const prettier = MANIFEST.devDependencies.prettier

	const files = listFiles(KIT)
	const blocking = files.filter((file) => fs.existsSync(path.join(app, file)))
	if (fs.existsSync(path.join(app, 'tools/gate/KIT'))) blocking.push('tools/gate/KIT')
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
	for (const name in SCRIPTS) scripts[name] = SCRIPTS[name]
	dev.prettier ??= prettier
	// The app's own indentation is kept : its package.json is not ours to restyle.
	const indent = /^( +)"/m.exec(raw)?.[1] ?? '\t'
	fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, indent)}\n`)

	const out = [`rule-gate install : kit ${MANIFEST.version} copied into ${app}`]
	for (const file of files) out.push(`  ${file}`)
	out.push('  tools/gate/KIT')
	out.push(`  package.json — scripts \`format\`, \`style\` ; devDependency prettier ${dev.prettier}`)
	out.push('Next : `npm install` in the app, then plant a breach and see the gate red once —')
	out.push('a gate that has never been red has never been tested.')
	process.stdout.write(`${out.join('\n')}\n`)
	return 0
}

/**
 * Runs the format check then the style gate in an app, and prints one verdict.
 * @param {string} app
 * @param {string[]} mode `--base <ref>` or `--all`
 * @returns {number} The exit code
 */
function check(app, mode) {
	const own = fs.existsSync(path.join(app, 'tools/gate/style-gate.mjs'))
	const gate = own ? path.join(app, 'tools/gate') : path.join(KIT, 'tools/gate')
	const local = path.join(app, 'rules.config.mjs')
	const config = !own && fs.existsSync(local) ? ['--config', local] : []
	if (!own) process.stdout.write(`rule-gate check : no kit in ${app} — judged with the skill's copy\n\n`)

	const verdicts = []
	for (const program of ['format.mjs', 'style-gate.mjs']) {
		const run = spawnSync(process.execPath, [path.join(gate, program), ...mode, ...config], {
			cwd: app,
			stdio: 'inherit',
		})
		verdicts.push(run.status ?? 2)
		process.stdout.write('\n')
	}
	const words = verdicts.map((code) => (code === 0 ? 'green' : code === 1 ? 'RED' : 'NOT MEASURED'))
	process.stdout.write(`rule gate : format ${words[0]} · style ${words[1]}\n`)
	if (verdicts.includes(1)) return 1
	return verdicts.includes(2) ? 2 : 0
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
