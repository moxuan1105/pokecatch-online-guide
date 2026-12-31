import {marker,denied,replaceDays} from './ugSeedDays.mjs';
import {computed,onBeforeUnmount,onMounted,shallowRef,ref} from 'vue';
import {boxKey,parseBox,readBox,storeBox,boxMembers} from './box.mjs';
import {useLocale} from './i18n';
import {boxRevision} from './boxTeam/session';

const boxSlotsKey='pokecatch-guide:box-slots:v1';
const boxSlotCount=5;

function normalizeSlotBox(raw){
  if(!raw||typeof raw!=='object')return null;
  try{
    const box=parseBox(JSON.stringify(raw));
    return Number.isFinite(raw.importId)?{...box,importId:raw.importId}:box;
  }catch{
    return null;
  }
}

function readSlotState(){
  const state={active:0,slots:Array.from({length:boxSlotCount},()=>null)};
  let initialized=false;
  const raw=localStorage.getItem(boxSlotsKey);
  if(raw){
    const parsed=JSON.parse(raw);
    if(parsed?.version===1&&Number.isInteger(parsed.active)&&parsed.active>=0&&parsed.active<boxSlotCount&&
      Array.isArray(parsed.slots)&&parsed.slots.length===boxSlotCount){
      state.active=parsed.active;
      state.slots=parsed.slots.map(normalizeSlotBox);
      initialized=true;
    }
  }
  if(!initialized){
    const legacy=localStorage.getItem(boxKey);
    if(legacy)state.slots[0]=normalizeSlotBox(JSON.parse(legacy));
    try{localStorage.setItem(boxSlotsKey,JSON.stringify({version:1,...state}));}catch{}
  }else{
    // Other tabs, bookmark tools and legacy pages write the active Box directly to boxKey.
    const activeRaw=localStorage.getItem(boxKey);
    let activeBox=null;
    if(activeRaw){
      const parsed=JSON.parse(activeRaw);
      const box=parseBox(JSON.stringify(parsed));
      activeBox=Number.isFinite(parsed?.importId)?{...box,importId:parsed.importId}:box;
    }
    if(JSON.stringify(state.slots[state.active])!==JSON.stringify(activeBox)){
      state.slots[state.active]=activeBox;
      try{localStorage.setItem(boxSlotsKey,JSON.stringify({version:1,...state}));}catch{}
    }
  }
  return state;
}

function writeSlotState(state){
  localStorage.setItem(boxSlotsKey,JSON.stringify({version:1,active:state.active,slots:state.slots}));
  const activeBox=state.slots[state.active];
  if(activeBox)localStorage.setItem(boxKey,JSON.stringify(activeBox));
  else localStorage.removeItem(boxKey);
  window.dispatchEvent(new Event(boxKey));
}

export function useBox(){
  const {t}=useLocale();
  const box=shallowRef(null),error=ref(''),revision=ref(0);
  const slots=shallowRef(Array.from({length:boxSlotCount},()=>null));
  const activeSlot=ref(0);
  const members=computed(()=>box.value?boxMembers(box.value):[]);
  const writeError=()=>{
    error.value=t('写入失败，请检查本机存储权限和剩余空间。','Could not save. Check storage permissions and space.');
    return false;
  };
  function refresh(){
    try{
      const state=readSlotState();
      slots.value=state.slots;
      activeSlot.value=state.active;
      const activeBox=state.slots[state.active];
      box.value=activeBox?(readBox()||parseBox(JSON.stringify(activeBox))):null;
      error.value='';
      revision.value=boxRevision();
    }catch{
      box.value=null;
      error.value=t('无法读取本机 Box，请检查浏览器存储权限或重新导入。','Cannot read My Box. Check site storage or import again.');
    }
  }
  function changed(event){
    if(event.key===boxKey||event.key===boxSlotsKey||event.key===null)refresh();
  }
  function selectSlot(index){
    if(!Number.isInteger(index)||index<0||index>=boxSlotCount)return false;
    if(index===activeSlot.value)return true;
    try{
      const state=readSlotState();
      state.active=index;
      writeSlotState(state);
      slots.value=state.slots;
      activeSlot.value=index;
      const activeBox=state.slots[index];
      box.value=activeBox?(readBox()||parseBox(JSON.stringify(activeBox))):null;
      error.value='';
      revision.value=boxRevision();
      return true;
    }catch{
      return writeError();
    }
  }
  async function save(next){
    const id=Math.max(Date.now(),boxRevision()+1);
    try{
      const state=readSlotState();
      const slot=state.active;
      if(next){
        storeBox(localStorage,next,id);
        const stored=JSON.parse(localStorage.getItem(boxKey));
        state.slots[slot]=stored;
      }else{
        localStorage.removeItem(boxKey);
        state.slots[slot]=null;
      }
      localStorage.setItem(boxSlotsKey,JSON.stringify({version:1,active:slot,slots:state.slots}));
      slots.value=state.slots;
      activeSlot.value=slot;
      const activeBox=state.slots[slot];
      box.value=activeBox?(readBox()||parseBox(JSON.stringify(activeBox))):null;
      error.value='';
      revision.value=boxRevision();
    }catch{
      return writeError();
    }
    // New revisions cannot see a prior Box's reserve, including on quota failure.
    try{
      localStorage.removeItem(marker);
      localStorage.removeItem(denied);
      const current=()=>next?JSON.parse(localStorage.getItem(boxKey))?.importId===id:!localStorage.getItem(boxKey);
      if(await replaceDays(next,id,current)&&current())localStorage.setItem(marker,String(id));
    }catch{
      // Report optional storage failure only when the player requests a new day.
      if(next?.undergroundReserve){
        try{localStorage.setItem(denied,String(id));}
        catch{ /* The ordinary Box is already saved. */ }
      }
    }
    // The storage event is only delivered to other documents. Notify local
    // consumers even if a second import contains byte-for-byte identical data.
    window.dispatchEvent(new Event(boxKey));
    return true;
  }
  onMounted(()=>{
    refresh();
    window.addEventListener('storage',changed);
    window.addEventListener(boxKey,refresh);
  });
  onBeforeUnmount(()=>{
    window.removeEventListener('storage',changed);
    window.removeEventListener(boxKey,refresh);
  });
  return {box,members,error,revision,save,slots,activeSlot,selectSlot};
}
