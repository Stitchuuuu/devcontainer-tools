// The plans' pages hub : one port (25002, devcontainer/plans) for every plan that has a pages.json.
//   /                                  home : every plan, its open count, its check ; the missing answers
//   /api/plans                         the home's data
//   /<plan-path>/<page>/               a page of a plan (questions : the cards page ; static : files ;
//                                      proxy : the plan's own server, prefix stripped)
//   /<plan-path>/<page>/_render.js     the cards page's drawing functions (render.mjs)
//   /<plan-path>/<page>/api/cards      questions : the cards (one JSON file each in <dir>/cards)
//   /<plan-path>/<page>/api/answers    GET all · POST /api/answers/<id> one ; <dir>/answers/<id>.json,
//                                      <dir>/ANSWERS.md regenerated (same shapes as review/serve.mjs)
//   /<plan-path>/suivi/                built in : the plan's progress from its STATUS.md (rows, %, salvos, H) ;
//                                      its data at suivi/api/status. A pages.json page named suivi wins.
// Started at boot (hooks/post-start.d/72-plan-pages.sh) and by `wtf plan pages` when down.
//   PORT=25002 node .devcontainer/plan-pages/hub.mjs        (PLANS_ROOT : default /workspace/plans)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { editorBase } from './editor.mjs';
import { PORT, PLANS_ROOT, findPlans, readJsonDir, cardsDir, answersDir, questionState, checkPlan, statusOf, answersMarkdown, CARD_ID } from './plans.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
// The base of a file link on the cards page (which window opens, see editor.mjs), read once at start.
const EDITOR = editorBase(path.resolve(HERE, '../..'));
const PORT_SH = path.resolve(HERE, '../scripts/port.sh');
const PROXY_SLOTS = ['plans-proxy-1', 'plans-proxy-2', 'plans-proxy-3', 'plans-proxy-4'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.diff': 'text/plain; charset=utf-8', '.patch': 'text/plain; charset=utf-8', '.log': 'text/plain; charset=utf-8' };
// The plan's own files a card may show in place (its ws: attachments inside the plan) : text only.
const PLAN_TEXT = /\.(diff|patch|txt|json|md|log)$/i;
const ID = CARD_ID;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let cache = { at: 0, plans: [] };
const plans = () => {
  const now = Date.now();
  if (now - cache.at > 2000) cache = { at: now, plans: findPlans() };
  return cache.plans;
};

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function sendFile(res, root, rel) {
  const file = path.join(root, rel.endsWith('/') || rel === '' ? rel + 'index.html' : rel);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'not found', 'text/plain');
  send(res, 200, fs.readFileSync(file), TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
}

const writeMd = (page) => fs.writeFileSync(path.join(page.abs, 'ANSWERS.md'), answersMarkdown(page));

function postAnswer(req, res, page, id) {
  if (!ID.test(id)) return send(res, 400, { error: 'bad id' });
  if (!(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'json only' });
  let body = '';
  let big = false;
  req.on('data', (c) => { body += c; if (body.length > 20000 && !big) { big = true; send(res, 413, { error: 'too large' }); req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    let b;
    try { b = JSON.parse(body); } catch { return send(res, 400, { error: 'bad json' }); }
    const a = { v: 1, id, choice: typeof b.choice === 'string' && b.choice ? b.choice : null,
      note: typeof b.note === 'string' ? b.note.trim() : '', label: typeof b.label === 'string' ? b.label : '',
      answeredAt: new Date().toISOString(), via: 'page' };
    const dir = answersDir(page);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, id + '.json');
    // vigIA keeps a details request in the same file : a new answer does not lose it.
    let old = null;
    try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* no answer yet */ }
    if (old && old.details) a.details = old.details;
    if (a.choice === null && a.note === '') fs.rmSync(file, { force: true });
    else fs.writeFileSync(file, JSON.stringify(a, null, 2) + '\n');
    writeMd(page);
    send(res, 200, a);
  });
}

