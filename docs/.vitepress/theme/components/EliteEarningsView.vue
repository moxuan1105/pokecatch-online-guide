<script setup>
import {computed,nextTick,ref,watch} from 'vue';
import {withBase} from 'vitepress';
import {useLocale} from '../utils/i18n';
import {useBox} from '../utils/useBox';
import {useEliteEarnings} from '../utils/useEliteEarnings';
import {qualities} from '../utils/eliteEarningsRun.mjs';
import {budgets} from '../utils/boxTeam/statistics.mjs';
import {captures,captureProgress,captureSummary,ladders,progressFor,prerequisite,reward,stageRequest,summarize} from '../utils/eliteEarnings.mjs';
import {boxSimulation} from '../utils/boxTeam/simulationLink.mjs';
import PokedexSprite from './PokedexSprite.vue';
import TeamSimulationLink from './TeamSimulationLink.vue';
import BoxDayCareNotice from './BoxDayCareNotice.vue';
import BoxTieNotice from './BoxTieNotice.vue';
import EliteBoxResult from './EliteBoxResult.vue';

const {t,tf,localePath,regionName,pokeName,typeName}=useLocale();
const {box,error,revision}=useBox();
const {results,active,count,captureCount,calendar,total,recheck,workers,maxWorkers,threshold,split,region,input,forme,loading,unavailable,failure,run,stop}=useEliteEarnings(box,revision);
const search=ref(''),filter=ref('all'),kind=ref(''),selected=ref(null);
const chroma=ref(false);
const qualityName=q=>({quick:t('快速','Quick'),standard:t('标准','Standard'),deep:t('深度','Deep')})[q];
const regions=ladders.filter(r=>r.kind==='league').map(r=>r.id);
const roman=['—','I','II','III','IV','V'];
const group=k=>({boss:t('精英首领','Bosses'),roam:t('游走首领','Roamers'),drive:t('卡带','Drives'),mega:t('超级团战','Mega Raids'),league:t('地区联盟','Leagues')})[k];
const boxUrl=computed(()=>withBase(localePath('/tools/box')));
const known=computed(()=>!!box.value?.eliteProgress);
const getId=id=>id===386?forme.value:id;
const label=row=>row.zone?pokeName(row.id):row.kind==='league'?regionName(row.region)+t('联盟',' League'):pokeName(getId(row.id));
const setup=computed(()=>{
  const owned=new Set(box.value?.mons.map(m=>m.id));
  return ladders.map(row=>({...row,...progressFor(box.value,row),name:label(row),gate:prerequisite(row,box.value,owned)}));
});
const order=computed(()=>setup.value.toSorted((a,b)=>Number(!!a.gate)-Number(!!b.gate)||Number(a.best===5)-Number(b.best===5)));
const rows=computed(()=>order.value.map(row=>summarize(row,results.value,threshold.value)));
const captureRows=computed(()=>box.value?captures.map(row=>({
  ...captureProgress(row,box.value,forme.value),name:label(row)
})):[]);
const shiny=computed(()=>captureRows.value.map(row=>captureSummary(row,results.value,threshold.value,calendar.value)));
const done=computed(()=>chroma.value?captureCount.value:count.value);
const size=computed(()=>chroma.value?captures.length:total);
const winCount=computed(()=>shiny.value.filter(r=>r.stages[0].pass).length);
const dexCount=computed(()=>shiny.value.filter(r=>r.registered).length);
const gateText=k=>({dex:t('需登记该形态','Register this form'),missing:t('Box 未持有本体','Base Pokémon not in Box'),forms:t('需集齐四形态','Missing forms'),capture:t('需先团战捕获','Raid catch needed'),
  under:t('需解锁地下通道','Unlock Underground first'),region:t('需通关该地区','Clear this region first'),kalos:t('需通关卡洛斯','Clear Kalos first')})[k];
const names={
  'griseous-orb':['白金宝珠','Griseous Orb'],'prison-bottle':['惩戒之壶','Prison Bottle'],
  'burn-drive':['火焰卡带','Burn Drive'],'douse-drive':['水流卡带','Douse Drive'],
  'shock-drive':['闪电卡带','Shock Drive'],'chill-drive':['冰冻卡带','Chill Drive']
};
function rule(row,key){
  switch(key){
    case 'region':return tf('地图需通关{region}','Map requires clearing {region}',{region:regionName(row.region)});
    case 'base':return t('持有','Own ')+pokeName(row.base);
    case 'held':return t('持有该形态','Own this form');
    case 'dex':return t('该形态已登记','Form in Pokédex');
    case 'capture':return t('团战普通捕获','Normal raid capture');
    case 'under':return t('地下通道','Underground unlocked');
    case 'kalos':return t('通关卡洛斯','Clear Kalos');
    case 'week':return t('本周形态','This week’s form');
    case 'ticket':return t('诞生之岛船票','Aurora Ticket');
    case 'forms':return t('四形态登记','All four forms registered');
    case 'genesect':return t('本体副本异色捕获','Shiny Genesect caught in its base dungeon');
    case 'v':return t('地图入口需通关 V','Clear V for the map entry');
  }
}
const windowName=k=>({day:t('仅白天','Day only'),night:t('仅夜间','Night only'),full:t('满月之夜','Full moon at night'),new:t('新月之夜','New moon at night'),
  raid:t('巴黎时间周二，核对当期首领','Tuesdays in Paris · check the featured boss')})[k];
