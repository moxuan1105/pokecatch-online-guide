<script setup lang="ts">
import { computed } from 'vue';
import { withBase } from 'vitepress';
import { useLocale } from '../utils/i18n';
import { useBox } from '../utils/useBox';

const { t, tf, localePath } = useLocale();
const { box, slots: boxSlots, activeSlot: activeSlotRef, selectSlot: chooseSlot } = useBox();
const boxPath = computed(() => withBase(localePath('/tools/box')));
const cards = computed(() => (boxSlots?.value ?? []).map((slot, index) => {
  const mons = slot?.mons ?? [];
  return {
    index,
    count: mons.length,
    shiny: mons.filter((m: any) => m.shiny).length,
    active: (activeSlotRef?.value ?? 0) === index
  };
}));
const selectSlot = (index: number) => chooseSlot?.(index);
const count = (n: number) => n.toLocaleString('en-US');
</script>

<template>
  <div v-if="cards.length" class="box-slots" data-box-slot-switcher>
    <div class="box-slots-list" role="group" :aria-label="t('切换 Box 存档位','Switch Box slot')">
      <button v-for="card in cards" :key="card.index" type="button" class="box-slot"
        :class="{ active: card.active, filled: card.count > 0 }" :aria-pressed="card.active"
        :title="card.count ? tf('存档位 {slot} · {n} 只 · ★ {shiny}', 'Slot {slot} · {n} Pokémon · ★ {shiny}', { slot: card.index + 1, n: count(card.count), shiny: count(card.shiny) }) : tf('存档位 {slot} · 空', 'Slot {slot} · Empty', { slot: card.index + 1 })"
        @click="selectSlot(card.index)">
        <span>{{ card.index + 1 }}</span>
        <small v-if="card.count">{{ count(card.count) }}</small>
      </button>
    </div>
    <a :href="boxPath">{{ box ? t('管理 Box','Manage Box') : t('导入 Box','Import Box') }} →</a>
  </div>
</template>

<style scoped>
.box-slots { display:flex; align-items:center; gap:8px 12px; flex-wrap:wrap; font-size:13px; }
.box-slots-list { display:inline-flex; align-items:center; gap:4px; flex-wrap:wrap; }
.box-slot { display:inline-flex; align-items:center; justify-content:center; gap:4px; min-height:30px; min-width:32px; padding:3px 7px; border-radius:7px; border:1px solid var(--pc-border); background:var(--pc-surface); color:var(--vp-c-text-2); font:inherit; font-weight:700; cursor:pointer; }
.box-slot.filled { color:var(--vp-c-text-1); }
.box-slot.active { border-color:var(--accent); background:var(--tint); color:var(--accent); box-shadow:inset 0 0 0 1px var(--accent); }
.box-slot small { font-size:11px; font-weight:600; color:var(--vp-c-text-2); }
.box-slot.active small { color:var(--accent); }
.box-slot:hover { border-color:var(--accent); }
.box-slots a { color:var(--accent); font-weight:700; text-decoration:none; }
.box-slots a:hover { text-decoration:underline; }
</style>
