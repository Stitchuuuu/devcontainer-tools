// The plans' pages, read from disk : which plans have a pages.json, their cards and answers, what
// is still open, and the cold-read check of a card. Used by hub.mjs (the server) and cli.mjs
// (wtf plan pages / wtf plans pages / wtf plan cards-check). Format : README.md.
import fs from 'node:fs';
import path from 'node:path';
import { inline, OTHER } from './render.mjs';

export const PLANS_ROOT = path.resolve(process.env.PLANS_ROOT || '/workspace/plans');
export const PORT = Number(process.env.PORT || 25002);
const SKIP = { node_modules: 1, backups: 1, runs: 1, sessions: 1, drafts: 1, proposals: 1, questions: 1 };

// Every folder under PLANS_ROOT (3 levels down, `_archive` and dot-folders skipped) with a pages.json.
export function findPlans(root = PLANS_ROOT) {
  const out = [];
  const walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (entries.some((e) => e.isFile() && e.name === 'pages.json')) out.push(dir);
    if (depth >= 3) return;
    for (const e of entries) {
      if (e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_') && !SKIP[e.name]) walk(path.join(dir, e.name), depth + 1);
    }
  };
  walk(root, 0);
  return out.map((dir) => readPlan(dir, root)).filter(Boolean).sort((a, b) => a.path.localeCompare(b.path));
}

// { path: 'anim-studio/release-0-2', dir, pages: [{ id, title, kind, dir, cmd }], error? }
export function readPlan(dir, root = PLANS_ROOT) {
  const rel = path.relative(root, dir).split(path.sep).join('/');
  if (!rel || rel.startsWith('..')) return null;
  let pages;
  try { pages = JSON.parse(fs.readFileSync(path.join(dir, 'pages.json'), 'utf8')); } catch (e) {
    return { path: rel, dir, pages: [], error: `pages.json illisible : ${e.message}` };
  }
  if (!Array.isArray(pages)) return { path: rel, dir, pages: [], error: 'pages.json : une liste attendue' };
  pages = pages.filter((p) => p && /^[a-z0-9][a-z0-9-]*$/.test(p.id || '') && ['questions', 'static', 'proxy'].includes(p.kind))
    .map((p) => ({ ...p, title: p.title || p.id, abs: p.dir ? path.resolve(dir, p.dir) : null }));
  return { path: rel, dir, pages };
}

// The plan whose folder holds `dir` (walking up to PLANS_ROOT), or null.
export function planAt(dir, root = PLANS_ROOT) {
  for (let d = path.resolve(dir); d.startsWith(root + path.sep); d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, 'pages.json'))) return readPlan(d, root);
  }
  return null;
}

export function readJsonDir(dir) {
  const all = {};
  if (!dir || !fs.existsSync(dir)) return all;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    try { const a = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); if (a && a.id) all[a.id] = a; } catch { /* a broken file is skipped */ }
  }
  return all;
}

