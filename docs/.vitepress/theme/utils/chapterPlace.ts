import chaptersData from '../../data/chapters.json' with { type: 'json' };
import pokedexFull from '../../data/pokedex-full.json' with { type: 'json' };

type ChapterInfo = { chapterNo: number; region: string; nameZh: string; nameEn?: string };

const chapterMap = new Map<number, ChapterInfo>();
for (const ch of (chaptersData as { chapters?: ChapterInfo[] }).chapters || []) {
  chapterMap.set(ch.chapterNo, ch);
}

const REGION_NAMES: Record<string, { zh: string; en: string }> = {
  kanto: { zh: '关都', en: 'Kanto' },
  johto: { zh: '城都', en: 'Johto' },
  hoenn: { zh: '丰缘', en: 'Hoenn' },
  sinnoh: { zh: '神奥', en: 'Sinnoh' },
  unova: { zh: '合众', en: 'Unova' },
  kalos: { zh: '卡洛斯', en: 'Kalos' }
};

export function chapterInfo(chapterNo: number): ChapterInfo | undefined {
  return chapterMap.get(chapterNo);
}

function regionLabel(region: string, isEn: boolean): string {
  const entry = REGION_NAMES[region];
  return entry ? (isEn ? entry.en : entry.zh) : region;
}

export function chapterBadge(chapterNo: number, isEn: boolean): string {
  const ch = chapterMap.get(chapterNo);
  if (!ch) return `Ch.${chapterNo}`;
  const name = isEn ? ch.nameEn || ch.nameZh : ch.nameZh;
  return `${regionLabel(ch.region, isEn)} · Ch.${chapterNo} ${name}`;
}

export function chapterPlaceOnly(chapterNo: number, place: string, isEn: boolean): string {
  const ch = chapterMap.get(chapterNo);
  let rest = place.trim();
  if (ch && rest) {
    const region = regionLabel(ch.region, isEn);
    if (rest.toLowerCase().startsWith(region.toLowerCase())) {
      const after = rest.slice(region.length);
      if (/^\s*[·:：]\s*/.test(after)) rest = after.replace(/^\s*[·:：]\s*/, '').trim();
      else if (/^\s+/.test(after)) rest = after.trim();
    }
  }
  return rest;
}

