// Reads a JS or TS source once and tells code, strings and comments apart ;
// the comment counter and the JSDoc check are built on that one pass.
//
// No parser : a state machine over the characters. It follows a template
// literal through its `${ }` and steps over regex literals, the two places
// where a line-based reader takes a quote or a `//` for what it is not.

const CODE = 0
const STRING = 1
const COMMENT = 2

// Marks an open template literal on the frame stack ; a number there is the
// brace depth of an open `${ }`.
const TEMPLATE = -1

// A `/` after one of these starts a regex literal, not a division.
const REGEX_AFTER_CHAR = '(,=:[!&|?{};+-*%<>~^'
const REGEX_AFTER_WORD = [
	'return',
	'typeof',
	'case',
	'do',
	'else',
	'in',
	'of',
	'void',
	'delete',
	'throw',
	'new',
	'yield',
	'await',
]

// Tags whose first word after the type is a name or a reference, not description.
const NAMED_TAG = /^(param|arg|argument|property|prop|typedef|callback|template|see)$/

// Emphasis, not a glob : slashes and backticks are excluded on both ends, so a
// sentence naming two globs is not read as bold.
const MARKDOWN_BOLD = /\*\*(?![\s/`])[^*\n/`]+\*\*/

const FUNCTION = /^\s*(?:export\s+(?:default\s+)?)?(?:declare\s+)?(?:async\s+)?function\b\s*\*?\s*([\w$]*)/
const CLASS = /^\s*(?:export\s+(?:default\s+)?)?(?:declare\s+)?(?:abstract\s+)?class\b\s*([\w$]*)/
const BOUND = /^\s*(?:export\s+)?(?:const|let|var)\s+([\w$]+)\s*(?::[^=]+)?=\s*(?:async\s+)?/
const METHOD =
	/^\s*(?:(?:public|private|protected|static|override|abstract|async|get|set)\s+)*\*?\s*(#?[\w$]+)\s*(?:<[^>(]*>)?\(/

/**
 * @typedef {object} Comment
 * @property {'line' | 'block' | 'jsdoc'} kind
 * @property {number} line First line, from 1
 * @property {number} end Last line
 * @property {string} text The comment as written, delimiters included
 * @property {boolean} own True when no code precedes it on its first line
 */

/**
 * @typedef {object} Scan
 * @property {string} code The source with comments and string contents blanked
 * @property {Comment[]} comments
 * @property {boolean[]} hasCode Indexed by line : the line carries code
 * @property {boolean[]} hasComment Indexed by line : the line carries a comment
 * @property {number} lines
 */

/**
 * Splits a source into code and comments, in one pass.
 * @param {string} text
 * @returns {Scan}
 */
export function scan(text) {
	const n = text.length
	const code = []
	const comments = []
	const hasCode = []
	const hasComment = []
	const frames = []
	let i = 0
	let line = 1
	let fresh = true
	let lastSig
	let lastWord = ''
	let inWord = false

	/** Writes one character to the code view and records what its line carries */
	const emit = (ch, kind) => {
		if (ch === '\n') {
			code.push('\n')
			line++
			fresh = true
			inWord = false
			return
		}
		code.push(kind === CODE ? ch : ' ')
		if (ch === ' ' || ch === '\t' || ch === '\r') {
			inWord = false
			return
		}
		if (kind === COMMENT) {
			hasComment[line] = true
			return
		}
		hasCode[line] = true
		fresh = false
		if (kind !== CODE) return
		const wordChar = /[\w$]/.test(ch)
		if (wordChar) lastWord = inWord ? lastWord + ch : ch
		inWord = wordChar
		lastSig = ch
	}

	/** Emits a comment running to `end` (exclusive) and records it */
	const comment = (end) => {
		const body = text.slice(i, end)
		const kind = !body.startsWith('/*') ? 'line' : /^\/\*\*(?!\/)/.test(body) ? 'jsdoc' : 'block'
		const entry = { kind, line, end: line, text: body, own: fresh }
		while (i < end) emit(text[i++], COMMENT)
		entry.end = line
		comments.push(entry)
	}

	/** Can a `/` here open a regex literal ? Decided by what precedes it */
	const regexAllowed = () => {
		if (lastSig === undefined) return true
		if (/[\w$]/.test(lastSig)) return REGEX_AFTER_WORD.includes(lastWord)
		return REGEX_AFTER_CHAR.includes(lastSig)
	}

	/** Where the regex literal opened at `i` closes, or -1 when it is a division */
	const regexEnd = () => {
		let inClass = false
		for (let k = i + 1; k < n; k++) {
			const c = text[k]
			if (c === '\n') return -1
			if (c === '\\') k++
			else if (c === '[') inClass = true
			else if (c === ']') inClass = false
			else if (c === '/' && !inClass) return k
		}
		return -1
	}

	// A shebang is neither code nor comment.
	if (text.startsWith('#!')) {
		while (i < n && text[i] !== '\n') {
			code.push(' ')
			i++
		}
	}

	while (i < n) {
		const c = text[i]
		const next = text[i + 1]
		const top = frames[frames.length - 1]

		if (top === TEMPLATE) {
			if (c === '\\') {
				emit(c, STRING)
				if (next !== undefined) emit(next, STRING)
				i += 2
			} else if (c === '`') {
				frames.pop()
				emit(c, CODE)
				i++
			} else if (c === '$' && next === '{') {
				frames.push(0)
				emit(c, CODE)
				emit(next, CODE)
				i += 2
			} else {
				emit(c, STRING)
				i++
			}
			continue
		}

		if (c === '/' && next === '/') {
			const eol = text.indexOf('\n', i)
			comment(eol === -1 ? n : eol)
			continue
		}
		if (c === '/' && next === '*') {
			const close = text.indexOf('*/', i + 2)
			comment(close === -1 ? n : close + 2)
			continue
		}
		if (c === '"' || c === "'") {
			emit(c, CODE)
			i++
			// An unterminated string stops at its line end, as the language does.
			while (i < n && text[i] !== c && text[i] !== '\n') {
				if (text[i] === '\\' && i + 1 < n) emit(text[i++], STRING)
				emit(text[i++], STRING)
			}
			if (text[i] === c) emit(text[i++], CODE)
			continue
		}
		if (c === '`') {
			frames.push(TEMPLATE)
			emit(c, CODE)
			i++
			continue
		}
		if (c === '/' && regexAllowed()) {
			const close = regexEnd()
			if (close !== -1) {
				emit(c, CODE)
				i++
				while (i < close) emit(text[i++], STRING)
				emit(text[i++], CODE)
				continue
			}
		}
		if (top !== undefined) {
			const last = frames.length - 1
			if (c === '{') frames[last] = top + 1
			else if (c === '}' && top === 0) frames.pop()
			else if (c === '}') frames[last] = top - 1
		}
		emit(c, CODE)
		i++
	}

	return { code: code.join(''), comments, hasCode, hasComment, lines: line }
}

/**
 * @typedef {object} Counts
 * @property {number} code Lines carrying code
 * @property {number} comment Lines carrying a comment
 * @property {number} header Lines of the leading `//` block
 * @property {number} jsdoc Lines of `/** *\/` blocks
 * @property {number} separators `//----` lines
 * @property {number} body What the budget counts : comment lines, the three above left out
 * @property {number[]} bodyLines The line numbers behind `body`
 */

/**
 * Counts the comment lines of a source against its code lines. A line with
 * code and a trailing comment counts on both sides.
 * @param {string} text
 * @param {Scan} [given] A scan of `text` already made
 * @returns {Counts}
 */
export function countComments(text, given) {
	const { comments, hasCode, hasComment, lines } = given ?? scan(text)
	const exempt = {}
	let header = 0
	let jsdoc = 0
	let separators = 0

	// The header : the first run of own-line `//` at the top, blank lines before
	// it skipped, ended by the first line that is anything else.
	let at = 1
	while (at <= lines && !hasCode[at] && !hasComment[at]) at++
	for (const entry of comments) {
		const start = entry.line
		if (entry.kind === 'jsdoc') {
			for (let k = start; k <= entry.end; k++) {
				if (exempt[k]) continue
				exempt[k] = true
				jsdoc++
			}
		} else if (entry.kind === 'line' && entry.own && start === at) {
			exempt[start] = true
			header++
			at++
		} else if (entry.kind === 'line' && entry.own && /^\/\/\s*-{3,}\s*$/.test(entry.text)) {
			exempt[start] = true
			separators++
		}
	}

	const bodyLines = []
	let code = 0
	let comment = 0
	for (let k = 1; k <= lines; k++) {
		if (hasCode[k]) code++
		if (!hasComment[k]) continue
		comment++
		if (!exempt[k]) bodyLines.push(k)
	}
	return { code, comment, header, jsdoc, separators, body: bodyLines.length, bodyLines }
}

/**
 * Each line's JSDoc kind : `free` (delimiter, tag, name, `{type}` on however
 * many lines), `desc` (a tag line carrying a description) or `prose`.
 * @param {string[]} lines The lines of one multi-line block
 * @returns {('free' | 'desc' | 'prose')[]}
 */
function jsdocKinds(lines) {
	const kinds = []
	const last = lines.length - 1
	let depth = 0
	let named = false
	/** Consumes `rest` past the `{type}` it opens or continues */
	const skipType = (rest) => {
		let k = 0
		while (k < rest.length && (depth > 0 || rest[k] === '{')) {
			if (rest[k] === '{') depth++
			else if (rest[k] === '}') depth--
			k++
		}
		return rest.slice(k).trimStart()
	}
	/** Classifies what follows the type : a name alone is free */
	const afterType = (rest) => {
		if (depth > 0) return 'free'
		const desc = named ? rest.replace(/^\S+\s*/, '') : rest
		named = false
		return desc === '' ? 'free' : 'desc'
	}
	for (let k = 0; k <= last; k++) {
		const trimmed = lines[k].trim()
		if (k === 0) {
			kinds.push(trimmed === '/**' ? 'free' : 'prose')
			continue
		}
		if (k === last) {
			kinds.push(trimmed === '*/' ? 'free' : 'prose')
			continue
		}
		const body = trimmed.replace(/^\*\s?/, '')
		if (depth > 0) {
			kinds.push(afterType(skipType(body)))
			continue
		}
		const tag = /^@(\w+)\s*/.exec(body)
		if (tag === null) {
			kinds.push(body === '' ? 'free' : 'prose')
			continue
		}
		named = NAMED_TAG.test(tag[1])
		kinds.push(afterType(skipType(body.slice(tag[0].length))))
	}
	return kinds
}

/**
 * The shape of every comment : no markdown emphasis anywhere, and a JSDoc is
 * one short line or a bounded block.
 * @param {Comment[]} comments
 * @param {{ proseLines: number, oneLine: number }} limits
 * @returns {{ line: number, detail: string }[]}
 */
function formBreaches(comments, limits) {
	const out = []
	const { proseLines, oneLine } = limits
	for (const entry of comments) {
		const first = entry.line
		const lines = entry.text.split('\n')
		const last = lines.length - 1
		for (let k = 0; k <= last; k++) {
			const body = lines[k]
				.trim()
				.replace(/^\/[/*]+/, '')
				.replace(/^\*(?!\/)/, '')
				.replace(/\*\/\s*$/, '')
			if (MARKDOWN_BOLD.test(body))
				out.push({ line: first + k, detail: 'markdown in a comment — emphasis is CAPS, identifiers take backticks' })
		}
		if (entry.kind !== 'jsdoc') continue
		if (last === 0) {
			const prose = entry.text.slice(3, -2).trim()
			if (prose.includes('@') || prose.length > oneLine)
				out.push({
					line: first,
					detail: `a one-line JSDoc holds a description of ${oneLine} characters at most, no tag — use \`/**\`, \` * \` lines, \` */\``,
				})
			continue
		}
		if (lines[0].trim() !== '/**') out.push({ line: first, detail: 'prose after `/**` — it goes alone on its line' })
		if (lines[last].trim() !== '*/') out.push({ line: entry.end, detail: '`*/` must be alone on its line' })
		const prose = jsdocKinds(lines).filter((kind) => kind === 'prose').length
		if (prose > proseLines)
			out.push({
				line: first,
				detail: `${prose} lines of JSDoc prose — ${proseLines} max, and a tag holds on its own line`,
			})
	}
	return out
}

/**
 * Is the value assigned at `at` a function : `function`, `x =>` or `(…) =>` ?
 * @param {string} code The code view of a scan
 * @param {number} at Offset right after the `=` and an optional `async`
 * @returns {boolean}
 */
function isFunctionValue(code, at) {
	const simple = /function\b|[\w$]+\s*=>/y
	simple.lastIndex = at
	if (simple.test(code)) return true
	if (code[at] !== '(') return false
	let depth = 0
	let k = at
	for (; k < code.length; k++) {
		if (code[k] === '(') depth++
		else if (code[k] === ')' && --depth === 0) break
	}
	const arrow = /\s*(?::[^=;{]+)?=>/y
	arrow.lastIndex = k + 1
	return arrow.test(code)
}

/**
 * Every function, method and class that has no JSDoc above it. A function is
 * a `function` declaration or a `const` bound to one ; a callback passed as an
 * argument and an object's property are not.
 * @param {Scan} given
 * @returns {{ line: number, detail: string }[]}
 */
function missingJsdoc(given) {
	const { code, comments } = given
	const out = []
	// Where a JSDoc ends, and the own-line `//` a waiver may put in between.
	const docEnds = {}
	const notes = {}
	for (const entry of comments) {
		if (!entry.own) continue
		if (entry.kind === 'jsdoc') docEnds[entry.end] = true
		else if (entry.kind === 'line') notes[entry.line] = true
	}
	const lines = code.split('\n')
	/** Does the declaration on line `n` carry a JSDoc, decorators and notes skipped */
	const documented = (n) => {
		let probe = n - 1
		while (probe >= 1 && (notes[probe] || lines[probe - 1].trim().startsWith('@'))) probe--
		return docEnds[probe] === true || docEnds[n] === true
	}

	// The open brackets, innermost last : `(` for a parenthesis or a square
	// bracket, `{` for a block or an object, `c` for a class body.
	const open = []
	let pendingClass = false
	let offset = 0
	let previous = ''
	for (let n = 1; n <= lines.length; n++) {
		const text = lines[n - 1]
		const top = open[open.length - 1]
		// A declaration starts a line whose innermost bracket is a brace : inside
		// a parenthesis the same words are an argument.
		if (top !== '(') {
			let found = null
			const fn = FUNCTION.exec(text)
			const cls = fn === null ? CLASS.exec(text) : null
			const bound = fn === null && cls === null ? BOUND.exec(text) : null
			if (fn !== null) found = `function \`${fn[1] || 'default'}\``
			else if (cls !== null) found = `class \`${cls[1] || 'default'}\``
			else if (bound !== null && isFunctionValue(code, offset + bound[0].length)) found = `function \`${bound[1]}\``
			else if (top === 'c') {
				const method = METHOD.exec(text)
				if (method !== null) found = `method \`${method[1]}\``
			}
			// An overload, or the setter of a getter : the first of the run carries the doc.
			if (found !== null && found !== previous && !documented(n))
				out.push({ line: n, detail: `${found} has no JSDoc — \`/** what it is */\` on the line above` })
			if (found !== null) previous = found
		}
		const classAt = text.search(/(?<![.\w$])class\b/)
		for (let k = 0; k < text.length; k++) {
			const c = text[k]
			if (k === classAt) pendingClass = true
			if (c === '(' || c === '[') open.push('(')
			else if (c === '{') {
				const body = pendingClass && open[open.length - 1] !== '('
				open.push(body ? 'c' : '{')
				if (body) pendingClass = false
			} else if (c === ')' || c === ']' || c === '}') open.pop()
		}
		offset += text.length + 1
	}
	return out
}

/**
 * The JSDoc rule on one source : a doc on every function, method and class,
 * and the shape of every comment.
 * @param {Scan} given
 * @param {{ proseLines: number, oneLine: number }} limits
 * @returns {{ line: number, detail: string }[]}
 */
export function checkJsdoc(given, limits) {
	return [...formBreaches(given.comments, limits), ...missingJsdoc(given)].sort((a, b) => a.line - b.line)
}

/**
 * A component's script : the content of its `<script>` blocks, everything else
 * blanked with its newlines kept, so a finding's line is the component's own.
 * A `<script>` written inside an HTML comment opens no block.
 * @param {string} text
 * @returns {string}
 */
export function scriptOf(text) {
	/** The newlines of a stretch the rules do not read */
	const blank = (from, to) => text.slice(from, to).replace(/[^\n]/g, '')
	let out = ''
	let at = 0
	for (const m of text.matchAll(/<!--[\s\S]*?-->|(<script\b[^>]*>)([\s\S]*?)<\/script>/g)) {
		if (m[1] === undefined) continue
		const start = m.index + m[1].length
		out += blank(at, start) + m[2]
		at = start + m[2].length
	}
	return out + blank(at, text.length)
}
