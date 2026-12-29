import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { copyTeamText } from '../docs/.vitepress/theme/utils/copyTeamText.mjs';

test('copied team text uses the importer delimiter and parenthesized hints', () => {
  const text = copyTeamText('Ch.12 · 关都', [
    { name: '喷火龙', tags: ['Lv.100', 'R2', '闪', '物攻 +20%'] },
    { name: '水箭龟', tags: ['Lv.100'] },
    { name: '妙蛙花' }
  ]);
  const [header, lineup] = text.split('\n');
  assert.equal(header, 'Ch.12 · 关都');
  assert.equal(lineup, '喷火龙 (Lv.100 · R2 · 闪 · 物攻 +20%) / 水箭龟 (Lv.100) / 妙蛙花');
  assert.doesNotMatch(text, /→/);
});

test('copy handlers read props.report instead of template-only report', () => {
  for (const name of ['BlocBoxResult', 'CandyBoxResult', 'EliteBoxResult']) {
    const source = readFileSync(new URL(`../docs/.vitepress/theme/components/${name}.vue`, import.meta.url), 'utf8');
    const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '';
    assert.doesNotMatch(script, /(?<!props\.)\breport\./, name);
  }
});
