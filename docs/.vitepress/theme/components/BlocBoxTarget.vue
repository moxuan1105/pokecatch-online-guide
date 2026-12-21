<script setup lang="ts">
import { computed } from 'vue';
import blocData from '../../data/bloc-boss.json';
import { useLocale } from '../utils/i18n';

const { t, pokeName } = useLocale();
defineProps<{ day: { date: string; id: number; flavor: string } | null }>();
const boss = defineModel<number>('boss', { required: true });
const flavors = computed<Record<string,string>>(() => ({
  all: t('周末全色', 'Weekend mix'), atk: t('辣', 'Spicy'), def: t('酸', 'Sour'),
  spa: t('涩', 'Dry'), spd: t('苦', 'Bitter'), spe: t('甜', 'Sweet')
}));
</script>

<template>
  <div class="bloc-target">
    <label>
      {{ t('首领', 'Boss') }}
      <select v-model.number="boss" class="pc-select bloc-boss">
        <option v-for="b in blocData.bosses" :key="b.bossId" :value="b.bossId">
          {{ pokeName(b.bossId, b.nameZh) }} · #{{ b.bossId }}
        </option>
      </select>
    </label>
    <span v-if="day" class="bloc-day" role="status">{{ t('按最近轮换模拟', 'Next rotation') }} · {{ day.date }} · {{ flavors[day.flavor] }}</span>
    <span v-else role="status">{{ t('日历中未找到该首领的轮换。','No rotation found for this boss.') }}</span>
  </div>
</template>

<style scoped>
.bloc-target { display:flex;align-items:end;flex-wrap:wrap;gap:6px 16px;font-size:14px; }
.bloc-target label { display:grid;gap:5px;width:min(100%,320px);min-width:0;font-weight:600; }
.bloc-boss { min-width:0;width:100%;min-height:40px;font-weight:400; }
.bloc-day { color:var(--vp-c-text-2);font-size:13px;line-height:1.6;padding-block:6px; }
</style>
