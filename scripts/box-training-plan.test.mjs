import assert from 'node:assert/strict';
import test from 'node:test';
import { example } from './box-elite-example.mjs';
import { requestContext, orderedTeam } from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import { buildTrainingPlan, trainingCandidates } from '../docs/.vitepress/theme/utils/boxTrainingPlan.mjs';
import wb from '../docs/.vitepress/data/world-boss.json' with {type:'json'};
import { captureRequest, captureStepMs } from '../docs/.vitepress/theme/utils/worldBossBox.mjs';

test('training candidates only propose valid level and rank upgrades', () => {
  const team = [
    { id: 25, level: 95, rank: 0 },
    { id: 6, level: 100, rank: 4 }
  ];
  const rows = trainingCandidates(team);
  assert.ok(rows.length);
  for (const row of rows) {
    const mon = team[row.index];
    assert.ok(row.level >= mon.level && row.level <= 100);
    assert.ok(row.rank >= mon.rank && row.rank <= 5);
    assert.ok(row.level > mon.level || row.rank > mon.rank);
    assert.equal(row.rank === mon.rank, row.level > mon.level);
  }
});

test('training plan simulates upgrades with the shared battle model', () => {
  const input = { ...example({ tier: 1 }), mode: 'elite' };
  const scope = requestContext(input);
  const order = scope.stock.members.filter(m => !scope.byKey.get(m.key)).slice(0, 6).map(m => m.key);
  const row = orderedTeam(scope, { order });
  assert.equal(row.status, 'ready');
  const plan = buildTrainingPlan({
    condition: { ...row.condition, target: 251 },
    team: row.team,
    goal: 0.8,
    screenRuns: 100,
    verifyRuns: 100,
    maxSteps: 3
  });
  assert.equal(plan.status, 'ready');
  assert.equal(plan.baseline.n, 100);
  assert.equal(plan.final.n, 100);
  assert.ok(plan.steps.length > 0 || plan.met);
  assert.ok(plan.final.rate >= plan.baseline.rate);
  for (const [i, step] of plan.steps.entries()) {
    const from = i ? plan.steps[i - 1] : { toLevel: row.team[step.index].level, toRank: row.team[step.index].rank };
    assert.equal(step.fromLevel, from.index === step.index ? from.toLevel : row.team[step.index].level);
    assert.equal(step.fromRank, from.index === step.index ? from.toRank : row.team[step.index].rank);
    assert.ok(step.toLevel > step.fromLevel || step.toRank > step.fromRank);
    assert.ok(step.toLevel <= 100 && step.toRank <= 5);
    assert.ok(step.gain > 0);
  }
});


test('capture training plan advances even while the win rate is still zero', () => {
  const member = (id) => ({ id, level: 90, rank: 1, shiny: false, source: 'box', away: false,
    up: {}, h: '', ban: [], taste: '', shinyBonus: 0, key: String(id) });
  const team = [475, 477, 143, 560, 534, 68].map(member);
  const condition = { ...captureRequest(team) };
  delete condition.team;
  delete condition.seed;
  delete condition.runs;
  const target = {
    requiredWins: wb.mechanics.catchP90Wins,
    windowSeconds: 24 * 3600,
    stepMs: captureStepMs(4)
  };
  const plan = buildTrainingPlan({
    condition, team, target, screenRuns: 100, verifyRuns: 100, maxSteps: 6
  });
  assert.equal(plan.status, 'ready');
  assert.equal(plan.baseline.rate, 0);
  assert.ok(plan.baseline.avgSteps > 0);
  assert.ok(plan.steps.length > 0);
  assert.ok(plan.final.avgSteps >= plan.baseline.avgSteps);
  assert.ok(plan.expectedWins.final >= plan.expectedWins.baseline);
  assert.equal(plan.expectedWins.required, wb.mechanics.catchP90Wins);
  assert.equal(plan.steps[0].auxGain > 0, true);
  for (const step of plan.steps) {
    assert.ok(step.toLevel > step.fromLevel || step.toRank > step.fromRank);
    assert.ok(step.toLevel <= 100 && step.toRank <= 5);
    assert.ok(step.gain > 0 || step.auxGain > 0);
  }
});
