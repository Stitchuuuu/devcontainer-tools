// File links of a card : one rule (editorLink) turns a workspace path, or an old vscode://file/workspace/ link, into
// the link the editor opens ; a « chemin » / « lien » pair beside it copies either, whatever the link form.
//   node --test .devcontainer/plan-pages/test/links.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';

delete process.env.PLANS_ROOT;
delete process.env.PORT;
const { editorLink, inline, attachments, copyClick } = await import('../render.mjs');

const REMOTE = { form: 'remote', authority: 'dev-container+ab12', root: '/workspace', host: '/Volumes/Data/dev/tools' };
const HOST = { ...REMOTE, form: 'host' };
const FILE = { form: 'file', root: '/workspace' };

// The case table is vigIA's (packages/vigia/tests/files/link-cases.json), copied byte for byte : the hub works without
// vigIA, and when vigIA is there the copy must not drift.
const fsTable = await import('node:fs');
const TABLE_FILE = new URL('./link-cases.json', import.meta.url);
const TABLE = JSON.parse(fsTable.readFileSync(TABLE_FILE, 'utf8'));
const VIGIA_TABLE = '/workspace/packages/vigia/tests/files/link-cases.json';

test('editorLink : every case of the shared table, its path, line and link', () => {
  assert.ok(TABLE.cases.length >= 20, 'the table is read');
  for (const one of TABLE.cases) {
    const found = editorLink(one.src, TABLE.bases[one.base]);
    if (one.link === null) assert.equal(found, null, one.src);
    else assert.deepEqual(found, { path: one.path, line: one.line, link: one.link }, `${one.src} (${one.base})`);
  }
});

test('the case table is the byte copy of vigIA’s', (t) => {
  if (!fsTable.existsSync(VIGIA_TABLE)) { t.skip(`${VIGIA_TABLE} absent : no vigIA to compare with`); return; }
  assert.equal(fsTable.readFileSync(TABLE_FILE, 'utf8'), fsTable.readFileSync(VIGIA_TABLE, 'utf8'), 'copy vigIA’s link-cases.json here');
});

test('a remote link with no line still ends :1 — VS Code reads a remote path without :<line> as a folder', () => {
  const link = editorLink('ws:plans/vigia/release-0-1/HOST-CHECKS.md', REMOTE).link;
  assert.match(link, /\/HOST-CHECKS\.md:1$/);
  assert.equal(editorLink('x.code-workspace', REMOTE).link, 'vscode://vscode-remote/dev-container+ab12/workspace');
});

test('inline : an old vscode://file/workspace/ link is rewritten and gets its copy buttons ; others untouched', () => {
  const html = inline('voir [le rapport](vscode://file/workspace/plans/a/r.md:12) et [x](https://e.org/)', REMOTE);
  assert.match(html, /<a href="vscode:\/\/vscode-remote\/dev-container\+ab12\/workspace\/plans\/a\/r\.md:12" target="_blank"[^>]*>le rapport<\/a>/);
  assert.match(html, /<button type="button" class="cp" data-copy="\/workspace\/plans\/a\/r\.md:12">chemin<\/button>/);
  assert.match(html, /<button type="button" class="cp" data-copy="vscode:\/\/vscode-remote\/dev-container\+ab12\/workspace\/plans\/a\/r\.md:12">lien<\/button>/);
  assert.equal((html.match(/class="cp"/g) || []).length, 2);
  assert.doesNotMatch(html, /vscode:\/\/file\/workspace/);
  assert.match(html, /<a href="https:\/\/e\.org\/"[^>]*>x<\/a>$/);
  assert.equal(inline('[x](vscode://file/workspace/a.md:3)'), inline('[x](vscode://file/workspace/a.md:3)', null));
  assert.doesNotMatch(inline('[x](vscode://file/workspace/a.md:3)'), /class="cp"/);
});

