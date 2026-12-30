<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { withBase } from 'vitepress';
import { useBox } from '../utils/useBox';
import { useLocale } from '../utils/i18n';
import { sideForSimulation } from '../utils/boxTeam/simulation.mjs';
import { rememberFields } from '../utils/boxTeam/session';
import { buildShieldPlan, captureRequest, recommendCaptureTeam, worldBossRoster } from '../utils/worldBossBox.mjs';
import WorldBossCapturePlan from './WorldBossCapturePlan.vue';
import TeamSimulationLink from './TeamSimulationLink.vue';
import PokemonSlot from './PokemonSlot.vue';
import BoxSlotSwitcher from './BoxSlotSwitcher.vue';

const props = defineProps<{ phase: 'shield' | 'capture' }>();
const { t, tf, pokeName, localePath } = useLocale();
const { box, error, revision } = useBox();
const boxPath = computed(() => withBase(localePath('/tools/box')));

const choice = ref('');
const boost = ref<1 | 1.5 | 2>(1);
rememberFields('worldboss', { choice, boost });

const isShield = computed(() => props.phase === 'shield');
const side = computed(() => (box.value ? sideForSimulation(box.value, 'sinnoh') : null));
const linkTo = computed(() => {
  if (side.value !== undefined) return side.value;
  if (!choice.value) return undefined;
  return choice.value === 'home' ? null : choice.value;
});
const sideReady = computed(() => linkTo.value !== undefined);
const roster = computed(() => (box.value && sideReady.value
  ? worldBossRoster(box.value, linkTo.value, revision.value)
  : []));

const shieldPlan = computed(() => (isShield.value && sideReady.value && box.value
  ? buildShieldPlan(roster.value, boost.value)
  : null));

const capture = shallowRef<ReturnType<typeof recommendCaptureTeam> | null>(null);
const busy = ref(false);
const captureError = ref('');
watch([box, revision, linkTo], () => {
  capture.value = null;
  captureError.value = '';
});

async function generateCapture() {
  if (!box.value || !sideReady.value || !roster.value.length || busy.value) return;
  busy.value = true;
  captureError.value = '';
  capture.value = null;
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 30));
  try {
    capture.value = recommendCaptureTeam(roster.value, {
      seed: 23001, runs: 100, autoSwitch: box.value.autoSwitch !== false
    });
  } catch {
    captureError.value = t('本轮模拟未能完成，请重试。', 'Could not run the simulation. Try again.');
  } finally {
    busy.value = false;
  }
}

const copied = ref('');
const copyFailed = ref(false);
let copyTimer: ReturnType<typeof setTimeout> | undefined;
async function copyText(key: string, text: string) {
  clearTimeout(copyTimer);
  copied.value = '';
  copyFailed.value = false;
  try {
    await navigator.clipboard.writeText(text);
    copied.value = key;
  } catch {
    copyFailed.value = true;
  }
  copyTimer = setTimeout(() => {
    copied.value = '';
    copyFailed.value = false;
  }, 1800);
}

function caption(member: any) {
  const stat = member.offStat === 'spa' ? t('特', 'SpA') : t('物', 'Atk');
  const parts = [`${t('力', 'P')}${member.power}`, `${stat}${member.maxOff}`, `Lv.${member.level}`];
  if (member.rank) parts.push(`R${member.rank}`);
  if (member.shiny) parts.push(t('闪', 'S'));
  return parts.join(' · ');
}

function captureCaption(member: any) {
  const parts = [`Lv.${member.level}`];
  if (member.rank) parts.push(`R${member.rank}`);
  if (member.shiny) parts.push(t('闪', 'S'));
  return parts.join(' · ');
}

function roundText(team: any, no: number) {
  const names = team.members.map((m: any) => pokeName(m.id)).join(' / ');
  return tf('第 {n} 轮：{names}', 'Round {n}: {names}', { n: no, names });
}
const copyRound = (team: any, no: number) => copyText(`round-${no}`, roundText(team, no));
const copyAllRounds = () => copyText('all', (shieldPlan.value?.teams ?? [])
  .map((team: any, index: number) => roundText(team, index + 1)).join('\n'));