const formName=row=>row.id===forme.value?t('本周','This week'):t('等待轮换','Off rotation');
function prize(s){
  if(s.kind==='item')return t(...names[s.item]);
  if(s.kind==='frame')return t('头像框','Avatar frame');
  if(s.kind==='choice')return (s.type?typeName(s.type):t('自选','Choose a'))+t('传说宝石',' Legendary Gem')+(s.frame?t(' + 头像框',' + frame'):'');
  const [type,level]=s.gem.split(':');
  return typeName(type)+(level==='4'?t('至尊宝石',' Supreme Gem'):t('传说宝石',' Legendary Gem'));
}
const stateName=s=>({claimed:t('已领','Claimed'),pending:t('待选宝石','Pick gem'),unknown:t('未知','Unknown'),unclaimed:t('未领','Unclaimed')})[s];
const percent=s=>s.plan?.unavailable?t('无队','No team'):s.plan?Number((s.plan.selected.wins/s.plan.selected.n*100).toFixed(2))+'%':'—';
const canAdvance=r=>r.advance;
function prizes(row){
  const counts=new Map();
  for(const s of row.ready)counts.set(prize(s),(counts.get(prize(s))??0)+1);
  return [...counts].map(([label,n])=>n===1?label:label+' × '+n).join(' / ');
}
const bottleneck=r=>!!r.next?.plan&&!r.gate;
const tabs=computed(()=>chroma.value?[
  ['all',t('全部','All'),()=>true],['win',t('模拟达标','Passing simulations'),r=>r.stages[0].pass],
  ['missing',t('异色未登记','Shiny not registered'),r=>!r.registered],['dex',t('异色已登记','Shiny registered'),r=>r.registered],
  ['candidate',t('可重点核对','Check in game'),r=>r.candidate],
  ['gate',t('未满足或未开放','Unmet or outside window'),r=>r.missing],
  ['project',t('模拟可推至 V','Projected through V'),r=>r.reachesV],
  ['v',t('已过 V','Cleared V'),r=>r.best===5]
]:[
  ['all',t('全部','All'),()=>true],['review',t('推进待复核','Check next tier'),bottleneck],
  ['can',t('可推进','Can advance'),canAdvance],
  ['win',t('有达标阶位','Any passing tier'),r=>r.highest>0],
  ['ready',t('可争取新奖励','New rewards'),r=>!r.gate&&r.ready.length>0],
  ['pending',t('待选宝石','Pick gems'),r=>r.pending.length>0],
  ['missing',t('尚有未领','Unclaimed'),r=>r.stages.some(s=>s.state==='unclaimed')],
  ['claimed',t('已全部领取','All claimed'),r=>r.stages.every(s=>s.state==='claimed')]
].filter(([key])=>known.value||['all','can','win','review'].includes(key)));
const list=computed(()=>chroma.value?shiny.value:rows.value);
const visible=computed(()=>{
  const term=search.value.trim().toLowerCase();
  const test=tabs.value.find(([key])=>key===filter.value)?.[2]??(()=>true);
  return list.value.filter(r=>(!kind.value||kind.value===r.kind)&&
    (test(r)||selected.value?.id===r.id)&&
    [r.name,r.id,regionName(r.region),...searchPrizes(r)].join(' ').toLowerCase().includes(term));
});
const rewardForDrive=row=>reward({id:649},row.drive);
function searchPrizes(row){
  if(!chroma.value)return row.stages.map(prize);
  return row.drive?[prize(rewardForDrive(row))]:[];
}
const declared=computed(()=>rows.value.flatMap(r=>r.rewards));
const claimed=computed(()=>declared.value.filter(r=>r.state==='claimed').length);
const pending=computed(()=>declared.value.filter(r=>r.state==='pending').length);
const ready=computed(()=>rows.value.reduce((n,r)=>n+(r.gate?0:r.ready.length),0));
const current=computed(()=>selected.value&&list.value.find(r=>r.id===selected.value.id));
const stage=computed(()=>current.value?.stages[chroma.value?0:selected.value.tier-1]);
const sim=computed(()=>stage.value?.plan?.selected&&input.value?boxSimulation(stageRequest(input.value,selected.value.id,selected.value.tier,stage.value.plan.quality),stage.value.plan):null);
const fullUrl=computed(()=>{
  const {id,kind}=current.value;
  const query=kind==='league'?'mode=league&region='+id:'mode='+(kind==='mega'?'mega-raid':'boss')+'&boss='+(chroma.value?id:getId(id));
  return withBase(localePath('/guide/legendary-challenges'))+'?'+query+'&diff='+(chroma.value?'chroma':stage.value.tier);
});
function open(row,tier){
  selected.value=selected.value?.id===row.id&&selected.value.tier===tier?null:{id:row.id,tier};
}
function switchList(value){
  chroma.value=value;filter.value='all';kind.value='';search.value='';selected.value=null;
}
function focusLadder(row){
  const id=row.drive?649:row.zone;
  switchList(false);search.value=String(id);
  selected.value={id,tier:rows.value.find(r=>r.id===id).next?.tier??5};
  nextTick(()=>document.querySelector('.earnings .chosen')?.focus());
}
const taskName=({id,tier})=>tier===0?pokeName(id)+' · '+t('异色捕捉','Shiny capture'):
  label(ladders.find(r=>r.id===id))+' '+roman[tier];
