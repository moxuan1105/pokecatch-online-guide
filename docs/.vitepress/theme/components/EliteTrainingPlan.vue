<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useLocale } from '../utils/i18n';

type UpgradedMember = {
  id: number; level: number; rank: number;
  fromLevel: number; fromRank: number;
};
type PlanStep = {
  index: number; id: number;
  fromLevel: number; toLevel: number;
  fromRank: number; toRank: number;
  gain: number; screenRate: number;
};
type PlanResult = {
  status: string; goal: number; met: boolean;
  baseline: { wins: number; n: number; rate: number };
  final: { wins: number; n: number; rate: number };
  steps: PlanStep[];
  targets: UpgradedMember[];
  evaluated: number;
};

const props = defineProps<{ simulation: Record<string, any> }>();
const { t, tf, pokeName } = useLocale();
const goal = ref(0.8);
const busy = ref(false);
const error = ref('');
const progress = ref('');
const result = shallowRef<PlanResult | null>(null);
let worker: Worker | undefined;

const rateLabel = computed(() =>
  (props.simulation.encounter ?? props.simulation.mode) === 'league'
    ? t('通关率', 'Clear rate')
    : t('击败率', 'Win rate'));

const pct = (rate: number) => (rate * 100).toFixed(1) + '%';
const stepText = (step: PlanStep) => {
  const parts: string[] = [];
  if (step.toLevel !== step.fromLevel) parts.push(`Lv.${step.fromLevel} → ${step.toLevel}`);
  if (step.toRank !== step.fromRank) parts.push(`R${step.fromRank} → R${step.toRank}`);
  return parts.join(' · ');
};
const targetText = (row: UpgradedMember) => {
  const parts: string[] = [];
  if (row.level !== row.fromLevel) parts.push(`Lv.${row.fromLevel} → ${row.level}`);
  if (row.rank !== row.fromRank) parts.push(`R${row.fromRank} → R${row.rank}`);
  return parts.join(' · ');
};
const changedTargets = computed(() =>
  (result.value?.targets ?? []).map((row, index) => ({ ...row, index }))
    .filter(row => row.level !== row.fromLevel || row.rank !== row.fromRank));

function stop() {
  worker?.terminate();
  worker = undefined;
  busy.value = false;
}

watch(() => props.simulation, () => {
  stop();
  result.value = null;
  error.value = '';
  progress.value = '';
});
onBeforeUnmount(stop);

function generate() {
  stop();
  busy.value = true;
  error.value = '';
  progress.value = t('正在准备模拟…', 'Preparing simulation…');
  result.value = null;
  try {
    worker = new Worker(new URL('../utils/boxTrainingPlan.worker.mjs', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.progress) {
        progress.value = data.progress.phase === 'baseline'
          ? t('正在复测当前队伍…', 'Replaying the current team…')
          : tf('正在规划第 {n} 步（已评估 {evaluated} 组）', 'Planning step {n} ({evaluated} candidates)', {
            n: data.progress.done + 1, evaluated: data.progress.evaluated
          });
        return;
      }
      stop();
      if (data.error) error.value = t('练度模拟未能完成，请重试。', 'Could not finish the training simulation. Try again.');
      else result.value = data.result;
    };
    worker.onerror = () => {
      stop();
      error.value = t('练度模拟未能完成，请重试。', 'Could not finish the training simulation. Try again.');
    };
    const { team, seed, runs, ...condition } = props.simulation;
    worker.postMessage({ condition, team, goal: goal.value });
  } catch {
    stop();
    error.value = t('当前浏览器无法启动计算线程。', 'This browser could not start the worker.');
  }
}
</script>

