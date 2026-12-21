<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import data from '../../data/candy-guide.json';
import { useLocale } from '../utils/i18n';

const props = defineProps({ box: { type: Object, required: true }, selection: Object });
const emit = defineEmits(['change', 'selection']);
const { t, tf, typeName } = useLocale();
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });
const today = ref(calendar.format(new Date()));
const saved = props.selection;
const followToday = saved && saved.date === saved.today && saved.today !== today.value;
const date = ref(followToday ? today.value : saved?.date ?? today.value);
const theme = ref(followToday ? '' : saved?.theme ?? '');
const night = ref(saved?.night ?? false);
const access = ref('');
const hypothetical = computed(() => !!date.value && date.value !== today.value);
const occupied = computed(() => props.box.factoryIndices !== undefined);
const busy = computed(() => !hypothetical.value && (occupied.value || access.value === 'running'));
const excluded = computed(() => {
  const mons = props.box.mons;
  const away = mons.filter(m => m.source === 'box' && m.away).length;
  const under = mons.filter(m => m.source === 'under').length;
  const daycare = mons.filter(m => m.source === 'daycare').length;
  return { away, under, daycare };
});

let timer;
function refreshDate() {
  const current = calendar.format(new Date());
  if (current === today.value) return;
  const follow = date.value === today.value;
  today.value = current;
  if (follow) {
    date.value = current;
    theme.value = '';
  }
}
onMounted(() => {
  timer = setInterval(refreshDate, 60000);
  window.addEventListener('focus', refreshDate);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  window.removeEventListener('focus', refreshDate);
});
watch([date, today], () => { access.value = ''; });
watch([date, today, theme, night, access, occupied], () => {
  emit('selection', { date: date.value, today: today.value, theme: theme.value, night: night.value });
  const ready = access.value === 'ready' && !busy.value;
  const target = ready && theme.value && date.value
    ? { type: theme.value, date: date.value, fromFloor: 1 } : null;
  const context = {
    snapshot: hypothetical.value ? 'new-day' : 'now',
    unlocked: ready ? true : access.value === 'locked' ? false : null,
    factoryRunning: busy.value ? true : ready ? false : null,
    playedToday: access.value === 'spent'
  };
  if (target && !hypothetical.value) context.todayType = theme.value;
  emit('change', { target, context, night: night.value });
}, { immediate: true });
</script>

