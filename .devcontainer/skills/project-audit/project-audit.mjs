#!/usr/bin/env node
// A read-only audit of a running app, and its code-check page.
//
//   project-audit.mjs measure <app-dir> [--plans <dir>] [--kept <dir>]… [--json] [--measures <file.json>]
//   project-audit.mjs page <app-dir> --out <dir> --questions <file.json> [--measures <file.json>] [--kept <dir>]… [--seed <n>] [--pages <dir>]
//
// Nothing is written inside <app-dir> : no install, no formatter with --write,
// no branch, no commit. `page` writes into --out and one stub on the review server.

import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { measure, toMarkdown } from './measure.mjs'
import { PAGES, writePage } from './page.mjs'

const HELP = `project-audit — a read-only audit of an app, and its code-check page

  measure <app-dir> [--plans <dir>] [--kept <dir>]… [--json] [--measures <file.json>]
      The six axes — Rules, Gate, Docs, Layout, Tests, Plans — each line a
      number with its source, as Markdown tables (or JSON). The Gate axis runs
      rule-gate's \`check --all --json\` from outside, with the skill's kit.
      --plans : the app's plans folder (default /workspace/plans/<app name>).
      --kept : a folder of the app holding fixture code (tests, benchmarks),
      counted apart like \`fixtures/\` ; repeat it for several.
      --measures : a saved \`measure --json\` output, rendered without a second run.

  page <app-dir> --out <dir> --questions <file.json> [--measures <file.json>] [--kept <dir>]… [--seed <n>] [--pages <dir>]
      The code-check page : five cards (tree, where is what, files picked by
      rule, rules, tests) in --out, and its stub in the review server's drafts
      folder (--pages, default ${PAGES}). --questions : card 2's five
      { "question", "answer", "docs" } objects. --measures : a \`measure --json\`
      output, to skip a second gate run. --seed : the random pick's seed.

Exit : 0 done · 2 a usage error or an app that is not a folder.
`

/**
 * Stops on a usage error, exit 2
 * @param {string} message
 */
function usage(message) {
	process.stderr.write(`project-audit : ${message}\n`)
	process.exit(2)
}

/**
 * Reads the command line and runs one command
 * @returns {number}  The exit code
 */
function main() {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			json: { type: 'boolean' },
			help: { type: 'boolean' },
			plans: { type: 'string' },
			out: { type: 'string' },
			questions: { type: 'string' },
			measures: { type: 'string' },
			seed: { type: 'string' },
			pages: { type: 'string' },
			kept: { type: 'string', multiple: true },
		},
	})
	const [command, dir] = positionals
	if (values.help || !command) {
		process.stdout.write(HELP)
		return command || values.help ? 0 : 2
	}
	if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) usage(`${dir ?? 'the app'} is not a folder`)
	const app = path.resolve(dir)
	const options = { kept: values.kept ?? [], ...(values.plans ? { plans: path.resolve(values.plans) } : {}) }
	if (command === 'measure') {
		const result = values.measures ? JSON.parse(fs.readFileSync(values.measures, 'utf8')) : measure(app, options)
		if (result.app !== app) usage(`--measures is of ${result.app}, not ${app}`)
		process.stdout.write(values.json ? `${JSON.stringify(result, null, '\t')}\n` : `${toMarkdown(result)}\n`)
		return 0
	}
	if (command === 'page') {
		if (!values.out || !values.questions) usage('page needs --out and --questions')
		const questions = JSON.parse(fs.readFileSync(values.questions, 'utf8'))
		if (!Array.isArray(questions) || questions.length !== 5) usage('--questions holds exactly five questions')
		const result = values.measures ? JSON.parse(fs.readFileSync(values.measures, 'utf8')) : measure(app, options)
		if (result.app !== app) usage(`--measures is of ${result.app}, not ${app}`)
		const seed = values.seed ? Number(values.seed) : Date.now() % 100000
		const page = writePage(result, { out: values.out, questions, seed, pages: values.pages ?? PAGES })
		process.stdout.write(
			`${page.url}  ${page.cards} cards, seed ${seed} — ${path.resolve(values.out)}\nstub : ${page.stub}\n`,
		)
		return 0
	}
	usage(`unknown command ${command} (--help)`)
	return 2
}

process.exitCode = main()
