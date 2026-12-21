<script setup>
import {computed,ref,useId} from 'vue';
import {withBase} from 'vitepress';
import {useLocale} from '../utils/i18n';
import {useBox} from '../utils/useBox';
import {useBoxRecommendations} from '../utils/boxTeam/useBoxRecommendations';
import BoxTieNotice from './BoxTieNotice.vue';

const props=defineProps({
  source:{type:String,default:'public'},
  mode:{type:String,required:true},
  target:Object,
  context:{type:Object,default:()=>({})},
  night:{type:Boolean,default:undefined}
});
const emit=defineEmits(['update:source']);
const {t,localePath}=useLocale();
const {box,error,revision}=useBox();
const boxPath=computed(()=>withBase(localePath('/tools/box')));
const quality=ref('quick'),group=useId();
const levels=[
  ['quick','快速','Quick',100],
  ['standard','标准','Standard',1000],
  ['deep','深度','Deep',10000]
];
const request=computed(()=>props.source==='box'&&box.value?{
  mode:props.mode,target:props.target,context:props.context,night:props.night,
  box:box.value,revision:revision.value,quality:quality.value
}:null);
const {report,progress,generate,cancel}=useBoxRecommendations(request);
const hasResult=computed(()=>['complete','partial'].includes(report.value?.status));
const phases={
  loading:['正在加载计算模块','Loading solver'],starting:['正在读取队伍条件','Checking requirements'],
  profile:['分析库存','Evaluating members'],scout:['初筛队伍','Screening teams'],
  promoted:['筛选入围队伍','Shortlisting teams'],runoff:['比较入围队伍','Comparing finalists'],
  shortlist:['筛选派遣队伍','Selecting expedition teams'],plan:['编排全天计划','Planning the day'],
  pilot:['试算候选队伍','Testing candidates'],swap:['调整队序','Testing orders'],
  edits:['比较招式调整','Testing move changes'],screen:['初筛复算','Rechecking candidates'],
  verify:['独立复测','Verifying teams'],ties:['复核多人同速','Checking multi-way speed ties']
};
const phase=computed(()=>t(...(phases[progress.value?.phase]??['正在计算','Computing'])));
const fields={
  unlocked:['关卡解锁','unlock status'],night:['昼夜','time of day'],eliteBest:['最高已过难度','highest tier cleared'],
  linkTo:['未合流地区','linked region'],windowOpen:['开放时段','availability window'],
  capDone:['团体战捕捉进度','raid capture'],allForms:['形态收集进度','form collection'],
  foe:['当前对手','current opponent'],slots:['坑位数','slot count'],maxTrips:['每日最多趟数','daily trip limit'],
  starts:['可选起层','starting floors'],themes:['可见洞窟','visible caves'],
  returnedBeforeStart:['出发前是否归队','return before departure'],inCandy:['工厂占用成员','factory team'],
  factoryRunning:['工厂是否进行中','active factory run'],borrowed:['借出成员','borrowed members'],
  todayType:['今日主题','today’s theme'],playedToday:['今日挑战状态','today’s challenge status']
};
const reasons={
  ALREADY_CLEARED:['该难度已通过，请选择下一难度。','This tier is already cleared. Select the next tier.'],
  PREVIOUS_TIER:['请先通过前一难度。','Clear the previous tier first.'],
  TARGET_NOT_HELD:['尚未持有所选首领需要的宝可梦。','The Pokémon required for this boss is missing from your Box.'],
  CLOSED_WINDOW:['所选时段未开放挑战。','This challenge is closed at the selected time.'],
  RAID_CAPTURE_REQUIRED:['请先完成对应团体战捕捉。','Complete the required raid capture first.'],
  FORMS_REQUIRED:['请先集齐所需形态。','Collect the required forms first.'],
  ROTATING_FOE:['暂不支持当前轮换形态。','This rotating form is not supported yet.'],
  FACTORY_BUSY:['工厂挑战进行中，结束后才能重开。','Finish the active factory run before starting another.'],
  PLAYED_TODAY:['今天已完成挑战。','Today’s challenge is already complete.'],
  CALENDAR_MISMATCH:['首领或口味与所选日期不符。','The boss or flavor does not match this date.'],
  THEME_MISMATCH:['所选属性与今日主题不符。','The selected type does not match today’s theme.'],
  INVALID_BOX:['无法使用这份 Box，请重新导入。','This Box cannot be read. Import it again.'],
  RULE_MISMATCH:['规则版本不一致，请刷新页面。','Rules are out of date. Reload the page.'],
  LOAD_FAILED:['计算模块加载失败，请重试或刷新页面。','Could not load the solver. Try again or reload the page.']
};
const notice=computed(()=>{
  const r=report.value;
  if(!r||r.status==='complete')return '';
  if(r.status==='partial')return r.reason==='INSUFFICIENT_STOCK'
    ?t('可用成员不足，以下为能排出的部分计划。','There are too few eligible members for a full day. A partial plan follows.')
    :t('本次搜索只排出了部分计划，可尝试更深的搜索。','Only a partial plan was found. Try a deeper search.');
  if(r.status==='pending'){
    const labels=[...new Set(r.missing)].filter(k=>fields[k]).map(k=>t(...fields[k]));
    return labels.length?t('请确认'+labels.join('、')+'后再生成。','Confirm '+labels.join(', ')+' before generating.')
      :t('请先补充挑战条件。','Complete the challenge settings first.');
  }
  if(reasons[r.reason])return t(...reasons[r.reason]);
  if(r.status==='locked')return t('尚未解锁这个挑战。','This challenge is locked.');
  if(r.status==='impossible')return t('当前库存无法组成符合条件的队伍。','No eligible team can be formed from this Box.');
  if(r.status==='not-found')return t('本次搜索范围内未找到方案，可调整条件或提高搜索深度。','No plan was found within this search budget. Change the settings or search deeper.');
  if(r.status==='invalid')return t('请检查所选目标和挑战条件。','Check the target and challenge settings.');
  return t('计算失败，请重试。','Calculation failed. Please try again.');
});
</script>

