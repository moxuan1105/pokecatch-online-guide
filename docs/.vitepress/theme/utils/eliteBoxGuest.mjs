import {eliteLoanTeam} from './boxTeam/loans.mjs';
import {challengeRow,raidBase} from './eliteBoxTarget.mjs';
import {isGenesectDrive} from './challengeForms.mjs';
import rules from '../../data/box-rules.json' with {type:'json'};
import db from '../../data/win-rules.json' with {type:'json'};
import targets from '../../data/win-targets.json' with {type:'json'};

// These are alternatives for one hypothetical offer, not additions to stock.
// Include different attackers, leads and Mega slots from all six regions.
export const guestIds=[6,9,65,94,130,143,149,212,214,230,248,260,282,286,289,306,373,376,
  409,445,448,461,462,464,468,473,530,534,55501,571,589,609,635,637,658,681,700,706,
  70061,70062,70091,70651,70941,71301,72121,72141,72481,72821,73061,73731,74451,74481,74601];
export const guestVersion='elite-guest-1';
export const cardBonuses=Array.from({length:targets.dexSteps+1},(_,i)=>i*targets.dexMax/targets.dexSteps);

// A regular V rematch actually starts, but drops the guest. Older files
// cannot distinguish it from a first clear without a player selection.
export function needsReplayChoice(box,target){
  return !box.eliteProgress&&!target.encounter&&target.tier===5&&!raidBase.has(target.id);
}
export function guestAccess(box,target,linkTo,eliteBest){
  const {id,tier,encounter}=target,row=challengeRow(target);
  if(!row||encounter==='roam')return 'roam';
  const log=box.eliteProgress,access=log?.access;
  const league=encounter==='league',entry=league?log?.leagues[id]:log?.zones[id];
  const best=log?entry?.best??0:eliteBest??null;
  if(needsReplayChoice(box,target)&&best===null)return 'confirm';
  if(tier&&best!==null){
    if(tier<=best)return !encounter&&!row.mega&&tier===5?'replay':'cleared';
    if(tier!==best+1)return 'previous';
  }
  if(linkTo===undefined||linkTo==='unknown'||(linkTo===row.region)!==(linkTo==='kanto')||
    access&&!access.regions.includes(row.region))return 'region';
  if(league)return access&&!access.underground?'unlock':'';
  if(encounter==='chapterRaid')return '';
  const held=i=>box.mons.some(m=>m.id===i);
  if(row.mega){
    if(!held(raidBase.get(id)))return 'base';
    if(encounter==='mega')return entry?.captured?'cleared':'';
    if(log&&!entry?.captured)return 'capture';
  }
  if(encounter==='zone'){
    if(held(target.forme??id)||best>0)return 'cleared';
    return '';
  }
  if(!row.mega){
    if(!isGenesectDrive(id)&&access&&!access.underground)return 'unlock';
    if(id===386){
      if(access&&!access.forms)return 'forms';
    }else if(!held(id))return 'base';
  }
  if(encounter==='chroma'){
    if(isGenesectDrive(id))return box.shinyDex.includes(649)?'':'genesect';
    if(best!==null&&best!==5)return 'previous';
  }
  return '';
}

export function eliteGuests(box,target,linkTo,revision,context){
  const {rank,bonus,taste}=context.eliteGuest;
  if(!Number.isInteger(rank)||rank<0||rank>db.maxRank||typeof taste!=='boolean'||
     bonus!=='normal'&&!cardBonuses.includes(bonus))return null;
  const reason=guestAccess(box,target,linkTo,context.eliteBest);
  if(reason)return {reason,loans:[]};
  const access=box.eliteProgress?.access,loans=[];
  for(const id of guestIds){
    if(access&&!access.regions.includes(rules.regions[id]))continue;
    const {atk,spa}=db.stats[id].base,physical=atk>=spa,shiny=bonus!=='normal';
    const loan={id,owner:'elite',key:String(id),level:db.cap,rank,shiny,...shiny&&{sb:bonus},
      up:taste?{[physical?'atk':'spa']:rules.taste.max}:{},h:taste?(physical?'spa':'atk'):'',
      ban:[],regionOk:true,away:false,usedToday:false,points:0};
    const row=eliteLoanTeam({revision,team:[],slot:0,target,loan,linkTo,eliteBest:target.tier-1});
    if(row.status==='ready')loans.push({...row.team[0],source:'loan',eliteGuest:true});
  }
  return {loans,reason:loans.length?'':'region'};
}
