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

test('today requires confirmation, occupation even without identified slots prevents entry',async()=>{
  const q=example();
  let changed;
  const onChange=value=>{changed=value;};
  const today=await render(Settings,{box:q.box,onChange});
  assert.equal(changed.target,null);
  assert.equal(changed.context.unlocked,null);
  assert.match(today,/今日挑战/);
  assert.match(today,/data-candy="entry"/);
  const busy=await render(Settings,{box:{...q.box,factoryIndices:[]},onChange},'en-US');
  assert.equal(changed.context.factoryRunning,true);
  assert.equal(changed.target,null);
  assert.match(busy,/run is in progress/);
  assert.doesNotMatch(busy,/data-candy="entry"/);
});

test('a remounted Box keeps the plan but requires fresh entry confirmation',async()=>{
  const selection={date:'2026-12-25',today:'2026-12-21',theme:'water',night:true};
  let change,restored;
  const renderWith=data=>render(Settings,{box:example().box,selection:data,
    onChange:v=>{change=v;},onSelection:v=>{restored=v;}});
  await renderWith(selection);
  assert.equal(restored.theme,'water');
  assert.equal(restored.date,selection.date);
  assert.equal(change.night,true);
  assert.equal(change.context.unlocked,null);
  assert.equal(change.target,null);
  await renderWith({...selection,today:'2000-01-01',date:'2000-01-01'});
  assert.equal(restored.date,restored.today);
  assert.equal(restored.theme,'');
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
