import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { merge, render, parseChat, suggestOrder } from '../public/merge.js';

const sample = name => ({ name, text: readFileSync(new URL(`./samples/${name}`, import.meta.url), 'utf8') });
const count = (text, part) => text.split(part).length - 1;
const chat = (name, ...turns) => ({ name, text: turns.map((t, i) => `## ${i % 2 ? 'Assistant' : 'User'}\n\n${t}`).join('\n\n') });
const long = 'This is a long enough answer to count as a real message in the overlap. ';

test('merges .md and .txt with overlap, truncation, code and Bengali', () => {
  const result = merge([sample('part1.md'), sample('part2.txt')]);
  const out = render(result);
  assert.equal(result.messages.length, 6);
  assert.equal(count(out, 'continue'), 1);
  assert.equal(count(out, 'পরের ধাপে'), 1);
  assert.match(out, /ত্রুটি দেখানো হয়/);
  assert.ok(out.includes('function add(a, b) {\n\n  return a + b;\n}\n\nfunction sub(a, b) {\n\n  return a - b;\n}'));
  assert.equal(result.removed.filter(r => r.keptId !== null).length, 2);
});

test('suggests the right order when files are reversed', () => {
  assert.deepEqual(suggestOrder([sample('part2.txt'), sample('part1.md')]).order, [1, 0]);
});

test('CRLF and trailing spaces are not differences', () => {
  const a = chat('a.md', 'question one', long);
  const b = { name: 'b.md', text: a.text.replace(/\n/g, '  \r\n') };
  assert.equal(merge([a, b]).messages.length, 2);
});

test('repeated messages inside one file survive', () => {
  const a = chat('a.md', 'continue', 'ok', 'continue', 'ok');
  assert.equal(merge([a]).messages.length, 4);
  assert.equal(merge([a, a]).messages.length, 4);
});

test('a short repeat in the middle of a chat is kept', () => {
  const a = chat('a.md', 'first', long, 'second', long + 'b');
  const b = chat('b.md', 'third', 'done', 'first');
  assert.equal(merge([a, b]).messages.length, 7);
});

test('conflicting versions are both kept and flagged', () => {
  const a = chat('a.md', 'question one', long + 'The port is 3000 and it uses Express.');
  const b = chat('b.md', 'question one', long + 'The port is 8080 and it uses Fastify.');
  const result = merge([a, b]);
  assert.ok(render(result).includes('3000') && render(result).includes('8080'));
  assert.ok(result.flags.some(f => f.type === 'conflict'));
});

test('labels inside code blocks do not split messages', () => {
  const a = chat('a.md', 'show a sample', '```md\n## User\nnot a real turn\n```');
  assert.equal(parseChat(a.text).messages.length, 2);
});

test('an unclosed fence does not swallow later messages', () => {
  const a = chat('a.md', 'q', '```js\nconst x = 1;', 'next question', 'answer');
  assert.equal(parseChat(a.text).messages.length, 4);
});

test('a removed message can be restored', () => {
  const result = merge([sample('part1.md'), sample('part2.txt')]);
  const out = render(result, new Set(result.removed.map(r => r.id)));
  assert.equal(count(out, 'continue'), 2);
});

test('files without speaker labels keep code blocks whole', () => {
  const text = 'Intro paragraph\n\n```\na\n\n}\n}\n```\n';
  assert.ok(render(merge([{ name: 'x.txt', text }])).includes('```\na\n\n}\n}\n```'));
});