<template>
  <section class="etp" data-training-plan>
    <header>
      <div>
        <strong>{{ t('练度规划', 'Training plan') }}</strong>
        <span class="pc-meta">{{ t('按当前 Box 推荐队，模拟升级到目标通关率需要练谁、练到哪一步', 'Simulate which members to level up and how far to reach the target clear rate') }}</span>
      </div>
      <div class="etp-actions">
        <label>
          {{ t('目标', 'Goal') }}
          <select v-model.number="goal" class="pc-select" :disabled="busy">
            <option :value="0.8">80%</option>
            <option :value="0.95">95%</option>
            <option :value="0.99">99%</option>
          </select>
        </label>
        <button type="button" class="wbb-run" :disabled="busy" @click="generate">
          {{ busy ? t('正在模拟…', 'Simulating…') : result ? t('重新生成规划', 'Recalculate plan') : t('生成练度规划', 'Generate training plan') }}
        </button>
      </div>
    </header>

    <p v-if="busy" class="etp-note" role="status">{{ progress }}</p>
    <p v-if="error" class="etp-note" role="alert">{{ error }}</p>

    <template v-if="result">
      <div class="etp-scores">
        <span class="pc-badge" :class="{ 'pc-badge-ok': result.met }">
          {{ tf('目标 {g}% · 当前 {r} → 规划后 {f}', 'Goal {g}% · Now {r} → planned {f}', {
            g: (result.goal * 100).toFixed(0), r: pct(result.baseline.rate), f: pct(result.final.rate)
          }) }}
        </span>
        <span class="pc-meta">{{ rateLabel }} · {{ tf('各 {n} 场固定种子复测', '{n} battles each, fixed seed', { n: result.final.n }) }}</span>
      </div>

      <p v-if="result.met && !result.steps.length" class="etp-ok" role="status">
        {{ t('当前 Box 队伍已达到目标，无需额外练度。', 'Your current Box team already meets the goal. No extra training needed.') }}
      </p>
      <p v-else-if="!result.steps.length" class="etp-note" role="status">
        {{ t('当前搜索范围内没有能继续提升胜率的等级或进阶调整，可考虑换队或补充成员。', 'No level or rank upgrade in this search improved the win rate. Try another team or add more members.') }}
      </p>
      <template v-else>
        <div class="etp-next" role="status">
          <strong>{{ t('下一步优先练', 'Train next') }}</strong>
          <span>{{ pokeName(result.steps[0].id) }} · {{ stepText(result.steps[0]) }}</span>
        </div>
        <div class="pc-table-wrap">
          <table class="pc-table">
            <thead>
              <tr>
                <th scope="col">{{ t('顺序', 'Order') }}</th>
                <th scope="col">{{ t('宝可梦', 'Pokémon') }}</th>
                <th scope="col">{{ t('练度目标', 'Target build') }}</th>
                <th scope="col">{{ t('初筛胜率变化', 'Screen gain') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(step, i) in result.steps" :key="i">
                <td>{{ i + 1 }}</td>
                <td><strong>{{ pokeName(step.id) }}</strong></td>
                <td>{{ stepText(step) }}</td>
                <td>{{ pct(step.screenRate - step.gain) }} → {{ pct(step.screenRate) }} <span class="etp-gain">+{{ (step.gain * 100).toFixed(1) }}%</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="changedTargets.length" class="etp-targets">
          {{ t('最终目标：', 'Final builds: ') }}
          <span v-for="row in changedTargets" :key="row.index">
            {{ pokeName(row.id) }} {{ targetText(row) }}
          </span>
        </p>
      </template>
      <p class="etp-note">
        {{ t('仅模拟等级与进阶，不含口味、招式或异色调整。先用 100 场同种子初筛升级收益，再对当前与最终队伍各做 1000 场复测；模拟结果存在抽样波动。', 'Only levels and ranks are simulated, not tastes, moves or Shinies. Candidates share a 100-battle screen seed, then the current and final teams each get 1,000 verification battles. Results have sampling variance.') }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.etp { margin-top: 12px; border: 1px solid var(--pc-border); border-radius: 10px; padding: 12px 14px; font-size: 14px; line-height: 1.55; }
.etp header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
.etp header > div:first-child { display: grid; gap: 2px; }
.etp header strong { font-size: 16px; }
.etp-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.etp-actions label { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; }
.etp-actions select { min-height: 38px; }
.wbb-run { min-height: 38px; padding: 6px 14px; border-radius: 8px; border: 1px solid var(--accent); background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.wbb-run:disabled { opacity: .55; cursor: not-allowed; }
.etp-note { color: var(--vp-c-text-2); font-size: 13px; margin: 8px 0 0; }
.etp-ok { color: #086049; font-weight: 700; margin: 8px 0; }
.etp-scores { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
.etp-next { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; padding: 8px 10px; border-radius: 6px; background: var(--tint); margin: 10px 0; }
.etp-next strong { color: var(--accent); }
.etp-gain { color: var(--accent); font-weight: 700; }
.etp-targets { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 13px; margin: 8px 0 0; color: var(--vp-c-text-2); }
.etp .pc-table-wrap { margin-top: 8px; overflow-x: auto; }
.etp .pc-table th, .etp .pc-table td { font-size: 13px; padding: 6px 8px; text-align: left; }
</style>
