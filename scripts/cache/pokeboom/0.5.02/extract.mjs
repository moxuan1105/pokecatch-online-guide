// Extract Poke'Boom v0.5.02 data namespaces from the archived browser-entry.js.
// Retention / analysis only; not wired into the guide site or the extension.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(dir, 'browser-entry.js'), 'utf8');

// Extract a single balanced JS literal (object or array) starting at marker.
function extractLiteral(source, marker) {
  const m = source.indexOf(marker);
  if (m === -1) return null;
  const open = source[m + marker.length] === '[' ? '[' : '{';
  const close = open === '[' ? ']' : '}';
  const i = source.indexOf(open, m + marker.length);
  if (i === -1) return null;
  let depth = 0, inStr = null, esc = false;
  for (let j = i; j < source.length; j++) {
    const ch = source[j];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === open) depth++;
    else if (ch === close) { depth--; if (depth === 0) return source.slice(i, j + 1); }
  }
  return null;
}

const names = ['POKEDEX', 'EVOLUTIONS', 'MOVES', 'ITEM_NAMES', 'ENCOUNTERS', 'BASE_EXP',
  'UNOWN', 'SPECIALS', 'FORMS', 'CONFIG', 'TYPES', 'TYPE_CHART', 'DAYTIME', 'WEATHER',
  'HABITATS', 'STATUS', 'STORY', 'SCENES', 'TASTES', 'LEAGUE_TEAMS', 'RAID_SWAPS', 'FX_MOVES'];

const out = {
  game: 'pokeboom',
  version: '0.5.02',
  build: '487adf5665339a50294c8a1b',
  sourceSha256: createHash('sha256').update(src).digest('hex'),
  namespaces: {}
};
for (const name of names) {
  const lit = extractLiteral(src, 'a.' + name + '=');
  if (!lit) { console.log('MISS', name); continue; }
  try {
    const sandbox = new Proxy({}, { get: () => undefined });
    out.namespaces[name] = new Function('a', 'return (' + lit + ')')(sandbox);
    console.log('OK', name, (lit.length / 1024).toFixed(1) + 'KB');
  } catch (e) {
    console.log('PARSE FAIL', name, String(e.message).slice(0, 80));
  }
}
writeFileSync(join(dir, 'boom-data.json'), JSON.stringify(out));
console.log('written boom-data.json');
