// The plans' pages, read from disk : which plans have a pages.json, their cards and answers, what
// is still open, and the cold-read check of a card. Used by hub.mjs (the server) and cli.mjs
// (wtf plan pages / wtf plans pages / wtf plan cards-check). Format : README.md.
import fs from 'node:fs';
import path from 'node:path';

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

export function checkCard(c) {
  const issues = [];
  const options = c.options || [];
  const attachments = c.attachments || [];
  const html = [c.title, c.context, ...options.flatMap((o) => [o.label, o.why])].join(' ');
  const text = strip(html);
  const linked = hasLinkIn(html) || !!c.recall?.link || attachments.length > 0;
  const earlier = uniq([...text.matchAll(EARLIER)].map((m) => m[0]));
  if (earlier.length && !c.recall && !linked) issues.push(`nomme ${earlier.map((x) => `« ${x} »`).join(', ')} sans rappel (recall) ni lien`);
  const ids = uniq([...text.matchAll(ID_REF)].filter((m) => m[2] !== c.id).map((m) => m[0]));
  if (ids.length && !linked) issues.push(`${ids.map((x) => `« ${x} »`).join(', ')} sans lien`);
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
      const issues = checkCard(c);
      if (issues.length) out[c.id] = issues;
    }
  }
  return out;
}

export const pageUrl = (plan, page, port = PORT) => `http://localhost:${port}/${plan.path}/${page.id}/`;
