import test from 'node:test';
import assert from 'node:assert/strict';
import {pickBox} from '../docs/.vitepress/theme/utils/box.mjs';
import {eliteScope} from '../docs/.vitepress/theme/utils/eliteBoxGate.mjs';
import {guestAccess,guestIds} from '../docs/.vitepress/theme/utils/eliteBoxGuest.mjs';
import {inspectTeam,requestContext} from '../docs/.vitepress/theme/utils/boxTeam/request.mjs';
import {openRequest,recommendationReport} from '../docs/.vitepress/theme/utils/boxTeam/openMoves.mjs';
import {boxSimulation} from '../docs/.vitepress/theme/utils/boxTeam/simulationLink.mjs';
import {teamSimulation} from '../docs/.vitepress/theme/utils/teamSimulation.mjs';
import {statsOf} from '../docs/.vitepress/theme/utils/winStats.mjs';
import {prepare,simulateBatch} from '../docs/.vitepress/theme/utils/winRate.mjs';
import {nodeSolver} from './box-elite-example.mjs';
import dex from '../docs/.vitepress/data/pokemon-index.json' with {type:'json'};

const settings={rank:5,bonus:14,taste:true};
const chapter={id:70181,tier:0,encounter:'chapterRaid',shinyFoe:false};
const request=(target=chapter)=>({revision:42,mode:'elite',target,night:false,
  seeds:{pilot:231201000,screen:231202000,verify:231203000},quality:'quick',
  context:{simulation:true,linkTo:null,eliteGuest:{...settings}},
  box:pickBox({mons:[{id:145,level:50,uid:'busy',ban:['thunder-shock']}],
    under:{slots:[{mons:[{id:25,level:50}]}]},pension:{mons:[{mon:{id:12,level:50}}]},
    candy:{run:{mons:[{src:'busy'}]}}})});
const capture=(id,encounter)=>({id,tier:0,encounter});

test('gate follows the current ladder, not old reward history or the roaming species',()=>{
  const box=pickBox({mons:[145,245,150,64901].map(id=>({id,level:100})),
    elite:{145:{t:5},245:{r:{t:1},got:{2:'gem'}},71501:{t:5,mc:{caught:true}}},eliteLeague:{kanto:{t:5}}});
  const gate=target=>guestAccess(box,target,null);
  assert.equal(gate({id:145,tier:5}),'replay');
  const legacy={...box,eliteProgress:undefined},v={id:145,tier:5};
  assert.equal(guestAccess(legacy,v,null),'confirm');
  assert.equal(guestAccess(legacy,v,null,5),'replay');
  assert.equal(guestAccess(legacy,v,null,4),'');
  assert.equal(guestAccess(box,v,null,4),'replay');
  assert.equal(gate({id:71501,tier:5}),'cleared');
  assert.equal(gate({id:'kanto',tier:5,encounter:'league'}),'cleared');
  assert.equal(gate({id:245,tier:1}),'cleared');
  assert.equal(gate({id:245,tier:3}),'previous');
  assert.equal(gate({id:245,tier:2}),'');
  assert.equal(gate(capture(245,'roam')),'roam');
  assert.equal(gate(capture(245,'chroma')),'previous');
  assert.equal(gate(capture(145,'chroma')),'');
  assert.equal(gate(capture(71501,'chroma')),'');
  assert.equal(gate(capture(71501,'mega')),'cleared');
  assert.equal(gate(capture(64901,'chroma')),'genesect');
  box.shinyDex.push(649);
  assert.equal(gate(capture(64901,'chroma')),'');
  assert.equal(gate(chapter),'');
  assert.equal(guestAccess(box,chapter,'kanto'),'');
  box.eliteProgress.access={regions:['johto'],forms:true,underground:true};
  assert.equal(gate(chapter),'region');
  assert.equal(guestAccess(box,{id:245,tier:2},'johto'),'region');
  assert.equal(guestAccess(box,{id:245,tier:2},null),'');
});

test('only generated eligible cards can occupy one slot, with no inventory or loan settings crossover',()=>{
  const q=request(),old=structuredClone(q.box);
  const scope=requestContext(q),card=id=>scope.loans.find(m=>m.id===id);
  assert.equal(scope.loans.length,guestIds.length);
  assert(scope.loans.every(m=>!dex[m.id].legendary&&!dex[m.id].mythical&&m.id!==73761&&!m.ban.length));
  assert.equal(scope.stock.members.length,3);
  assert.equal(scope.stock.byKey.has(card(214).key),false);
  assert.equal(statsOf(card(214),5).atk,701);
  assert.equal(card(214).shinyBonus,14);
  assert.equal(inspectTeam({...q,order:[card(214).key,card(212).key]}).reason,'LOAN_LIMIT');
  assert.equal(inspectTeam({...q,order:['42:0','loan:42:elite:150']}).reason,'UNKNOWN_MEMBER');
  assert.equal(inspectTeam({...q,order:['42:0',card(214).key],bans:[[],['megahorn']]}).reason,'LOAN_MOVES_LOCKED');
  assert.equal(inspectTeam({...q,order:[card(214).key],changes:[{key:card(214).key,disable:['megahorn']}]}).reason,'LOAN_MOVES_LOCKED');
  assert.equal(inspectTeam({...q,order:['42:0','42:1','42:2',card(214).key]}).status,'ready');
  for(const bonus of [0,6,20,'normal']){
    q.context.eliteGuest.bonus=bonus;
    const m=requestContext(q).loans.find(m=>m.id===214);
    assert.equal(m.shinyBonus,bonus==='normal'?0:bonus);assert.equal(m.shiny,bonus!=='normal');
  }
  q.context.eliteGuest.bonus=9;
  assert.equal(requestContext(q).reason,'INVALID_CONTEXT');
  delete q.context.eliteGuest;
  assert.equal(inspectTeam({...q,loans:[card(214)],order:[card(214).key]}).reason,'UNKNOWN_MEMBER');
  assert.deepEqual(q.box,old);
});

