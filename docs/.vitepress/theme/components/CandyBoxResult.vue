<script setup>
import { computed } from 'vue';
import dictionary from '../../data/en-dict.json';
import { useLocale } from '../utils/i18n';
import TeamAvatarStrip from './TeamAvatarStrip.vue';

const props = defineProps({ report: { type: Object, required: true } });
const { t, tf, typeName, pokeName } = useLocale();
const plan = computed(() => props.report.recommendation);
const receipt = computed(() => plan.value.selected);
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const num = value => fmt.format(value);
const signed = value => (value > 0 ? '+' : '') + num(value);
const percent = rate => num(100 * rate) + '%';
const items = computed(() => [
  ['rare', t('神奇糖果', 'Rare Candy')],
  ['xl', t('XL 经验糖', 'XL Exp. Candy')],
  ['big', t('特大经验糖', 'Mega XL Exp. Candy')]
]);
const slots = computed(() => [
  [t('单打', 'Singles'), plan.value.opening.single],
  [t('双打', 'Doubles'), plan.value.opening.double]
]);
const floors = computed(() => {
  const important = receipt.value.claims.filter(row => row.rare && row.floor !== 50 && row.paid < receipt.value.n);
  return [...new Set([48, 49, 50, ...important.map(row => row.floor)])].sort((a, b) => a - b);
});
function member(key) {
  const i = plan.value.order.indexOf(key);
  return (i + 1) + ' ' + pokeName(plan.value.team[i].id);
}
function names(keys) {
  return keys.map(member).join(' · ') || '—';
}

const normalize = name => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const moves = new Map(Object.entries(dictionary.moves).map(([zh, en]) => [normalize(en), [zh, en]]));
function moveName(key) {
  const typed = key.match(/^(judgment|techno-blast)-([a-z]+)$/);
  const row = moves.get(normalize(typed?.[1] ?? (key === 'vice-grip' ? 'vise-grip' : key)));
  const name = row ? t(...row) : key;
  return typed ? name + ' (' + typeName(typed[2]) + ')' : name;
}
const changes = computed(() => plan.value.proposed.flatMap(change =>
  ['restore', 'disable'].flatMap(action => (change[action] || []).map(k => ({
    key: change.key, move: moveName(k),
    action: action === 'restore' ? t('恢复', 'Enable') : t('禁用', 'Disable')
  })))));
</script>

