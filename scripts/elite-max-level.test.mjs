import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { maxLevelBox, originalLevel, pendingLevelUps } from '../docs/.vitepress/theme/utils/eliteMaxLevel.mjs';

test('Elite Lv.100 planning derives a max-level solver Box and tracks pending training', () => {
  const box = { format: 'pc-box-1', mons: [{ id: 25, level: 70 }, { id: 6, level: 100 }, { id: 143, level: 92 }] };
  const derived = maxLevelBox(box);
  assert.deepEqual(derived.mons.map((m) => m.level), [100, 100, 100]);
  assert.deepEqual(box.mons.map((m) => m.level), [70, 100, 92]);
  assert.equal(originalLevel(box, '7:0'), 70);
  assert.equal(originalLevel(box, '7:1'), 100);
  assert.equal(originalLevel(box, 'invalid'), null);
  assert.deepEqual(pendingLevelUps(box, ['7:0', '7:1', '7:2']), [
    { key: '7:0', index: 0, level: 70 },
    { key: '7:2', index: 2, level: 92 }
  ]);
});

test('assumeMaxLevel is declared before rememberFields consumes it', () => {
  const source = readFileSync(new URL('../docs/.vitepress/theme/components/EliteBoxSettings.vue', import.meta.url), 'utf8');
  assert.ok(source.indexOf('const assumeMaxLevel=ref(false);') < source.indexOf("rememberFields('elite',{teamCount,assumeMaxLevel});"));
});

test('Elite Earnings uses the Lv.100 solver Box with a separate report namespace', () => {
  const earnings = readFileSync(new URL('../docs/.vitepress/theme/components/EliteEarningsView.vue', import.meta.url), 'utf8');
  assert.match(earnings, /useEliteEarnings\(solverBox,solverRevision\)/);
  assert.match(earnings, /:box="box"/);
  // inventory() rejects revisions containing ':', so the cache suffix must not use one.
  const revisionLine = earnings.match(/const solverRevision=.*/)?.[0] ?? '';
  assert.ok(revisionLine && !revisionLine.includes(':lvl100'));
  assert.match(revisionLine, /-lvl100/);
});
