import {boxKey,parseBox} from './box.mjs';
import {version,requestContext} from './boxTeam/request.mjs';
import {loanContext,prefixScope,dispatchPool,dispatchDetails,dispatchTeam,loanOf,guestValue} from './undergroundBoxLoans.mjs';
import {createScheduler} from './boxTeam/scheduler.mjs';
import {budgets,ranges,summarize} from './boxTeam/statistics.mjs';
import {simulateBatch} from './winRate.mjs';
import {themes,initialState,planDay,planWaves,waveContext,checkDay,comparePlans} from './undergroundBoxDay.mjs';
import {shortlistRosters} from './undergroundBoxRosters.mjs';
import {lootModel,lootVersion} from './undergroundBoxLoot.mjs';
import {candidateRows,moveTrials,searchLimits} from './undergroundBoxCandidates.mjs';
import {tierBonus,compareBorrow,defaultLoanPool,difference} from './undergroundBoxBorrow.mjs';

const rules=version+'/under-7/'+lootVersion;
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const identity=t=>JSON.stringify([t.theme,t.fromFloor,t.order]);
const candidate=({theme,fromFloor,order,changes=[]})=>({theme,fromFloor,order,changes});
const fail=(status,reason,more)=>({status,reason,...more});
const cancelled=()=>fail('cancelled','CANCELLED');
const record=(m,k,x,capacity)=>{
  if(m.size>=capacity)m.delete(m.keys().next().value);
  m.set(k,x);
};
function validBudget(q,seeds,window,gain){
  return Object.hasOwn(budgets,q)&&[seeds?.screen,seeds?.verify].every(n=>
    Number.isInteger(n)&&n>0&&n<=2147483647-9999)&&
    (seeds.screen+100<=seeds.verify||seeds.verify+10000<=seeds.screen)&&
    Number.isFinite(window)&&window>0&&window<=1440&&Number.isFinite(gain)&&gain>=0;
}

// Expected value integrates over all cleared-floor outcomes. A change must
// pass both panels and exceed a conservative two-standard-error margin.
// Pairing shares seeds; B1 histograms do not include the paired covariance.
function standardError(value,start,stats){
  let s=0;
  const mean=value(start,stats).eq;
  for(const [f,n] of Object.entries(stats.counts)){
    const eq=value(start,{counts:{[f]:1},n:1}).eq;
    s+=n*(eq-mean)**2;
  }
  return Math.sqrt(s/(stats.n*(stats.n-1)));
}
export function checkedRow(row,p,value,minGain){
  const start=row.fromFloor,base=value(start,p.baseline);
  const adjusted=p.adjusted?value(start,p.adjusted):null;
  const gain=adjusted?adjusted.eq-base.eq:0;
  const margin=adjusted?2*(standardError(value,start,p.baseline)+standardError(value,start,p.adjusted)):0;
  const screenGain=adjusted?value(start,p.screen.adjusted).eq-value(start,p.screen.baseline).eq:0;
  const use=gain>Math.max(margin,minGain)&&screenGain>0;
  const chosen=use?p.adjusted:p.baseline;
  return {...candidate(row),packed:row.packed,...(use?adjusted:base),changes:use?p.proposed:[],
    measuredGain:gain,acceptedGain:use?gain:0,proposed:p.proposed,margin,screenGain,
    baseline:base,adjusted,baseMean:p.baseline.mean,baseExits:p.baseline.exits,
    trials:chosen.n,exits:chosen.exits,meanFloor:chosen.mean};
}
function group(rows){
  const map=new Map();
  for(const row of rows){
    if(!map.has(row.theme))map.set(row.theme,[]);
    map.get(row.theme).push(row);
  }
  return map;
}
function solve(initial,rows,options){
  const map=group(rows);
  const plan=options.fixed?planWaves:planDay;
  const a=plan(initial,map,options);
  const b=plan(initial,map,{...options,easy:true});
  return {income:comparePlans(a,b,false)<=0?a:b,easy:comparePlans(a,b,true)<=0?a:b};
}
const selectedRows=plans=>[...new Map([plans.income,plans.easy].flatMap(plan=>plan.trips)
  .filter(t=>!t.protected).map(t=>[identity(t),t])).values()];

