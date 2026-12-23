import { merge, render, suggestOrder } from './merge.js';

const $ = id => document.getElementById(id);
let files = [], result = null, restored = new Set(), suggestion = null, dragFrom = null;

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

async function readText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}

async function add(list) {
  const problems = [];
  for (const file of list) {
    if (!/\.(md|markdown|txt)$/i.test(file.name)) { problems.push(`${file.name}: not a .md or .txt file`); continue; }
    const text = await readText(file);
    if (files.some(f => f.name === file.name && f.text === text)) { problems.push(`${file.name}: already added`); continue; }
    if (text.includes('\uFFFD')) problems.push(`${file.name}: some characters are not valid UTF-8`);
    files.push({ name: file.name, text, modified: file.lastModified, size: file.size });
  }
  $('notice').textContent = problems.join('. ');
  changed();
}

function move(from, to) {
  if (to < 0 || to >= files.length) return;
  files.splice(to, 0, ...files.splice(from, 1));
  changed();
}

// Any change to the list makes the old result stale.
function changed() {
  result = null;
  $('result').hidden = true;
  $('merge').disabled = $('clear').disabled = !files.length;

  $('files').replaceChildren(...files.map((file, i) => {
    const item = el('li');
    item.draggable = true;
    item.ondragstart = () => { dragFrom = i; };
    item.ondragend = () => { dragFrom = null; };
    item.ondragover = e => e.preventDefault();
    item.ondrop = e => { if (dragFrom === null) return; e.preventDefault(); e.stopPropagation(); move(dragFrom, i); };
    const row = el('div', undefined, 'row');
    const button = (label, title, action, disabled) => {
      const b = el('button', label);
      b.title = title;
      b.setAttribute('aria-label', `${title}: ${file.name}`);
      b.disabled = disabled;
      b.onclick = action;
      return b;
    };
    row.append(
      el('span', `${file.name} (${Math.ceil(file.size / 1024)} KB)`, 'name'),
      button('↑', 'Move up', () => move(i, i - 1), i === 0),
      button('↓', 'Move down', () => move(i, i + 1), i === files.length - 1),
      button('Remove', 'Remove', () => { files.splice(i, 1); changed(); }, false),
    );
    item.append(row);
    return item;
  }));

  suggestion = files.length > 1 ? suggestOrder(files) : null;
  const differs = suggestion?.order.some((from, to) => from !== to);
  $('suggestion').hidden = !differs;
  if (differs) {
    $('suggestion').firstElementChild.textContent =
      `Suggested order, based on ${suggestion.basis}: ${suggestion.order.map(i => files[i].name).join(', ')}.`;
  }
}

function show() {
  const count = result.removed.filter(r => !restored.has(r.id)).length;
  $('totals').textContent = `${result.perFile.length} files processed, ${result.messages.length + restored.size} messages in the result, ${count} removed, ${result.flags.length} flagged.`;
  $('preview').textContent = render(result, restored);
}

function run() {
  result = merge(files);
  restored = new Set();
  $('result').hidden = false;

  $('strips').replaceChildren(...result.perFile.flatMap(file => {
    const strip = el('div', undefined, 'strip');
    const tally = {};
    for (const s of file.status) { strip.append(el('i', undefined, s)); tally[s] = (tally[s] || 0) + 1; }
    const summary = Object.entries(tally).map(([s, n]) => `${n} ${s === 'new' ? 'added' : s === 'longer' ? 'fuller' : s}`).join(', ');
    strip.setAttribute('role', 'img');
    strip.setAttribute('aria-label', summary);
    return [el('div', `${file.name}: ${summary || 'no messages'}`, 'meta'), strip];
  }));

  const all = new Map(result.messages.map(m => [m.id, m]));
  $('flags').replaceChildren(...(result.flags.length ? result.flags.map(f => {
    const item = el('li', `${f.file}: ${f.text}`);
    for (const id of f.ids) {
      const message = all.get(id);
      if (!message) continue;
      const box = el('details');
      box.append(el('summary', `${message.file}: ${message.raw.slice(0, 80)}`), el('pre', message.raw));
      item.append(box);
    }
    return item;
  }) : [el('li', 'Nothing to check.')]));

  $('removed').replaceChildren(...(result.removed.length ? result.removed.map(r => {
    const box = el('details');
    const summary = el('summary');
    const tick = el('input');
    tick.type = 'checkbox';
    tick.setAttribute('aria-label', 'Put this message back');
    tick.onchange = () => { tick.checked ? restored.add(r.id) : restored.delete(r.id); show(); };
    summary.append(tick, ` ${r.file}, ${r.reason}: ${r.text.replace(/\s+/g, ' ').slice(0, 80)}`);
    box.append(summary, el('pre', r.text));
    return box;
  }) : [el('p', 'Nothing was removed.')]));

  show();
  $('result').scrollIntoView();
}

function download(extension) {
  const blob = new Blob([render(result, restored)], { type: `${extension === 'md' ? 'text/markdown' : 'text/plain'};charset=utf-8` });
  const link = el('a');
  link.href = URL.createObjectURL(blob);
  link.download = `merged-chat.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

$('picker').onchange = async e => { await add([...e.target.files]); e.target.value = ''; };
document.ondragover = e => { e.preventDefault(); $('drop').classList.toggle('over', dragFrom === null); };
document.ondragleave = e => { if (!e.relatedTarget) $('drop').classList.remove('over'); };
document.ondrop = e => {
  e.preventDefault();
  $('drop').classList.remove('over');
  if (dragFrom === null) add([...e.dataTransfer.files]);
};
$('apply').onclick = () => { files = suggestion.order.map(i => files[i]); changed(); };
$('clear').onclick = () => { files = []; $('notice').textContent = ''; changed(); };
$('merge').onclick = run;
$('md').onclick = () => download('md');
$('txt').onclick = () => download('txt');
