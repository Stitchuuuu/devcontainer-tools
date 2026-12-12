// The plan's validation page : the cards Kev answers before a plan starts, read
// from its DESIGN.md, and the reading of his answers. The page itself is the
// questions page of the review server (port 25100) ; templates/validation/ is
// the skill's copy of it.
//
// One answers file, one rule : a plan is approved when no card is on « à changer »
// or « question », every piece Kev ticked in or out is settled, and « go » is ticked.

import fs from 'node:fs'
import path from 'node:path'
import { PIECES, VISUAL } from './catalogue.mjs'

export const REVIEW_APP = '/workspace/apps/cours-kevledev'
export const PAGES = path.join(REVIEW_APP, '.tmp')
export const BASE_URL = 'http://localhost:25100/drafts/'

// A link whose target the page can show inside a card.
const PICTURE = /\.(svg|png|jpe?g|gif|webp|html)$/i
const LINK = /\[([^\]]*)\]\(([^)\s]+)\)/g
const ITEM = /^\s*[-*]\s+(.*)$/
const VERDICTS = [
	{ id: 'ok', label: '**Ok**', why: 'La pièce me va telle quelle.' },
	{
		id: 'change',
		label: '**À changer**',
		why: 'Dis quoi dans la note : la pièce est reprise, puis revient ici avec « Fait ».',
	},
	{ id: 'question', label: '**Question**', why: 'Écris-la dans la note : la réponse revient sur cette carte.' },
]
const BLOCKING = { change: 'à changer', question: 'question', 'move-in': 'en rentrer une' }

/**
 * @typedef {object} Card  The questions page's card format
 * @property {string} id
 * @property {string} from
 * @property {string} title
 * @property {string} context  Inline markdown
 * @property {{id: string, label: string, why: string, rec?: boolean, pre?: boolean}[]} options
 * @property {boolean} [multi]
 * @property {{src: string, caption: string}} [picture]
 * @property {string[]} [files]  The paths, relative to design/, the page may serve for this card
 * @property {string} applied
 */

/**
 * `<`, `>` and `&` of a DESIGN.md text outside its code spans, so a `<plan>`
 * stays text on the page ; markdown escapes the code spans itself
 * @param {string} text
 * @returns {string}
 */
