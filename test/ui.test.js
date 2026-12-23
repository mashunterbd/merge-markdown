// Smoke test of the page script with a minimal stand-in for the browser DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const node = () => ({
  children: [], textContent: '', hidden: false, disabled: false, style: {},
  append(...c) { this.children.push(...c); },
  replaceChildren(...c) { this.children = c; },
  setAttribute() {}, scrollIntoView() {}, click() {},
  classList: { toggle() {}, remove() {} },
  get firstElementChild() { return (this.first ||= node()); },
});
const byId = {};
globalThis.document = { getElementById: id => (byId[id] ||= node()), createElement: node };

test('page script adds, reorders, merges and downloads', async () => {
  await import('../public/app.js');
  const file = name => {
    const bytes = readFileSync(new URL(`./samples/${name}`, import.meta.url));
    return { name, size: bytes.length, lastModified: 1, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  };
  await byId.picker.onchange({ target: { files: [file('part2.txt'), file('part1.md')] } });
  assert.equal(byId.files.children.length, 2);
  assert.equal(byId.suggestion.hidden, false);
  byId.apply.onclick();
  byId.merge.onclick();
  assert.match(byId.totals.textContent, /2 files processed, 6 messages/);
  assert.match(byId.preview.textContent, /আমাকে/);
  assert.ok(byId.removed.children.length >= 2);
  byId.md.onclick();
  byId.txt.onclick();
});
