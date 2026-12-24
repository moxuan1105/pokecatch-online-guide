import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {bookmark,boxMembers,parseBox,pickBox} from '../docs/.vitepress/theme/utils/box.mjs';

const read=data=>parseBox(JSON.stringify(data));
const mon=id=>({id,level:80,uid:'private'});
const offer=id=>({mon:mon(id),name:'private'});
const save={mons:[mon(1),mon(49301),mon(21)],pension:{mons:[offer(4)]},
  under:{slots:[{mons:[mon(7),{...mon(25),lent:true}]}]},
  tradeOut:offer(11),tradeIn:offer(12),worldOuts:[offer(13),null],mktOut:[offer(14)],
  dex:Object.fromEntries([1,4,7,10,11,12,13,14,25,493].map(id=>[id,{shiny:id===10,firstAt:'private'}])),
  seen:{1:true,15:true,16:false,21:true}};

test('bookmark, raw import and backup carry only display IDs, with trades separate from team members',async()=>{
  const before=structuredClone(save);
  let file;
  runInNewContext(decodeURIComponent(bookmark.slice('javascript:'.length)),{
    location:{origin:'https://pokecatch-online.app'},Blob,setTimeout(){},
    localStorage:{getItem:()=>JSON.stringify(save)},URL:{createObjectURL(blob){file=blob;}},
    document:{createElement:()=>({click(){}})}
  });
  const text=await file.text();
  assert.doesNotMatch(text,/private|firstAt|uid|tradeOut|tradeIn|worldOuts|mktOut/);
  const box=parseBox(text);
  assert.deepEqual(box,read(save));
  assert.deepEqual(box,read(box));
  assert.deepEqual(box.dexDisplay,{caught:[1,4,7,11,12,13,14,493],seen:[10,25,15,21]});
  assert.deepEqual(box.shinyDex,[10]);
  assert.deepEqual(box.mons.map(m=>m.id),[1,49301,21,7,4]);
  assert.deepEqual(save,before);
});

test('unknown legacy coverage is distinct from an explicitly empty Pokédex and does not change the roster',()=>{
  const full=pickBox(save),legacy={...full};
  delete legacy.dexDisplay;
  for(const old of [legacy,{...save,seen:undefined},{...save,dex:undefined}])assert.equal(read(old).dexDisplay,undefined);
  assert.deepEqual(read(legacy).shinyDex,[10]);
  assert.deepEqual(boxMembers(read(legacy)),boxMembers(read(full)));
  assert.deepEqual(read({...save,dex:{},seen:{}}).dexDisplay,{caught:[],seen:[]});
});

test('normalize display lists and reject malformed or ambiguous display states before saving',()=>{
  const withData=dexDisplay=>read({...pickBox(save),dexDisplay});
  assert.deepEqual(withData({caught:[1,1,999999],seen:[4,4],name:'private'}).dexDisplay,{caught:[1],seen:[4]});
  for(const bad of [null,{},[],{caught:['1'],seen:[]},{caught:[1],seen:[1]},{caught:[],seen:1}]){
    assert.throws(()=>withData(bad),/Invalid Box/);
  }
  assert.throws(()=>read({...save,dexDisplay:{caught:[],seen:[]}}),/Invalid Box/);
});