// The readable copy of a page's answers (ANSWERS.md) : one line per answer ; a multi choice lists its ids, a details
// request (vigIA) is said.
export function answersMarkdown(page) {
  const dir = answersDir(page);
  const all = readJsonDir(dir);
  const lines = ['# Réponses de Kev', '', `Copie lisible de ${path.basename(dir)}/ ; rien ne la relit.`, ''];
  for (const id of Object.keys(all).sort()) {
    const a = all[id];
    if (a.choice === OTHER) { lines.push(`- **${id}** — ${a.label || ''} — **Ton choix** : Autre — « ${a.note} » (${a.answeredAt})`); continue; }
    const picked = a.choice ? ` → \`${a.choice}\`` : Array.isArray(a.choices) && a.choices.length ? ` → ${a.choices.map((x) => `\`${x}\``).join(', ')}` : '';
    lines.push(`- **${id}** — ${a.label || ''}${picked}${a.note ? ` — « ${a.note} »` : ''}${a.details?.text ? ` — plus de détail : ${a.details.text}` : ''} (${a.answeredAt})`);
  }
  return lines.join('\n') + '\n';
}

export const cardsDir = (page) => path.join(page.abs, 'cards');
export const answersDir = (page) => path.join(page.abs, 'answers');

// Answered : a choice, or a note on a card without options. Open : not answered, not closed, not done.
export const isAnswered = (c, a) => !!(a && (a.choice || (!(c.options || []).length && a.note)));
export const isOpen = (c, a) => !c.closed && !c.done && !isAnswered(c, a);

export const sortCards = (list) => list.sort((a, b) => (b.now ? 1 : 0) - (a.now ? 1 : 0) || (a.salvo ?? 0) - (b.salvo ?? 0)
  || (a.order ?? 99) - (b.order ?? 99) || a.id.localeCompare(b.id));

// The counts of a questions page : open cards (id, title, now), answered, total.
export function questionState(page) {
  const cards = sortCards(Object.values(readJsonDir(cardsDir(page))));
  const answers = readJsonDir(answersDir(page));
  const open = cards.filter((c) => isOpen(c, answers[c.id]));
  return { total: cards.length, open: open.map((c) => ({ id: c.id, title: c.title, now: !!c.now, wait: c.default === 'wait' })),
    answered: cards.length - open.length, cards, answers };
}

// The cold-read rule of the orchestrate skill § 3, made mechanical. One string per defect.
const strip = (s) => String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
const uniq = (list) => list.filter((x, i) => list.indexOf(x) === i);
const hasLinkIn = (s) => /<a\s[^>]*href=/i.test(String(s ?? ''));
const EARLIER = /\b(session|release|version|salve|vague|wave|orchestrat(?:eur|or))[  ]+(?:n°[  ]*)?(\d[\w.]*\w|\d)/gi;
const ID_REF = /\b(lane|carte|card|ligne|row)s?[  ]+(?:n°[  ]*)?(\d[\w.-]*\w|\d|[a-z][a-z0-9]*-\d+[a-z0-9-]*)/gi;
// On the title (the question asked) : a word of a context names a skill (« artifact-design ») too often.
const DESIGN = /(?<![\w-])(écran|maquette|mockup|mise en page|interface|bouton|design|visuel|affichage|disposition|couleur|icône|screen|layout)s?(?![\w-])/i;

// A card id the hub accepts in its answer address (`api/answers/<id>`) : no dot, no slash.
export const CARD_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,80}$/;

// `render` : the page's text mode (inline Markdown), so that what a reader sees is what is checked.
export function checkCard(c, render = (s) => s) {
  const issues = [];
  if (typeof c.id !== 'string' || !CARD_ID.test(c.id)) issues.push(`id « ${c.id} » refusé par la page à l’enregistrement (400) : lettres, chiffres et tirets seulement, pas de point`);
  const options = c.options || [];
  const attachments = c.attachments || [];
  const html = [c.title, c.context, ...options.flatMap((o) => [o.label, o.why])].map(render).join(' ');
  const text = strip(html);
  const linked = hasLinkIn(html) || !!c.recall?.link || attachments.length > 0;
  const earlier = uniq([...text.matchAll(EARLIER)].map((m) => m[0]));
  if (earlier.length && !c.recall && !linked) issues.push(`nomme ${earlier.map((x) => `« ${x} »`).join(', ')} sans rappel (recall) ni lien`);
  const ids = uniq([...text.matchAll(ID_REF)].filter((m) => m[2] !== c.id).map((m) => m[0]));
  if (ids.length && !linked) issues.push(`${ids.map((x) => `« ${x} »`).join(', ')} sans lien`);
  if (/^\s*si tu te souviens/i.test(strip(c.recall?.short || ''))) issues.push('recall.short commence par « Si tu te souviens » : la page l’ajoute déjà, il s’affiche deux fois');
  const today = c.today;
  const pictured = !!(today?.image || today?.html || options.some((o) => o.mock)
    || attachments.some((x) => /\.(png|jpe?g|svg|gif|webp)$/i.test(x.src || '')) || /<(img|svg|pre)\b/i.test(html));
  if (!pictured && DESIGN.test(strip(c.title))) issues.push('choix d’écran ou de design sans image, schéma ni maquette (today, options[].mock, attachments)');
  return issues;
}

// { <card id>: [issues] } for the open cards of every questions page of a plan (closed / done ones are history).
export function checkPlan(plan) {
  const out = {};
  for (const page of plan.pages.filter((p) => p.kind === 'questions')) {
    const { cards, answers } = questionState(page);
    for (const c of cards) {
      if (!isOpen(c, answers[c.id])) continue;
      const issues = checkCard(c, page.text === 'markdown' ? inline : undefined);
      if (issues.length) out[c.id] = issues;
    }
  }
  return out;
}

export const pageUrl = (plan, page, port = PORT) => `http://localhost:${port}/${plan.path}/${page.id}/`;

