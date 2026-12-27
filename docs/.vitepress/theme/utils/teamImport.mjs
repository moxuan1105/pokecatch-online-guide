import index from '../../data/pokemon-index.json' with { type: 'json' };
import db from '../../data/win-rules.json' with { type: 'json' };
import boxRules from '../../data/box-rules.json' with { type: 'json' };
import targets from '../../data/win-targets.json' with { type: 'json' };
import dictionary from '../../data/en-dict.json' with { type: 'json' };
import { canBeShiny } from './specialForms.mjs';

const normalize = (value) => String(value ?? '')
  .normalize('NFKC')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}♀♂]/gu, '');

const byName = new Map();
const byNum = new Map();
for (const mon of Object.values(index)) {
  for (const name of [mon.nameZh, mon.nameEn]) {
    const key = normalize(name);
    if (key && !byName.has(key)) byName.set(key, mon.id);
  }
  const list = byNum.get(mon.num) ?? [];
  list.push(mon.id);
  byNum.set(mon.num, list);
}
const byNumId = (num) => {
  const list = byNum.get(num);
  if (!list?.length) return null;
  if (list.includes(num)) return num;
  return Math.min(...list);
};

function resolveSpecies(raw) {
  const text = String(raw ?? '').trim().normalize('NFKC');
  if (!text) return null;
  const numMatch = /^(?:#|no\.?\s*|编号\s*)?0*(\d{1,6})$/i.exec(text);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (Object.hasOwn(index, n)) return n;
    return byNumId(n);
  }
  const key = normalize(text);
  if (byName.has(key)) return byName.get(key);
  const untagged = key.replace(/[♀♂]/g, '');
  return byName.get(untagged) ?? null;
}

const slug = (value) => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const moveLookup = new Map();
for (const key of Object.keys(db.moves)) {
  moveLookup.set(slug(key), key);
  if (key === 'vice-grip') moveLookup.set('visegrip', key);
}
for (const [zh, en] of Object.entries(dictionary.moves ?? {})) {
  const enSlug = slug(en);
  const key = moveLookup.get(enSlug) ?? moveLookup.get(slug(en.replace(/♀/g, '')));
  if (!key) continue;
  if (!moveLookup.has(slug(zh))) moveLookup.set(slug(zh), key);
  if (!moveLookup.has(enSlug)) moveLookup.set(enSlug, key);
}
const resolveMove = (label) => moveLookup.get(slug(label)) ?? null;

const BRACKET = /[\(（\[【]([^\)）\]】]+)[\)）\]】]/g;
const isHintGroup = (text) => /(?:Lv\.?\s*\d|\bR\d|闪|★|✨|图鉴|Dex|禁用|Disable|恢复|Enable|首发|Lead|首选伙伴|First buddy|[物特][攻防]|速度|Atk|SpA|Def|SpD|Spe|Speed|[+＋\-−–]\s*\d+(?:\.\d+)?\s*%)/i.test(text);

function stripDecorations(text) {
  let out = String(text ?? '').trim();
  let previous;
  do {
    previous = out;
    out = out.replace(/^\s*(?:shiny|闪光|异色|★|✨|闪)\s*/i, '');
    out = out.replace(/\s*[@＠][^]*$/, '');
    out = out.replace(/\s*(?:Lv\.?\s*\d{1,3}|R\d+)\s*$/i, '');
    out = out.replace(/\s*[★✨]\s*$/g, '');
    out = out.trim();
  } while (out !== previous);
  return out;
}

