<script setup>
import { computed, ref, watch } from 'vue';
import data from '../../data/candy-guide.json';
import { useLocale } from '../utils/i18n';
import { useBoxClock } from '../utils/boxTeam/simulation.mjs';
import { availability } from '../utils/boxTeam/request.mjs';

const props = defineProps({ box: { type: Object, required: true }, selection: Object });
const emit = defineEmits(['change', 'selection']);
const { t, typeName } = useLocale();
const { date, night } = useBoxClock();
const theme = ref(props.selection?.theme ?? '');
const context = { simulation: true, snapshot: 'new-day', factoryRunning: false };
const eligible = computed(() => props.box.mons.some(m => !availability(m, 'candy', null, context)));
watch([theme, date, night, eligible], () => {
  emit('selection', { theme: theme.value });
  emit('change', {
    target: theme.value && eligible.value ? { type: theme.value, date: date.value, fromFloor: 1 } : null,
    context,
    night: night.value
  });
}, { immediate: true });
</script>

<template>
  <div class="candy-settings">
    <label>
      {{ t('属性主题', 'Factory type') }}
      <select v-model="theme" class="pc-select" data-candy="type">
        <option value="" disabled>{{ t('选择属性', 'Select type') }}</option>
        <option v-for="row in data.types" :key="row.type" :value="row.type">{{ typeName(row.type, row.zh) }}</option>
      </select>
    </label>
    <p v-if="!eligible" role="status">{{ t('没有可用成员。请在派遣或地区连接结束后重新导入。','No eligible members. Reimport after expeditions or a region link ends.') }}</p>
    <p v-else-if="box.factoryIndices" role="status">{{ t('按本趟结束后从第 1 层重新开局模拟。','Simulating a fresh start on floor 1 after the current run ends.') }}</p>
  </div>
</template>

<style scoped>
.candy-settings { display:flex;align-items:end;flex-wrap:wrap;gap:6px 16px; }
.candy-settings label { display:grid;gap:5px;width:min(100%,320px);font-size:14px;font-weight:600; }
.candy-settings select { width:100%;min-width:0;min-height:40px;font-weight:400; }
.candy-settings p { margin:0;color:var(--vp-c-text-2);font-size:13px;line-height:1.6;padding-block:6px; }
</style>
