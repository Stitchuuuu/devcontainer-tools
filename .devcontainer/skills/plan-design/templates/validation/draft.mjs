// One plan's validation page, served by the course's review server through the
// stub .tmp/<plan>-design/draft.mjs. Copied here by `plan-design.mjs page`, beside
// the cards.mjs it generates ; it only saves, nothing is triggered by a save.
//   GET  /            the page (page.html, read fresh)
//   GET  /data        the cards (cards.mjs, read fresh), rendered, with the « Fait » of done.json
//                     and the documents of their phase in the plan's phases.json (read fresh)
//   GET  /phases      the five phases, with what phases.json says of each for the whole plan
//   GET  /file/<path> a file a card links, relative to design/ — those, and nothing else ;
//                     `ws:<path>` a document a card lists, from the repository root, never
//                     in a dot-folder or node_modules
//   GET  /state       the saved answers
//   POST /save        the page's whole state → answers.json (to reload) + ANSWERS.md (to read)
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join, normalize, extname, dirname, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = fileURLToPath(new URL('./', import.meta.url))
const DESIGN = dirname(normalize(HERE))
const APP = '/workspace/apps/cours-kevledev'
const OUT = join(HERE, 'ANSWERS.md')
const STATE = join(HERE, 'answers.json')
const DONE = join(HERE, 'done.json')
const PHASES = join(dirname(DESIGN), 'phases.json')
const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.gif': 'image/gif',
	'.webp': 'image/webp',
	'.md': 'text/plain; charset=utf-8',
}

/**
 * The generated module, re-imported when it changes
 * @returns {Promise<{TITLE: string, ROOT?: string, PHASES?: {id: string, name: string}[], CARDS: object[]}>}
 */
async function cards() {
	const path = join(HERE, 'cards.mjs')
	return import(`${pathToFileURL(path).href}?t=${statSync(path).mtimeMs}`)
}

/**
 * The plan-level entries of phases.json by phase ; none when the file is absent or broken
 * @returns {Object<string, {documents?: object[], skip?: string, holds?: string[]}>}
 */
function planEntries() {
	const out = {}
	try {
		for (const e of JSON.parse(readFileSync(PHASES, 'utf8')).entries) if (e.row === null) out[e.phase] = e
	} catch {
		// No phases.json, or one a person is editing : the cards keep what the page found.
	}
	return out
}

/**
 * A card's documents : the ones the page found, then those of its phase in
 * phases.json of a kind it shows, once each, never one of its own links
 * @param {{phase?: string, kinds?: string[], documents?: object[], own?: string[]}} card
 * @param {Object<string, {documents?: object[]}>} entries
 * @param {string} [ROOT]  The repository root ; without it (a page written before phases), only addresses
 * @returns {{kind: string, src: string, label: string, href: string}[]}
 */
function documentsOf(card, entries, ROOT) {
	const out = []
	const live = (entries[card.phase]?.documents || []).filter((d) => (card.kinds || []).includes(d.kind))
	for (const d of [...(card.documents || []), ...live]) {
		if (out.some((o) => o.src === d.src) || (card.own || []).includes(d.src)) continue
		const href = /^https?:\/\//.test(d.src) ? d.src : `file/${encodeURIComponent(`ws:${d.src}`)}`
		if (ROOT || href === d.src) out.push({ kind: d.kind, src: d.src, label: d.label, href })
	}
	return out
}

/**
 * A path from the repository root the page may serve : inside it, never in a dot-folder or node_modules
 * @param {string} ROOT
 * @param {string} rel
 * @returns {string}  The full path, or '' when refused
 */
function underRoot(ROOT, rel) {
	if (!ROOT || rel.split('/').some((part) => !part || part.startsWith('.') || part === 'node_modules')) return ''
	const full = normalize(join(ROOT, rel))
	return full.startsWith(normalize(ROOT) + sep) ? full : ''
}

/**
 * The cards as the page shows them : markdown rendered, `done` from done.json
 * @returns {Promise<object[]>}
 */
async function data() {
	const { marked } = await import(pathToFileURL(join(APP, 'node_modules/marked/lib/marked.esm.js')).href)
	const done = existsSync(DONE) ? JSON.parse(readFileSync(DONE, 'utf8')) : {}
	/** One inline markdown string as HTML */
	const md = (t) => (t ? marked.parseInline(t) : '')
	const { CARDS, ROOT } = await cards()
	const entries = planEntries()
	return CARDS.map((c) => ({
		...c,
		documents: documentsOf(c, entries, ROOT),
		context: md(c.context),
		applied: md(c.applied),
		done: done[c.id] ? md(done[c.id]) : '',
		options: c.options.map((o) => ({ ...o, label: md(o.label), why: md(o.why) })),
	}))
}