// ---- Suivi : a plan's progress, read from its STATUS.md (built-in page /<plan-path>/suivi/) ----
// The first table with a Status (Statut, État) column : one row per lane / session ; the row id is the
// first cell, the state the first emoji of the Status cell. The % is the « **Delivered** : N / M » line,
// else ✅ rows / rows. The salvos come from the plan's questions pages (each card's `salvo`). An « En bref »
// (In short) column, when the table has one, is the row's sentence for a reader : the Suivi's hover.
const STATES = ['✅', '🚧', '📋', '⚠️', '❌'];
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const plain = (s) => String(s ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim();
const colOf = (head, re) => head.findIndex((h) => re.test(plain(h)));

export function parseStatus(text) {
  const lines = String(text).split('\n');
  let rows = null;
  for (let i = 0; i + 1 < lines.length && !rows; i++) {
    if (!/^\s*\|/.test(lines[i]) || !/^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) continue;
    const head = cells(lines[i]);
    const st = colOf(head, /^(status|statut|état)$/i);
    if (st < 0) continue;
    const brief = colOf(head, /^(brief|description|quoi)$/i);
    const short = colOf(head, /^(en bref|in short)$/i);
    const wave = colOf(head, /^(wave|vague)$/i);
    const model = colOf(head, /^(model|modèle)$/i);
    const restart = colOf(head, /^restart/i);
    rows = [];
    for (let j = i + 2; j < lines.length && /^\s*\|/.test(lines[j]); j++) {
      const c = cells(lines[j]);
      const status = c[st] || '';
      const state = STATES.find((e) => status.startsWith(e)) || STATES.find((e) => status.includes(e)) || '';
      rows.push({ id: plain(c[0]), head: head[0] ? plain(head[0]) : '', brief: brief < 0 ? '' : plain(c[brief]),
        inShort: short < 0 ? '' : plain(c[short]),
        wave: wave < 0 ? '' : plain(c[wave]), model: model < 0 ? '' : plain(c[model]),
        restart: restart < 0 ? '' : plain(c[restart]), state, status: plain(status.slice(state.length)) });
    }
  }
  rows = rows || [];
  const m = /\*\*(?:Delivered|Livrés?)\*\*\s*:\s*(\d+)\s*\/\s*(\d+)([^\n]*)/i.exec(text);
  const delivered = m ? { done: Number(m[1]), total: Number(m[2]), unit: m[3].trim().split(/\s/)[0].replace(/[^\p{L}]/gu, '') } : null;
  const done = delivered ? delivered.done : rows.filter((r) => r.state === '✅').length;
  const total = delivered ? delivered.total : rows.length;
  const next = /\*\*Next focus\*\*\s*:\s*([^\n]*)/i.exec(text);
  return { rows, delivered, done, total, pct: total ? Math.round((done / total) * 100) : 0,
    h: rows.find((r) => r.id === 'H') || null, next: next ? plain(next[1]) : '' };
}

// The salvos of a plan : { salvo, answered, total } per card `salvo` (no salvo : « now » cards, salvo null).
export function salvosOf(plan) {
  const by = {};
  for (const page of plan.pages.filter((p) => p.kind === 'questions')) {
    const { cards, answers } = questionState(page);
    for (const c of cards) {
      const k = c.salvo == null ? '' : String(c.salvo);
      const s = by[k] || (by[k] = { salvo: c.salvo ?? null, answered: 0, total: 0, page: page.id });
      s.total++;
      if (!isOpen(c, answers[c.id])) s.answered++;
    }
  }
  const out = [];
  for (const k in by) out.push(by[k]);
  return out.sort((a, b) => (a.salvo == null) - (b.salvo == null) || a.salvo - b.salvo);
}

// null when the plan has no STATUS.md.
export function statusOf(plan) {
  let text;
  try { text = fs.readFileSync(path.join(plan.dir, 'STATUS.md'), 'utf8'); } catch { return null; }
  return { ...parseStatus(text), salvos: salvosOf(plan) };
}
