// The validation page and its reading : page, approved and done through the
// command line, on the clean fixture copied into a temp plan ; the page's own
// draft.mjs is called as the review server calls it, with no server.

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseDesign } from '../check.mjs'
import { checkDossier } from '../dossier.mjs'
import { addToPlanPages, planSlug } from '../validation.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const CLI = path.join(HERE, '..', 'plan-design.mjs')
const CLEAN = fs.readFileSync(path.join(HERE, 'fixtures', 'clean.md'), 'utf8')
const ANSWERS = path.join(HERE, 'fixtures', 'answers')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-design-page-'))
const PAGES = path.join(TMP, 'pages')
const URL = 'http://localhost:25100/drafts/prets-photo-design/'
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }))

/**
 * Run the program
 * @param {...string} args
 * @returns {{status: number, stdout: string, stderr: string}}
 */
function run(...args) {
	const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' })
	return { status, stdout, stderr }
}

/**
 * A plan folder under TMP/<name>/plans/prets-photo holding `design`, its page written
 * @param {string} name
 * @param {string} [design]  The DESIGN.md text, the clean fixture by default
 * @returns {string}  The plan folder
 */
function plan(name, design = CLEAN) {
	const dir = path.join(TMP, name, 'plans', 'prets-photo')
	fs.mkdirSync(path.join(dir, 'design', 'wireframes'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'DESIGN.md'), design)
	fs.writeFileSync(path.join(dir, 'design', 'wireframes', 'add-phone.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
	const { status, stderr } = run('page', dir, '--pages', PAGES)
	assert.equal(status, 0, stderr)
	return dir
}

/**
 * One request to the plan's draft.mjs, answered into a plain object
 * @param {string} dir  The plan folder
 * @param {string} url  The path under the page's prefix
 * @param {string} [body]  Sent as a POST when given
 * @returns {Promise<{code: number, body: string}>}
 */
async function request(dir, url, body) {
	const draft = path.join(dir, 'design', 'validation', 'draft.mjs')
	const { handle } = await import(`${pathToFileURL(draft).href}?t=${Date.now()}`)
	const req = {
		method: body === undefined ? 'GET' : 'POST',
		[Symbol.asyncIterator]: async function* () {
			if (body !== undefined) yield body
		},
	}
	const out = { code: 0, body: '' }
	const res = { writeHead: (code) => (out.code = code), end: (text) => (out.body = String(text)) }
	await handle(req, res, url)
	return out
}

/**
 * `approved` on a plan whose answers file is one of the fixtures
 * @param {string} dir
 * @param {string} fixture  File name under fixtures/answers/
 * @returns {{status: number, lines: string[]}}
 */
function approved(dir, fixture) {
	fs.copyFileSync(path.join(ANSWERS, fixture), path.join(dir, 'design', 'validation', 'answers.json'))
	const { status, stdout } = run('approved', dir)
	return { status, lines: stdout.trim().split('\n') }
}

test('page writes the cards by phase : the pick with 26 pieces, rules, solution, the visual pieces, scope, go', async () => {
	const dir = plan('order')
	const { stdout } = run('page', dir, '--pages', PAGES)
	assert.match(stdout, new RegExp(`^${URL}  7 cards`))
	const { body, code } = await request(dir, '/data')
	assert.equal(code, 200)
	const all = JSON.parse(body)
	assert.deepEqual(
		all.map((c) => [c.id, c.phase]),
		[
			['pick', 'predesign'],
			['rules', 'predesign'],
			['solution', 'predesign'],
			['piece-7', 'predesign'],
			['scope', 'predesign'],
			['piece-10', 'mockups'],
			['go', 'predesign'],
		],
	)
	const cards = ['pick', 'piece-7', 'piece-10', 'scope', 'go'].map((id) => all.find((c) => c.id === id))
	const pick = cards[0]
	assert.equal(pick.multi, true)
	assert.equal(pick.options.length, 26)
	const ins = parseDesign(CLEAN)
		.rows.filter((r) => r.pick === 'in')
		.map((r) => `p${r.id}`)
	assert.deepEqual(
		pick.options.filter((o) => o.pre).map((o) => o.id),
		ins,
	)
	assert.match(pick.options[3].label, /4 · Propositions comparées<\/strong> — hors du plan, coche : je la veux/)
	assert.equal(pick.options[3].why, 'only one viable way')
	assert.match(pick.options[19].label, /20 · Critères d&#39;acceptation/)
	assert.equal(cards[1].title, '7 · Modèle de données')
	assert.equal(cards[2].title, '10 · Maquettes filaires')
	assert.deepEqual(
		cards[2].options.map((o) => o.id),
		['ok', 'change', 'question'],
	)
	assert.deepEqual(cards[2].picture, { src: 'wireframes%2Fadd-phone.svg', caption: 'phone' })
	assert.match(cards[3].context, /Several photos per loan → backlog/)
	assert.match(cards[3].context, /the gate passes — check/)
	assert.deepEqual(
		cards[3].options.map((o) => o.id),
		['ok', 'move-in'],
	)
	assert.deepEqual(
		cards[4].options.map((o) => o.id),
		['go', 'wait'],
	)
})

test('page writes the stub, the address in wtf plan pages once, and the one of piece 26', () => {
	const dir = plan('stub')
	run('page', dir, '--pages', PAGES)
	const stub = fs.readFileSync(path.join(PAGES, 'prets-photo-design', 'draft.mjs'), 'utf8')
	assert.ok(stub.includes(JSON.stringify(path.join(dir, 'design', 'validation', 'draft.mjs'))))
	const wtf = fs.readFileSync(path.join(dir, '.wtfcmd.yaml'), 'utf8')
	assert.match(wtf, /^- group: plan\n {2}name: pages\n/m)
	assert.equal(wtf.split(URL).length, 2, 'the address is written once, even on a second run')
	assert.match(
		fs.readFileSync(path.join(dir, 'design', 'DESIGN.md'), 'utf8'),
		/^- Page : `http:\/\/localhost:25100\/drafts\/prets-photo-design\/`$/m,
	)
})

test('a stray quote, a <tag> or a code span in DESIGN.md never breaks the page', async () => {
	const design = CLEAN.replace(
		'# Design — Prêts — a photo on a loan',
		"# Design — Prêts — l'objet d'un « prêt »",
	).replace('only one viable way', 'only one <i>viable</i> way, Kev\'s "call" `<b>`')
	const dir = plan('quote', design)
	const { code, body } = await request(dir, '/data')
	assert.equal(code, 200)
	assert.equal(
		JSON.parse(body)[0].options[3].why,
		'only one &lt;i&gt;viable&lt;/i&gt; way, Kev&#39;s &quot;call&quot; <code>&lt;b&gt;</code>',
	)
	assert.match((await request(dir, '/')).body, /<title>Validation — Prêts — l'objet d'un « prêt »<\/title>/)
})

test('the page serves the files its cards link, and nothing else', async () => {
	const dir = plan('files')
	assert.equal((await request(dir, '/file/wireframes/add-phone.svg')).code, 200)
	assert.equal((await request(dir, '/file/DESIGN.md')).code, 404)
	assert.equal((await request(dir, '/file/../../../../../etc/passwd')).code, 404)
})

test('page refuses a DESIGN.md the closing check refuses', () => {
	const dir = path.join(TMP, 'tbd', 'plans', 'prets-photo')
	fs.mkdirSync(path.join(dir, 'design'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'DESIGN.md'), CLEAN.replace('only one viable way', 'TBD'))
	const { status, stderr } = run('page', dir, '--pages', PAGES)
	assert.equal(status, 1)
	assert.match(stderr, /the plan is not shown/)
	assert.equal(fs.existsSync(path.join(dir, 'design', 'validation')), false)
})

test('approved : every card ok and go ticked → 0', () => {
	const { status, lines } = approved(plan('ok'), 'all-ok.json')
	assert.equal(status, 0)
	assert.deepEqual(lines, ['approved'])
})

test('approved : a mockup card on « à changer » no longer holds go → 0', () => {
	const { status, lines } = approved(plan('change'), 'one-change.json')
	assert.equal(status, 0)
	assert.deepEqual(lines, ['approved'])
})

test('approved : a card of phase 1 on « à changer » → 1, naming it with its note', () => {
	const dir = plan('change-1')
	const answers = JSON.parse(fs.readFileSync(path.join(ANSWERS, 'one-change.json'), 'utf8'))
	answers.choices.rules = 'change'
	answers.notes.rules = 'Ajoute la règle\ndes photos'
	fs.writeFileSync(path.join(dir, 'design', 'validation', 'answers.json'), JSON.stringify(answers))
	const { status, stdout } = run('approved', dir)
	assert.equal(status, 1)
	assert.deepEqual(stdout.trim().split('\n'), ['rules : à changer — « Ajoute la règle des photos »'])
})

test('the three cards of phase 1 : rules, solution, stack, each from its sources', async () => {
	const dir = plan('three')
	const docs = path.join(TMP, 'three', 'apps', 'prets', 'docs')
	fs.mkdirSync(path.join(docs, 'dev', 'rules'), { recursive: true })
	for (const name of ['tests.md', 'tests.fr.md', 'comments.md', 'STACK.md']) {
		const file = name === 'STACK.md' ? path.join(docs, name) : path.join(docs, 'dev', 'rules', name)
		fs.writeFileSync(file, `# ${name}`)
	}
	run('page', dir, '--pages', PAGES)
	const cards = JSON.parse((await request(dir, '/data')).body)
	assert.deepEqual(
		cards.slice(0, 4).map((c) => c.id),
		['pick', 'rules', 'solution', 'piece-7'],
	)
	const [, rules, solution] = cards
	const stack = cards.find((c) => c.id === 'stack')
	assert.equal(rules.title, 'Les règles du projet')
	assert.match(rules.context, /node tools\/gate\/gate\.mjs --base main/)
	assert.deepEqual(
		rules.documents.map((d) => d.src),
		['apps/prets/docs/dev/rules/comments.md', 'apps/prets/docs/dev/rules/tests.fr.md'],
	)
	assert.equal(solution.title, 'Comment c’est conçu')
	assert.match(solution.context, /The add sheet gains a photo button/)
	assert.match(solution.context, /prets-2026-12-12\.json/)
	assert.match(solution.context, /href="#piece-7"/)
	assert.equal(solution.isNew, true)
	assert.equal(stack.title, 'La pile et où est quoi')
	assert.deepEqual(stack.documents, [
		{
			kind: 'stack',
			src: 'apps/prets/docs/STACK.md',
			label: 'STACK.md',
			href: 'file/ws%3Aapps%2Fprets%2Fdocs%2FSTACK.md',
		},
	])
	assert.deepEqual(
		stack.options.map((o) => o.id),
		['ok', 'change', 'question'],
	)
	assert.equal(cards.indexOf(stack), cards.findIndex((c) => c.id === 'scope') - 1, 'stack just before scope')
	const plain = JSON.parse((await request(plan('three-none'), '/data')).body)
	assert.equal(
		plain.some((c) => c.id === 'stack'),
		false,
		'no source, no card',
	)
})

test('a card shows the documents attached to its phase, read at each load ; the page serves only those', async () => {
	const dir = plan('attached')
	const root = path.join(TMP, 'attached')
	fs.mkdirSync(path.join(dir, 'design', 'mockups'), { recursive: true })
	fs.writeFileSync(path.join(dir, 'design', 'mockups', 'home.html'), '<p>home</p>')
	fs.writeFileSync(path.join(root, 'secret.md'), 'no')
	fs.mkdirSync(path.join(root, '.git'))
	fs.writeFileSync(path.join(root, '.git', 'config'), 'no')
	const src = 'plans/prets-photo/design/mockups/home.html'
	const { status, stderr } = run(
		'attach',
		dir,
		'--phase',
		'mockups',
		'--kind',
		'mockup',
		'--src',
		src,
		'--label',
		'Accueil',
	)
	assert.equal(status, 0, stderr)
	const card = JSON.parse((await request(dir, '/data')).body).find((c) => c.id === 'piece-10')
	assert.deepEqual(
		card.documents.map((d) => d.label),
		['Accueil'],
		'the card’s own wireframe is not listed twice',
	)
	const href = card.documents[0].href
	assert.equal(href, `file/${encodeURIComponent(`ws:${src}`)}`)
	const served = await request(dir, `/${decodeURIComponent(href)}`)
	assert.equal(served.code, 200)
	assert.equal(served.body, '<p>home</p>')
	for (const bad of ['ws:secret.md', 'ws:.git/config', `ws:${src}/../../../../../secret.md`, 'ws:../x'])
		assert.equal((await request(dir, `/file/${bad}`)).code, 404, bad)
	const phases = JSON.parse((await request(dir, '/phases')).body)
	assert.deepEqual(
		phases.map((p) => [p.id, p.name, p.skip ?? '']),
		[
			['predesign', 'Pré-conception', ''],
			['mockups', 'Maquettes', ''],
			['flow', 'Parcours', 'aucun échange à montrer'],
			['final', 'Affichage final', ''],
			['test', 'Vrai test', ''],
		],
	)
})

test('the page groups the cards under the phase headers, with the strip of the five phases', async () => {
	const html = (await request(plan('headers'), '/')).body
	assert.match(html, /class="strip"/)
	assert.match(html, /pendant l'orchestration/)
	assert.match(html, /phaseOf\(c\) === phase\.id/)
	assert.match(html, /sur \$\{/)
})

test('approved : « Autre… » on a card of phase 1 holds the start with its note ; on go it is not ticked', () => {
	const dir = plan('other')
	const answers = JSON.parse(fs.readFileSync(path.join(ANSWERS, 'all-ok.json'), 'utf8'))
	answers.choices.rules = '_other'
	answers.choices.go = '_other'
	answers.notes.rules = 'Aucune ne va :\nautre piste'
	fs.writeFileSync(path.join(dir, 'design', 'validation', 'answers.json'), JSON.stringify(answers))
	const { status, stdout } = run('approved', dir)
	assert.equal(status, 1)
	assert.deepEqual(stdout.trim().split('\n'), ['rules : autre — « Aucune ne va : autre piste »', 'go : autre', 'go : not ticked'])
})

test('the page draws « Autre… » last on every card with options, radio or checkbox, smaller', async () => {
	const dir = plan('other-page')
	run('page', dir, '--pages', PAGES)
	const { body } = await request(dir, '/')
	assert.match(body, /label\.option\.other \{/)
	assert.match(body, /c\.options\.length \? `<label class="option other">/)
	assert.match(body, /value="_other"/)
	assert.match(body, /c\.multi \? 'checkbox' : 'radio'/)
	assert.match(body, /aucune option ne convient : dis-le dans la note/)
})

test('approved : an out piece ticked → listed as to produce before approval', () => {
	const { status, lines } = approved(plan('ticked'), 'out-ticked.json')
	assert.equal(status, 1)
	assert.deepEqual(lines, ['pick : piece 4 Proposals compared — wanted by Kev, to produce before approval'])
})

test('approved : a question, a scope to widen and no go → one line each', () => {
	const { status, lines } = approved(plan('nogo'), 'no-go.json')
	assert.equal(status, 1)
	assert.deepEqual(lines, [
		'piece-7 : question — « Pourquoi une data URL ? »',
		'scope : en rentrer une',
		'go : not ticked',
	])
})

test('approved reads what the page saved', async () => {
	const dir = plan('saved')
	assert.equal(run('approved', dir).status, 1, 'nothing saved yet')
	const state = JSON.parse(fs.readFileSync(path.join(ANSWERS, 'all-ok.json'), 'utf8'))
	assert.equal((await request(dir, '/save', JSON.stringify(state))).code, 200)
	assert.equal(run('approved', dir).status, 0)
	assert.match(
		fs.readFileSync(path.join(dir, 'design', 'validation', 'ANSWERS.md'), 'utf8'),
		/\*\*Ton choix\*\* : \*\*Go\*\*/,
	)
})

test('done fills the card « Fait » on the page ; an unknown card is a bad call', async () => {
	const dir = plan('done')
	assert.equal(run('done', dir, 'piece-10', 'Le bouton est en haut').status, 0)
	const cards = JSON.parse((await request(dir, '/data')).body)
	/** The card `id` */
	const of = (id) => cards.find((c) => c.id === id)
	assert.equal(of('piece-10').done, 'Le bouton est en haut')
	assert.equal(of('piece-7').done, '')
	const bad = run('done', dir, 'nope', 'x')
	assert.equal(bad.status, 2)
	assert.match(bad.stderr, /no card « nope » — the cards : pick, rules, solution, piece-7, scope, piece-10, go/)
})

test('a « Fait » stays until Kev answers that card again : its choice or note changes, not the free note', async () => {
	const dir = plan('done-again')
	const donePath = path.join(dir, 'design', 'validation', 'done.json')
	const save = (state) => request(dir, '/save', JSON.stringify(state))
	/** The cards' « Fait » texts, by card id */
	const doneOf = async () => Object.fromEntries(JSON.parse((await request(dir, '/data')).body).map((c) => [c.id, c.done]))
	assert.equal((await save({ choices: { 'piece-10': 'change', 'piece-7': 'ok' }, notes: { 'piece-10': 'plus haut' } })).code, 200)
	assert.equal(run('done', dir, 'piece-10', 'Monté').status, 0)
	assert.equal(run('done', dir, 'piece-7', 'Gardé').status, 0)
	await save({ choices: { 'piece-10': 'change', 'piece-7': 'ok' }, notes: { 'piece-10': 'plus haut', all: 'libre' } })
	assert.equal((await doneOf())['piece-10'], 'Monté', 'the free note leaves it')
	await save({ choices: { 'piece-10': 'change', 'piece-7': 'ok' }, notes: { 'piece-10': 'encore plus haut' } })
	const after = await doneOf()
	assert.equal(after['piece-10'], '', 'a new note takes it off')
	assert.equal(after['piece-7'], 'Gardé', 'the other card keeps its own')
	assert.deepEqual(JSON.parse(fs.readFileSync(donePath, 'utf8')), { 'piece-7': 'Gardé' })
})

test('the address goes into the nearest wtf plan pages, after « À répondre : »', () => {
	const root = path.join(TMP, 'parent')
	const dir = path.join(root, 'plans', 'x', 'release')
	fs.mkdirSync(dir, { recursive: true })
	const yaml =
		'- group: plan\n  name: pages\n  cmd: |\n    cd somewhere\n    echo "À répondre :"\n    echo "  http://a/"\n'
	fs.writeFileSync(path.join(root, 'plans', 'x', '.wtfcmd.yaml'), yaml)
	assert.equal(addToPlanPages(dir, 'http://b/', 'B'), path.join(root, 'plans', 'x', '.wtfcmd.yaml'))
	assert.equal(
		fs.readFileSync(path.join(root, 'plans', 'x', '.wtfcmd.yaml'), 'utf8'),
		yaml.replace('"À répondre :"\n', '"À répondre :"\n    echo "  http://b/  validation du plan B"\n'),
	)
	assert.equal(fs.existsSync(path.join(dir, '.wtfcmd.yaml')), false)
	assert.equal(planSlug(dir), 'x-release')
})

const DOSSIER = path.join(HERE, 'fixtures', 'dossier')
const EXAMPLE = JSON.parse(fs.readFileSync(path.join(DOSSIER, 'example.json'), 'utf8'))

/**
 * A plan with a design/dossier.json (and its DOSSIER.md), its page written again
 * @param {string} name
 * @param {object} dossier
 * @returns {string}  The plan folder
 */
function withDossier(name, dossier) {
	const dir = plan(name)
	fs.writeFileSync(path.join(dir, 'design', 'dossier.json'), JSON.stringify(dossier, null, '\t'))
	fs.writeFileSync(path.join(dir, 'design', 'DOSSIER.md'), '# Dossier\n')
	fs.mkdirSync(path.join(dir, 'design', 'diagrams'))
	fs.writeFileSync(path.join(dir, 'design', 'diagrams', 'engine.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>')
	const { status, stderr } = run('page', dir, '--pages', PAGES)
	assert.equal(status, 0, stderr)
	return dir
}

test('the shared dossier : the same faults as vigIA’s check finds in it', () => {
	assert.deepEqual(
		checkDossier(EXAMPLE).map(({ level, path: at, reason }) => `${level} ${at} — ${reason}`),
		[
			'error research — le journal se lit, il ne s’écrit pas : il vient de design/research.jsonl',
			'error choice.alternatives[0] — autre voie « sd.cpp sd-server » : sans `detail` — l’explication complète',
			'error ruledOut[0].reasons[1] — Comfy · sécurité : sans `detail` — l’explication complète',
			'error ruledOut[0] — Comfy : écarté pour le temps, sans estimation',
			'warning ruledOut[0] — Comfy : écarté sans source',
			'error ruledOut[1].reasons[0] — MiniMax : raison inconnue `legal` — une de time, security, licence, no-direction, impossible, cost, quality',
			'error diagrams[0] — /etc/engine.svg : hors du dépôt',
			'warning libs.used[0] — mflux : sans `version` ni `readAt` — la version lue sur le registre, et quand',
			'error libs.notUsed[0] — InvokeAI (pas utilisée) : sans `why` — la raison en une ligne',
		],
	)
})

test('with a dossier, its card takes the place of « Comment c’est conçu » : the choice, each ruled-out line, the counts, the faults', async () => {
	const dossier = structuredClone(EXAMPLE)
	dossier.ruledOut[0].costHours = {
		low: 16,
		high: 28,
		counts: ['install', 'tests'],
		by: 'hand',
	}
	dossier.diagrams = [{ src: 'design/diagrams/engine.svg', label: 'Le moteur' }]
	const dir = withDossier('dossier', dossier)
	const cards = JSON.parse((await request(dir, '/data')).body)
	assert.deepEqual(
		cards.slice(0, 4).map((c) => c.id),
		['pick', 'rules', 'dossier', 'piece-7'],
	)
	assert.equal(
		cards.some((c) => c.id === 'solution'),
		false,
	)
	const card = cards[2]
	assert.equal(card.title, 'Le dossier de pré-conception')
	assert.equal(card.phase, 'predesign')
	assert.deepEqual(
		card.options.map((o) => o.id),
		['ok', 'change', 'question'],
	)
	const raw = fs.readFileSync(path.join(dir, 'design', 'validation', 'cards.mjs'), 'utf8')
	const context = JSON.parse(raw.slice(raw.indexOf('export const CARDS = ') + 21)).find(
		(c) => c.id === 'dossier',
	).context
	assert.match(context, /\*\*mflux \+ diffusers, un seul processus\*\* — La plus petite surface\./)
	assert.match(
		context,
		/Comfy — temps · sécurité — À verrouiller avant tout usage\. — ≈ 16–28 h \(install, tests\), estimé à la main/,
	)
	assert.match(context, /MiniMax — legal — Aucun droit en UE\./)
	assert.match(
		context,
		/1 lib utilisée · 1 pas utilisée · règles reprises : le kit, JS \/ TS \/ Svelte · 1 ligne de nommage · 0 recherche · 0 site/,
	)
	assert.match(context, /! Comfy · sécurité : sans `detail`/)
	assert.match(context, /« À changer » avec ta note : c’est « Rouvrir »/)
	assert.doesNotMatch(context, /<ul>|^- /m, 'text, never a list')
	assert.deepEqual(
		card.documents.map(({ kind, src, label }) => [kind, src, label]),
		[
			['design', 'plans/prets-photo/design/DOSSIER.md', 'DOSSIER.md'],
			['design', 'plans/prets-photo/design/diagrams/engine.svg', 'Le moteur'],
		],
	)
	const phases = JSON.parse(fs.readFileSync(path.join(dir, 'phases.json'), 'utf8'))
	const predesign = phases.entries.find((e) => e.phase === 'predesign' && e.row === null)
	assert.ok(predesign.cards.some((c) => c.id === 'dossier' && c.in === 'validation'))
	assert.ok(predesign.documents.some((d) => d.src === 'plans/prets-photo/design/DOSSIER.md'))
})

test('a clean dossier shows no « ! » line ; « à changer » on it holds the go', () => {
	const dossier = structuredClone(EXAMPLE)
	delete dossier.research
	dossier.choice.alternatives[0].detail = 'Un modèle par processus.'
	dossier.ruledOut[0].reasons[1].detail = 'La surface.'
	dossier.ruledOut[0].costHours = {
		low: 16,
		high: 28,
		counts: ['install'],
		by: 'hours',
	}
	dossier.ruledOut[0].sources = ['https://example.com/advisory']
	dossier.ruledOut[1].reasons[0].tag = 'licence'
	dossier.diagrams = []
	dossier.libs.used[0] = {
		...dossier.libs.used[0],
		version: '0.24',
		readAt: '2026-12-14',
	}
	dossier.libs.notUsed[0].why = 'Pensé pour la main.'
	assert.deepEqual(checkDossier(dossier), [])
	const dir = withDossier('dossier-clean', dossier)
	const raw = fs.readFileSync(path.join(dir, 'design', 'validation', 'cards.mjs'), 'utf8')
	assert.doesNotMatch(raw, /! /)
	assert.match(raw, /estimé avec hours/)
	const answers = JSON.parse(fs.readFileSync(path.join(ANSWERS, 'all-ok.json'), 'utf8'))
	answers.choices.dossier = 'change'
	answers.notes.dossier = 'Pourquoi pas Comfy ?'
	fs.writeFileSync(path.join(dir, 'design', 'validation', 'answers.json'), JSON.stringify(answers))
	const { status, stdout } = run('approved', dir)
	assert.equal(status, 1)
	assert.deepEqual(stdout.trim().split('\n'), ['dossier : à changer — « Pourquoi pas Comfy ? »'])
})

test('without a dossier, the cards are byte for byte the ones written before the dossier existed', () => {
	const dir = plan('no-dossier')
	const written = fs.readFileSync(path.join(dir, 'design', 'validation', 'cards.mjs'), 'utf8')
	const kept = written
		.split('\n')
		.filter((line) => !line.startsWith('export const ROOT'))
		.join('\n')
	assert.equal(kept, fs.readFileSync(path.join(DOSSIER, 'cards-without.txt'), 'utf8'))
})