<template>
  <section class="box-team-panel" :aria-label="t('配队推荐','Team recommendations')">
    <div class="source" role="group" :aria-label="t('推荐来源','Recommendation source')">
      <button type="button" :aria-pressed="source==='public'" @click="emit('update:source','public')">{{ t('大众推荐','Public teams') }}</button>
      <button type="button" :aria-pressed="source==='box'" @click="emit('update:source','box')">
        <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 7h16v10H2zM2 7l3-4h10l3 4M7 10h6"/></svg>
        {{ t('我的 Box','My Box') }}
      </button>
    </div>
    <div v-if="source==='box'" class="workspace">
      <div class="inventory">
        <strong v-if="box">{{ t('已导入 '+box.mons.length+' 只',box.mons.length+' Pokémon imported') }}</strong>
        <strong v-else>{{ t('从自己的收藏中配队','Build a team from your collection') }}</strong>
        <a :href="boxPath">{{ box?t('管理 Box','Manage Box'):t('导入 Box','Import Box') }} →</a>
      </div>
      <div v-if="error" role="alert" class="message">{{ error }}</div>
      <div v-else class="privacy">{{ box?t('根据当前个体配队，仅在本机计算，不改存档。','Uses your current Pokémon. Calculations stay on this device and leave your save unchanged.'):t('先导入 Box，再选择目标。收藏只保存在本机。','Import your Box, then choose a target. Your collection stays on this device.') }}</div>
      <template v-if="box">
        <slot name="settings" :box="box" :revision="revision" />
        <div class="actions">
          <div class="quality" role="radiogroup" :aria-label="t('搜索深度','Search depth')">
            <label v-for="([key,zh,en,n],index) in levels" :key="key">
              <input v-model="quality" type="radio" :name="group" :value="key">
              <span><i aria-hidden="true" :class="'bars-'+index"></i>{{ t(zh,en) }}</span>
              <small>{{ t(n+' 场',n+' trials') }}</small>
            </label>
          </div>
          <button type="button" class="run" :disabled="!progress&&!target" @click="progress?cancel():generate()">
            {{ progress?t('取消计算','Cancel'):t('生成推荐','Generate teams') }}
          </button>
        </div>
        <div class="detail">{{ !target?t('请先选择完整的挑战目标。','Choose a target before generating.'):t('场次为每支入围队伍的独立复测次数。','Trial counts are per finalist in independent verification.') }}</div>
        <div v-if="progress" class="progress">
          <span role="status">{{ phase }}</span>
          <template v-if="progress.total">
            <progress :aria-label="phase" :value="progress.done" :max="progress.total"></progress>
            <span>{{ progress.done }} / {{ progress.total }}</span>
          </template>
          <template v-else>
            <progress :aria-label="phase"></progress>
            <span v-if="progress.computed!=null">{{ t('已算 '+progress.computed,progress.computed+' computed') }}</span>
          </template>
        </div>
        <div v-if="notice" class="message" role="status">{{ notice }}</div>
        <BoxTieNotice v-if="hasResult && report.tieImpact" :impact="report.tieImpact" :box="box" />
        <slot v-if="hasResult" name="result" :report="report" :box="box" :revision="revision" />
      </template>
    </div>
  </section>
