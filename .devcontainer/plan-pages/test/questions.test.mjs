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
const { inline, attachments, textHref, tileKind, textLines } = await import('../render.mjs');

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-pages-questions-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const write = (rel, body) => { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); };
const json = (rel, o) => write(rel, JSON.stringify(o));
write('p/reports/r.md', '# Report\n');
write('p/reports/secret.sh', 'echo no\n');
write('outside.md', 'no\n');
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

test('hub : a text file of the plan is served under _plan/ for a card to show it ; never a non-text file, never one outside the plan', async () => {
  const port = await freePort();
  const hub = spawn(process.execPath, [path.join(HERE, '..', 'hub.mjs')], { env: { ...process.env, PLANS_ROOT: ROOT, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((ok, ko) => { hub.stdout.once('data', ok); hub.once('exit', () => ko(new Error('hub exited'))); });
    const get = (p) => fetch(`http://127.0.0.1:${port}${p}`);
    const r = await get('/p/questions/_plan/reports/r.md');
    assert.equal(r.status, 200);
    assert.equal(await r.text(), '# Report\n');
    assert.match(r.headers.get('content-type'), /text\/plain/);
    assert.equal((await get('/p/questions/_plan/reports/secret.sh')).status, 404, 'not a text file');
    assert.equal((await get('/p/questions/_plan/%2E%2E/outside.md')).status, 404, 'outside the plan');
    assert.match(await (await get('/p/questions/')).text(), /const PLANWS = .*decodeURIComponent\('[^{']+'\)/, 'the page knows the plan folder');
  } finally { hub.kill(); }
});

test('attachments : one tile per file with its kind ; a text of the plan or beside the questions is read in place, a diff coloured', () => {
  const editor = { form: 'file', root: '/workspace' };
  assert.equal(textHref({ src: 'files/pxc/written-local.diff' }), 'files/pxc/written-local.diff');
  assert.equal(textHref({ kind: 'file', src: 'ws:plans/v/r/reports/session-X.md' }, editor, 'plans/v/r'), '_plan/reports/session-X.md');
  assert.equal(textHref({ kind: 'file', src: 'ws:docs/a.md' }, editor, 'plans/v/r'), null, 'outside the plan : a link');
  assert.equal(textHref({ src: 'https://x.y/a.md' }), null);
  assert.equal(textHref({ src: 'files/a.png' }), null);
  for (const src of ['a.txt', 'a.json', 'a.log', 'a.md#top']) assert.ok(textHref({ src }), src);
  const html = attachments([
    { src: 'files/a.png', caption: 'Shot' },
    { src: 'files/b.html', caption: 'Page' },
    { src: 'files/c.diff', caption: 'Diff' },
    { src: 'files/d.txt', caption: 'Text' },
    { kind: 'file', src: 'ws:plans/v/r/reports/e.md', caption: 'Report' },
    { kind: 'file', src: 'ws:docs/f.md', caption: 'Elsewhere' },
  ], editor, 'plans/v/r');
  assert.deepEqual([...html.matchAll(/<b class="kind">([^<]+)<\/b>/g)].map((m) => m[1]), ['Image', 'Page', 'Diff', 'Texte', 'Rapport', 'Lien']);
  assert.match(html, /^<div class="att tiles">/);
  assert.match(html, /<figure class="tile k-page wide frame-box">/, 'a page across the grid');
  assert.match(html, /<button type="button" class="thumb" data-text="files\/c\.diff"/);
  assert.match(html, /data-text="_plan\/reports\/e\.md"/);
  assert.equal([...html.matchAll(/class="thumb"/g)].length, 3, 'the file elsewhere has no preview');
  assert.match(html, /<span class="cps">/, 'a workspace file keeps chemin · lien');
  assert.equal(tileKind({ src: 'x.log' }, 'x.log'), 'text');
  assert.equal(textLines('diff --git a b\n--- a\n+++ b\n@@ -1 +1 @@\n-old <x>\n+new\n same\n', 99),
    '<span class="">diff --git a b</span>\n<span class="">--- a</span>\n<span class="">+++ b</span>\n<span class="hunk">@@ -1 +1 @@</span>\n'
    + '<span class="del">-old &lt;x&gt;</span>\n<span class="add">+new</span>\n<span class=""> same</span>');
  assert.equal(textLines(Array.from({ length: 60 }, (_, i) => i).join('\n'), 40).split('\n').length, 40);
});
