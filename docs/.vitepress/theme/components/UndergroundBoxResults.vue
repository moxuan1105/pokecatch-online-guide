<script setup>
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import { sections, commitWave } from '../utils/undergroundBoxPage.mjs';
import data from '../../data/underground-full.json';
import dictionary from '../../data/en-dict.json';
import PokemonSlot from './PokemonSlot.vue';
import BoxDayCareNotice from './BoxDayCareNotice.vue';

const props = defineProps(['report','box','revision','target','resume']);
const emit = defineEmits(['record']);
const { t, tf, pokeName, isEn } = useLocale();
const { trUgTheme } = useDomainI18n();
const selected = defineModel('plan', { default:'income' });
const plan = computed(() => props.report[selected.value]);
const now = computed(() => props.resume?.now ?? 0);
const rows = computed(() => sections(plan.value,props.target.themes,now.value));
const gap = computed(() => props.report.difference);
const member = key => props.box.mons[index(key)];
const index = key => Number(key.split(':')[1]);
const label = id => trUgTheme(data.themes.find(t => t.key === id).shortZh);
const num = v => v.toFixed(2);
const signed = (x,d=2) => (x>0?'+':'')+x.toFixed(d);
const minutes = v => tf('{n} 分钟','{n} min',{n:Math.ceil(v)});
const time = v => '+'+Math.ceil(v);
const names = computed(() => ({
  current:t('本轮方案','This wave'), later:t('后续条件预案','Conditional later trips'),
  protected:t('已派出 · 不再选用','Already sent · reserved')
}));
const moveNames = new Map(Object.entries(dictionary.moves).map(([zh,en])=>[
  en.toLowerCase().replace(/[^a-z0-9]+/g,'-'),{zh,en}]));
function moveName(id) {
  const entry=moveNames.get(id);
  return (isEn.value?entry?.en:entry?.zh) || id;
}
function record() {
  emit('record',commitWave(plan.value, props.target.themes, props.revision, now.value, props.resume));
}
</script>

<template>
  <section class="ug-plans" data-ug="results">
    <div class="ug-head">
      <strong>{{ t('本次搜索推荐', 'Recommended in this search') }}</strong>
      <span>{{ tf('可用 {n} 只 · 每趟 3 只', '{n} available · 3 per trip', {n:report.pool.available}) }}</span>
    </div>
    <p v-if="report.pool.shortfall" class="ug-warning" data-ug="short">
      {{ tf('派满还缺 {n} 只，先列可排趟次。', 'Short by {n} members for a full day. Showing feasible trips.', {n:report.pool.shortfall}) }}
    </p>
    <p v-if="report.reason === 'BUDGET_EXHAUSTED'" class="ug-warning">
      {{ t('本档搜索未排满，可换更高档重算。','Search ended with unfilled trips. Try a higher setting.') }}
    </p>
    <div class="ug-choices" role="group" :aria-label="t('选择方案','Choose a plan')">
      <button v-for="id in ['income','easy']" :key="id" type="button" :data-plan="id" :aria-pressed="selected === id" @click="selected=id">
        <span class="ug-line">
          <b>{{ id==='income'?t('总收益优先','Yield first'):t('省操作优先','Fewer visits') }}</b>
          <span>{{ tf('{n}/{max} 趟','{n}/{max} trips',{n:report[id].count,max:target.maxTrips}) }}</span>
        </span>
        <span class="ug-line">
          <strong>{{ num(report[id].eq) }}</strong>{{ t('预计总等值','est. total value') }}
        </span>
        <span>{{ t('真碎片','Shards') }} {{ num(report[id].shards) }} · {{ t('晶洞折价','Geode value') }} {{ num(report[id].geodeEq) }}</span>
        <span>{{ tf('回访 {n} 次','{n} visits',{n:report[id].visits}) }} · {{ minutes(report[id].minutes) }}</span>
      </button>
    </div>
    <p class="ug-gap">{{ t('总收益方案减省操作方案','Yield first minus fewer visits') }} ·
      {{ t('等值','Value') }} {{ signed(gap.eq) }} · {{ t('真碎片','Shards') }} {{ signed(gap.shards) }} ·
      {{ t('晶洞折价','Geode value') }} {{ signed(report.income.geodeEq-report.easy.geodeEq) }} ·
      {{ t('回访','Visits') }} {{ signed(gap.visits,0) }} · {{ signed(gap.minutes,1) }} {{ t('分钟','min') }}
    </p>
    <p class="ug-note">{{ t('收益按完整掉落池预估，晶洞折价不计入真碎片。稀有晶洞可能改变两案的实际收益排名。','Yield assumes the full drop pool. Geode value is separate from shards. A rare geode can reverse the actual yield ranking.') }}</p>
    <p class="ug-note">{{ t('耗时和回访次数均为预估。按新洞窟续排后，省操作方案也可能需要更多回访。回访计末次收队，不计首次派出。下列时间为距首次派出的分钟数。','Time and visits are estimates. After replanning for new caves, the fewer-visits plan can take more visits. Count the final collection, excluding the initial dispatch. Times are minutes since first dispatch.') }}</p>
    <div class="ug-schedule"><b>{{ t('预计回访','Estimated visits') }}</b>
      <span v-for="v in plan.returns" :key="v">{{ time(v) }}</span>
    </div>
    <template v-for="section in ['current','later','protected']" :key="section">
      <section v-if="rows[section].length || section==='current'" :data-section="section">
        <div class="ug-section">{{ names[section] }} · {{ rows[section].length }}</div>
        <p v-if="section==='later'" class="ug-note">{{ t('下列主题是条件示例。收队后以游戏实际主题重新生成，不要提前派出。','Caves below are scenarios. Replan with the actual caves after collection. Do not send these teams yet.') }}</p>
        <p v-if="section==='current' && !rows.current.length">{{ t('先收队，再按实际主题续排。','Collect first, then replan with the revealed caves.') }}</p>
        <article v-for="trip in rows[section]" :key="trip.order.join()" :data-trip="trip.slot">
          <header>
            <b>{{ tf('坑 {n}', 'Bay {n}', {n:trip.slot+1}) }} · {{ label(trip.theme) }} · F{{ trip.fromFloor }}</b>
            <span>{{ t('派','Send') }} {{ time(trip.start) }} · {{ t('结束','End') }} {{ time(trip.end) }} · {{ t('收','Collect') }} {{ time(trip.claim) }}</span>
          </header>
          <ol>
            <li v-for="(key,i) in trip.order" :key="key" :data-member="index(key)">
              <span class="ug-position">{{ i+1 }}</span>
              <PokemonSlot variant="avatar" size="sm" :id="member(key).id" :shiny="member(key).shiny" />
              <div><b>{{ pokeName(member(key).id) }}{{ member(key).shiny?' ★':'' }}</b>
                <small>Box #{{ index(key)+1 }} · Lv.{{ member(key).level }} · R{{ member(key).rank }}</small>
              </div>
            </li>
          </ol>
          <BoxDayCareNotice v-if="section!=='protected'" :box="box" :order="trip.order" />
          <div v-for="c in trip.changes" :key="c.key" class="ug-edit">
            Box #{{ index(c.key)+1 }} · {{ c.restore?t('恢复','Restore'):t('禁用','Disable') }}
            {{ (c.restore || c.disable).map(moveName).join(' / ') }} ·
            {{ t('配对复测等值增量','Paired value gain') }} {{ signed(trip.acceptedGain) }}
          </div>
          <footer>{{ t('预计真碎片','Est. shards') }} {{ num(trip.shards) }} · {{ t('晶洞折价','Geode value') }} {{ num(trip.geodeEq) }} · {{ t('合计等值','Value') }} {{ num(trip.eq) }}</footer>
        </article>
        <button v-if="section==='current' && rows.later.length" class="ug-next" type="button" data-ug="record" @click="record">
          {{ rows.current.length ? t('已按本批派出，记录并准备收队','I sent this batch · record and prepare to collect') : t('登记收队和新主题','Record returns and new caves') }}
        </button>
      </section>
    </template>
  </section>
