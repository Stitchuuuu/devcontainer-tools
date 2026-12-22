// What the cards page draws, as pure functions : loaded by cards.html (served at <page>/_render.js) and by the tests.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ESCAPES[c]);

// How a file of the workspace opens : the opener table, the same as vigIA's (packages/vigia/src/files/openers.mjs) and
// held to the same cases (test/link-cases.json, a byte copy of vigIA's). Here, not in editor.mjs : the page loads this
// file as it is, and editor.mjs (Node) imports it. VS Code reads a `vscode://vscode-remote/<authority><path>` link as a
// file only when the path ends in `:<line>` — without it, a folder, loaded in the last active window, which reloads
// (app.ts getWindowOpenableFromProtocolUrl) : the container's link always carries its line, and what VS Code cannot
// read back as a plain file (a `.code-workspace`, a folder, a `:<number>` in the name) gets the root's own folder.
const isPlainFile = (rel) => !rel.endsWith('/') && !rel.endsWith('.code-workspace')
  && rel.split(':').slice(1).every((seg) => Number.isNaN(Number(seg)));
const escaped = (rel) => encodeURI(rel).replace(/[?#]/g, (mark) => encodeURIComponent(mark));
export const OPENERS = [
  { id: 'vscode-container', setting: 'remote', lands: 'window-on-root',
    label: 'the window open on the root (VS Code: path ends :line → a file)',
    link: ({ rel, line }, { authority, root }) => (isPlainFile(rel)
      ? `vscode://vscode-remote/${authority}${root}/${escaped(rel)}:${line || 1}` : `vscode://vscode-remote/${authority}${root}`) },
  { id: 'vscode-host', setting: 'host', lands: 'local-window', label: 'a local window on the host path',
    link: ({ rel, line }, { host }) => `vscode://file${host.replace(/\/+$/, '')}/${encodeURI(rel)}${line ? ':' + line : ''}` },
  { id: 'plain', setting: 'file', lands: 'unknown', label: 'the plain path, wherever the editor opens it',
    link: ({ rel, line }, { root }) => `vscode://file${root}/${encodeURI(rel)}${line ? ':' + line : ''}` },
];
// The opener a form names ; the plain one for anything else, and for a form its base cannot build.
export function openerOf(form, base = {}) {
  const one = OPENERS.find((o) => o.setting === form);
  if (!one || (form === 'remote' && !base.authority) || (form === 'host' && !base.host)) return OPENERS[2];
  return one;
}

// A file of the workspace named by a card : `plans/x.md:3`, `ws:plans/x.md`, `/workspace/plans/x.md#L3-L9` or an old
// `vscode://file/workspace/plans/x.md:3` link. editorLink gives the path as the container knows it, the line and the
// link its opener builds ; base is the page's { form, authority?, root, host? } (editor.mjs). null : not a workspace file.
const safeDecode = (s) => { try { return decodeURI(s); } catch { return s; } };
export function editorLink(src, base) {
  const b = base || { form: 'file', root: '/workspace' };
  const root = b.root || '/workspace';
  let s = String(src ?? '').trim();
  const prefix = ['vscode://file/workspace/', '/workspace/', `${root}/`].find((p) => s.startsWith(p));
  if (prefix !== undefined) s = s.slice(prefix.length);
  else if (/^ws:/.test(s)) s = s.slice(3).replace(/^\/?(workspace\/)?/, '');
  else if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[./#]/.test(s)) return null;
  const m = /^(.*?)(?::(\d+)|#L(\d+)\S*)?$/.exec(s);
  const rel = safeDecode(m[1]);
  if (!rel || rel.split('/').includes('..')) return null;
  const line = Number(m[2] || m[3]) || 0;
  return { path: `${root}/${rel}`, line, link: openerOf(b.form, b).link({ rel, line }, { ...b, root }) };
}

// The two small buttons after a file link : the path (what Cmd+P takes) and the link. copyClick answers a click on them.
const copyButtons = (e) => `<span class="cps"><button type="button" class="cp" data-copy="${esc(e.path + (e.line ? ':' + e.line : ''))}">chemin</button>`
  + `<button type="button" class="cp" data-copy="${esc(e.link)}">lien</button></span>`;
const fileLink = (e, label, base) => `<a href="${esc(e.link)}" target="_blank" rel="noopener">${label}</a>${base ? copyButtons(e) : ''}`;

// A page with `"text": "markdown"` in pages.json : inline Markdown, escaped first. Marks : `code`, **bold**, *italic*,
// <br>, [text](url) with an http(s) / vscode:// address or a relative path ; anything else stays text. With `editor` (the
// page's base), a link to a workspace file is rebuilt by editorLink and followed by its copy buttons.
const HOLD = '\u0000';
export function inline(text, editor = null) {
  const codes = [];
  const html = esc(text).replace(/`([^`]+)`/g, (_, code) => HOLD + (codes.push(code) - 1) + HOLD)
    .replace(/\[([^\]]+)\]\(((?:https?:|vscode:)\/\/[^\s)]+|ws:[\w./#%~-]+(?::\d+)?|[\w.][\w./#%~-]*)\)/g, (_, label, url) => {
      const file = editor && /^(vscode:\/\/file\/workspace\/|ws:)/.test(url) ? editorLink(url.replaceAll('&amp;', '&'), editor) : null;
      if (file) return fileLink(file, label, editor);
      if (url.startsWith('ws:')) return `[${label}](${url})`;
      return `<a href="${url}"${/^[\w.]/.test(url) && !/^(https?|vscode):/.test(url) ? '' : ' target="_blank" rel="noopener"'}>${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
    .replace(/&lt;br\s*\/?&gt;/g, '<br>');
  return html.replace(new RegExp(`${HOLD}(\\d+)${HOLD}`, 'g'), (_, i) => `<code>${codes[i]}</code>`);
}

// A click on a copy button : the clipboard gets its text and the button says « copié » for 1.5 s. No clipboard (a page on a
// plain http address) : a read-only field with the text, selected, is shown beside it — the copy is never lost.
// Returns (a promise of) true when the click was a copy button's.
export async function copyClick(e, nav, doc, later = setTimeout) {
  const btn = e.target?.closest?.('button.cp');
  if (!btn) return false;
  e.preventDefault?.();
  const text = btn.getAttribute('data-copy');
  try {
    if (!nav?.clipboard?.writeText) throw new Error('no clipboard');
    await nav.clipboard.writeText(text);
    const was = btn.textContent;
    btn.textContent = 'copié';
    later(() => { btn.textContent = was; }, 1500);
  } catch {
    const field = doc.createElement('input');
    field.readOnly = true;
    field.value = text;
    field.className = 'cpfield';
    btn.parentNode.appendChild(field);
    field.select?.();
  }
  return true;
}

// An image of a card : a click opens it in the modal ; the corner link opens it in a new tab.
export const imgBox = (src, alt = '') => `<span class="imgbox"><img src="${esc(src)}" alt="${esc(alt)}">`
  + `<a class="newtab" href="${esc(src)}" target="_blank" rel="noopener" title="ouvrir dans un onglet" aria-label="ouvrir dans un onglet">\u2197</a></span>`;

// A text attachment the page reads and draws in place : a diff, a text, a JSON, a Markdown or a log.
const TEXT_FILE = /\.(diff|patch|txt|json|md|log)$/i;
// Where the page reads a text attachment : a relative file beside the questions, or a workspace file inside the plan
// (`ws:plans/<plan>/…`, served by the hub's `_plan/` route) ; null for anything else (an address, a file elsewhere).
export function textHref(x, editor = null, planWs = null) {
  const [file] = String(x.src ?? '').split('#');
  if (!TEXT_FILE.test(file.replace(/:\d+$/, ''))) return null;
  const named = x.kind === 'file' || x.kind === 'link' || /^(ws:|\/workspace\/|vscode:\/\/file\/workspace\/)/.test(file);
  const ws = named ? editorLink(x.src, editor || { form: 'file', root: '/workspace' }) : null;
  if (ws) {
    const rel = ws.path.slice((editor?.root || '/workspace').length + 1);
    return planWs && rel.startsWith(planWs + '/') ? '_plan/' + rel.slice(planWs.length + 1).split('/').map(encodeURIComponent).join('/') : null;
  }
  return /^[a-z][a-z0-9+.-]*:|^\//i.test(file) ? null : file;
}
// The kind on a tile's badge, as a word.
const KIND = { image: 'Image', page: 'Page', diff: 'Diff', text: 'Texte', report: 'Rapport', link: 'Lien' };
export function tileKind(x, text) {
  const [file] = String(x.src ?? '').split('#');
  if (/\.html?$/i.test(file)) return 'page';
  if (/\.(png|jpe?g|svg|gif|webp)$/i.test(file)) return 'image';
  if (!text) return 'link';
  return /\.(diff|patch)$/i.test(text) ? 'diff' : /\.md$/i.test(text) ? 'report' : 'text';
}
// A text's lines as HTML, escaped, the first n of them (all : n = Infinity) ; a diff's added, removed and hunk lines coloured.
export const lineClass = (l) => (l.startsWith('@@') ? 'hunk' : l.startsWith('+') && !l.startsWith('+++') ? 'add' : l.startsWith('-') && !l.startsWith('---') ? 'del' : '');
export function textLines(text, n) {
  return String(text).replace(/\n$/, '').split('\n').slice(0, n).map((l) => `<span class="${lineClass(l)}">${esc(l) || ' '}</span>`).join('\n');
}

// attachments : [{ src, caption, crop? }] — one small tile per file in a grid, its kind on a badge : an image shown, a
// text (`.diff` coloured, `.txt`, `.json`, `.md`, `.log`, a workspace file inside the plan) its first lines read by the
// page (wireTexts), a press opening the whole of it under the grid ; an .html (an optional #anchor) in a sandboxed frame
// across the grid (crop { y, h } : the band h px high from y px down) ; anything else linked. planWs : the plan's folder
// from the workspace root, for its ws: files.
export function attachments(list, editor = null, planWs = null) {
  if (!list || !list.length) return '';
  const tile = (kind, inner, caption, wide = false) => `<figure class="tile k-${kind}${wide ? ' wide' : ''}">${inner}`
    + `<figcaption><b class="kind">${KIND[kind]}</b> ${caption}</figcaption></figure>`;
  const out = list.map((x) => {
    const src = esc(x.src);
    const text = textHref(x, editor, planWs);
    const thumb = text ? `<button type="button" class="thumb" data-text="${esc(text)}" aria-expanded="false"><pre>…</pre></button>` : '';
    const file = editor && (x.kind === 'file' || x.kind === 'link' || /^vscode:\/\/file\/workspace\//.test(x.src)) ? editorLink(x.src, editor) : null;
    if (file) return tile(tileKind(x, text), thumb, fileLink(file, esc(x.caption || file.path.slice(editor.root?.length + 1 || 0)), editor));
    const caption = esc(x.caption || x.src);
    if (/\.html?(#.*)?$/i.test(x.src)) {
      const y = Number(x.crop?.y) || 0;
      const h = Number(x.crop?.h) || 520;
      return `<figure class="tile k-page wide frame-box"><div class="from"><b class="kind">Page</b> ${caption} · <a href="${src}" target="_blank" rel="noopener">ouvrir dans un onglet</a></div>`
        + `<div class="frame" style="height:${h}px;overflow:hidden"><iframe sandbox="allow-scripts" loading="lazy" src="${src}" title="${caption}" `
        + `style="width:100%;border:0;height:${y + h}px;margin-top:-${y}px"></iframe></div></figure>`;
    }
    if (/\.(png|jpe?g|svg|gif|webp)(#.*)?$/i.test(x.src)) return tile('image', imgBox(x.src, ''), caption);
    return tile(tileKind(x, text), thumb, `<a href="${src}" target="_blank" rel="noopener">${caption}</a>`);
  });
  return `<div class="att tiles">${out.join('')}</div>`;
}

// The text tiles of `root` : each one's file read (fetcher : the page's fetch), its first lines in the tile ; a press
// opens the whole of it in a panel under its grid (40 lines, then « tout voir »), a second press or « fermer » puts it
// away. A file that cannot be read says so in its tile.
export function wireTexts(root, fetcher, doc = root.ownerDocument) {
  for (const btn of root.querySelectorAll('button.thumb[data-text]')) {
    const pre = btn.querySelector('pre');
    let text = null;
    fetcher(btn.getAttribute('data-text')).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => { text = t; pre.innerHTML = textLines(t, 9); })
      .catch(() => { pre.textContent = 'illisible'; btn.disabled = true; });
    btn.onclick = () => {
      const grid = btn.closest('.tiles');
      const was = grid.nextElementSibling?.classList.contains('opened') ? grid.nextElementSibling : null;
      const same = was && was.dataset.of === btn.getAttribute('data-text');
      was?.remove();
      for (const b of grid.querySelectorAll('button.thumb')) b.setAttribute('aria-expanded', 'false');
      if (same || text === null) return;
      btn.setAttribute('aria-expanded', 'true');
      const all = text.replace(/\n$/, '').split('\n').length;
      const panel = doc.createElement('section');
      panel.className = 'opened';
      panel.dataset.of = btn.getAttribute('data-text');
      const caption = btn.closest('figure').querySelector('figcaption').innerHTML;
      panel.innerHTML = `<div class="opened-h"><span>${caption}</span>${all > 40 ? `<button type="button" class="link all">tout voir (${all} lignes)</button>` : ''}`
        + `<button type="button" class="link shut">fermer</button></div><pre>${textLines(text, 40)}</pre>`;
      panel.querySelector('.all')?.addEventListener('click', (e) => { panel.querySelector('pre').innerHTML = textLines(text, Infinity); e.currentTarget.remove(); });
      panel.querySelector('.shut').addEventListener('click', () => { panel.remove(); btn.setAttribute('aria-expanded', 'false'); btn.focus?.(); });
      grid.after(panel);
    };
  }
}

// Wires a card's inputs. A tap on an option only marks it and shows the send button ; `save(true)` (the choice goes
// with it) runs from that button or from Cmd/Ctrl+Enter in the textarea ; the note autosaves `delay` ms after a
// keystroke with `save(false)` (the already-saved choice, never an unsent tap).
export function wireCard(el, save, delay = 700) {
  const btn = el.querySelector('button.send');
  const ta = el.querySelector('textarea');
  for (const r of el.querySelectorAll('input[type=radio], input[type=checkbox]')) {
    r.onchange = () => { btn.hidden = false; if (r.value === OTHER && r.checked !== false) ta.focus?.(); };
  }
  // « Autre » needs a text : no send without it, a line says why.
  const send = () => {
    const hint = sendHint(el.querySelector('input[type=radio]:checked')?.value, ta.value);
    if (hint) { const st = el.querySelector('.st'); st.className = 'st err'; st.textContent = hint; ta.focus?.(); return; }
    save(true);
  };
  btn.onclick = send;
  ta.onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); clearTimeout(ta._t); send(); } };
  ta.oninput = () => { btn.hidden = false; clearTimeout(ta._t); ta._t = setTimeout(() => save(false), delay); };
}

// The last option of a card with options : « Autre… ». Its id is reserved, so no real option can collide ; the text goes in the note.
export const OTHER = '_other';
export const sendHint = (choice, note) => (choice === OTHER && !String(note ?? '').trim() ? 'Écris ton idée dans la zone de texte pour « Autre… », puis Envoyer.' : '');

// Which cards the page lists. An answered, done or closed card is hidden unless `showAnswered` ; `keep` (a Set of ids)
// holds the cards just sent, which stay for a moment.
export const answered = (c, a) => !!(a && (a.choice || (!(c.options || []).length && a.note)));
export const isOpen = (c, a) => !c.closed && !c.done && !answered(c, a);
export const visibleCards = (cards, answers, { showAnswered = false, keep = new Set() } = {}) =>
  cards.filter((c) => showAnswered || keep.has(c.id) || isOpen(c, answers[c.id]));

// What « Annuler » posts : the answer the card had before the send (nothing : an empty answer, which deletes it).
// An answer not yet saved by the server stays in the browser (`storage` : localStorage) until a save succeeds :
// a refused or failed save never loses what was picked or typed. One key per page and card.
export function drafts(storage, scope) {
  const key = (id) => 'plan-pages:' + scope + ':' + id;
  return {
    get(id) { try { return JSON.parse(storage.getItem(key(id)) || 'null'); } catch { return null; } },
    put(id, body) { try { storage.setItem(key(id), JSON.stringify({ choice: body.choice ?? null, note: body.note ?? '' })); } catch { /* storage full or off */ } },
    drop(id) { try { storage.removeItem(key(id)); } catch { /* storage off */ } },
  };
}

export const undoBody = (prev, label) => ({ choice: prev?.choice ?? null, note: prev?.note ?? '', label });

// The image modal. ui : { backdrop, img, closeBtn, openLink } ; doc gets the Escape key. Returns { open, close }.
export function wireLightbox(ui, doc) {
  const close = () => { ui.backdrop.hidden = true; };
  const open = (src, alt = '') => {
    ui.img.src = src; ui.img.alt = alt;
    ui.openLink.href = src; ui.openLink.target = '_blank'; ui.openLink.rel = 'noopener';
    ui.backdrop.hidden = false;
  };
  ui.backdrop.onclick = (e) => { if (e.target === ui.backdrop) close(); };
  ui.closeBtn.onclick = close;
  doc.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !ui.backdrop.hidden) close(); });
  return { open, close };
}

// A click inside a card : on an image, it opens the modal ; the corner link keeps its own behaviour.
export function imageClick(e, open) {
  const img = e.target?.closest?.('img');
  if (!img) return false;
  e.preventDefault?.();
  open(img.currentSrc || img.src, img.alt || '');
  return true;
}
