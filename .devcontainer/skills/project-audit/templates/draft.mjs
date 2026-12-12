// One app's code-check page, served by the course's review server through the
// stub .tmp/audit-<app>/draft.mjs. Copied here by `project-audit.mjs page`, beside
// the cards.mjs it generates ; it only saves, nothing is triggered by a save.
// The app itself is only read : a card's files, and nothing else.
//   GET  /            the page (page.html, read fresh)
//   GET  /data        the cards (cards.mjs, read fresh), rendered, with the « Fait » of done.json
//   GET  /file/<path> a file a card links, relative to the app (ROOT) — those, and nothing else
//   GET  /state       the saved answers
//   POST /save        the page's whole state → answers.json (to reload) + ANSWERS.md (to read)
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs'
import { join, normalize, extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = fileURLToPath(new URL('./', import.meta.url))
const APP = '/workspace/apps/cours-kevledev'
const OUT = join(HERE, 'ANSWERS.md')
const STATE = join(HERE, 'answers.json')
const DONE = join(HERE, 'done.json')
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
 * @returns {Promise<{TITLE: string, ROOT: string, CARDS: object[]}>}
 */
async function cards() {
	const path = join(HERE, 'cards.mjs')
	return import(`${pathToFileURL(path).href}?t=${statSync(path).mtimeMs}`)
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
	return (await cards()).CARDS.map((c) => ({
		...c,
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
	const out = [`# Tes réponses — lecture du code de ${TITLE}`, '', `Enregistré le ${stamp} UTC par la page.`, '']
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
	const file = /^\/file\/(.+)$/.exec(path)
	if (file) {
		const { ROOT, CARDS } = await cards()
		const allowed = CARDS.some((c) => (c.files || []).includes(file[1]))
		const f = normalize(join(ROOT, file[1]))
		if (!allowed || !existsSync(f) || statSync(f).isDirectory()) return send(res, 404, 'text/plain', 'absent')
		return send(res, 200, TYPES[extname(f)] ?? 'text/plain; charset=utf-8', readFileSync(f))
	}
	if (path === '/state') return send(res, 200, 'application/json', existsSync(STATE) ? readFileSync(STATE) : '{}')
	if (path === '/save' && req.method === 'POST') {
		let body = ''
		for await (const c of req) body += c
		const saved = JSON.parse(body)
		writeFileSync(STATE, JSON.stringify(saved, null, '\t'))
		writeFileSync(OUT, await answersMd(saved))
		return send(res, 200, 'application/json', JSON.stringify({ ok: true }))
	}
	return send(res, 404, 'text/plain', 'absent')
}
