<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue';
import { useLocale } from '../utils/i18n';
import UndergroundCaveSelect from './UndergroundCaveSelect.vue';
import { freshDay, conditions, starts, afterVisit, dispatchPreview, restoreDispatch } from '../utils/undergroundBoxPage.mjs';
import { sideForSimulation, useBoxClock } from '../utils/boxTeam/simulation.mjs';
import { inventory } from '../utils/boxTeam/request.mjs';

const props = defineProps(['box', 'revision', 'saved']);
const emit = defineEmits(['change','remember']);
const { t, tf } = useLocale();
const saved = props.saved?.revision === props.revision ? restoreDispatch(props.saved) : null;
const { night } = useBoxClock();
const side = computed(() => sideForSimulation(props.box, 'sinnoh'));
function newPlan() {
  return { ...freshDay(props.box), simulation: true, returned: true,
    link: side.value === undefined ? '' : side.value === 'sinnoh' ? 'sinnoh' : 'other' };
}
const tiers = [
  ['好友','Friend',0], ['好朋友','Good Friend',3], ['超级朋友','Great Friend',6],
  ['极好朋友','Ultra Friend',10], ['最好的朋友','Best Friend',15]
];
const stones = [0,1,2,3,4];
const labels = computed(() => t(['普通','少见','稀有','传说','至尊'],['Common','Uncommon','Rare','Legendary','Supreme']));
const form = reactive({ borrowEnabled:false, borrowTier:0, goal:{stones:[...stones],candy:false},
  ...(saved?.form ?? newPlan()), simulation: true });
const empty = computed(() => !form.goal.candy && !form.goal.stones.length);
function toggleStone(tier) {
  const selected=form.goal.stones;
  form.goal.stones=stones.filter(i=>selected.includes(i)!==(tier===i));
}
const state = computed(() => {
  const {borrowEnabled,borrowTier,goal,...dispatch} = form;
  const next = conditions({ ...dispatch, night: night.value }, props.box);
  if (goal.candy || goal.stones.length!==5) next.context.goal={stones:[...goal.stones],candy:goal.candy};
  if (borrowEnabled && !next.borrowBlocked) next.context.borrowTier = borrowTier;
  return next;
});
const stock = computed(() => inventory(props.revision, props.box));
const preview = computed(() => {
  const own = dispatchPreview(stock.value, state.value);
  if (own.issue==='members' || own.issue==='groups') {
    // The owned-only preview misses both committed guests and potential new ones.
    if (form.resume?.trips.some(trip=>trip.loan)) return {...own, issue:null};
    if (state.value.context.borrowTier!==undefined && own.groups >= 2) return {...own, issue:null, needsGuest:true};
  }
  return own;
});
const pending = ref(saved?.pending ?? null);
const collected = ref(saved?.collected ?? []);
const elapsed = ref(saved?.elapsed ?? null);
watch([form,pending,collected,elapsed],()=>emit('remember',{revision:props.revision,form,pending:pending.value,
  collected:collected.value,elapsed:elapsed.value}),{deep:true});
const root = ref(null);
const active = computed(() => pending.value?.trips.filter(row => row.claim > pending.value.now) ?? []);
const frozen = computed(() => !!(pending.value || form.resume));
const needsNew = i => pending.value && collected.value.includes(i);
const canApply = computed(() => pending.value && collected.value.length && state.value.target &&
  (form.slots<3 || collected.value.length===active.value.length) &&
  elapsed.value > pending.value.now && elapsed.value < 1440);
watch([state, pending, preview], () => {
  const {target, context, night} = state.value;
  emit('change', {target:pending.value || preview.value.issue || empty.value ? null : target, context, night, revision:props.revision});
}, {immediate:true});

function record(prefix) {
  pending.value = prefix;
  collected.value = [];
  elapsed.value = null;
  nextTick(() => {
    root.value.querySelector('[data-collected]').focus({preventScroll:true});
    root.value.scrollIntoView({block:'start'});
  });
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
  nextTick(() => root.value.querySelector('[data-ug="resume"]').focus());
}
function restart() {
  pending.value = null;
  Object.assign(form, newPlan());
}
defineExpose({record});
</script>

