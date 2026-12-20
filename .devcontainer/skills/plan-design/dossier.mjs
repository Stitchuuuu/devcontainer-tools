// A plan's design dossier, as the validation page reads it : design/dossier.json
// and the faults of its check. vigIA reads and checks the same file
// (packages/vigia, `vigia dossier check`) : the rule exists twice on purpose,
// both tested on test/fixtures/dossier/example.json — a change to it changes both.

import fs from 'node:fs'
import path from 'node:path'

/**
 * @typedef {object} Fault  What the check says of one element
 * @property {'error'|'warning'} level
 * @property {string} path  Where in the file, like `ruledOut[0].reasons[1]`
 * @property {string} reason  In French, as Kev reads it
 */

// The files, in the plan's folder.
export const FILE = path.join('design', 'dossier.json')
const RESEARCH = path.join('design', 'research.jsonl')

// Why a thing was ruled out, and how Kev reads each reason.
export const TAG_NAMES = {
	time: 'temps',
	security: 'sécurité',
	licence: 'licence',
	'no-direction': 'pas de direction',
	impossible: 'impossible',
	cost: 'coût',
	quality: 'qualité',
}
const TAGS = Object.keys(TAG_NAMES)

// What a naming line names, who estimated a cost.
const NAMED = ['variables', 'functions', 'files', 'types', 'ids', 'events', 'other']
const BY = ['hours', 'hand']

// What is read or computed, never written in the file, and why.
const NOT_TYPED = {
	research: 'le journal se lit, il ne s’écrit pas : il vient de design/research.jsonl',
	state: 'l’état se calcule des réponses, il ne s’écrit pas',
	salvos: 'les salves se comptent sur les questions, elles ne s’écrivent pas',
}

// A firewall line's state, and the layer of an open one.
const FIREWALL = ['open', 'refused', 'waiting']
const LAYERS = ['local', 'permanent']

const ADDRESS = /^[a-z]+:/i

/**
 * A non-empty string.
 * @param {unknown} value
 * @returns {boolean}
 */
const said = (value) => typeof value === 'string' && value.trim() !== ''

/**
 * A list, or an empty one when the key is absent.
 * @param {unknown} value
 * @returns {any[]}
 */
const listOf = (value) => (Array.isArray(value) ? value : [])

/**
 * Whether a path from the plan's folder is a file path that cannot leave the repository by its form.
 * @param {unknown} src
 * @returns {boolean}
 */
function isPath(src) {
	if (!said(src) || ADDRESS.test(src)) return false
	const clean = path.posix.normalize(src)
	return !path.posix.isAbsolute(clean)
}

/**
 * The fault of a cost range, or null.
 * @param {any} cost
 * @param {string} name
 * @returns {string | null}
 */
function costFault(cost, name) {
	if (typeof cost !== 'object' || cost === null) return `${name} : écarté pour le temps, sans estimation`
	const { low, high, counts, by } = cost
	if (!Number.isFinite(low) || !Number.isFinite(high) || low < 0)
		return `${name} : estimation \`low\` et \`high\` en heures`
	if (low > high) return `${name} : estimation de ${low} à ${high} h — le bas dépasse le haut`
	if (!Array.isArray(counts) || counts.length === 0 || !counts.every(said))
		return `${name} : estimation sans ce qu’elle compte (\`counts\`)`
	if (!BY.includes(by)) return `${name} : estimation \`by\` hours ou hand`
	return null
}

/**
 * The faults of a dossier, in the file's order : every element needs its `why` and its `detail`.
 * @param {any} dossier
 * @param {{ inside?: (src: string) => boolean }} [how]  Whether a diagram stays inside the repository
 * @returns {Fault[]}
 */
