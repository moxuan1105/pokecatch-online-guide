import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { nodeSolver, example } from './box-bloc-example.mjs';
import { blocCalendar, nextBlocDay, lootTable, rewards } from '../docs/.vitepress/theme/utils/blocBoxRewards.mjs';
import { requestContext, orderedTeam } from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import { simulateBatch } from '../docs/.vitepress/theme/utils/winRate.mjs';

const solver = nodeSolver();
let server, Target, Result;
before(async () => {
  // Only provide the locale that VitePress normally injects. Render the
  // actual SFCs and real solver reports, including Pokémon slots and moves.
  server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)), configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true }, ssr: { noExternal: ['vitepress'] },
    plugins: [vue(), {
      name: 'bloc-ssr-locale', enforce: 'pre',
      resolveId(id) { if (id === 'vitepress') return '\0bloc-locale'; },
      load(id) {
        if (id === '\0bloc-locale') return "import {inject} from 'vue';export function useData(){return {lang:inject('lang')}}";
      }
    }]
  });
  const load = async name => (await server.ssrLoadModule('/docs/.vitepress/theme/components/' + name + '.vue')).default;
  Target = await load('BlocBoxTarget');
  Result = await load('BlocBoxResult');
});
after(async () => {
  await solver.close();
  await server?.close();
});
const render = (component, props, lang = 'zh-CN') =>
  renderToString(createSSRApp({ render: () => h(component, props) }).provide('lang', { value: lang }));
async function solve(q) {
  const result = await solver.start(q).result;
  assert.equal(result.status, 'complete');
  return result;
}

test('boss selection automatically uses today or the next matching Paris rotation', async () => {
  for (const [date, boss, name] of [['2026-12-20', 317, '周末全色'], ['2026-12-22', 214, '酸']]) {
    const day = blocCalendar(date);
    assert.equal(day.id, boss);
    const html = await render(Target, { day, boss });
    assert.ok(html.includes(name));
    assert.deepEqual(nextBlocDay(date, boss), day);
    assert.doesNotMatch(html, /<input|class="notice mismatch"/);
  }
  const date = '2026-12-26', day = blocCalendar(date);
  assert.equal(day.id, 463);
  const next = nextBlocDay(date, 317);
  const html = await render(Target, { day:next, boss:317 }, 'en-US');
  assert.equal(next.id,317);
  assert.equal(next.date,'2027-01-13');
  assert.ok(html.includes(next.date));
  assert.equal(html.match(/<select/g).length,1);
  assert.doesNotMatch(html, /<input|class="notice mismatch"/);
});

test('render both real reward distributions and ordered teams in both languages', async () => {
  for (const date of ['2026-12-20', '2026-12-22']) {
    const report = await solve(example(date));
    const { team, selected } = report.recommended;
    assert.equal(team.length, 10);
    for (const locale of ['zh-CN', 'en-US']) {
      const html = await render(Result, { report }, locale);
      assert.equal(html.match(/class="ps-avatar-idx"/g).length, 10);
      assert.equal(html.match(/data-flavor="/g).length, 5);
      assert.ok(html.includes(String(selected.blocks)) && html.includes(String(selected.rainbow)));
      assert.ok(html.includes(Number((100 * selected.reach[8]).toFixed(2)) + '%'));
      assert.ok(html.includes(locale === 'en-US' ? 'Party order' : '出战顺序'));
      assert.ok(!html.includes('undefined'));
      if (locale === 'en-US') assert.doesNotMatch(html.replace(/<!--.*?-->/gs, ''), /[\u4e00-\u9fff]/);
    }
    const scope = requestContext({ ...example(date), mode: 'bloc' });
    const order = [...report.recommended.order];
    function measure(order) {
      const row = orderedTeam(scope, { order });
      const batch = simulateBatch({ ...row.condition, team: row.team, seed: selected.first, runs: selected.n });
      return rewards(lootTable(report.target), batch);
    }
    assert.deepEqual(measure(order).counts, selected.counts);
    [order[3], order[9]] = [order[9], order[3]];
    const swap = measure(order);
    assert.notDeepEqual(swap.counts, selected.counts);
  }
});

test('a short roster keeps its actual level, rank, color and taste', async () => {
  const q = example();
  q.box.mons = q.box.mons.slice(0, 2);
  Object.assign(q.box.mons[0], { level: 71, rank: 2, shiny: true, up: { atk: 19 }, h: 'spa' });
  const report = await solve(q);
  const html = await render(Result, { report }, 'en-US');
  assert.ok(report.recommended.team.length <= 2);
  assert.match(html, /under ten/);
  assert.match(html, /Lv.71 · R2/);
  assert.match(html, /Shiny · Dex/);
  assert.match(html, /Spicy 19/);
  assert.match(html, /Dislikes Dry/);
  assert.doesNotMatch(html, /slots 4–10/);
});

test('show accepted edits with real paired gains only', async () => {
  const q = example();
  q.box.mons[7].ban = ['future-sight'];
  const report = await solve(q);
  const p = report.recommended;
  assert.ok(p.selected.blocks > p.baseline.blocks);
  const html = await render(Result, { report }, 'en-US');
  assert.match(html, /Enable Future Sight/);
  assert.match(await render(Result, { report }), /恢复 预知未来/);
  assert.ok(html.includes('+' + Number((p.selected.blocks - p.baseline.blocks).toFixed(4))));
  const unchanged = await solve(example());
  assert.doesNotMatch(await render(Result, { report: unchanged }), /class="edits"/);
});
