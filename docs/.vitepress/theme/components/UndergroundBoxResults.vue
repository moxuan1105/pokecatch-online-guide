<script setup>
import { computed, ref } from 'vue';
import { useLocale } from '../utils/i18n';
import { useDomainI18n } from '../utils/domainI18n';
import { sections, commitWave, tripMembers, waveGroups, dispatchNotes } from '../utils/undergroundBoxPage.mjs';
import { boxMembers } from '../utils/box.mjs';
import { boxTripRequest } from '../utils/undergroundSimulation.mjs';
import TeamSimulationLink from './TeamSimulationLink.vue';
import { caveNames, caveTypes } from '../utils/undergroundThemes.mjs';
import UndergroundTripStats from './UndergroundTripStats.vue';
import UndergroundTypes from './UndergroundTypes.vue';
import PokemonSlot from './PokemonSlot.vue';
import BoxMoveSettings from './BoxMoveSettings.vue';

const props = defineProps(['report','box','revision','target','resume','night','borrowTier']);
const emit = defineEmits(['record']);
const { t, tf, pokeName } = useLocale();
const { trUgTheme } = useDomainI18n();
const selected = defineModel('plan', { default:'income' });
// Use the original solver's entire no-new-guest schedules. Swapping one
// member in a trip would leave the rest of the day and its yield invalid.
const ownKey = defineModel('ownKey',{default:''});
const fallback = computed(() => props.report.borrow?.fallback);
const canCompare = computed(() => fallback.value && ['income','easy'].some(id=>props.report.borrow[id].used));
const reportKey = computed(() => JSON.stringify([props.revision,props.report.rules,props.target,
  props.night,props.report.quality,props.borrowTier,props.resume?.now,props.resume?.trips.map(t=>t.order)]));
