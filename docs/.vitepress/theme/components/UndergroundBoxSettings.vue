<script setup>
import { computed, reactive, ref, watch, onBeforeUnmount } from 'vue';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import data from '../../data/underground-full.json';
import { freshDay, conditions, starts, afterVisit } from '../utils/undergroundBoxPage.mjs';

const props = defineProps(['box', 'revision', 'saved']);
const emit = defineEmits(['change','remember']);
const { t, tf } = useLocale();
const { trUgTheme } = useDomainI18n();
const saved = props.saved?.revision === props.revision ? props.saved : null;
const form = reactive(saved?.form ?? freshDay(props.box));
const state = computed(() => conditions(form, props.box));
const pending = ref(saved?.pending ?? null);
const collected = ref(saved?.collected ?? []);
const elapsed = ref(saved?.elapsed ?? null);
onBeforeUnmount(() => emit('remember',{revision:props.revision,form,pending:pending.value,
  collected:collected.value,elapsed:elapsed.value}));
const root = ref(null);
const away = computed(() => props.box.mons.filter(m => m.source === 'under').length);
const active = computed(() => pending.value?.trips.filter(row => row.claim > pending.value.now) ?? []);
const frozen = computed(() => !!(pending.value || form.resume));
const needsNew = i => pending.value && collected.value.includes(i);
const canApply = computed(() => pending.value && collected.value.length && state.value.target &&
  elapsed.value > pending.value.now && elapsed.value < 1440);
watch([state, pending], () => {
  const {target, context, night} = state.value;
  emit('change', {target:pending.value ? null : target, context, night, revision:props.revision});
}, {immediate:true});

function record(prefix) {
  pending.value = prefix;
  collected.value = [];
  elapsed.value = null;
  root.value.scrollIntoView({block:'start'});
}
function toggle(i) {
  const was = collected.value.includes(i);
  collected.value = was ? collected.value.filter(x => x !== i) : [...collected.value, i];
  form.themes[i] = was ? active.value.find(row => row.slot === i).theme : '';
  const times = active.value.filter(row => collected.value.includes(row.slot)).map(row => row.end);
  elapsed.value = times.length ? Math.max(Math.floor(pending.value.now) + 1, Math.ceil(Math.max(...times))) : null;
}
function applyVisit() {
  if (!canApply.value) return;
  form.resume = afterVisit(pending.value, collected.value, elapsed.value);
  pending.value = null;
}
function restart() {
  pending.value = null;
  Object.assign(form, freshDay(props.box));
}
defineExpose({record});
</script>