export function createUndergroundSolver({workerFactory,events=globalThis.window,loanPool=defaultLoanPool}={}){
  const scheduler=createScheduler({workerFactory,events:null});
  let active,snapshot,disposed=false,serial=0;
  const cache=new Map(),reports=new Map();
  function cancel(){
    if(active){active.cancelled=true;active=null;}
    scheduler.cancel();
  }
  function clear(){
    cancel();scheduler.clear();cache.clear();reports.clear();snapshot=undefined;
  }
  const storage=e=>{if(e.key===boxKey||e.key===null)clear();};
  events?.addEventListener('storage',storage);
  events?.addEventListener(boxKey,clear);
  events?.addEventListener('pagehide',cancel);
  function dispose(){
    disposed=true;clear();scheduler.dispose();
    events?.removeEventListener('storage',storage);
    events?.removeEventListener(boxKey,clear);
    events?.removeEventListener('pagehide',cancel);
  }
  function start(input,progress=()=>{}){
    if(disposed)throw Error('Solver disposed');
    cancel();
    const job=active={id:++serial,cancelled:false};
    const result=run(structuredClone(input),progress,job).then(r=>job.cancelled?cancelled():r)
      .finally(()=>{if(active===job)active=null;});
    return {jobId:job.id,result,cancel:()=>{if(active===job)cancel();}};
  }
  async function run(input,progress,job){
    const tier=input.context?.borrowTier;
    if(tier!==undefined){
      if(!Number.isInteger(tier)||tier<0||tier>=tierBonus.length||input.loans!==undefined||input.context.useLoans===false)
        return fail('invalid','INVALID_CONTEXT');
      delete input.context.borrowTier;
    }
    const {revision=0,quality='quick',seeds={screen:13001,verify:23001},minGain=0,
      windowMinutes=1440,themeSeed=7027,profile={},resume=input.context?.undergroundResume}=input;
    if(!input.box){cache.clear();reports.clear();scheduler.clear();snapshot=undefined;return fail('error','NO_BOX');}
    const cap=input.budget?.maxCandidates;
    if(!validBudget(quality,seeds,windowMinutes,minGain)||!Number.isSafeInteger(themeSeed)||
      (cap!==undefined&&(!Number.isSafeInteger(cap)||cap<0)))
      return fail('invalid','INVALID_BUDGET');
    if(!profile||Object.entries(profile).some(([k,v])=>!['plate','geo4','fossil','stone','stone2','evo','sinnoh'].includes(k)||
      typeof v!=='boolean'))return fail('invalid','INVALID_PROFILE');
    let box,scope,initial,day;
    try{
      if(input.box.format===undefined&&input.box.mons?.some(m=>m.source!==undefined))
        return fail('invalid','INVALID_BOX');
      box=parseBox(JSON.stringify(input.box));
      // The native expedition sandbox omits the setting. Do not edit the import.
      scope=requestContext({...input,revision,box:{...box,autoSwitch:true},mode:'underground'});
      if(scope.status!=='ready')return fail(scope.status,scope.reason??'MISSING_CONTEXT',{missing:scope.missing});
      const visible=scope.target.themes;
      scope={...scope,target:{...scope.target,themes}};
      day=loanContext(scope,input.context);
      initial=initialState(scope,visible,themeSeed,resume);
    }catch(error){
      if(error instanceof RangeError)return fail('invalid',error.message==='Invalid Box file'?'INVALID_BOX':error.message);
      throw error;
    }
    if(initial.now>windowMinutes||initial.trips.some(t=>t.end>windowMinutes))return fail('invalid','INVALID_WINDOW');
    const stamp=JSON.stringify([rules,revision,box,scope.loans,day]);
    if(stamp!==snapshot){cache.clear();reports.clear();scheduler.clear();snapshot=stamp;}
    const baseKey=JSON.stringify([quality,seeds,themeSeed,input.target,input.context,input.night,profile,minGain,windowMinutes,resume,cap]);
    const cached=key=>{
      const saved=structuredClone(reports.get(key));
      return {...saved,cached:true,computed:0,reused:saved.computed+saved.reused};
    };
    const solveOne=(scope,hypothesis)=>schedule({input,progress,job,scope,initial,day,box,revision,quality,seeds,
      minGain,windowMinutes,themeSeed,profile,cap,hypothesis});
    if(tier===undefined&&reports.has(baseKey))return cached(baseKey);
    const templates=tier===undefined?null:loanPool();
    if(job.cancelled)return cancelled();
    const tierKey=templates&&JSON.stringify(['borrow-1',rules,tier,baseKey,templates]);
    if(tierKey&&reports.has(tierKey))return cached(tierKey);
    const base=reports.has(baseKey)?cached(baseKey):await solveOne(scope);
    if(job.cancelled)return cancelled();
    if(base.income&&!base.cached)record(reports,baseKey,structuredClone(base),8);
    if(tier===undefined||(!base.income&&!['impossible','not-found'].includes(base.status)))return base;
    const result=await compareBorrow({scope,initial,context:input.context,templates,tier,quality,baseline:base,
      solve:solveOne,progress,job});
    if(job.cancelled)return cancelled();
    if(result.income)record(reports,tierKey,structuredClone(result),8);
    return result;
  }
  async function schedule({input,progress,job,scope,initial,day,box,revision,quality,seeds,
    minGain,windowMinutes,themeSeed,profile,cap,hypothesis}){
    const {available,borrowing,pool}=dispatchPool(scope,initial,day);
    if(!pool.possible)return fail('impossible','NO_LEGAL_TEAM',{pool,borrowing});
    if(cap===0)return fail('not-found','BUDGET_EXHAUSTED',{pool,checked:0});
    const left=pool.tripUpperBound-initial.trips.length;
    const active=initial.bays.filter(b=>b.job!=null).length;
    const fixed=initial.bays.length>=3&&initial.bays.every(b=>!b.conditional)&&
      (!active||initial.trips.every(t=>t.wave===0&&t.claim>initial.now));
    if(initial.bays.length>=3&&!fixed)return fail('pending','WAIT_FOR_WAVE_OR_CAVES');
    const waves=fixed?waveContext(initial):null;
    const options={limit:pool.tripUpperBound,width:searchLimits[quality].width,window:windowMinutes,seed:themeSeed,fixed,waves};
    const value=lootModel(profile);
    const topics=left===1&&initial.bays.length===1&&initial.bays[0].job==null?[initial.bays[0].theme]:themes;
    const draft=left>0?candidateRows(available,left,scope.target.starts,topics,quality):{rows:[],coverage:{}};
    if(draft.provedEmpty&&!initial.trips.length)return fail('impossible','NO_LEGAL_TEAM',{pool,coverage:draft.coverage});
    let computed=0,reused=0,lastYield=performance.now();
    const parts=ranges(quality,'screen',seeds),verify=ranges(quality,'verify',seeds);
    async function sample(row,blocks){
      const r=dispatchTeam(scope,row);
      if(r.status!=='ready')return null;
      const q={...r.condition,team:r.team,autoSwitch:true};
      const guest=hypothesis&&loanOf(scope,row);
      const prefix=JSON.stringify([q.target,q.fromFloor,q.night,r.order,r.changes,guest]);
      const batches=[];
      for(const part of blocks){
        if(job.cancelled)return null;
        const k=prefix+'/'+part.seed+'/'+part.runs;
        if(cache.has(k))reused+=part.runs;
        else{
          const data=simulateBatch({...q,...part});
          record(cache,k,data,8192);
          computed+=data.n;
        }
        batches.push(cache.get(k));
        if(performance.now()-lastYield>=24){
          progress({phase:'shortlist',computed,reused,jobId:job.id});
          await tick();lastYield=performance.now();
        }
      }
      return summarize(q,batches);
    }
    async function screen(row){
      const stats=await sample(row,parts);
      return stats&&guestValue(value,loanOf(scope,row),hypothesis)(row.fromFloor,stats);
    }
    const rows=[];
    for(const row of draft.rows){
      if(rows.length===cap)break;
      const result=await screen(row);
      if(job.cancelled)return cancelled();
      if(result)rows.push({...row,...result,changes:[]});
    }
    progress({phase:'plan',rows:rows.length,computed,reused,jobId:job.id});
    await tick();
    if(job.cancelled)return cancelled();
    const shortlist=waves&&left>0?shortlistRosters(rows.filter(t=>t.minutes+waves.first.now<=windowMinutes),
      waves.profiles(left),left,options.width*200,quality==='deep'):null;
    // Incomplete inventories or restricted budgets may have no full packing.
    const preliminary=shortlist?.finalists.length?null:solve(initial,rows,options);
    let finalists=preliminary?selectedRows(preliminary):shortlist.finalists;
    const candidates=[];
    // A capped roster search can miss a feasible day even with a complete
    // disjoint packing in the screen. Verify that packing as a fallback too.
    if(waves&&preliminary&&preliminary.income.count<options.limit&&draft.coverage.packed>=left){
      const backup=solve(initial,rows.filter(t=>t.packed),options);
      if(backup.income.count>preliminary.income.count)finalists=selectedRows(backup);
    }
    const screening=preliminary?.income??shortlist;
    if(!finalists.length&&!initial.trips.length)
      return fail('not-found','BUDGET_EXHAUSTED',{pool,coverage:draft.coverage,computed,reused});
    let edits=0;
    for(const row of finalists){
      const original=candidate(row);
      const team=dispatchTeam(scope,original).baseline;
      let best=row.eq,chosen=original;
      for(const change of moveTrials(team,searchLimits[quality].edits)){
        const edited={...original,changes:[change]};
        const val=await screen(edited);
        if(job.cancelled)return cancelled();
        if(!val)continue;
        edits++;
        if(val.eq>best+minGain){best=val.eq;chosen=edited;}
      }
      candidates.push(chosen);
    }
    const verified=[],owned=[],ownRows=[];
    for(const [i,t] of candidates.entries()){
      const loan=loanOf(scope,t);
      if(!loan){owned.push(t);ownRows.push(finalists[i]);continue;}
      // Reuse the resolved loan scope and paired blocks for guest teams.
      const pair={proposed:t.changes,screen:{}};
      for(const phase of ['screen','verify'])for(const kind of t.changes.length?['baseline','adjusted']:['baseline']){
        const stats=await sample(kind==='baseline'?{...t,changes:[]}:t,phase==='screen'?parts:verify);
        if(job.cancelled)return cancelled();
        (phase==='screen'?pair.screen:pair)[kind]=stats;
      }
      verified.push(checkedRow(finalists[i],pair,guestValue(value,loan,hypothesis),minGain));
    }
    if(owned.length){
      // Use B1's cancellable worker, paired blocks and cache. It exposes
      // floor histograms only; recompute loot and edit acceptance locally.
      const report=await scheduler.start({box:{...box,autoSwitch:true},mode:'underground',
        revision,target:scope.target,context:input.context,night:scope.night,quality,seeds,candidates:owned},
        p=>progress({...p,jobId:job.id})).result;
      if(job.cancelled||report.status==='cancelled')return cancelled();
      if(report.status!=='complete')return fail(report.status,report.reason);
      if(report.rejected.length)throw Error('FINALIST_REJECTED');
      computed+=report.computed??0;
      reused+=report.reused??0;
      verified.push(...report.plans.map((plan,i)=>checkedRow(ownRows[i],plan,value,minGain)));
    }
    if(verified.length){
      // Keep the original as an alternative when a better-yielding edit
      // would occupy the slot longer and could crowd out another trip.
      for(const t of verified.slice())if(t.changes.length&&t.minutes>t.baseline.minutes){
        verified.push({...t,...t.baseline,changes:[],acceptedGain:0,meanFloor:t.baseMean,exits:t.baseExits});
      }
    }
    const plans=solve(initial,verified,options);
    const details={...input.context,now:initial.now};
    const a=dispatchDetails(scope,plans.income,details,hypothesis),b=dispatchDetails(scope,plans.easy,details,hypothesis);
    const income=comparePlans(a,b,false)<=0?a:b,easy=comparePlans(a,b,true)<=0?a:b;
    const recorded=prefixScope(scope,initial.trips);
    for(const plan of [income,easy]){
      const issue=checkDay(recorded,plan.trips);
      if(issue)throw Error(issue);
    }
    if(!income.count)return fail('not-found','BUDGET_EXHAUSTED',{pool,coverage:draft.coverage,computed,reused});
    const full=income.count===scope.target.maxTrips;
    const reason=full?null:income.count<pool.tripUpperBound?'BUDGET_EXHAUSTED':'INSUFFICIENT_STOCK';
    const output={status:full?'complete':'partial',reason,pool,revision,quality,seeds,themeSeed,
      windowMinutes,profile,rules,borrowing,autoSwitch:{imported:box.autoSwitch,effective:true},
      conditional:income.conditional||easy.conditional,lootVerified:false,settlementVerified:true,timeEstimated:true,
      forecast:fixed?'fixed-waves':'conditional-template',score:'shards-plus-geode-equivalent',
      coverage:{...draft.coverage,screened:rows.length,edits,finalists:finalists.length,
        screenPerTeam:budgets[quality].screen,verifyPerTeam:budgets[quality].verify,
        width:options.width,expanded:screening.expanded,pruned:screening.pruned,
        limited:!!(screening.limited||income.limited||easy.limited)},
      missingTrips:scope.target.maxTrips-income.count,computed,reused,cached:false,income,easy,
      difference:difference(income,easy)};
    return output;
  }
  return {start,cancel,clear,dispose};
}
