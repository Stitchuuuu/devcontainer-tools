#!/usr/bin/env node
// test-view — a test run you can watch, and a map of what is tested, for any project.
//
//   test-view.mjs run node [files…]     node:test, through the reporter (default test/**/*.test.mjs)
//   test-view.mjs run pytest [args…]    pytest
//   test-view.mjs run sh <files…>       bash suites (*.test.sh)
//   test-view.mjs watch [project]       follows the newest run of a project, started elsewhere
//   test-view.mjs map [app] [--json]    what is tested, by feature, then the files
//
// Exit : the run's own code for `run` ; 0 for `watch` and `map`, 2 on a bad command line.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createView, lineOf, projectOf, stateDir } from './view.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const HELP = fs
	.readFileSync(fileURLToPath(import.meta.url), 'utf8')
	.split('\n')
	.slice(3, 9)
	.map((l) => l.slice(3))
	.join('\n')

/**
 * Runs a suite through one runner's adapter.
 * @param {string} runner
 * @param {string[]} args
 * @returns {Promise<number>}
 */
async function runSuite(runner, args) {
	if (runner === 'node') {
		const files = args.length > 0 ? args : ['test/**/*.test.mjs']
		const reporter = path.join(HERE, 'adapters', 'node.mjs')
		return (
			spawnSync(
				process.execPath,
				['--test', `--test-reporter=${reporter}`, '--test-reporter-destination=stdout', ...files],
				{
					stdio: 'inherit',
				},
			).status ?? 1
		)
	}
	const adapters = { pytest: 'pytest.mjs', sh: 'sh.mjs' }
	if (adapters[runner] === undefined) return usage(`unknown runner « ${runner} » — node, pytest or sh`)
	const adapter = await import(path.join(HERE, 'adapters', adapters[runner]))
	const view = createView({ project: process.env.TEST_VIEW_PROJECT ?? projectOf(process.cwd()), runner })
	const code = await adapter.run(args, view)
	const summary = view.finish()
	return code !== 0 || summary.fail > 0 || summary.empty ? code || 1 : 0
}

/**
 * The newest run log of a project.
 * @param {string} project
 * @returns {string | null}
 */
function newestLog(project) {
	const dir = path.join(stateDir(project), 'runs')
	if (!fs.existsSync(dir)) return null
	const logs = fs
		.readdirSync(dir)
		.filter((name) => name.endsWith('.jsonl'))
		.sort()
	return logs.length === 0 ? null : path.join(dir, logs.at(-1))
}

/**
 * Follows the newest run of a project : its line, its failures, its end. Waits for a run
 * when none is going, and says so every 10 s.
 * @param {string} project
 * @returns {Promise<number>}
 */
async function watch(project) {
	const tty = process.stdout.isTTY === true
	let log = null
	let read = 0
	let waited = 0
	let lastLine = ''
	for (;;) {
		const newest = newestLog(project)
		if (newest !== log && newest !== null) {
			const first = JSON.parse(fs.readFileSync(newest, 'utf8').split('\n')[0] || '{}')
			const ended = fs.readFileSync(newest, 'utf8').includes('"type":"end"')
			if (log === null && ended) {
				process.stdout.write(`dernier passage de ${project}, déjà fini :\n`)
			}
			log = newest
			read = 0
			process.stdout.write(`passage ${path.basename(newest)} — ${first.runner ?? '?'} dans ${first.cwd ?? '?'}\n`)
		}
		if (log === null) {
			if (waited % 10_000 === 0)
				process.stdout.write(`aucun passage de ${project} encore (${stateDir(project)}) — j’attends…\n`)
			waited += 500
			await new Promise((resolve) => setTimeout(resolve, 500))
			continue
		}
		const text = fs.readFileSync(log, 'utf8')
		const records = text.slice(read).split('\n')
		const rest = records.pop()
		read = text.length - rest.length
		for (const raw of records) {
			if (raw === '') continue
			const record = JSON.parse(raw)
			if (record.type === 'fail')
				say(tty, `ÉCHEC ${record.file} › ${record.name}${record.message ? ` — ${record.message.split('\n')[0]}` : ''}`)
			else if (record.type === 'hang')
				say(tty, `rien depuis ${Math.round(record.quiet / 1000)} s — tourne encore : ${record.running.join(', ')}`)
			else if (record.type === 'progress' || record.type === 'end') {
				const line = lineOf(record)
				if (tty) process.stdout.write(`\r\x1b[K${line}`)
				else if (line !== lastLine) process.stdout.write(`${line}\n`)
				lastLine = line
			}
			if (record.type === 'end') {
				say(tty, `fini : ${record.pass} ok · ${record.fail} échec · ${record.skip} ignoré — ${log}`)
				return 0
			}
		}
		await new Promise((resolve) => setTimeout(resolve, 500))
	}
}

/**
 * A line printed for good, under the live line on a terminal.
 * @param {boolean} tty
 * @param {string} text
 * @returns {void}
 */
const say = (tty, text) => process.stdout.write(`${tty ? '\r\x1b[K' : ''}${text}\n`)

/**
 * Prints why the command line is refused, and the help.
 * @param {string} why
 * @returns {number}
 */
function usage(why) {
	process.stderr.write(`test-view : ${why}\n\n${HELP}\n`)
	return 2
}

/**
 * Reads the command line and runs the command.
 * @returns {Promise<number>}
 */
async function main() {
	const [command, ...rest] = process.argv.slice(2)
	if (command === 'run') {
		const [runner, ...args] = rest
		return runner === undefined ? usage('run needs a runner') : runSuite(runner, args)
	}
	if (command === 'watch') return watch(rest[0] ?? process.env.TEST_VIEW_PROJECT ?? projectOf(process.cwd()))
	if (command === 'map') {
		const { mapOf, renderMap } = await import('./map.mjs')
		const json = rest.includes('--json')
		const app = path.resolve(rest.find((arg) => !arg.startsWith('--')) ?? '.')
		if (!fs.existsSync(app)) return usage(`no folder ${app}`)
		const map = mapOf(app)
		process.stdout.write(json ? `${JSON.stringify(map, null, '\t')}\n` : renderMap(map, process.stdout.columns || 100))
		return 0
	}
	if (command === undefined || command === '--help' || command === '-h') {
		process.stdout.write(`${HELP}\n`)
		return 0
	}
	return usage(`unknown command « ${command} »`)
}

process.exitCode = await main()
