// The plans' pages from a terminal. Never stops anything.
//   node cli.mjs up              start the hub on 25002 (devcontainer/plans) if nothing listens there
//   node cli.mjs pages [dir]     the pages of the plan holding dir (default cwd), its open count ; starts the hub if down
//   node cli.mjs all             the home URL and every plan's counts ; starts the hub if down
//   node cli.mjs check [dir]     the cold-read check of the plan's open cards ; exit 1 when one is flagged
//   node cli.mjs count [dir]     the one line a reply to Kev ends with (URL, open count, open ids)
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { PORT, findPlans, planAt, questionState, checkPlan, pageUrl, statusOf } from './plans.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const PORT_SH = path.resolve(HERE, '../scripts/port.sh');
const LOG = '/tmp/plan-pages.log';
const [verb = 'pages', arg] = process.argv.slice(2);

const listening = () => new Promise((ok) => {
  const s = net.connect(PORT, '127.0.0.1', () => { s.end(); ok(true); });
  s.on('error', () => ok(false));
});

// The hub answers /api/plans with a list ; anything else on the port is someone else's server.
const isHub = () => fetch(`http://127.0.0.1:${PORT}/api/plans`).then((r) => r.json()).then(Array.isArray, () => false);

async function up() {
  if (await listening()) {
    if (await isHub()) { console.log(`  le hub tourne : http://localhost:${PORT}/`); return true; }
    const who = spawnSync('bash', [PORT_SH, 'who', String(PORT)], { encoding: 'utf8' }).stdout.trim();
    console.log(`  ⚠︎ ${PORT} tient un autre serveur que le hub (ancien serveur par plan ?) :\n${who.replace(/^/gm, '    ')}\n  arrêt : wtf port stop ${PORT}, puis relance`);
    return false;
  }
  const got = spawnSync('bash', [PORT_SH, 'get', 'devcontainer/plans'], { encoding: 'utf8' });
  if (got.status !== 0) { console.log(`  ⚠︎ port ${PORT} pris : ${got.stderr.trim()}`); return false; }
  const log = fs.openSync(LOG, 'a');
  spawn('bash', [PORT_SH, 'run', 'devcontainer/plans', '--', 'node', path.join(HERE, 'hub.mjs')],
    { cwd: '/workspace', detached: true, stdio: ['ignore', log, log] }).unref();
  for (let i = 0; i < 50; i++) {
    if (await listening() && await isHub()) { console.log(`  hub lancé en arrière-plan : http://localhost:${PORT}/ (journal : ${LOG})`); return true; }
    await new Promise((r) => setTimeout(r, 100));
  }
  console.log(`  ⚠︎ le hub ne répond pas : voir ${LOG}`);
  return false;
}

function plan() {
  const p = planAt(arg || process.cwd());
  if (!p) { console.error(`pas de pages.json dans ${arg || process.cwd()} ni au-dessus (sous /workspace/plans) — format : .devcontainer/plan-pages/README.md`); process.exit(2); }
  return p;
}

function countLine(p) {
  const out = [];
  for (const page of p.pages) {
    if (page.kind !== 'questions') continue;
    const s = questionState(page);
    out.push(`${pageUrl(p, page)} — ${s.open.length} sans réponse · ${s.answered} répondues sur ${s.total}`
      + s.open.map((c) => '\n  ' + c.id + (c.wait ? ' (attend)' : '')).join(''));
  }
  return out.join('\n');
}

function checkLines(p) {
  const check = checkPlan(p);
  const ids = Object.keys(check);
  return { n: ids.length, text: ids.map((id) => `  ${id} : ${check[id].join(' ; ')}`).join('\n') };
}

if (verb === 'up') {
  process.exit((await up()) ? 0 : 1);
} else if (verb === 'pages') {
  const p = plan();
  console.log(`[1/2] Le hub des pages (${PORT})`);
  await up();
  console.log(`[2/2] Les pages de ${p.path}`);
  for (const page of p.pages) console.log(`  ${pageUrl(p, page)}   ${page.title}${page.kind === 'questions' ? ` → plans/${p.path}/${path.relative(p.dir, page.abs)}/ANSWERS.md` : ''}`);
  const st = !p.pages.some((x) => x.id === 'suivi') && statusOf(p);
  if (st) console.log(`  ${pageUrl(p, { id: 'suivi' })}   Suivi — ${st.done} / ${st.total} · ${st.pct} % (lu dans STATUS.md)`);
  console.log(`  http://localhost:${PORT}/   toutes les pages, et seulement les réponses manquantes`);
  const line = countLine(p);
  if (line) console.log(line);
  const c = checkLines(p);
  if (c.n) console.log(`  ${c.n} carte(s) à revoir : wtf plan cards-check`);
} else if (verb === 'all') {
  console.log(`[1/2] Le hub des pages (${PORT})`);
  await up();
  console.log('[2/2] Les plans');
  for (const p of findPlans()) {
    const qs = p.pages.filter((x) => x.kind === 'questions').map((x) => { const s = questionState(x); return `${s.open.length} sans réponse / ${s.total}`; });
    const c = checkLines(p).n;
    console.log(`  ${p.path.padEnd(34)} ${qs.join(' · ') || p.pages.map((x) => x.kind).join(', ')}${c ? ` · ${c} à revoir` : ''}${p.error ? ' · ' + p.error : ''}`);
  }
  console.log(`  http://localhost:${PORT}/`);
} else if (verb === 'check') {
  const p = plan();
  const c = checkLines(p);
  console.log(c.n ? `${p.path} : ${c.n} carte(s) à revoir (cold read : orchestrate § 3)\n${c.text}` : `${p.path} : cartes OK`);
  process.exit(c.n ? 1 : 0);
} else if (verb === 'count') {
  console.log(countLine(plan()));
} else {
  console.error('usage : cli.mjs up | pages [dir] | all | check [dir] | count [dir]');
  process.exit(2);
}
