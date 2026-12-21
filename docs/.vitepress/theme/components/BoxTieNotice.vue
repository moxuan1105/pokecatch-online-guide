<script setup>
import {computed} from 'vue';
import {useLocale} from '../utils/i18n';
import dictionary from '../../data/en-dict.json';
import BoxDayCareNotice from './BoxDayCareNotice.vue';

const props=defineProps({impact:Object,box:Object});
const {t,tf,pokeName,typeName}=useLocale();
const labels={
  rate:['胜率','Win rate'],rare:['每趟神奇糖果','Rare Candy per run'],
  xl:['每趟 XL 经验糖','XL Exp. Candy per run'],big:['每趟特大经验糖','Mega XL Exp. Candy per run']
};
const verdict=computed(()=>{
  const {state,alternative}=props.impact;
  if(state==='stable')return t('两种顺序下主队都领先，沿用原方案。','The main team led under both rules. Keep the original plan.');
  if(state==='unverified')return t('复算预算不足，尚未核实其他顺序下的表现。','Too few trials available to check the other order.');
  if(state==='reversal')return alternative.comparison.supported
    ?t('只比较下列两队，主队和备选各在一种顺序下领先。两队都可尝试。','Of the two teams shown, each led under one rule. Both are worth trying.')
    :t('只比较下列两队，主队和备选各在一种顺序下领先，差距可能来自抽样波动。','Of the two teams shown, each led under one rule. Sampling noise may explain the difference.');
  return t('样本还不足以确定主队有优势。','The trials did not establish an advantage for the main team.');
});
function score(x){
  return props.impact.metric==='rate'?Number((x*100).toFixed(2))+'%':Number(x.toFixed(4));
}
function member(key){
  const i=Number(key.split(':')[1]);
  return '#'+(i+1)+' '+pokeName(props.box.mons[i].id);
}
const slug=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'');
const moves=new Map(Object.entries(dictionary.moves).map(([zh,en])=>[slug(en),[zh,en]]));
function move(key){
  const match=/^(judgment|techno-blast)-([a-z]+)$/.exec(key);
  const name=moves.get(slug(match?.[1]??(key==='vice-grip'?'vise-grip':key)));
  return (name?t(...name):key)+(match?' ('+typeName(match[2])+')':'');
}
</script>

<template>
  <details class="tie-notice" :data-ties="impact.state">
    <summary>
      <strong>{{ t('多人同速复核','Multi-way speed ties') }}</strong>
      <span>{{ verdict }}</span>
    </summary>
    <template v-if="impact.n">
      <div class="comparison">
        <b>{{ t(...labels[impact.metric]) }}</b>
        <span>{{ t('线性','Linear') }}</span><span>{{ t('二分','Binary') }}</span>
        <span>{{ t('主队','Main') }}</span>
        <b>{{ score(impact.reference.linear) }}</b><b>{{ score(impact.reference.binary) }}</b>
        <template v-if="impact.alternative">
          <span>{{ t('备选','Alternative') }}</span>
          <b>{{ score(impact.alternative.linear) }}</b><b>{{ score(impact.alternative.binary) }}</b>
        </template>
      </div>
      <section v-if="impact.alternative">
        <strong>{{ t('备选编队与招式','Alternative team and moves') }}</strong>
        <div>{{ t('按盒中编号编队','Use Box entries in this order') }}</div>
        <div>{{ impact.alternative.order.map(member).join(' → ') }}</div>
        <BoxDayCareNotice :box="box" :order="impact.alternative.order" />
        <div v-if="!impact.alternative.changes.length">{{ t('保留导入的禁招设置','Keep imported move settings') }}</div>
        <div v-for="c in impact.alternative.changes" :key="c.key">
          {{ member(c.key) }}
          <span v-if="c.restore?.length">{{ t('恢复','Enable') }} {{ c.restore.map(move).join(' / ') }}</span>
          <span v-if="c.disable?.length">{{ t('禁用','Disable') }} {{ c.disable.map(move).join(' / ') }}</span>
        </div>
      </section>
      <small>{{ tf('复核 {a} 个入围队序、{b} 个初筛备选。每个方案用相同的 {n} 个新种子，按配对差值的约 95% 区间判断。','Checked {a} finalists and {b} screened alternatives with {n} shared new seeds each. Based on approximate 95% intervals for paired differences.',
        {a:impact.scope.finalists,b:impact.scope.reserves,n:impact.n}) }}</small>
    </template>
    <small>{{ t('候选战斗中有至少三只同时同速，游戏可能采用不同出手顺序。下方主队详情按线性顺序估算。','At least three active Pokémon tied in a trial. The game can order them differently. Main team details below use linear insertion.') }}</small>
  </details>
</template>

<style scoped>
.tie-notice { padding:8px 12px;background:var(--wash);border-inline-start:4px solid var(--tone);border-radius:6px;overflow-wrap:anywhere }
.comparison { display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 12px;max-width:390px;margin:8px 0;font-variant-numeric:tabular-nums }
.comparison > :not(:nth-child(3n+1)) { text-align:end }
summary { color:var(--tone);cursor:pointer }
summary span { color:var(--vp-c-text-1);margin-inline-start:6px }
small { display:block;margin-top:6px;color:var(--vp-c-text-2);font-size:13px }
</style>
