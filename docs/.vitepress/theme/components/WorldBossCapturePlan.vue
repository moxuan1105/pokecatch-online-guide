<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useLocale } from '../utils/i18n';
import { captureChance, captureStepMs, captureWinCondition } from '../utils/worldBossBox.mjs';

type PlanStep = {
  index: number; id: number;
  fromLevel: number; toLevel: number;
  fromRank: number; toRank: number;
  gain: number; auxGain: number;
  screenRate: number; screenSteps?: number; expectedWins?: number;
};
type Sample = { wins: number; n: number; rate: number; avgSteps?: number };
type PlanResult = {
  status: string; goal: number; met: boolean;
  baseline: Sample; final: Sample; steps: PlanStep[];
  baselineGoal?: number; finalGoal?: number;
  expectedWins?: { baseline: number; final: number; required: number };
};

const props = defineProps<{ simulation: Record<string, any>; stats: Record<string, any> }>();
const { t, tf, pokeName } = useLocale();
const probability = ref(0.9);
const windowHours = ref(24);
const speed = ref(4);
const busy = ref(false);
const error = ref('');
const progress = ref('');
const result = shallowRef<PlanResult | null>(null);
let worker: Worker | undefined;

const pct = (rate: number) => (rate * 100).toFixed(1) + '%';
const condition = computed(() => captureWinCondition(props.stats, {
  probability: probability.value, windowHours: windowHours.value, speed: speed.value
}));
const currentOutcome = computed(() => condition.value.status === 'ready'
  ? captureChance(props.stats.rate, condition.value.maxBattles)
  : null);
const meetsGoal = computed(() => condition.value.status !== 'ready'
  ? false
  : (props.stats.rate ?? 0) >= condition.value.requiredRate);

const stepText = (step: PlanStep) => {
  const parts: string[] = [];
  if (step.toLevel !== step.fromLevel) parts.push(`Lv.${step.fromLevel} → ${step.toLevel}`);
  if (step.toRank !== step.fromRank) parts.push(`R${step.fromRank} → R${step.toRank}`);
  return parts.join(' · ');
};
const stepChange = (step: PlanStep) => {
  const parts: string[] = [];
  if (step.gain > 0) {
    parts.push(`${pct(step.screenRate - step.gain)} → ${pct(step.screenRate)} (+${(step.gain * 100).toFixed(1)}%)`);
  }
  if (step.auxGain > 0 && step.screenSteps) {
    parts.push(tf('平均步数 {a} → {b}', 'avg steps {a} → {b}', {
      a: (step.screenSteps - step.auxGain).toFixed(1), b: step.screenSteps.toFixed(1)
    }));
  }
  return parts.join(' · ');
};
const finalOutcome = computed(() => {
  const plan = result.value;
  if (!plan) return null;
  const steps = plan.final.avgSteps > 0 ? plan.final.avgSteps : props.stats.avgSteps;
  if (!(steps > 0)) return null;
  const battleSeconds = steps * captureStepMs(speed.value) / 1000;
  const maxBattles = Math.floor(windowHours.value * 3600 / battleSeconds);
  return { steps, maxBattles, ...captureChance(plan.final.rate, maxBattles) };
});

function stop() {
  worker?.terminate();
  worker = undefined;
  busy.value = false;
}
watch([() => props.simulation, () => props.stats, probability, windowHours, speed], () => {
  stop();
  result.value = null;
  error.value = '';
  progress.value = '';
});
onBeforeUnmount(stop);

function generate() {
  if (condition.value.status !== 'ready' || busy.value) return;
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
          ? t('正在复测当前捕获队…', 'Replaying the current capture team…')
          : tf('正在规划第 {n} 步（已评估 {evaluated} 组）', 'Planning step {n} ({evaluated} candidates)', {
            n: data.progress.done + 1, evaluated: data.progress.evaluated
          });
        return;
      }
      stop();
      if (data.error) error.value = t('养成路线模拟未能完成，请重试。', 'Could not finish the training simulation. Try again.');
      else result.value = data.result;
    };
    worker.onerror = () => {
      stop();
      error.value = t('养成路线模拟未能完成，请重试。', 'Could not finish the training simulation. Try again.');
    };
    const { team, seed, runs, ...conditionPart } = props.simulation;
    worker.postMessage({
      condition: conditionPart, team, goal: condition.value.requiredRate,
      target: {
        requiredWins: condition.value.requiredWins,
        windowSeconds: windowHours.value * 3600,
        stepMs: captureStepMs(speed.value)
      }
    });
  } catch {
    stop();
    error.value = t('当前浏览器无法启动计算线程。', 'This browser could not start the worker.');
  }
}
</script>

