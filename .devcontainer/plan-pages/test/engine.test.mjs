// The questions engine's decisions : which cards show, what an undo posts, how the image modal opens and closes.
// Pure functions of render.mjs (served as _render.js), driven with fake elements like tap.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { answered, isOpen, visibleCards, undoBody, wireLightbox, imageClick, imgBox, attachments, wireCard, OTHER, sendHint, drafts } from '../render.mjs';

const opt = [{ id: 'a' }];
const cards = [
  { id: 'c1', options: opt },
  { id: 'c2', options: opt },
  { id: 'c3', options: [] },
  { id: 'c4', options: opt, done: 'fait' },
  { id: 'c5', options: opt, closed: true },
];
const answers = { c2: { choice: 'a', note: '' }, c3: { choice: null, note: 'ok' } };
const ids = (l) => l.map((c) => c.id);

test('answered : a choice, or a note on a card without option ; a note alone on an option card is not', () => {
  assert.equal(answered(cards[0], { choice: null, note: 'x' }), false);
  assert.equal(answered(cards[2], answers.c3), true);
  assert.equal(answered(cards[1], answers.c2), true);
  assert.equal(isOpen(cards[0], undefined), true);
});

test('default view : only the cards to answer ; done and closed stay hidden with the answered', () => {
  assert.deepEqual(ids(visibleCards(cards, answers, { showAnswered: false })), ['c1']);
});

test('the toggle shows every card', () => {
  assert.deepEqual(ids(visibleCards(cards, answers, { showAnswered: true })), ['c1', 'c2', 'c3', 'c4', 'c5']);
});

test('a card just sent stays while it is in keep', () => {
  assert.deepEqual(ids(visibleCards(cards, answers, { showAnswered: false, keep: new Set(['c2']) })), ['c1', 'c2']);
});

test('undo posts the previous answer, or an empty one when there was none', () => {
  assert.deepEqual(undoBody({ choice: 'a', note: 'n', label: 'L', answeredAt: 'x' }, 'T'), { choice: 'a', note: 'n', label: 'T' });
  assert.deepEqual(undoBody({ choice: null, note: 'only' }, 'T'), { choice: null, note: 'only', label: 'T' });
  assert.deepEqual(undoBody(undefined, 'T'), { choice: null, note: '', label: 'T' });
});

function modal() {
  const mk = () => ({ hidden: true, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  const ui = { backdrop: mk(), img: mk(), closeBtn: mk(), openLink: mk() };
  const doc = { on: {}, addEventListener(t, f) { this.on[t] = f; } };
  const lb = wireLightbox(ui, doc);
  return { ui, doc, lb };
}

test('modal : open shows the image and the new-tab link ; backdrop click closes, image click does not', () => {
  const { ui, lb } = modal();
  lb.open('shot.png', 'cap');
  assert.equal(ui.backdrop.hidden, false);
  assert.equal(ui.img.src, 'shot.png');
  assert.equal(ui.openLink.href, 'shot.png');
  assert.equal(ui.openLink.target, '_blank');
  assert.equal(ui.openLink.rel, 'noopener');
  ui.backdrop.onclick({ target: ui.img });
  assert.equal(ui.backdrop.hidden, false);
  ui.backdrop.onclick({ target: ui.backdrop });
  assert.equal(ui.backdrop.hidden, true);
});

test('modal : Escape closes when open, another key does not, the × button closes', () => {
  const { ui, doc, lb } = modal();
  lb.open('a.png');
  doc.on.keydown({ key: 'Enter' });
  assert.equal(ui.backdrop.hidden, false);
  doc.on.keydown({ key: 'Escape' });
  assert.equal(ui.backdrop.hidden, true);
  lb.open('a.png');
  ui.closeBtn.onclick({});
  assert.equal(ui.backdrop.hidden, true);
});

test('a click on a card image opens it ; the new-tab corner link and other targets do not', () => {
  const opened = [];
  const img = { tagName: 'IMG', currentSrc: 'x.png', alt: 'c', closest: (q) => (q === 'img' ? img : null) };
  imageClick({ target: img, preventDefault() {} }, (s, a) => opened.push([s, a]));
  assert.deepEqual(opened, [['x.png', 'c']]);
  const other = { closest: () => null };
  imageClick({ target: other, preventDefault() {} }, () => opened.push('bad'));
  assert.equal(opened.length, 1);
});

test('every image gets a new-tab corner link ; framed html says « ouvrir dans un onglet » with noopener', () => {
  assert.match(imgBox('a.png', 'x'), /<a class="newtab" href="a\.png" target="_blank" rel="noopener"/);
  const html = attachments([{ src: 'm.html', caption: 'M' }, { src: 'p.png', caption: 'P' }]);
  assert.match(html, /ouvrir dans un onglet/);
  assert.match(html, /rel="noopener"[^>]*>ouvrir dans un onglet/);
  assert.match(html, /class="newtab"/);
});

test('typing a note shows the send button (a note-only card has no option to tap)', () => {
  const btn = { hidden: true }, ta = {};
  wireCard({ querySelector: (q) => (q === 'button.send' ? btn : ta), querySelectorAll: () => [] }, () => {}, 1000000);
  ta.oninput();
  assert.equal(btn.hidden, false);
  clearTimeout(ta._t);
});

test('« Autre » : the reserved id, and no send without a text', () => {
  assert.equal(OTHER, '_other');
  assert.ok(sendHint(OTHER, '   '));
  assert.equal(sendHint(OTHER, 'mon idée'), '');
  assert.equal(sendHint('a', ''), '');
  assert.equal(sendHint(null, ''), '');
  // The page draws the line smaller : its own class and one rule.
  const page = fs.readFileSync(new URL('../cards.html', import.meta.url), 'utf8');
  assert.match(page, /<div class="option other"><label><input type="radio" name="[^"]*" value="\$\{OTHER\}"/);
  assert.match(page, /\.option\.other \{[^}]*font-size/);
});

test('Envoyer on « Autre » with an empty text does not save and says why ; with a text it saves', () => {
  const calls = [];
  const btn = { hidden: true }, ta = { value: '', focused: false, focus() { this.focused = true; } }, st = {}, radio = { value: OTHER };
  const el = { querySelector: (q) => (q === 'button.send' ? btn : q === '.st' ? st : q.includes(':checked') ? radio : ta), querySelectorAll: () => [radio] };
  wireCard(el, (w) => calls.push(w));
  radio.onchange();
  assert.equal(ta.focused, true);
  btn.onclick();
  assert.deepEqual(calls, []);
  assert.match(st.textContent, /Autre/);
  ta.value = 'idée';
  btn.onclick();
  assert.deepEqual(calls, [true]);
});

test('drafts : an answer is kept per page and card until dropped, and storage errors are silent', () => {
  const m = new Map();
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  const d = drafts(storage, '/p/questions/'), other = drafts(storage, '/q/questions/');
  d.put('c1', { choice: 'a', note: 'x', label: 'L' });
  assert.deepEqual(d.get('c1'), { choice: 'a', note: 'x' });
  assert.equal(other.get('c1'), null);
  d.drop('c1');
  assert.equal(d.get('c1'), null);
  const broken = drafts({ getItem() { throw new Error('off'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('off'); } }, '/p/');
  broken.put('c1', {}); broken.drop('c1');
  assert.equal(broken.get('c1'), null);
});