</template>

<style scoped>
.box-team-panel {
  --tone:var(--accent,var(--vp-c-brand-1));
  --surface:var(--pc-surface,var(--vp-c-bg));
  --line:var(--pc-border,var(--vp-c-divider));
  --wash:color-mix(in srgb,var(--tone) 7%,var(--surface));
  margin:16px 0;min-width:0;color:var(--vp-c-text-1);font-size:14px;line-height:1.5;
}
.source,.actions,.inventory,.progress { display:flex;align-items:center;flex-wrap:wrap;gap:10px }
.source { width:fit-content;max-width:100%;gap:3px;padding:4px;border-radius:9px;background:var(--vp-c-bg-soft);border:1px solid var(--line) }
.source button,.run {display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:7px 15px;font:inherit;font-weight:650;border:0;border-radius:6px;cursor:pointer}
.source button[aria-pressed=true],.run {color:white;background:var(--ink,#155782);box-shadow:0 2px 0 #102f5066}
.source button[aria-pressed=false]:hover,.quality label:hover {background:var(--wash);color:var(--tone)}
.workspace {border:1px solid var(--line);border-top:3px solid var(--tone);margin-top:12px;padding:16px;border-radius:9px;background:linear-gradient(var(--wash),transparent 105px),var(--surface);overflow-wrap:anywhere}
.inventory {justify-content:space-between;gap:5px}
.inventory strong {font-size:16px}
.inventory a {color:var(--tone);font-weight:650}
.privacy,.detail,.quality small {color:var(--vp-c-text-2);font-size:13px}
.privacy {margin:4px 0 0}
.privacy:not(:last-child) {margin-bottom:14px}
.actions {margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}
.quality {flex:2 1 325px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;min-width:0}
.quality label {position:relative;border:1px solid var(--line);border-radius:7px;cursor:pointer;display:grid;text-align:center;padding:7px 0}
.quality input {position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.quality label:has(:checked) {color:var(--tone);background:var(--wash);border-color:var(--tone);box-shadow:inset 0 0 0 1px var(--tone)}
.quality span {display:flex;align-items:center;justify-content:center;gap:8px;font-weight:650}
.quality i {width:3px;height:6px;box-shadow:5px -3px 0 currentColor,10px -6px 0 currentColor;background:currentColor;margin:6px 10px 0 0}
.quality .bars-0 {box-shadow:5px -3px 0 var(--line),10px -6px 0 var(--line)}
.quality .bars-1 {box-shadow:5px -3px 0 currentColor,10px -6px 0 var(--line)}
.run {min-height:44px;flex:1 1 140px;max-width:230px}
.run:disabled {opacity:.55;cursor:not-allowed}
.run:not(:disabled):hover {filter:brightness(1.12)}
.source button:focus-visible,.inventory a:focus-visible,.run:focus-visible,.quality label:has(:focus-visible) {outline:3px solid var(--tone);outline-offset:3px}
.detail {margin-top:7px}
.progress,.message {margin-top:12px;border-radius:6px;background:var(--wash);padding:10px 12px;color:var(--tone)}
.progress progress {min-width:70px;flex:1 1 96px;accent-color:var(--tone)}
@media(max-width:640px){
  .workspace {padding:12px}
  .run {max-width:none;flex-basis:100%}
  .quality i {display:none}
  .source button {padding-inline:10px}
}
</style>
