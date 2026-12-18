// The node:test adapter : a reporter. One line in a project's package.json :
//
//   "test:view": "node --test --test-reporter=/workspace/.devcontainer/skills/test-view/adapters/node.mjs test/*.test.mjs"
//
// It also composes onto a `run()` stream : `run({ files }).compose(reporter)`.
// The run's exit code stays node's own : a failing test still fails the command ; a run where
// no test ran fails too.

import path from 'node:path'
import { createView, projectOf } from '../view.mjs'

/**
 * The file of an event, relative to the working folder.
 * @param {{ file?: string }} data
 * @returns {string | null}
 */
const fileOf = (data) => (data.file === undefined ? null : path.relative(process.cwd(), data.file))

/**
 * Is this event the whole file's test (the one node opens per file) ?
 * @param {{ file?: string, name?: string, nesting?: number }} data
 * @returns {boolean}
 */
const isFileLevel = (data) =>
	data.nesting === 0 && data.file !== undefined && path.resolve(String(data.name)) === data.file

/**
 * The first `at` line of a stack that is not inside node itself.
 * @param {string | undefined} stack
 * @returns {string | null}
 */
function locate(stack) {
	for (const line of String(stack ?? '').split('\n')) {
		const at = /(?:\(|at )(?:file:\/\/)?(\/[^():\s]+:\d+:\d+)\)?$/.exec(line.trim())
		if (at && !at[1].includes('/node_modules/')) return path.relative(process.cwd(), at[1])
	}
	return null
}

/**
 * The reporter : events of `node --test` into the view.
 * @param {AsyncIterable<{ type: string, data: any }>} source
 * @returns {AsyncGenerator<string>}
 */
export default async function* reporter(source) {
	const view = createView({ project: process.env.TEST_VIEW_PROJECT ?? projectOf(process.cwd()), runner: 'node' })
	for await (const event of source) {
		const data = event.data ?? {}
		const file = fileOf(data)
		if (file === null) continue
		const type = event.type
		if (type === 'test:stderr') view.output(file, data.message)
		else if (isFileLevel(data)) {
			if (type === 'test:enqueue') view.add(file)
			else if (type === 'test:dequeue') view.start(file)
			else if (type === 'test:complete') {
				const error = data.details?.error
				// A file's own failure says only « test failed » : the view shows its last stderr line instead.
				const message = error?.failureType === 'subtestsFailed' ? '' : (error?.cause?.message ?? '')
				view.end(file, { ok: data.details?.passed !== false, ms: data.details?.duration_ms, message })
			}
		} else if (type === 'test:complete' && data.details?.type !== 'suite') {
			// `test:complete` comes when a test ends ; `test:pass` / `test:fail` wait their turn in
			// file order, so a slow first file would hold every count back.
			const error = data.details?.error
			if (error?.failureType === 'subtestsFailed') continue
			const cause = error?.cause
			view.test(file, {
				name: data.name,
				ok: data.details?.passed !== false,
				skip: data.skip !== undefined || data.todo !== undefined,
				message: cause instanceof Error ? cause.message : String(cause ?? data.details?.error?.message ?? ''),
				location: locate(cause?.stack),
			})
		}
	}
	if (view.finish().empty) process.exitCode = 1
}
