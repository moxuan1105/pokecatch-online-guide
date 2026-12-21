import {prepare} from './winRate.mjs';
import {editMoves,moveOptions,partyIssue} from './boxTeam/party.mjs';
import {orderedTeam} from './boxTeam/request.mjs';

export const limits={
  quick:{orders:24,editTeams:6,edits:2,finalists:2},
  standard:{orders:72,editTeams:14,edits:3,finalists:4},
  deep:{orders:180,editTeams:28,edits:5,finalists:6}
};

// Target-specific static matchup. Never share internal options between parties.
function profile(scope,m){
  const row=orderedTeam(scope,{order:[m.key]});
  const model=prepare({...row.condition,team:[m]});
  const {value,out,incoming}=model.pairs[0][0];
  return {m,value,attack:1/out.turns,durability:incoming.turns,speed:model.allies[0].stats.spe,
    main:out.main.move.key,effects:out.effects.map(x=>x.key)};
}

function* smallOrders(pool,prefix=[]){
  for(const p of pool){
    const next=[...prefix,p];
    if(partyIssue('elite',next.map(x=>x.m)))continue;
    yield next;
    yield* smallOrders(pool.filter(o=>o!==p),next);
  }
}

function* expandedOrders(pool){
  const lists=['value','attack','durability','speed'].map(prop=>
    pool.toSorted((a,b)=>b[prop]-a[prop]||b.value-a.value));
  function fill(list,first=[]){
    const team=[...first];
    for(const p of list){
      if(team.length===6)break;
      if(!partyIssue('elite',[...team,p].map(x=>x.m)))team.push(p);
    }
    return team;
  }
  const top=fill(lists[0]);
  yield top;
  // Before spending the search budget on alternates, try each legal size.
  for(let n=top.length-1;n>=1;n--)yield top.slice(0,n);
  for(const list of lists){
    const group=fill(list);
    yield group;
    yield group.toReversed();
  }
  // Rotate leads and also displace strong but mutually exclusive members.
  // The four rankings cover fast attackers, endurance and high damage trades.
  for(let i=0;i<Math.min(pool.length,36);i++){
    for(const [j,list] of lists.entries()){
      const lead=list[i];
      const row=fill(lists[0],[lead]);
      yield row;
      if(i<6){
        yield fill(lists[(j+1)%4],[lead]);
        yield [...row.slice(0,1),...row.slice(1).reverse()];
      }
    }
    if(i<16){
      for(let j=0;j<top.length;j++){
        const seed=top.filter((_,k)=>j!==k);
        const alt=lists[0].slice(6)[i];
        if(alt&&!partyIssue('elite',[...seed,alt].map(x=>x.m)))yield [...seed,alt];
        yield fill(lists[1],seed.slice(0,3));
      }
    }
  }
  // Larger budgets also search two forced positions. The other members
  // come from the whole ranked list, after mutual exclusions.
  for(const a of lists[0].slice(0,12))for(const b of lists[1].slice(0,12)){
    if(partyIssue('elite',[a.m,b.m]))continue;
    for(const list of lists)yield fill(list,[a,b]);
  }
}

// All choices are derived from the current inventory. The iterator yields
// checkpoints for large imports, even when almost all combinations conflict.
export function* candidates(scope,pool,limit){
  const profiles=new Map(),seen=new Set();
  for(const m of pool){
    profiles.set(m.key,profile(scope,m));
    if(profiles.size%32===0)yield null;
  }
  const ranked=[...profiles.values()];
  const stream=pool.length<=4?smallOrders(ranked):expandedOrders(ranked);
  let visits=0;
  for(const team of stream){
    if(++visits%16===0)yield null;
    const order=team.map(p=>p.m.key),key=order.join(',');
    if(seen.has(key))continue;
    seen.add(key);
    yield {order,profiles:team};
    if(seen.size>=limit)break;
  }
}

// Disabling an attack can reduce recoil or favour accuracy. Status effects
// can also waste turns. Fight samples, not this priority, decide acceptance.
export function variations(scope,row,limit){
  const ideas=[];
  for(const p of row.profiles){
    const m=p.m,allowed=new Set(moveOptions(m));
    for(const move of new Set([...m.ban,p.main,...p.effects])){
      if(!allowed.has(move))continue;
      const restore=m.ban.includes(move);
      const change={key:m.key,[restore?'restore':'disable']:[move]};
      const edited=editMoves(m,change);
      if(!edited)continue;
      const delta=profile(scope,edited).value-p.value;
      const priority=restore?2+delta:move===p.main?delta:0.1;
      ideas.push({change,priority});
    }
  }
  return ideas.toSorted((a,b)=>b.priority-a.priority).slice(0,limit).map(x=>x.change);
}

export function opening(scope,row){
  const {condition,team}=orderedTeam(scope,row);
  const model=prepare({...condition,team});
  const rating=model.pairs[0];
  const order=team.map((_,i)=>i);
  if(condition.autoSwitch)order.sort((a,b)=>rating[b].value-rating[a].value);
  return order.map(i=>team[i].key);
}
