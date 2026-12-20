// The plan's validation page : the cards Kev answers before a plan starts, read
// from its DESIGN.md, and the reading of his answers. The page itself is the
// questions page of the review server (port 25100) ; templates/validation/ is
// the skill's copy of it.
//
// One answers file, one rule : a plan is approved when no card of phase 1
// (Pré-conception) is on « à changer » or « question », every piece Kev ticked
// in or out is settled, and « go » is ticked. A card of the mockups or the flow
// holds only the rows its entry of phases.json names (`plan-design.mjs phases`).

import fs from 'node:fs'
import path from 'node:path'
import { PHASES, PIECES, PROMOTED, VISUAL } from './catalogue.mjs'
import { readDossier, TAG_NAMES } from './dossier.mjs'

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
// `_other` is « Autre… » : no option fits, Kev's text is in the note and must be read before going on.
const BLOCKING = { change: 'à changer', question: 'question', 'move-in': 'en rentrer une', _other: 'autre' }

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
 * @property {string} phase  The phase the card validates (catalogue's PHASES)
 * @property {boolean} [isNew]  A card the page marks « nouveau » until it is answered
 * @property {{kind: string, src: string, label: string}[]} [documents]  Found by the page, `src` from the repository root
 * @property {string[]} [kinds]  The kinds of phases.json documents shown on this card
 * @property {string[]} [own]  The card's own links, from the repository root : never listed twice
 * @property {Object<string, string>} [links]  The label of each of `files`
 */

/**
 * @typedef {object} Context  Where a plan lives, for the cards that link outside design/
 * @property {string} [planDir]
 * @property {string} [root]  The repository root, the base of a document's `src`
 * @property {{entries: import('./phases.mjs').Entry[]}|null} [phases]
 */

// The kinds of phases.json documents each card shows, and the kind of the files a card links.
const SHOWS = {
	rules: ['rules'],
	solution: ['design'],
	dossier: ['design'],
	stack: ['stack'],
	'piece-8': ['flow'],
	'piece-10': ['mockup'],
	'piece-12': ['mockup'],
}
const KIND_OF = { rules: 'rules', solution: 'design', dossier: 'design', stack: 'stack', 'piece-8': 'flow' }
const NOT_DOWN = 'Rien ne bloque : si tu approuves le plan (« go »), la pièce part telle quelle.'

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
 * @returns {{text: string, files: string[], labels: Object<string, string>, picture?: {src: string, caption: string}}}
 */
function sectionText(body) {
	const files = []
	const labels = {}
	let picture
	const lines = body.map(({ text }) =>
		escape(text).replace(LINK, (whole, label, target) => {
			if (/^[a-z]+:|^#|^\//i.test(target)) return whole
			const src = encodeURIComponent(target)
			if (!files.includes(target)) files.push(target)
			labels[target] ??= label || path.basename(target)
			if (!picture && PICTURE.test(target)) picture = { src, caption: label || target }
			return `[${label}](file/${src})`
		}),
	)
	return { text: lines.join('<br>'), files, labels, picture }
}

/**
 * The app's docs folder, from the first link of DESIGN.md to a page that outlives the plan
 * @param {import('./check.mjs').Design} design
 * @param {string} designDir
 * @returns {string}  '' when no section links one
 */
function docsOf(design, designDir) {
	const pages = Object.values(PROMOTED)
	for (const id in design.sections)
		for (const { text } of design.sections[id].body)
			for (const [, , target] of text.matchAll(LINK))
				if (!/^[a-z]+:|^#|^\//i.test(target) && pages.includes(path.basename(target)))
					return path.dirname(path.resolve(designDir, target))
	return ''
}

/**
 * The app's rule pages, each in French when it has a twin
 * @param {string} docs
 * @returns {string[]}  Absolute paths
 */
function rulePages(docs) {
	const dir = path.join(docs, 'dev', 'rules')
	if (!docs || !fs.existsSync(dir)) return []
	const names = fs.readdirSync(dir)
	return names
		.filter((n) => n.endsWith('.md') && !n.endsWith('.fr.md'))
		.sort()
		.map((n) => path.join(dir, names.includes(n.replace(/\.md$/, '.fr.md')) ? n.replace(/\.md$/, '.fr.md') : n))
}

/**
 * The plan-level documents of one phase in phases.json, of the kinds a card shows
 * @param {Context} context
 * @param {string} phase
 * @param {string[]} kinds
 * @returns {{kind: string, src: string, label: string}[]}
 */
function attached(context, phase, kinds) {
	const entry = context.phases?.entries.find((e) => e.phase === phase && e.row === null)
	return (entry?.documents || []).filter((d) => kinds.includes(d.kind))
}

/**
 * A text card of phase 1 with verdicts, its sources folded in ; null when it has none
 * @param {{id: string, title: string, intro: string, parts: {text: string}[][], found: string[], context: Context, design: string, root: string}} spec
 * @returns {Card|null}
 */
function textCard(spec) {
	const { id, title, intro, parts, found, context, design, root } = spec
	const docs = found.map((file) => ({
		kind: KIND_OF[id],
		src: path.relative(root, file).split(path.sep).join('/'),
		label: path.basename(file),
	}))
	const live = attached(context, 'predesign', SHOWS[id])
	const texts = parts.map((body) => sectionText(body)).filter((t) => t.text)
	if (!texts.length && !docs.length && !live.length) return null
	const files = texts.flatMap((t) => t.files)
	const links = Object.assign({}, ...texts.map((t) => t.labels))
	const text = texts.map((t) => t.text).join('<br><br>')
	const joined = docs.length || live.length ? '<br><br>Les documents sont joints ci-dessous.' : ''
	return {
		id,
		from: 'Pré-conception',
		title,
		context: `${intro}${text ? `<br><br>${text}` : ''}${joined}`,
		options: VERDICTS,
		files,
		applied: NOT_DOWN,
		phase: 'predesign',
		isNew: true,
		documents: docs,
		kinds: SHOWS[id],
		own: ownOf(files, design, root),
		links,
	}
}

/**
 * A card's own links, from the repository root
 * @param {string[]} files  Relative to design/
 * @param {string} design  The design folder
 * @param {string} root
 * @returns {string[]}
 */
function ownOf(files, design, root) {
	return files.map((f) => path.relative(root, path.resolve(design, f)).split(path.sep).join('/'))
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

// How a cost range says who estimated it.
const ESTIMATED = { hours: 'estimé avec hours', hand: 'estimé à la main' }

/**
 * « n thing(s) », the plural on the noun
 * @param {number} count
 * @param {string} one
 * @param {string} many
 * @returns {string}
 */
const counted = (count, one, many) => `${count} ${count > 1 ? many : one}`

/**
 * The dossier card, in the place of `solution` : the choice and its why, one line per
 * ruled-out item with its tags and its cost, the counts, the check's faults as « ! »
 * lines ; DOSSIER.md and the diagrams as its documents. Null without design/dossier.json
 * @param {string} planDir
 * @param {string} root
 * @returns {Card|null}
 */
function dossierCard(planDir, root) {
	const found = readDossier(planDir, root)
	if (!found) return null
	const { dossier, faults, research } = found
	const { choice = {}, libs = {}, rules, naming = [], firewall = [] } = dossier || {}
	const used = (libs.used || []).length
	const notUsed = (libs.notUsed || []).length
	/** A path from the plan's folder, from the repository root */
	const fromRoot = (src) => path.relative(root, path.resolve(planDir, src)).split(path.sep).join('/')
	const lines = [`**Le choix** : **${escape(choice.title || '?')}** — ${escape(choice.why || '')}`]
	const others = choice.alternatives || []
	if (others.length)
		lines.push('', '**Les autres voies** :', ...others.map((a) => `${escape(a.title)} — ${escape(a.verdict || '')}`))
	const out = dossier?.ruledOut || []
	if (out.length) lines.push('', '**Écarté** :')
	for (const item of out) {
		const tags = (item.reasons || []).map((r) => TAG_NAMES[r.tag] || r.tag).join(' · ')
		const cost = item.costHours
		const hours = cost
			? ` — ≈ ${cost.low}–${cost.high} h (${(cost.counts || []).join(', ')}), ${ESTIMATED[cost.by] || cost.by}`
			: ''
		lines.push(escape(`${item.what} — ${tags} — ${item.why || ''}${hours}`))
	}
	const ruleSet = rules?.reuse
		? `règles reprises : ${rules.reuse.set}`
		: rules?.propose
			? `règles proposées pour ${rules.propose.language}`
			: 'pas de règles dites'
	const counts = [
		counted(used, 'lib utilisée', 'libs utilisées'),
		counted(notUsed, 'pas utilisée', 'pas utilisées'),
		ruleSet,
		counted(naming.length, 'ligne de nommage', 'lignes de nommage'),
		counted(research, 'recherche', 'recherches'),
		counted(firewall.length, 'site', 'sites'),
	]
	lines.push('', `**Le dossier compte** : ${escape(counts.join(' · '))}`)
	if (faults.length) lines.push('', ...faults.map((f) => `! ${escape(f.reason)}`))
	lines.push(
		'',
		'Chaque élément a son explication complète dans DOSSIER.md, joint ci-dessous. « À changer » avec ta note : c’est « Rouvrir » (`vigia dossier reopen`) ; « plus de détail » pour en savoir plus sans le rouvrir.',
	)
	const documents = []
	if (fs.existsSync(path.join(planDir, 'design', 'DOSSIER.md')))
		documents.push({ kind: 'design', src: fromRoot('design/DOSSIER.md'), label: 'DOSSIER.md' })
	for (const { src, label } of dossier?.diagrams || [])
		if (typeof src === 'string' && !fromRoot(src).startsWith('..') && fs.existsSync(path.resolve(planDir, src)))
			documents.push({ kind: 'design', src: fromRoot(src), label: label || path.basename(src) })
	return {
		id: 'dossier',
		from: 'Pré-conception',
		title: 'Le dossier de pré-conception',
		context: lines.join('<br>'),
		options: VERDICTS,
		files: [],
		applied: NOT_DOWN,
		phase: 'predesign',
		isNew: true,
		documents,
		kinds: SHOWS.dossier,
		own: [],
		links: {},
	}
}

/**
 * The cards of a plan, in the page's order : phase 1 — the pick, the rules, the
 * solution, its visual pieces, the stack, the scope — then the mockups, the
 * flow, and go. A card with nothing to show is not made.
 * @param {import('./check.mjs').Design} design
 * @param {Context} [context]  Without it, nothing outside DESIGN.md is read
 * @returns {Card[]}
 */
export function buildCards(design, context = {}) {
	const { rows, sections, types } = design
	const planDir = context.planDir ? path.resolve(context.planDir) : ''
	const root = context.root || planDir
	const designDir = planDir ? path.join(planDir, 'design') : ''
	const docs = planDir ? docsOf(design, designDir) : ''
	const kind = types.length ? types.join(' + ') : 'non dit'
	const inCount = rows.filter((r) => r.pick === 'in').length
	/** A visual or text piece picked in, with its section */
	const picked = (id) => rows.some((r) => r.id === id && r.pick === 'in') && sections[id]
	/** The sections of some pieces picked in, each under its number and name */
	const bodies = (...ids) =>
		ids.filter(picked).map((id) => [{ text: `**${id} · ${PIECES[id - 1].nameFr}**` }, ...sections[id].body])
	const spec = { context, design: designDir, root }
	const pick = {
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
		phase: 'predesign',
	}
	const pieces = { predesign: [], mockups: [], flow: [] }
	for (const id of VISUAL) {
		if (!picked(id)) continue
		const { text, files, labels, picture } = sectionText(sections[id].body)
		const cardId = `piece-${id}`
		const card = {
			id: cardId,
			from: 'Les images du plan',
			title: `${id} · ${escape(PIECES[id - 1].nameFr)}`,
			context: text || 'Rien d’écrit sous cette pièce.',
			options: VERDICTS,
			files,
			applied: NOT_DOWN,
			phase: PIECES[id - 1].phase,
		}
		if (picture) card.picture = picture
		if (planDir) {
			card.own = ownOf(files, designDir, root)
			card.links = labels
			if (SHOWS[cardId]) card.kinds = SHOWS[cardId]
		}
		pieces[card.phase].push(card)
	}
	const seeAlso = [4, 6, 7].filter(picked).map((id) => `[${id} · ${escape(PIECES[id - 1].nameFr)}](#piece-${id})`)
	const rules = textCard({
		...spec,
		id: 'rules',
		title: 'Les règles du projet',
		intro:
			'Les règles que le code de ce plan devra suivre, vérifiées par un programme avant chaque commit, et les dérogations prévues.',
		parts: bodies(17),
		found: rulePages(docs),
	})
	const dossier = planDir ? dossierCard(planDir, root) : null
	const solution =
		dossier ||
		textCard({
			...spec,
			id: 'solution',
			title: 'Comment c’est conçu',
			intro: `La solution en clair et ce que l’extérieur en voit${seeAlso.length ? ` ; les images ont leur carte : ${seeAlso.join(' · ')}` : ''}.`,
			parts: bodies(5, 9),
			found: [],
		})
	const stackFiles = picked(14) || picked(15) || !docs ? [] : ['STACK.md', 'WHERE.md'].map((n) => path.join(docs, n))
	const stack = textCard({
		...spec,
		id: 'stack',
		title: 'La pile et où est quoi',
		intro: 'Chaque brique avec sa version et sa raison, et l’organisation des fichiers.',
		parts: bodies(14, 15),
		found: stackFiles.filter((f) => fs.existsSync(f)),
	})
	const out = items(sections[19]?.body)
	const accept = items(sections[20]?.body)
	const scope = {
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
		phase: 'predesign',
	}
	const go = {
		id: 'go',
		from: 'Go',
		title: 'J’approuve le plan',
		context:
			'Le « go » ne compte que lorsque la phase 1 n’a plus rien sur « à changer » ou « question » et que les pièces cochées ou décochées sont réglées : c’est le programme qui le vérifie (`plan-design.mjs approved`), la page ne fait qu’enregistrer. Une carte des maquettes ou du parcours encore ouverte ne retient que les lignes qui construisent cet écran : les autres démarrent.',
		options: [
			{ id: 'go', label: '**Go** — j’approuve le plan', why: 'Les sessions peuvent démarrer.' },
			{ id: 'wait', label: '**Pas encore**', why: 'Le plan attend.' },
		],
		applied: 'Le plan attend : rien ne démarre sans ton « go ».',
		phase: 'predesign',
	}
	const first = [pick, rules, solution, ...pieces.predesign, stack, scope].filter(Boolean)
	return [...first, ...pieces.mockups, ...pieces.flow, go]
}

/**
 * The plan-level entries of phases 1 to 3 the page declares : its cards, the
 * files they link that exist, or « sans objet » when no card is of that phase
 * @param {Card[]} cards
 * @param {Context} context
 * @returns {import('./phases.mjs').Entry[]}
 */
export function planEntries(cards, context) {
	const root = context.root
	const design = path.join(path.resolve(context.planDir), 'design')
	const skips = { mockups: 'aucun écran dans ce plan', flow: 'aucun échange à montrer' }
	return PHASES.slice(0, 3).map(({ id: phase }) => {
		const mine = cards.filter((c) => c.phase === phase && c.id !== 'go')
		const documents = []
		for (const card of mine) {
			for (const doc of card.documents || []) documents.push(doc)
			for (const file of card.files || []) {
				const full = path.resolve(design, file)
				const src = path.relative(root, full).split(path.sep).join('/')
				const kind = KIND_OF[card.id] || (phase === 'predesign' ? 'design' : phase === 'flow' ? 'flow' : 'mockup')
				const label = card.links?.[file] || path.basename(file)
				if (fs.existsSync(full) && !documents.some((d) => d.src === src)) documents.push({ kind, src, label })
			}
		}
		const entry = { phase, row: null, cards: mine.map((c) => ({ id: c.id, in: 'validation' })), documents }
		if (!mine.length) entry.skip = skips[phase]
		return entry
	})
}

/**
 * The generated cards.mjs : JSON values, so no character of a DESIGN.md can break it
 * @param {string} title
 * @param {Card[]} cards
 * @param {string} [root]  The repository root, the base of a document's `src`
 * @returns {string}
 */
export function cardsModule(title, cards, root = '') {
	const phases = PHASES.map(({ id, nameFr }) => ({ id, name: nameFr }))
	return `// The validation cards of « ${title.replace(/\n/g, ' ')} », written by plan-design.mjs page.
// Generated : edit the plan's design/DESIGN.md and run the page again.
export const TITLE = ${JSON.stringify(title)}
export const ROOT = ${JSON.stringify(root)}
export const PHASES = ${JSON.stringify(phases)}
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
 * What still stands between the plan and its start, one line per card of phase 1 ; empty when approved
 * @param {import('./check.mjs').Design} design
 * @param {{choices?: Object<string, string|string[]>, notes?: Object<string, string>}} answers
 * @param {Context} [context]
 * @returns {string[]}
 */
export function blockers(design, answers, context) {
	const choices = answers.choices || {}
	const notes = answers.notes || {}
	const cards = buildCards(design, context)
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
	if (kept.includes('_other')) lines.push('pick : autre')
	if (lines.length) lines[lines.length - 1] += noteOf('pick')
	for (const card of cards.slice(1)) {
		if (card.phase !== 'predesign') continue
		const verdict = BLOCKING[choices[card.id]]
		if (verdict) lines.push(`${card.id} : ${verdict}${noteOf(card.id)}`)
	}
	if (choices.go !== 'go') lines.push('go : not ticked')
	return lines
}