const own = computed(() => !!canCompare.value && ownKey.value===reportKey.value);
const plans = computed(() => own.value ? fallback.value : props.report);
const plan = computed(() => plans.value[selected.value]);
const borrow = computed(() => own.value ? null : props.report.borrow);
const choice = computed(() => borrow.value?.[selected.value]);
const sharedOutcome = computed(() => {
  if (!borrow.value) return false;
  const {income,easy}=borrow.value;
  if (!income.baseline || !easy.baseline) return !income.baseline && !easy.baseline;
  return !income.used && !easy.used;
});
const stock = computed(() => ({ mons: boxMembers(props.box) }));
const replay = computed(() => ({ night: props.night, seed: props.report.seeds.verify }));
const now = computed(() => props.resume?.now ?? 0);
// The guest needs the borrower's dex. Only owned members have assignment offsets.
const roster = trip => trip.loan && trip.loanShinyBonus==null ? props.box : stock.value;
function lineup(trip){
  return tripMembers(roster(trip),trip).map(m => ({...m,
    notes:m.source==='loan' ? {} : dispatchNotes(props.box,trip,m.index,now.value)
  }));
}
const suggestions = computed(() => plan.value.trips.filter(trip=>trip.loan&&!trip.protected));
const rows = computed(() => sections(plan.value,props.target.themes,now.value));
const fixed = computed(() => props.report.forecast==='fixed-waves');
const waves = computed(() => fixed.value ? waveGroups(plan.value) : []);
const groups = computed(() => {
  const list=fixed.value ? [...waves.value] : [{type:'current',trips:rows.value.current}];
  if(!fixed.value&&rows.value.later.length)list.push({type:'later',trips:rows.value.later});
  if(rows.value.protected.length)list.push({type:'protected',trips:rows.value.protected});
  return list;
});
const root=ref(null);
function showWave(wave){
  const heading=root.value.querySelector('[data-wave="'+wave+'"]');
  heading.focus({preventScroll:true});
  heading.scrollIntoView({block:'start'});
}
const label = id => trUgTheme(caveNames[id]);
const num = v => v.toFixed(2);
const minutes = v => tf('{n} 分钟','{n} min',{n:v.toFixed(1)});
const time = v => '+'+Math.ceil(v);
const signed = (n,d=2) => Number(n.toFixed(d)) ? (n>0?'+':'')+n.toFixed(d) : (0).toFixed(d);
function borrowSummary({used,baseline,delta}) {
  if (borrow.value.status==='budget-exhausted') return t('借位比较未完成，保留原排程。可尝试更深的搜索。','Loan comparison incomplete. Original plan kept. Try a deeper search.');
  if (!baseline) return t('不借无法成队','No eligible trio without borrowing');
  if (!used) return t('本次未找到更好的借位方案','No better loan found in this search');
  const value = tf('相比不借，全天 {n} 碎片等值','{n} daily shard value vs. no loan',{n:signed(delta.eq)});
  if (!delta.visits) return value;
  const n=Math.abs(delta.visits);
  const visits=delta.visits<0 ? tf('少回访 {n} 次',n===1?'1 fewer visit':'{n} fewer visits',{n})
    : tf('多回访 {n} 次',n===1?'1 more visit':'{n} more visits',{n});
  return value+' · '+visits;
}
const borrowChanges = computed(() => {
  const delta=choice.value.delta;
  return [
    [t('真碎片','Shards'),delta.shards,2], [t('晶洞折价','Geode value'),delta.geodeEq,2],
    [t('趟数','Trips'),delta.count,0], [t('耗时','Time'),delta.minutes,1,t(' 分钟',' min')]
  ].filter(([,n,d])=>Number(n.toFixed(d))).map(([name,n,d,unit=''])=>name+' '+signed(n,d)+unit).join(' · ');
});
const names = computed(() => ({
  current:t('本轮可派','Dispatch now'), later:t('后续条件预案','Conditional later trips'),
  protected:t('已派出 · 成员已保留','Already sent · members reserved')
}));
const comparison = computed(() => {
  const {income,easy}=plans.value;
  const changes=[
    [t('碎片等值','Shard value'),income.eq-easy.eq,2],
    [t('真碎片','Shards'),income.shards-easy.shards,2],
    [t('晶洞折价','Geode value'),income.geodeEq-easy.geodeEq,2],
    [t('回访','Visits'),income.visits-easy.visits,0],
    [t('分钟','Minutes'),income.minutes-easy.minutes,1]
  ].filter(([,value,d])=>Number(value.toFixed(d)));
  return changes.length
    ? [t('总收益方案比省操作方案','Yield first vs. fewer visits'),...changes.map(([name,value,d])=>name+' '+signed(value,d))].join(' · ')
    : t('两案预计收益、回访次数和耗时相同。','Both plans have the same estimated yield, visits and duration.');
});
function record() {
  emit('record',commitWave(plan.value, props.target.themes, props.revision, now.value, props.resume, replay.value));
}
</script>