<template>
  <div ref="root" class="ug-settings">
    <div v-if="!frozen" class="ug-start">
      <strong>{{ t('按坑位选当前洞窟','Match the caves to your bays') }}</strong>
      <span v-if="box.underground" data-ug="progress">{{ tf('{n} 坑 · 最高起层 F{f}',form.slots===1?'1 bay · Highest start F{f}':'{n} bays · Highest start F{f}',{n:form.slots,f:state.levels.at(-1)}) }}</span>
    </div>
    <p v-if="!frozen && !box.underground" class="ug-legacy">{{ t('旧 Box 没有地下进度。补选坑位和起层即可继续。','This Box lacks expedition settings. Choose your bays and starting floor to continue.') }}</p>
    <p v-else-if="!frozen && box.underground.top===undefined && state.levels.at(-1)<starts.at(-1)" class="ug-legacy">{{ t('若游戏中可选更高起层，请到「我的 Box」更新书签，从游戏重新导出并导入。','If the game allows a higher start, update the bookmark in My Box and import a fresh export from the game.') }}</p>
    <div v-if="!frozen && (!box.underground || side === undefined)" class="ug-row">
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
      <label v-if="side === undefined">
        {{ t('旧 Box 分为两地，神奥属于哪一侧？','This older Box has two sides. Which includes Sinnoh?') }}
        <select v-model="form.link" data-ug="link">
          <option value="" disabled>{{ t('选择地区归属','Choose side') }}</option>
          <option value="other">{{ t('原有地区','Home side') }}</option>
          <option value="sinnoh">{{ t('正在连接的新地区','Newly linked side') }}</option>
        </select>
      </label>
    </div>
    <div v-if="frozen" class="ug-record">
      <strong>{{ tf('已派 {n} 趟，个体不再复用', 'Trips sent {n} · Members reserved', {n:(pending || form.resume).trips.length}) }}</strong>
      <button type="button" @click="restart">{{ t('清空本页排程', 'Reset this plan') }}</button>
    </div>
    <div v-if="pending" class="ug-return">
      <strong>{{ form.slots>=3 ? t('整波收齐后，勾选全部坑位并填写新洞窟', 'Collect the whole wave, then check all returned bays and select the new caves') : t('收队后勾选已收回的坑位', 'After collection, check the bays you collected') }}</strong>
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
      <UndergroundCaveSelect v-for="i in form.slots" :key="i" :bay="i-1" v-model="form.themes[i-1]"
        :label="tf('坑 {i}', 'Bay {i}', {i}) + (needsNew(i-1) ? t(' · 新主题', ' · new cave') : '')"
        :disabled="frozen && !needsNew(i-1)" />
    </div>
    <p v-if="state.duplicate" role="alert">{{ t('当前洞窟不能重复，请核对坑位。', 'Current caves must be distinct. Check the bays.') }}</p>
    <p v-if="state.mismatch" role="alert">{{ t('坑数与扩格记录不一致，请重新导入。', 'Bay count and expansions conflict. Please reimport.') }}</p>
    <fieldset v-if="!pending" class="ug-goals" data-ug="goals">
      <legend>{{ t('想要的奖励','Reward goals') }}</legend>
      <div class="ug-goal-head">
        <span>{{ t('进阶石','Upgrade stones') }}</span>
        <button type="button" data-ug="all-stones" @click="form.goal.stones=form.goal.stones.length===5?[]:[...stones]">
          {{ form.goal.stones.length===5?t('取消全选','Clear stones'):t('全选进阶石','Select all stones') }}
        </button>
      </div>
      <div class="ug-targets">
        <button v-for="i in stones" :key="i" type="button" :data-stone="i" :aria-pressed="form.goal.stones.includes(i)" @click="toggleStone(i)">
          <span aria-hidden="true">{{ form.goal.stones.includes(i)?'✓':'+' }}</span>{{ labels[i] }}
        </button>
        <button type="button" data-ug="candy" :aria-pressed="form.goal.candy" @click="form.goal.candy=!form.goal.candy">
          <span aria-hidden="true">{{ form.goal.candy?'✓':'+' }}</span>{{ t('神奇糖果','Rare Candy') }}
        </button>
      </div>
      <small v-if="empty" role="alert">{{ t('至少选一项奖励。','Select at least one reward.') }}</small>
      <small v-else-if="form.goal.candy && form.goal.stones.length">{{ t('兼顾糖果和进阶石。若有明显取舍，可在结果中改选侧重。','Balance candy and stones. Alternatives appear when there’s a clear trade-off.') }}</small>
      <small v-else-if="form.goal.stones.length===5">{{ t('五档全选，按碎片和晶洞的综合等值配队。','All five tiers use the combined value of shards and geodes.') }}</small>
      <small v-else-if="form.goal.stones.length">{{ t('优先高档，差距不明显时再比较下一档。','Higher tiers come first. Close results are compared on the next tier.') }}</small>
      <small v-else>{{ t('按每趟普通层和守卫的预计糖果数配队。','Plan for candy from regular floors and guards.') }}</small>
    </fieldset>
    <div v-if="!pending" class="ug-borrow" :class="{ enabled:form.borrowEnabled }">
      <button type="button" role="switch" data-ug="borrow" :aria-checked="form.borrowEnabled" @click="form.borrowEnabled=!form.borrowEnabled">
        <span class="ug-track" aria-hidden="true"></span>{{ t('推荐好友借位','Suggest a guest') }}
        <span class="ug-state">{{ form.borrowEnabled ? t('开','On') : t('关','Off') }}</span>
      </button>
      <small v-if="form.borrowEnabled && state.borrowBlocked" data-ug="borrow-blocked" role="status">{{ t('关都或神奥尚未合流，地下只能派自有成员。合流后重新导入 Box 再试借位。','While Kanto or Sinnoh is separate, only your own Pokémon can go underground. Reimport your Box after merging to try a guest.') }}</small>
      <template v-else-if="form.borrowEnabled">
        <label>{{ t('亲密度','Friendship') }}
          <select v-model.number="form.borrowTier" data-ug="tier">
            <option v-for="([zh,en,pct],i) in tiers" :key="i" :value="i">{{ t(zh,en) }} · {{ t('战利品','Loot') }} +{{ pct }}%</option>
          </select>
        </label>
      </template>
    </div>
    <div v-if="!frozen && (preview.issue || (!form.borrowEnabled && preview.possible && preview.shortfall))"
      class="ug-check" role="status" data-ug="eligibility" :data-issue="preview.issue">
      <p v-if="preview.issue==='link'">{{ t('导出时已打通神奥联盟，选原有地区。还在挑战神奥，选新地区。','Choose Home after clearing the Sinnoh League, or the newly linked side if still playing through Sinnoh at export.') }}</p>
      <p v-else-if="preview.issue==='invalid'">{{ t('请核对坑位、起层和当前洞窟。','Check your bays, starting floors and visible caves.') }}</p>
      <template v-else>
        <p v-if="state.context.borrowTier!==undefined && (preview.issue==='members' || preview.issue==='groups')">{{ t('每队最多借 1 只，还需要 2 只可同队的自有成员。','Each trio needs two compatible Pokémon from your Box and can include one guest.') }}</p>
        <p v-else-if="preview.issue==='members'">{{ tf('每趟需要 3 只，还差 {n} 只才能出发。','Each trip needs 3 members. You need {n} more to dispatch.',{n:3-preview.available}) }}</p>
        <p v-else-if="preview.issue==='groups'">{{ tf('同队需要 3 个不同组，目前只有 {n} 组。同形态同色的重复个体算一组，Mega 和原始形态合计限 1 只。请补充可同队的成员后重新导入。','Your members cover {n} of the 3 groups needed. Copies of the same form and color count as one group. Mega and Primal forms share one slot. Add compatible members and reimport.',{n:preview.groups}) }}</p>
        <template v-if="preview.issue==='members' || preview.issue==='groups'">
          <p v-if="preview.excluded.REGION && state.link==='sinnoh'">{{ t('神奥尚未合流时，只能派神奥一侧的成员。请核对连接状态。若仍未合流，请在神奥补齐队员，或合流后重新导出并导入。','Until Sinnoh merges, only members on the Sinnoh side can go. Check the link status. If it is still separate, add members there or export and reimport after merging.') }}</p>
          <p v-else-if="preview.excluded.REGION">{{ t('其他尚未合流地区的成员无法派往神奥。请核对连接状态，合流后重新导出并导入。','Members in another unmerged region cannot go to Sinnoh. Check the link and export and reimport after merging.') }}</p>
          <p v-if="!form.borrowEnabled && preview.issue==='members' && preview.available===preview.total">{{ t('补齐可同队的成员后，请重新导出并导入 Box。','Add eligible members, then export and reimport your Box.') }}</p>
        </template>
        <p v-if="state.context.borrowTier===undefined && preview.possible && preview.shortfall" data-ug="short">{{ tf('按人数最多可派 {n} 趟，派满还差 {gap} 只。可尝试生成部分计划。','By headcount, up to {n} of {max} trips are possible. You need {gap} more for a full day. Try generating a partial plan.',{n:preview.tripUpperBound,max:state.maxTrips,gap:preview.shortfall}) }}</p>
      </template>
    </div>
    <button v-if="pending" class="apply" type="button" data-ug="apply" :disabled="!canApply" @click="applyVisit">
      {{ t('确认归队和新主题，再点生成', 'Confirm returns and caves, then generate again') }}
    </button>
    <p v-else-if="form.resume" tabindex="-1" data-ug="resume">{{ form.resume.now===0
      ?t('已保留上次派出的队伍。生成剩余排程后，等已派队伍全部收回再继续。','Your dispatched teams are reserved. Generate the remaining waves and collect all active teams before continuing.')
      :t('当前条件已更新，点击生成续排。已派趟次的收益仍为预估。', 'Conditions updated. Generate to replan. Previous trips still use estimated yields.') }}</p>
  </div>
