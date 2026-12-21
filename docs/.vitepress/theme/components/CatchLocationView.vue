<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import pokedexFull from '../../data/pokedex-full.json';
import chaptersData from '../../data/chapters.json';
import { useLocale } from '../utils/i18n';
import { pokemonSpriteUrl } from '../utils/sprite';
import { openQuickDex } from '../utils/quickDex';

const { isEn, t, tf, pokeName, typeName, regionName } = useLocale();

type EncounterWindow = {
  region: string;
  chapter: number;
  location: string;
  sourceKind: string;
  method: 'direct' | 'evolved';
  requires?: string[];
  rotation?: string[];
  phase?: string[];
  weather?: string[];
  questKey?: string;
};

type EvoLink = {
  id: number;
  nameZh: string;
  nameEn?: string;
  cond: string;
  condEn?: string;
};

type DexEntry = {
  id: number;
  num: number;
  nameZh: string;
  nameEn?: string;
  region: string;
  types: string[];
  typesZh?: string[];
  habitats: string[];
  habitatsEn?: string[];
  encounterWindows?: EncounterWindow[];
  captureRate?: number;
  catchPct?: number;
  evoFrom?: EvoLink | null;
  evoTo?: EvoLink[];
};

type ChapterInfo = { chapterNo: number; region: string; nameZh: string; nameEn?: string };
type WindowGroup = EncounterWindow & { key: string };

const dexList = ((pokedexFull as { list?: DexEntry[] }).list || []);
const dexById = new Map(dexList.map((entry) => [entry.id, entry]));
const chapterMap = new Map<number, ChapterInfo>();
for (const ch of (chaptersData as { chapters?: ChapterInfo[] }).chapters || []) chapterMap.set(ch.chapterNo, ch);

