// A tap on an option must not save ; the "Envoyer" button (or Cmd/Ctrl+Enter) does, once.
// The page has no DOM harness : wireCard (render.mjs, served as _render.js) holds the triggers and is driven here with fake elements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wireCard } from '../render.mjs';

function card() {
  const btn = { hidden: true }, ta = {}, radio = {};
  const el = { querySelector: (q) => (q === 'button.send' ? btn : ta), querySelectorAll: () => [radio] };
  return { el, btn, ta, radio };
}

test('a change on an option makes no save ; the button then saves once with the choice', () => {
  const calls = [];
  const { el, btn, radio } = card();
  wireCard(el, (w) => calls.push(w));
  radio.onchange();
  assert.deepEqual(calls, []);
  assert.equal(btn.hidden, false);
  btn.onclick();
  assert.deepEqual(calls, [true]);
});

test('Cmd/Ctrl+Enter in the textarea saves with the choice ; a plain Enter does not', () => {
  const calls = [];
  const { el, ta } = card();
  wireCard(el, (w) => calls.push(w));
  ta.onkeydown({ key: 'Enter', metaKey: false, ctrlKey: false, preventDefault() {} });
  assert.deepEqual(calls, []);
  ta.onkeydown({ key: 'Enter', ctrlKey: true, preventDefault() {} });
  ta.onkeydown({ key: 'Enter', metaKey: true, preventDefault() {} });
  assert.deepEqual(calls, [true, true]);
});

test('the note still autosaves after a pause, without the choice', async () => {
  const calls = [];
  const { el, ta } = card();
  wireCard(el, (w) => calls.push(w), 10);
  ta.oninput(); ta.oninput();
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(calls, [false]);
});