</template>

<style scoped>
.ug-settings { --vp-c-brand-1:var(--tone); --vp-c-brand-soft:var(--wash); scroll-margin-top: 120px; font-size: 14px; line-height: 1.55; }
.ug-record, .ug-row, .ug-confirm, .ug-start { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; margin: 9px 0; }
.ug-record, .ug-start { justify-content: space-between; }
.ug-start { margin-top:0; gap:3px 12px; }
.ug-start strong {font-size:17px;}
.ug-goals {min-inline-size:0;border:0;padding:0;margin:16px 0 0;}
.ug-goals legend {padding:0;font-size:16px;font-weight:700;}
.ug-goal-head {display:flex;justify-content:space-between;align-items:center;font-size:14px;}
.ug-goal-head button {color:var(--tone);font-weight:600;min-height:36px;}
.ug-targets {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(116px,100%),1fr));gap:6px;}
.ug-targets button {display:flex;align-items:center;justify-content:center;gap:5px;min-height:42px;font-size:14px;border:1px solid var(--vp-c-border);border-radius:9px;}
.ug-targets [aria-pressed=true] {font-weight:650;border-color:var(--tone);background:var(--ug-wash);color:var(--tone);}
.ug-goals button:focus-visible {outline:2px solid var(--tone);outline-offset:2px;}
.ug-goals small {display:block;line-height:1.5;color:var(--vp-c-text-2);margin-top:7px;font-size:13px;}
.ug-settings .ug-legacy {font-size:14px;color:var(--tone);font-weight:600;}
.ug-settings .ug-borrow {margin-top:14px;border-top:1px solid var(--line);padding-top:12px;}
.ug-settings .ug-borrow small {flex:1 1 300px;}
.ug-borrow.enabled small {flex-basis:100%;}
.ug-state {font-size:13px;font-weight:650;color:var(--vp-c-text-2);}
.enabled .ug-state {color:var(--tone);}
.ug-settings .ug-record button {min-height:40px;padding:4px 10px;border:1px solid var(--line);border-radius:8px;}
.ug-row label:has([data-ug=link]) {max-width:100%;}
.ug-settings [data-ug=resume] {scroll-margin-top:120px;}
.ug-start span { font-size:13px; color:var(--vp-c-text-2); }
.ug-settings :is(select,button,input):focus-visible { outline:3px solid var(--tone); outline-offset:2px; }
.ug-settings p { color: var(--vp-c-text-2); margin: 6px 0; }
button { color: var(--vp-c-brand-1); font-weight: 600; }
.ug-confirm label { display: flex; align-items: center; gap: 7px; cursor: pointer; min-height: 32px; }
input[type=checkbox] { appearance: auto; width: 16px; height: 16px; flex: none; accent-color: var(--vp-c-brand-1); }
.ug-row { align-items: end; }
.ug-row label, .ug-return > label { display: grid; gap: 4px; min-width: 0; }
.caves:empty { display:none; }
@container (min-width:310px) and (max-width:460px) {
  .ug-row.caves { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
}
.ug-borrow, .ug-borrow button, .ug-borrow label { display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; }
.ug-borrow { gap:8px 22px; }
.ug-borrow button { min-height:38px; color:inherit; cursor:pointer; }
.ug-track { display:flex; width:36px; padding:3px; background:var(--vp-c-text-2); border-radius:20px; }
.ug-track::before { content:''; width:14px; height:14px; border-radius:50%; background:var(--surface); }
.enabled .ug-track { justify-content:flex-end; background:var(--tone); }
.enabled button { color:var(--tone); }
.ug-borrow label { min-width:0; font-weight:600; }
.ug-borrow select {font-weight:500; color:var(--tone); border-color:var(--ug-border); background:var(--ug-wash);}
@container underground (max-width:480px) {
  .ug-borrow label {width:100%;}
  .ug-borrow select {flex:1; min-width:0;}
}
.ug-borrow small { flex-basis:100%; font-size:13px; color:var(--vp-c-text-2); }
.ug-check { padding: 10px 12px; background: var(--vp-c-bg-soft); border-radius: 8px; margin-top: 12px; }
.ug-check p { margin: 0; }
.ug-check p + p {margin-top:5px;}
select, input[type=number] { appearance: auto; border: 1px solid var(--vp-c-border); border-radius: 8px; padding: 6px 10px; min-height: 38px; background: var(--vp-c-bg); color: var(--vp-c-text-1); max-width: 100%; }
.ug-return { background: var(--vp-c-bg-soft); padding: 12px; border-radius: 10px; }
.apply { padding: 9px 14px; background: var(--vp-c-brand-soft); border-radius: 8px; }
.apply:disabled { opacity: .55; cursor: not-allowed; }
.ug-settings [role=alert] { color: var(--vp-c-danger-1); }
</style>
