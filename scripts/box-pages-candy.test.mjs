import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import vue from '@vitejs/plugin-vue';
import {createSSRApp,h} from 'vue';
import {renderToString} from 'vue/server-renderer';
import {example,nodeSolver} from './box-factory-example.mjs';
import {moveOptions} from '../docs/.vitepress/theme/utils/boxTeam/party.mjs';
import {simulateBatch} from '../docs/.vitepress/theme/utils/winRate.mjs';
import {summarize} from '../docs/.vitepress/theme/utils/boxTeam/statistics.mjs';
import db from '../docs/.vitepress/data/win-rules.json' with {type:'json'};
import guide from '../docs/.vitepress/data/candy-guide.json' with {type:'json'};

let server,Report,Settings;
const solver=nodeSolver();
before(async()=>{
  // Only the document locale comes from the test harness. Pass complete
  // production Box results directly into the real Vue components.
  server=await createServer({
    root:fileURLToPath(new URL('..',import.meta.url)),
    configFile:false,ssr:{noExternal:['vitepress']},server:{middlewareMode:true,hmr:false,watch:null},
    optimizeDeps:{noDiscovery:true},plugins:[vue(),{
      name:'factory-locale', enforce:'pre',
      resolveId(id){if(id==='vitepress')return '\0factory-locale';},
      load(id){if(id==='\0factory-locale')return "import {inject} from 'vue';export function useData(){return inject('page')}";}
    }]
  });
  const load=async name=>(await server.ssrLoadModule('/docs/.vitepress/theme/components/'+name+'.vue')).default;
  Report=await load('CandyBoxResult');
  Settings=await load('CandyBoxSettings');
});
after(async()=>{await solver.close();await server?.close();});
async function render(component,props,lang='zh-CN'){
  const app=createSSRApp({render:()=>h(component,props)});
  app.provide('page',{lang:{value:lang}});
  return (await renderToString(app)).replace(/<!--.*?-->/g,'').replace(/ data-v-[a-f0-9]+/g,'').replace(/\s+/g,' ');
}

test('only the theme needs input, including for a new run after an active one',async()=>{
  const q=example();
  for(const box of [q.box,{...q.box,factoryIndices:[]}]){
    let change;
    const onChange=value=>{change=value;};
    const html=await render(Settings,{box,onChange});
    assert.equal(change.target,null);
    assert.equal(change.context.simulation,true);
    assert.match(html,/data-candy="type"/);
    assert.doesNotMatch(html,/data-candy="(entry|time|date|assume)"|<input/);
    const busy=await render(Settings,{box,selection:{theme:'water'},onChange},'en-US');
    assert.equal(change.target.type,'water');
    assert.equal(change.target.fromFloor,1);
    assert.match(change.target.date,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(typeof change.night,'boolean');
    assert.equal(change.context.snapshot,'new-day');
    assert.equal(change.context.factoryRunning,false);
    if(box.factoryIndices)assert.match(busy,/current run ends/);
  }
});

test('the theme survives remount while the date is automatic',async()=>{
  let change,restored;
  await render(Settings,{box:example().box,selection:{theme:'water',date:'2000-01-01'},
    onChange:v=>{change=v;},onSelection:v=>{restored=v;}});
  assert.deepEqual(restored,{theme:'water'});
  assert.equal(change.target.type,restored.theme);
  assert.notEqual(change.target.date,'2000-01-01');
});

test('both water dates and switches use the selected payout and both opening formations',async()=>{
  for(const date of ['2026-12-25','2027-02-17'])for(const auto of [true,false]){
    const q=example(date,auto);
    const {r0,r5}=guide.types.find(x=>x.type==='water');
    assert([r0,r5].every(x=>x.ids.some(id=>!q.box.mons.some(m=>m.id===id))));
    const report=await solver.start(q).result;
    assert.equal(report.status,'complete');
    const {team,selected,condition}=report.recommendation;
    const zh=await render(Report,{report}),en=await render(Report,{report},'en-US');
    assert.match(zh,/本次搜索推荐/);
    assert(en.includes('Water · '+date));
    assert(en.includes(auto?'Auto-switch on':'Auto-switch off'));
    assert(en.includes('Singles')&&en.includes('Doubles'));
    assert.equal((en.match(/class="ps-avatar-idx"/g)??[]).length,team.length);
    for(const k of ['rare','xl','big'])assert(zh.includes('data-reward="'+k+'">'+selected[k]+'<'));
    for(const f of [48,49,50]){
      assert(zh.includes('data-floor="'+f+'"'));
      assert(en.includes(selected.reach[f].count+' / '+selected.n));
    }
    assert.equal(selected.outcomes.reduce((n,r)=>n+r.count,0),selected.n);
    if(auto&&date==='2026-12-25'){
      for(const toFloor of [48,49,50]){
        const batch=simulateBatch({...condition,team,toFloor,runs:1,seed:23001});
        const s=summarize(condition,[batch]);
        assert.deepEqual([s.mean,s.rare,s.xl,s.big],toFloor<50?[toFloor,15,51,17]:[50,20,51,22]);
      }
    }
  }
});

test('partial team, translated move, measured change and no fabricated reserves',async()=>{
  const q=example();
  q.box.mons=[q.box.mons[1]];
  const mon=q.box.mons[0];
  mon.ban=moveOptions(mon).filter(k=>db.moves[k].type==='grass');
  const report=await solver.start(q).result;
  assert.equal(report.status,'complete');
  const p=report.recommendation;
  assert.deepEqual(p.changes,[{key:'11:0',restore:['leaf-storm']}]);
  const zh=await render(Report,{report}),en=await render(Report,{report},'en-US');
  assert.match(zh,/恢复 飞叶风暴/);
  assert.match(en,/Enable Leaf Storm/);
  assert.match(en,/1\/6/);
  assert.equal((en.match(/<td>—<\/td>/g)??[]).length,2);
  assert(en.includes('+'+p.delta.xl));
  assert(!en.includes('undefined'));
});
