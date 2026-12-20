// What the cards page draws, as pure functions : loaded by cards.html (served at <page>/_render.js) and by the tests.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ESCAPES[c]);

// A page with `"text": "markdown"` in pages.json : inline Markdown, escaped first. Marks : `code`, **bold**, *italic*,
// <br>, [text](url) with an http(s) / vscode:// address or a relative path ; anything else stays text.
const HOLD = '\u0000';
export function inline(text) {
  const codes = [];
  const html = esc(text).replace(/`([^`]+)`/g, (_, code) => HOLD + (codes.push(code) - 1) + HOLD)
    .replace(/\[([^\]]+)\]\(((?:https?:|vscode:)\/\/[^\s)]+|[\w.][\w./#%~-]*)\)/g,
      (_, label, url) => `<a href="${url}"${/^[\w.]/.test(url) && !/^(https?|vscode):/.test(url) ? '' : ' target="_blank" rel="noopener"'}>${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
    .replace(/&lt;br\s*\/?&gt;/g, '<br>');
  return html.replace(new RegExp(`${HOLD}(\\d+)${HOLD}`, 'g'), (_, i) => `<code>${codes[i]}</code>`);
}

// attachments : [{ src, caption, crop? }] — an .html (an optional #anchor) in a sandboxed frame (crop { y, h } : the band
// h px high from y px down), an image shown, anything else linked.
export function attachments(list) {
  if (!list || !list.length) return '';
  const out = list.map((x) => {
    const src = esc(x.src);
    const caption = esc(x.caption || x.src);
    if (/\.html?(#.*)?$/i.test(x.src)) {
      const y = Number(x.crop?.y) || 0;
      const h = Number(x.crop?.h) || 520;
      return `<figure class="frame-box"><div class="from">${caption} · <a href="${src}" target="_blank">ouvrir en grand</a></div>`
        + `<div class="frame" style="height:${h}px;overflow:hidden"><iframe sandbox="allow-scripts" loading="lazy" src="${src}" title="${caption}" `
        + `style="width:100%;border:0;height:${y + h}px;margin-top:-${y}px"></iframe></div></figure>`;
    }
    if (/\.(png|jpe?g|svg|gif|webp)(#.*)?$/i.test(x.src)) return `<div><img src="${src}" alt=""><span class="from">${caption}</span></div>`;
    return `<a href="${src}" target="_blank">${caption}</a>`;
  });
  return `<div class="att">${out.join('')}</div>`;
}
