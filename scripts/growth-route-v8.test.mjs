import test from 'node:test';
import { validateGrowthRouteV8 } from './validate-growth-route-v8.mjs';

test('current-rule growth route solves every clear with legal verified teams', () => {
  const summary = validateGrowthRouteV8();
  if (summary.steps !== 183 || summary.leagues !== 25 || summary.zones !== 158) {
    throw new Error('unexpected growth route v8 summary');
  }
});