const regionOrder = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
const locationByChapterZh = new Map<number, string>();
for (const entry of dexList) {
  for (const habitat of entry.habitats || []) {
    const match = /^Ch\.(\d+)\s+([^（(]+)/.exec(habitat);
    if (match && !locationByChapterZh.has(Number(match[1]))) locationByChapterZh.set(Number(match[1]), match[2].trim());
  }
}

const query = ref('');
const regionFilter = ref('all');
const phaseFilter = ref('any');
const weatherFilter = ref('any');
const onlyMatching = ref(false);
const selectedId = ref(4);
const showAll = ref(false);
const weatherKeys = [...new Set(dexList.flatMap((entry) =>
  (entry.encounterWindows || []).flatMap((window) => window.weather || [])
))].sort();

const regionOptions = computed(() =>
  regionOrder.filter((key) =>
    dexList.some((entry) => entry.region === key || entry.encounterWindows?.some((w) => w.region === key))
  )
);

const matches = computed(() => {
  const q = query.value.trim().toLowerCase();
  return dexList
    .filter((entry) => {
      if (regionFilter.value !== 'all' && entry.region !== regionFilter.value &&
          !entry.encounterWindows?.some((w) => w.region === regionFilter.value)) return false;
      if (!q) return true;
      return String(entry.num) === q || String(entry.id) === q ||
        entry.nameZh.toLowerCase().includes(q) || (entry.nameEn || '').toLowerCase().includes(q);
    })
    .slice(0, 80);
});

const selected = computed(() => dexList.find((entry) => entry.id === selectedId.value) || matches.value[0] || null);
const spriteUrl = (id: number) => pokemonSpriteUrl(id);

function chapterLabel(chapterNo: number) {
  const ch = chapterMap.get(chapterNo);
  if (!ch) return `Ch.${chapterNo}`;
  const name = isEn.value ? ch.nameEn || ch.nameZh : ch.nameZh;
  return `${regionName(ch.region)} · Ch.${chapterNo} ${name}`;
}

function expandHabitat(habitat: string) {
  const match = /^Ch\.(\d+)\s+(.*)$/.exec(habitat);
  if (!match) return habitat;
  return `${chapterLabel(Number(match[1]))} · ${match[2]}`;
}

function habitatsFor(entry: DexEntry) {
  const list = isEn.value && entry.habitatsEn?.length ? entry.habitatsEn : entry.habitats;
  return list.map(expandHabitat);
}

function windowLocation(window: EncounterWindow, entry: DexEntry | null = selected.value) {
  const list = entry ? (isEn.value && entry.habitatsEn?.length ? entry.habitatsEn : entry.habitats) : [];
  const match = list
    .map((habitat) => /^Ch\.(\d+)\s+([^（(]+)/.exec(habitat))
    .find((value) => value && Number(value[1]) === window.chapter);
  if (match) return match[2].trim();
  return isEn.value ? window.location : (locationByChapterZh.get(window.chapter) || window.location);
}

const PHASE_ZH: Record<string, string> = { morning: '清晨', day: '白天', night: '夜晚' };
const PHASE_EN: Record<string, string> = { morning: 'Morning', day: 'Day', night: 'Night' };
const WEATHER_ZH: Record<string, string> = {
  clear: '无特殊天气', rain: '下雨', storm: '雷暴', sun: '大晴天', snow: '下雪', blizzard: '暴风雪',
  sand: '沙暴', fog: '起雾', ash: '火山灰', breeze: '微风', gale: '狂风', low: '低潮', high: '高潮'
};
const WEATHER_EN: Record<string, string> = {
  clear: 'Clear', rain: 'Rain', storm: 'Storm', sun: 'Sunny', snow: 'Snow', blizzard: 'Blizzard',
  sand: 'Sandstorm', fog: 'Fog', ash: 'Ash', breeze: 'Breeze', gale: 'Gale', low: 'Low tide', high: 'High tide'
};
const SOURCE_ZH: Record<string, string> = {
  wild: '野生', static: '定点', safari: '朋友狩猎', honey: '甜甜蜜树', feebas: '丑丑鱼轮换'
};
const SOURCE_EN: Record<string, string> = {
  wild: 'Wild', static: 'Static', safari: 'Friend Safari', honey: 'Honey Tree', feebas: 'Feebas spot'
};
const SOURCE_ORDER = ['wild', 'static', 'safari', 'honey', 'feebas'];

function phaseText(window: EncounterWindow) {
  const phases = window.phase || [];
  if (!phases.length) return '';
  if (phases.length >= 3) return t('全天', 'Any time');
  return phases.map((key) => (isEn.value ? PHASE_EN[key] || key : PHASE_ZH[key] || key))
    .join(isEn.value ? ' / ' : '、');
}

function weatherText(window: EncounterWindow) {
  const weather = window.weather || [];
  if (!weather.length) return '';
  if (weather.includes('clear') && weather.length >= 4) return t('任意天气', 'Any weather');
  return weather.map((key) => (isEn.value ? WEATHER_EN[key] || key : WEATHER_ZH[key] || key))
    .join(isEn.value ? ' / ' : '、');
}

function rotationText(window: EncounterWindow) {
  const rotation = window.rotation || [];
  if (!rotation.length) return '';
  const types = rotation.map((key) => typeName(key)).join(isEn.value ? ' / ' : '、');
  return isEn.value ? `Daily rotation: ${types} type` : `每日轮换：${types}系`;
}

function requireText(window: EncounterWindow) {
  return (window.requires || []).map((key) => {
    if (key.startsWith('quest:')) return isEn.value ? `After quest: ${key.slice(6)}` : `完成任务：${key.slice(6)}`;
    if (key.startsWith('tide:')) return isEn.value ? `Tide: ${key.slice(5)}` : `潮汐：${key.slice(5)}`;
    return key;
  }).join(isEn.value ? ', ' : '、');
}

function sourceText(window: EncounterWindow) {
  return (isEn.value ? SOURCE_EN[window.sourceKind] : SOURCE_ZH[window.sourceKind]) || window.sourceKind;
}

function restrictionCount(window: EncounterWindow) {
  let count = 0;
  if ((window.requires || []).length) count++;
  if ((window.rotation || []).length) count++;
  if ((window.phase || []).length && (window.phase || []).length < 3) count++;
  if ((window.weather || []).length && !(window.weather || []).includes('clear')) count++;
  if (window.method === 'evolved') count++;
  return count;
}

function weatherOptionLabel(key: string) {
  return (isEn.value ? WEATHER_EN[key] : WEATHER_ZH[key]) || key;
}

const hasCondition = computed(() =>
  regionFilter.value !== 'all' || phaseFilter.value !== 'any' || weatherFilter.value !== 'any'
);

function matchesCondition(window: EncounterWindow) {
  if (regionFilter.value !== 'all' && window.region !== regionFilter.value) return false;
  if (phaseFilter.value !== 'any' && (window.phase || []).length && !(window.phase || []).includes(phaseFilter.value)) return false;
  if (weatherFilter.value !== 'any' && (window.weather || []).length && !(window.weather || []).includes(weatherFilter.value)) return false;
  return true;
}

function candidatesFor(entry: DexEntry | null): WindowGroup[] {
  const map = new Map<string, WindowGroup>();
  for (const window of entry?.encounterWindows || []) {
    const key = [window.region, window.chapter, window.location, window.method, window.sourceKind,
      (window.requires || []).join(','), (window.rotation || []).join(',')].join('|');
    const previous = map.get(key);
    if (!previous) {
      map.set(key, {
        ...window, key,
        requires: [...(window.requires || [])],
        rotation: [...(window.rotation || [])],
        phase: [...(window.phase || [])],
        weather: [...(window.weather || [])]
      });
      continue;
    }
    const merge = (target: string[] | undefined, source: string[] | undefined) => {
      const set = new Set(target || []);
      for (const value of source || []) set.add(value);
      return [...set];
    };
    previous.phase = merge(previous.phase, window.phase);
    previous.weather = merge(previous.weather, window.weather);
  }
  return [...map.values()].sort((a, b) => {
    if (hasCondition.value && matchesCondition(a) !== matchesCondition(b)) return matchesCondition(a) ? -1 : 1;
    const sourceDiff = SOURCE_ORDER.indexOf(a.sourceKind) - SOURCE_ORDER.indexOf(b.sourceKind);
    if (sourceDiff) return sourceDiff;
    const methodDiff = (a.method === 'evolved' ? 1 : 0) - (b.method === 'evolved' ? 1 : 0);
    if (methodDiff) return methodDiff;
    const restrictionDiff = restrictionCount(a) - restrictionCount(b);
    if (restrictionDiff) return restrictionDiff;
    return a.chapter - b.chapter;
  });
}

type FamilyMember = {
  entry: DexEntry;
  role: 'pre' | 'current' | 'next';
  depth: number;
  cond?: string;
  condEn?: string;
};

function buildFamily(current: DexEntry): FamilyMember[] {
  const chain: FamilyMember[] = [];
  const seen = new Set<number>([current.id]);

  let cursor = current;
  let guard = 0;
  while (cursor.evoFrom?.id != null && guard++ < 6) {
    const link = cursor.evoFrom;
    const prev = dexById.get(link.id);
    if (!prev || seen.has(prev.id)) break;
    chain.unshift({ entry: prev, role: 'pre', depth: -guard, cond: link.cond, condEn: link.condEn });
    seen.add(prev.id);
    cursor = prev;
  }

  chain.push({ entry: current, role: 'current', depth: 0 });

  const queue: FamilyMember[] = [];
  for (const link of current.evoTo || []) {
    const next = dexById.get(link.id);
    if (!next || seen.has(next.id)) continue;
    queue.push({ entry: next, role: 'next', depth: 1, cond: link.cond, condEn: link.condEn });
    seen.add(next.id);
  }
  while (queue.length && chain.length < 12) {
    const member = queue.shift()!;
    chain.push(member);
    for (const link of member.entry.evoTo || []) {
      const next = dexById.get(link.id);
      if (!next || seen.has(next.id)) continue;
      queue.push({ entry: next, role: 'next', depth: member.depth + 1, cond: link.cond, condEn: link.condEn });
      seen.add(next.id);
    }
  }
  return chain;
}

const familyChain = computed<FamilyMember[]>(() => selected.value ? buildFamily(selected.value) : []);

type LeftItem = {
  entry: DexEntry;
  role?: FamilyMember['role'];
  cond?: string;
  condEn?: string;
};

const leftItems = computed<LeftItem[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) {
    return familyChain.value.map((member) => ({
      entry: member.entry, role: member.role, cond: member.cond, condEn: member.condEn
    }));
  }
  const seen = new Set<number>();
  const items: LeftItem[] = [];
  for (const mon of matches.value) {
    for (const member of buildFamily(mon)) {
      if (seen.has(member.entry.id)) continue;
      seen.add(member.entry.id);
      items.push({ entry: member.entry, role: member.role, cond: member.cond, condEn: member.condEn });
      if (items.length >= 80) break;
    }
    if (items.length >= 80) break;
  }
  return items;
});

