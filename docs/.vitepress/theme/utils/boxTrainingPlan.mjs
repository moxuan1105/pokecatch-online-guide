import { simulateBatch, interval } from './winRate.mjs';

export const defaultGoal = 0.8;
export const screenSeed = 23001;
export const verifySeed = 33001;

function batchWins(condition, team, seed, runs) {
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

// Greedily plan level/rank upgrades for the current Box recommendation using
// the same battle model as the public simulator. Every candidate at a step
// shares one seed range so their win rates are directly comparable.
export function buildTrainingPlan({
  condition, team, goal = defaultGoal,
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
  const baselineScreen = batchWins(clean, current, screenSeed, screenRuns);
  const baseline = batchWins(clean, current, verifySeed, verifyRuns);
  const steps = [];
  let currentRate = baselineScreen.rate;
  let evaluated = 0;
  onProgress({ phase: 'baseline', done: 0, total: maxSteps });

  while (currentRate < goal && steps.length < maxSteps) {
    let best = null;
    const candidates = trainingCandidates(current);
    for (const candidate of candidates) {
      const upgraded = applyUpgrade(current, candidate);
      const sample = batchWins(clean, upgraded, screenSeed, screenRuns);
      evaluated++;
      const gain = sample.rate - currentRate;
      if (gain <= 0) continue;
      const cost = Math.max(1, effort(current[candidate.index], candidate));
      const score = gain / cost;
      if (!best || score > best.score || (score === best.score && gain > best.gain)) {
        best = { candidate, upgraded, sample, gain, score, cost };
      }
    }
    onProgress({ phase: 'step', done: steps.length, total: maxSteps, evaluated });
    if (!best) break;
    const { candidate, upgraded, sample, gain } = best;
    const from = current[candidate.index];
    steps.push({
      index: candidate.index,
      id: from.id,
      fromLevel: from.level,
      toLevel: candidate.level,
      fromRank: from.rank,
      toRank: candidate.rank,
      gain: Number(gain.toFixed(4)),
      screenRate: Number(sample.rate.toFixed(4))
    });
    current = upgraded;
    currentRate = sample.rate;
  }

  const final = batchWins(clean, current, verifySeed, verifyRuns);
  const targets = current.map((mon, index) => ({
    id: mon.id,
    level: mon.level,
    rank: mon.rank,
    fromLevel: team[index].level,
    fromRank: team[index].rank
  }));
  return {
    status: 'ready',
    goal,
    baseline,
    final,
    baselineInterval: interval(baseline.wins, baseline.n),
    finalInterval: interval(final.wins, final.n),
    met: final.rate >= goal,
    steps,
    targets,
    evaluated,
    screenSeed,
    verifySeed
  };
}
