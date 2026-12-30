<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import featured from '../../data/underground-featured-teams.json';
import { caveTypes } from '../utils/undergroundThemes.mjs';
import { copyTeamText } from '../utils/copyTeamText.mjs';
import { useLocale } from '../utils/i18n';
import PokemonSlot from './PokemonSlot.vue';

type FeaturedMember = { id: number; nameZh: string; nameEn: string; shiny: boolean };
type FeaturedTeam = {
  pitNo: number;
  pitZh: string;
  pitEn: string;
  typesZh: string[];
  types: string[];
  score: number;
  variant: 'main' | 'alt';
  row?: string;
  noteZh?: string;
  noteEn?: string;
  members: FeaturedMember[];
};

const props = defineProps<{ caves?: string[]; compact?: boolean }>();
const { t, tf, pokeName, typeName, isEn } = useLocale();

const teams = (featured as { teams: FeaturedTeam[] }).teams;
const mainTeams = teams.filter(item => item.variant === 'main');
const altTeams = teams.filter(item => item.variant === 'alt');
const copied = ref<number | null>(null);
let copyTimer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(copyTimer));

const pitLabel = (team: FeaturedTeam) => isEn.value ? team.pitEn : team.pitZh;
const typesText = (team: FeaturedTeam) => team.types.map((tp, i) => typeName(tp, team.typesZh[i])).join(' / ');
const note = (team: FeaturedTeam) => isEn.value ? team.noteEn : team.noteZh;
const teamKey = (team: FeaturedTeam) => team.pitNo * 100 + (team.row ? Math.round(Number(team.row) * 10) : 0) + (team.variant === 'alt' ? 50 : 0);

const matched = computed(() => {
  const caves = props.caves || [];
  if (!caves.length) return [] as FeaturedTeam[];
  const wanted = new Set(caves.map(key => (caveTypes[key] || []).slice().sort().join(',')));
  return mainTeams.filter(team => wanted.has(team.types.slice().sort().join(',')));
});

const shown = computed(() => props.compact ? matched.value : mainTeams);

function copyTeam(team: FeaturedTeam) {
  const header = [
    t('挖矿一图流', 'Mining One-Page'),
    `#${team.pitNo} ${pitLabel(team)}`,
    typesText(team).replace(/\s*\/\s*/g, '、'),
    tf('预期 {n} 层', 'Est. floor {n}', { n: team.score })
  ].join(' · ');
  const text = copyTeamText(header, team.members.map(member => ({
    name: pokeName(member.id),
    tags: member.shiny ? [t('闪', 'S')] : []
  })));
  clearTimeout(copyTimer);
  copied.value = null;
  navigator.clipboard.writeText(text).then(() => {
    copied.value = teamKey(team);
  }, () => {
    copied.value = null;
  });
  copyTimer = setTimeout(() => { copied.value = null; }, 1800);
}
</script>

