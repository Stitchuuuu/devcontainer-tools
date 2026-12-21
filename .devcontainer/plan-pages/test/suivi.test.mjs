// The Suivi page : STATUS.md parsed into rows / % / salvos / H, served by the hub at /<plan-path>/suivi/.
//   node --test .devcontainer/plan-pages/test/*.test.mjs
// The hub runs on a free port against a fixture PLANS_ROOT : the live plans and 25002 are never touched.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';

delete process.env.PLANS_ROOT;
delete process.env.PORT;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const { parseStatus, statusOf, readPlan } = await import('../plans.mjs');

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-pages-suivi-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const write = (rel, body) => { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const json = (rel, o) => write(rel, JSON.stringify(o));

const STATUS = `# Status — x

| Lane | Brief | Wave | Restart ? | Model | Status | Prompt |
|---|---|---|---|---|---|---|
| 1 | volume — mode \`rw\\|ro\\|off\`, the boot step | 1 | no | A (fable-5.2) | ✅ patches, cards l1-1…4 | [lane-1.md](x) |
| S1 | **salvo 1 — Kev answers** | — | — | — | ✅ 2 / 3 answered | — |
| 7 | image-sources — sandbox | 2 | no | B (opus-5.5) | 🚧 | — |
| **H** | **Kev : release + recreate** | — | **yes** | Kev | 📋 | [HOST-CHECKS.md](HOST-CHECKS.md) |
| 10 | move | 3 | no | B (opus-5.5) | ⚠️ waits on H | — |

## Legend

| Lane | Status |
|---|---|
| z | ✅ |

## Progress

- **Delivered** : 3 / 12 lanes
- **Next focus** : wave 2 running ; then [H](x).
`;

const PAGES = [{ id: 'questions', title: 'Q', kind: 'questions', dir: 'questions' }];
json('a/b/pages.json', PAGES);
write('a/b/STATUS.md', STATUS);
json('a/b/questions/cards/c1.json', { id: 'c1', salvo: 1, title: 't', options: [{ id: 'ok' }] });
json('a/b/questions/cards/c2.json', { id: 'c2', salvo: 1, title: 't', options: [{ id: 'ok' }] });
json('a/b/questions/cards/c3.json', { id: 'c3', salvo: 2, title: 't', options: [{ id: 'ok' }], done: 'applied' });
json('a/b/questions/cards/n1.json', { id: 'n1', now: true, title: 't', options: [{ id: 'ok' }] });
json('a/b/questions/answers/c1.json', { id: 'c1', choice: 'ok' });
// No Delivered line : ✅ rows / rows. Columns of another plan's shape (no Wave, Session).
json('c/pages.json', PAGES);
write('c/STATUS.md', '| Session | Brief | Model | Status | Prompt |\n|---|---|---|---|---|\n| 0 | collector | B | ✅ | — |\n| 1 | measure | B | ✅ done | — |\n| 2a | colima | B | 📋 | — |\n');
json('d/pages.json', PAGES);

test('parseStatus : rows, escaped pipes, bold ids, the first Status table only', () => {
  const s = parseStatus(STATUS);
  assert.deepEqual(s.rows.map((r) => r.id), ['1', 'S1', '7', 'H', '10']);
  assert.equal(s.rows[0].brief, 'volume — mode `rw|ro|off`, the boot step');
  assert.equal(s.rows[0].wave, '1');
  assert.equal(s.rows[0].model, 'A (fable-5.2)');
  assert.equal(s.rows[0].status, 'patches, cards l1-1…4');
  assert.deepEqual(s.rows.map((r) => r.state), ['✅', '✅', '🚧', '📋', '⚠️']);
  assert.equal(s.rows[4].status, 'waits on H');
});

test('parseStatus : an « En bref » column is the row\'s inShort, read by name ; none is an empty inShort', () => {
  const s = parseStatus('| Session | En bref | Brief | Status |\n|---|---|---|---|\n| 1 | La page **montre** le plan. | page — x | ✅ |\n| 2 |  | core | 📋 |\n');
  assert.deepEqual(s.rows.map((r) => [r.id, r.inShort, r.brief]), [['1', 'La page montre le plan.', 'page — x'], ['2', '', 'core']]);
  assert.equal(parseStatus('| Session | In short | Status |\n|---|---|---|\n| 1 | Shows it. | ✅ |\n').rows[0].inShort, 'Shows it.');
  assert.equal(parseStatus(STATUS).rows[0].inShort, '');
});

test('parseStatus : the Delivered counter wins over the ✅ count, H row, next focus', () => {
  const s = parseStatus(STATUS);
  assert.deepEqual([s.done, s.total, s.pct, s.delivered.unit], [3, 12, 25, 'lanes']);
  assert.equal(s.h.brief, 'Kev : release + recreate');
  assert.equal(s.h.restart, 'yes');
  assert.equal(s.next, 'wave 2 running ; then H.');
});

test('statusOf : without a Delivered line, ✅ rows / rows ; salvos from the cards', () => {
  const c = statusOf(readPlan(path.join(ROOT, 'c'), ROOT));
  assert.deepEqual([c.done, c.total, c.pct, c.delivered], [2, 3, 67, null]);
  assert.equal(c.rows[2].id, '2a');
  assert.equal(c.h, null);
  const b = statusOf(readPlan(path.join(ROOT, 'a/b'), ROOT));
  assert.deepEqual(b.salvos.map((s) => [s.salvo, s.answered, s.total]), [[1, 1, 2], [2, 1, 1], [null, 0, 1]]);
  assert.equal(statusOf(readPlan(path.join(ROOT, 'd'), ROOT)), null);
});

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

test('hub : /<plan>/suivi/ page and data, home progress, 404s unchanged', async () => {
  const port = await freePort();
  const hub = spawn(process.execPath, [path.join(HERE, '..', 'hub.mjs')], { env: { ...process.env, PLANS_ROOT: ROOT, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((ok, ko) => { hub.stdout.once('data', ok); hub.once('exit', () => ko(new Error('hub exited'))); });
    const get = (p, opt) => fetch(`http://127.0.0.1:${port}${p}`, opt);
    const page = await get('/a/b/suivi/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<title>a\/b — Suivi<\/title>/);
    const redirect = await get('/a/b/suivi', { redirect: 'manual' });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), '/a/b/suivi/');
    const data = await (await get('/a/b/suivi/api/status')).json();
    assert.equal(data.status.pct, 25);
    assert.deepEqual(data.questions, ['/a/b/questions/']);
    assert.equal((await (await get('/d/suivi/api/status')).json()).status, null);
    const home = await (await get('/api/plans')).json();
    const byPath = {};
    for (const p of home) byPath[p.path] = p.progress;
    assert.deepEqual(byPath['a/b'], { done: 3, total: 12, pct: 25, unit: 'lanes', url: '/a/b/suivi/', h: { state: '📋', brief: 'Kev : release + recreate' } });
    assert.equal(byPath.c.pct, 67);
    assert.equal(byPath.d, null);
    assert.equal((await get('/a/b/nope/')).status, 404);
    assert.equal((await get('/a/b/questions/')).status, 200);
    assert.equal((await get('/a/b/suivi/api/status', { method: 'POST' })).status, 405);
  } finally { hub.kill(); }
});