</template>

<style scoped>
.ug-plans { min-width: 0; font-size: 14px; line-height: 1.55; color: var(--vp-c-text-1); }
.ug-head, .ug-line, header, .ug-schedule { display:flex; align-items:center; gap:5px 10px; justify-content:space-between; flex-wrap:wrap; }
.ug-head strong, .ug-section { font-size:16px; font-weight:650; }
.ug-choices { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-top:10px; }
.ug-choices button { display:grid; text-align:left; gap:4px; padding:12px 14px; border:1px solid var(--vp-c-divider); border-radius:12px; font-size:13px; background:var(--vp-c-bg); color:var(--vp-c-text-1); }
.ug-line b { font-size:15px; }
.ug-line strong { font-size:22px; letter-spacing:-.02em; }
.ug-choices button[aria-pressed=true] { background:var(--vp-c-brand-soft); border-color:var(--vp-c-brand-1); box-shadow:inset 0 0 0 1px var(--vp-c-brand-1); }
.ug-choices button:hover { border-color:var(--vp-c-brand-1); }
.ug-choices button[aria-pressed=true] b, .ug-section, .ug-position { color:var(--vp-c-brand-1); }
.ug-plans p { margin:7px 0; }
.ug-note, small, header span, footer, .ug-head span { font-size:13px; color:var(--vp-c-text-2); }
.ug-warning, .ug-edit { color:var(--vp-c-warning-1); }
.ug-schedule { justify-content:start; margin-top:12px; }
.ug-schedule span { background:var(--vp-c-default-soft); padding:2px 9px; border-radius:6px; }
.ug-section { margin:16px 0 7px; }
article { border:1px solid var(--vp-c-divider); padding:10px 14px; border-radius:12px; margin-bottom:9px; background:var(--vp-c-bg); }
[data-section=current] article { border-inline-start:3px solid var(--vp-c-brand-1); }
[data-section=later] article { background:var(--vp-c-bg-soft); }
.ug-plans ol { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px; padding:0; margin:10px 0; list-style:none; }
.ug-plans li { margin:0; display:flex; align-items:center; gap:6px; min-width:0; }
small { display:block; font-size:12px; }
.ug-position { font-weight:650; }
.ug-next { background:var(--vp-c-brand-3); color:var(--vp-c-white); border-radius:9px; padding:10px 15px; font-weight:600; }
@container underground (max-width:640px) {
  .ug-choices, .ug-plans ol { grid-template-columns:1fr; }
  .ug-choices button { padding:9px 12px; gap:1px; }
  .ug-line strong { font-size:19px; }
  article { padding:10px; }
}
</style>