watch(leftItems, (list) => {
  if (list.length && !list.some((item) => item.entry.id === selectedId.value)) {
    selectedId.value = list[0].entry.id;
  }
}, { immediate: true });

const candidates = computed(() => candidatesFor(selected.value));
const habitatsExpanded = computed(() => selected.value ? habitatsFor(selected.value) : []);
const matchCount = computed(() => candidates.value.filter(matchesCondition).length);
const candidateListLength = computed(() => onlyMatching.value ? matchCount.value : candidates.value.length);
const visibleCandidates = computed(() => {
  const list = onlyMatching.value ? candidates.value.filter(matchesCondition) : candidates.value;
  return showAll.value ? list : list.slice(0, 8);
});

function familyRoleText(role?: FamilyMember['role']) {
  if (!role) return '';
  if (role === 'current') return t('当前选择', 'Selected');
  return role === 'pre' ? t('进化前', 'Pre-evolution') : t('进化后', 'Evolution');
}

function familyCondText(member: Pick<FamilyMember, 'role' | 'cond' | 'condEn'>) {
  const cond = isEn.value ? member.condEn || member.cond : member.cond || member.condEn;
  if (!cond) return '';
  return member.role === 'pre'
    ? t(`进化至下一阶段：${cond}`, `Evolves to next stage: ${cond}`)
    : t(`由上一阶段进化：${cond}`, `Evolves from previous stage: ${cond}`);
}
</script>

