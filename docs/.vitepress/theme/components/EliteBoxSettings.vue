<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import { useLocale } from '../utils/i18n';
import { eliteScope } from '../utils/eliteBoxGate.mjs';
import { available } from '../utils/winModes.mjs';
import { REGIONS } from '../utils/pageContext';

const props = defineProps<{
  box: { linkTo?: string | null };
  revision: number | string;
  target: { id: number; tier: number };
}>();
const emit = defineEmits<{
  change: [value: { ready: boolean; night: boolean; context: Record<string, unknown> }];
}>();
const { t, tf, regionName, pokeName } = useLocale();
const tiers = ['', 'I', 'II', 'III', 'IV', 'V'];
// Keyed by boss and revision in the host. Tier changes keep this boss's progress.
const form = reactive({ unlocked: '', eliteBest: '', phase: '', linkTo: '', windowOpen: '', capDone: '', allForms: '', foe: '' });
const zone = computed(() => available.elite.find((row: {id:number}) => row.id === props.target.id));
const askLink = computed(() => props.box.linkTo === undefined || props.box.linkTo === 'unknown');
const questions = computed(() => {
  const rows: { key: 'unlocked'|'capDone'|'windowOpen'|'allForms'; label: string }[] = [
    { key: 'unlocked', label: t('已登记且精英入口已解锁？', 'Registered and Elite unlocked?') }
  ];
  if (zone.value?.mega) {
    rows.push({ key: 'capDone', label: t('已完成本团战普通捕获？', 'Normal raid capture complete?') });
    rows.push({ key: 'windowOpen', label: t('当前周二团战已开放？', 'Tuesday raid open now?') });
  } else if ([488, 491].includes(props.target.id)) {
    rows.push({ key: 'windowOpen', label: t('当前月相允许挑战？', 'Current moon phase allows entry?') });
  } else if (props.target.id === 386) {
    rows.push({ key: 'allForms', label: t('四种形态已集齐？', 'All four formes obtained?') });
  }
  return rows;
});
const context = computed(() => {
  const answer: Record<string, unknown> = {};
  for (const { key } of questions.value) if (form[key]) answer[key] = form[key] === 'yes';
  if (form.eliteBest !== '') answer.eliteBest = Number(form.eliteBest);
  if (askLink.value && form.linkTo) answer.linkTo = form.linkTo === 'merged' ? null : form.linkTo;
  if (form.foe) answer.foe = Number(form.foe);
  return answer;
});
const phase = computed(() => form.phase ? form.phase === 'night' : undefined);
const check = computed(() => eliteScope({ ...props, night: phase.value, context: context.value }));
const gate = computed(() => check.value.gate);
const exclusions = computed(() => {
  const reasons = [
    ['UNDERGROUND_BUSY', t('地下在途', 'Underground')],
    ['DAYCARE', t('寄养', 'Day Care')],
    ['REGION', t('其他区域', 'Other region')]
  ];
  return reasons.flatMap(([code, label]) => {
    const count = gate.value.eligibility.filter((row: {reason:string}) => row.reason === code).length;
    return count ? [label + ' ' + count] : [];
  }).join(' · ');
});
const issue = computed(() => {
  switch (check.value.reason) {
    case 'TARGET_NOT_HELD': return tf('需先持有{name}。', 'You need to own {name}.',
      { name: pokeName(gate.value?.requiredId ?? props.target.id) });
    case 'LOCKED': return t('精英入口尚未解锁。', 'This Elite challenge is locked.');
    case 'ALREADY_CLEARED': return t('本关已通过，不能重复首通。', 'This tier has already been cleared.');
    case 'PREVIOUS_TIER': return tf('请先通关精英 {tier}。', 'Clear Elite {tier} first.',
      { tier: tiers[Number(form.eliteBest) + 1] });
    case 'CLOSED_WINDOW': return t('当前时段无法进场。请在游戏内确认开放时间。', 'Entry is closed. Check the current event or time of day in game.');
    case 'RAID_CAPTURE_REQUIRED': return t('请先完成本团战普通捕获。', 'Complete the normal raid capture first.');
    case 'FORMS_REQUIRED': return t('请先集齐四种形态。', 'Collect all four formes first.');
    case 'ROTATING_FOE': return tf('目前仅支持本周对手为{name}的场次。', 'Only weeks featuring {name} are supported.',
      { name: pokeName(zone.value.eliteId) });
    case 'NO_LEGAL_TEAM': return t('当前区域没有可出战的成员。', 'No members can fight in this region right now.');
    case 'MISSING_CONTEXT': return '';
    default: return check.value.status === 'ready' ? '' : t('无法校验关卡或 Box，请检查选择和导入文件。', 'Check the selected challenge and your Box file.');
  }
});
const ready = computed(() => check.value.status === 'ready' && phase.value !== undefined);
watch([ready, phase, context], () => emit('change', {
  ready: ready.value, night: phase.value === true, context: context.value
}), { immediate: true });
</script>

