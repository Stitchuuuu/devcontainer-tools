#!/usr/bin/env node
// The style rules, as a program : the part of the code rules that is a count,
// a pattern or a resolved link, checked the same way at every run.
//
//   style-gate.mjs --base <ref>   what changed since <ref> : a session end, a commit
//   style-gate.mjs --all          the whole tree : a release
//
// Every rule can be waived with `gate-ignore <rule-id> — <reason>`. The reason
// is mandatory, and every active waiver is printed at every run.
//
// A component (`.svelte`) is judged on its `<script>` blocks, at its own line
// numbers ; each rule can be switched off for components in the config.
//
// Exit 0 nothing refused, 1 a rule refused something, 2 the run could not
// start or a file of a stack the kit does not judge is in it.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkJsdoc, countComments, scan, scriptOf } from './comments.mjs'
import {
	changedHunks,
	componentRules,
	fail,
	isTest,
	kindOf,
	loadConfig,
	normalise,
	notMeasuredLines,
	parseArgs,
	saveReport,
	selectFiles,
	unjudgedWhy,
} from './files.mjs'

const PROGRAM = 'style-gate.mjs'

const HELP = `style-gate.mjs <--base <ref> | --staged | --all> [--json] [--config <file>]

  --base <ref>     Judge the files changed since <ref> : committed against it,
                   plus anything staged, unstaged or untracked. The budget of a
                   file you touched applies to the whole file.
  --staged         Judge the files the next commit holds.
  --all            Judge the whole tree under the config's roots.
  --json           Machine-readable output ; \`totals\` is what a reader needs.
  --config <file>  Another rules config than the rules.config.mjs beside this file.
  --help

Waiving a rule — the reason is mandatory, a bare marker fails :
  // gate-ignore ts/jsdoc-form — <reason>                 the line below
  // gate-ignore ts/comment-ratio — <reason>              the comment block below
  // gate-ignore-file ts/comment-ratio — <reason>         the whole file
  <!-- gate-ignore-file docs/page-budget — <reason> -->   a page
`

// Every rule, in one table : a waiver's rule id is checked against it, so a
// typo cannot pass for a waived rule.
//
// `asserted: false` means measured, printed and never failing ; the config's
// `measured` list sets it per app. `anchor` says what a waiver attaches to :
// `line` the line below the marker, `block` the comment block below it, `file`
// a whole-file measurement only `gate-ignore-file` can waive.
const RULES = {
	'ts/comment-ratio': {
		asserted: true,
		anchor: 'block',
		fix: 'Rationale goes to a docs page behind a @see anchor, or it goes. The default is\ndeletion, not migration : the history of a change is the commit message. A JSDoc\nis trimmed, never stripped, and a `//` that helps a reader is reworked, not deleted.',
	},
	'ts/jsdoc-form': {
		asserted: true,
		anchor: 'line',
		fix: 'On every function, method and class : `/** x */` when a short description is all\nit needs, else `/**` alone, 3 prose lines at most, one tag per line, `*/` alone.\nEmphasis is CAPS, identifiers take backticks. See docs/dev/rules/comments.md.',
	},
	'comments/colour-glyph': {
		asserted: true,
		anchor: 'line',
		fix: 'A marker in a comment is ASCII : `CAREFUL:` for an invariant. A colour emoji,\nand U+26A0 which macOS paints as one, is unreadable in an editor and in git log.',
	},
	'docs/see-anchor': {
		asserted: true,
		anchor: 'line',
		fix: 'A @see that resolves to nothing is worse than no @see : it promises a reader\nthere is more, and costs them the lookup to find out there is not.',
	},
	'docs/page-budget': {
		asserted: true,
		anchor: 'file',
		fix: 'A page over its budget moved narrative instead of deleting it. Keep what a\nfuture reader would otherwise re-discover by a failed attempt ; split by subject\nwhen all of it earns its place.',
	},
	'lessons/entry-budget': {
		asserted: true,
		anchor: 'line',
		fix: 'rule, *Why* and *How to apply* : one line each, measured after unwrapping.\nNarrative belongs in docs/, not in the lessons file.',
	},
	'gate-ignore/no-reason': {
		asserted: true,
		anchor: 'line',
		fix: '`gate-ignore <rule-id> — <reason>`. The reason says what is different about this\nline or this file ; a waiver that cannot say why is not one.',
	},
	'gate-ignore/unknown-rule': {
		asserted: true,
		anchor: 'line',
		fix: 'A marker naming a rule that does not exist waives nothing while reading as if\nit did. Fix the id, or delete the marker.',
	},
}