test('inline : a ws: link in card text is a workspace file (the form the card tool writes) ; without a base it stays text', () => {
  const html = inline('[r](ws:plans/a/reports/r.md)', REMOTE);
  assert.match(html, /<a href="vscode:\/\/vscode-remote\/dev-container\+ab12\/workspace\/plans\/a\/reports\/r\.md:1"[^>]*>r<\/a>/);
  assert.equal((html.match(/class="cp"/g) || []).length, 2);
  assert.equal(inline('[r](ws:plans/a/r.md)'), '[r](ws:plans/a/r.md)');
});

test('attachments : a file / link attachment is linked through editorLink with two copy buttons, an image gets none', () => {
  const html = attachments([
    { kind: 'file', src: 'plans/a/STATUS.md:3', caption: 'Statut' },
    { kind: 'link', src: 'vscode://file/workspace/plans/a/old.md', caption: 'Old' },
    { kind: 'link', src: 'https://e.org/x', caption: 'Web' },
    { src: 'files/a.png', caption: 'Shot' },
  ], REMOTE);
  assert.match(html, /<a href="vscode:\/\/vscode-remote\/dev-container\+ab12\/workspace\/plans\/a\/STATUS\.md:3" target="_blank"[^>]*>Statut<\/a>/);
  assert.match(html, /data-copy="\/workspace\/plans\/a\/STATUS\.md:3">chemin/);
  assert.match(html, /workspace\/plans\/a\/old\.md:1"[^>]*>Old<\/a>/);
  assert.match(html, /<a href="https:\/\/e\.org\/x"[^>]*>Web<\/a><\/figcaption><\/figure><figure class="tile k-image">/);
  assert.equal((html.match(/class="cp"/g) || []).length, 4);
  assert.doesNotMatch(html, /vscode:\/\/file\/workspace/);
});

// A button and its parent, as little DOM as copyClick needs.
function fakeButton(text) {
  const added = [];
  const parent = { appendChild: (n) => added.push(n) };
  const btn = { textContent: 'lien', parentNode: parent, getAttribute: (k) => (k === 'data-copy' ? text : null),
    closest: (sel) => (sel === 'button.cp' ? btn : null) };
  return { btn, added };
}

test('copyClick : the clipboard gets the text and the button says « copié » for 1.5 s', async () => {
  const { btn } = fakeButton('vscode://x');
  const got = [];
  const timers = [];
  const handled = copyClick({ target: btn, preventDefault() {} }, { clipboard: { writeText: async (t) => { got.push(t); } } }, { createElement: () => ({}) },
    (fn, ms) => timers.push([fn, ms]));
  assert.equal(await handled, true);
  assert.deepEqual(got, ['vscode://x']);
  assert.equal(btn.textContent, 'copié');
  assert.equal(timers[0][1], 1500);
  timers[0][0]();
  assert.equal(btn.textContent, 'lien');
});

test('copyClick : no clipboard (plain http on a phone) shows a selected read-only field, the copy is never lost', async () => {
  const { btn, added } = fakeButton('/workspace/a.md:3');
  const field = { selected: false, select() { this.selected = true; } };
  const handled = await copyClick({ target: btn, preventDefault() {} }, {}, { createElement: () => field }, () => {});
  assert.equal(handled, true);
  assert.equal(added[0], field);
  assert.equal(field.value, '/workspace/a.md:3');
  assert.equal(field.readOnly, true);
  assert.equal(field.selected, true);
});

test('copyClick : a click elsewhere is left alone', async () => {
  assert.equal(await copyClick({ target: { closest: () => null } }, {}, {}, () => {}), false);
});

const { editorBase, rebuildAuthority } = await import('../editor.mjs');
const fs = await import('node:fs');
const os = await import('node:os');
const path = await import('node:path');

test('editorBase : the extension file first, else rebuilt from the host path, else the plain form', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-pages-editor-'));
  try {
    const env = { HOST_WORKSPACE_PATH: '/Volumes/Data/dev/tools' };
    const built = rebuildAuthority(env);
    assert.match(built, /^dev-container\+[0-9a-f]+$/);
    const payload = JSON.parse(Buffer.from(built.slice('dev-container+'.length), 'hex').toString());
    assert.deepEqual(Object.keys(payload), ['hostPath', 'localDocker', 'settings', 'configFile']);
    assert.equal(payload.configFile.fsPath, '/Volumes/Data/dev/tools/.devcontainer/devcontainer.json');
    assert.equal(editorBase(root, env).form, 'file', 'unset = auto : the plain form outside a dev container');
    assert.equal(editorBase(root, {}).form, 'file', 'unset, no host path : the plain form');
    assert.equal(editorBase(root, { ...env, PLAN_PAGES_LINKS: 'auto' }).form, 'file', 'auto outside a dev container');
    fs.mkdirSync(path.join(root, '.devcontainer'), { recursive: true });
    fs.writeFileSync(path.join(root, '.devcontainer/devcontainer.json'), '{}');
    assert.equal(editorBase(root, { ...env, PLAN_PAGES_LINKS: 'auto' }).form, 'remote', 'auto in a dev container : the proved remote link');
    assert.equal(editorBase(root, env).form, 'remote', 'unset = auto : the dev container window');
    assert.equal(editorBase(root, { ...env, PLAN_PAGES_LINKS: 'file' }).form, 'file', 'a hub started with file keeps it');
    assert.deepEqual(editorBase(root, { ...env, PLAN_PAGES_LINKS: 'remote' }), { form: 'remote', root: '/workspace', source: 'env', authority: built, host: env.HOST_WORKSPACE_PATH });
    fs.mkdirSync(path.join(root, '.devcontainer/tmp/notify'), { recursive: true });
    fs.writeFileSync(path.join(root, '.devcontainer/tmp/notify/.authority'), 'dev-container+abc123\n');
    assert.equal(editorBase(root, env).authority, 'dev-container+abc123');
    assert.equal(editorBase(root, env).source, 'file');
    assert.equal(editorBase(root, { ...env, PLAN_PAGES_LINKS: 'host' }).form, 'host');
    fs.rmSync(path.join(root, '.devcontainer'), { recursive: true });
    assert.deepEqual(editorBase(root, {}), { form: 'file', root: '/workspace', source: 'none' });
    assert.equal(editorBase(root, { PLAN_PAGES_LINKS: 'remote' }).form, 'file');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('hub : the cards page carries the link base, URL-encoded, in place of {{EDITOR}}', async () => {
  const { spawn } = await import('node:child_process');
  const net = await import('node:net');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-pages-links-'));
  fs.mkdirSync(path.join(root, 'p/questions/cards'), { recursive: true });
  fs.writeFileSync(path.join(root, 'p/pages.json'), JSON.stringify([{ id: 'questions', title: 'Q', kind: 'questions', dir: 'questions' }]));
  const port = await new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const hub = spawn(process.execPath, [new URL('../hub.mjs', import.meta.url).pathname],
    { env: { ...process.env, PLANS_ROOT: root, PORT: String(port), HOST_WORKSPACE_PATH: '/Volumes/Data/dev/tools', PLAN_PAGES_LINKS: 'host' }, stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((ok, ko) => { hub.stdout.once('data', ok); hub.once('exit', () => ko(new Error('hub exited'))); });
    const html = await (await fetch(`http://127.0.0.1:${port}/p/questions/`)).text();
    assert.doesNotMatch(html, /\{\{EDITOR\}\}/);
    const base = JSON.parse(decodeURIComponent(/decodeURIComponent\('([^']*)'\)/.exec(html)[1]));
    assert.equal(base.form, 'host');
    assert.equal(base.host, '/Volumes/Data/dev/tools');
    assert.equal(base.root, '/workspace');
  } finally { hub.kill(); fs.rmSync(root, { recursive: true, force: true }); }
});