/**
 * The answers as Kev reads them
 * @param {{choices?: object, notes?: object}} saved
 * @returns {Promise<string>}
 */
async function answersMd({ choices = {}, notes = {} }) {
	const { TITLE, CARDS } = await cards()
	const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
	const out = [`# Tes réponses — validation du plan ${TITLE}`, '', `Enregistré le ${stamp} UTC par la page.`, '']
	for (const c of CARDS) {
		out.push(`## ${c.title}`, '', `_${c.from}_ · \`${c.id}\``, '')
		if (c.multi) {
			const kept = choices[c.id] || c.options.filter((o) => o.pre).map((o) => o.id)
			/** The labels of some options, or « rien » */
			const label = (list) => (list.length ? list.map((o) => o.label).join(' · ') : 'rien')
			const said = choices[c.id] ? '' : ' (pas encore dit — cochées d’avance)'
			out.push(`**Gardé**${said} : ${label(c.options.filter((o) => kept.includes(o.id)))}`, '')
		} else {
			const picked = c.options.find((o) => o.id === choices[c.id])
			out.push(`**Ton choix** : ${picked ? picked.label : '(pas encore dit)'}`, '')
		}
		if (notes[c.id]?.trim()) out.push(notes[c.id].trim(), '')
	}
	if (notes.all?.trim()) out.push('## Autre chose', '', notes.all.trim(), '')
	return out.join('\n')
}

/**
 * Answer one request with no cache
 * @param {import('node:http').ServerResponse} res
 * @param {number} code
 * @param {string} type
 * @param {string|Buffer} body
 */
function send(res, code, type, body) {
	res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' })
	res.end(body)
}

/**
 * Everything under the page's prefix ; `path` comes decoded from the server
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} path
 */
export async function handle(req, res, path) {
	if (path === '/' || path === '')
		return send(res, 200, 'text/html; charset=utf-8', readFileSync(join(HERE, 'page.html')))
	if (path === '/data') return send(res, 200, 'application/json', JSON.stringify(await data()))
	if (path === '/phases') {
		const entries = planEntries()
		const { PHASES: list = [] } = await cards()
		const out = list.map(({ id, name }) => ({ id, name, skip: entries[id]?.skip, holds: entries[id]?.holds }))
		return send(res, 200, 'application/json', JSON.stringify(out))
	}
	const ws = /^\/file\/ws:(.+)$/.exec(path)
	if (ws) {
		const { CARDS, ROOT } = await cards()
		const entries = planEntries()
		const listed = CARDS.some((c) => documentsOf(c, entries, ROOT).some((d) => d.src === ws[1]))
		const f = listed ? underRoot(ROOT, ws[1]) : ''
		if (!f || !existsSync(f) || statSync(f).isDirectory()) return send(res, 404, 'text/plain', 'absent')
		return send(res, 200, TYPES[extname(f)] ?? 'application/octet-stream', readFileSync(f))
	}
	const file = /^\/file\/(.+)$/.exec(path)
	if (file) {
		const allowed = (await cards()).CARDS.some((c) => (c.files || []).includes(file[1]))
		const f = normalize(join(DESIGN, file[1]))
		if (!allowed || !existsSync(f) || statSync(f).isDirectory()) return send(res, 404, 'text/plain', 'absent')
		return send(res, 200, TYPES[extname(f)] ?? 'application/octet-stream', readFileSync(f))
	}
	if (path === '/state') return send(res, 200, 'application/json', existsSync(STATE) ? readFileSync(STATE) : '{}')
	if (path === '/save' && req.method === 'POST') {
		let body = ''
		for await (const c of req) body += c
		const saved = JSON.parse(body)
		const before = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
		writeFileSync(STATE, JSON.stringify(saved, null, '\t'))
		takeDoneOff(before, saved)
		writeFileSync(OUT, await answersMd(saved))
		return send(res, 200, 'application/json', JSON.stringify({ ok: true }))
	}
	return send(res, 404, 'text/plain', 'absent')
}

/**
 * Kev answers a card again (its choice or its note changed) : its « Fait » comes off done.json, so the
 * card reads « à changer » again. Another card and the free note `all` leave every « Fait ».
 * @param {Record<string, any>} before  The answers saved until now
 * @param {Record<string, any>} saved  The answers just saved
 */
function takeDoneOff(before, saved) {
	if (!existsSync(DONE)) return
	const done = JSON.parse(readFileSync(DONE, 'utf8'))
	const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
	const gone = Object.keys(done).filter(
		(id) => !same(before.choices?.[id], saved.choices?.[id]) || !same(before.notes?.[id], saved.notes?.[id]),
	)
	if (!gone.length) return
	for (const id of gone) delete done[id]
	writeFileSync(DONE, JSON.stringify(done, null, '\t'))
}
