import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateGrowthRouteV8 } from './validate-growth-route-v8.mjs';

test('current-rule growth route solves every clear with legal verified teams', () => {
  const summary = validateGrowthRouteV8();
  if (summary.steps !== 183 || summary.leagues !== 25 || summary.zones !== 158) {
    throw new Error('unexpected growth route v8 summary');
  }
});

test('GrowthRouteV8View is registered in the VitePress theme', () => {
  const theme = readFileSync(new URL('../docs/.vitepress/theme/index.ts', import.meta.url), 'utf8');
  assert.match(theme, /app\.component\('GrowthRouteV8View'/);
});
