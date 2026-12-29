<script setup lang="ts">
import { computed, ref } from 'vue';
import { useLocale } from '../utils/i18n';
import PokedexSprite from './PokedexSprite.vue';
import route from '../../data/growth-route-v8.json';

type Build = { id: number; r: number; t: number; taste?: string; penalty?: string; pct?: number };
type Step = {
  key: string; mode: 'league' | 'zone'; region: string | null; foeId: number | null;
  tier: number; gemType: string | null; builds: Build[]; wins: number; trials: number; winRate: number;
};

const { t, tf, pokeName, typeName, isEn } = useLocale();
const filter = ref<'all' | 'league' | 'zone'>('all');
const query = ref('');
const visible = ref(40);
const expanded = ref(new Set<string>());
const toggle = (key: string) => {
  const next = new Set(expanded.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expanded.value = next;
};
const expandAll = () => { expanded.value = new Set(filtered.value.map((s) => s.key)); };
const collapseAll = () => { expanded.value = new Set(); };
const steps = route.steps as Step[];
const pct = (n: number) => n.toFixed(1) + '%';
const gemLabel = (type: string | null) => (type ? typeName(type as any) : '');
const stepName = (step: Step) => {
  if (step.mode === 'league') {
    const region = step.region === 'kanto' ? '关都' : step.region === 'johto' ? '城都'
      : step.region === 'hoenn' ? '丰缘' : step.region === 'sinnoh' ? '神奥'
      : step.region === 'unova' ? '合众' : step.region === 'kalos' ? '卡洛斯' : step.region;
    return tf('{region}联盟 · 精英 {tier}', '{region} League · Elite {tier}', { region: region ?? '', tier: step.tier });
  }
  return tf('{name} · 精英 {tier}', '{name} · Elite {tier}', { name: pokeName(step.foeId ?? 0), tier: step.tier });
};
const filtered = computed(() => steps.filter((step) => {
  if (filter.value !== 'all' && step.mode !== filter.value) return false;
  const q = query.value.trim().toLowerCase();
  if (!q) return true;
  return step.key.toLowerCase().includes(q) || stepName(step).toLowerCase().includes(q)
    || step.builds.some((b) => pokeName(b.id).toLowerCase().includes(q) || String(b.id) === q);
}));
const shown = computed(() => filtered.value.slice(0, visible.value));
const tasteText = (b: Build) => (b.t ? `+${b.pct ?? 0}%` : '');
</script>

<template>
  <section class="gr8" data-growth-v8>
    <header>
      <div>
        <strong>{{ t('当前版本养成与通关路线', 'Current-version clear roadmap') }}</strong>
        <span class="pc-meta">
          {{ tf('游戏 {v} · 每队最多 1 只传说/幻兽 · 全部阵容按当前引擎 1,000 场复核', 'Game {v} · At most 1 Legendary/Mythical per team · Every lineup verified with 1,000 trials', { v: route.gameVersion }) }}
        </span>
      </div>
      <div class="gr8-stats">
        <span class="pc-badge pc-badge-ok">{{ tf('{n} 关已求解', '{n} clears solved', { n: route.summary.steps }) }}</span>
        <span class="pc-meta">{{ tf('联盟 {a} · 区域精英 {b}', 'Leagues {a} · Zone elites {b}', { a: route.summary.leagues, b: route.summary.zones }) }}</span>
        <span class="pc-meta">{{ tf('胜率 {a}% – {b}%', 'Win rate {a}% – {b}%', { a: route.summary.minWinRate, b: route.summary.maxWinRate }) }}</span>
      </div>
    </header>
    <p class="gr8-note">
      {{ t('本路线基于站点当前战斗引擎、联盟与精英推荐数据重新求解，按旧版通关顺序给出每关的合法阵容与练度目标；不再沿用 v0.5.22 的多传说联盟配置，也不包含旧版的 16 周资源日历。', 'Solved with the site’s current battle engine and recommendation data. It keeps the historical clear order but replaces every lineup with current-rule legal builds; the legacy 16-week resource calendar is not reused.') }}
    </p>
    <div class="gr8-controls">
      <div class="pc-seg" role="group" :aria-label="t('关卡类型', 'Clear type')">
        <button v-for="[key,label] in [['all',t('全部','All')],['league',t('联盟','Leagues')],['zone',t('区域精英','Zone elites')]] as const"
          :key="key" type="button" class="pc-seg-btn" :class="{active:filter===key}" :aria-pressed="filter===key" @click="filter=key;visible=40">
          {{ label }}
        </button>
      </div>
      <input v-model="query" type="search" :placeholder="t('搜索关卡或宝可梦…','Search a clear or Pokémon…')" :aria-label="t('搜索关卡','Search clears')" @input="visible=40" />
      <button type="button" class="gr8-toggle" @click="expandAll">{{ t('全部展开','Expand all') }}</button>
      <button type="button" class="gr8-toggle" @click="collapseAll">{{ t('全部收起','Collapse all') }}</button>
    </div>
    <div v-if="!shown.length" class="gr8-empty">{{ t('没有匹配的关卡。','No matching clears.') }}</div>
    <ol class="gr8-list">
      <li v-for="(step, i) in shown" :key="step.key" class="gr8-step" :data-step="step.key">
        <div class="gr8-head">
          <span class="gr8-no">{{ i + 1 }}</span>
          <strong>{{ stepName(step) }}</strong>
          <span v-if="step.gemType" class="pc-badge pc-badge-purple">{{ gemLabel(step.gemType) }}</span>
          <span class="pc-badge" :class="{'pc-badge-ok':step.winRate>=10}">{{ pct(step.winRate) }}</span>
          <span class="pc-meta">{{ tf('{w} / {n} 胜', '{w} / {n} wins', { w: step.wins, n: step.trials }) }}</span>
          <button type="button" class="gr8-toggle" :aria-expanded="expanded.has(step.key)" @click="toggle(step.key)">
            {{ expanded.has(step.key) ? t('收起阵容','Hide team') : t('展开阵容','Show team') }}
            <span aria-hidden="true">{{ expanded.has(step.key) ? '▴' : '▾' }}</span>
          </button>
        </div>
        <div v-if="expanded.has(step.key)" class="gr8-team">
          <span v-for="b in step.builds" :key="b.id" class="gr8-mon" :title="pokeName(b.id)">
            <PokedexSprite :mon-id="b.id" alt="" loading="lazy" />
            <b>{{ pokeName(b.id) }}</b>
            <small>R{{ b.r }}<template v-if="b.t"> · {{ tasteText(b) }}</template></small>
          </span>
        </div>
      </li>
    </ol>
    <button v-if="shown.length < filtered.length" type="button" class="pc-btn" @click="visible+=60">
      {{ tf('继续显示（还剩 {n} 关）', 'Show more ({n} left)', { n: filtered.length - shown.length }) }}
    </button>
  </section>
</template>

<style scoped>
.gr8 { font-size:14px; line-height:1.55; overflow-wrap:anywhere; }
.gr8 header { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; flex-wrap:wrap; }
.gr8 header > div:first-child { display:grid; gap:2px; }
.gr8 header strong { font-size:17px; }
.gr8-stats { display:flex; align-items:center; gap:8px 12px; flex-wrap:wrap; }
.gr8-note { margin:8px 0; font-size:13px; color:var(--vp-c-text-2); }
.gr8-controls { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin:10px 0; }
.gr8-controls input { flex:1 1 220px; min-height:36px; padding:6px 10px; border:1px solid var(--pc-border); border-radius:8px; background:var(--pc-surface); color:inherit; font:inherit; }
.gr8-empty { padding:16px 0; color:var(--vp-c-text-2); }
.gr8-list { list-style:none; padding:0; margin:0; display:grid; gap:8px; }
.gr8-step { border:1px solid var(--pc-border); border-radius:10px; padding:10px 12px; background:var(--pc-surface); }
.gr8-head { display:flex; align-items:center; gap:6px 10px; flex-wrap:wrap; }
.gr8-toggle { margin-left:auto; min-height:30px; padding:4px 10px; border:1px solid var(--pc-border); border-radius:7px; background:var(--pc-surface); color:var(--accent); font:inherit; font-size:13px; font-weight:650; cursor:pointer; }
.gr8-controls .gr8-toggle { margin-left:0; }
.gr8-toggle:hover { background:var(--tint); }
.gr8-no { display:inline-flex; align-items:center; justify-content:center; min-width:24px; height:24px; border-radius:6px; background:var(--tint); color:var(--accent); font-weight:750; }
.gr8-team { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr)); gap:6px; margin-top:8px; }
.gr8-mon { display:flex; align-items:center; gap:6px; background:var(--vp-c-bg-soft); border-radius:7px; padding:4px 6px; }
.gr8-mon img { width:34px; height:34px; object-fit:contain; flex:none; }
.gr8-mon b { font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.gr8-mon small { margin-left:auto; font-size:12px; color:var(--vp-c-text-2); white-space:nowrap; }
</style>
