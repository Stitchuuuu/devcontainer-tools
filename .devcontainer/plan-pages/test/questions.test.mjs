// A questions page that carries a plan with its own conventions : upper-case ids, Markdown text, framed
// .html attachments, answers that keep vigIA's `details` / `choices`.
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
const { checkCard, answersMarkdown, readPlan } = await import('../plans.mjs');
const { inline, attachments } = await import('../render.mjs');

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-pages-questions-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const write = (rel, body) => { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const json = (rel, o) => write(rel, JSON.stringify(o));
json('p/pages.json', [{ id: 'questions', title: 'Q', kind: 'questions', dir: 'questions', text: 'markdown' }]);
json('p/questions/cards/sAK-home.json', { id: 'sAK-home', title: 'Home', options: [{ id: 'a' }, { id: 'b' }] });
json('p/questions/cards/multi.json', { id: 'multi', title: 'Many', multi: true, options: [{ id: 'a' }, { id: 'b' }] });
json('p/questions/answers/oth.json', { v: 1, id: 'oth', choice: '_other', note: 'mon idée', label: 'Ou autre', answeredAt: 'x', via: 'page' });
json('p/questions/answers/multi.json', { v: 1, id: 'multi', choice: null, choices: ['a', 'b'], note: '', label: 'Many', answeredAt: 'x', via: 'answers.json' });
json('p/questions/answers/sAK-home.json', { v: 1, id: 'sAK-home', choice: 'a', note: 'n', label: 'Home', answeredAt: 'x', via: 'answers.json',
  details: { at: 't', text: 'more please' }, choices: ['a'] });

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });

test('hub : an upper-case id is answered ; details are kept, choices dropped on a single choice ; the page gets the text mode', async () => {
  const port = await freePort();
  const hub = spawn(process.execPath, [path.join(HERE, '..', 'hub.mjs')], { env: { ...process.env, PLANS_ROOT: ROOT, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((ok, ko) => { hub.stdout.once('data', ok); hub.once('exit', () => ko(new Error('hub exited'))); });
    const get = (p, opt) => fetch(`http://127.0.0.1:${port}${p}`, opt);
    const post = (id, b) => get(`/p/questions/api/answers/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    const r = await post('sAK-home', { choice: 'b', note: 'm', label: 'Home' });
    assert.equal(r.status, 200);
    const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'p/questions/answers/sAK-home.json'), 'utf8'));
    assert.equal(file.choice, 'b');
    assert.deepEqual(file.details, { at: 't', text: 'more please' });
    assert.equal('choices' in file, false);
    assert.match(fs.readFileSync(path.join(ROOT, 'p/questions/ANSWERS.md'), 'utf8'), /\*\*multi\*\*.*→ `a`, `b`/);
    assert.equal((await post('bad id', { choice: 'a' })).status, 400);
    const html = await (await get('/p/questions/')).text();
    assert.match(html, /const TEXT = 'markdown'/);
    const mod = await get('/p/questions/_render.js');
    assert.equal(mod.status, 200);
    assert.match(mod.headers.get('content-type'), /javascript/);
  } finally { hub.kill(); }
});

test('inline : Markdown is drawn after escaping, a placeholder stays visible', () => {
  assert.equal(inline('**a** and `b <c>` and *d*'), '<strong>a</strong> and <code>b &lt;c&gt;</code> and <em>d</em>');
  assert.equal(inline('un<br>deux, <nom> <script>x</script>'), 'un<br>deux, &lt;nom&gt; &lt;script&gt;x&lt;/script&gt;');
  assert.match(inline('[x](https://e.org/a?b=1)'), /<a href="https:\/\/e\.org\/a\?b=1" target="_blank"[^>]*>x<\/a>/);
  assert.match(inline('[x](vscode://file/workspace/a.md:3)'), /<a href="vscode:\/\/file\/workspace\/a\.md:3"/);
  assert.match(inline('[x](pictures/a.html)'), /<a href="pictures\/a\.html"/);
  assert.equal(inline('[x](javascript:alert(1))'), '[x](javascript:alert(1))');
});

test('attachments : an .html is framed with its crop, an image shown, the rest linked', () => {
  const html = attachments([
    { src: 'pictures/idle.html#top', caption: 'Idle', crop: { y: 20, h: 470 } },
    { src: 'files/a.png', caption: 'Shot' },
    { src: 'vscode://file/workspace/x.md:3', caption: 'Code' },
  ]);
  assert.match(html, /<iframe sandbox="allow-scripts"[^>]*src="pictures\/idle\.html#top"[^>]*margin-top:-20px/);
  assert.match(html, /height:470px/);
  assert.match(html, /ouvrir dans un onglet/);
  assert.match(html, /<img src="files\/a\.png"/);
  assert.match(html, /<a href="vscode:\/\/file\/workspace\/x\.md:3"/);
});

test('answersMarkdown : a choices array and a details request are printed', () => {
  const md = answersMarkdown(readPlan(path.join(ROOT, 'p'), ROOT).pages[0]);
  assert.match(md, /\*\*multi\*\* — Many → `a`, `b`/);
  assert.match(md, /plus de détail : more please/);
});

test('answersMarkdown : an « Autre » answer reads plainly, with its text', () => {
  const md = answersMarkdown(readPlan(path.join(ROOT, 'p'), ROOT).pages[0]);
  assert.match(md, /\*\*oth\*\* — Ou autre — \*\*Ton choix\*\* : Autre — « mon idée »/);
  assert.doesNotMatch(md, /_other/);
});

test('checkCard : an id the hub would refuse (a dot) is flagged', () => {
  assert.equal(checkCard({ id: '3.1-1', title: 'Une question' }).length, 1);
  assert.deepEqual(checkCard({ id: 'iso-1', title: 'Une question' }), []);
});

test('checkCard : on a Markdown page a Markdown link counts as a link', () => {
  const c = { id: 'x', title: 'Voir la release 0.1', context: 'La [release 0.1](pictures/a.html) de vigIA' };
  assert.equal(checkCard(c).length, 1);
  assert.deepEqual(checkCard(c, inline), []);
});
