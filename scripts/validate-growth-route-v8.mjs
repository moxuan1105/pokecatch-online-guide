import assert from 'node:assert/strict';
import db from '../docs/.vitepress/data/win-rules.json' with { type: 'json' };
import targets from '../docs/.vitepress/data/win-targets.json' with { type: 'json' };
import legacy from '../docs/.vitepress/data/growth-route.json' with { type: 'json' };
import route from '../docs/.vitepress/data/growth-route-v8.json' with { type: 'json' };
import { defaultMember, validMember } from '../docs/.vitepress/theme/utils/winModes.mjs';
import { partyIssue } from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';
import { simulate } from '../docs/.vitepress/theme/utils/winRate.mjs';

const TASTE_PCTS = [0, 10, 13.4, 16.2, 18.4, 20];
const SEED = 33001, RUNS = 1000, MIN_WINS = 10;

function memberOf(build) {
  const m = { ...defaultMember(build.id, 100), rank: build.r };
  const [boost, penalty] = (legacy.tastePairs ?? {})[build.id] ?? [];
  const pct = TASTE_PCTS[build.t] ?? 0;
  if (boost && penalty && pct) {
    Object.assign(m, { taste: boost, tastePct: pct, penalty, penaltyPct: 20 });
  }
  return m;
}

export function validateGrowthRouteV8() {
  assert.equal(route.schemaVersion, 8);
  assert.equal(route.gameVersion, db.version);
  assert.equal(route.build, db.build);
  assert.equal(db.version, targets.version);
  assert.equal(db.build, targets.build);
  const expected = (legacy.eliteClears ?? []).filter((ec) => ec.mode === 'league' || ec.mode === 'zone');
  assert.deepEqual(route.steps.map((s) => s.key), expected.map((ec) => ec.key));
  assert.equal(route.summary.steps, expected.length);
  assert.equal(route.summary.failed, 0);
  assert.equal(route.summary.leagues, 25);
  assert.equal(route.summary.zones, 158);

  const winRates = [];
  for (const step of route.steps) {
    assert.equal(step.builds.length, 6, step.key);
    assert.equal(new Set(step.builds.map((b) => b.id)).size, 6, step.key);
    const team = step.builds.map(memberOf);
    assert.ok(team.every(validMember), step.key);
    assert.equal(partyIssue('elite', team, step.mode === 'league' ? 'league' : undefined), null, step.key);
    assert.equal(team.filter((m) => db.stats[m.id].legendary || db.stats[m.id].mythical).length <= 1, true, step.key);
    const result = simulate({
      mode: 'elite', target: step.mode === 'league' ? step.region : step.foeId,
      tier: step.tier, ...(step.mode === 'league' ? { encounter: 'league' } : {}),
      night: false, autoSwitch: true, team, seed: SEED, runs: RUNS
    });
    assert.equal(result.wins, step.wins, step.key);
    assert.ok(result.wins >= MIN_WINS, step.key);
    winRates.push(Number((result.rate * 100).toFixed(1)));
  }
  assert.equal(route.summary.minWinRate, Math.min(...winRates));
  assert.equal(route.summary.maxWinRate, Math.max(...winRates));
  return route.summary;
}

if (process.argv[1]?.endsWith('validate-growth-route-v8.mjs')) {
  console.log(validateGrowthRouteV8());
}