<template>
  <div class="catch-wrap">
    <div class="catch-controls">
      <input
        v-model="query"
        class="pc-input"
        type="search"
        :placeholder="t('搜索宝可梦名称或编号', 'Search Pokémon by name or number')"
        :aria-label="t('搜索宝可梦', 'Search Pokémon')"
      />
      <select v-model="regionFilter" class="pc-select" :aria-label="t('当前地区', 'Current region')">
        <option value="all">{{ t('全部地区', 'All regions') }}</option>
        <option v-for="region in regionOptions" :key="region" :value="region">{{ regionName(region) }}</option>
      </select>
      <select v-model="phaseFilter" class="pc-select" :aria-label="t('当前时段', 'Current time of day')">
        <option value="any">{{ t('不限时段', 'Any time') }}</option>
        <option value="morning">{{ t('清晨', 'Morning') }}</option>
        <option value="day">{{ t('白天', 'Day') }}</option>
        <option value="night">{{ t('夜晚', 'Night') }}</option>
      </select>
      <select v-model="weatherFilter" class="pc-select" :aria-label="t('当前天气', 'Current weather')">
        <option value="any">{{ t('不限天气', 'Any weather') }}</option>
        <option v-for="key in weatherKeys" :key="key" :value="key">{{ weatherOptionLabel(key) }}</option>
      </select>
      <a
        class="catch-weather-link"
        href="https://pokecatchonline.com/weather/"
        target="_blank"
        rel="noopener noreferrer"
        :title="t('外链只在你点击时打开，不会自动请求。', 'Opens only when clicked; no automatic requests.')"
      >{{ t('查看天气预报（外链）', 'Open weather forecast (external)') }}</a>
      <label class="catch-match-toggle">
        <input v-model="onlyMatching" type="checkbox" />
        {{ t('只看符合当前条件', 'Only matching current conditions') }}
      </label>
    </div>

    <div class="catch-layout">
      <div class="catch-side">
        <div class="catch-side-title">
          {{ t('进化链形态', 'Evolution chain forms') }}
          <span class="subtle">{{ tf('共 {n} 个', '{n} forms', { n: leftItems.length }) }}</span>
        </div>
        <div class="catch-list" role="list" :aria-label="t('进化链形态列表', 'Evolution chain forms')">
          <button
            v-for="item in leftItems"
            :key="item.entry.id"
            type="button"
            role="listitem"
            class="catch-mon"
            :class="{ active: selectedId === item.entry.id }"
            :aria-pressed="selectedId === item.entry.id"
            :title="familyCondText(item)"
            @click="selectedId = item.entry.id; showAll = false"
          >
            <img
              :src="spriteUrl(item.entry.id)"
              :alt="pokeName(item.entry.id, item.entry.nameZh)"
              width="40"
              height="40"
              loading="lazy"
            />
            <span class="catch-mon-name">{{ pokeName(item.entry.id, item.entry.nameZh) }}</span>
            <span class="catch-mon-meta">
              <small>#{{ item.entry.num }}</small>
              <small v-if="familyRoleText(item.role)" class="catch-mon-role">{{ familyRoleText(item.role) }}</small>
            </span>
          </button>
          <span v-if="!leftItems.length" class="catch-empty">{{ t('没有匹配的进化链。', 'No matching evolution chains.') }}</span>
        </div>
      </div>

      <section v-if="selected" class="catch-detail">
        <header
          class="catch-head"
          role="button"
          tabindex="0"
          :aria-label="tf('查看{name}图鉴详情', 'Open Pokédex details for {name}', { name: pokeName(selected.id) })"
          :title="t('点击查看图鉴详情', 'Click to open Pokédex details')"
          @click="openQuickDex(selected.id)"
          @keydown.enter.prevent="openQuickDex(selected.id)"
          @keydown.space.prevent="openQuickDex(selected.id)"
        >
          <img :src="spriteUrl(selected.id)" :alt="pokeName(selected.id)" width="72" height="72" />
          <div class="catch-head-copy">
            <h2>{{ pokeName(selected.id) }}</h2>
            <div class="catch-types">
              <span
                v-for="(type, index) in selected.types"
                :key="type"
                class="pc-type-pill"
                :data-type="type"
              >{{ typeName(type, selected.typesZh?.[index]) }}</span>
            </div>
            <span class="catch-rate">
              {{ tf('野外捕获率 {rate}%', 'Wild catch rate {rate}%', { rate: selected.catchPct ?? 0 }) }}
            </span>
            <span class="catch-head-hint">{{ t('点击查看图鉴详情 →', 'Open Pokédex details →') }}</span>
          </div>
        </header>

        <h3>
          {{ t('推荐捕捉位置', 'Recommended catch locations') }}
          <span v-if="hasCondition" class="subtle">
            {{ tf('符合当前条件 {n} 处', '{n} match current conditions', { n: matchCount }) }}
          </span>
        </h3>
        <ol v-if="candidates.length" class="catch-locations">
          <li v-for="(window, index) in visibleCandidates" :key="window.key" class="catch-location">
            <div class="catch-location-head">
              <strong>{{ chapterLabel(window.chapter) }}</strong>
              <span class="pc-badge">{{ sourceText(window) }}</span>
              <span v-if="hasCondition && matchesCondition(window)" class="pc-badge pc-badge-ok">
                {{ t('符合当前条件', 'Matches now') }}
              </span>
              <span v-else-if="index === 0 && !hasCondition" class="pc-badge pc-badge-ok">{{ t('最推荐', 'Best') }}</span>
            </div>
            <div class="catch-location-place">{{ windowLocation(window) }}</div>
            <div class="catch-conditions">
              <span v-if="window.method === 'evolved'">{{ t('需由进化型在野外出现', 'Wild evolved form') }}</span>
              <span v-if="phaseText(window)">{{ phaseText(window) }}</span>
              <span v-if="weatherText(window)">{{ weatherText(window) }}</span>
              <span v-if="rotationText(window)">{{ rotationText(window) }}</span>
              <span v-if="requireText(window)">{{ requireText(window) }}</span>
            </div>
          </li>
        </ol>
        <p v-else class="catch-empty">
          {{ t('没有可刷出的野外记录，可参考下方图鉴来源。', 'No wild encounter records. See the Pokédex sources below.') }}
        </p>
        <button
          v-if="candidateListLength > 8"
          type="button"
          class="pc-btn"
          @click="showAll = !showAll"
        >
          {{ showAll ? t('收起位置', 'Show fewer') : tf('展开其余 {n} 处', 'Show {n} more', { n: candidateListLength - 8 }) }}
        </button>

        <h3>{{ t('图鉴来源（章节号已展开）', 'Pokédex sources (chapter labels expanded)') }}</h3>
        <ul class="catch-habitats">
          <li v-for="(habitat, index) in habitatsExpanded" :key="`${habitat}-${index}`">{{ habitat }}</li>
        </ul>
        <p v-if="!habitatsExpanded.length" class="catch-empty">{{ t('暂无图鉴来源记录。', 'No Pokédex sources recorded.') }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.catch-wrap { max-width: 1180px; margin-inline: auto; padding-block: 12px 24px; }
.catch-controls { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.catch-controls .pc-input { flex: 1 1 260px; max-width: 420px; }
.catch-controls .pc-select { flex: 0 1 160px; }
.catch-match-toggle {
  display: inline-flex; align-items: center; gap: 6px;
  min-height: 36px; cursor: pointer; font-size: var(--pc-fs-sm);
}
.catch-weather-link {
  display: inline-flex; align-items: center;
  min-height: 36px; padding: 0 10px;
  border: 1px solid var(--pc-border); border-radius: 6px;
  color: var(--vp-c-text-1); font-size: var(--pc-fs-sm); text-decoration: none;
}
.catch-weather-link:hover { border-color: var(--accent); color: var(--accent); }
.catch-detail h3 .subtle { margin-left: 8px; font-weight: 500; }
.catch-layout { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 16px; align-items: start; }
.catch-side { min-width: 0; }
.catch-side-title {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline;
  margin-bottom: 6px; font-weight: 700;
}
.catch-side-title .subtle { font-weight: 500; }
.catch-list {
  display: flex; flex-direction: column; gap: 4px;
  max-height: 620px; overflow-y: auto; padding: 6px;
  border: 1px solid var(--pc-border); border-radius: 8px; background: var(--pc-surface);
}
.catch-mon {
  display: flex; align-items: center; gap: 8px; width: 100%; min-height: 48px;
  padding: 4px 8px; border: 1px solid transparent; border-radius: 6px;
  background: transparent; color: var(--vp-c-text-1); cursor: pointer; text-align: start;
}
.catch-mon:hover { background: var(--vp-c-bg-soft); }
.catch-mon.active { border-color: var(--accent); background: var(--tint); font-weight: 700; }
.catch-mon img { flex: none; image-rendering: pixelated; }
.catch-mon-name { flex: 1 1 auto; min-width: 0; }
.catch-mon-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.catch-mon small { color: var(--pc-muted); }
.catch-mon-role { color: var(--accent); }
.catch-detail { min-width: 0; padding: 16px; border: 1px solid var(--pc-border); border-radius: 8px; background: var(--pc-surface); }
.catch-head {
  display: flex; align-items: center; gap: 12px; margin-bottom: 14px;
  border-radius: 8px; cursor: pointer; transition: background 0.15s ease;
}
.catch-head:hover,
.catch-head:focus-visible { background: var(--vp-c-bg-soft); outline: none; }
.catch-head:focus-visible { box-shadow: 0 0 0 2px var(--accent); }
.catch-head img { image-rendering: pixelated; }
.catch-head-copy { min-width: 0; }
.catch-head h2 { margin: 0 0 4px; font-size: var(--pc-fs-md); }
.catch-types { display: flex; flex-wrap: wrap; gap: 4px; }
.catch-rate { display: block; margin-top: 4px; color: var(--pc-muted); font-size: var(--pc-fs-sm); }
.catch-head-hint { display: inline-block; margin-top: 4px; color: var(--accent); font-size: var(--pc-fs-sm); }
.catch-detail h3 { margin: 18px 0 8px; font-size: var(--pc-fs-md); }
.catch-locations { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; counter-reset: location; }
.catch-location {
  position: relative; padding: 10px 12px 10px 44px;
  border: 1px solid var(--pc-border); border-radius: 6px; background: var(--vp-c-bg);
}
.catch-location::before {
  counter-increment: location; content: counter(location);
  position: absolute; left: 10px; top: 12px; width: 24px; height: 24px;
  display: grid; place-items: center; border-radius: 50%;
  background: var(--ink); color: white; font-size: 12px; font-weight: 800;
}
.catch-location-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.catch-location-place { margin-top: 4px; font-weight: 700; }
.catch-conditions { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 4px; color: var(--pc-muted); font-size: var(--pc-fs-sm); }
.catch-habitats { display: grid; gap: 5px; margin: 0; padding-left: 20px; line-height: 1.5; }
.catch-empty { color: var(--pc-muted); }
@media (max-width: 959px) {
  .catch-layout { grid-template-columns: minmax(0, 1fr); }
  .catch-list { flex-direction: row; flex-wrap: wrap; max-height: 220px; }
  .catch-mon { width: auto; flex: 1 1 150px; }
}
</style>