<template>
  <section class="wcp" data-capture-training>
    <header>
      <div>
        <strong>{{ t('捕获胜率条件与养成路线', 'Catch-rate requirement & training route') }}</strong>
        <span class="pc-meta">{{ t('估算达到目标累计捕获概率所需的胜率，并模拟 Box 成员的等级与进阶培养路线', 'Estimate the win rate needed for the target catch chance and simulate level/rank upgrades for your Box team') }}</span>
      </div>
      <div class="wcp-controls">
        <label>
          {{ t('目标捕获概率', 'Catch chance') }}
          <select v-model.number="probability" class="pc-select" :disabled="busy">
            <option :value="0.5">50%</option>
            <option :value="0.9">90%</option>
            <option :value="0.95">95%</option>
          </select>
        </label>
        <label>
          {{ t('可用时间', 'Time window') }}
          <select v-model.number="windowHours" class="pc-select" :disabled="busy">
            <option :value="24">{{ t('24 小时（捕获期）', '24 h (event)') }}</option>
            <option :value="8">{{ t('8 小时（离线补算）', '8 h (offline cap)') }}</option>
          </select>
        </label>
        <label>
          {{ t('战斗速度', 'Speed') }}
          <select v-model.number="speed" class="pc-select" :disabled="busy">
            <option :value="4">4×</option>
            <option :value="1">1×</option>
          </select>
        </label>
      </div>
    </header>

    <template v-if="condition.status === 'ready'">
      <p class="wcp-condition" role="status">
        {{ tf('按当前队伍平均 {steps} 步/场，{speed}× 速度单场约 {sec} 秒；{hours} 小时最多约 {battles} 场。达到 {prob}% 累计捕获概率需 {wins} 胜，需要胜率 ≥ {rate}%。', 'Current team averages {steps} steps per battle (~{sec}s at {speed}×); {hours} h allows about {battles} battles. {wins} wins are needed for a {prob}% cumulative catch chance, so the required win rate is ≥ {rate}%.', {
          steps: condition.steps.toFixed(1), speed, sec: condition.battleSeconds.toFixed(0),
          hours: windowHours, battles: condition.maxBattles.toLocaleString('en-US'),
          prob: (probability * 100).toFixed(0), wins: condition.requiredWins, rate: pct(condition.requiredRate)
        }) }}
      </p>
      <p v-if="currentOutcome" class="wcp-note">
        {{ tf('当前模拟胜率 {r}%，期限内预计赢约 {w} 场，累计捕获概率约 {c}%。', 'Current simulated win rate {r}%; expected {w} wins in the window, cumulative catch chance about {c}%.', {
          r: pct(props.stats.rate), w: currentOutcome.expectedWins.toFixed(0), c: pct(currentOutcome.chance)
        }) }}
      </p>
      <p v-if="meetsGoal" class="wcp-ok" role="status">
        {{ t('当前队伍已满足这个捕获胜率条件，可以先直接挑战；如想更快达标可继续生成养成路线。', 'Your current team already meets this catch-rate requirement. You can try now, or generate a training route for faster clears.') }}
      </p>
      <div class="wcp-actions">
        <button type="button" class="wcp-run" :disabled="busy" @click="generate">
          {{ busy ? t('正在模拟…', 'Simulating…') : result ? t('重新生成养成路线', 'Recalculate route') : t('生成养成路线', 'Generate training route') }}
        </button>
      </div>
    </template>
    <p v-else-if="condition.status === 'impossible'" class="wcp-warn" role="status">
      {{ tf('即使全胜，{hours} 小时内也无法达到 {prob}% 捕获概率（约需 {wins} 胜，只能打 {battles} 场）。请提高队伍速度、选择更长窗口或更低目标。', 'Even with all wins, {hours} h cannot reach a {prob}% catch chance (~{wins} wins needed, only {battles} battles fit). Speed up the team, choose a longer window or a lower goal.', {
        hours: windowHours, prob: (probability * 100).toFixed(0), wins: condition.requiredWins ?? '—',
        battles: condition.maxBattles ?? 0
      }) }}
    </p>
    <p v-else class="wcp-note">{{ t('缺少平均战斗步数，无法估算胜率条件。', 'Missing average battle steps; the win-rate condition cannot be estimated.') }}</p>

    <p v-if="busy" class="wcp-note" role="status">{{ progress }}</p>
    <p v-if="error" class="wcp-note" role="alert">{{ error }}</p>

    <template v-if="result">
      <div class="wcp-scores">
        <span class="pc-badge" :class="{ 'pc-badge-ok': result.met }">
          {{ result.expectedWins
            ? tf('目标 {t} 胜 · 当前预计 {b} 胜 → 规划后预计 {f} 胜', 'Target {t} wins · now ~{b} → planned ~{f} wins', {
              t: result.expectedWins.required, b: result.expectedWins.baseline, f: result.expectedWins.final
            })
            : tf('所需胜率 {g}% · 当前 {r} → 规划后 {f}', 'Required {g}% · now {r} → planned {f}', {
              g: pct(result.goal), r: pct(result.baseline.rate), f: pct(result.final.rate)
            }) }}
        </span>
        <span class="pc-meta">{{ tf('各 {n} 场固定种子复测', '{n} battles each, fixed seed', { n: result.final.n }) }}</span>
      </div>
      <p class="wcp-note">
        {{ tf('胜率 {r}% → {f}%；按规划后平均步数折算所需胜率 {bg}% → {fg}%。', 'Win rate {r}% → {f}%; the required win rate changes with the planned battle length: {bg}% → {fg}%.', {
          r: pct(result.baseline.rate), f: pct(result.final.rate),
          bg: Number.isFinite(result.baselineGoal) ? pct(result.baselineGoal ?? result.goal) : '—',
          fg: Number.isFinite(result.finalGoal) ? pct(result.finalGoal ?? result.goal) : '—'
        }) }}
      </p>
      <p v-if="finalOutcome" class="wcp-note">
        {{ tf('规划后单场约 {sec} 秒，期限内约 {battles} 场，预计赢约 {w} 场，累计捕获概率约 {c}%。', 'After training, about {sec}s per battle, {battles} battles fit in the window, expected {w} wins and about {c}% cumulative catch chance.', {
          sec: (finalOutcome.steps * captureStepMs(speed) / 1000).toFixed(0),
          battles: finalOutcome.maxBattles.toLocaleString('en-US'), w: finalOutcome.expectedWins.toFixed(0), c: pct(finalOutcome.chance)
        }) }}
      </p>
      <p v-if="result.met && !result.steps.length" class="wcp-ok" role="status">
        {{ t('当前捕获队已达到目标胜率条件。', 'Your current capture team already meets the target win rate.') }}
      </p>
      <p v-else-if="!result.steps.length" class="wcp-note" role="status">
        {{ t('当前搜索范围内没有能继续提升胜率的等级或进阶调整，可考虑换队或补充成员。', 'No level or rank upgrade in this search improved the win rate. Try another team or add more members.') }}
      </p>
      <template v-else>
        <div class="wcp-next" role="status">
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
                <th scope="col">{{ t('初筛变化', 'Screen gain') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(step, i) in result.steps" :key="i">
                <td>{{ i + 1 }}</td>
                <td><strong>{{ pokeName(step.id) }}</strong></td>
                <td>{{ stepText(step) }}</td>
                <td>{{ stepChange(step) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <p class="wcp-note">
        {{ t('仅模拟等级与进阶，不含口味、招式、异色或换队。路线以期限内预计胜场（胜率 × 可打场数）为目标；胜率仍为 0 时改用平均战斗步数衡量生存与输出进展。时段、捕获概率按 1% 单胜捕获率累计计算；先用 100 场同种子初筛收益，再做 1,000 场复测，结果存在抽样波动。', 'Only levels and ranks are simulated, not tastes, moves, Shinies or team changes. The route targets expected wins in the window (win rate × battle count); while the win rate is still zero, average battle steps measures survival and damage progress. Time and catch chance use the 1% per-win rate. Candidates share a 100-battle screen seed, then a 1,000-battle verification runs. Results have sampling variance.') }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.wcp { margin-top: 12px; border: 1px solid var(--pc-border); border-radius: 10px; padding: 12px 14px; font-size: 14px; line-height: 1.55; }
.wcp header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
.wcp header > div:first-child { display: grid; gap: 2px; }
.wcp header strong { font-size: 16px; }
.wcp-controls { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.wcp-controls label { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; }
.wcp-controls select { min-height: 34px; }
.wcp-condition { margin: 6px 0; padding: 8px 10px; border-radius: 6px; background: var(--tint); }
.wcp-note, .wcp-warn, .wcp-ok { margin: 6px 0; font-size: 13px; }
.wcp-note { color: var(--vp-c-text-2); }
.wcp-warn { color: var(--pc-warn); font-weight: 650; }
.wcp-ok { color: #086049; font-weight: 700; }
.wcp-actions { margin: 8px 0; }
.wcp-run { min-height: 38px; padding: 6px 14px; border-radius: 8px; border: 1px solid var(--accent); background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.wcp-run:disabled { opacity: .55; cursor: not-allowed; }
.wcp-scores { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
.wcp-next { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; padding: 8px 10px; border-radius: 6px; background: var(--tint); margin: 8px 0; }
.wcp-next strong { color: var(--accent); }
.wcp-gain { color: var(--accent); font-weight: 700; }
.wcp .pc-table-wrap { margin-top: 6px; overflow-x: auto; }
.wcp .pc-table th, .wcp .pc-table td { font-size: 13px; padding: 6px 8px; text-align: left; }
</style>