function questions(req, res, plan, page, rest) {
  if (rest === 'api/cards' && req.method === 'GET') return send(res, 200, readJsonDir(cardsDir(page)));
  if (rest === 'api/answers' && req.method === 'GET') return send(res, 200, readJsonDir(answersDir(page)));
  const m = /^api\/answers\/([^/]+)$/.exec(rest);
  if (m && req.method === 'POST') return postAnswer(req, res, page, m[1]);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' });
  if (rest === '' || rest === 'index.html') {
    const title = `${plan.path} — ${page.title}`;
    return send(res, 200, fs.readFileSync(path.join(HERE, 'cards.html'), 'utf8').replaceAll('{{TITLE}}', esc(title))
      .replaceAll('{{TEXT}}', page.text === 'markdown' ? 'markdown' : 'html').replaceAll('{{EDITOR}}', encodeURIComponent(JSON.stringify(EDITOR)))
      .replaceAll('{{PLANWS}}', encodeURIComponent(path.relative(EDITOR.root || '/workspace', plan.dir))), TYPES['.html']);
  }
  // A text file of the plan's folder (a report, a diff…), never one outside it : a card's ws: attachment read in place.
  if (rest.startsWith('_plan/')) {
    const rel = rest.slice('_plan/'.length);
    if (!PLAN_TEXT.test(rel)) return send(res, 404, 'not a text file', 'text/plain');
    return sendFile(res, path.resolve(plan.dir), rel);
  }
  if (rest === '_render.js') return send(res, 200, fs.readFileSync(path.join(HERE, 'render.mjs')), TYPES['.js']);
  sendFile(res, page.abs, rest);
}

// proxy : the plan's own server, started on first use on a free plans-proxy-N slot (port.sh run :
// lease, PORT exported), cwd = the plan folder ; it lives as long as the hub.
const proxies = {};
const children = [];
const listening = (port) => new Promise((ok) => {
  const s = net.connect(port, '127.0.0.1', () => { s.end(); ok(true); });
  s.on('error', () => ok(false));
});
async function proxyPort(plan, page) {
  const key = plan.path + '/' + page.id;
  if (proxies[key]) return proxies[key];
  proxies[key] = (async () => {
    for (const slot of PROXY_SLOTS) {
      const got = await new Promise((ok) => {
        const p = spawn('bash', [PORT_SH, 'get', 'devcontainer/' + slot]);
        let out = '';
        p.stdout.on('data', (d) => { out += d; });
        p.on('close', (code) => ok(code === 0 ? Number(out.trim()) : 0));
      });
      if (!got) continue;
      const child = spawn('bash', [PORT_SH, 'run', 'devcontainer/' + slot, '--', 'sh', '-c', page.cmd],
        { cwd: plan.dir, stdio: ['ignore', 'inherit', 'inherit'], detached: true });
      children.push(child);
      child.on('exit', () => { delete proxies[key]; });
      for (let i = 0; i < 100; i++) {
        if (await listening(got)) return got;
        if (child.exitCode !== null) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      stopChild(child);
      throw new Error(`« ${page.cmd} » n'écoute pas sur ${got}`);
    }
    throw new Error('plus de port libre pour un proxy (devcontainer/plans-proxy-1…4)');
  })();
  proxies[key].catch(() => { delete proxies[key]; });
  return proxies[key];
}
// Its own process group : port.sh run's bash and the plan's server under it go together.
const stopChild = (c) => { try { process.kill(-c.pid, 'SIGTERM'); } catch { /* already gone */ } };
// A crash too (exit runs after an uncaught throw) ; a SIGKILL leaves them, their lease names the dead hub.
process.on('exit', () => { for (const c of children) stopChild(c); });
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));

