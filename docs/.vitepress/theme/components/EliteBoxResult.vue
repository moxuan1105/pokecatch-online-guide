<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useLocale } from '../utils/i18n';
import TrainingRow from './TrainingRow.vue';
import EliteBattleReport from './EliteBattleReport.vue';
import { moveName } from './BoxMoveSettings.vue';
import BoxSwitchState from './BoxSwitchState.vue';
import { originalLevel, pendingLevelUps } from '../utils/eliteMaxLevel.mjs';

type Plan = {
  seconds?:number|null;
  condition?:{misses?:number};
  order:string[]; opening:string[]; openingSlots?:number;
  changes:{key:string; restore?:string[]}[];
  selected:{n:number; wins:number;rate:number};
  loan?:Member & {key:string};
};
type Member = {id:number; level:number; rank:number; shiny:boolean; shinyBonus:number; ban:string[]};
const props=defineProps<{
  report:{plans:Plan[]; revision:number|string;guest?:{used:boolean};goal?:string;
    model?:{version:string;build:string;bossOnly:boolean}}; revision:number|string;
  teamIndex?:number;
  simulation:{team:Member[]; autoSwitch:boolean; seed:number};
  box?:{mons:unknown[]};
}>();
const {t,tf,pokeName,typeName}=useLocale();
const plan=computed(()=>props.report.revision===props.revision?props.report.plans[props.teamIndex??0]:null);
const score=computed(()=>plan.value?.selected);
const pending=computed(()=>plan.value?pendingLevelUps(props.box,plan.value.order):[]);
const levelFrom=(i:number)=>plan.value?originalLevel(props.box,plan.value.order[i]):null;
const levelTag=(i:number)=>{const lv=levelFrom(i);return lv!=null&&lv<100?`Lv.${lv} → 100`:`Lv.${props.simulation.team[i]?.level??100}`;};
const statName=(key:string)=>({atk:t('物攻','Atk','こうげき'),spa:t('特攻','SpA','とくこう'),def:t('物防','Def','ぼうぎょ'),
  spd:t('特防','SpD','とくぼう'),spe:t('速度','Spe','すばやさ')}[key]);
// Use the very same team that the simulator receives, including accepted
// changes. Automatic openers do not reorder the player's formation.
const lineup=computed(()=>{
  const p=plan.value;
  if(!p)return [];
  const leads=p.opening.slice(0,p.openingSlots??1);
  return props.simulation.team.map((member,i)=>({
    member,guest:p.order[i]===p.loan?.key,lead:leads.includes(p.order[i]),
    taste:(member as any).taste,
    restore:p.changes.find(change=>change.key===p.order[i])?.restore
  }));
});
const copied=ref(false),copyFailed=ref(false);
let copyTimer:ReturnType<typeof setTimeout>|undefined;
onBeforeUnmount(()=>clearTimeout(copyTimer));
function copyTeam(){
  if(!plan.value||!score.value||!lineup.value.length)return;
  clearTimeout(copyTimer);
  copied.value=false;copyFailed.value=false;
  const move=key=>moveName(key,t,typeName);
  const rate=((score.value.wins/score.value.n)*100).toFixed(1);
  const lines=[`${t('推荐编队','Recommended team','おすすめチーム')} · ${tf('胜率 {r}%','Win {r}%',{r:rate},'勝率 {r}%')} · ${props.simulation.autoSwitch?t('自动替换已开','Auto-switch on','自動交代オン'):t('自动替换已关','Auto-switch off','自動交代オフ')}`];
  for(const [i,row] of lineup.value.entries()){
    const {member,lead,taste,restore}=row;
    const tags=[levelTag(i),`R${member.rank}`];
    if(member.shiny)tags.push(`${t('图鉴','Dex','図鑑')} +${member.shinyBonus}%`);
    if(lead)tags.push(t('首发','Lead','先発'));
    if(taste)tags.push(taste.replaceAll(' / ', ' · '));
    if(member.ban?.length)tags.push(`${t('禁用','Disable','無効')} ${member.ban.map(move).join('+')}`);
    if(restore?.length)tags.push(`${t('恢复','Enable','復元')} ${restore.map(move).join('+')}`);
    lines.push(`${i+1}. ${pokeName(member.id)}${member.shiny?' ★':''} (${tags.join(' · ')})`);
  }
  const text=lines.join('\n');
  navigator.clipboard.writeText(text).then(()=>{copied.value=true;},()=>{copyFailed.value=true;});
  copyTimer=setTimeout(()=>{copied.value=false;copyFailed.value=false;},1500);
}
</script>

