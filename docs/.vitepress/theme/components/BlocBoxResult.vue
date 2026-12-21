<script setup lang="ts">
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';
import { flavors, lootTable } from '../utils/blocBoxRewards.mjs';
import dictionary from '../../data/en-dict.json';
import PokemonSlot from './PokemonSlot.vue';

type Member = {
  id: number; key: string; level: number; rank: number; shiny: boolean; shinyBonus: number;
  up: Record<string, number>; h: string; ban: string[];
};
type Change = { key: string; restore: string[]; disable: string[] };
type Yield = { blocks: number; rainbow: number; colors: Record<string, number> };
type Report = {
  target: { id: number; date: string; flavor: string };
  scout: { orders: number };
  recommended: {
    team: Member[]; changes: Change[]; baseline: Yield;
    selected: Yield & { n: number; reach: number[] };
  };
};

const props = defineProps<{ report: Report }>();
const { t, tf, pokeName, typeName } = useLocale();
const plan = computed(() => props.report.recommended);
const stats = computed(() => plan.value.selected);
const flavorNames = computed<Record<string, string>>(() => ({
  atk: t('辣', 'Spicy'), def: t('酸', 'Sour'), spa: t('涩', 'Dry'),
  spd: t('苦', 'Bitter'), spe: t('甜', 'Sweet'), all: t('全色', 'Mixed')
}));
const label = (key: string) => flavorNames.value[key];
const number = (n: number) => String(Number(n.toFixed(4)));
const delta = (n: number) => (n > 0 ? '+' : '') + number(n);
const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const names = new Map(Object.entries(dictionary.moves).map(([zh, en]) => [normalize(en), [zh, en]]));
function moveName(key: string) {
  const [, base, type] = /^(judgment|techno-blast)-([a-z]+)$/.exec(key) ?? [];
  const name = names.get(normalize(base || (key === 'vice-grip' ? 'vise-grip' : key)));
  if (!name) return key;
  return t(name[0], name[1]) + (type ? ' · ' + typeName(type) : '');
}
const changes = computed(() => plan.value.changes.map(change => {
  const index = plan.value.team.findIndex(m => m.key === change.key);
  return { ...change, position: index + 1, name: pokeName(plan.value.team[index].id) };
}).sort((a, b) => a.position - b.position));

const thresholds = computed(() => {
  const { reach, n } = stats.value;
  return lootTable(props.report.target).slice(1).map(({ stage, blocks, rainbow }) => ({
    stage, blocks, rainbow, percentage: number(100 * reach[stage]) + '%',
    hits: Math.round(n * reach[stage])
  }));
});
const visible = computed(() => {
  const { n } = stats.value;
  const rows = thresholds.value;
  const lastCertain = rows.filter(r => r.hits === n).length;
  const reached = rows.filter(r => r.hits > 0).length;
  return rows.slice(Math.max(0, lastCertain - 1), reached + 1);
});
const orderText = computed(() => plan.value.team.length === 10
  ? t('1–3 位为首发，4–10 位也按编号排列。全员同时攻击，换位可能改变实收。',
    'Lead with slots 1–3 and keep slots 4–10 in order. Everyone attacks together. Swapping positions can change rewards.')
  : t('未满十人也可挑战。按所示顺序出场，全员同时攻击。',
    'A party under ten can enter. Keep the order shown. Everyone attacks together.'));
</script>

