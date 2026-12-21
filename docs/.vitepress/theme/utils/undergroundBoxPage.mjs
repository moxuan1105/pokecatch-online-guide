import targets from '../../data/win-targets.json' with {type:'json'};
import {tripLimit} from './boxTeam/request.mjs';

export const starts=targets.underground.starts;
const known=new Set(targets.underground.themes.map(row=>row.key));
export function freshDay(box){
  const ug=box.underground;
  return {slots:ug?.slots??0,highest:ug?Math.max(1,ug.best):0,themes:['','','',''],
    unlocked:false,link:box.linkTo===undefined?'':box.linkTo==='sinnoh'?'sinnoh':'other',
    returned:false,released:false,night:false,resume:null};
}

export function conditions(form,box){
  const {slots,highest,link,night,resume}=form;
  const visible=form.themes.slice(0,slots);
  const duplicate=visible.some((v,i)=>v&&visible.indexOf(v)!==i);
  const levels=starts.filter(x=>x<=highest);
  const maxTrips=tripLimit(slots);
  const mismatch=!!box.underground&&slots!==box.underground.extra+1;
  const ready=slots&&levels.length&&link&&form.unlocked&&!duplicate&&!mismatch&&visible.every(v=>known.has(v));
  const context={unlocked:form.unlocked,snapshot:'new-day',returnedBeforeStart:form.returned,
    ...(box.linkTo===undefined&&link?{linkTo:link==='sinnoh'?'sinnoh':null}:{}),
    ...(form.released?{factoryRunning:false}:{}),...(resume?{undergroundResume:resume}:{})};
  return {target:ready?{slots,maxTrips,starts:levels,themes:visible}:null,
    context,night,levels,maxTrips,duplicate,mismatch};
}

// A forecast can include an unoccupied bay used later. Only a matching,
// immediate departure may be carried over into the committed prefix.
export function sections(plan,visible,now){
  const out={current:[],later:[],protected:[]};
  for(const t of plan.trips){
    if(t.protected)out.protected.push(t);
    else if(!t.conditional&&t.start===now&&visible[t.slot]===t.theme)out.current.push(t);
    else out.later.push(t);
  }
  return out;
}
export function commitWave(plan,visible,revision,now,previous){
  const parts=sections(plan,visible,now);
  // The solver can optimistically schedule a collection at "now" when a
  // different bay was collected late. Only the player confirms prior returns.
  const kept=previous?.trips??parts.protected;
  const trips=[...kept,...parts.current].map(t=>({...t,protected:true}));
  return {revision,now,trips};
}

// Players confirm only what has actually returned. The predicted end of an
// outstanding team cannot silently free a bay or a member.
export function afterVisit(prefix,returned,at){
  if(!Number.isFinite(at)||at<=prefix.now||at>=1440||!returned.length)return null;
  const trips=prefix.trips.map(t=>{
    if(t.claim<=prefix.now)return t;
    if(returned.includes(t.slot))return {...t,end:Math.min(t.end,at),claim:at};
    return {...t,claim:Math.max(t.claim,at+1)};
  });
  return {...prefix,trips,now:at};
}
