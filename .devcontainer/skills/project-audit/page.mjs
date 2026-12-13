// The code-check page : five cards generated from an app's tree, where Kev
// checks that the app is readable and could be taken over. Same server and
// card format as the questions pages (the review server, port 25100).

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isCode, isKept, isTest, isTestSide, read, seeded } from './tree.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const PAGES = '/workspace/apps/cours-kevledev/.tmp'
export const BASE_URL = 'http://localhost:25100/drafts/'
const EXCERPT = 80
const KIT_RULES = [
	'ts/comment-ratio',
	'ts/jsdoc-form',
	'comments/colour-glyph',
	'docs/see-anchor',
	'docs/page-budget',
	'lessons/entry-budget',
	'gate-ignore/no-reason',
	'gate-ignore/unknown-rule',
]
const OPTIONS = [
	{ id: 'fine', label: '**Ça va**', why: 'Lisible tel quel, rien à faire.' },
	{
		id: 'add-rule',
		label: '**Ajouter une règle**',
		why: 'Écris la règle avec tes mots dans la note : elle est rédigée, comptée sur l’arbre, et revient ici avec « Fait ».',
	},
	{
		id: 're-order',
		label: '**Réorganiser**',
		why: 'Dis ce qui va où dans la note : une proposition de déplacements revient en carte, rien ne bouge avant ton ok.',
	},
	{ id: 'question', label: '**Question**', why: 'Écris-la dans la note : la réponse revient sur cette carte.' },
]
const APPLIED = 'rien n’est appliqué ; la lecture reste une proposition.'

/**
 * One card of the page
 * @param {string} id
 * @param {string} title
 * @param {string} context  Inline markdown
 * @param {{ caption: string, text: string }[]} blocks  Shown as code, escaped by the page
 * @param {string[]} files  Paths of the app the page may serve for this card
 * @returns {object}
 */
function card(id, title, context, blocks, files) {
	return { id, from: 'Lecture du code', title, context, blocks, files, options: OPTIONS, applied: APPLIED }
}

/**
 * The tree on two levels with its file counts, as text
 * @param {string[]} files
 * @returns {string}
 */
export function twoLevels(files) {
	const count = {}
	for (const f of files) {
		const parts = f.split('/')
		const first = parts.length > 1 ? `${parts[0]}/` : '(top-level files)'
		count[first] = (count[first] ?? 0) + 1
		if (parts.length > 2) {
			const second = `${parts[0]}/${parts[1]}/`
			count[second] = (count[second] ?? 0) + 1
		}
	}
	const keys = Object.keys(count).sort()
	return keys.map((k) => `${`${k.split('/').length > 2 ? '    ' : ''}${k}`.padEnd(48)} ${count[k]}`).join('\n')
}

/**
 * The folders of the tree's two levels that WHERE.md never names, and the paths it names that do not exist
 * @param {string[]} files
 * @param {string} where
 * @returns {{ unnamed: string[], dead: string[] }}
 */
export function whereGaps(files, where) {
	const folders = {}
	for (const f of files) {
		const parts = f.split('/')
		if (parts.length > 1) folders[parts[0]] = true
		if (parts.length > 2) folders[`${parts[0]}/${parts[1]}`] = true
	}
	const unnamed = Object.keys(folders).filter((d) => !where.includes(d))
	const named = [...where.matchAll(/`([\w./-]+)`/g)].map((m) => m[1].replace(/\/$/, ''))
	const dead = named.filter((p) => p.includes('/') && !folders[p] && !files.includes(p))
	return { unnamed: unnamed.sort(), dead: [...new Set(dead)] }
}

/**
 * The first lines of a file, numbered
 * @param {string} app
 * @param {string} rel
 * @returns {string}
 */
function excerpt(app, rel) {
	const lines = read(app, rel).split('\n').slice(0, EXCERPT)
	return lines.map((l, i) => `${String(i + 1).padStart(3)}  ${l}`).join('\n')
}

/**
 * The three to five files of card 3, chosen by rule so the pick is not flattering :
 * the largest, most imported, most recent and random among source files, one test
 * @param {{ files: string[], live?: string[], lines: Object<string, number>, importers: Object<string, number>, changed: Object<string, number> }} facts
 * @param {number} seed
 * @returns {{ file: string, why: string }[]}
 */
