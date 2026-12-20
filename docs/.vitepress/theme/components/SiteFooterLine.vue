<script setup lang="ts">
import metaData from '../../data/meta.json';
import { version as siteVersion } from '../../../../package.json';
import { useLocale } from '../utils/i18n';

defineProps<{ atHeading?: boolean }>();
declare const __PC_LOCAL_GAME_VERSION__: string;
const gameVersion = __PC_LOCAL_GAME_VERSION__;
const { t, tf } = useLocale();
const syncedDate = (metaData.syncedAt || '').slice(0, 10);
</script>

<template>
  <component :is="atHeading ? 'div' : 'footer'" class="site-footer-line" :class="{ 'site-metadata-heading': atHeading }">
    <template v-if="atHeading">{{ t('全站信息：', 'Site info: ') }}</template>
    {{ tf('游戏版本 v{ver} · 网站版本 v{site}', 'Game v{ver} · Site v{site}', { ver: gameVersion, site: siteVersion }) }}
    <template v-if="syncedDate"> · {{ tf('数据更新于 {date}', 'Data updated {date}', { date: syncedDate }) }}</template>
    · {{ t('Fork 自', 'Forked from') }}
    <a
      class="site-fork-link"
      href="https://github.com/EEEEEEEEdison/pokecatch-online-guide"
      target="_blank"
      rel="noopener noreferrer"
    >EEEEEEEEdison/pokecatch-online-guide</a>
  </component>
</template>

<style scoped>
.site-footer-line {
  margin-top: 48px;
  padding-top: 16px;
  border-top: 1px solid var(--pc-border);
  font-size: var(--pc-fs-sm);
  color: var(--pc-muted);
  font-variant-numeric: tabular-nums;
}
.site-metadata-heading {
  margin-top: 8px;
  padding-top: 0;
  border-top: 0;
}
.site-fork-link {
  color: var(--vp-c-brand-1);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.site-fork-link:hover { color: var(--vp-c-brand-2); }
</style>