test('shared Mega quota, ordinary colors, Elite family, no roaming guest and card-region checks',()=>{
  const q=request();
  q.box=pickBox({mons:[72481,214,145].map(id=>({id,level:50}))});
  const result=(i,id)=>inspectTeam({...q,order:['42:'+i,'loan:42:elite:'+id]});
  assert.equal(result(0,72141).reason,'MEGA_LIMIT');
  assert.equal(result(1,214).status,'ready');
  q.target={id:145,tier:1};
  assert.equal(result(1,214).reason,'DUPLICATE_FAMILY');
  q.target=capture(245,'roam');
  assert.equal(result(1,214).reason,'UNKNOWN_MEMBER');
  q.target=chapter;
  q.box.eliteProgress={zones:{},leagues:{},access:{regions:['kanto'],underground:true,forms:true}};
  assert.equal(result(1,214).reason,'UNKNOWN_MEMBER');
  assert.equal(result(1,149).status,'ready');
  assert.equal(eliteScope({...q,target:capture(491,'zone')}).request.night,true);
});

test('two independent shortlists retain owned strength, compare on matched seeds and transfer final settings',async t=>{
  const s=nodeSolver();t.after(()=>s.close());
  const solve=async q=>recommendationReport(q,await s.start(openRequest(q)).result);
  const q=request(),original=structuredClone(q);
  const own=structuredClone(q);delete own.context.eliteGuest;
  const base=await solve(own),withGuest=await solve(q);
  assert.equal(base.guest,undefined);
  assert.equal(withGuest.guest.used,true);
  // nearBest is relative to the best of both groups.
  const owned=r=>r.plans.filter(p=>!p.loan).map(({nearBest,...p})=>p);
  assert.deepEqual(owned(withGuest),owned(base));
  assert.equal(withGuest.coverage.inventory,3);assert(withGuest.coverage.guestOrders<=24);
  const plan=withGuest.plans[0];
  assert(plan.selected.wins>base.plans[0].selected.wins);
  assert.deepEqual(plan.bans[plan.order.indexOf(plan.loan.key)],[]);
  for(const p of withGuest.plans){
    const {request:sent}=teamSimulation({version:1,request:boxSimulation(q,p)});
    assert.deepEqual(sent.team.map(m=>m.ban),p.bans);
    assert(!JSON.stringify(sent).includes('loan:'));
    assert.equal(sent.seed,q.seeds.verify);
    assert.equal(simulateBatch(sent).wins,p.selected.wins);
    if(p.loan){
      const i=p.order.indexOf(p.loan.key),m=sent.team[i];
      assert.equal(m.shinyBonus,14);
      assert.deepEqual(m.up,p.loan.up);
      assert.deepEqual(prepare(sent).allies[i].stats,prepare(boxSimulation(q,p)).allies[i].stats);
    }
  }
  const again=await solve(q);
  assert(again.verification.cached);
  q.context.eliteGuest={rank:0,bonus:'normal',taste:false};
  const changed=await solve(q);
  assert(!changed.verification.cached);
  assert(changed.plans.filter(p=>p.loan).every(p=>!p.loan.shiny&&p.loan.rank===0&&!p.loan.h));
  assert.deepEqual(q.box,original.box);
});

test('no gain and unavailable modes fall back to owned, cancellation never promotes a partial team',async t=>{
  const solver=nodeSolver();t.after(()=>solver.close());
  const q=request({id:145,tier:1});
  const run=()=>solver.start(openRequest(q));
  const tie=await run().result;
  assert.equal(tie.plans[0].selected.wins,0);
  assert(!tie.plans[0].loan);assert.equal(tie.guest.used,false);
  q.target=capture(245,'roam');
  const barred=await run().result;
  assert.equal(barred.guest.reason,'roam');assert.equal(barred.coverage.guestOrders,0);
  q.target={id:145,tier:5};
  q.context.eliteBest=5;
  const replay=await run().result;
  assert.equal(replay.guest.reason,'replay');assert(replay.plans.every(p=>!p.loan));
  q.target=chapter;q.quality='deep';
  const pending=run();pending.cancel();assert.equal((await pending.result).status,'cancelled');
});