// Accepts place text that may already start with the region name
// ("Ch.1 Kanto · Viridian Forest") and removes the duplicated region.
export function chapterPlace(chapterNo: number, place: string, isEn: boolean): string {
  const ch = chapterMap.get(chapterNo);
  const badge = chapterBadge(chapterNo, isEn);
  let rest = chapterPlaceOnly(chapterNo, place, isEn);
  if (ch && rest) {
    const name = isEn ? ch.nameEn || ch.nameZh : ch.nameZh;
    if (rest === name) return badge;
    if (rest.startsWith(name)) {
      const after = rest.slice(name.length);
      if (/^(\s*[：:（(]|\s|$)/.test(after)) return `${badge}${after.trimStart()}`;
    }
    const base = rest.replace(/[（(].*$/, '').trim();
    if (base === name) return `${badge}${rest.slice(base.length).trim()}`;
  }
  return rest ? `${badge} · ${rest}` : badge;
}

export function expandChapterPlace(text: string, isEn: boolean): string {
  const match = /^Ch\.(\d+)\s+(.+)$/.exec(text.trim());
  if (!match) return text;
  return chapterPlace(Number(match[1]), match[2], isEn);
}

const placeTokens: { zh: string[]; en: string[] } = { zh: [], en: [] };

function addToken(list: string[], raw: string) {
  const base = raw.replace(/[（(].*$/, '').trim();
  if (base && !list.includes(base)) list.push(base);
}

for (const entry of (pokedexFull as { list?: { habitats?: string[]; habitatsEn?: string[] }[] }).list || []) {
  for (const h of entry.habitats || []) {
    const m = /^Ch\.\d+\s+(.+)$/.exec(h);
    if (m) addToken(placeTokens.zh, m[1]);
  }
  for (const h of entry.habitatsEn || []) {
    const m = /^Ch\.\d+\s+(.+)$/.exec(h);
    if (m) addToken(placeTokens.en, m[1]);
  }
}
placeTokens.zh.sort((a, b) => b.length - a.length);
placeTokens.en.sort((a, b) => b.length - a.length);

const ZH_PLACE_HINT = /(道路|洞窟|洞穴|发电厂|洋馆|森林|花田|后院|荒野名胜区|狩猎|遗迹|之塔|塔|湖|山|市|镇|研究所|基地|之路|水道|洞|桥|岛|公园|花园|农场|工厂|博物馆|宫殿|场馆|沙漠|刷图|掉落|\d+\s*号)/;
const EN_PLACE_HINT = /\b(Route|Routes|Cave|Forest|City|Town|Lake|Tower|Island|Park|Lab|Museum|Mountain|Bridge|Windworks|Chateau|Safari|Path|Desert|Ruins|Garden|Tunnel|Woods|Manor|Valley|Hideout|Plant|Drop|Underwater)\b/i;

function startsWithPlace(rest: string, tokens: string[], isEn: boolean): boolean {
  if (/^[\s/、,，↔+·&]/.test(rest)) return false;
  const source = isEn ? rest.toLowerCase() : rest.replace(/\s+/g, '');
  if (tokens.some((token) => {
    const value = isEn ? token.toLowerCase() : token.replace(/\s+/g, '');
    if (!source.startsWith(value)) return false;
    // Avoid matching a shorter place inside a longer word for Latin tokens.
    if (isEn) {
      const next = source[value.length];
      if (next && /[a-z0-9]/i.test(next) && /[a-z0-9]$/i.test(value)) return false;
    }
    return true;
  })) return true;
  return isEn ? EN_PLACE_HINT.test(rest.slice(0, 40)) : ZH_PLACE_HINT.test(rest.slice(0, 12));
}

// Expands inline "Ch.N <known place>" references inside guide prose.
export function expandChapterPlacesInText(text: string, isEn: boolean): string {
  if (!/Ch\.\d+/.test(text)) return text;
  const tokens = isEn ? placeTokens.en : placeTokens.zh;
  const expanded = new Set<number>();
  const result = text.replace(/Ch\.(\d+)(?:\s*[/、]\s*Ch\.(\d+))?\s+(的\s*|the\s+)?/g, (whole, num: string, num2: string | undefined, article: string | undefined, offset: number, source: string) => {
    const chapterNos = [Number(num), ...(num2 ? [Number(num2)] : [])];
    if (chapterNos.some((n) => !chapterMap.has(n))) return whole;
    const rest = source.slice(offset + whole.length);
    const first = chapterMap.get(chapterNos[0])!;
    const region = regionLabel(first.region, isEn);
    const before = source.slice(0, offset);
    const firstName = isEn ? first.nameEn || first.nameZh : first.nameZh;
    // Already rendered as "Region · Ch.N <Chapter name> · ..."
    if (firstName && rest.startsWith(firstName) && new RegExp(`${region}\\s*·\\s*$`, isEn ? 'i' : '').test(before)) return whole;
    // Some prose already writes "Ch.N <Region> · <Place>".
    const regionMatch = new RegExp(`^${region}\\s*[·:：]\\s*`).exec(rest);
    if (regionMatch) {
      const afterRegion = rest.slice(regionMatch[0].length);
      if (startsWithPlace(afterRegion, tokens, isEn)) {
        chapterNos.forEach((n) => expanded.add(n));
        return `${chapterNos.map((n) => chapterBadge(n, isEn)).join(' / ')} · `;
      }
      return whole;
    }
    if (!startsWithPlace(rest, tokens, isEn)) return whole;
    chapterNos.forEach((n) => expanded.add(n));
    const badges = chapterNos.map((n) => chapterBadge(n, isEn));
    return `${badges.join(' / ')} · `;
  });
  let cleaned = result;
  for (const chapterNo of expanded) {
    const ch = chapterMap.get(chapterNo);
    if (!ch) continue;
    const region = regionLabel(ch.region, isEn);
    const name = isEn ? ch.nameEn || ch.nameZh : ch.nameZh;
    const badge = chapterBadge(chapterNo, isEn);
    // Collapse "Sinnoh Sinnoh · Ch.52 ..." produced when prose already names the region.
    const doubled = new RegExp(`${region}\\s+${region}\\s*·\\s*`, isEn ? 'gi' : 'g');
    cleaned = cleaned.replace(doubled, `${region} · `);
    if (!name) continue;
    cleaned = cleaned.replaceAll(`${badge} · ${name}`, badge);
  }
  return cleaned;
}