<template>
  <section ref="root" class="ug-plans" data-ug="results" :data-own="own" :aria-label="t('我的派遣计划','My dispatch plan')">
    <div class="ug-heading" aria-live="polite">
      <h3>{{ t('全天方案','Daily plans') }}</h3>
      <span v-if="own" role="status">{{ t('不新增借员','No new guest') }}</span>
      <span v-else-if="choice?.used">{{ t('含好友借位','With a guest') }}</span>
      <span v-else-if="plan.trips.some(trip=>trip.loan)">{{ t('含已借成员','Includes existing loans') }}</span>
      <span v-else>{{ t('自有队伍','Own teams') }}</span>
    </div>
    <button v-if="canCompare" type="button" class="ug-fallback" :aria-pressed="own" @click="ownKey=own?'':reportKey">
      {{ own?t('返回借位比较','Back to guest comparison'):t('借不到？查看不借方案','Guest unavailable? See plans without a new guest') }}
    </button>
    <p v-if="own" class="ug-warning" role="status">{{ t('已切换整套排程，请按下方队伍重新核对派遣。','The full schedule has changed. Check the teams below before dispatch.') }}</p>
    <p v-if="!own && resume && report.pool.shortfall" class="ug-warning" data-ug="short">
      {{ tf('派满还缺 {n} 只，先列可排趟次。', 'Short by {n} members for a full day. Showing feasible trips.', {n:report.pool.shortfall}) }}
    </p>
    <div class="ug-choices" role="group" :aria-label="t('选择方案','Choose a plan')">
      <button v-for="id in ['income','easy']" :key="id" type="button" :data-plan="id" :aria-pressed="selected === id" @click="selected=id">
        <span class="ug-line">
          <b><i class="ug-pick" aria-hidden="true">{{ selected===id?'✓':'' }}</i>{{ id==='income'?t('总收益优先','Yield first'):t('省操作优先','Fewer visits') }}</b>
          <span>{{ tf('{n}/{max} 趟','{n}/{max} trips',{n:plans[id].count,max:target.maxTrips}) }}</span>
        </span>
        <span class="ug-value"><strong>{{ num(plans[id].eq) }}</strong> {{ t('预计碎片等值','est. shard value') }}</span>
        <span>{{ t('真碎片','Shards') }} {{ num(plans[id].shards) }} · {{ t('晶洞折价','Geode value') }} {{ num(plans[id].geodeEq) }}</span>
        <span>{{ tf('回访 {n} 次',plans[id].visits===1?'1 visit':'{n} visits',{n:plans[id].visits}) }} · {{ minutes(plans[id].minutes) }}</span>
        <span v-if="borrow && !sharedOutcome" class="ug-delta" :data-delta="id">{{ borrowSummary(borrow[id]) }}</span>
      </button>
    </div>
    <p v-if="sharedOutcome" class="ug-delta" data-delta="both">{{ borrowSummary(choice) }}</p>
    <div v-if="choice?.used" class="ug-advice" data-ug="borrow-result" aria-live="polite">
      <div class="ug-line">
        <strong v-for="trip in suggestions" :key="trip.order.join()">
          {{ t('建议借','Suggested loan') }} · {{ pokeName(trip.loan.id) }} · {{ trip.loan.shiny?t('异色','Shiny'):t('普通色','Regular') }}
          <span>{{ fixed ? tf('第 {n} 波','Wave {n}',{n:trip.wave+1}) : tf('坑 {n}','Bay {n}',{n:trip.slot+1}) }} · {{ label(trip.theme) }}</span>
        </strong>
        <span>{{ tf('仅借员所在趟 · 战利品 +{n}%','Loot +{n}% on trips with a guest',{n:Math.round(borrow.bonus*100)}) }}</span>
      </div>
      <p v-if="choice.baseline">
        {{ tf('不借预计全天 {n} 碎片等值','Without borrowing, expect {n} in daily shard value',{n:num(choice.baseline.eq)}) }}
        <span v-if="borrowChanges"> · {{ borrowChanges }}</span>
      </p>
      <p>{{ t('需已通过神奥和借员所属地区联盟。派出前，在游戏里确认好友已挂出对应形态和颜色，且今天仍可借。','Clear the Leagues in Sinnoh and the guest’s region. Before dispatch, check that a friend offers this form and color and you can still borrow it today.') }}</p>
      <small>{{ t('假设借员满级满进阶、无口味、招式全开，图鉴加成按你的 Box 计算。','Assumes max level and rank, no taste, all moves enabled and your Pokédex bonus.') }}</small>
      <p v-if="choice.baseline && !fallback">{{ t('借不到时，关闭推荐好友借位后重新生成。','If unavailable, turn off guest suggestions and generate again.') }}</p>
      <p v-if="!choice.baseline" class="ug-warning">{{ t('借不到时，需补充可同队的自有成员并重新导入。','If unavailable, add compatible Pokémon to your Box and import again.') }}</p>
      <details class="ug-loan-rules">
        <summary>{{ t('好友挂位与每日额度','Listings and daily loan limits') }}</summary>
        <p>{{ t('从 0.6.312 起，每天从同一好友最多借 3 只。空位可立即补，替换或撤下要等到巴黎时间午夜。跨日收队也可能用掉今天的名额。','From 0.6.312, you can borrow up to 3 Pokémon per friend per day. Empty slots fill immediately. Replacements and removals take effect at midnight in Paris. Collecting an overnight trip can use today’s allowance.') }}</p>
        <p>{{ t('从 0.6.313 起，好友已挂出的成员去地下或寄养后仍可借。加好友后的 24 小时限制只管删除好友，借用无需等待。','From 0.6.313, listed Pokémon stay available when their owner sends them underground or to Day Care. The 24-hour wait applies only to removing friends.') }}</p>
      </details>
    </div>
    <p v-else-if="borrowTier!==undefined && !borrow && !own" class="ug-warning" role="status">{{ t('本次没有借位对照数据，无法判断借位收益。','Loan comparison unavailable. This result cannot show how much borrowing would help.') }}</p>
    <details class="ug-gap"><summary>{{ t('两案相差多少？','Compare these plans') }}</summary><p>{{ comparison }}</p></details>
    <div v-if="fixed" class="ug-day">
      <strong>{{ t('派出与收队','Dispatch and collection') }}</strong>
      <p>{{ t('按洞名派齐本波，等最慢的一队结束，全部领取后再派下一波。时间从首次派出算起，单位为分钟。','Match caves by name. Send the entire wave, wait for its last team, then collect all before starting the next wave. Times are minutes from the first dispatch.') }}</p>
      <div class="ug-links">
        <button v-for="w in waves" :key="w.wave" type="button" @click="showWave(w.wave)">
          <b>{{ tf('第 {n} 波','Wave {n}',{n:w.wave+1}) }}</b>
          <span>{{ time(w.start) }} → {{ time(w.claim) }} {{ t('分','min') }}</span>
          <span>{{ w.trips.map(trip=>label(trip.theme)).join(' · ') }}</span>
        </button>
      </div>
    </div>
    <div v-else class="ug-schedule" aria-live="polite">
      <b>{{ t('预计回访','Estimated visits') }}</b>
      <span v-for="v in plan.returns" :key="v" :class="{past:v<=now}">{{ time(v) }}</span>
      <small>{{ t('从首次派出算起，单位为分钟，含最后收队。','Minutes from first dispatch, including final collection.') }}</small>
    </div>
    <div class="ug-instructions">
      <strong>{{ t('按编号编队 · 自动首发与替换','Use numbered slots · Automatic lead and switching') }} · {{ night?t('新派按夜间模拟','New trips at night'):t('新派按白天模拟','New trips by day') }}</strong>
      <span>{{ t('按成员标注禁用或恢复招式，其余保持开启。','Apply the move changes shown on each member. Leave all other moves enabled.') }}</span>
    </div>
    <p v-if="!fixed && plan.conditional" class="ug-warning">{{ t('后续洞窟仅为假设，收队后请按实际洞窟续排。','Future caves are estimates. Replan with the caves revealed after collection.') }}</p>
    <details class="ug-note">
      <summary>{{ t('收益估算与限制','How yield is estimated') }}</summary>
      <p>
      <template v-if="!borrow && !plan.trips.some(trip=>trip.loan)">{{ t('按自有队伍估算收益和耗时，不含好友加成。','Estimates use your own team and exclude friend bonuses. Times may vary.') }}</template>
      <template v-else-if="choice?.used">{{ t('亲密度不增加晶洞、石板或化石。','Friendship does not boost geodes, plates or fossils.') }}</template>
      {{ t('晶洞折价不计入真碎片，稀有掉落可能改变收益排名。','Geode value is separate from shards. Rare drops may reverse the ranking.') }}
      </p>
    </details>
    <template v-for="{type,start,claim,wave,trips} in groups" :key="wave??type">
      <component :is="type==='wave'||type==='current'?'section':'details'" :data-section="type">
        <h3 v-if="type==='wave'" :data-wave="wave" tabindex="-1" class="ug-section ug-wave">
          <span>{{ tf('第 {n} 波 · {count} 趟','Wave {n} · Trips {count}',{n:wave+1,count:trips.length}) }}</span>
          <small>{{ t('派出','Send') }} {{ time(start) }} · {{ t('整波收队','Collect all') }} {{ time(claim) }} {{ t('分','min') }}</small>
        </h3>
        <component v-else :is="type==='current'?'div':'summary'" class="ug-section">
          {{ names[type] }} · {{ trips.length }}
          <small v-if="type==='later'">{{ t('收队后按实际洞窟续排，暂勿派出。','Wait for collection and replan with the revealed caves.') }}</small>
        </component>
        <p v-if="type==='current' && !trips.length">{{ rows.protected.some(trip=>trip.claim>now)
          ? t('先收队，再按实际主题续排。','Collect first, then replan with the revealed caves.')
          : t('本次未排出新队伍。','No new teams were scheduled.') }}</p>
        <div class="ug-trips">
          <article v-for="trip in trips" :key="trip.order.join()" :data-trip="trip.slot">
            <header>
              <div class="ug-cave-title">
                <b><template v-if="type!=='wave' || rows.current.includes(trip)">{{ tf('坑 {n}', 'Bay {n}', {n:trip.slot+1}) }} · </template>{{ label(trip.theme) }}</b>
                <span><UndergroundTypes :types="caveTypes[trip.theme]" /></span>
              </div>
              <span v-if="type==='wave'">{{ t('预计结束','Est. finish') }} {{ time(trip.end) }} {{ t('分','min') }}</span>
              <span v-else class="ug-timing">
                <span>{{ t('派出','Send') }} {{ time(trip.start) }}</span>
                <span>{{ t('结束','End') }} {{ time(trip.end) }}</span>
                <span>{{ t('收队','Collect') }} {{ time(trip.claim) }}</span>
              </span>
            </header>
            <UndergroundTripStats :start="trip.fromFloor" :floor="trip.meanFloor" :minutes="trip.minutes" :value="trip.eq" />
            <strong v-if="trip.meanFloor<=trip.fromFloor-1" class="ug-warning">{{ t('未通过起层','Starting floor not cleared') }}</strong>
            <ol :aria-label="t('编队顺序','Team slots')">
              <li v-for="(m,i) in lineup(trip)" :key="trip.order[i]" :data-member="m.index" :class="{'ug-guest':m.source==='loan'}">
                <PokemonSlot variant="card" :id="m.id" :name="pokeName(m.id)" :slot-no="i+1" :shiny="m.shiny"
                  :badge-text="m.source==='loan' ? (trip.protected?t('已借','Borrowed'):t('建议借','Borrow')) : ''" badge-tone="brand" />
                <div class="ug-training">
                  <small>Lv.{{ m.level }} · R{{ m.rank }}<template v-if="m.shiny"> · {{ t('异色图鉴','Shiny Dex') }} +{{ m.shinyBonus }}%</template></small>
                  <small><slot name="training" :member="m" /></small>
                  <strong v-if="m.source==='daycare' && type!=='protected'" class="daycare-pickup">{{ t('组队前从培育屋取回','Collect from Day Care before dispatch') }}</strong>
                  <strong v-for="bay in m.notes.drafts" :key="bay" class="daycare-pickup">{{ tf('若仍在坑 {n} 待命，先移出','If still assigned to bay {n}, remove it first',{n:bay}) }}</strong>
                  <strong v-if="m.notes.road" class="daycare-pickup">{{ t('若仍在出战，派出时需确认离队','Confirm removal if still battling') }}</strong>
                  <strong v-if="m.notes.raid" class="daycare-pickup">{{ t('派出前核对团战队伍','Check the raid lineup before dispatch') }}</strong>
                  <BoxMoveSettings :ban="m.ban" :restore="m.restore" />
                </div>
              </li>
            </ol>
            <div class="ug-trip-actions">
              <details class="ug-breakdown">
                <summary>{{ t('收益明细','Yield details') }}</summary>
                <p>{{ t('预计真碎片','Est. shards') }} {{ num(trip.shards) }} · {{ t('晶洞折价','Geode value') }} {{ num(trip.geodeEq) }} · {{ t('合计等值','Value') }} {{ num(trip.eq) }} · {{ tf('模拟 {n} 场','{n} simulations',{n:trip.trials}) }}</p>
                <p v-if="trip.changes.length">{{ tf('其中招式调整约增加 {n} 碎片等值','Includes an estimated gain of {n} in shard value from move changes',{n:num(trip.acceptedGain)}) }}</p>
              </details>
              <small v-if="trip.protected && trip.replay">{{ trip.replay.night?t('派出时为夜间','Sent at night'):t('派出时为白天','Sent by day') }}</small>
              <TeamSimulationLink v-if="!trip.protected || trip.replay" :request="boxTripRequest(roster(trip), trip, replay)" />
              <small v-else>{{ t('这趟旧记录缺少派出时段，无法准确带入模拟。','This earlier dispatch has no time of day recorded for replay.') }}</small>
            </div>
          </article>
        </div>
        <button v-if="type==='current' && rows.later.length" class="ug-next" type="button" data-ug="record" @click="record">
          {{ rows.current.length ? t('本轮已派出，记录并准备收队','Record this dispatch and prepare to collect') : t('登记收队和新主题','Record returns and new caves') }}
        </button>
      </component>
    </template>
  </section>
