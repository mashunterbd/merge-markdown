// Merge engine. Runs in the browser and in Node (for tests). No dependencies.

const USER = 'user|you|human|me|prompt|ব্যবহারকারী|আমি';
const ASSISTANT = 'assistant|ai|claude|chatgpt|gemini|copilot|deepseek|grok|kiro|model|response|সহকারী';
const NAMES = `${USER}|${ASSISTANT}|system`;
const JUNK = '[^\\p{L}\\p{N}*]*';

const STYLES = {
  heading: new RegExp(`^#{1,6}\\s+${JUNK}(${NAMES})(?:\\s+said)?\\s*(?:$|(?::|[(\\[—–|]|-\\s).*$)`, 'iu'),
  bold: new RegExp(`^_?\\*\\*${JUNK}(${NAMES})(?:\\s+said)?(?:\\s*\\([^)]*\\))?(?:\\s*:\\*\\*.*|\\*\\*_?\\s*(?:(?::|[(\\[—–|]|-\\s).*)?)$`, 'iu'),
  plain: new RegExp(`^(?:\\[[^\\]]*\\]\\s*)?(${NAMES})(?:\\s+said)?\\s*:(?:\\s.*)?$`, 'iu'),
};

const DATE = /(\d{4})-(\d{2})-(\d{2})(?:[ T_,]+(\d{1,2})[:.\-h](\d{2})(?:[:.\-](\d{2}))?)?/;

export function findTime(text) {
  const m = DATE.exec(text || '');
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  return Number.isNaN(t) ? null : t;
}

const roleOf = name => new RegExp(`^(?:${USER})$`, 'iu').test(name) ? 'user'
  : new RegExp(`^(?:${ASSISTANT})$`, 'iu').test(name) ? 'assistant' : 'system';

// Marks every line that belongs to a fenced code block.
function fencedLines(lines) {
  const inside = new Array(lines.length).fill(false);
  for (let i = 0; i < lines.length; i++) {
    const open = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]);
    if (!open || (open[1][0] === '`' && open[2].includes('`'))) continue;
    const close = new RegExp(`^\\s*${open[1][0]}{${open[1].length},}\\s*$`);
    let end = i + 1;
    while (end < lines.length && !close.test(lines[end])) end++;
    if (end === lines.length) {
      // Never closed. A truncated last message is fine, but it must not swallow later messages.
      const later = lines.slice(i + 1).some(l => STYLES.heading.test(l) || STYLES.bold.test(l));
      if (later) continue;
      end = lines.length - 1;
    }
    inside.fill(true, i, end + 1);
    i = end;
  }
  return inside;
}

const isSeparator = l => /^\s*(?:-{3,}|\*{3,}|_{3,}|={3,})\s*$/.test(l);
const isFooter = l => /^\s*[*_>]*\s*(?:exported|generated) (?:from|by|with|on|at)\b/i.test(l);

function trimBlank(lines) {
  let a = 0, b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b);
}

// Comparison key: ignores line endings, trailing spaces, separators and footers.
function canon(lines) {
  const out = trimBlank(lines.map(l => l.trimEnd()));
  while (out.length && (!out[out.length - 1] || isSeparator(out[out.length - 1]) || isFooter(out[out.length - 1]))) out.pop();
  return out.join('\n');
}