export function checkDossier(dossier, how = {}) {
	const res = []
	/** Adds a fault */
	const add = (level, at, reason) => res.push({ level, path: at, reason })
	if (typeof dossier !== 'object' || dossier === null || Array.isArray(dossier) || dossier.v !== 1) {
		add('error', '', 'pas un dossier : un objet avec `v: 1`')
		return res
	}
	/** An element's one-line reason and full explanation */
	const explained = (item, at, name) => {
		if (!said(item?.why)) add('error', at, `${name} : sans \`why\` — la raison en une ligne`)
		if (!said(item?.detail)) add('error', at, `${name} : sans \`detail\` — l’explication complète`)
	}
	for (const key in NOT_TYPED) if (Object.hasOwn(dossier, key)) add('error', key, NOT_TYPED[key])
	const { choice, libs = {}, rules, naming } = dossier
	if (typeof choice !== 'object' || choice === null || !said(choice.title))
		add('error', 'choice', 'le choix : un objet avec `title`')
	else {
		explained(choice, 'choice', 'le choix')
		listOf(choice.alternatives).forEach((one, i) =>
			explained(one, `choice.alternatives[${i}]`, `autre voie « ${one?.title ?? i + 1} »`),
		)
	}
	listOf(dossier.ruledOut).forEach((item, i) => {
		const at = `ruledOut[${i}]`
		const name = said(item?.what) ? item.what : `écarté ${i + 1}`
		if (!said(item?.what)) add('error', at, `${name} : sans \`what\``)
		explained(item, at, name)
		const reasons = listOf(item?.reasons)
		if (reasons.length === 0) add('error', at, `${name} : écarté sans raison (\`reasons\`)`)
		reasons.forEach((reason, j) => {
			const where = `${at}.reasons[${j}]`
			const tag = reason?.tag
			if (!TAGS.includes(tag)) add('error', where, `${name} : raison inconnue \`${tag}\` — une de ${TAGS.join(', ')}`)
			else explained(reason, where, `${name} · ${TAG_NAMES[tag]}`)
		})
		const cost = item?.costHours
		if (cost !== undefined || reasons.some((reason) => reason?.tag === 'time')) {
			const wrong = costFault(cost, name)
			if (wrong !== null) add('error', at, wrong)
		}
		if (listOf(item?.sources).length === 0) add('warning', at, `${name} : écarté sans source`)
	})
	listOf(dossier.diagrams).forEach(({ src } = {}, i) => {
		const inside = isPath(src) && (how.inside?.(src) ?? true)
		if (!inside) add('error', `diagrams[${i}]`, `${src} : hors du dépôt`)
	})
	listOf(libs.used).forEach((lib, i) => {
		const at = `libs.used[${i}]`
		explained(lib, at, lib?.name ?? `lib ${i + 1}`)
		if (!said(lib?.version) || !said(lib?.readAt))
			add('warning', at, `${lib?.name} : sans \`version\` ni \`readAt\` — la version lue sur le registre, et quand`)
	})
	listOf(libs.notUsed).forEach((lib, i) => explained(lib, `libs.notUsed[${i}]`, `${lib?.name} (pas utilisée)`))
	if (rules !== undefined) {
		const { reuse, propose } = rules ?? {}
		explained(rules, 'rules', 'les règles du code')
		if (reuse !== undefined && (!said(reuse?.set) || !said(reuse?.from)))
			add('error', 'rules.reuse', 'les règles du code : `reuse` dit `set` et `from`')
		if (propose !== undefined && (!said(propose?.language) || propose?.holds === undefined))
			add('error', 'rules.propose', 'les règles du code : `propose` dit `language` et `holds`')
	}
	listOf(naming).forEach((line, i) => {
		const at = `naming[${i}]`
		const what = line?.what
		if (!NAMED.includes(what)) add('error', at, `nommage \`${what}\` : une de ${NAMED.join(', ')}`)
		else if (!said(line.rule) || !said(line.example))
			add('error', at, `nommage des ${what} : sans \`rule\` ou \`example\``)
		else explained(line, at, `nommage des ${what}`)
	})
	listOf(dossier.firewall).forEach((line, i) => {
		const { host, state, layer } = line ?? {}
		if (!said(host) || !FIREWALL.includes(state) || (layer !== undefined && !LAYERS.includes(layer)))
			add(
				'warning',
				`firewall[${i}]`,
				`${host} : \`state\` une de ${FIREWALL.join(', ')}, \`layer\` local ou permanent`,
			)
	})
	if (dossier.holds !== undefined && (!Array.isArray(dossier.holds) || !dossier.holds.every(said)))
		add('error', 'holds', '`holds` : une liste d’ids de lignes')
	listOf(dossier.reopened).forEach((one, i) => {
		if (!said(one?.at) || !said(one?.why)) add('warning', `reopened[${i}]`, 'une réouverture dit `at` et `why`')
	})
	return res
}

/**
 * The plan's dossier, its check and the number of lines of its research log ; null without the file
 * @param {string} planDir
 * @param {string} root  The repository root : a diagram stays inside it
 * @returns {{dossier: any, faults: Fault[], research: number}|null}
 */
export function readDossier(planDir, root) {
	const file = path.join(planDir, FILE)
	if (!fs.existsSync(file)) return null
	let dossier
	try {
		dossier = JSON.parse(fs.readFileSync(file, 'utf8'))
	} catch {
		return {
			dossier: null,
			faults: [{ level: 'error', path: '', reason: 'pas un objet JSON' }],
			research: 0,
		}
	}
	const top = path.resolve(root)
	/** A diagram's file, from the plan's folder, inside the root */
	const inside = (src) => !path.relative(top, path.resolve(planDir, src)).startsWith('..')
	const log = path.join(planDir, RESEARCH)
	let research = 0
	if (fs.existsSync(log))
		for (const line of fs.readFileSync(log, 'utf8').split('\n')) {
			try {
				if (JSON.parse(line)?.tool) research++
			} catch {
				// A bad line is vigIA's warning ; here it is not counted.
			}
		}
	return { dossier, faults: checkDossier(dossier, { inside }), research }
}
