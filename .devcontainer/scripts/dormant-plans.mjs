#!/usr/bin/env node
// dormant-plans.mjs — the rollout-debt check, for a human at a terminal.
//
// Same rule as /opt/devcontainer/base/skills/prepare-plan/rollout-debt.js :
// a plan is « à trier » (to sort : close, postpone or cancel a row) when its
// STATUS.md table has an open row (a cell that starts with 🚧, 📋 or ⚠) and
// none of its top-level *.md files changed for more than DAYS days. Not vigIA's
// « dormant » (a state, 30 days, src/plan/plan.mjs) : this is the reminder.
// Prints for Kev, never for Claude : nothing goes into a session's context.
//
//   node dormant-plans.mjs            full list (wtf plans dormant)
//   node dormant-plans.mjs --login    short loud block, silent when none (zsh login)
//
// Env : DORMANT_PLANS_ROOT (default /workspace/plans), DORMANT_PLANS_DAYS (default 7).

import fs from 'node:fs'
import path from 'node:path'

const root = process.env.DORMANT_PLANS_ROOT || '/workspace/plans'
const days = Number(process.env.DORMANT_PLANS_DAYS || 7)
const login = process.argv.includes('--login')
const OPEN = ['\u{1F6A7}', '\u{1F4CB}', '⚠']
const DAY = 86400000

function cells(line) {
	const c = line.split('|')
	if (c[0].trim() === '') c.shift()
	if (c.length && c[c.length - 1].trim() === '') c.pop()
	return c
}
const isOpen = (cell) => {
	const t = cell.trim().replace(/^\*+/, '')
	return OPEN.some((m) => t.startsWith(m))
}

function openRows(md) {
	const rows = []
	for (const raw of md.split('\n')) {
		const line = raw.trim()
		if (!line.startsWith('|')) continue
		const c = cells(line)
		if (c.some(isOpen)) rows.push(c)
	}
	return rows
}

function brief(row) {
	let best = ''
	for (const cell of row) {
		const t = cell.trim()
		if (!isOpen(t) && t.length > best.length) best = t
	}
	return best.length > 60 ? `${best.slice(0, 59).trimEnd()}…` : best
}

function newestMd(dir) {
	let newest = 0
	for (const name of fs.readdirSync(dir)) {
		if (!name.endsWith('.md')) continue
		try {
			const m = fs.statSync(path.join(dir, name)).mtimeMs
			if (m > newest) newest = m
		} catch {}
	}
	return newest
}

const now = Date.now()
const dormant = []
let entries = []
try {
	entries = fs.readdirSync(root)
} catch {}
for (const name of entries) {
	const dir = path.join(root, name)
	let md
	try {
		if (!fs.statSync(dir).isDirectory()) continue
		md = fs.readFileSync(path.join(dir, 'STATUS.md'), 'utf8')
	} catch {
		continue
	}
	const rows = openRows(md)
	if (!rows.length) continue
	const newest = newestMd(dir)
	const age = Math.floor((now - newest) / DAY)
	if (!newest || age <= days) continue
	dormant.push({ name, age, open: rows.length, brief: brief(rows[0]) })
}
dormant.sort((a, b) => b.age - a.age)

const tty = process.stdout.isTTY
const loud = (s) => (tty ? `\x1b[1;33m${s}\x1b[0m` : s)
const dim = (s) => (tty ? `\x1b[2m${s}\x1b[0m` : s)
const width = Math.max(4, ...dormant.map((p) => p.name.length))
const line = (p) =>
	`  ${String(p.age).padStart(3)} j  ${p.name.padEnd(width)}  ${String(p.open).padStart(2)} ouverte${p.open > 1 ? 's' : ' '}  ${dim(p.brief)}`

if (!dormant.length) {
	if (!login) console.log(`Aucun plan à trier (lignes ouvertes et rien touché depuis plus de ${days} jours).`)
	process.exit(0)
}

const n = dormant.length
console.log(loud(`!! ${n} plan${n > 1 ? 's' : ''} à trier — lignes ouvertes, rien touché depuis plus de ${days} jours`))
const shown = login ? dormant.slice(0, 5) : dormant
for (const p of shown) console.log(line(p))
if (login && n > shown.length) console.log(`  … et ${n - shown.length} autres`)
console.log(
	dim(
		login
			? '  → liste complète : wtf plans dormant · fermer, reporter ou annuler : la ligne dans STATUS.md'
			: '  → pour chaque plan : fermer, reporter ou annuler, et le noter dans son STATUS.md',
	),
)
