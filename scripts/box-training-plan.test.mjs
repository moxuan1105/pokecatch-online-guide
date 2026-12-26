import assert from 'node:assert/strict';
import test from 'node:test';
import { example } from './box-elite-example.mjs';
import { requestContext, orderedTeam } from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import { buildTrainingPlan, trainingCandidates } from '../docs/.vitepress/theme/utils/boxTrainingPlan.mjs';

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
  assert.equal(plan.steps.length, 3);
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
