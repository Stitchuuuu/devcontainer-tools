// What the cards page draws, as pure functions : loaded by cards.html (served at <page>/_render.js) and by the tests.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ESCAPES[c]);

// A file of the workspace named by a card : `plans/x.md:3`, `ws:plans/x.md`, `/workspace/plans/x.md#L3` or an old
// `vscode://file/workspace/plans/x.md:3` link. editorLink gives the path as the container knows it, the line and the
// link the editor opens ; base is the page's { form, authority?, root, host? } — `remote` : the dev container's window,
// `host` : a local window on the host path, `file` : the plain path (no dev container). null : not a workspace file.
const safeDecode = (s) => { try { return decodeURI(s); } catch { return s; } };
export function editorLink(src, base) {
  let s = String(src ?? '').trim();
  if (/^vscode:\/\/file\/workspace\//.test(s)) s = s.slice('vscode://file/workspace/'.length);
  else if (/^ws:/.test(s)) s = s.slice(3).replace(/^\/?(workspace\/)?/, '');
  else if (/^\/workspace\//.test(s)) s = s.slice('/workspace/'.length);
  else if (/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[./#]/.test(s)) return null;
  const m = /^(.*?)(?::(\d+)|#L(\d+))?$/.exec(s);
  const rel = safeDecode(m[1]).replace(/^\/+/, '');
  if (!rel || rel.split('/').includes('..')) return null;
  const line = Number(m[2] || m[3]) || 0;
  const at = encodeURI(rel) + (line ? ':' + line : '');
  const b = base || { form: 'file', root: '/workspace' };
  const root = b.root || '/workspace';
  const link = b.form === 'remote' && b.authority ? `vscode://vscode-remote/${b.authority}${root}/${at}`
    : b.form === 'host' && b.host ? `vscode://file${b.host.replace(/\/+$/, '')}/${at}`
      : `vscode://file${root}/${at}`;
  return { path: `${root}/${rel}`, line, link };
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

// attachments : [{ src, caption, crop? }] — an .html (an optional #anchor) in a sandboxed frame (crop { y, h } : the band
// h px high from y px down), an image shown, anything else linked.
export function attachments(list, editor = null) {
  if (!list || !list.length) return '';
  const out = list.map((x) => {
    const src = esc(x.src);
    const file = editor && (x.kind === 'file' || x.kind === 'link' || /^vscode:\/\/file\/workspace\//.test(x.src)) ? editorLink(x.src, editor) : null;
    if (file) return fileLink(file, esc(x.caption || file.path.slice(editor.root?.length + 1 || 0)), editor);
    const caption = esc(x.caption || x.src);
    if (/\.html?(#.*)?$/i.test(x.src)) {
      const y = Number(x.crop?.y) || 0;
      const h = Number(x.crop?.h) || 520;
      return `<figure class="frame-box"><div class="from">${caption} · <a href="${src}" target="_blank" rel="noopener">ouvrir dans un onglet</a></div>`
        + `<div class="frame" style="height:${h}px;overflow:hidden"><iframe sandbox="allow-scripts" loading="lazy" src="${src}" title="${caption}" `
        + `style="width:100%;border:0;height:${y + h}px;margin-top:-${y}px"></iframe></div></figure>`;
    }
    if (/\.(png|jpe?g|svg|gif|webp)(#.*)?$/i.test(x.src)) return `<div>${imgBox(x.src, '')}<span class="from">${caption}</span></div>`;
    return `<a href="${src}" target="_blank" rel="noopener">${caption}</a>`;
  });
  return `<div class="att">${out.join('')}</div>`;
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