<template>
  <section class="candy-report" data-candy="result" aria-live="polite">
    <header>
      <strong>{{ t('本次搜索推荐', 'Recommended in this search') }}<template v-if="report.tieImpact && report.tieImpact.state !== 'stable'"> · {{ t('仅按线性顺序', 'Linear order only') }}</template></strong>
      <span>{{ typeName(report.target.type) }} · {{ report.target.date }} · {{ report.night ? t('夜晚', 'Night') : t('白天', 'Day') }}</span>
    </header>
    <div class="summary">
      <span>{{ tf('从第 1 层开始 · 可用 {n} 只', 'From floor 1 · {n} eligible', { n: report.pool.available }) }}</span>
      <span>{{ tf('试算 {n} 个队序', '{n} orders tested', { n: report.work.orders }) }}</span>
      <span>{{ tf('独立复测 {n} 场', '{n} verification runs', { n: num(receipt.n) }) }}</span>
    </div>

    <div class="payout">
      <b>{{ t('每趟预计实收', 'Expected per run') }}</b>
      <div v-for="[key, label] in items" :key="key">
        <span>{{ label }}</span>
        <strong :data-reward="key">{{ num(receipt[key]) }}</strong>
      </div>
    </div>

    <div class="row-title">
      <b>{{ tf('组队顺序 · {n}/6', 'Party order · {n}/6', { n: plan.team.length }) }}</b>
      <span>{{ report.autoSwitch ? t('自动替换开启', 'Auto-switch on') : t('自动替换关闭', 'Auto-switch off') }}</span>
    </div>
    <div class="party" :style="{ '--size': plan.team.length }">
      <TeamAvatarStrip :ids="plan.team.map(m => m.id)" :names="plan.team.map(m => pokeName(m.id))"
        :shinies="plan.team.map(m => m.shiny)" show-order size="lg"
        :captions="plan.team.map(m => 'Lv.' + m.level + ' · R' + m.rank + (m.shiny ? ' · +' + m.shinyBonus + '%' : ''))" />
    </div>
    <table class="pc-table opening">
      <thead><tr><th scope="col">{{ t('首层', 'Floor 1') }}</th>
        <th scope="col">{{ t('首发', 'Lead') }}</th>
        <th scope="col">{{ report.autoSwitch ? t('后备（原队序）', 'Bench in party order') : t('后备顺序', 'Reserve order') }}</th>
      </tr></thead>
      <tbody><tr v-for="[label, opening] in slots" :key="label">
        <th scope="row">{{ label }}</th>
        <td>{{ names(opening.field) }}</td><td>{{ names(opening.bench) }}</td>
      </tr></tbody>
    </table>
    <div class="note">{{ report.autoSwitch
      ? t('序号对应上方队伍。后续换人随对手和存活情况变化。', 'Numbers refer to party slots. Later switches depend on opponents and survivors.')
      : t('按上方顺序上场，倒下后由下一只存活成员补位。', 'Members enter in party order. The next surviving member replaces a fainted one.') }}</div>

    <div class="row-title">
      <b>{{ t('关键层通过率', 'Floor clear rates') }}</b>
      <span>{{ tf('平均通过 {n} 层', 'Average clear · {n}F', { n: num(receipt.mean) }) }}</span>
    </div>
    <div class="reach">
      <div v-for="floor in floors" :key="floor" :data-floor="floor">
        <b>{{ floor }}F</b>
        <span class="track" aria-hidden="true"><i :style="{ width: percent(receipt.reach[floor].rate) }" /></span>
        <span>{{ num(receipt.reach[floor].count) }} / {{ num(receipt.n) }}</span>
        <strong>{{ percent(receipt.reach[floor].rate) }}</strong>
      </div>
    </div>
    <div class="note">{{ t('每 5 层领奖并回复。通过 48 或 49 层时只计至 45 层的奖励。第 50 层无需战斗，再领 5 颗神奇糖果和 5 颗特大经验糖。',
      'Rewards and healing occur every 5 floors. Clearing 48 or 49 pays through 45. Floor 50 adds 5 Rare Candy and 5 Mega XL Exp. Candy without a battle.') }}</div>
    <details>
      <summary>{{ t('查看每趟实收分布', 'Show reward distribution') }}</summary>
      <table class="pc-table">
        <thead><tr>
          <th scope="col">{{ t('末次领奖', 'Last reward') }}</th>
          <th scope="col">{{ t('场次', 'Runs') }}</th>
          <th scope="col">{{ t('神奇', 'Rare') }}</th><th scope="col">XL</th>
          <th scope="col">{{ t('特大', 'Mega XL') }}</th>
        </tr></thead>
        <tbody><tr v-for="out in receipt.outcomes" :key="out.last">
          <th scope="row">{{ out.last ? out.last + 'F' : t('未领奖', 'None') }}</th>
          <td>{{ num(out.count) }}</td><td>{{ out.rare }}</td><td>{{ out.xl }}</td><td>{{ out.big }}</td>
        </tr></tbody>
      </table>
    </details>

    <div class="row-title"><b>{{ t('招式设置', 'Move settings') }}</b></div>
    <div v-if="!plan.changes.length" data-candy="keep">
      {{ t('保留当前禁招。未发现明确改善。', 'Keep your current moves. No clear gain was found.') }}
    </div>
    <template v-if="plan.adjusted">
      <div v-for="c in changes" :key="c.key + c.move" class="move" data-candy="move">
        <b>{{ plan.changes.length ? t('建议', 'Suggested') : t('仅作对照', 'Comparison only') }}</b>
        {{ member(c.key) }} · {{ c.action }} {{ c.move }}
      </div>
      <table class="pc-table comparison">
        <thead><tr>
          <th scope="col">{{ t('每趟', 'Per run') }}</th><th scope="col">{{ t('原设置', 'Current') }}</th>
          <th scope="col">{{ t('调整后', 'Edited') }}</th><th scope="col">{{ t('增量', 'Change') }}</th>
        </tr></thead>
        <tbody><tr v-for="[key, label] in items" :key="key" :data-change="key">
          <th scope="row">{{ label }}</th>
          <td>{{ num(plan.baseline[key]) }}</td><td>{{ num(plan.adjusted[key]) }}</td>
          <td>{{ signed(plan.delta[key]) }}</td>
        </tr></tbody>
      </table>
      <div class="note">{{ tf('同队同序，各复测 {n} 场。仅供参考，不会更改游戏存档。',
        'Same order and seeds, {n} runs per setup. No changes are made to your save.', { n: num(receipt.n) }) }}</div>
    </template>
  </section>
