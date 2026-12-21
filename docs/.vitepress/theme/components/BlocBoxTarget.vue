<script setup lang="ts">
import { computed, watch } from 'vue';
import blocData from '../../data/bloc-boss.json';
import { useLocale } from '../utils/i18n';
import { blocCalendar } from '../utils/blocBoxRewards.mjs';

const { t, tf, pokeName } = useLocale();
const props = defineProps<{
  day: { date: string; id: number; flavor: string } | null;
  revision: number;
}>();
const boss = defineModel<number>('boss', { required: true });
const date = defineModel<string>('date', { required: true });
const unlocked = defineModel<boolean>('unlocked', { required: true });

watch(() => props.revision, () => { unlocked.value = false; }, { immediate: true });

const flavors = computed<Record<string, string>>(() => ({
  all: t('周末全色', 'Weekend mix'), atk: t('辣', 'Spicy'), def: t('酸', 'Sour'),
  spa: t('涩', 'Dry'), spd: t('苦', 'Bitter'), spe: t('甜', 'Sweet')
}));

const next = computed(() => {
  if (!props.day || props.day.id === boss.value) return '';
  const start = Date.parse(props.day.date);
  for (let i = 1; i <= 366; i++) {
    const d = new Date(start + i * 86400000).toISOString().slice(0, 10);
    if (d > '9999-12-31' || d.startsWith('+')) break;
    if (blocCalendar(d).id === boss.value) return d;
  }
  return '';
});
</script>

<template>
  <div class="bloc-target">
    <div class="fields">
      <label>
        {{ t('首领', 'Boss') }}
        <select v-model.number="boss" class="bloc-boss">
          <option v-for="b in blocData.bosses" :key="b.bossId" :value="b.bossId">
            {{ pokeName(b.bossId, b.nameZh) }} · #{{ b.bossId }}
          </option>
        </select>
      </label>
      <label>
        {{ t('巴黎日期', 'Date in Paris') }}
        <input v-model="date" class="bloc-date" type="date" min="0001-01-01" max="9999-12-31" required />
      </label>
      <div class="daily">
        {{ t('当日口味', 'Daily flavor') }}
        <strong>{{ day ? flavors[day.flavor] : '—' }}</strong>
      </div>
    </div>
    <div aria-live="polite">
      <div v-if="!day" class="notice">{{ t('请选择有效日期。', 'Choose a valid date.') }}</div>
      <div v-else-if="day.id !== boss" class="notice mismatch">
        <div>{{ tf('按本地日历，{date} 出现的是{name}。请选择匹配的首领或日期。',
          'The local calendar lists {name} for {date}. Match the boss and date to continue.',
          { date, name: pokeName(day.id) }) }}</div>
        <button type="button" class="use-day" @click="boss = day.id">
          {{ tf('改选{name}', 'Use {name}', { name: pokeName(day.id) }) }}
        </button>
        <button v-if="next" type="button" class="next-day" @click="date = next">
          {{ tf('保留{name}，改到 {date}', 'Keep {name} · {date}', { name: pokeName(boss), date: next }) }}
        </button>
      </div>
    </div>
    <label class="confirm">
      <input v-model="unlocked" type="checkbox" />
      {{ t('我已开放方块首领挑战（通过合众联盟）', 'I have unlocked Pokéblock Bosses after the Unova League') }}
    </label>
  </div>
</template>

<style scoped>
.bloc-target { min-width: 0; display: grid; gap: 8px; }
.fields { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(155px, 1fr) minmax(88px, .65fr); gap: 8px 14px; }
.fields label, .daily { display: grid; min-width: 0; gap: 4px; color: var(--vp-c-text-2); font-size: 13px; }
.fields input, .fields select, .daily strong, .notice button {
  height: 40px; font: inherit; font-size: 14px; padding: 6px 10px; color: var(--vp-c-text-1);
  background: var(--pc-surface); border: 1px solid var(--keyline); border-radius: 6px;
  width: 100%; min-width: 0; box-sizing: border-box;
}
.fields select { appearance: auto; }
.daily strong { display: flex; align-items: center; background: var(--tint); font-weight: 650; border: 0; color: var(--accent); }
.notice { color: var(--vp-c-text-1); background: var(--vp-c-bg-soft); border-inline-start: 3px solid var(--pc-warn); padding: 10px 12px; }
.notice button { width: auto; height: auto; min-height: 36px; color: var(--accent); margin: 8px 8px 0 0; font-weight: 600; }
.notice button:hover { border-color: var(--accent); }
.confirm { display: flex; gap: 8px; align-items: center; cursor: pointer; min-height: 36px; }
.confirm input { flex: none; width: 17px; height: 17px; accent-color: var(--accent); }
.bloc-target :is(select, button, input):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
:global(.dark) .fields input { color-scheme: dark; }
@container boss (max-width: 530px) {
  .fields { grid-template-columns: minmax(0, 1.45fr) minmax(85px, 1fr); gap: 8px; }
  .fields label:first-child { grid-column: 1 / -1; }
  .fields input, .daily strong { padding-inline: 6px; }
}
@container boss (max-width: 345px) {
  .fields { grid-template-columns: minmax(0, 1fr); }
  .daily { display: flex; align-items: center; gap: 8px; }
  .daily strong { width: auto; height: auto; }
}
</style>
