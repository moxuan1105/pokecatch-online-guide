import { simulate, simulateBatch, interval } from './winRate.mjs';
import { boxModes } from './boxTeam/party.mjs';

export const defaultGoal = 0.8;
export const screenSeed = 23001;
export const verifySeed = 33001;

function batchWins(condition, team, seed, runs) {
  if (!boxModes.includes(condition.mode)) {
    const result = simulate({ ...condition, team, seed, runs });
    return {
      wins: result.wins, n: result.n, rate: result.rate,
      ...(result.avgSteps !== undefined && { avgSteps: result.avgSteps }),
      ...(result.avgTurns !== undefined && { avgTurns: result.avgTurns }),
      ...(result.avgDamage !== undefined && { avgDamage: result.avgDamage })
    };
  }
  let wins = 0;
  for (let first = seed; first < seed + runs; first += 100) {
    const n = Math.min(100, seed + runs - first);
    wins += simulateBatch({ ...condition, team, seed: first, runs: n }).wins;
  }
  return { wins, n: runs, rate: wins / runs };
}

export function trainingCandidates(team) {
  const out = [];
  for (const [index, mon] of team.entries()) {
    const levels = [Math.min(100, Math.ceil((mon.level + 1) / 10) * 10), 100]
      .filter(level => level > mon.level);
    const ranks = [mon.rank + 1, mon.rank + 2, 5]
      .filter(rank => rank > mon.rank && rank <= 5);
    for (const level of [...new Set(levels)]) out.push({ index, level, rank: mon.rank });
    for (const rank of [...new Set(ranks)]) out.push({ index, level: mon.level, rank });
  }
  return out;
}

function applyUpgrade(team, upgrade) {
  return team.map((mon, index) => index === upgrade.index
    ? { ...mon, level: upgrade.level, rank: upgrade.rank }
    : mon);
}

function effort(mon, upgrade) {
  return (upgrade.level - mon.level) + (upgrade.rank - mon.rank) * 25;
}

// A capture-window target counts expected wins instead of raw win rate, because
// stronger teams often take more battle steps and fit fewer attempts into the
// window. When the win rate is still zero, longer survival (more steps) is used
// as the only observable progress toward the first wins.
function windowPlan(sample, target) {
  const steps = sample.avgSteps;
  if (!(steps > 0)) return { maxBattles: 0, goal: Infinity, expectedWins: 0 };
  const seconds = steps * target.stepMs / 1000;
  const maxBattles = Math.floor(target.windowSeconds / seconds);
  return {
    maxBattles,
    goal: maxBattles > 0 ? target.requiredWins / maxBattles : Infinity,
    expectedWins: Math.max(0, sample.rate * maxBattles)
  };
}

// Greedily plan level/rank upgrades for the current Box recommendation using
// the same battle model as the public simulator. Every candidate at a step
// shares one seed range so their win rates are directly comparable.
export function buildTrainingPlan({
  condition, team, goal = defaultGoal, target = null,
  screenRuns = 100, verifyRuns = 1000,
  maxSteps = 8, onProgress = () => {}
} = {}) {
  if (!condition || !Array.isArray(team) || !team.length) {
    return { status: 'invalid', reason: 'NO_TEAM' };
  }
  const clean = { ...condition };
  delete clean.team;
  delete clean.seed;
  delete clean.runs;
  let current = team.map(mon => ({ ...mon }));
  let currentSample = batchWins(clean, current, screenSeed, screenRuns);
  const baseline = batchWins(clean, current, verifySeed, verifyRuns);
  const steps = [];
  const met = (sample) => target
    ? windowPlan(sample, target).expectedWins >= target.requiredWins
    : sample.rate >= goal;
  let evaluated = 0;
  onProgress({ phase: 'baseline', done: 0, total: maxSteps });

  while (!met(currentSample) && steps.length < maxSteps) {
    let best = null;
    const candidates = trainingCandidates(current);
    for (const candidate of candidates) {
      const upgraded = applyUpgrade(current, candidate);
      const sample = batchWins(clean, upgraded, screenSeed, screenRuns);
      evaluated++;
      const cost = Math.max(1, effort(current[candidate.index], candidate));
      const gain = sample.rate - currentSample.rate;
      let progress;
      let auxGain = 0;
      if (target) {
        progress = windowPlan(sample, target).expectedWins - windowPlan(currentSample, target).expectedWins;
        if (progress <= 0) {
          auxGain = (sample.avgSteps ?? 0) - (currentSample.avgSteps ?? 0);
          progress = 0;
        }
      } else {
        progress = gain;
      }
      const score = progress > 0
        ? progress / cost
        : auxGain > 0 ? auxGain / cost : 0;
      if (score <= 0) continue;
      if (!best || score > best.score || (score === best.score && progress > best.progress)) {
        best = { candidate, upgraded, sample, gain, auxGain, progress, score };
      }
    }
    onProgress({ phase: 'step', done: steps.length, total: maxSteps, evaluated });
    if (!best) break;
    const { candidate, upgraded, sample, gain, auxGain } = best;
    const from = current[candidate.index];
    steps.push({
      index: candidate.index,
      id: from.id,
      fromLevel: from.level,
      toLevel: candidate.level,
      fromRank: from.rank,
      toRank: candidate.rank,
      gain: Number(gain.toFixed(4)),
      auxGain: Number(auxGain.toFixed(2)),
      screenRate: Number(sample.rate.toFixed(4)),
      ...(sample.avgSteps !== undefined && { screenSteps: Number(sample.avgSteps.toFixed(2)) }),
      ...(target && { expectedWins: Number(windowPlan(sample, target).expectedWins.toFixed(1)) })
    });
    current = upgraded;
    currentSample = sample;
  }

  const final = batchWins(clean, current, verifySeed, verifyRuns);
  const targets = current.map((mon, index) => ({
    id: mon.id,
    level: mon.level,
    rank: mon.rank,
    fromLevel: team[index].level,
    fromRank: team[index].rank
  }));
  const base = {
    status: 'ready',
    goal: target ? windowPlan(final, target).goal : goal,
    baseline,
    final,
    baselineInterval: interval(baseline.wins, baseline.n),
    finalInterval: interval(final.wins, final.n),
    met: met(final),
    steps,
    targets,
    evaluated,
    screenSeed,
    verifySeed
  };
  if (!target) return base;
  return {
    ...base,
    baselineGoal: windowPlan(baseline, target).goal,
    finalGoal: windowPlan(final, target).goal,
    expectedWins: {
      baseline: Number(windowPlan(baseline, target).expectedWins.toFixed(1)),
      final: Number(windowPlan(final, target).expectedWins.toFixed(1)),
      required: target.requiredWins
    }
  };
}