</template>

<style scoped>
.candy-report {
  container: candy-result / inline-size;
  margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--keyline);
  min-width: 0; font-size: 14px; font-variant-numeric: tabular-nums; line-height: 1.55;
}
header, .summary, .row-title { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 14px; }
header, .row-title { justify-content: space-between; }
header strong { font-size: 18px; }
header span, .row-title span { font-weight: 650; color: var(--accent); }
.summary, .note { font-size: 13px; color: var(--vp-c-text-2); }
.summary { margin-top: 3px; }
.payout {
  display: grid; grid-template-columns: repeat(4, 1fr); align-items: center; gap: 10px;
  margin-top: 14px; padding: 12px 14px; background: var(--tint);
  border-block: 1px solid var(--keyline);
}
.payout div { display: grid; padding-left: 12px; border-left: 1px solid var(--keyline); }
.payout span { font-size: 13px; color: var(--vp-c-text-2); }
.payout strong { font-size: 21px; letter-spacing: -.03em; }
.payout div:first-of-type strong, .move b, .reach strong { color: var(--accent); }
.row-title { margin: 18px 0 8px; }
.row-title b { font-size: 16px; }
.party { max-width: calc(var(--size) * 188px); margin-bottom: 12px; }
.candy-report .pc-table :is(th, td) {
  font-size: 13px; padding: 7px 9px; white-space: normal; text-align: right;
  border: 0; border-bottom: 1px solid var(--pc-border); overflow-wrap: anywhere;
}
.candy-report .pc-table th:first-child, .candy-report .opening :is(th, td) { text-align: left; }
.candy-report .pc-table + .note { margin-top: 8px; }
.opening th:first-child { width: 12%; white-space: nowrap; }
.opening th:nth-child(2) { width: 31%; }
.reach { display: grid; gap: 6px; margin: 8px 0; }
.reach > div { display: grid; grid-template-columns: 3em 1fr 8.5em 5em; gap: 10px; align-items: center; text-align: right; }
.reach b { text-align: left; }
.track { background: var(--pc-border); border-radius: 5px; overflow: hidden; }
.track i { display: block; height: 8px; background: var(--accent); border-radius: 5px; }
.reach [data-floor="50"] .track i { background: var(--pc-warn); }
.candy-report details { margin-top: 10px; }
.candy-report summary { cursor: pointer; color: var(--vp-c-brand-1); font-weight: 600; }
.move { margin: 6px 0; }
.move b { margin-right: 6px; }
@container candy-result (max-width: 560px) {
  .payout { grid-template-columns: repeat(3, minmax(0, 1fr)); padding: 10px; gap: 6px; align-items: end; }
  .payout b { grid-column: 1 / -1; }
  .payout div { padding-left: 0; border: 0; }
  .payout span { font-size: 12px; }
  .payout strong { font-size: 18px; }
  .reach > div { grid-template-columns: 2.6em 1fr auto 4.4em; gap: 6px; font-size: 13px; }
  .candy-report .pc-table :is(th, td) { font-size: 12px; padding: 6px 4px; }
  .opening th:nth-child(2) { width: 32%; }
  .candy-report .opening th:first-child { width: 20%; white-space: nowrap; }
}
</style>