</template>

<style scoped>
.ug-plans { min-width:0; font-size:14px; line-height:1.55; color:var(--vp-c-text-1); font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.ug-line, header, .ug-trip-actions, .ug-schedule { display:flex; align-items:center; gap:5px 10px; flex-wrap:wrap; }
.ug-line, header, .ug-trip-actions { justify-content:space-between; }
.ug-heading {display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;margin:15px 0 10px;}
.ug-heading h3 {margin:0 !important;font-size:18px !important;}
.ug-heading span {padding:3px 9px;border-radius:6px;background:var(--wash);color:var(--tone);font-weight:700;}
.ug-fallback {display:block;margin:6px 0 12px;border:1px solid var(--tone);color:var(--tone);background:var(--surface);padding:9px 14px;min-height:44px;font-weight:650;border-radius:8px;}
.ug-fallback:hover {background:var(--wash);}
.ug-pick {display:inline-grid;place-items:center;vertical-align:middle;border:1.5px solid var(--vp-c-text-2);width:18px;height:18px;border-radius:50%;margin-right:7px;font:normal 800 13px/1 system-ui;}
[aria-pressed=true] .ug-pick {color:white;background:var(--ink);border-color:var(--ink);}
.ug-choices { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.ug-choices button { display:grid; text-align:start; align-content:start;gap:5px; padding:13px 15px; border:1px solid var(--keyline); border-radius:8px; font-size:13px; background:var(--vp-c-bg); color:var(--vp-c-text-1); }
.ug-line b, header b { font-size:15px; }
.ug-cave-title, .ug-cave-title span { display:flex; flex-wrap:wrap; align-items:center; gap:4px; }
.ug-cave-title { column-gap:9px; }
.ug-value strong { font-size:24px; letter-spacing:-.02em; margin-inline-end:4px; }
.ug-choices button[aria-pressed=true] { background:var(--tint); border-color:var(--accent); box-shadow:inset 0 0 0 1px var(--accent); }
.ug-choices button:hover { border-color:var(--accent); }
.ug-choices button[aria-pressed=true] b, .ug-section, .daycare-pickup { color:var(--accent); }
.ug-plans :is(button,summary):focus-visible { outline:3px solid var(--accent); outline-offset:3px; }
.ug-plans p { margin:7px 0; line-height:1.5; }
.ug-note, small, .ug-trip-actions, .ug-gap { font-size:13px; color:var(--vp-c-text-2); font-weight:400; }
.ug-warning { color:var(--vp-c-warning-1); }
.ug-delta { font-weight:650; color:var(--tone); }
.ug-choices .ug-delta { border-top:1px solid var(--keyline); margin-top:4px; padding-top:5px; }
.ug-advice { margin-top:12px; padding:13px 16px; border-left:4px solid var(--tone); background:var(--wash); border-radius:8px; }
.ug-advice strong { color:var(--accent); font-size:16px; }
.ug-advice strong span { display:inline-block; margin-inline-start:5px; }
.ug-advice .ug-line span { color:var(--tone); font-weight:650; font-size:13px; }
.ug-advice p { margin:3px 0; font-size:13px; }
.ug-loan-rules { margin-top:6px; }
.ug-loan-rules summary { cursor:pointer; padding-top:6px; color:var(--accent); font-size:13px; }
.ug-schedule { margin-top:12px; }
.ug-schedule span { background:var(--tint); color:var(--accent); padding:2px 7px; border-radius:5px; font-weight:650; }
.ug-schedule .past { color:var(--vp-c-text-2); text-decoration:line-through; }
.ug-day {margin:10px 0 15px;}
.ug-day>strong {font-size:16px;}
.ug-instructions {display:flex;flex-wrap:wrap;gap:3px 12px;align-items:baseline;color:var(--tone);}
.ug-instructions span {color:var(--vp-c-text-2);font-size:13px;}
.ug-gap,.ug-note {border:0;margin:3px 0;}
.ug-gap summary,.ug-note summary {cursor:pointer;width:fit-content;padding:7px 0;color:var(--tone);font-weight:650;}
.ug-gap summary:hover,.ug-note summary:hover {text-decoration:underline;}
.ug-day p { margin:3px 0 8px; }
.ug-links { display:grid; gap:5px; }
.ug-links button { display:grid; grid-template-columns:5em 9em 1fr;min-height:44px; align-items:center; gap:2px 8px; text-align:start; padding:6px 10px; background:var(--tint); border-radius:6px; font-size:13px; }
.ug-links b { color:var(--accent); }
.ug-links button:hover { box-shadow:inset 0 0 0 1px var(--accent); }
.ug-plans .ug-wave { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 8px; scroll-margin-top:132px;justify-content:space-between; color:var(--accent); }
.ug-section { margin:17px 0 10px !important; font-size:17px !important; font-weight:650; }
.ug-section small { display:inline-block; margin-inline-start:6px; }
details { border-top:1px solid var(--keyline); margin-top:12px; }
summary.ug-section { margin:0; padding:12px 0 4px; cursor:pointer; }
.ug-timing { display:flex; flex-wrap:wrap; gap:2px 12px; font-size:13px; }
.ug-timing span { white-space:nowrap; }
.ug-timing span:last-child { color:var(--accent); font-weight:650; }
article {border:1px solid var(--keyline); padding:0 14px 10px; border-radius:12px; background:var(--pc-surface);}
header {border-radius:11px 11px 0 0;background:var(--wash);padding:10px 14px;margin:0 -14px 10px;font-size:13px;}
header b {color:var(--tone); font-size:16px;}
.ug-cave-title span :deep(.pc-type-pill) {font-size:12px;padding:2px 6px;}
.ug-trip-actions {border-top:1px solid var(--keyline);padding-top:8px;}

.ug-trips {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:14px;margin-bottom:12px;}
.ug-trips article {container:trip / inline-size;min-width:0;}
.ug-plans ol {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;padding:0;margin:12px 0;list-style:none;}
.ug-plans li {background:var(--tint);border-radius:8px;min-width:0;margin:0;padding:7px 4px;text-align:center;}
.ug-plans li.ug-guest {box-shadow:inset 0 0 0 2px var(--accent);}
.ug-plans li :deep(.ps-card) {padding:0 2px;border:0;box-shadow:none;background:transparent;}
.ug-training {margin-top:5px;line-height:1.45;}
.ug-training :deep(.box-move-setting) {margin-inline:auto;}
li small, .daycare-pickup {display:block;font-size:13px;}
.ug-breakdown {margin:0;border:0;flex:1 1 130px;}
.ug-breakdown summary {cursor:pointer;padding:7px 0;color:var(--tone);font-weight:650;}
@container trip (max-width:410px) {
  .ug-plans ol {grid-template-columns:1fr;}
  .ug-plans li :deep(.ps-card) {display:grid;grid-template-columns:64px minmax(0,1fr);align-items:center;gap:3px;}
  .ug-plans li :deep(.ps-avatar-box) {grid-column:1;grid-row:1/4;max-width:100%;height:64px;}
  .ug-plans li :deep(.ps-card-top) {justify-content:center;}
  .ug-training {padding-inline-start:67px;}
  .ug-plans li {padding-inline:6px;}
  .ug-plans li :deep(.ps-sprite) {object-fit:contain;}
}
.ug-next { background:var(--ink); color:white; border-radius:7px; padding:10px 15px; font-weight:600; }
@container underground (max-width:690px) {
  .ug-links button { grid-template-columns:auto 1fr; }
  .ug-links span:last-child { grid-column:1/-1; }
  .ug-choices { grid-template-columns:1fr; }
  .ug-choices button { padding:9px 12px; gap:4px; }
  .ug-value strong { font-size:19px; }
  .ug-section small { display:block; margin-inline-start:0; }
  article {padding:0 10px 10px;}
  header {padding:9px 10px;margin-inline:-10px;}
  .ug-fallback,.ug-next,.ug-trip-actions :deep(.team-sim-link),.ug-trip-actions :deep(button) {width:100%;min-height:42px;}
}
</style>
