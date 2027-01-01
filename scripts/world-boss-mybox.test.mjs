import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import wb from '../docs/.vitepress/data/world-boss.json' with {type:'json'};
import db from '../docs/.vitepress/data/win-rules.json' with {type:'json'};
import {simulate} from '../docs/.vitepress/theme/utils/winRate.mjs';
import {buildShieldPlan, splitShieldTeams, teamDamage, wbPower, worldBossRoster, recommendCaptureTeam,
  captureRequest, captureBattleTime, captureStepMs, captureWinCondition, captureChance} from '../docs/.vitepress/theme/utils/worldBossBox.mjs';

const member = (id, patch = {}) => ({
  id, level: 100, rank: 0, shiny: false, source: 'box', away: false,
  up: {}, h: '', ban: [], taste: '', shinyBonus: 0, key: String(id), ...patch
});

test('shield power matches the published table and scales with level, rank and Shiny', () => {
  const ramp = wb.shield.powerRanking.find((row) => row.id === 409);
  assert.ok(ramp);
  assert.equal(wbPower(member(409), db.stats[409]), ramp.pow.r0);
  assert.equal(wbPower(member(409, { shiny: true }), db.stats[409]), ramp.pow.s0);
  assert.equal(wbPower(member(409, { shiny: true, rank: 1 }), db.stats[409]), ramp.pow.r1);
  assert.equal(wbPower(member(409, { shiny: true, rank: 2 }), db.stats[409]), ramp.pow.r2);
  assert.equal(wbPower(member(409, { shiny: true, rank: 5 }), db.stats[409]), ramp.pow.r5);
  assert.ok(wbPower(member(409, { level: 50 }), db.stats[409]) < ramp.pow.r0);
  assert.equal(wbPower(member(409, { level: 100, shiny: true }), db.stats[409]),
    Math.floor((Math.floor(2 * ramp.maxOff) + 5) * 1.1));
  const legendary = wb.shield.powerRanking.find((row) => row.isLegend);
  assert.ok(legendary);
  assert.equal(wbPower(member(legendary.id, { shiny: true }), db.stats[legendary.id]), legendary.pow.r0);
});

test('roster follows the selected Sinnoh side and excludes Arceus', () => {
  const box = {
    format: 'pc-box-1', autoSwitch: true, shinyDex: [],
    mons: [
      member(25, { away: false }),
      member(26, { away: true }),
      member(493, { away: false }),
      member(49301, { away: false })
    ]
  };
  assert.deepEqual(worldBossRoster(box, null).map((m) => m.id), [25]);
  assert.deepEqual(worldBossRoster(box, 'sinnoh').map((m) => m.id), [26]);
  assert.deepEqual(worldBossRoster(box, 'unova').map((m) => m.id), [25]);
  assert.deepEqual(worldBossRoster(box, undefined), []);
});

test('shield plan selects 18 unique forms, splits three rounds and balances at the cap', () => {
  const ids = [409, 409, 38601, 289, 64601, 612, 486, 475, 534, 560, 214, 448, 143, 477, 297, 620, 68, 257, 237, 639, 493];
  const roster = ids.map((id, i) => member(id, { key: '7:' + i, shiny: true, rank: 2 }));
  const plan = buildShieldPlan(roster, 1);
  assert.equal(plan.selected.length, 18);
  assert.equal(new Set(plan.selected.map((m) => m.id)).size, 18);
  assert.ok(!plan.selected.some((m) => m.id === 493));
  assert.equal(plan.teams.length, 3);
  for (const team of plan.teams) {
    assert.ok(team.members.length <= 6);
    assert.ok(team.members.length > 0);
  }
  assert.equal(plan.totalDmg, plan.teams.reduce((sum, team) => sum + team.stat.dmg, 0));
  assert.ok(plan.totalDmg >= plan.greedyDmg);
  const doubled = buildShieldPlan(roster, 2);
  assert.ok(doubled.totalDmg > plan.totalDmg);

  const small = buildShieldPlan([member(409), member(289), member(612), member(486)], 1);
  assert.equal(small.selected.length, 4);
  assert.equal(small.shortfall, 14);
  assert.equal(small.teams.length, 1);
});

test('team damage follows the 80s cap and spread formula', () => {
  const powers = [487, 482, 472, 456, 434, 429];
  const stat = teamDamage(powers, 1);
  assert.equal(stat.sum, 2760);
  assert.equal(stat.dur, wb.mechanics.maxS);
  assert.equal(stat.dmg, powers.reduce((sum, p) => sum + Math.round(p * wb.mechanics.maxS), 0));
  assert.equal(stat.minDmg, powers.reduce((sum, p) => sum + Math.round(p * wb.mechanics.maxS * 0.9), 0));
  assert.equal(stat.maxDmg, powers.reduce((sum, p) => sum + Math.round(p * wb.mechanics.maxS * 1.1), 0));
  const split = splitShieldTeams(Array.from({ length: 18 }, (_, i) => ({ id: 100 + i, pow: 400 + i })), 1);
  assert.equal(split.teams.length, 3);
  assert.equal(split.teams.reduce((sum, team) => sum + team.members.length, 0), 18);
});

