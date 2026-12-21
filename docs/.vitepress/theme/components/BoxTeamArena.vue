<script setup>
import { computed } from 'vue';
import { useLocale } from '../utils/i18n';
import { available } from '../utils/winModes.mjs';
import { pokemonSpriteId, shinySpriteUrl } from '../utils/sprite';
import { data as shinyFiles } from '../utils/shinySprites.data';
import PokedexSprite from './PokedexSprite.vue';
import SimArena from './SimArena.vue';

const props = defineProps(['mode','target','night','box','report','dispatchPlan']);
const { t, pokeName, typeName } = useLocale();
const shiny = new Set(shinyFiles);
const foe = computed(() => {
  if (props.mode === 'bloc') return props.target?.id;
  if (props.mode === 'elite') return available.elite.find(row => row.id === props.target?.id)?.eliteId;
});
const tier = ['', 'I', 'II', 'III', 'IV', 'V'];
const title = computed(() => {
  if (foe.value) return pokeName(foe.value);
  if (props.mode === 'elite') return t('精英挑战','Elite Challenges');
  if (props.mode === 'bloc') return t('宝可方块首领','Pokéblock Boss');
  if (props.mode === 'candy') return props.target
    ? t(typeName(props.target.type) + '属性工厂', typeName(props.target.type) + ' Factory')
    : t('糖果工厂','Candy Factory');
  return t('地下通道','Underground');
});
const subtitle = computed(() => {
  if (props.mode === 'bloc') return t('宝可方块首领', 'Pokéblock Boss') + (foe.value ? ' · #' + foe.value : '');
  if (props.mode === 'elite') return t('精英挑战','Elite') + (props.target ? ' · ' + tier[props.target.tier] : '');
  if (!props.report) return t('我的 Box · 成员预览','My Box · Preview');
  if (props.mode === 'candy') return t('推荐队伍','Recommended team');
  return props.dispatchPlan === 'easy' ? t('省操作优先 · 首队','Fewer visits · Team 1') : t('总收益优先 · 首队','Yield first · Team 1');
});
const member = key => props.box.mons[Number(key.split(':')[1])];
const party = computed(() => {
  const { report, mode, box } = props;
  if (!report) return foe.value || mode === 'elite' ? [] : box.mons.slice(0,3);
  if (mode === 'bloc') return report.recommended.team;
  if (mode === 'elite') return report.plans[0].opening.map(member);
  if (mode === 'candy') return report.recommendation.team;
  const first = report[props.dispatchPlan].trips[0];
  return first ? first.order.map(member) : [];
});
</script>

<template>
  <SimArena compact :mode="mode" :night="night" :title="title" :subtitle="subtitle"
    :foes="foe ? [[foe]] : []" :party="party">
    <template #member="{ member: mon }">
      <img v-if="mon.shiny && shiny.has(pokemonSpriteId(mon.id) + '.png')" :src="shinySpriteUrl(mon.id)" alt="" />
      <PokedexSprite v-else :mon-id="mon.id" alt="" />
    </template>
  </SimArena>
</template>
