// Extract Poke'Boom v0.5.02 data namespaces from the archived browser-entry.js.
// Retention / analysis only; not wired into the guide site or the extension.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(dir, 'browser-entry.js'), 'utf8');

// Copy only plain values (skip getters referencing closure-only variables).
function plainify(value, seen = new Set()) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return null;
  seen.add(value);
  if (Array.isArray(value)) return value.map(v => plainify(v, seen));
  const out = {};
  for (const key of Object.keys(value)) {
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (desc && typeof desc.get === 'function') continue;
    out[key] = plainify(desc ? desc.value : value[key], seen);
  }
  return out;
}

// Find the end of a single assignment expression (balanced delimiters,
// ending at a top-level ';' or ','), respecting string and template literals.
function expressionEnd(source, start) {
  const stack = [];
  let inStr = null, esc = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === '/' && source[i + 1] === '/') {
      const nl = source.indexOf('\n', i);
      if (nl === -1) return -1;
      i = nl; continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) return -1;
      i = end + 1; continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') { stack.push(ch); continue; }
    if (ch === ')' || ch === ']' || ch === '}') { stack.pop(); continue; }
    if (stack.length === 0 && (ch === ';' || ch === ',')) return i;
  }
  return -1;
}

const out = {
  game: 'pokeboom',
  version: '0.5.02',
  build: '487adf5665339a50294c8a1b',
  sourceSha256: createHash('sha256').update(src).digest('hex'),
  namespaces: {}
};
const sandbox = {};
const marker = /\ba\.([A-Z][A-Z0-9_]*)=/g;
let m;
while ((m = marker.exec(src)) !== null) {
  const name = m[1];
  const start = m.index + m[0].length;
  const end = expressionEnd(src, start);
  if (end === -1) continue;
  const expr = src.slice(start, end).trim();
  if (!expr) continue;
  try {
    const i18n = x => x;
    sandbox[name] = new Function('a', 'e3', 'Date2', 'serverText',
      'return (' + expr + ')')(sandbox, i18n, Date, i18n);
    out.namespaces[name] = plainify(sandbox[name]);
    console.log('OK', name, (expr.length / 1024).toFixed(1) + 'KB');
  } catch (e) {
    console.log('PARSE FAIL', name, String(e.message).slice(0, 90));
  }
  marker.lastIndex = end;
}
writeFileSync(join(dir, 'boom-data.json'), JSON.stringify(out));
console.log('written boom-data.json, namespaces:', Object.keys(out.namespaces).length);