<template>
  <section class="bloc-result" aria-labelledby="bloc-result-title">
    <div class="result-heading">
      <strong id="bloc-result-title">{{ t('本次搜索推荐', 'Recommended in this search') }}</strong>
      <span>{{ pokeName(report.target.id) }} · {{ report.target.date }} · {{ label(report.target.flavor) }}</span>
    </div>

    <div class="payout">
      <div class="totals">
        <div>{{ t('场均普通方块', 'Regular per run') }} <strong class="regular">{{ number(stats.blocks) }}</strong></div>
        <div><i class="rainbow" aria-hidden="true"></i>{{ t('场均虹色方块', 'Rainbow per run') }}
          <strong class="rainbow-value">{{ number(stats.rainbow) }}</strong></div>
      </div>
      <div class="flavors">
        <div v-for="f in flavors" :key="f" :data-flavor="f">
          <span><i aria-hidden="true"></i>{{ label(f) }}</span>
          <b>{{ number(stats.colors[f]) }}</b>
        </div>
      </div>
    </div>

    <div class="section-heading">
      <b>{{ t('出战顺序', 'Party order') }} · {{ plan.team.length }}/10</b>
      <span>{{ tf('已比较 {n} 支有序队', '{n} lineups compared', { n: report.scout.orders }) }}</span>
    </div>
    <p class="order-note">{{ orderText }}</p>
    <div class="roster">
      <PokemonSlot v-for="(m, i) in plan.team" :key="m.key"
        :slot-no="i + 1" :id="m.id" :name="pokeName(m.id)" :shiny="m.shiny"
        :caption="'Lv.' + m.level + ' · R' + m.rank" variant="avatar" size="md" />
    </div>

    <a v-if="changes.length" class="jump-edits" href="#bloc-edits">
      {{ t('以上收益已计入招式调整，查看操作 ↓', 'Estimates include move changes. See steps ↓') }}
    </a>
    <div class="section-heading">
      <b>{{ t('达档概率', 'Chance to reach each stage') }}</b>
      <span>{{ tf('独立复测 {n} 场', '{n} independent runs', { n: stats.n }) }}</span>
    </div>
    <div v-for="row in visible" :key="row.stage" class="threshold" :data-stage="row.stage">
      <b>{{ tf('至少 {n} 阶', 'Stage {n}+', { n: row.stage }) }}</b>
      <span class="bar" aria-hidden="true"><i :style="{ width: row.percentage }"></i></span>
      <strong>{{ row.percentage }}</strong>
      <span class="stage-loot">{{ tf('{b} 普通 · {r} 虹', '{b} regular · {r} rainbow',
        { b: row.blocks, r: row.rainbow }) }}</span>
    </div>
    <details class="all-stages">
      <summary>{{ t('查看全部档位与累计奖励', 'All stages and cumulative rewards') }}</summary>
      <div v-for="row in thresholds" :key="row.stage" class="stage-line">
        <span>{{ tf('第 {n} 阶', 'Stage {n}', { n: row.stage }) }}</span>
        <span>{{ row.hits }}/{{ stats.n }} · {{ row.percentage }}</span>
        <span>{{ tf('{b} 普通 · {r} 虹', '{b} regular · {r} rainbow', { b: row.blocks, r: row.rainbow }) }}</span>
      </div>
    </details>

    <div v-if="changes.length" id="bloc-edits" class="edits">
      <b>{{ t('建议的招式调整', 'Suggested move changes') }}</b>
      <div v-for="change in changes" :key="change.key" class="edit">
        <strong>{{ change.position }} · {{ change.name }}</strong>
        <span v-if="change.restore.length">{{ t('恢复', 'Enable') }} {{ change.restore.map(moveName).join(' / ') }}</span>
        <span v-if="change.disable.length">{{ t('禁用', 'Disable') }} {{ change.disable.map(moveName).join(' / ') }}</span>
      </div>
      <p>{{ tf('同队调整后，场均普通 {b}，虹色 {r}。上方已计入这组调整，需在游戏内手动操作。',
        'With these changes, regular blocks per run change by {b} and rainbow by {r}. The estimates above include them. Apply them manually in game.',
        { b: delta(stats.blocks - plan.baseline.blocks), r: delta(stats.rainbow - plan.baseline.rainbow) }) }}</p>
    </div>
    <p v-else class="no-edit">{{ t('保留当前禁招设置。', 'Keep your current move settings.') }}</p>
    <details class="training">
      <summary>{{ t('核对 Box 个体与口味', 'Check Box entries and flavors') }}</summary>
      <div v-for="(m, i) in plan.team" :key="m.key" class="member">
        <strong>{{ i + 1 }} · {{ pokeName(m.id) }}</strong>
        <span>Box #{{ Number(m.key.split(':')[1]) + 1 }}</span>
        <span>{{ m.shiny ? tf('异色 · 图鉴 +{n}%', 'Shiny · Dex +{n}%', { n: m.shinyBonus }) : t('普通色', 'Regular') }}</span>
        <span v-for="(value, key) in m.up" :key="key">{{ label(String(key)) }} {{ value }}</span>
        <span v-if="m.h">{{ tf('忌{f}', 'Dislikes {f}', { f: label(m.h) }) }}</span>
        <span v-if="m.ban.length">{{ t('禁用', 'Disabled') }} {{ m.ban.map(moveName).join(' / ') }}</span>
      </div>
    </details>
    <p class="method">{{ t('优先比较虹色，再看普通方块和达档概率。结果为本次抽样估计，实际每场可能不同。',
      'Ranked by rainbow blocks, then regular blocks and stage chances. These are sample estimates. Individual runs vary.') }}</p>
  </section>
</template>