function speciesCandidates(segment, nameText) {
  const out = [];
  const push = (value) => {
    const text = stripDecorations(value);
    if (text && !out.includes(text)) out.push(text);
  };
  push(nameText);
  for (const match of segment.matchAll(BRACKET)) {
    if (!isHintGroup(match[1])) push(match[1]);
  }
  push(nameText.replace(/[\(（\[【][\s\S]*$/, ''));
  for (const part of nameText.split('·')) push(part);
  push(segment);
  return out;
}

const statLabels = {
  物攻: 'atk', 攻击: 'atk', atk: 'atk',
  特攻: 'spa', spa: 'spa',
  物防: 'def', 防御: 'def', def: 'def',
  特防: 'spd', spd: 'spd',
  速度: 'spe', spe: 'spe', speed: 'spe'
};
const STAT_PATTERN = /(?:^|[^\p{L}])(物攻|物防|特攻|特防|速度|攻击|防御|Atk|SpA|Def|SpD|Spe|Speed|atk|spa|def|spd|spe)\s*([+＋\-−–])\s*(\d+(?:\.\d+)?)\s*%/giu;

function tasteBoostInverse(percent) {
  const { max, cap, linear } = boxRules.taste;
  const target = Math.max(0, Math.min(1, (percent / 100) / cap));
  let n;
  if (linear >= 1) n = target;
  else {
    const a = 1 - linear;
    const b = 2 - linear;
    const disc = Math.max(0, b * b - 4 * a * target);
    n = (b - Math.sqrt(disc)) / (2 * a);
  }
  return Math.max(0, Math.min(1, n)) * max;
}

function parseTaste(hintText) {
  const positives = [];
  const negatives = [];
  for (const match of hintText.matchAll(STAT_PATTERN)) {
    const key = statLabels[match[1].toLowerCase()];
    if (!key) continue;
    const pct = Number(match[3]);
    if (!Number.isFinite(pct)) continue;
    const negative = /[-−–]/.test(match[2]);
    const list = negative ? negatives : positives;
    if (!list.some((row) => row.key === key)) list.push({ key, pct });
  }
  if (!positives.length) return {};
  const maxRaised = boxRules.taste.raised ?? 2;
  const dislikePct = boxRules.taste.dislike * 100;
  const raised = positives.slice(0, maxRaised);
  const customPenalty = negatives.length === 1
    && raised.length === 1
    && negatives[0].key !== raised[0].key
    && Math.abs(negatives[0].pct - dislikePct) > 0.05;
  if (customPenalty) {
    const taste = raised[0].key;
    return {
      taste,
      tastePct: Math.max(0, Math.min(targets.tasteCap, raised[0].pct)),
      penalty: negatives[0].key,
      penaltyPct: Math.max(0, Math.min(targets.tasteCap, negatives[0].pct))
    };
  }
  const up = {};
  for (const { key, pct } of raised) {
    const points = Number(tasteBoostInverse(pct).toFixed(2));
    if (points > 0) up[key] = points;
  }
  if (!Object.keys(up).length) return {};
  const dislike = negatives.find((row) => !Object.hasOwn(up, row.key));
  return { taste: '', up, h: dislike?.key ?? '' };
}

function parseMoves(hintText) {
  const labels = [];
  for (const match of hintText.matchAll(/(?:禁用|Disable)\s*[:：]?\s*([^·\n]*?)(?=\s*·|\s*$)/gi)) {
    const block = match[1].trim();
    if (!block) continue;
    for (const part of block.split(/[+＋/／,，、]+/)) {
      const label = part.trim();
      if (label) labels.push(label);
    }
  }
  const bans = [];
  for (const label of labels) {
    const key = resolveMove(label);
    if (key && !bans.includes(key)) bans.push(key);
  }
  return bans;
}

function parseSegment(segment) {
  const raw = String(segment ?? '').trim();
  if (!raw) return null;
  const groups = [];
  let nameText = raw.replace(BRACKET, (whole, inner) => {
    if (isHintGroup(inner)) {
      groups.push(inner);
      return '';
    }
    return whole;
  });
  nameText = nameText.trim();
  const hintText = groups.length ? groups.join(' · ') : raw;
  let speciesId = null;
  for (const candidate of speciesCandidates(raw, nameText)) {
    speciesId = resolveSpecies(candidate);
    if (speciesId != null) break;
  }
  if (speciesId == null) return null;

  const levelMatch = /Lv\.?\s*(\d{1,3})/i.exec(raw);
  const rankMatch = /(?:^|[·\s(（\[【,，;；|])(?:R|rank\s*)(\d+)(?![0-9A-Za-z])/i.exec(raw);
  const level = levelMatch ? Math.max(1, Math.min(100, Number(levelMatch[1]))) : 100;
  const rank = rankMatch ? Math.max(0, Math.min(5, Number(rankMatch[1]))) : 0;
  const shinyTagged = /(?:闪|★|✨)/.test(raw)
    || /(?:^|[·\s(（\[【])S(?=$|[·\s)）\]】])/.test(raw)
    || /shiny/i.test(raw);
  const bonusMatch = /(?:图鉴|Dex)\s*[:：]?\s*\+?\s*(\d+(?:\.\d+)?)\s*%/i.exec(raw);
  const shiny = (shinyTagged || Boolean(bonusMatch)) && canBeShiny(speciesId);
  let shinyBonus = 0;
  if (shiny && bonusMatch) {
    const step = targets.dexMax / targets.dexSteps;
    const value = Math.max(0, Math.min(targets.dexMax, Number(bonusMatch[1])));
    shinyBonus = Math.round(value / step) * step;
  }
  const bans = parseMoves(hintText);
  const taste = parseTaste(hintText);
  const member = {
    id: speciesId,
    level,
    rank,
    shiny,
    shinyBonus,
    taste: taste.taste ?? '',
    tastePct: 20,
    penalty: 'spa',
    penaltyPct: 20,
    ban: bans.length ? bans : []
  };
  if (taste.up) {
    member.up = taste.up;
    member.h = taste.h ?? '';
  } else if (taste.taste) {
    member.taste = taste.taste;
    member.tastePct = taste.tastePct;
    if (taste.penalty) {
      member.penalty = taste.penalty;
      member.penaltyPct = taste.penaltyPct;
    }
  }
  return member;
}

function itemsFromJson(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    if (Array.isArray(data.team)) return data.team;
    if (Array.isArray(data.mons)) return data.mons;
  }
  return null;
}

function parseJsonItem(item) {
  if (typeof item === 'string' || typeof item === 'number') return parseSegment(String(item));
  if (!item || typeof item !== 'object') return null;
  const name = item.name ?? item.zh ?? item.en ?? item.species ?? item.id;
  if (name == null || name === '') return null;
  let speciesId = null;
  if (typeof name === 'number' || /^#?\d+$/.test(String(name).trim())) {
    speciesId = resolveSpecies(String(name));
  } else {
    speciesId = resolveSpecies(String(name));
    if (speciesId == null) {
      const parsed = parseSegment(String(name));
      speciesId = parsed?.id ?? null;
    }
  }
  if (speciesId == null) return null;
  const member = {
    id: speciesId,
    level: Number.isInteger(item.level) ? Math.max(1, Math.min(100, item.level)) : 100,
    rank: Number.isInteger(item.rank) ? Math.max(0, Math.min(5, item.rank)) : 0,
    shiny: Boolean(item.shiny) && canBeShiny(speciesId),
    shinyBonus: 0,
    taste: typeof item.taste === 'string' ? item.taste : '',
    tastePct: 20,
    penalty: 'spa',
    penaltyPct: 20,
    ban: []
  };
  if (member.shiny && Number.isFinite(item.shinyBonus)) {
    const step = targets.dexMax / targets.dexSteps;
    member.shinyBonus = Math.round(Math.max(0, Math.min(targets.dexMax, item.shinyBonus)) / step) * step;
  }
  if (Array.isArray(item.ban)) {
    member.ban = item.ban.filter((key) => typeof key === 'string' && Object.hasOwn(db.moves, key));
  }
  return member;
}

const SEPARATOR = /[\/／,，、;；|\t]/;
function splitOutsideBrackets(line) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of line) {
    if ('([（【'.includes(ch)) depth++;
    else if (')]）】'.includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && SEPARATOR.test(ch)) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}
const outsideBrackets = (line) => line.replace(BRACKET, (whole, inner) => (isHintGroup(inner) ? ' ' : whole));
const looksLikeHeader = (line) => {
  const outside = outsideBrackets(line);
  return !SEPARATOR.test(outside) && /·/.test(outside);
};

// Parse team text copied from this site or from the browser team importer.
// A leading title line is ignored; members may be separated by " / ", commas
// or new lines, with optional hints inside parentheses.
export function parseTeamText(text, { maxSize = 6 } = {}) {
  const input = String(text ?? '').trim();
  const result = { members: [], unrecognized: [], skipped: 0 };
  if (!input) return result;
  const limit = Math.max(1, Number(maxSize) || 6);

  if (/^[\[{]/.test(input)) {
    const items = itemsFromJson(input);
    if (items) {
      for (const item of items) {
        const member = parseJsonItem(item);
        if (!member) {
          const label = typeof item === 'object' && item
            ? String(item.name ?? item.zh ?? item.en ?? item.species ?? item.id ?? '')
            : String(item ?? '');
          if (label) result.unrecognized.push(label);
          continue;
        }
        if (result.members.some((row) => row.id === member.id)) {
          result.skipped++;
          continue;
        }
        if (result.members.length >= limit) {
          result.skipped++;
          continue;
        }
        result.members.push(member);
      }
      return result;
    }
  }

  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  let first = true;
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;
    if (first) first = false;
    if (/^Shiny\s*[:：]\s*Yes/i.test(line)) {
      if (result.members.length) result.members[result.members.length - 1].shiny = true;
      continue;
    }
    if (/^(?:Ability|Level|EVs|IVs|Tera Type|Nature|Happiness|Item)\s*[:：]/i.test(line)
      || /^[-–—]\s+\S/.test(line)) {
      continue;
    }
    if (looksLikeHeader(line)) continue;
    line = line.replace(/^\s*(?:[-*•·–—]|\d{1,2}\s*[.)、]|[①-⑳])\s*/, '');
    if (!line) continue;
    const round = /^(?:第\s*\d+\s*轮|round\s*\d+|轮\s*\d+)\s*[:：]/i.exec(line);
    if (round) line = line.slice(round[0].length).trim();
    else {
      const colon = /^([^\/／,，、;；|]{1,24})[:：]\s*([^]*)$/.exec(line);
      if (colon) line = colon[2].trim();
    }
    if (!line) continue;
    const parts = splitOutsideBrackets(line);
    for (const part of parts) {
      const member = parseSegment(part);
      if (!member) {
        if (!result.members.length && parts.length === 1) continue;
        result.unrecognized.push(stripDecorations(part) || part);
        continue;
      }
      if (result.members.some((row) => row.id === member.id)) {
        result.skipped++;
        continue;
      }
      if (result.members.length >= limit) {
        result.skipped++;
        continue;
      }
      result.members.push(member);
    }
  }
  return result;
}