const copyCapture = () => {
  if (!capture.value?.team?.length) return;
  copyText('capture', capture.value.team.map((m: any) => pokeName(m.id)).join(' / '));
};

const captureRate = computed(() => {
  const rate = capture.value?.stats?.rate ?? 0;
  return (rate * 100).toFixed(1) + '%';
});
const captureBattles = computed(() => {
  const rate = capture.value?.stats?.rate ?? 0;
  return rate > 0 ? Math.round(100 / rate).toLocaleString('en-US') : '-';
});
const captureSimulation = computed(() => (capture.value?.status === 'ready' && box.value
  ? captureRequest(capture.value.team, { autoSwitch: box.value.autoSwitch !== false })
  : null));
</script>

<template>
  <div class="wbb">
    <div v-if="!box" class="wbb-card wbb-empty">
      <strong>{{ t('尚未导入 Box', 'No Box imported') }}</strong>
      <a :href="boxPath">{{ t('前往我的 Box', 'Open My Box') }} →</a>
    </div>
    <template v-else>
      <div v-if="error" role="alert" class="wbb-notice">{{ error }}</div>
      <div class="wbb-card wbb-summary">
        <div class="wbb-summary-head">
          <div>
            <strong>{{ t('我的 Box', 'My Box') }}</strong>
            <span class="pc-meta">
              {{ tf('已导入 {n} 只', '{n} Pokémon imported', { n: box.mons.length }) }}
              · {{ t('按 Box 实际等级、进阶与异色计算', 'Uses actual levels, ranks and Shinies') }}
            </span>
          </div>
          <BoxSlotSwitcher />
        </div>
        <label v-if="side === undefined" class="wbb-field">
          {{ t('这份旧 Box 分为两地。神奥属于哪一侧？', 'This older Box has two sides. Which includes Sinnoh?') }}
          <select v-model="choice" class="pc-select">
            <option value="" disabled>{{ t('选择地区归属', 'Choose side') }}</option>
            <option value="home">{{ t('原有地区', 'Home side') }}</option>
            <option value="sinnoh">{{ t('正在连接的新地区', 'Newly linked side') }}</option>
          </select>
        </label>
        <p v-else-if="!sideReady" class="wbb-notice" role="status">
          {{ t('请先选择地区归属，再查看配队。', 'Choose which side includes Sinnoh to plan teams.') }}
        </p>
        <p v-else-if="!roster.length" class="wbb-notice" role="status">
          {{ t('这份 Box 中没有可用于世界首领的宝可梦。', 'This Box has no Pokémon eligible for the World Boss.') }}
        </p>
        <p v-else class="wbb-note">
          {{ tf('可用于世界首领的成员：{n} 只', 'Eligible members: {n}', { n: roster.length }) }}
          · {{ t('在途、寄养和工厂成员按已归队计算。', 'Members on trips, in Day Care or the Factory are assumed returned.') }}
        </p>
      </div>

      <template v-if="sideReady && roster.length && isShield && shieldPlan">
        <div class="wbb-controls">
          <div class="pc-seg" role="group" :aria-label="t('切换追赶倍率', 'Boost Multiplier')">
            <span class="wbb-boost-label">{{ t('追赶倍率', 'Catch-up') }}</span>
            <button v-for="n in ([1, 1.5, 2] as const)" :key="n" type="button" class="pc-seg-btn"
              :class="{ active: boost === n }" :aria-pressed="boost === n" @click="boost = n">×{{ n }}</button>
          </div>
          <button v-if="shieldPlan.teams.length" type="button" class="pc-btn pc-btn-sm" @click="copyAllRounds">
            {{ copyFailed ? t('复制失败', 'Copy failed') : copied === 'all' ? t('已复制三轮', 'Copied 3 Rounds') : t('复制三轮配队', 'Copy All Rounds') }}
          </button>
        </div>
        <p class="wbb-note">
          {{ t('从 Box 中按战力取前 18 只（同一形态只取 1 只），超过 80 秒上限的战力会自动均衡分给三轮。', 'Takes the top 18 Pokémon by power (one per form) and rebalances excess power across the three rounds when a round hits the 80s cap.') }}
        </p>
        <p v-if="shieldPlan.shortfall" class="wbb-notice" role="status">
          {{ tf('可用成员 {n}/18，将按现有成员分轮。', 'Only {n}/18 members available; rounds use the eligible members.', { n: shieldPlan.selected.length }) }}
        </p>
        <template v-if="shieldPlan.teams.length">
          <div class="wbb-result">
            <span class="pc-badge pc-badge-ok">
              {{ tf('三轮预期总伤害：{d}', 'Expected damage across rounds: {d}', { d: shieldPlan.totalDmg.toLocaleString() }) }}
            </span>
            <span v-if="shieldPlan.gain" class="pc-badge pc-badge-purple">
              {{ tf('均衡分队多 {g} 伤害', '{g} more damage than power order', { g: shieldPlan.gain.toLocaleString() }) }}
            </span>
            <span v-else class="pc-meta">{{ t('按战力分队即可，均衡分队没有额外伤害', 'Power order is already optimal') }}</span>
          </div>
          <div v-for="(team, ti) in shieldPlan.teams" :key="`wbb-${ti}`" class="wbb-round">
            <div class="wbb-round-head">
              <div class="wbb-round-title">
                <strong>{{ tf('第 {n} 轮', 'Round {n}', { n: ti + 1 }) }}</strong>
                <span class="wbb-duration" :class="{ 'at-cap': team.stat.dur >= 80 }">
                  {{ team.stat.dur >= 80 ? tf('{s} 秒封顶', '{s}s cap', { s: 80 }) : tf('{s} 秒', '{s}s', { s: team.stat.dur.toFixed(1) }) }}
                </span>
                <span class="pc-meta">{{ tf('总战力 {p}', 'Power {p}', { p: team.stat.sum.toLocaleString() }) }}</span>
                <span class="wbb-dmg">{{ tf('预期 {d}', 'Est. {d}', { d: team.stat.dmg.toLocaleString() }) }}</span>
              </div>
              <button type="button" class="pc-btn pc-btn-sm" @click="copyRound(team, ti + 1)">
                {{ copied === `round-${ti + 1}` ? t('已复制', 'Copied') : t('复制本轮', 'Copy Round') }}
              </button>
            </div>
            <div class="wbb-team">
              <PokemonSlot v-for="(member, idx) in team.members" :key="member.key" :id="member.id"
                :name="pokeName(member.id)" :caption="caption(member)" :shiny="member.shiny"
                :slot-no="idx + 1" :highlight="member.shiny" variant="avatar" size="md" />
            </div>
            <div class="wbb-range">
              {{ tf('区间约 {a} ~ {b}', 'Range about {a} ~ {b}', {
                a: team.stat.minDmg.toLocaleString(), b: team.stat.maxDmg.toLocaleString()
              }) }}
            </div>
          </div>
        </template>
      </template>

      <template v-if="sideReady && roster.length && !isShield">
        <p class="wbb-note">
          {{ t('从 Box 可出战成员中选拔最多 6 只，使用固定种子模拟 100 场阿尔宙斯捕获战，逐只挑选胜率最高且回合更短的组合。会带入 Box 的等级、进阶、异色加成、口味、禁用招式和自动换人设置。', 'Picks up to 6 eligible members by simulating 100 Arceus capture battles with fixed seeds. Uses levels, ranks, Shiny bonuses, tastes, disabled moves and the auto-switch setting from your Box.') }}
        </p>
        <div class="wbb-controls">
          <button type="button" class="wbb-run" :disabled="busy" @click="generateCapture">
            {{ busy ? t('正在模拟配队…', 'Simulating teams…') : capture ? t('重新生成捕获配队', 'Recalculate capture team') : t('生成捕获配队', 'Generate capture team') }}
          </button>
        </div>
        <p v-if="busy" class="wbb-notice" role="status">{{ t('正在比较 Box 中的候选成员，可能需要几秒钟。', 'Comparing candidates from your Box. This may take a few seconds.') }}</p>
        <p v-if="captureError" class="wbb-notice" role="alert">{{ captureError }}</p>
        <template v-if="capture">
          <div v-if="capture.status === 'ready'" class="wbb-result">
            <span class="pc-badge pc-badge-ok">{{ tf('模拟胜率 {r}', '{r} win rate', { r: captureRate }) }}</span>
            <span class="pc-badge">{{ tf('平均 {t} 回合', '{t} avg turns', { t: (capture.stats?.avgTurns ?? 0).toFixed(1) }) }}</span>
            <span class="pc-badge pc-badge-purple">
              {{ tf('平均约 {b} 场捕获', '~{b} battles to catch', { b: captureBattles }) }}
            </span>
            <button type="button" class="pc-btn pc-btn-sm" @click="copyCapture">
              {{ copied === 'capture' ? t('已复制', 'Copied') : t('复制队伍', 'Copy Team') }}
            </button>
            <TeamSimulationLink v-if="captureSimulation" :request="captureSimulation" />
          </div>
          <p v-if="capture.status === 'no-team'" class="wbb-notice" role="status">
            {{ t('当前 Box 中没有可组成合法队伍的出战神奥成员。', 'This Box cannot form a legal Sinnoh capture team.') }}
          </p>
          <div v-if="capture.team.length" class="wbb-team">
            <PokemonSlot v-for="(member, idx) in capture.team" :key="`c-${member.key}`" :id="member.id"
              :name="pokeName(member.id)" :caption="captureCaption(member)" :shiny="member.shiny"
              :slot-no="idx + 1" :highlight="member.shiny" variant="avatar" size="md" />
          </div>
          <p v-if="capture.team.length" class="wbb-note">
            {{ tf('固定种子 {seed} · 模拟 {runs} 场 · 单胜捕获率 1%，无树果和大师球保底', 'Seed {seed} · {runs} battles · 1% catch chance per win, no berries or Master Ball guarantee', { seed: capture.seed, runs: capture.runs }) }}
          </p>
          <WorldBossCapturePlan v-if="captureSimulation && capture.stats" :simulation="captureSimulation" :stats="capture.stats" />
        </template>
      </template>
    </template>
  </div>