export function pickFiles(facts, seed) {
	// `live` is the live code, other languages included ; a run saved before it lists `files` only.
	const code = facts.live ?? facts.files.filter((f) => isCode(f) && !isKept(f))
	const sources = code.filter((f) => !isTestSide(f))
	const tests = code.filter(isTest)
	const picked = []
	/** Adds the first candidate not picked yet, in the order given */
	const take = (list, why) => {
		const file = list.find((f) => !picked.some((p) => p.file === f))
		if (file) picked.push({ file, why })
	}
	/** A sort on one fact, largest first, then by name */
	const by = (key) => (a, b) => (facts[key][b] ?? 0) - (facts[key][a] ?? 0) || a.localeCompare(b)
	take([...sources].sort(by('lines')), 'le plus gros fichier source')
	take([...sources].sort(by('importers')), 'le plus importé')
	take([...sources].sort(by('changed')), 'le plus récemment changé')
	take([...tests].sort(by('changed')), 'un test (le plus récemment changé)')
	const rest = sources.filter((f) => !picked.some((p) => p.file === f))
	if (rest.length) take([rest[Math.floor(seeded(seed)() * rest.length)]], `tiré au hasard, graine ${seed}`)
	return picked
}

/**
 * The five cards of the code-check page
 * @param {{ app: string, facts: object }} result  What `measure` returned
 * @param {{ question: string, answer: string, docs?: string }[]} questions  Card 2's five questions
 * @param {number} seed
 * @returns {object[]}
 */
export function buildCards({ app, facts }, questions, seed) {
	const { files, lines, gate, unreached } = facts
	const largest = Object.keys(lines)
		.sort((a, b) => lines[b] - lines[a])
		.slice(0, 5)
	const where = files.includes('docs/WHERE.md') ? read(app, 'docs/WHERE.md') : null
	let whereText = '**`docs/WHERE.md`** : absent — l’arbre n’a pas de carte à côté de lui.'
	if (where !== null) {
		const { unnamed, dead } = whereGaps(files, where)
		whereText = `**\`docs/WHERE.md\`** : ${unnamed.length} dossiers de l’arbre qu’il ne nomme pas${unnamed.length ? ` (**${unnamed.slice(0, 12).join('**, **')}**)` : ''} ; ${dead.length} chemins nommés qui n’existent plus${dead.length ? ` (**${dead.join('**, **')}**)` : ''}.`
	}
	const blocks1 = [{ caption: `L’arbre sur deux niveaux — ${files.length} fichiers`, text: twoLevels(files) }]
	if (where !== null) blocks1.push({ caption: 'docs/WHERE.md', text: where })
	const cards = [
		card(
			'tree',
			'L’arbre',
			`${whereText}<br>Les cinq plus gros fichiers de code : ${largest.map((f) => `[${f}](file/${encodeURIComponent(f)}) (${lines[f]} lignes)`).join(', ')}.`,
			blocks1,
			[...largest, ...(where !== null ? ['docs/WHERE.md'] : [])],
		),
	]
	const qFiles = []
	const qText = questions.map((q, i) => {
		const link = q.docs ? ` — [${q.docs}](file/${encodeURIComponent(q.docs)})` : ''
		if (q.docs && !qFiles.includes(q.docs)) qFiles.push(q.docs)
		return `**${i + 1}. ${q.question}**<br>Les docs : ${q.answer}${link}`
	})
	cards.push(
		card(
			'where',
			'Où est quoi',
			`Cinq « où changerais-tu… ? » tirés de l’app, chacun avec la réponse que donnent les docs. Juge si la réponse se trouve, et si elle est juste.<br><br>${qText.join('<br><br>')}`,
			[],
			qFiles,
		),
	)
	const picks = pickFiles(facts, seed)
	cards.push(
		card(
			'files',
			`${picks.length} fichiers représentatifs`,
			`Choisis par règle, pas pour flatter : ${picks.map((p) => `[${p.file}](file/${encodeURIComponent(p.file)}) — ${p.why}`).join(' ; ')}. Les ${EXCERPT} premières lignes de chacun ci-dessous.`,
			picks.map((p) => ({ caption: `${p.file} — ${p.why}`, text: excerpt(app, p.file) })),
			picks.map((p) => p.file),
		),
	)
	const steps = gate.json?.steps ?? {}
	const breaches = steps.style?.breaches ?? []
	const ruleLines = [
		`format (Prettier)  ${steps.format?.unformatted?.length ?? '?'} fichiers hors format, sur ${steps.format?.checked ?? '?'}`,
		...KIT_RULES.map((r) => `${r.padEnd(24)} ${breaches.filter((b) => b.rule === r).length}`),
		`doc refs            ${steps['doc refs']?.failures?.length ?? '?'} refusées`,
	]
	const waivers = steps.style?.exceptions ?? []
	const measured = steps.style?.not_asserted ?? []
	cards.push(
		card(
			'rules',
			'Les règles',
			`Les règles du kit, passées sur tout l’arbre depuis l’extérieur (rien d’installé dans l’app) : verdict **${gate.json?.verdict ?? 'non mesuré'}**, exit ${gate.code}. Dérogations (\`gate-ignore\`) : **${waivers.length}**. Règles mesurées sans être exigées : **${measured.length}**.`,
			[
				{ caption: 'Règle — infractions', text: ruleLines.join('\n') },
				...(waivers.length
					? [
							{
								caption: 'Dérogations et leurs raisons',
								text: waivers.map((w) => `${w.file}:${w.line ?? ''}  ${w.rule} — ${w.reason}`).join('\n'),
							},
						]
					: []),
			],
			[],
		),
	)
	const run = steps.tests
	const layerLines = run
		? Object.keys(run.layers).map((id) => {
				const l = run.layers[id]
				return `${id} ${l.title.padEnd(12)} ${l.absent ? 'absent' : `${l.files.length} fichiers · ${l.pass} ok · ${l.fail} échec · ${l.skip} sautés · ${(l.ms / 1000).toFixed(1)} s cumulés`}`
			})
		: ['non mesuré']
	const failures = (run?.failures ?? []).map((f) => `${f.file} — ${f.message.split('\n')[0].slice(0, 140)}`)
	cards.push(
		card(
			'tests',
			'Les tests',
			`${run ? `${run.totals.pass} ok · ${run.totals.fail} échec · ${run.totals.skip} sautés${run.totals.ms === undefined ? '' : `, ${(run.totals.ms / 1000).toFixed(1)} s au chrono`}` : 'Tests non mesurés'}. **${unreached.length}** fichiers de code qu’aucun test n’atteint par ses imports. « Pas testé » écrit dans les docs : ${files.includes('docs/TESTING.md') ? '`docs/TESTING.md` présent' : 'aucun `docs/TESTING.md`'}.`,
			[
				{
					caption: 'Couches',
					text: [...layerLines, ...(failures.length ? ['', 'Échecs :', ...failures] : [])].join('\n'),
				},
				{ caption: `Pas atteints par un test — ${unreached.length}`, text: unreached.join('\n') || 'aucun' },
			],
			[],
		),
	)
	return cards
}