function escape(text) {
	return text
		.split(/(`[^`]*`)/)
		.map((part, i) => (i % 2 ? part : part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')))
		.join('')
}

/**
 * The plan's address on the review server : what follows `plans/`, else the folder's name
 * @param {string} planDir
 * @returns {string}
 */
export function planSlug(planDir) {
	const full = path.resolve(planDir)
	const at = full.lastIndexOf(`${path.sep}plans${path.sep}`)
	const name = at < 0 ? path.basename(full) : full.slice(at + 7)
	return name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
}

/**
 * One section's lines as card text : links into design/ go through the page's
 * `file/` route, and the files they name are listed for it
 * @param {{text: string}[]} body
 * @returns {{text: string, files: string[], picture?: {src: string, caption: string}}}
 */
function sectionText(body) {
	const files = []
	let picture
	const lines = body.map(({ text }) =>
		escape(text).replace(LINK, (whole, label, target) => {
			if (/^[a-z]+:|^#|^\//i.test(target)) return whole
			const src = encodeURIComponent(target)
			if (!files.includes(target)) files.push(target)
			if (!picture && PICTURE.test(target)) picture = { src, caption: label || target }
			return `[${label}](file/${src})`
		}),
	)
	return { text: lines.join('<br>'), files, picture }
}

/**
 * The items of a section, without their « - »
 * @param {{text: string}[]} [body]
 * @returns {string[]}
 */
function items(body = []) {
	const out = []
	for (const { text } of body) {
		const item = ITEM.exec(text)
		if (item) out.push(escape(item[1]))
	}
	return out
}

/**
 * The cards of a plan, in the page's order : the pick, one per visual piece
 * picked in, the scope, go
 * @param {import('./check.mjs').Design} design
 * @returns {Card[]}
 */
export function buildCards(design) {
	const { rows, sections, types } = design
	const kind = types.length ? types.join(' + ') : 'non dit'
	const inCount = rows.filter((r) => r.pick === 'in').length
	const cards = [
		{
			id: 'pick',
			from: 'Les pièces du plan',
			title: 'Ce qui est dans le plan, ce qui n’y est pas',
			context: `Plan de type **${escape(kind)}**. Les ${inCount} pièces cochées sont dans le plan ; les autres en sont sorties, chacune avec sa raison. **Coche une pièce sortie si tu la veux** : elle sera faite avant l’approbation. Décoche une pièce dont tu ne veux pas.`,
			multi: true,
			options: rows.map(({ id, pick, why }) => {
				const name = escape(PIECES[id - 1].nameFr)
				const into = pick === 'in'
				const label = into ? `**${id} · ${name}**` : `**${id} · ${name}** — hors du plan, coche : je la veux`
				return { id: `p${id}`, pre: into, label, why: escape(why) }
			}),
			applied: 'Le plan garde ces pièces telles quelles.',
		},
	]
	for (const id of VISUAL) {
		const row = rows.find((r) => r.id === id)
		const section = sections[id]
		if (!row || row.pick !== 'in' || !section) continue
		const { text, files, picture } = sectionText(section.body)
		const card = {
			id: `piece-${id}`,
			from: 'Les images du plan',
			title: `${id} · ${escape(PIECES[id - 1].nameFr)}`,
			context: text || 'Rien d’écrit sous cette pièce.',
			options: VERDICTS,
			files,
			applied: 'Rien ne bloque : si tu approuves le plan (« go »), la pièce part telle quelle.',
		}
		if (picture) card.picture = picture
		cards.push(card)
	}
	const out = items(sections[19]?.body)
	const accept = items(sections[20]?.body)
	cards.push(
		{
			id: 'scope',
			from: 'Le périmètre',
			title: 'Ce que le plan ne fait pas, et comment on saura qu’il est fini',
			context: `**Hors du plan** :<br>${out.length ? out.join('<br>') : 'rien d’écrit'}<br><br>**Acceptation** :<br>${accept.length ? accept.join('<br>') : 'rien d’écrit'}`,
			options: [
				{ id: 'ok', label: '**Ok**', why: 'Le périmètre me va.' },
				{
					id: 'move-in',
					label: '**En rentrer une**',
					why: 'Dis laquelle dans la note : elle entre dans le plan, avec sa ligne d’acceptation.',
				},
			],
			applied: 'Le périmètre reste tel quel.',
		},
		{
			id: 'go',
			from: 'Go',
			title: 'J’approuve le plan',
			context:
				'Le « go » ne compte que lorsqu’aucune carte n’est sur « à changer » ou « question » et que les pièces cochées ou décochées sont réglées : c’est le programme qui le vérifie (`plan-design.mjs approved`), la page ne fait qu’enregistrer.',
			options: [
				{ id: 'go', label: '**Go** — j’approuve le plan', why: 'Les sessions peuvent démarrer.' },
				{ id: 'wait', label: '**Pas encore**', why: 'Le plan attend.' },
			],
			applied: 'Le plan attend : rien ne démarre sans ton « go ».',
		},
	)
	return cards
}

/**
 * The generated cards.mjs : JSON values, so no character of a DESIGN.md can break it
 * @param {string} title
 * @param {Card[]} cards
 * @returns {string}
 */
export function cardsModule(title, cards) {
	return `// The validation cards of « ${title.replace(/\n/g, ' ')} », written by plan-design.mjs page.
// Generated : edit the plan's design/DESIGN.md and run the page again.
export const TITLE = ${JSON.stringify(title)}
export const CARDS = ${JSON.stringify(cards, null, '\t')}
`
}

/**
 * The plan's `.wtfcmd.yaml` with the page's address in `wtf plan pages` : the
 * nearest one up to the repository that has the entry, else the plan's own
 * @param {string} planDir
 * @param {string} url
 * @param {string} title
 * @returns {string}  The file written, or left as it was
 */
export function addToPlanPages(planDir, url, title) {
	const say = `echo "  ${url}  validation du plan ${title.replace(/["$`\\]/g, '')}"`
	let dir = path.resolve(planDir)
	for (;;) {
		const file = path.join(dir, '.wtfcmd.yaml')
		const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
		const entry = /^- group: plan\n\s+name: pages\n/m.exec(text)
		if (entry) {
			if (text.includes(url)) return file
			const lines = text.split('\n')
			const start = text.slice(0, entry.index).split('\n').length - 1
			const cmd = lines.findIndex((l, i) => i > start && /^\s+cmd: \|/.test(l))
			const ask = lines.findIndex((l, i) => i > cmd && l.includes('echo "À répondre :"'))
			const at = ask > 0 ? ask + 1 : cmd + 1
			const indent = /^\s*/.exec(lines[at])[0]
			lines.splice(at, 0, ...(ask > 0 ? [] : [`${indent}echo "À valider :"`]), `${indent}${say}`)
			fs.writeFileSync(file, lines.join('\n'))
			return file
		}
		const up = path.dirname(dir)
		if (fs.existsSync(path.join(dir, '.git')) || up === dir) break
		dir = up
	}
	const file = path.join(path.resolve(planDir), '.wtfcmd.yaml')
	const old = fs.existsSync(file)
		? fs.readFileSync(file, 'utf8').trimEnd()
		: '# wtf commands of this plan, run from this folder or below.'
	const entry = `- group: plan
  name: pages
  desc: |
    Les pages de ce plan, et leur serveur.
    Démarre le serveur de relecture (port 25100) s'il ne tourne pas, puis
    reste au premier plan (Ctrl+C l'arrête) ; s'il tourne déjà, donne
    seulement les adresses.
      wtf plan pages
  cmd: |
    cd "${REVIEW_APP}" || exit 1
    echo "À valider :"
    ${say}
    echo
    if wtf port get cours-kevledev/review >/dev/null 2>&1; then
      echo "Le serveur ne tournait pas : je le lance (Ctrl+C pour l'arrêter)."
      exec wtf port run cours-kevledev/review -- npm run review
    else
      echo "Le serveur tourne déjà sur 25100 : ouvre l'adresse."
    fi
`
	fs.writeFileSync(file, `${old}\n\n${entry}`)
	return file
}

/**
 * What still stands between the plan and its start, one line per card ; empty when approved
 * @param {import('./check.mjs').Design} design
 * @param {{choices?: Object<string, string|string[]>, notes?: Object<string, string>}} answers
 * @returns {string[]}
 */
export function blockers(design, answers) {
	const choices = answers.choices || {}
	const notes = answers.notes || {}
	const cards = buildCards(design)
	const lines = []
	/** A card's note on one line, quoted, or nothing */
	const noteOf = (id) => {
		const note = (notes[id] || '').trim().replace(/\s+/g, ' ')
		return note ? ` — « ${note} »` : ''
	}
	const pick = cards[0].options
	const kept = choices.pick || pick.filter((o) => o.pre).map((o) => o.id)
	for (const option of pick) {
		const ticked = kept.includes(option.id)
		const name = `piece ${option.id.slice(1)} ${PIECES[Number(option.id.slice(1)) - 1].name}`
		if (ticked && !option.pre) lines.push(`pick : ${name} — wanted by Kev, to produce before approval`)
		if (!ticked && option.pre) lines.push(`pick : ${name} — unticked by Kev, to take out of DESIGN.md before approval`)
	}
	if (lines.length) lines[lines.length - 1] += noteOf('pick')
	for (const card of cards.slice(1)) {
		const verdict = BLOCKING[choices[card.id]]
		if (verdict) lines.push(`${card.id} : ${verdict}${noteOf(card.id)}`)
	}
	if (choices.go !== 'go') lines.push('go : not ticked')
	return lines
}