const running=computed(()=>active.value&&(active.value.size===1?taskName(active.value.first):
  active.value.first.tier===0?t('异色捕捉','Shiny captures'):t('精英阶位','Elite tiers')));
watch([filter,kind,search],()=>{selected.value=null;},{flush:'sync'});
watch(revision,()=>{selected.value=null;filter.value='all';});
</script>

<template>
  <div class="earnings">
    <div v-if="!box" class="empty">
      <img src="../elite-earnings.svg" alt="">
      <strong>{{ t('我的队伍能打到哪一阶？','How far can my teams go?') }}</strong>
      <p>{{ error||t('导入 Box，查看精英五阶奖励、异色捕捉机会和推荐队伍。可单独复核关键一战。','Import My Box to check tier rewards, shiny capture opportunities and teams. Review any battle in more detail.') }}</p>
      <a class="primary" :href="boxUrl">{{ t('导入我的 Box','Import My Box') }} →</a>
    </div>
    <template v-else>
      <section class="overview">
        <div class="line">
          <strong>{{ tf('已导入 {n} 只','{n} Pokémon imported',{n:box.mons.length}) }}</strong>
          <a :href="boxUrl">{{ t('管理 Box','Manage Box') }} →</a>
        </div>
        <div class="switcher">
          <button :aria-pressed="!chroma" @click="switchList(false)">{{ t('精英奖励 I–V','Tier rewards I–V') }}</button>
          <button :aria-pressed="chroma" @click="switchList(true)">{{ t('异色捕捉','Shiny captures') }}</button>
        </div>
        <template v-if="chroma">
          <div class="totals">
            <button @click="filter='win'"><b>{{ done?winCount:'—' }}</b>{{ t('模拟达标','Passing simulations') }}</button>
            <button @click="filter='missing'"><b>{{ size-dexCount }}</b>{{ t('异色未登记','Shiny not registered') }}</button>
            <button @click="filter='dex'"><b>{{ dexCount }}<small> / {{ size }}</small></b>{{ t('异色已登记','Shiny registered') }}</button>
            <div><b>{{ t('未知','Unknown') }}</b>{{ t('副本捕获记录','Dungeon catches') }}</div>
          </div>
          <p>{{ t('72 个入口，共 75 种形态。代欧奇希斯每周轮换。Box 不含副本捕获记录，已登记也可能来自其他途径。','72 encounters cover 75 forms. Deoxys rotates weekly. My Box tracks shiny registration but omits dungeon catches. Other sources can also register a shiny.') }}</p>
          <p v-if="done"><button class="text" @click="filter='candidate'">{{ t('优先核对','Check in game') }} · {{ shiny.filter(r=>r.candidate).length }} →</button> {{ t('异色未登记、模拟达标且已过或预计可达 V。卡带另核本体捕获。','Unregistered shinies meeting the target with V cleared or projected. For drives, check the base catch separately.') }}</p>
          <p v-if="!known" class="notice">{{ t('旧 Box 缺少精英进度，部分前置未知。','This older Box lacks Elite progress. Some requirements are unknown.') }}</p>
        </template>
        <div v-else-if="known" class="totals">
          <button @click="filter='can'"><b>{{ count?rows.filter(canAdvance).length:'—' }}<small> / {{ rows.length }}</small></b>{{ t('可推进目标','Can advance') }}</button>
          <button @click="filter='ready'"><b>{{ count?ready:'—' }}</b>{{ t('可争取奖励','New rewards') }}</button>
          <button @click="filter='pending'" :class="{attention:pending}"><b>{{ pending }}</b>{{ t('待选宝石','Gems to pick') }}</button>
          <div><b>{{ claimed }}<small> / {{ total }}</small></b>{{ t('已领奖励','Claimed') }}</div>
        </div>
        <p v-else class="notice">{{ t('旧 Box 可以测胜率。进度和奖励未知，按从 I 阶开始估算。要同步记录，请更新书签，在游戏里重新导出再导入。','This Box can simulate battles. Clears and rewards are unknown, so projections start at Tier I. Update the bookmark, export from the game and import again to sync records.') }}</p>
        <label v-if="split">{{ t('连接目标地区','Linked region') }}
          <select v-model="region"><option value="" disabled>{{ t('请选择','Choose') }}</option><option v-for="r in regions" :key="r" :value="r">{{ regionName(r) }}</option></select>
        </label>
        <div class="controls">
          <button v-if="active" class="primary" @click="stop()">{{ active.size===1?t('取消计算','Cancel'):t('暂停','Pause') }}</button>
          <button v-else-if="done<size" class="primary" :disabled="!input||loading" @click="run(chroma?shiny:order,chroma)">{{ loading?t('读取中…','Loading…'):done?t('快速补测剩余','Quick scan remaining'):chroma?t('快速检测全部异色','Quick scan all shinies'):t('快速检测全部精英','Quick scan all tiers') }}</button>
          <strong v-else>{{ t('已完成','Complete') }}</strong>
          <label>{{ t('达标胜率','Win rate') }}
            <select v-model.number="threshold">
              <option :value="1">{{ t('有过胜场','Any win') }}</option>
              <option v-for="rate in [50,80,90,100]" :key="rate" :value="rate">≥ {{ rate }}%</option>
            </select>
          </label>
          <span class="amount">{{ done }} / {{ size }} {{ chroma?t('形态','forms'):t('关','stages') }}</span>
        </div>
        <details class="workers">
          <summary>{{ t('计算线程','Workers') }} · {{ workers==='auto'?t('自动','Auto')+' ('+Math.min(2,maxWorkers)+')':workers }}</summary>
          <label>{{ t('计算线程上限','Worker limit') }}
            <select v-model="workers" :disabled="!!active">
              <option value="auto">{{ t('自动','Auto') }} ({{ Math.min(2,maxWorkers) }})</option>
              <option v-for="n in maxWorkers" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <p>{{ t('多关共用上限，单关也可用多线程。切到后台时保留手选上限，自动档会降速。浏览器仍可能限速。线程数不改变精度。','Stages share the limit. A single battle can use multiple workers. In the background, manual limits stay in effect and Auto slows down. Your browser may still throttle work. Accuracy is unchanged.') }}</p>
        </details>
        <progress :value="done" :max="size" :aria-label="t('检测进度','Progress')" />
        <p v-if="failure" role="alert">{{ taskName(failure) }} · {{ t('计算中断，已保留完成的关卡，请重试。','Stopped. Completed stages are kept. Please retry.') }}</p>
        <p v-if="unavailable" role="alert">{{ t('浏览器无法保存结果，刷新后需重算。','Storage is unavailable. Reloading will lose these results.') }}</p>
        <p v-if="chroma">{{ t('胜率只看击败。胜后结算有效且有空位时投一球，每球捕捉率 1%。副本捕获成功后关闭。','Win rates cover combat. A win gives one throw if the encounter is still valid and there is room. Each throw has a 1% chance. A catch closes that encounter.') }}</p>
        <p v-else>{{ t('从已过的下一阶起连续达标才计入可推进。实际开放以游戏为准。','Only consecutive passes from your next tier count. Check availability in game.') }} <button class="text" @click="filter='review'">{{ t('查看推进卡点','Find tiers to review') }} →</button></p>
        <p>{{ t('全扫用快速档，每关复测 100 场。接近门槛或未达标时，点开单关用标准或深度重新选队。保留最高档结果。','Quick scans verify teams over 100 battles. Open a close or below-target result to search again on Standard or Deep. The highest completed quality is used.') }}</p>
        <strong v-if="active" role="status">{{ running }} · {{ qualityName(active.quality) }}…</strong>
        <p v-if="active">{{ t('可切换站内页面。刷新会中止计算，已保存的关卡可继续。','You can browse this site. Reloading stops the run, but saved stages can be resumed.') }}</p>
      </section>
      <div class="filters">
        <input v-model="search" type="search" :placeholder="chroma?t('搜异色、地区或卡带','Pokémon, region or drive'):t('搜首领、地区或奖励','Boss, region or reward')" :aria-label="t('搜索','Search')">
        <select v-model="kind" :aria-label="t('类别','Category')"><option value="">{{ t('所有类别','All categories') }}</option><option v-for="k in chroma?['boss','roam','mega','drive']:['boss','mega','league']" :key="k" :value="k">{{ group(k) }}</option></select>
        <select v-model="filter" :aria-label="t('进度筛选','Progress filter')"><option v-for="[k,name] in tabs" :key="k" :value="k">{{ name }}</option></select>
      </div>
      <div class="line helper"><span>{{ chroma?tf('共 {n} 种形态','{n} forms',{n:visible.length}):tf('共 {n} 个目标',visible.length===1?'1 target':'{n} targets',{n:visible.length}) }}</span><span>{{ chroma?t('点开查看前置与编队','Open for requirements and team'):t('点阶位查看奖励和编队','Select a tier for rewards and teams') }}</span></div>
      <p v-if="!visible.length">{{ t('没有匹配的目标。','No matching targets.') }} <button class="text" @click="filter='all';kind='';search=''">{{ t('清空筛选','Clear filters') }}</button></p>
      <article v-for="row in visible" :key="row.id" :data-elite="row.id">
        <button v-if="chroma" class="encounter" :aria-expanded="current===row" @click="open(row,0)" data-tier="0">
          <span class="identity">
            <PokedexSprite :mon-id="row.id" shiny alt="" />
            <span><strong>{{ row.name }}</strong><small>{{ regionName(row.region) }} · {{ group(row.kind) }}</small></span>
          </span>
          <span class="facts">
            <strong :class="{reached:row.registered}">{{ row.registered?t('异色已登记','Shiny registered'):t('异色未登记','Shiny not registered') }}</strong>
            <span v-if="row.drive">{{ t('需本体副本异色捕获','Base shiny dungeon catch needed') }} · {{ t('待核对','Check in game') }}</span>
            <span v-else>{{ row.best===null?t('进度未知','Clears unknown'):row.best?t('已过 ','Cleared ')+roman[row.best]:t('未通关','No clears') }}
              · {{ row.best===5&&!row.blocked?t('核对副本记录','Check dungeon record'):t('查看前置','Check requirements') }}</span>
            <span v-if="row.reachesV" class="reached">{{ t('战力模拟可推至 V','Projected through V in simulation') }}</span>
            <span v-if="row.window">{{ windowName(row.window) }} {{ row.open===false?t('· 当前未开放','· Outside window'):'' }}</span>
            <span v-if="row.zone===386">{{ formName(row) }}</span>
          </span>
          <span class="rate" :class="{reached:row.stages[0].pass}">
            <strong>{{ row.stages[0].plan?percent(row.stages[0]):t('测此关','Test battle') }}</strong>
            <small v-if="row.stages[0].plan">{{ qualityName(row.stages[0].plan.quality) }} · {{ t('击败率','Win rate') }}</small>
          </span>
        </button>
        <div v-else class="summary">
          <div class="identity">
            <img v-if="row.kind==='league'" src="../elite-earnings.svg" alt="">
            <PokedexSprite v-else :mon-id="getId(row.id)" alt="" />
            <div><strong>{{ row.name }}</strong><small>{{ row.kind==='league'?group('league'):regionName(row.region)+' · '+group(row.kind) }}</small></div>
          </div>
          <div class="stage-line">
            <button v-for="s in row.stages" :key="s.tier" :data-tier="s.tier" :class="{pass:s.pass,chosen:selected?.id===row.id&&selected.tier===s.tier}"
              :title="prize(s)+' · '+stateName(s.state)" :aria-expanded="selected?.id===row.id&&selected.tier===s.tier" @click="open(row,s.tier)">
              <b>{{ roman[s.tier] }}</b><strong>{{ percent(s) }}</strong><small v-if="s.plan">{{ qualityName(s.plan.quality) }}</small><small :class="s.state">{{ stateName(s.state) }}</small>
            </button>
          </div>
          <div class="path">
            <span>{{ row.best===null?t('进度未知','Clears unknown'):row.best?t('已过 ','Cleared ')+roman[row.best]:t('未通关','No clears') }}</span>
            <b v-if="canAdvance(row)" class="reached">{{ t('可到','Reach') }} {{ roman[row.through] }}{{ !row.next||row.next.plan?'':'+' }}</b>
            <b v-else-if="row.highest" class="reached">{{ t('单关达标','Passing tier') }} {{ roman[row.highest] }}</b>
            <b v-else-if="row.done===5">{{ t('本次未达标','Below target') }}</b>
            <button v-if="bottleneck(row)" class="text review" @click="open(row,row.next.tier)">{{ t('复核','Review') }} {{ roman[row.next.tier] }} →</button>
            <button v-if="row.done<5&&!active" class="text" :disabled="!input||loading" @click="run([row])">{{ t('快速测此目标','Quick scan tiers') }}</button>
          </div>
        </div>
        <div v-if="!chroma&&(row.gate||row.pending.length||row.ready.length)" class="rewards">
          <span v-if="row.gate">{{ gateText(row.gate) }}</span>
          <button v-for="s in row.pending" :key="s.tier" class="text pending" @click="open(row,s.tier)">{{ roman[s.tier] }} · {{ stateName(s.state) }}</button>
          <span v-if="row.ready.length&&!row.gate" class="reached">{{ t('可争取','Available on clear') }} · {{ prizes(row) }}</span>
        </div>
        <div v-if="current===row" class="detail">
          <template v-if="chroma">
            <div class="line"><strong>{{ t('异色捕捉前置','Shiny capture requirements') }}</strong><span>{{ t('副本捕获未知','Dungeon catch unknown') }}</span></div>
            <div class="checks">
              <span v-for="[key,ok] in row.checks" :key="key" :class="{reached:ok,pending:ok===false}">
                {{ ok?'✓':ok===false?'×':'?' }} {{ rule(row,key) }}
              </span>
            </div>
            <p v-if="!row.drive&&row.best!==5&&row.kind!=='mega'">{{ t('地图优先显示未过阶位。旧异色击败记录可能保留，需在游戏内核实。','The map offers uncleared tiers first. Check in game for any earlier shiny win that survived a reset.') }}</p>
            <p v-if="row.drive">{{ tf('先持有盖诺赛克特，用本体 {tier} 阶的{item}解锁该形态普通捕获。异色入口另要求本体副本捕获异色，此形态没有独立 I–V 阶。','Own Genesect and obtain the {item} from its Tier {tier} for the normal capture. The shiny encounter also requires a base-form shiny dungeon catch. Drives have no separate tiers.',{tier:roman[row.drive],item:prize(rewardForDrive(row))}) }}</p>
            <p v-if="row.zone===386">{{ tf('四形态共用 I–V，副本捕获分别记录。本周对手为{foe}，其他形态仅供模拟。','All forms share I–V. Dungeon catches are separate. This week features {foe}. Other forms are previews only.',{foe:pokeName(forme)}) }}</p>
            <p v-if="row.window">{{ windowName(row.window) }} · {{ row.open===false?t('当前不在时段内','Outside this window'):row.open?t('当前时段符合','Within this window'):t('核对当期轮换','Confirm rotation') }}</p>
            <p>{{ t('✓ 满足　× 未满足　? 待核实。请在游戏中核对地区开放、当期首领和副本捕获记录。','✓ Met　× Unmet　? Unknown. Check region access, the featured boss and dungeon catches in game.') }}</p>
            <button class="text" @click="focusLadder(row)">{{ row.drive?t('查看盖诺赛克特阶位','Check Genesect tiers'):t('查看前置阶位','Check prerequisite tiers') }} →</button>
          </template>
          <template v-else>
            <div class="line"><strong>{{ roman[stage.tier] }} · {{ prize(stage) }}</strong><b :class="stage.state">{{ stateName(stage.state) }}</b></div>
            <p v-if="stage.state==='pending'">{{ t('已通过这一阶，请在游戏的联盟奖励中选择宝石。','Already cleared. Pick your gem in the League rewards screen in game.') }}</p>
            <p v-if="stage.tier<=row.best&&stage.state==='unknown'">{{ t('已通关，缺少领取记录。','Cleared, but the reward record is missing.') }}</p>
            <p v-if="stage.state==='claimed'&&stage.tier>row.best">{{ t('这一阶有历史领奖记录，本轮进度尚未到达。','The reward is recorded from a previous run. This tier has not been reached in the current run.') }}</p>
            <p v-if="stage.pass&&stage.tier>row.through">{{ t('本阶单独达标，需先通过前面的阶位。','This tier passes in isolation. Clear the earlier tiers first.') }}</p>
          </template>
          <div class="review-bar">
            <strong>{{ t('单关复测场数','Trials for this battle') }}</strong>
            <button v-for="(q,i) in qualities" :key="q" :data-quality="q" :class="{used:stage.plan?.quality===q}"
              :disabled="!input||loading||!!active||i<=qualities.indexOf(stage.plan?.quality)" @click="recheck(row.id,stage.tier,q)">
              {{ qualityName(q) }} <span>{{ budgets[q].verify.toLocaleString('en-US') }}</span>
            </button>
            <button v-if="active?.size===1&&active.first.id===row.id&&active.first.tier===stage.tier" class="text" @click="stop()">{{ qualityName(active.quality) }}… {{ t('取消','Cancel') }}</button>
          </div>
          <p v-if="stage.plan?.selected" class="outcome">{{ qualityName(stage.plan.quality) }} · {{ stage.plan.selected.wins }} / {{ stage.plan.selected.n }} {{ t('胜','wins') }} · {{ stage.pass?t('达标','Meets target'):t('本次未达标','Below target in this sample') }}</p>
          <p v-if="chroma&&stage.plan?.selected" class="chance">{{ tf('按本次击败率 × 单球捕捉率估算，每次挑战捕获率 {chance}%。假设每胜都能投球，耗时不含轮换等待。','Estimated catch chance per battle {chance}% (sample win rate × catch rate per throw, assuming a throw after every win). Times exclude rotation waits.',{chance:Number((stage.plan.selected.catchChance*100).toFixed(4))}) }}</p>
          <p v-if="stage.plan?.unavailable">{{ t('该地区没有可用队员。','No eligible team in this region.') }}</p>
          <template v-if="sim">
            <BoxDayCareNotice :box="box" :order="stage.plan.order" />
            <EliteBoxResult :report="{revision,plans:[stage.plan]}" :revision="revision" :simulation="sim" />
            <BoxTieNotice v-if="stage.plan.tie" :impact="stage.plan.tie" :box="box" />
          </template>
          <div class="line"><a :href="fullUrl">{{ t('前往精英挑战','Open Elite Challenges') }} →</a><TeamSimulationLink v-if="sim" :request="sim" /></div>
        </div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.earnings { --tone:#08755f; --mint:color-mix(in srgb,var(--tone) 9%,var(--vp-c-bg)); --edge:var(--vp-c-divider); --sub:var(--vp-c-text-2); font-size:14px; line-height:1.55; margin:18px 0; overflow-wrap:anywhere; }
.dark .earnings { --tone:#73dfba }
.earnings a {color:var(--tone)}
.earnings a {text-decoration:none;font-weight:650}
.earnings p {margin:8px 0 0; font-size:13px; line-height:1.6;color:var(--sub)}
.earnings button,.earnings select {cursor:pointer}
.earnings :is(button,input,select):focus-visible {outline:2px solid var(--tone);outline-offset:2px}
.earnings button:disabled {opacity:.55;cursor:default}
.empty,.overview,article {border:1px solid var(--edge);border-radius:14px;padding:16px;background:var(--vp-c-bg)}
.empty,.overview {background:linear-gradient(120deg,var(--mint),var(--vp-c-bg) 85%)}
.empty {text-align:center;padding:36px 20px}
.empty img {width:52px;margin:0 auto 15px}
.empty strong {font-size:21px}
.empty p {font-size:15px;max-width:440px;margin:10px auto 20px}
.line,.controls,.filters,.rewards {display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}
.line {justify-content:space-between}
.overview .line strong {font-size:16px}
.totals {display:grid;grid-template-columns:repeat(4,1fr);margin:18px 0;gap:8px}
.totals>* {text-align:left;color:var(--sub);font-size:13px;line-height:1.3}
.totals b {display:block;font-size:23px;color:var(--vp-c-text-1);font-variant-numeric:tabular-nums;margin-bottom:3px}
.totals small {font-size:13px;color:var(--sub);font-weight:500}
.totals button:hover b,.text,.reached,.claimed {color:var(--tone);font-weight:650}
.workers {margin-top:10px;font-size:13px;color:var(--sub)}
.workers summary {cursor:pointer;width:fit-content;font-weight:600}
.workers label {display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}
.switcher,.review-bar {display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:13px;margin:14px 0 10px}
.switcher {display:grid;grid-template-columns:1fr 1fr;padding:4px;background:var(--vp-c-bg-soft);border-radius:11px}
.switcher button,.review-bar button {border-radius:8px;line-height:1.35;padding:9px 10px;border:1px solid transparent}
.switcher button[aria-pressed=true],.review-bar .used:disabled {background:var(--vp-c-bg);border-color:var(--tone);color:var(--tone);font-weight:700;opacity:1}
.review-bar button {background:var(--vp-c-bg-soft);font-variant-numeric:tabular-nums}
.review-bar button:enabled:hover,.encounter:hover strong {color:var(--tone)}
.review-bar strong {margin-right:4px}
.review-bar span {font-variant-numeric:tabular-nums}
.earnings .outcome {font-weight:650;margin-bottom:12px;color:var(--vp-c-text-1)}
.encounter {width:100%;text-align:left;display:grid;grid-template-columns:1.25fr 1.65fr auto;align-items:center;gap:8px}
.facts,.rate {display:grid;font-size:12px;color:var(--sub)}
.rate {text-align:right;color:var(--tone)}
.rate strong {font-size:15px}
.checks {display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;font-size:13px}
.checks span {background:var(--vp-c-bg-soft);padding:3px 8px;border-radius:6px}
.earnings [role=status] {display:block;margin-top:8px;color:var(--tone)}
.controls,.filters {margin-top:16px}
.controls label,.filters {font-size:13px}
.amount {font-variant-numeric:tabular-nums;margin-left:auto}
.earnings .primary {display:inline-block;padding:9px 16px;line-height:1.4;border-radius:9px;background:#125c86;color:#fff;font-weight:700}
.earnings .primary:hover {background:#0d496c}
.earnings progress {display:block;accent-color:var(--tone);width:100%;height:8px;margin-top:12px}
.earnings :is(input,select) {border:1px solid var(--edge);background:var(--vp-c-bg);border-radius:8px;min-height:38px;min-width:0;padding:6px 9px;color:inherit;font:inherit}
.earnings select {appearance:auto}
.filters input {flex:1 1 190px}
.filters select {flex:1 1 auto}
.helper {font-size:12px;color:var(--sub);margin:12px 0 8px}
article {margin:0 0 10px;padding:12px}
.summary {display:grid;grid-template-columns:minmax(135px,1fr) minmax(270px,1.8fr) minmax(88px,.56fr);gap:10px;align-items:center}
.identity {display:flex;align-items:center;gap:6px;min-width:0}
.identity img {width:48px;height:48px;object-fit:contain;image-rendering:pixelated;flex-shrink:0}
.identity small {color:var(--sub);display:block;font-size:11px}
.stage-line {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}
.stage-line button {display:grid;align-content:space-between;gap:2px;justify-items:center;line-height:1.25;background:var(--vp-c-bg-soft);border-radius:9px;padding:6px 1px;color:var(--sub);border:1px solid transparent}
.stage-line b {font-size:11px}
.stage-line strong {color:var(--vp-c-text-1);font-size:14px;font-variant-numeric:tabular-nums}
.stage-line .pass {background:var(--mint)}
.pass strong {color:var(--tone)}
.stage-line small {font-size:10px}
.stage-line :is(.chosen,button:hover) {border-color:var(--tone)}
.path {display:flex;flex-direction:column;text-align:right;font-size:13px}
.path span {font-size:12px;color:var(--sub)}
.rewards {font-size:12px;padding:7px 3px 0;color:var(--sub)}
.detail {margin-top:12px;padding:12px 2px 0;border-top:1px solid var(--edge)}
.detail .line:last-child {margin-top:12px}
.pending,.attention b,.earnings .notice,.earnings [role=alert] {color:var(--vp-c-warning-1)}
@media (max-width:760px),(min-width:960px) and (max-width:1100px){
  .summary {grid-template-columns:1fr auto;gap:8px}
  .stage-line {grid-column:1/-1;grid-row:2}
  .path {grid-row:1;grid-column:2}
  .identity strong {font-size:14px}
  .identity img {width:40px;height:40px}
}
@media(max-width:570px){
  .overview,article {padding:10px}
  .totals {grid-template-columns:repeat(2,1fr);gap:12px;margin:14px 0}
  .totals b {font-size:20px}
  .filters {gap:6px;display:grid;grid-template-columns:1fr 1fr}
  .filters input {grid-column:1/-1}
  .controls {gap:8px;justify-content:space-between}
  .controls .amount {margin:0}
  .stage-line small {font-size:9px;white-space:nowrap}
  .stage-line small.unclaimed {letter-spacing:-.25px}
  .stage-line strong {font-size:11px}
  .switcher button {padding:8px 2px}
  .encounter {grid-template-columns:1fr auto}
  .facts {grid-column:1/-1;grid-row:2}
  .review-bar {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));font-size:12px}
  .review-bar strong,.review-bar .text {grid-column:1/-1}
  .review-bar button {padding:6px 1px;align-self:stretch}
  .review-bar button span {display:block}
  .path {max-width:102px}
  .detail {padding-inline:0}
}
@media(max-width:350px){
  .stage-line {gap:2px;margin-inline:-4px}
  .stage-line button {padding-inline:0}
}
</style>