function labelRest(line) {
  const bare = line.replace(/^\s*#{1,6}\s+/, '').replace(/^\[[^\]]*\]\s*/, '');
  const unbolded = bare.replace(/^_?\*\*[^*]*\*\*_?/, '');
  return (unbolded !== bare ? unbolded : bare.replace(new RegExp(`^${JUNK}(?:${NAMES})(?:\\s+said)?`, 'iu'), ''))
    .replace(/^\s*(?:\([^)]*\)|\[[^\]]*\])/, '')
    .replace(/^\s*[:—–|-]\s*/, '')
    .replace(/^\s*[(\[]?\d{4}-\d{2}-\d{2}.*$/, '');
}

function makeMessage(lines, role, label) {
  const raw = trimBlank(lines);
  let body = raw;
  if (label) {
    body = trimBlank([labelRest(raw[0]), ...raw.slice(1)]);
    if (body.length && /^\s*[*_(\[]*\d{4}-\d{2}-\d{2}[\d\sT:.,+Z-]*[*_)\]]*\s*$/.test(body[0])) body = body.slice(1);
  }
  const text = canon(body);
  return { role, speaker: label, raw: raw.join('\n'), body: text, ts: findTime(raw[0]) };
}

export function parseChat(source, fileName = '') {
  const lines = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const inside = fencedLines(lines);

  // Use one label style per file, so "Response: 200 OK" inside a reply does not split it.
  let style = null, best = 0;
  for (const [name, re] of Object.entries(STYLES)) {
    const roles = new Set();
    let count = 0;
    lines.forEach((l, i) => {
      const m = !inside[i] && re.exec(l);
      if (m) { roles.add(roleOf(m[1])); count++; }
    });
    const score = roles.size >= 2 ? 1e6 - Object.keys(STYLES).indexOf(name) : count;
    if (count && score > best) { best = score; style = name; }
  }

  const starts = [];
  if (style) {
    lines.forEach((l, i) => {
      const m = !inside[i] && STYLES[style].exec(l);
      if (m) starts.push({ i, label: m[1], role: roleOf(m[1]) });
    });
  }

  let header = null;
  const messages = [];
  if (starts.length) {
    const pre = trimBlank(lines.slice(0, starts[0].i));
    if (pre.length) {
      const short = pre.filter(l => l.trim()).length <= 8 && !pre.some(l => /^\s*(```|~~~)/.test(l));
      if (short) header = pre.join('\n');
      else messages.push(makeMessage(pre, 'unknown', null));
    }
    starts.forEach((s, n) => {
      const end = n + 1 < starts.length ? starts[n + 1].i : lines.length;
      messages.push(makeMessage(lines.slice(s.i, end), s.role, s.label));
    });
  } else {
    // No speaker labels: compare paragraph blocks, keeping code blocks whole.
    let from = 0;
    for (let i = 0; i <= lines.length; i++) {
      if (i === lines.length || (!inside[i] && !lines[i].trim())) {
        if (trimBlank(lines.slice(from, i)).length) messages.push(makeMessage(lines.slice(from, i), 'unknown', null));
        from = i + 1;
      }
    }
  }

  const useful = messages.filter(m => m.body || m.speaker);
  const times = [findTime(header), findTime(fileName), ...useful.map(m => m.ts)].filter(t => t !== null);
  return { name: fileName, header, messages: useful, labelled: starts.length > 0, time: times.length ? Math.max(...times) : null };
}

function similarity(a, b) {
  const x = new Set(a.split(/\s+/)), y = new Set(b.split(/\s+/));
  let common = 0;
  for (const w of x) if (y.has(w)) common++;
  return (2 * common) / (x.size + y.size);
}

// 'same' | 'prefix' (one copy is truncated) | 'similar' (conflict) | null
export function relation(a, b) {
  if (a.role !== b.role) return null;
  if (a.body === b.body) return 'same';
  const [short, long] = a.body.length < b.body.length ? [a.body, b.body] : [b.body, a.body];
  const cut = short.replace(/\s*(?:…|\.\.\.|\[(?:truncated|cut off)\])\s*$/i, '');
  if (cut.length >= 40 && long.startsWith(cut)) return 'prefix';
  if (short.length >= 40 && similarity(a.body, b.body) >= 0.6) return 'similar';
  return null;
}

const matches = (a, b) => ['same', 'prefix'].includes(relation(a, b));
const isLonger = (a, b) => a.body.replace(/\s*(?:…|\.\.\.|\[(?:truncated|cut off)\])\s*$/i, '').length
  > b.body.replace(/\s*(?:…|\.\.\.|\[(?:truncated|cut off)\])\s*$/i, '').length;

export function merge(files) {
  const parsed = files.map(f => parseChat(f.text, f.name));
  let merged = [], nextId = 1, header = null;
  const removed = [], flags = [], perFile = [];
  const flag = (type, file, text, ids = []) => flags.push({ type, file, text, ids });

  parsed.forEach(file => {
    const incoming = file.messages.map(m => ({ ...m, id: nextId++, file: file.name }));
    const status = incoming.map(() => 'new');
    perFile.push({ name: file.name, status, labelled: file.labelled });
    if (!file.labelled) flag('no-labels', file.name, 'No speaker labels found, so this file was compared paragraph by paragraph.');

    if (file.header) {
      if (header === null) header = file.header;
      else if (canon(header.split('\n')) !== canon(file.header.split('\n'))) {
        removed.push({ id: nextId++, keptId: null, file: file.name, reason: 'file header', text: file.header });
      }
    }

    const base = merged;
    const before = base.map(() => []).concat([[]]); // new messages to insert before base[n]
    const used = new Set();
    let pending = [], last = -1, matched = 0;
    const place = at => { before[at].push(...pending); pending = []; };

    for (let j = 0; j < incoming.length;) {
      let run = null;
      for (let i = 0; i < base.length; i++) {
        let n = 0, size = 0;
        while (i + n < base.length && j + n < incoming.length && !used.has(i + n) && matches(base[i + n], incoming[j + n])) {
          size += incoming[j + n].body.length;
          n++;
        }
        if (!n) continue;
        const atEnd = i + n === base.length;
        // A short lone match in the middle may be a real repeat ("continue", "yes"), so keep it.
        const trusted = (atEnd && (j === 0 || n >= 2)) || (n >= 2 && size >= 80) || size >= 200;
        if (trusted && (!run || n > run.n || (n === run.n && i > last && run.i <= last))) run = { i, n };
      }

      if (run) {
        place(run.i);
        for (let k = 0; k < run.n; k++) {
          const at = run.i + k, mine = incoming[j + k], kept = base[at];
          used.add(at);
          const upgrade = isLonger(mine, kept);
          const drop = upgrade ? kept : mine;
          const reason = relation(kept, mine) === 'same' ? 'duplicate' : 'shorter copy';
          if (upgrade) base[at] = { ...mine, id: kept.id };
          removed.push({ id: upgrade ? mine.id : drop.id, keptId: kept.id, file: drop.file, reason, text: drop.raw });
          status[j + k] = upgrade ? 'longer' : 'duplicate';
        }
        last = run.i + run.n - 1;
        matched += run.n;
        j += run.n;
        continue;
      }

      const mine = incoming[j];
      const next = last + 1;
      if (last >= 0 && next < base.length && !used.has(next) && relation(base[next], mine) === 'similar') {
        place(next);
        before[next + 1].push(mine);
        used.add(next);
        last = next;
        status[j] = 'conflict';
        flag('conflict', file.name, 'Two different versions of one message. Both were kept.', [base[next].id, mine.id]);
      } else {
        const twin = base.find(b => relation(b, mine) === 'similar');
        if (twin) {
          status[j] = 'conflict';
          flag('conflict', file.name, 'This message looks like another version of an earlier one. Both were kept.', [twin.id, mine.id]);
        }
        pending.push(mine);
      }
      j++;
    }

    if (pending.length && last >= 0 && last < base.length - 1) {
      flag('branch', file.name, 'This file continues differently from an earlier point. Its new messages were added at the end.', [pending[0].id]);
    }
    place(base.length);
    if (base.length && incoming.length && !matched) {
      flag('no-overlap', file.name, 'No overlap with the files above it. Check that the file order is right.');
    }
    merged = before.flatMap((list, n) => (n < base.length ? [...list, base[n]] : list));
  });

  return { header, messages: merged, removed, flags, perFile };
}

export function render(result, restored = new Set()) {
  const parts = [];
  if (result.header) parts.push(result.header);
  const back = result.removed.filter(r => restored.has(r.id));
  parts.push(...back.filter(r => r.keptId === null).map(r => r.text));
  for (const m of result.messages) {
    parts.push(m.raw, ...back.filter(r => r.keptId === m.id).map(r => r.text));
  }
  return parts.join('\n\n') + '\n';
}

// How many messages at the end of a reappear at the start of b.
function overlap(a, b) {
  for (let skip = 0; skip <= Math.min(2, b.length - 1); skip++) {
    for (let n = Math.min(a.length, b.length - skip); n > 0; n--) {
      if (a.slice(-n).every((m, k) => matches(m, b[skip + k]))) return n;
    }
  }
  return 0;
}

export function suggestOrder(files) {
  const info = files.map((f, index) => ({ ...parseChat(f.text, f.name), index, modified: f.modified || 0 }));
  const score = info.map(a => info.map(b => (a === b ? 0 : overlap(a.messages, b.messages))));
  const byTime = (a, b) => (a.time !== null && b.time !== null && a.time - b.time)
    || a.messages.length - b.messages.length || a.modified - b.modified || a.index - b.index;
  const left = new Set(info), order = [];
  let current = null;
  const incoming = f => Math.max(0, ...[...left].map(o => score[o.index][f.index] - score[f.index][o.index]));
  while (left.size) {
    let next = null;
    if (current) {
      next = [...left].filter(f => score[current.index][f.index] > 0)
        .sort((a, b) => score[current.index][b.index] - score[current.index][a.index] || byTime(a, b))[0];
    }
    next ||= [...left].sort((a, b) => incoming(a) - incoming(b) || byTime(a, b))[0];
    order.push(next.index);
    left.delete(next);
    current = next;
  }
  const basis = score.some(row => row.some(Boolean)) ? 'overlapping messages'
    : info.every(f => f.time !== null) ? 'timestamps' : 'file dates';
  return { order, basis };
}