<template>
  <section class="eb-settings" data-elite-settings>
    <strong>{{ pokeName(zone?.eliteId ?? target.id) }} · {{ t('精英','Elite') }} {{ tiers[target.tier] }}</strong>
    <div v-if="gate" class="eb-stock">
      <span v-if="gate.requiredId && gate.holders.length">{{ tf('已持有{name}', 'Own {name}', {name:pokeName(gate.requiredId)}) }} · </span>
      {{ regionName(gate.region) }}
      <span v-if="gate.linkTo !== undefined"> · {{ gate.linkTo ? tf('链接至{region}', 'Linked to {region}', {region:regionName(gate.linkTo)}) : t('已合流','Merged') }}</span>
      <span v-if="gate.available !== null"> · {{ tf('可出战 {n} 只', '{n} eligible', {n:gate.available}) }}</span>
      <div v-if="exclusions">{{ t('未参战','Unavailable') }} · {{ exclusions }}</div>
    </div>
    <div v-if="zone && check.reason !== 'TARGET_NOT_HELD'" class="eb-fields">
      <label v-for="q in questions" :key="q.key">
        {{ q.label }}
        <select v-model="form[q.key]" :data-elite-field="q.key">
          <option value="">{{ t('请确认','Confirm in game') }}</option>
          <option value="yes">{{ t('是','Yes') }}</option>
          <option value="no">{{ t('否','No') }}</option>
        </select>
      </label>
      <label>
        {{ t('该首领最高已通过难度','Highest Elite tier cleared') }}
        <select v-model="form.eliteBest" data-elite-field="eliteBest">
          <option value="">{{ t('请选择','Choose') }}</option>
          <option value="0">{{ t('尚未通过精英 I','None cleared') }}</option>
          <option v-for="n in 5" :key="n" :value="String(n)">{{ t('精英','Elite') }} {{ tiers[n] }}</option>
        </select>
      </label>
      <label>
        {{ t('游戏内当前时段','Current in-game time') }}
        <select v-model="form.phase" data-elite-field="phase">
          <option value="">{{ t('请选择','Choose') }}</option>
          <option value="day">{{ t('白天','Day') }}</option>
          <option value="night">{{ t('夜晚','Night') }}</option>
        </select>
      </label>
      <label v-if="askLink">
        {{ t('当前链接目的地','Current link destination') }}
        <select v-model="form.linkTo" data-elite-field="linkTo">
          <option value="">{{ t('请选择','Choose') }}</option>
          <option value="merged">{{ t('已合流','Merged') }}</option>
          <option v-for="key in REGIONS" :key="key" :value="key">{{ regionName(key) }}</option>
        </select>
      </label>
      <label v-if="target.id === 386">
        {{ t('本周游戏内对手','This week’s in-game foe') }}
        <select v-model="form.foe" data-elite-field="foe">
          <option value="">{{ t('请选择','Choose') }}</option>
          <option v-for="id in [386,38601,38602,38603]" :key="id" :value="String(id)">{{ pokeName(id) }}</option>
        </select>
      </label>
    </div>
    <div v-if="issue" class="eb-issue" role="status" :data-elite-issue="check.reason">
      {{ t('未进场','No battle started') }} · {{ issue }}
    </div>
    <div v-else-if="!ready" class="eb-stock">{{ t('请按游戏内实际进度补齐以上条件。','Fill in the remaining fields using your current in-game progress.') }}</div>
  </section>
</template>

<style scoped>
.eb-settings{display:grid;gap:8px;min-width:0;font-size:14px;line-height:1.5;overflow-wrap:anywhere}
.eb-stock,.eb-fields label{color:var(--vp-c-text-2);font-size:13px}
.eb-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px}
.eb-fields label{display:flex;flex-direction:column;justify-content:space-between;gap:4px}
.eb-settings select{appearance:auto;background:var(--pc-surface);border:1px solid var(--pc-border);border-radius:var(--pc-r-md);min-height:38px;padding:5px 8px;color:var(--vp-c-text-1);font:inherit;cursor:pointer;min-width:0}
.eb-settings select:focus-visible{outline:2px solid var(--vp-c-brand-1);outline-offset:2px}
.eb-issue{color:var(--pc-warn);font-weight:600}
</style>
