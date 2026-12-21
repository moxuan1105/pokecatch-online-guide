import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderer,ref,isProxy} from 'vue';
import {useBoxRecommendations} from '../docs/.vitepress/theme/utils/boxTeam/useBoxRecommendations.js';
import {sample} from './box-team-fixtures.mjs';

function mount(t,defer){
  const request=ref(null),jobs=[];
  const counts={loads:0,instances:0,disposed:0};
  const load=async mode=>{
    counts.loads++;
    await defer?.();
    return ()=>{
      counts.instances++;
      return {
        start(input,progress){
          assert.equal(mode,input.mode);
          assert.equal(isProxy(input),false);
          assert.equal(isProxy(input.box.mons[0]),false);
          const {promise,resolve,reject}=Promise.withResolvers();
          const job={input,progress,resolve,reject,cancelled:false};
          jobs.push(job);
          progress({phase:'pilot'});
          return {result:promise,cancel:()=>{job.cancelled=true;}};
        },
        dispose(){counts.disposed++;}
      };
    };
  };
  globalThis.window=new EventTarget();
  const renderer=createRenderer({createComment:()=>({}),insert(){},remove(){},parentNode(){},nextSibling(){}});
  let control,unmounted=false;
  const app=renderer.createApp({setup(){
    control=useBoxRecommendations(request,load);
    return ()=>null;
  }});
  app.mount({});
  const unmount=()=>{if(!unmounted)app.unmount();unmounted=true;};
  t.after(()=>{unmount();delete globalThis.window;});
  return {request,jobs,counts,unmount,...control};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('only the explicit action loads a solver and a cancelled import cannot start a job',async t=>{
  const pending=Promise.withResolvers();
  const c=mount(t,()=>pending.promise);
  await c.generate();
  c.request.value={...sample('elite'),target:null};
  await c.generate();
  c.request.value=sample('elite');
  assert.equal(c.counts.loads,0);
  const first=c.generate();
  c.request.value.target.id=151;
  pending.resolve();
  await first;
  assert.equal(c.counts.instances,0);
  assert.equal(c.progress.value,null);
});

test('fresh plain snapshots and the same solver across repeats and upgrades',async t=>{
  const c=mount(t);
  c.request.value=sample('elite');
  for(const quality of ['quick','quick','standard','deep']){
    c.request.value.quality=quality;
    const task=c.generate();
    await tick();
    const job=c.jobs.at(-1);
    assert.equal(job.input.quality,quality);
    job.input.box.mons[0].level=1;
    assert.equal(c.request.value.box.mons[0].level,100);
    const out={status:'complete',plans:[{selected:{wins:0}}],outcome:'zero-wins'};
    job.resolve(out);
    await task;
    c.request.value.target={...c.request.value.target};
    assert.equal(c.report.value,out);
  }
  assert.equal(c.counts.instances,1);
  c.request.value.context.eliteBest=1;
  assert.equal(c.report.value,null);
  c.request.value.revision++;
  assert.equal(c.counts.disposed,1);
});

test('stale completion, progress and errors cannot cross scene or import boundaries',async t=>{
  const c=mount(t);
  for(const action of ['cancel','target','night','context','quality','mode','revision','clear','public','pagehide','unmount']){
    c.request.value=sample('candy');
    const old=c.generate();
    await tick();
    const job=c.jobs.at(-1);
    switch(action){
      case 'cancel':c.cancel();break;
      case 'target':c.request.value.target.type='grass';break;
      case 'night':c.request.value.night=true;break;
      case 'context':c.request.value.context.unlocked=false;break;
      case 'quality':c.request.value.quality='deep';break;
      case 'mode':c.request.value=sample('bloc');break;
      case 'revision':c.request.value.revision++;break;
      case 'public':case 'clear':c.request.value=null;break;
      case 'pagehide':window.dispatchEvent(new Event('pagehide'));break;
      case 'unmount':c.unmount();break;
    }
    assert.ok(job.cancelled,action);
    if(action==='target'){
      const fresh=c.generate();
      await tick();
      c.jobs.at(-1).resolve({status:'pending',missing:['unlocked']});
      await fresh;
    }
    job.progress({phase:'verify',done:5});
    if(action==='mode')job.reject(Error('obsolete'));
    else job.resolve({status:'complete'});
    await old;
    assert.equal(c.progress.value,null);
    assert.equal(c.report.value?.status,action==='target'?'pending':undefined,action);
  }
  assert.equal(c.counts.disposed,c.counts.instances);
});

test('failed imports and worker errors leave the panel retryable',async t=>{
  let fail=true;
  const c=mount(t,()=>{if(fail)throw Error('offline');});
  c.request.value=sample('underground');
  await c.generate();
  assert.equal(c.report.value.reason,'LOAD_FAILED');
  fail=false;
  const a=c.generate();
  await tick();
  c.jobs[0].reject(Error('worker failed'));
  await a;
  assert.equal(c.report.value.reason,'COMPUTE_FAILED');
  const b=c.generate();
  await tick();
  c.jobs[1].resolve({status:'partial',income:{},easy:{}});
  await b;
  assert.equal(c.report.value.status,'partial');
  assert.equal(c.progress.value,null);
});
