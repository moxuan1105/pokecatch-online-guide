import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBox, pickBox } from '../docs/.vitepress/theme/utils/box.mjs';

test('newer game species not in the current data are skipped with a count', () => {
  const box = pickBox({
    mons: [
      { id: 25, level: 100 },
      { id: 92133, level: 60 },
      { id: 143, level: 90 },
      { id: 92196, level: 65 }
    ],
    under: { extra: 0, slots: [{ mons: [] }], best: 10 }
  });
  box.underground.assignments = { road: [2], raid: [], drafts: [[0, 1, 2]] };
  box.factoryIndices = [2];
  const parsed = parseBox(JSON.stringify(box));
  assert.deepEqual(parsed.mons.map((m) => m.id), [25, 143]);
  assert.equal(parsed.skippedUnknown, 2);
  assert.deepEqual(parsed.underground.assignments, { road: [1], raid: [], drafts: [[0, 1]] });
  assert.deepEqual(parsed.factoryIndices, [1]);
  assert.equal(parsed.mons[1].source, 'box');
});

test('implausible species IDs and malformed members still reject the Box', () => {
  const base = pickBox({ mons: [{ id: 25, level: 100 }] });
  for (const id of [0, -1, 999999]) {
    assert.throws(() => parseBox(JSON.stringify({ ...base, mons: [...base.mons, { ...base.mons[0], id }] })), /Invalid Box/);
  }
  assert.throws(() => parseBox(JSON.stringify({ ...base, mons: [{ ...base.mons[0], level: 101 }] })), /Invalid Box/);
  assert.throws(() => parseBox(JSON.stringify({ ...base, mons: [{ ...base.mons[0], ban: ['unknown-move'] }] })), /Invalid Box/);
  assert.throws(() => parseBox(JSON.stringify({ ...base, mons: [{ ...base.mons[0], id: 92133 }] })), /Invalid Box/);
});