const RULE_ORDER = Object.keys(RULES)

// The rules a component's script gets, each with its switch in the config.
const COMPONENT_STYLE = ['ts/comment-ratio', 'ts/jsdoc-form', 'comments/colour-glyph', 'docs/see-anchor']

// Worst-N per rule in --all mode ; --json carries all of them.
const ALL_MODE_CAP = 20

// `—` is canonical. `--` and `:` are accepted because an em dash is on no
// keyboard ; a single `-` is not, rule ids and reasons both hold hyphens.
const SEPARATOR = /^\s*(—|–|--|:)\s*/

// A one-word label is not a reason, and neither is a placeholder.
const FILLER = [
	'needed',
	'required',
	'necessary',
	'intentional',
	'on purpose',
	'deliberate',
	'wontfix',
	'temporary',
	'temp',
	'todo',
	'fixme',
	'see above',
	'see below',
	'n/a',
	'na',
	'legacy',
	'for now',
	'obvious',
	'by design',
]
const REASON_MIN = 12

const COLOUR_GLYPH = /\p{Emoji_Presentation}|.?\uFE0F|\u26A0/gu

/** Reads a file, or null when it cannot be read */
const read = (file) => {
	try {
		return fs.readFileSync(file, 'utf8')
	} catch {
		return null
	}
}

/** Lines the way `wc -l` counts them, so a ceiling matches what a reader checks */
const lineCount = (text) => {
	const lines = text.split('\n')
	const n = lines.length
	return lines[n - 1] === '' ? n - 1 : n
}

/** Letters and digits only, lower case : what two spellings of an id share */
const flatten = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

/** One finding : the rule, the file, the line when it has one, what was found */
const breach = (rule, file, line, detail) => ({ rule, file, line, detail })

/**
 * Is this reason a reason ? Returns null when it is, or why it is not.
 * @param {string | null} reason
 * @param {string} ruleId
 * @returns {string | null}
 */
export function classifyReason(reason, ruleId) {
	if (reason === null) return 'no separator — write `gate-ignore <rule-id> — <reason>`'
	const text = reason.trim().replace(/\s+/g, ' ')
	const length = text.length
	if (length === 0) return 'the reason is empty'
	if (FILLER.includes(text.toLowerCase())) return `"${text}" says nothing the rule id does not`
	const flat = flatten(text)
	if (flat === flatten(ruleId) || flat === flatten(ruleId.split('/').pop())) return 'the reason restates the rule id'
	if (length < REASON_MIN) return `the reason is ${length} characters — under ${REASON_MIN} is a label, not a reason`
	if (!text.includes(' ')) return 'the reason is a single word'
	return null
}

/**
 * A page with its code fences and inline code blanked, so a page describing
 * the marker syntax does not apply it.
 * @param {string} text
 * @returns {string[]}
 */
