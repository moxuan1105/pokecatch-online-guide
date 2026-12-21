import {onBeforeUnmount,onDeactivated,onMounted,shallowRef,toValue,watch} from 'vue';

const loaders={
  underground:()=>import('../undergroundBoxSolver.mjs').then(m=>m.createUndergroundSolver),
  bloc:()=>import('../blocBox.mjs').then(m=>m.createBlocSolver),
  candy:()=>import('../candyBox.mjs').then(m=>m.createCandyBoxSolver),
  elite:()=>import('../eliteBox.mjs').then(m=>m.createEliteSolver)
};

// A solver owns its samples. Keep it for reruns and quality upgrades within
// the same import. Dynamic imports and cancelled jobs may settle out of order.
export function useBoxRecommendations(request,load=mode=>loaders[mode]()){
  const report=shallowRef(null),progress=shallowRef(null);
  let solver,active;
  function cancel(){
    const job=active;
    active=undefined;
    progress.value=null;
    job?.handle?.cancel();
  }
  function reset(){
    cancel();
    report.value=null;
  }
  function release(){
    reset();
    solver?.dispose();
    solver=undefined;
  }

  // useBox changes revision even on a byte-identical reimport. Only compare
  // the small settings here, so inline target objects do not clear results.
  watch(()=>{
    const input=toValue(request);
    if(!input)return null;
    const {box,mode,revision,...settings}=input;
    return [mode,revision,JSON.stringify(settings)];
  },(next,prev)=>{
    if(!next||!prev||next[0]!==prev[0]||next[1]!==prev[1])release();
    else if(next[2]!==prev[2])reset();
  },{flush:'sync'});
  onMounted(()=>window.addEventListener('pagehide',release));
  onDeactivated(release);
  onBeforeUnmount(()=>{
    window.removeEventListener('pagehide',release);
    release();
  });

  async function generate(){
    const input=toValue(request);
    if(!input?.box||!input.target||active)return;
    report.value=null;
    const job=active={};
    progress.value={phase:'loading'};
    try{
      const snapshot=JSON.parse(JSON.stringify(input));
      if(!solver){
        const create=await load(snapshot.mode);
        if(active!==job)return;
        solver=create();
      }
      progress.value={phase:'starting'};
      job.handle=solver.start(snapshot,event=>{
        if(active===job)progress.value=event;
      });
      const result=await job.handle.result;
      if(active===job&&result.status!=='cancelled')report.value=result;
    }catch{
      if(active===job){
        report.value={status:'error',reason:solver?'COMPUTE_FAILED':'LOAD_FAILED'};
        solver?.dispose();
        solver=undefined;
      }
    }finally{
      if(active===job){
        active=undefined;
        progress.value=null;
      }
    }
  }
  return {report,progress,generate,cancel};
}