test('capture recommendation is deterministic and matches an independent simulation', () => {
  const ids = [475, 477, 143, 560, 534, 68, 214, 448];
  const roster = ids.map((id, i) => member(id, { key: '9:' + i, rank: 2, taste: '', shinyBonus: 0 }));
  const first = recommendCaptureTeam(roster, { seed: 23001, runs: 100, poolLimit: 8 });
  const second = recommendCaptureTeam(roster, { seed: 23001, runs: 100, poolLimit: 8 });
  assert.equal(first.status, 'ready');
  assert.equal(first.team.length, 6);
  assert.equal(new Set(first.team.map((m) => m.id)).size, 6);
  assert.ok(first.team.every((m) => ids.includes(m.id)));
  assert.deepEqual(first.team.map((m) => m.id), second.team.map((m) => m.id));
  const check = simulate({ mode: 'worldCatch', target: wb.capture.boss.id, team: first.team, night: false, seed: 23001, runs: 100, autoSwitch: true });
  assert.equal(first.stats.rate, check.rate);
  assert.equal(first.stats.avgTurns, check.avgTurns);
  const off = recommendCaptureTeam(roster, { seed: 23001, runs: 100, poolLimit: 4, autoSwitch: false });
  assert.equal(off.status, 'ready');
  assert.ok(off.team.length > 0);
});

test('capture condition converts battle time into required wins and catch chance', () => {
  assert.equal(captureStepMs(4), 1120);
  assert.equal(captureStepMs(1), 2800);
  assert.equal(captureBattleTime({}), null);
  assert.equal(captureBattleTime({ avgSteps: 0 }), null);
  const time = captureBattleTime({ avgSteps: 15.23 }, 4);
  assert.equal(time.steps, 15.23);
  assert.ok(Math.abs(time.battleSeconds - 15.23 * 1.12) < 1e-9);
  const cond = captureWinCondition({ avgSteps: 15.23 }, { probability: 0.9, windowHours: 24, speed: 4 });
  assert.equal(cond.status, 'ready');
  assert.equal(cond.requiredWins, wb.mechanics.catchP90Wins);
  assert.equal(cond.maxBattles, Math.floor(24 * 3600 / (15.23 * 1.12)));
  assert.equal(cond.requiredRate, cond.requiredWins / cond.maxBattles);
  assert.equal(captureWinCondition({ avgSteps: 15.23 }, { probability: 0.5 }).requiredWins, wb.mechanics.catchP50Wins);
  assert.equal(captureWinCondition({ avgSteps: 15.23 }, { probability: 0.95 }).requiredWins, wb.mechanics.catchP95Wins);
  assert.equal(captureWinCondition({}, { probability: 0.9 }).status, 'no-data');
  const slow = captureWinCondition({ avgSteps: 3000 }, { probability: 0.9, windowHours: 8, speed: 1 });
  assert.equal(slow.status, 'impossible');
  assert.ok(slow.maxBattles < slow.requiredWins);
  const chance = captureChance(0.1, 1000, 0.01);
  assert.equal(chance.expectedWins, 100);
  assert.ok(Math.abs(chance.chance - (1 - 0.99 ** 100)) < 1e-12);
  assert.deepEqual(captureChance(0, 5000, 0.01), { expectedWins: 0, chance: 0 });
  assert.equal(captureRequest([]).mode, 'worldCatch');
  assert.equal(captureRequest([]).target, wb.capture.boss.id);
  assert.equal(captureRequest([]).autoSwitch, true);
});

test('capture recommendation does not get stuck below a strong Box lineup', () => {
  const baseIds = [487, 250, 382, 483, 486, 475];
  const extras = [477, 609, 593, 143, 560];
  const roster = [...baseIds, ...extras].map((id, i) => member(id, { key: '11:' + i }));
  const image = baseIds.map((id) => ({ ...member(id), key: 'image:' + id }));
  const direct = simulate({ mode: 'worldCatch', target: wb.capture.boss.id, team: image, night: false, seed: 23001, runs: 100, autoSwitch: true });
  const rec = recommendCaptureTeam(roster, { seed: 23001, runs: 100 });
  assert.equal(rec.status, 'ready');
  assert.equal(rec.team.length, 6);
  assert.ok(rec.stats.rate >= direct.rate);
  assert.ok(rec.stats.rate >= 0.7);
  const picked = rec.team.map((m) => m.id).sort((a, b) => a - b);
  const allowed = new Set([...baseIds, ...extras]);
  assert.ok(picked.every((id) => allowed.has(id)), picked.join(','));
});

test('capture stage in My Box mode reaches the automatic capture planner', () => {
  const view = readFileSync(new URL('../docs/.vitepress/theme/components/WorldBossView.vue', import.meta.url), 'utf8');
  assert.match(view, /source==='box' && stage==='capture'[^>]*phase="capture"/);
  const planner = readFileSync(new URL('../docs/.vitepress/theme/components/WorldBossBoxView.vue', import.meta.url), 'utf8');
  assert.ok(planner.includes('generateCapture'));
  assert.ok(planner.includes('生成捕获配队'));
});