/**
 * Writes the page into `out` and its stub on the review server ; nothing in the app
 * @param {{ app: string, facts: object }} result
 * @param {{ out: string, questions: object[], seed: number, pages?: string }} options
 * @returns {{ url: string, stub: string, cards: number }}
 */
export function writePage(result, { out, questions, seed, pages = PAGES }) {
	const name = path.basename(result.app)
	const slug = `audit-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
	const cards = buildCards(result, questions, seed)
	const dir = path.resolve(out)
	fs.mkdirSync(dir, { recursive: true })
	fs.writeFileSync(
		path.join(dir, 'cards.mjs'),
		`// The code-check cards of ${name}, written by project-audit.mjs page (seed ${seed}).\n// Generated : run the page again rather than editing.\nexport const TITLE = ${JSON.stringify(name)}\nexport const ROOT = ${JSON.stringify(result.app)}\nexport const CARDS = ${JSON.stringify(cards, null, '\t')}\n`,
	)
	const html = fs.readFileSync(path.join(HERE, 'templates/page.html'), 'utf8').replaceAll('{{title}}', name)
	fs.writeFileSync(path.join(dir, 'page.html'), html)
	fs.copyFileSync(path.join(HERE, 'templates/draft.mjs'), path.join(dir, 'draft.mjs'))
	const stub = path.join(pages, slug)
	fs.mkdirSync(stub, { recursive: true })
	fs.writeFileSync(
		path.join(stub, 'draft.mjs'),
		`// The code-check page of ${name} : ${dir}.\nimport { statSync } from 'node:fs'\nconst PAGE = ${JSON.stringify(path.join(dir, 'draft.mjs'))}\nexport async function handle(req, res, path) {\n\tconst mod = await import(\`file://\${PAGE}?t=\${statSync(PAGE).mtimeMs}\`)\n\treturn mod.handle(req, res, path)\n}\n`,
	)
	return { url: `${BASE_URL}${slug}/`, stub: path.join(stub, 'draft.mjs'), cards: cards.length }
}
