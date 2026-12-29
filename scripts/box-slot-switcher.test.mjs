import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('simulation panels expose the five-slot Box switcher', () => {
  const read = (name) => readFileSync(new URL(`../docs/.vitepress/theme/components/${name}.vue`, import.meta.url), 'utf8');
  const switcher = read('BoxSlotSwitcher');
  assert.match(switcher, /selectSlot\(card\.index\)/);
  for (const name of ['BoxTeamPanel', 'EliteEarningsView', 'WorldBossBoxView', 'WinRateView']) {
    assert.match(read(name), /<BoxSlotSwitcher/);
  }
});