<template>
  <section v-if="compact ? matched.length : true" class="ug-featured"
    :class="{ compact: !!compact }" :aria-label="t('挖矿一图流推荐队伍', 'Mining One-Page featured teams')">
    <details v-if="!compact" class="ug-featured-details">
      <summary>
        <strong>{{ t(featured.labelZh, featured.labelEn) }}</strong>
        <span class="ug-featured-tag">{{ t('单独标注', 'Separately labeled') }}</span>
      </summary>
      <p class="ug-featured-note">{{ t(featured.noteZh, featured.noteEn) }}</p>
      <div class="ug-featured-grid">
        <article v-for="team in shown" :key="teamKey(team)" class="ug-featured-team">
          <div class="ug-featured-head">
            <strong>#{{ team.pitNo }} {{ pitLabel(team) }}</strong>
            <span>{{ typesText(team) }}</span>
            <b>{{ team.score }}</b>
          </div>
          <div class="ug-featured-mons">
            <PokemonSlot v-for="member in team.members" :key="member.id" :id="member.id"
              :shiny="member.shiny" size="sm" />
          </div>
          <button type="button" class="pc-btn pc-btn-sm" @click="copyTeam(team)">
            {{ copied === teamKey(team) ? t('已复制', 'Copied') : t('复制队伍', 'Copy team') }}
          </button>
        </article>
      </div>
      <h4 class="ug-featured-sub">{{ t('替代与过渡方案（单独标注）', 'Alternatives & temp teams (separately labeled)') }}</h4>
      <div class="ug-featured-grid">
        <article v-for="team in altTeams" :key="teamKey(team)" class="ug-featured-team alt">
          <div class="ug-featured-head">
            <strong>#{{ team.pitNo }} {{ pitLabel(team) }}<template v-if="team.row"> · {{ team.row }}</template></strong>
            <span>{{ typesText(team) }}</span>
            <b>{{ team.score }}</b>
          </div>
          <div class="ug-featured-mons">
            <PokemonSlot v-for="member in team.members" :key="member.id" :id="member.id"
              :shiny="member.shiny" size="sm" />
          </div>
          <p v-if="note(team)" class="ug-featured-note">{{ note(team) }}</p>
          <button type="button" class="pc-btn pc-btn-sm" @click="copyTeam(team)">
            {{ copied === teamKey(team) ? t('已复制', 'Copied') : t('复制队伍', 'Copy team') }}
          </button>
        </article>
      </div>
    </details>
    <div v-else class="ug-featured-hit">
      <div class="ug-featured-hit-head">
        <strong>{{ t('本波恰好有「挖矿一图流」推荐队伍', 'Matching Mining One-Page teams for this wave') }}</strong>
        <span class="ug-featured-tag">{{ t('单独标注', 'Separately labeled') }}</span>
      </div>
      <div class="ug-featured-grid">
        <article v-for="team in matched" :key="teamKey(team)" class="ug-featured-team">
          <div class="ug-featured-head">
            <strong>#{{ team.pitNo }} {{ pitLabel(team) }}</strong>
            <span>{{ typesText(team) }}</span>
            <b>{{ team.score }}</b>
          </div>
          <div class="ug-featured-mons">
            <PokemonSlot v-for="member in team.members" :key="member.id" :id="member.id"
              :shiny="member.shiny" size="sm" />
          </div>
          <button type="button" class="pc-btn pc-btn-sm" @click="copyTeam(team)">
            {{ copied === teamKey(team) ? t('已复制', 'Copied') : t('复制队伍并导入', 'Copy team to import') }}
          </button>
        </article>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ug-featured {
  --ug-feat: #b07d2b;
  margin: 14px 0;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--ug-feat) 35%, var(--pc-border));
  border-radius: 10px;
  background: color-mix(in srgb, var(--ug-feat) 6%, var(--pc-surface));
}
.ug-featured.compact { margin: 10px 0; padding: 10px 12px; }
.ug-featured summary { cursor: pointer; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.ug-featured-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ug-feat);
  border: 1px solid color-mix(in srgb, var(--ug-feat) 45%, transparent);
}
.ug-featured-note { margin: 8px 0 12px; color: var(--pc-muted); font-size: 13px; }
.ug-featured-hit-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.ug-featured-sub { margin: 18px 0 10px; }
.ug-featured-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.ug-featured-team {
  display: grid;
  gap: 8px;
  padding: 10px;
  border: 1px solid color-mix(in srgb, var(--ug-feat) 22%, var(--pc-border));
  border-radius: 8px;
  background: var(--pc-surface);
}
.ug-featured-team.alt { border-style: dashed; }
.ug-featured-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
.ug-featured-head strong { color: var(--vp-c-text-1); }
.ug-featured-head span { color: var(--pc-muted); font-size: 12px; }
.ug-featured-head b { margin-left: auto; color: var(--ug-feat); }
.ug-featured-mons { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ug-featured-team .pc-btn { justify-self: start; }
</style>