<template>
  <div class="candy-settings">
    <div class="fields">
      <label>
        {{ t('属性主题', 'Factory type') }}
        <select v-model="theme" class="pc-select" data-candy="type">
          <option value="">{{ t('选择属性', 'Select type') }}</option>
          <option v-for="row in data.types" :key="row.type" :value="row.type">{{ typeName(row.type, row.zh) }}</option>
        </select>
      </label>
      <label>
        {{ t('游戏日期（巴黎）', 'Game date (Paris)') }}
        <input v-model="date" type="date" class="pc-input" data-candy="date" required />
      </label>
      <label>
        {{ t('时段', 'Time of day') }}
        <select v-model="night" class="pc-select" data-candy="time">
          <option :value="false">{{ t('白天', 'Day') }}</option>
          <option :value="true">{{ t('夜晚', 'Night') }}</option>
        </select>
      </label>
    </div>

    <div v-if="!date" class="notice" role="status">{{ t('请选择挑战日期。', 'Select a date.') }}</div>
    <template v-else-if="hypothetical">
      <div class="day-label">
        <strong>{{ t('假设日期', 'Hypothetical date') }}</strong>
        <button type="button" @click="date = today">{{ tf('回到今天 · {date}', 'Today · {date}', { date: today }) }}</button>
      </div>
      <div v-if="occupied" class="note">{{ t('导入时工厂正在运行。本次试算仅在下方确认后释放工厂成员。',
        'A run was active at import. Confirm below to release its team for this simulation.') }}</div>
      <label class="confirm">
        <input type="checkbox" v-model="access" true-value="ready" false-value="" data-candy="assume" />
        <span>{{ t('假设当天为所选主题，工厂已解锁、上一趟已结束，可从第 1 层开新一趟。',
          'Assume this type is active on that date, the factory is unlocked, the last run has ended and a new run can start on floor 1.') }}</span>
      </label>
    </template>
    <template v-else>
      <div class="day-label">
        <strong>{{ t('今日挑战', 'Today’s run') }}</strong>
        <span>{{ t('按游戏内显示选择主题。', 'Use the type shown in the game.') }}</span>
      </div>
      <label v-if="!occupied" class="entry">
        {{ t('开局条件', 'Entry status') }}
        <select v-model="access" class="pc-select" data-candy="entry">
          <option value="">{{ t('请确认能否开新一趟', 'Can you start a run?') }}</option>
          <option value="ready">{{ t('已解锁且可开新一趟', 'Unlocked and ready') }}</option>
          <option value="running">{{ t('已有挑战进行中', 'Run in progress') }}</option>
          <option value="spent">{{ t('今日次数已用完', 'No runs left today') }}</option>
          <option value="locked">{{ t('尚未解锁', 'Not unlocked') }}</option>
        </select>
      </label>
      <div v-if="busy" role="status" class="notice" data-candy="busy">
        {{ t('工厂正在运行，不能另开一趟。结束后请重新导入 Box。', 'A factory run is in progress. Import your Box again after the run ends.') }}
      </div>
      <div v-else-if="access === 'spent'" role="status" class="notice">
        {{ t('今天已无可用次数。可选择其他日期试算。', 'No runs left today. Pick another date to explore a team.') }}
      </div>
      <div v-else-if="access === 'locked'" role="status" class="notice">
        {{ t('通过丰缘联盟后才能挑战。', 'Clear the Hoenn League to unlock the factory.') }}
      </div>
    </template>

    <div class="facts">
      <span>{{ t('优先比较每趟神奇糖果', 'Prioritizes Rare Candy per run') }}</span>
      <span>{{ box.autoSwitch ? t('自动替换已开启', 'Auto-switch on') : t('自动替换已关闭', 'Auto-switch off') }}</span>
      <span>{{ t('使用 Box 实际练度，顶部练度只影响大众推荐。', 'Uses imported builds. The build filter above applies only to public teams.') }}</span>
    </div>
    <div v-if="excluded.under || excluded.daycare || excluded.away" class="note" data-candy="excluded">
      {{ tf('排除地下派遣 {under} 只、寄养 {daycare} 只和未合流地区 {away} 只。归队后请重新导入。',
        'Excluded · {under} underground, {daycare} in day care, {away} in an unlinked region. Import again when they return.', excluded) }}
    </div>
  </div>
</template>

<style scoped>
.candy-settings { container: candy-settings / inline-size; font-size: 14px; line-height: 1.55; }
.fields { display: grid; grid-template-columns: 1fr 1.35fr .9fr; gap: 12px; }
.fields label { display: grid; gap: 4px; min-width: 0; font-weight: 600; }
.candy-settings :is(select, input[type=date]) {
  box-sizing: border-box; width: 100%; min-width: 0; min-height: 40px; font: inherit;
  font-weight: 400; color: var(--vp-c-text-1); background-color: var(--pc-surface);
}
.day-label, .entry, .facts { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; }
.day-label { margin: 12px 0 6px; }
.day-label strong { color: var(--accent); }
.day-label button { color: var(--vp-c-brand-1); text-decoration: underline; text-underline-offset: 3px; }
.candy-settings .entry select { width: auto; max-width: 100%; }
.confirm { display: flex; gap: 8px; align-items: flex-start; cursor: pointer; }
.confirm input { flex: none; width: 17px; height: 17px; margin: 2px 0; accent-color: var(--accent); }
.facts, .note, .day-label span { color: var(--vp-c-text-2); font-size: 13px; }
.facts { margin-top: 10px; }
.facts span:first-child { font-weight: 650; color: var(--vp-c-text-1); }
.notice { margin-top: 8px; padding: 8px 12px; color: var(--pc-warn); background: var(--pc-warn-bg); border-radius: 5px; }
.candy-settings :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@container candy-settings (max-width: 490px) {
  .fields { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
  .fields label:nth-child(2) { grid-row: 2; grid-column: 1/-1; }
  .candy-settings .entry select { width: 100%; }
}
</style>