<template>
  <div ref="root" class="ug-settings">
    <div class="ug-title">
      <strong>{{ t('全天派遣', 'Full-day dispatch') }}</strong>
      <span v-if="form.slots" class="ug-cap">{{ tf('{s} 坑 · 每日最多 {n} 趟', '{s} bays · up to {n} trips per day', {s:form.slots,n:state.maxTrips}) }}</span>
    </div>
    <p>{{ t('按新一天的上限规划，不扣今天已派次数。只填游戏当前显示的洞窟，后续主题收队再确认。', 'Uses a fresh day’s limit, ignoring today’s sends. Enter the caves shown in game. Confirm the next caves after collection.') }}</p>
    <div v-if="!frozen" class="ug-row">
      <label v-if="!box.underground">{{ t('已开坑位', 'Open bays') }}
        <select v-model.number="form.slots" data-ug="slots">
          <option :value="0" disabled>{{ t('请选择', 'Select') }}</option>
          <option v-for="n in 4" :key="n" :value="n">{{ n }}</option>
        </select>
      </label>
      <label v-if="!box.underground">{{ t('已开最高起层', 'Highest unlocked start') }}
        <select v-model.number="form.highest" data-ug="highest">
          <option :value="0" disabled>{{ t('请选择', 'Select') }}</option>
          <option v-for="n in starts" :key="n" :value="n">F{{ n }}</option>
        </select>
      </label>
      <label v-if="box.linkTo === undefined">{{ t('神奥是否为连接目标', 'Is Sinnoh the link destination?') }}
        <select v-model="form.link" data-ug="link">
          <option value="" disabled>{{ t('请选择', 'Select') }}</option>
          <option value="sinnoh">{{ t('是', 'Yes') }}</option>
          <option value="other">{{ t('否或未连接', 'No or no link') }}</option>
        </select>
      </label>
      <label>{{ t('战斗时段', 'Battle time') }}
        <select v-model="form.night" data-ug="night">
          <option :value="false">{{ t('白天', 'Day') }}</option>
          <option :value="true">{{ t('夜晚', 'Night') }}</option>
        </select>
      </label>
    </div>
    <p v-if="state.levels.length">{{ t('已开放起层', 'Unlocked starts') }} · {{ state.levels.map(x=>'F'+x).join(' / ') }}</p>
    <div v-if="!frozen" class="ug-confirm">
      <label><input v-model="form.unlocked" type="checkbox" data-ug="unlocked">{{ t('已解锁地下通道', 'Underground is unlocked') }}</label>
      <label v-if="away"><input v-model="form.returned" type="checkbox" data-ug="returned">{{ tf('导入时在途的 {n} 只已在开局前全部归队，否则排除', 'All {n} away members returned before the day started. Leave unchecked to exclude them.', {n:away}) }}</label>
      <label v-if="box.factoryIndices"><input v-model="form.released" type="checkbox">{{ t('开局前糖果工厂已结束，否则保留占用', 'Factory finished before the day started. Otherwise keep its members busy.') }}</label>
    </div>
    <div v-if="frozen" class="ug-record">
      <strong>{{ tf('已派 {n} 趟，个体不再复用', '{n} trips sent. Members stay reserved.', {n:(pending || form.resume).trips.length}) }}</strong>
      <button type="button" @click="restart">{{ t('清空本页排程', 'Reset this plan') }}</button>
    </div>
    <div v-if="pending" class="ug-return">
      <strong>{{ t('收队后勾选已收回的坑位', 'After collection, check the bays you collected') }}</strong>
      <div class="ug-confirm">
        <label v-for="row in active" :key="row.slot">
          <input type="checkbox" :data-collected="row.slot" :checked="needsNew(row.slot)" @change="toggle(row.slot)">
          {{ tf('坑 {i} · 预计第 {m} 分钟结束', 'Bay {i} · due at +{m} min', {i:row.slot+1,m:Math.ceil(row.end)}) }}
        </label>
      </div>
      <label>{{ t('实际收队距首次派出（分钟，可修正预填值）', 'Minutes since first dispatch at collection (edit the estimate)') }}
        <input v-model.number="elapsed" data-ug="elapsed" type="number" :min="Math.floor(pending.now)+1" max="1439">
      </label>
    </div>
    <div class="ug-row caves">
      <label v-for="i in form.slots" :key="i">{{ tf('坑 {i}', 'Bay {i}', {i}) }}
        {{ needsNew(i-1) ? t('· 新主题', '· new cave') : '' }}
        <select v-model="form.themes[i-1]" :data-cave="i-1" :disabled="frozen && !needsNew(i-1)">
          <option value="" disabled>{{ t('选当前洞窟', 'Current cave') }}</option>
          <option v-for="th in data.themes" :key="th.key" :value="th.key">{{ trUgTheme(th.shortZh) }}</option>
        </select>
      </label>
    </div>
    <p v-if="state.duplicate" role="alert">{{ t('当前洞窟不能重复，请核对坑位。', 'Current caves must be distinct. Check the bays.') }}</p>
    <p v-if="state.mismatch" role="alert">{{ t('坑数与扩格记录不一致，请重新导入。', 'Bay count and expansions conflict. Please reimport.') }}</p>
    <button v-if="pending" class="apply" type="button" data-ug="apply" :disabled="!canApply" @click="applyVisit">
      {{ t('确认归队和新主题，再点生成', 'Confirm returns and caves, then generate again') }}
    </button>
    <p v-else-if="form.resume">{{ t('当前条件已更新，点击生成续排。已派趟次的收益仍为预估。', 'Conditions updated. Generate to replan. Previous trips still use estimated yields.') }}</p>
  </div>
</template>

<style scoped>
.ug-settings { scroll-margin-top: 120px; font-size: 14px; line-height: 1.55; }
.ug-title, .ug-record, .ug-row, .ug-confirm { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; margin: 9px 0; }
.ug-title, .ug-record { justify-content: space-between; }
.ug-title strong { font-size: 16px; }
.ug-settings p { color: var(--vp-c-text-2); margin: 6px 0; }
.ug-cap, button { color: var(--vp-c-brand-1); font-weight: 600; }
.ug-confirm label { display: flex; align-items: center; gap: 7px; cursor: pointer; min-height: 32px; }
input[type=checkbox] { appearance: auto; width: 16px; height: 16px; flex: none; accent-color: var(--vp-c-brand-1); }
.ug-row { align-items: end; }
.ug-row label, .ug-return > label { display: grid; gap: 4px; min-width: 0; }
.caves label { flex: 1 1 144px; }
select, input[type=number] { appearance: auto; border: 1px solid var(--vp-c-border); border-radius: 8px; padding: 6px 10px; min-height: 38px; background: var(--vp-c-bg); color: var(--vp-c-text-1); max-width: 100%; }
.ug-return { background: var(--vp-c-bg-soft); padding: 12px; border-radius: 10px; }
.apply { padding: 9px 14px; background: var(--vp-c-brand-soft); border-radius: 8px; }
.apply:disabled { opacity: .55; cursor: not-allowed; }
.ug-settings [role=alert] { color: var(--vp-c-danger-1); }
</style>