</template>

<style scoped>
.wbb { display: grid; gap: 12px; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.wbb-card { border: 1px solid var(--pc-border); border-radius: 10px; background: var(--vp-c-bg); padding: 14px 16px; }
.wbb-empty { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: center; color: var(--vp-c-text-2); }
.wbb-empty a, .wbb-summary a { color: var(--accent); font-weight: 700; text-decoration: none; }
.wbb-empty a:hover, .wbb-summary a:hover { text-decoration: underline; }
.wbb-summary { display: grid; gap: 8px; }
.wbb-summary-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
.wbb-summary-head > div { display: grid; gap: 2px; }
.wbb-summary-head strong { font-size: 16px; }
.wbb-field { display: grid; gap: 5px; color: var(--vp-c-text-2); }
.wbb-field select { width: min(100%, 320px); min-height: 40px; }
.wbb-note, .wbb-range { color: var(--vp-c-text-2); font-size: 13px; margin: 0; }
.wbb-notice { border-radius: 6px; padding: 9px 12px; background: var(--tint); color: var(--accent); margin: 0; }
.wbb-controls, .wbb-result, .wbb-round-head { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
.wbb-controls { justify-content: space-between; }
.wbb-result { padding: 10px 12px; border: 1px solid var(--pc-border); border-radius: 8px; }
.wbb-boost-label { color: var(--vp-c-text-2); font-size: 13px; margin-right: 4px; }
.wbb-run {
  min-height: 42px; padding: 7px 18px; border-radius: 8px; border: 1px solid var(--accent);
  background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer;
}
.wbb-run:disabled { opacity: 0.55; cursor: not-allowed; }
.wbb-round { border: 1px solid var(--pc-border); border-radius: 10px; padding: 12px 14px; display: grid; gap: 8px; }
.wbb-round-title { display: flex; align-items: baseline; gap: 8px 12px; flex-wrap: wrap; }
.wbb-duration { font-size: 13px; color: var(--accent); font-weight: 650; }
.wbb-duration.at-cap { color: #d97706; }
.wbb-dmg { color: var(--accent); font-weight: 700; }
.wbb-team { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; }
@media (max-width: 720px) {
  .wbb-team { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
</style>