<template>
  <section v-if="plan && score" class="eb-result" data-elite-result>
    <header>
      <strong>{{ score.wins && (!report.goal||report.goal==='rate'||plan.seconds!=null) ? t('推荐编队','Recommended team', 'おすすめ編成') : t('本次尝试','Team tested', '今回の試行') }}{{ teamIndex==null?'':' '+String(teamIndex+1).padStart(2,'0') }}</strong>
      <span v-if="report.goal">{{ lineup.length }} {{ t('只参战','in battle','匹で挑戦') }}</span>
      <BoxSwitchState :enabled="simulation.autoSwitch" />
      <b class="samples">{{ score.n.toLocaleString('en-US') }} {{ t('场','trials', '戦') }}</b>
      <button type="button" class="pc-btn pc-btn-sm" @click="copyTeam">
        {{ copyFailed ? t('复制失败','Copy failed','コピー失敗') : copied ? t('已复制','Copied','コピーしました') : t('复制配队','Copy team','チームをコピー') }}
      </button>
    </header>
    <p v-if="pending.length" class="eb-level-note" data-elite-level-pending role="status">
      {{ tf('按 Lv.100 计算：{n} 只成员尚未练满，已在下方标注（当前等级 → Lv.100）。','Calculated at Lv.100: {n} members are not max level yet and are marked below (current → Lv.100).',{n:pending.length},'Lv.100 計算：{n} 匹が未育成です（現在 → Lv.100）。') }}
    </p>
    <p v-if="!score.wins" class="eb-warning" data-elite-zero>
      {{ t('本次模拟未获胜，请尝试较低难度或调整队伍。','No wins in this sample. Try an easier difficulty or a different team.', '今回は勝てませんでした。難易度を下げるか、編成を変えてみましょう。') }}
    </p>
    <EliteBattleReport :condition="simulation" :stats="score" :team="simulation.team" :goal="report.goal" :misses="plan.condition?.misses"
      :guest-index="lineup.findIndex(row => row.guest)" :restores="lineup.map(row => row.restore)" data-elite-input>
      <template #setup>
        <details class="used">
          <summary>{{ t('核对出战配置','Check battle setup', '出場時の設定を確認') }}</summary>
          <div>{{ t('种子','Seed', 'シード') }} {{ simulation.seed }}</div>
          <TrainingRow v-for="({member,guest},i) in lineup" :key="i" :member="member" :guest="guest">
            <template #sprite><b class="eb-position">{{ i+1 }}</b></template>
          </TrainingRow>
        </details>
      </template>
      <template #member="{ i }">
        <div class="eb-member">
          <div class="eb-build">
            <b class="eb-position" :aria-label="t('编队位置 ','Party slot ', '編成位置 ')+(i+1)">{{ i+1 }}</b>
            <b v-if="lineup[i].lead" class="eb-lead">{{ plan.openingSlots ? t('首发','Lead','先発') : t('出场队首','First in formation','出場時の先頭') }}</b>
            <span :class="{'eb-level-warn':levelFrom(i)!=null&&levelFrom(i)!<100}">{{ levelTag(i) }} · R{{ lineup[i].member.rank }}<template v-if="lineup[i].member.shiny"> · {{ t('图鉴','Dex','図鑑') }} +{{ lineup[i].member.shinyBonus }}%</template></span>
          </div>
        </div>
      </template>
    </EliteBattleReport>
  </section>
</template>

<style scoped>
.eb-level-note { margin:6px 0; font-size:13px; color:var(--pc-warn); font-weight:650; }
.eb-level-warn { color:var(--pc-warn); font-weight:700; }
.eb-result {min-width:0;color:var(--vp-c-text-1);font-size:14px;line-height:1.55;overflow-wrap:anywhere}
header,.eb-build {display:flex;align-items:center;gap:6px 10px;flex-wrap:wrap}
header {border-bottom:3px solid var(--accent);padding-bottom:10px;margin-bottom:12px}
header>strong {font-size:18px}
.samples,.eb-lead {color:var(--accent);background:var(--tint);border-radius:5px;padding:3px 8px}
.samples {margin-inline-start:auto}
.eb-build {font-size:13px;color:var(--vp-c-text-2);gap:4px 6px}
.eb-position {display:inline-grid;place-items:center;min-width:22px;height:22px;background:var(--accent);color:var(--pc-surface);border-radius:6px}
.eb-lead {padding:1px 5px}
.eb-warning {color:var(--pc-warn);font-size:13px;margin:6px 0 12px}
.used {border-block:1px solid var(--pc-border);margin-top:12px;padding:10px 0;font-size:13px}
.used summary {cursor:pointer;font-weight:700;color:var(--accent)}
.used>div {margin-top:6px}
</style>