<style scoped>
.bloc-result {
  margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--keyline);
  min-width: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; color: var(--vp-c-text-1);
}
.result-heading, .section-heading, .member, .edit { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; }
.result-heading, .section-heading { justify-content: space-between; }
.result-heading strong { font-size: 17px; color: var(--accent); }
.section-heading { margin-top: 18px; font-size: 15px; }
.result-heading span, .section-heading span, .bloc-result .method, .stage-loot, .member { font-size: 13px; color: var(--vp-c-text-2); }
.payout { margin-top: 10px; border: 1px solid var(--keyline); border-radius: 8px; overflow: hidden; }
.totals, .flavors { display: grid; align-items: stretch; }
.totals { grid-template-columns: 1fr 1fr; background: var(--tint); }
.totals div { display: flex; gap: 2px 8px; align-items: center; flex-wrap: wrap; padding: 10px 14px; }
.totals strong { margin-left: auto; font-size: 22px; line-height: 1.3; color: var(--accent); }
.flavors { grid-template-columns: repeat(5, minmax(0,1fr)); text-align: center; font-size: 13px; }
.flavors div { display: grid; gap: 3px; padding: 10px 0; }
.flavors span { display: flex; gap: 5px; justify-content: center; align-items: center; }
.flavors b { font-size: 15px; }
.payout div + div { border-inline-start: 1px solid var(--keyline); }
.payout .flavors { border: 0; border-top: 1px solid var(--keyline); }
.payout i { display: inline-block; width: 11px; height: 11px; border-radius: 3px; box-shadow: inset 0 -2px #0002; }
[data-flavor="atk"] i { background: #f06156; }
[data-flavor="def"] i { background: #e7b62c; }
[data-flavor="spa"] i { background: #4a8ee5; }
[data-flavor="spd"] i { background: #47ad79; }
[data-flavor="spe"] i { background: #ec77ad; }
.rainbow { background: linear-gradient(135deg,#f06156,#f8cd4a,#47ad79,#4a8ee5,#cd63e4); }
.threshold { display: grid; grid-template-columns: 6em minmax(24px,1fr) 5.5em 11em; align-items: center; gap: 8px; padding: 6px 0; }
.threshold strong, .stage-loot { text-align: right; }
.bar, .bar i { height: 7px; border-radius: 10px; }
.bar { background: var(--keyline); }
.bar i { display: block; background: var(--accent); }
.bloc-result summary { cursor: pointer; padding: 8px 0; color: var(--accent); font-weight: 600; }
.bloc-result summary:focus-visible { outline: 2px solid var(--accent); }
.stage-line { display: grid; grid-template-columns: 1fr 1.4fr 1.2fr; gap: 4px 10px; font-size: 13px; }
.stage-line, .member { padding: 6px 0; border-top: 1px solid var(--keyline); }
.member strong { color: var(--vp-c-text-1); }
.roster { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 6px; }
.roster :deep(.ps-avatar-chip) {
  width: 100%; min-width: 0; padding: 16px 3px 8px; box-shadow: none; background: var(--vp-c-bg-soft);
  border: 0; border-radius: 5px; border-bottom: 3px solid var(--keyline);
}
.roster :deep(.ps-avatar-chip:nth-child(-n+3)) { border-color: var(--accent); background: var(--tint); }
.roster :deep(.ps-avatar-idx) { inset: 5px auto auto 5px; background: var(--ink); opacity: 1; color: white; border-radius: 4px; min-width: 19px; }
.roster :deep(.ps-avatar-name), .roster :deep(.ps-avatar-name-text), .roster :deep(.ps-avatar-cap) {
  white-space: normal; overflow-wrap: anywhere; font-size: 13px; color: var(--vp-c-text-1); max-width: 100%;
}
.jump-edits { display: inline-block; margin-top: 8px; color: var(--accent); }
.edits { scroll-margin-top: 130px; margin-top: 12px; padding: 10px 12px; background: var(--tint); border-inline-start: 3px solid var(--accent); }
.edit { padding-top: 6px; }
.bloc-result p { margin: 6px 0 10px; line-height: 1.55; }
.bloc-result .no-edit { margin: 10px 0 0; }
@container boss (max-width: 560px) {
  .totals div { padding: 8px 10px; font-size: 13px; gap: 3px; }
  .totals strong { width: 100%; }
  .threshold { grid-template-columns: auto minmax(20px,1fr) auto; gap: 1px 8px; }
  .stage-loot { grid-column: 1 / -1; }
  .roster { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .stage-line { grid-template-columns: auto 1fr; }
  .stage-line span + span { text-align: right; }
  .stage-line span:last-child { grid-column: 1 / -1; }
}
@container boss (max-width: 400px) {
  .flavors span { flex-direction: column; gap: 3px; }
  .flavors b { font-size: 13px; }
  .roster { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
</style>