async function proxy(req, res, plan, page, rest, search) {
  // rest stays URL-encoded here : the plan's server decodes it.
  let port;
  try { port = await proxyPort(plan, page); } catch (e) { return send(res, 502, e.message, 'text/plain; charset=utf-8'); }
  const up = http.request({ host: '127.0.0.1', port, method: req.method, path: '/' + rest + search,
    headers: { ...req.headers, host: `127.0.0.1:${port}`, 'x-forwarded-prefix': `/${plan.path}/${page.id}` } }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.on('aborted', () => res.destroy());
    r.pipe(res);
  });
  up.on('error', (e) => (res.headersSent ? res.destroy() : send(res, 502, e.message, 'text/plain; charset=utf-8')));
  req.pipe(up);
}

function suivi(req, res, plan, rest) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' });
  if (rest === 'api/status') {
    const st = statusOf(plan);
    return send(res, 200, { path: plan.path, questions: plan.pages.filter((x) => x.kind === 'questions').map((x) => `/${plan.path}/${x.id}/`), status: st });
  }
  if (rest === '' || rest === 'index.html') {
    return send(res, 200, fs.readFileSync(path.join(HERE, 'suivi.html'), 'utf8').replaceAll('{{TITLE}}', esc(`${plan.path} — Suivi`)), TYPES['.html']);
  }
  send(res, 404, 'not found', 'text/plain');
}

function home() {
  return plans().map((plan) => {
    const check = checkPlan(plan);
    const st = statusOf(plan);
    const progress = st && { done: st.done, total: st.total, pct: st.pct, unit: st.delivered?.unit || '', url: `/${plan.path}/suivi/`,
      h: st.h && { state: st.h.state, brief: st.h.brief } };
    return { path: plan.path, error: plan.error, check, progress,
      pages: plan.pages.map((page) => {
        const out = { id: page.id, title: page.title, kind: page.kind, url: `/${plan.path}/${page.id}/` };
        if (page.kind === 'questions') {
          const s = questionState(page);
          return { ...out, total: s.total, answered: s.answered, open: s.open };
        }
        return out;
      }) };
  });
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, 'bad url', 'text/plain'); }
  if (p === '/api/plans') return send(res, 200, home());
  if (p === '/' || p === '/index.html') return send(res, 200, fs.readFileSync(path.join(HERE, 'home.html')), TYPES['.html']);
  // The longest plan path that prefixes the URL, then the page id.
  let plan = null;
  for (const pl of plans()) if (p.startsWith('/' + pl.path + '/') && (!plan || pl.path.length > plan.path.length)) plan = pl;
  if (!plan) return send(res, 404, 'pas de plan ici', 'text/plain; charset=utf-8');
  const after = p.slice(plan.path.length + 2);
  const slash = after.indexOf('/');
  const id = slash < 0 ? after : after.slice(0, slash);
  const page = plan.pages.find((x) => x.id === id);
  if (!page && id === 'suivi') {
    if (slash < 0) { res.writeHead(301, { location: `/${plan.path.split('/').map(encodeURIComponent).join('/')}/suivi/` + url.search }); return res.end(); }
    return suivi(req, res, plan, after.slice(slash + 1));
  }
  if (!page) return send(res, 404, `pas de page « ${id} » dans ${plan.path}`, 'text/plain; charset=utf-8');
  if (slash < 0) { res.writeHead(301, { location: `/${plan.path.split('/').map(encodeURIComponent).join('/')}/${encodeURIComponent(id)}/` + url.search }); return res.end(); }
  const rest = after.slice(slash + 1);
  if (page.kind === 'proxy') return proxy(req, res, plan, page, url.pathname.split('/').slice(plan.path.split('/').length + 2).join('/'), url.search);
  if (!page.abs) return send(res, 500, `page « ${id} » sans dir`, 'text/plain; charset=utf-8');
  if (page.kind === 'questions') return questions(req, res, plan, page, rest);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'method' });
  sendFile(res, page.abs, rest);
}).listen(PORT, '127.0.0.1', () => console.log(`plans' pages (${PLANS_ROOT}) on http://localhost:${PORT}/ ; file links : ${EDITOR.form} (authority from ${EDITOR.source})`));
