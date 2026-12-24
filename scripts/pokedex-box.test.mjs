import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { compileScript, compileTemplate, parse } from 'vue/compiler-sfc';
import { createSSRApp, shallowRef } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { dexImageState } from '../docs/.vitepress/theme/utils/pokedexBox.mjs';

const display = { caught: [1, 47902, 20101, 70061, 73831, 90025], seen: [2, 479, 47901, 66604, 20127, 90225] };

test('no snapshot and an empty snapshot are distinct, and changing Box never mutates the source', () => {
  const original = structuredClone(display);
  assert.equal(dexImageState(undefined)(1), undefined);
  assert.equal(dexImageState({ caught: [], seen: [] })(1), 'unknown');
  const lookup = dexImageState(display);
  assert.deepEqual([1, 2, 3].map(lookup), ['caught', 'seen', 'unknown']);
  assert.equal(dexImageState({ caught: [], seen: [1] })(1), 'seen');
  assert.equal(lookup(1), 'caught');
  assert.deepEqual(display, original);
});

test('forms credit their base only, with caught taking precedence over seen', () => {
  const state = dexImageState(display);
  assert.deepEqual([479, 47901, 47902, 47903].map(state), ['caught', 'seen', 'caught', 'unknown']);
  assert.deepEqual([666, 66604, 66605].map(state), ['seen', 'seen', 'unknown']);
  assert.deepEqual([201, 20101, 20127, 20102].map(state), ['caught', 'caught', 'seen', 'unknown']);
  const base = dexImageState({ caught: [479, 201, 49317, 64602, 17201], seen: [47901] });
  assert.deepEqual([47901, 20101, 493, 49301, 646, 64601, 172].map(base),
    ['seen', 'unknown', 'caught', 'unknown', 'caught', 'unknown', 'caught']);
});

test('Mega, Primal and seasonal entries keep their exact IDs', () => {
  const state = dexImageState(display);
  assert.deepEqual([6, 70061, 70062, 383, 73831].map(state), ['unknown', 'caught', 'unknown', 'unknown', 'caught']);
  assert.deepEqual([25, 90025, 90225].map(state), ['unknown', 'caught', 'seen']);
});

// Compile the actual views and sprite in memory. Inject the incoming Box ref at
// the shared hook boundary so this test also works before the importer lands.
const dir = new URL('../docs/.vitepress/theme/', import.meta.url);
const files = await readdir(new URL('../docs/public/sprites/pokemon/', import.meta.url));
const result = await build({
  stdin: { contents: "export {default as View} from './components/PokedexView.vue'; export * from './utils/dexProgress'; export {pokedexRegion} from './utils/pageContext';", resolveDir: fileURLToPath(dir) },
  bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env.BASE_URL': '"/guide/"' },
  plugins: [{ name: 'pokedex', setup(builder) {
    builder.onResolve({ filter: /^vue$/ }, () => ({ path: import.meta.resolve('vue'), external: true }));
    builder.onResolve({ filter: /^(vitepress|\.\.\/utils\/(useBox|pokedexSprites\.data))$/ }, ({ path }) => ({ path, namespace: 'stub' }));
    builder.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => {
      if (path.endsWith('.data')) return { contents: 'export const data=' + JSON.stringify(files) };
      if (path.endsWith('useBox')) return { contents: "import {inject} from 'vue'; export const useBox=()=>({box:inject('box')})" };
      return { contents: "import {inject} from 'vue'; export const useData=()=>({lang:{value:inject('lang')}}); export const withBase=p=>'/guide'+p" };
    });
    builder.onLoad({ filter: /\.vue$/ }, async ({ path }) => {
      const { descriptor, errors } = parse(await readFile(path, 'utf8'), { filename: path });
      assert.deepEqual(errors, []);
      const script = compileScript(descriptor, { id: 'test', genDefaultAs: 'component' });
      const template = compileTemplate({ id: 'test', filename: path, source: descriptor.template.content,
        compilerOptions: { bindingMetadata: script.bindings } });
      assert.deepEqual(template.errors, []);
      return { contents: [script.content, template.code, 'component.render = render; export default component;'].join('\n'), loader: 'ts' };
    });
  } }]
});
const page = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
async function render(box, view, lang, query = '') {
  const app = createSSRApp(page.View);
  app.provide('lang', lang);
  app.provide('box', shallowRef(box));
  page.pokedexRegion.value = 'kanto';
  app.mixin({ created() {
    if (this.$.type.__name === 'PokedexView') Object.assign(this.$.setupState, { view, query });
  } });
  return renderToString(app);
}

test('grid, match portraits and cards use the same states while manual progress stays independent', async () => {
  page.importDexProgress('[3]');
  for (const lang of ['zh-CN', 'en-US']) {
    const en = lang === 'en-US';
    for (const view of ['grid', 'cards']) {
      const empty = await render(null, view, lang);
      assert.doesNotMatch(empty, /dex-box-note|data-box-dex/);
      const old = await render({ shinyDex: [1] }, view, lang);
      assert.doesNotMatch(old, /data-box-dex/);
      assert.ok(old.includes(en ? '/guide/en/tools/box' : '/guide/tools/box'));
      const html = await render({ dexDisplay: display }, view, lang);
      assert.ok(html.includes(en ? 'manual marks' : '手动标记'));
      const images = [...html.matchAll(/<img [^>]+>/g)].map(m => m[0]);
      for (const [id, state] of [[1, 'caught'], [2, 'seen'], [3, 'unknown']]) {
        assert.ok(images.some(img => img.includes('/pokemon/' + id + '.png') && img.includes('data-box-dex="' + state + '"')));
      }
      assert.equal(images.length, html.match(/data-box-dex=/g).length);
      assert.match(html, /aria-haspopup="dialog"/);
      if (view === 'grid') {
        assert.match(html, /(?:基础收集|Base collected) 1 \/ 151/);
        assert.match(html, /id="dex-grid-mon-3"[^>]*>[\s\S]*?class="game-dex-mark"[^>]*aria-pressed="true"/);
      } else {
        assert.equal(html.match(/class="dc-caught"/g)?.length, 1);
      }
    }
  }
  const matches = await render({ dexDisplay: display }, 'grid', 'en-US', '#2');
  const jumpList = matches.split('class="game-dex-results"')[1].split('</div>')[0];
  assert.match(jumpList, /<img [^>]*data-box-dex="seen"/);
  assert.equal(page.exportDexProgress(), '[3]');
});