function proseLines(text) {
	let fenced = false
	return text.split('\n').map((line) => {
		const fence = /^\s*(```|~~~)/.test(line)
		if (fence) fenced = !fenced
		return fence || fenced ? '' : line.replace(/`[^`]*`/g, '')
	})
}

/**
 * Where a marker can sit : each comment line of a source, each `<!-- -->` line
 * of a page.
 * @param {string} text
 * @param {import('./comments.mjs').Scan | null} given Null for a page
 * @returns {{ line: number, body: string }[]}
 */
function markerSites(text, given) {
	const sites = []
	if (given === null) {
		const lines = proseLines(text)
		for (let i = 0; i < lines.length; i++) {
			const m = /<!--\s*(.*?)\s*(?:-->|$)/.exec(lines[i])
			if (m !== null) sites.push({ line: i + 1, body: m[1] })
		}
		return sites
	}
	for (const entry of given.comments) {
		const first = entry.line
		const lines = entry.text.split('\n')
		for (let k = 0; k < lines.length; k++) {
			const body = lines[k]
				.trim()
				.replace(/^\/[/*]+|^\*(?!\/)/, '')
				.replace(/\*\/\s*$/, '')
			sites.push({ line: first + k, body: body.trim() })
		}
	}
	return sites
}

/**
 * Every gate-ignore marker of a file, each already judged : a marker that
 * fails the grammar can never waive anything.
 * @param {string} file
 * @param {string} text
 * @param {import('./comments.mjs').Scan | null} given
 * @returns {{ byLine: Record<number, object[]>, forFile: object[], all: object[] }}
 */
export function scanMarkers(file, text, given) {
	const byLine = {}
	const forFile = []
	const all = []
	for (const { line, body } of markerSites(text, given)) {
		if (!body.startsWith('gate-ignore')) continue
		let rest = body.slice('gate-ignore'.length)
		let scope = 'line'
		if (rest.startsWith('-file')) {
			scope = 'file'
			rest = rest.slice(5)
		}
		const head = rest.trim().match(/^(\S+)([\s\S]*)$/)
		const ruleId = head === null ? null : head[1]
		const tail = head === null ? '' : head[2]
		const sep = tail.match(SEPARATOR)
		const reason = sep === null ? null : tail.slice(sep[0].length).trim()
		const rule = ruleId === null ? undefined : RULES[ruleId]

		let invalid = null
		if (rule === undefined) {
			invalid = {
				rule: 'gate-ignore/unknown-rule',
				detail: `'${ruleId ?? ''}' is not a rule — ${RULE_ORDER.join(', ')}`,
			}
		} else {
			const why = classifyReason(reason, ruleId)
			if (why !== null) invalid = { rule: 'gate-ignore/no-reason', detail: `\`gate-ignore ${ruleId}\` — ${why}` }
			else if (scope === 'line' && rule.anchor === 'file')
				invalid = {
					rule: 'gate-ignore/unknown-rule',
					detail: `${ruleId} is a whole-file measurement — use \`gate-ignore-file\``,
				}
		}

		const marker = { file, line, ruleId, scope, reason, invalid, used: false }
		all.push(marker)
		if (scope === 'file') forFile.push(marker)
		else (byLine[line] ??= []).push(marker)
	}
	return { byLine, forFile, all }
}

/**
 * Does a marker waive this breach ? A line breach looks one line up, blanks
 * skipped ; a whole-file measurement can only be waived file-wide.
 * @param {{ byLine: Record<number, object[]>, forFile: object[] }} markers
 * @param {{ rule: string, line: number | null }} item
 * @param {string[]} lines
 * @returns {object | null} The marker that waives it
 */
function suppressedBy(markers, item, lines) {
	const rule = item.rule
	const line = item.line
	/** A valid marker naming this breach's rule */
	const waives = (marker) => marker.invalid === null && marker.ruleId === rule
	for (const marker of markers.forFile) {
		if (!waives(marker)) continue
		marker.used = true
		return marker
	}
	if (RULES[rule].anchor === 'file' || line === null) return null
	let probe = line - 1
	while (probe >= 1 && (lines[probe - 1] ?? '').trim() === '') probe--
	for (const marker of markers.byLine[probe] ?? []) {
		if (!waives(marker)) continue
		marker.used = true
		return marker
	}
	return null
}

/**
 * The comment budget of one source : body comment lines over code lines.
 * @param {string} file
 * @param {import('./comments.mjs').Counts} counts
 * @param {object[]} blockMarkers Valid `gate-ignore ts/comment-ratio` line markers
 * @param {{ max: number, floor: number }} budget
 * @returns {object[]}
 */
function checkCommentRatio(file, counts, blockMarkers, budget) {
	const { code, header, jsdoc, separators, bodyLines } = counts
	const max = budget.max
	if (code < budget.floor) return []
	// A line marker takes itself and the comment lines right below it out.
	const inBody = {}
	for (const n of bodyLines) inBody[n] = true
	let waived = 0
	for (const marker of blockMarkers) {
		for (let n = marker.line; inBody[n]; n++) {
			inBody[n] = false
			waived++
		}
	}
	const body = bodyLines.length - waived
	const ratio = body / code
	if (ratio <= max) return []
	const allowed = Math.floor(code * max)
	const free = []
	if (header > 0) free.push(`${header} header`)
	if (jsdoc > 0) free.push(`${jsdoc} JSDoc`)
	if (separators > 0) free.push(`${separators} separator`)
	if (waived > 0) free.push(`${waived} waived`)
	const exempt = free.length === 0 ? '' : `, ${free.join(' + ')} line(s) exempt`
	const detail = `${body} comment / ${code} code = ${ratio.toFixed(2)}${exempt} — ${max} allows ${allowed} comment lines here, ${body - allowed} over`
	return [breach('ts/comment-ratio', file, null, detail)]
}

/**
 * A colour glyph, or U+26A0, inside a comment. A string is never judged.
 * @param {string} file
 * @param {import('./comments.mjs').Comment[]} comments
 * @returns {object[]}
 */
function checkColourGlyph(file, comments) {
	const out = []
	for (const entry of comments) {
		const first = entry.line
		const lines = entry.text.split('\n')
		for (let k = 0; k < lines.length; k++) {
			const found = lines[k].match(COLOUR_GLYPH)
			if (found === null) continue
			const points = found
				.flatMap((glyph) => [...glyph].map((c) => `U+${c.codePointAt(0).toString(16).toUpperCase()}`))
				.join(' ')
			out.push(breach('comments/colour-glyph', file, first + k, `${points} in a comment`))
		}
	}
	return out
}

/** GitHub's heading slug, the one a reader's browser will use */
export function slugOf(heading) {
	return (
		heading
			.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
			.replace(/[`*_]/g, '')
			.toLowerCase()
			.trim()
			.replace(/[^a-z0-9 _-]/g, '')
			// One hyphen per space, not per run : `A — B` slugs to `a--b`.
			.replace(/ /g, '-')
	)
}

/**
 * Every anchor a page offers : its headings, slugged, and its `<a id>`.
 * @param {string} text
 * @returns {string[]}
 */
function anchorsOf(text) {
	const seen = {}
	const slugs = []
	for (const line of text.split('\n')) {
		const heading = line.match(/^#{1,6}\s+(.*)$/)
		if (heading === null) continue
		const explicit = heading[1].match(/\{#([\w-]+)\}\s*$/)
		const base = explicit === null ? slugOf(heading[1]) : explicit[1]
		const n = (seen[base] = (seen[base] ?? -1) + 1)
		slugs.push(n === 0 ? base : `${base}-${n}`)
	}
	for (const m of text.matchAll(/<a\s+(?:id|name)=["']([\w-]+)["']/g)) slugs.push(m[1])
	return slugs
}

/**
 * Every `@see <path>.md#anchor` of a source's comments resolves.
 * @param {string} file
 * @param {import('./comments.mjs').Comment[]} comments
 * @returns {{ found: object[], seen: number }}
 */
function checkSeeAnchor(file, comments) {
	const found = []
	let seen = 0
	for (const entry of comments) {
		const first = entry.line
		const lines = entry.text.split('\n')
		for (let k = 0; k < lines.length; k++) {
			for (const m of lines[k].matchAll(/@see\s+((?:[\w.-]+\/)+[\w.-]+\.md)(?:#([\w-]+))?/g)) {
				seen++
				const target = normalise(m[1])
				const anchor = m[2]
				const body = read(target)
				if (body === null) found.push(breach('docs/see-anchor', file, first + k, `${target} does not exist`))
				else if (anchor !== undefined && !anchorsOf(body).includes(anchor))
					found.push(breach('docs/see-anchor', file, first + k, `${target} has no heading slugging to #${anchor}`))
			}
		}
	}
	return { found, seen }
}

/**
 * A docs page stays under its line budget.
 * @param {string} file
 * @param {string} text
 * @param {{ lines: number, exempt: string[] }} budget
 * @returns {object[]}
 */
function checkPageBudget(file, text, budget) {
	const max = budget.lines
	if (budget.exempt.includes(path.basename(file))) return []
	const count = lineCount(text)
	if (count <= max) return []
	return [breach('docs/page-budget', file, null, `${count} lines against a ${max}-line ceiling — ${count - max} over`)]
}

/**
 * The entries of a lessons file, unwrapped and split into their three
 * segments, so « one line » measures the entry and not the editor's wrap.
 * @param {string} text
 * @returns {{ line: number, rule: string, why: string | null, how: string | null }[]}
 */
export function lessonEntries(text) {
	const lines = text.split('\n')
	const entries = []
	let current = null
	/** Ends the entry being read and files it */
	const close = () => {
		if (current === null) return
		const joined = current.parts.join(' ').replace(/\s+/g, ' ').trim()
		const why = joined.indexOf('*Why*')
		const how = joined.indexOf('*How to apply*')
		entries.push({
			line: current.line,
			rule: (why === -1 ? joined : joined.slice(0, why)).trim(),
			why: why === -1 ? null : (how === -1 ? joined.slice(why) : joined.slice(why, how)).trim(),
			how: how === -1 ? null : joined.slice(how).trim(),
		})
		current = null
	}
	for (let i = 0; i < lines.length; i++) {
		const raw = lines[i]
		if (/^- /.test(raw)) {
			close()
			current = { line: i + 1, parts: [raw.slice(2)] }
		} else if (current === null) continue
		else if (raw.trim() === '' || /^[#>|]/.test(raw) || raw.startsWith('<!--')) close()
		else current.parts.push(raw.trim())
	}
	close()
	return entries
}

/**
 * Each lessons entry holds in three lines. With hunks, only the entries a diff
 * touched are judged : one new entry must not answer for all the others.
 * @param {string} file
 * @param {string} text
 * @param {number[][] | null} hunks
 * @param {number} columns
 * @returns {{ found: object[], total: number }}
 */
function checkLessonBudget(file, text, hunks, columns) {
	const found = []
	const entries = lessonEntries(text)
	for (const entry of entries) {
		const { line, rule, why, how } = entry
		if (hunks !== null && !hunks.some(([from, to]) => line >= from && line <= to)) continue
		const over = []
		if (rule.length > columns) over.push(`rule ${rule.length}/${columns}`)
		if (why === null) over.push('no *Why*')
		else if (why.length > columns) over.push(`Why ${why.length}/${columns}`)
		if (how === null) over.push('no *How to apply*')
		else if (how.length > columns) over.push(`How ${how.length}/${columns}`)
		if (over.length > 0) found.push(breach('lessons/entry-budget', file, line, over.join(' · ')))
	}
	return { found, total: entries.length }
}

/**
 * Judges every selected file against every rule.
 * @param {Record<string, string | boolean>} args
 * @param {import('./files.mjs').Config} config
 * @returns {object} The breaches, the waivers used, the stale ones and the counts
 */
function run(args, config) {
	const base = args.base ?? null
	const files = selectFiles(PROGRAM, args, config)
	const armed = {}
	for (const rule of RULE_ORDER) armed[rule] = RULES[rule].asserted
	for (const rule of config.measured) {
		if (RULES[rule] === undefined) fail(PROGRAM, `config \`measured\` names '${rule}', which is not a rule`)
		armed[rule] = false
	}

	const switches = componentRules(PROGRAM, config)
	const breaches = []
	const exceptions = []
	const stale = []
	const notMeasured = []
	const stats = { sources: 0, components: 0, ratio: 0, see: 0, pages: 0, lessons: null }

	for (const file of files) {
		const kind = kindOf(file, config)
		if (kind === 'unjudged') {
			notMeasured.push({ file, why: unjudgedWhy(file) })
			continue
		}
		const raw = read(file)
		if (raw === null) continue
		const text = kind === 'component' ? scriptOf(raw) : raw
		const given = kind === 'source' || kind === 'component' ? scan(text) : null
		const markers = scanMarkers(file, text, given)
		let found = []

		if (given !== null) {
			const comments = given.comments
			if (kind === 'component') stats.components++
			else stats.sources++
			found.push(
				...checkJsdoc(given, config.jsdoc).map((item) => breach('ts/jsdoc-form', file, item.line, item.detail)),
			)
			found.push(...checkColourGlyph(file, comments))
			const see = checkSeeAnchor(file, comments)
			stats.see += see.seen
			found.push(...see.found)
			if (!isTest(file)) {
				const blockMarkers = markers.all.filter(
					(marker) => marker.invalid === null && marker.scope === 'line' && marker.ruleId === 'ts/comment-ratio',
				)
				stats.ratio++
				found.push(...checkCommentRatio(file, countComments(text, given), blockMarkers, config.commentRatio))
				for (const marker of blockMarkers) {
					marker.used = true
					exceptions.push({ ...marker, rule: marker.ruleId })
				}
			}
			if (kind === 'component') found = found.filter((item) => switches[item.rule])
		} else if (kind === 'page') {
			stats.pages++
			found.push(...checkPageBudget(file, text, config.pageBudget))
		} else {
			const hunks = base === null ? null : changedHunks(file, base)
			const lessons = checkLessonBudget(file, text, hunks, config.lessons.columns)
			stats.lessons = { total: lessons.total, over: lessons.found.length }
			found.push(...lessons.found)
		}

		// An invalid marker is its own breach, under its own id : it shows even
		// when the rule it names found nothing, and it cannot waive itself.
		for (const marker of markers.all) {
			const invalid = marker.invalid
			if (invalid === null) continue
			found.push(breach(invalid.rule, file, marker.line, invalid.detail))
			marker.used = true
		}

		const lines = text.split('\n')
		for (const item of found) {
			const waived = item.rule.startsWith('gate-ignore/') ? null : suppressedBy(markers, item, lines)
			if (waived === null) breaches.push(item)
			else exceptions.push({ ...waived, rule: item.rule })
		}
		for (const marker of markers.all) {
			if (!marker.used) stale.push(marker)
		}
	}

	const off = COMPONENT_STYLE.filter((rule) => !switches[rule])
	return {
		mode: args.all ? 'all' : args.staged ? 'staged' : 'base',
		base,
		files,
		breaches,
		exceptions,
		stale,
		stats,
		armed,
		notMeasured,
		off: off.length > 0 && stats.components > 0 ? { rules: off, components: stats.components } : null,
	}
}

/**
 * Breaches grouped under their rule id.
 * @param {object[]} breaches
 * @returns {Record<string, object[]>}
 */
function byRule(breaches) {
	const out = {}
	for (const item of breaches) (out[item.rule] ??= []).push(item)
	return out
}

/**
 * What a rule looked at, printed at every run : a number a report skips reads
 * as a number that passed.
 * @param {string} rule
 * @param {object} result
 * @param {import('./files.mjs').Config} config
 * @returns {string}
 */
function summaryLine(rule, result, config) {
	const s = result.stats
	const lessons = s.lessons
	const tag = result.armed[rule] ? '' : '  (measured, NOT asserted)'
	const scanned = `${s.sources} file(s)${s.components === 0 ? '' : ` and ${s.components} component(s)`}`
	switch (rule) {
		case 'ts/comment-ratio':
			return `${s.ratio} file(s) measured, ${config.commentRatio.max} max, header and JSDoc exempt, tests out${tag}`
		case 'ts/jsdoc-form':
			return `${scanned} scanned, tests included${tag}`
		case 'comments/colour-glyph':
			return `${scanned} scanned, comments only${tag}`
		case 'docs/see-anchor':
			return `${s.see} @see reference(s) in scope${tag}`
		case 'docs/page-budget':
			return `${s.pages} page(s), ceiling ${config.pageBudget.lines} lines${tag}`
		default:
			return lessons === null
				? `${config.lessons.file} not in scope`
				: `${lessons.total} entr(ies), ${config.lessons.columns} columns per segment${tag}`
	}
}

/**
 * Prints the report a person reads.
 * @param {object} result
 * @param {import('./files.mjs').Config} config
 * @returns {number} The exit code
 */
function render(result, config) {
	const { armed, breaches, exceptions, stale, files } = result
	const out = []
	const grouped = byRule(breaches)
	const cap = result.mode === 'all' ? ALL_MODE_CAP : Infinity
	const scope = files.length

	for (const rule of RULE_ORDER) {
		const items = grouped[rule] ?? []
		const n = items.length
		if (n === 0) continue
		out.push(`${rule} — ${n} ${armed[rule] ? 'refused' : 'found (measured, not asserted)'}`)
		for (const item of items.slice(0, cap)) {
			out.push(`  ${item.file}${item.line === null ? '' : `:${item.line}`}`)
			out.push(`    ${item.detail}`)
		}
		if (n > cap) out.push(`  … (${n - cap} more — --json carries all of them)`)
		out.push(...RULES[rule].fix.split('\n').map((line, i) => (i === 0 ? `  → ${line}` : `    ${line}`)))
		out.push('')
	}

	out.push(`style gate : ${scope} file(s) in scope${breaches.length === 0 ? ' — no breach' : ''}`)
	out.push('')
	for (const rule of RULE_ORDER) {
		if (rule.startsWith('gate-ignore/')) continue
		const n = (grouped[rule] ?? []).length
		out.push(`  ${rule.padEnd(24)}${n === 0 ? '' : `${n} · `}${summaryLine(rule, result, config)}`)
	}
	out.push('')
	out.push('  not judged :')
	out.push('    · test files (comment ratio only — a test carries its scenario lines)')
	out.push('    · the markup and `<style>` of a component (its `<script>` is judged)')
	if (config.ignore.length > 0) out.push(`    · ${config.ignore.join(', ')} (config \`ignore\`)`)
	out.push(...notMeasuredLines(result.notMeasured))
	const off = result.off
	if (off !== null)
		out.push(`  off by config : ${off.rules.join(', ')} on ${off.components} component(s) (config \`components\`)`)

	out.push('')
	if (exceptions.length === 0) out.push('gate-ignore : no active exception')
	else {
		out.push(`gate-ignore : ${exceptions.length} active exception(s)`)
		for (const ex of exceptions) {
			out.push(`  ${ex.rule.padEnd(24)}${ex.file}${ex.scope === 'file' ? '' : `:${ex.line}`}  (${ex.scope})`)
			out.push(`    « ${ex.reason} »`)
		}
	}
	if (stale.length > 0) {
		out.push('  stale — waiving nothing, delete the marker :')
		for (const marker of stale) out.push(`    ${marker.ruleId}  ${marker.file}:${marker.line}`)
	}

	const failing = breaches.filter((item) => armed[item.rule])
	const refusals = failing.length
	if (refusals > 0) {
		const rules = {}
		for (const item of failing) rules[item.rule] = true
		out.push('')
		out.push(`style gate : ${Object.keys(rules).length} rule(s) breached, ${refusals} refusal(s) in ${scope} file(s)`)
		out.push('Either fix it, or write `gate-ignore <rule-id> — <reason>` on the line above —')
		out.push('a reason, not a repetition of the rule. Do not widen the rule yourself.')
	}

	process.stdout.write(`${out.join('\n')}\n`)
	return exitOf(refusals, result.notMeasured)
}

/**
 * A refusal is 1 ; else a file the kit could not judge is 2, never a pass.
 * @param {number} refusals
 * @param {object[]} notMeasured
 * @returns {number}
 */
const exitOf = (refusals, notMeasured) => (refusals > 0 ? 1 : notMeasured.length > 0 ? 2 : 0)

/**
 * The report a program reads. `totals` follows the lint contract of the
 * commit gate's reader : a refusal is an error, a stale waiver a warning. What
 * a measured rule found is under `measured`, outside the totals.
 * @param {object} result
 * @returns {object}
 */
function toReport(result) {
	const { armed, breaches, stale } = result
	const failing = breaches.filter((item) => armed[item.rule])
	const errors = failing.length
	return {
		totals: { errors, warnings: stale.length, infos: 0 },
		mode: result.mode,
		base: result.base,
		files_in_scope: result.files.length,
		breaches: failing,
		measured: breaches.filter((item) => !armed[item.rule]),
		exceptions: result.exceptions.map(({ rule, file, line, scope, reason }) => ({ rule, file, line, scope, reason })),
		stale: stale.map((marker) => ({ rule: marker.ruleId, file: marker.file, line: marker.line })),
		not_asserted: RULE_ORDER.filter((rule) => !armed[rule]),
		not_measured: result.notMeasured,
		off_by_config: result.off,
		stats: result.stats,
	}
}

/** Reads the command line, runs, reports */
async function main() {
	const args = parseArgs(PROGRAM, HELP)
	const config = await loadConfig(PROGRAM, args.config)
	const result = run(args, config)
	const report = toReport(result)
	saveReport(report)
	// exitCode, not exit() : a long --json report must flush through a pipe.
	if (!args.json) process.exitCode = render(result, config)
	else {
		process.stdout.write(`${JSON.stringify(report, null, '\t')}\n`)
		process.exitCode = exitOf(report.totals.errors, report.not_measured)
	}
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
