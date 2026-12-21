<script setup>
import {computed,ref,shallowRef,watch} from 'vue';
import {withBase} from 'vitepress';
import {useLocale} from '../utils/i18n';
import {sideForSimulation} from '../utils/boxTeam/simulation.mjs';
import {bookmark,parseBox} from '../utils/box.mjs';
import {useBox} from '../utils/useBox';
import {findMembers} from '../utils/winSearch.mjs';
import {towerRoster} from '../utils/winStats.mjs';
import meta from '../../data/meta.json';
import targets from '../../data/win-targets.json';
import index from '../../data/pokemon-index.json';
import PokedexSprite from './PokedexSprite.vue';

const {t,tf,pokeName,regionName,localePath}=useLocale();
const {box,members,error,save}=useBox();
const raw=ref(''),preview=shallowRef(null),notice=ref(''),file=ref(null);
const query=ref(''),filter=ref('all'),limit=ref(48);
const tower=computed(()=>towerRoster(members.value,1));
const qualified=computed(()=>new Set(tower.value.eligible.map(row=>row.index)));
const shiny=computed(()=>members.value.filter(m=>m.shiny).length);
const towerLink=computed(()=>withBase(localePath('/tools/win-rate'))+'?mode=tower');
const undergroundLink=computed(()=>withBase(localePath('/guide/underground')));
// Preview the exact snapshot that would be saved. parseBox normalizes an
// unknown destination to absence, while null explicitly means no link.
const snapshot=computed(()=>preview.value??box.value);
const side=computed(()=>sideForSimulation(snapshot.value,'sinnoh'));
const needsInput=computed(()=>side.value===undefined||!snapshot.value.underground);
const inTransit=computed(()=>snapshot.value.mons.filter(m=>m.source==='under').length);
const highestStart=computed(()=>targets.underground.starts.filter(f=>f<=Math.max(1,snapshot.value.underground.best)).at(-1));
const list=computed(()=>{
  const matches=query.value.trim()?new Set(findMembers(query.value).map(m=>m.id)):null;
  return members.value.map((m,i)=>({m,i})).filter(({m,i})=>
    (!matches||matches.has(m.id))&&(filter.value==='all'||(filter.value==='shiny'?m.shiny:
      filter.value==='tower'?qualified.value.has(i):filter.value===m.source)));
});
watch([query,filter,box],()=>limit.value=48);
async function inspect(input){
  notice.value='';preview.value=null;raw.value='';
  try{
    preview.value=parseBox(typeof input==='string'?input:await input.text());
  }catch{
    notice.value=t('未识别到完整 Box，请检查 JSON 和游戏版本。原有数据未改动。','Invalid or incompatible Box JSON. Your current Box is unchanged.');
  }
}
function accept(){
  if(!save(preview.value))return;
  preview.value=null;query.value='';filter.value='all';
  notice.value=t('已保存在此浏览器。','Saved in this browser.');
}
function clear(){
  if(!confirm(t('清除此浏览器中的 Box？游戏存档不受影响。','Clear My Box in this browser? Your game save is unaffected.')))return;
  if(save(null)){preview.value=null;notice.value=t('已清除本机 Box。','Local Box cleared.');}
}
function backup(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(box.value)],{type:'application/json'}));
  a.download='pokecatch-box.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
</script>

<template>
  <div class="box-tool">
    <div class="summary">
      <div><small>{{ t('本机收藏','Local collection') }}</small><strong>{{ members.length }}</strong></div>
      <div><small>{{ t('异色','Shiny') }}</small><strong>{{ shiny }}</strong></div>
      <div><small>{{ t('可挑战首层','Tower ready') }}</small><strong>{{ qualified.size }}</strong></div>
      <a v-if="box" :href="towerLink" class="cta">{{ t('模拟对战塔','Simulate Tower') }} →</a>
      <button v-else class="cta" @click="file.click()">{{ t('导入 JSON 文件','Import JSON file') }}</button>
    </div>
    <p>{{ t('只在当前浏览器保存精简后的 Box，不上传存档。清除站点数据会移除 Box，游戏进度变化后需重新导入。','Only the reduced Box is saved in this browser. No save data is uploaded. Clearing site data removes it. Import again to refresh your progress.') }}</p>
    <input ref="file" type="file" accept=".json,application/json" hidden @change="event=>{if(event.target.files.length)inspect(event.target.files[0]);event.target.value=''}"/>
    <div v-if="box||error" class="bar">
      <button @click="file.click()">{{ t('重新导入','Import again') }}</button>
      <button v-if="box" @click="backup">{{ t('导出 Box','Export Box') }}</button>
      <button class="clear" @click="clear">{{ t('清除本机 Box','Clear local Box') }}</button>
    </div>
    <div v-if="snapshot" class="dispatch" :class="{preview}" :role="preview?'status':undefined">
      <b v-if="preview">{{ t('已读取 '+preview.mons.length+' 只，其中异色 '+preview.mons.filter(m=>m.shiny).length+' 只。',preview.mons.length+' Pokémon found, including '+preview.mons.filter(m=>m.shiny).length+' shiny.') }}</b>
      <div class="heading">
        <strong>{{ preview?t('导入预览 · 地下通道','Import preview · Underground'):t('本机 Box · 地下通道','Local Box · Underground') }}</strong>
        <a v-if="!preview" :href="undergroundLink">{{ t('前往地下通道','Open Underground') }} →</a>
      </div>
      <dl>
        <div>
          <dt>{{ t('地下配队地区','Underground roster') }}</dt>
          <dd v-if="side===undefined" class="manual">{{ t('未记录，需手选','Not recorded · Select manually') }}</dd>
          <dd v-else>{{ side==='sinnoh'?regionName('sinnoh'):side===null && snapshot.linkTo===null?t('无连接目标','No active link'):t('原有地区','Home side') }}</dd>
        </div>
        <div>
          <dt>{{ t('坑位与最高起层','Bays and highest start') }}</dt>
          <dd v-if="!snapshot.underground" class="manual">{{ t('未记录，需手选两项','Not recorded · Select both manually') }}</dd>
          <dd v-else>{{ tf('{n} 坑 · 最高起层 F{floor}','{n} open · Start up to F{floor}',{n:snapshot.underground.slots,floor:highestStart}) }}</dd>
        </div>
      </dl>
      <p v-if="inTransit">{{ tf('导出时有 {n} 只在地下通道派遣中，全天模拟按开局前已归队计算。','{n} Pokémon were on Underground trips at export. The full-day plan assumes they return before it starts.',{n:inTransit}) }}</p>
      <p v-if="snapshot.factoryIndices">{{ t('导出时糖果工厂正在进行，地下配队会排除工厂成员。','A Candy Factory run was active at export. Underground excludes its team.') }}</p>
      <p v-else-if="snapshot.linkTo===undefined">{{ t('旧书签未记录工厂占用。工厂仍在运行时，请重新导出，以免地下通道重复派人。','Older bookmarks omit Factory assignments. If a run is active, export again to avoid assigning the same members to Underground.') }}</p>
      <p v-if="needsInput" class="tip">{{ t('这份 Box 仍可使用。在地下通道切换到「我的 Box」后补选即可。想自动识别？请用下方的新书签替换旧书签，回游戏重新导出，再导入新文件。本站的「导出 Box」只备份已有信息。','You can keep this Box. Select My Box in Underground and fill in the missing settings. For automatic detection, replace your old bookmark with the one below, export again from the game, then import the new file. Export Box here only backs up existing data.') }}</p>
      <div v-if="preview" class="bar">
        <button class="cta" @click="accept">{{ box?t('替换本机 Box','Replace local Box'):t('确认导入','Confirm import') }}</button>
        <button @click="preview=null">{{ t('取消','Cancel') }}</button>
      </div>
    </div>
    <p v-if="notice||error" role="status"><b>{{ error||notice }}</b></p>
    <details :open="!box" class="instructions">
      <summary>{{ t('如何更新书签并从游戏导出？','How do I update the bookmark and export from the game?') }}</summary>
      <p>{{ t('游戏 v'+meta.gameVersion+' 的设置中没有存档导出入口。电脑上可使用本站的只读书签。','Game v'+meta.gameVersion+' has no export option in Settings. On desktop, use this guide’s read-only bookmark.') }}</p>
      <ol>
        <li>{{ t('旧书签不会自动更新。请移除旧的「导出我的 Box」书签，再把这个按钮拖到书签栏。','Bookmarks do not update automatically. Remove the old Export My Box bookmark, then drag this button to your bookmarks bar.') }}
          <a class="bookmark" draggable="true" :href="bookmark" @click.prevent="notice=t('请拖到书签栏，在游戏页点击该书签。','Drag to the bookmarks bar and click it on the game page.')">{{ t('导出我的 Box','Export My Box') }}</a></li>
        <li>{{ t('打开有存档的 pokecatch-online.app 游戏页，点击刚才的书签，下载 pokecatch-box.json。','Open your game at pokecatch-online.app and click the bookmark to download pokecatch-box.json.') }}</li>
        <li>{{ t('回到本页选择刚下载的文件，在预览中核对数量、地区和地下进度后确认导入或替换。手机可导入电脑导出的同一文件。','Choose the newly downloaded file here. Check the count, region and Underground progress in the preview before confirming or replacing your Box. You can import the same file on mobile.') }}</li>
      </ol>
      <small>{{ t('只读书签提取宝可梦、派遣与寄养、异色图鉴、自动换人、地区连接、地下进度和工厂占用，不改写游戏。Box 文件不能恢复游戏进度。','The read-only bookmark exports Pokémon, assignments, Day Care, shiny dex, auto-switch, region link, Underground progress and Factory occupancy. It leaves the game unchanged. The Box file cannot restore game progress.') }}</small>
    </details>
    <details>
      <summary>{{ t('已有 JSON 或无法使用书签','Paste JSON or import without a bookmark') }}</summary>
      <p>{{ t('在游戏页打开开发者工具，在「应用 → 本地存储 → 游戏域名」找到 gachamon-save-v1。复制它的值，粘贴到下方并读取。请勿将存档发给他人。','In the game tab, open Developer Tools → Application → Local Storage → game origin. Copy the value of gachamon-save-v1 and paste below. Keep your save private.') }}</p>
      <textarea v-model="raw" spellcheck="false" autocomplete="off" :placeholder="t('粘贴 Box 或游戏存档 JSON','Paste Box or game save JSON')"></textarea>
      <button :disabled="!raw.trim()" @click="inspect(raw)">{{ t('读取并预览','Preview import') }}</button>
    </details>
    <template v-if="box">
      <div class="bar search">
        <input type="search" v-model="query" :placeholder="t('搜索中文名、英文名或编号','Search by name or number')"/>
        <select v-model="filter" :aria-label="t('筛选收藏','Filter collection')">
          <option value="all">{{ t('全部','All') }}</option><option value="shiny">{{ t('异色','Shiny') }}</option>
          <option value="tower">{{ t('可挑战首层','Tower ready') }}</option><option value="under">{{ t('地下通道','Underground') }}</option>
          <option value="daycare">{{ t('培育屋','Day Care') }}</option>
        </select>
        <b>{{ list.length }} / {{ members.length }}</b>
      </div>
      <div class="collection">
        <article v-for="{m,i} in list.slice(0,limit)" :key="i" :style="{'--tone':meta.types[index[m.id].types[0]].color}">
          <small>Lv.{{ m.level }} · R{{ m.rank }}</small>
          <PokedexSprite :mon-id="m.id" alt=""/>
          <b>{{ pokeName(m.id) }}</b>
          <small v-if="m.shiny" class="gold">★ +{{ m.shinyBonus }}%</small>
          <small v-if="m.source!=='box'">{{ m.source==='under'?t('地下通道','Underground'):t('培育屋','Day Care') }}</small>
        </article>
      </div>
      <button v-if="list.length>limit" class="more" @click="limit+=48">{{ t('显示更多','Show more') }}</button>
    </template>
  </div>
</template>

<style scoped>
.box-tool {--line:var(--pc-border);--soft:color-mix(in srgb,#1f91c6 7%,var(--pc-surface));margin:20px auto;font-size:15px;line-height:1.6}
.box-tool p {line-height:1.65;margin:12px 0}
.box-tool :is(button,input,select,textarea),.box-tool .bookmark,.box-tool .cta {border:1px solid var(--line);padding:7px 13px;min-height:38px;max-width:100%;background:var(--pc-surface);color:inherit;font:inherit;border-radius:8px;text-decoration:none}
.box-tool select {appearance:auto}
.box-tool textarea {display:block;width:100%;margin-bottom:10px}
.box-tool button,.box-tool summary,.box-tool .cta,.box-tool .bookmark {font-weight:650;cursor:pointer}
.box-tool .bookmark {display:inline-block;border:2px dashed currentColor;cursor:grab;color:var(--accent);margin:4px}
.box-tool .clear {color:var(--vp-c-danger-1)}
.box-tool button:hover {border-color:var(--vp-c-brand-1)}
.box-tool button:disabled {opacity:.5}
.summary {display:grid;grid-template-columns:repeat(3,1fr) auto;align-items:center;gap:12px;border-radius:14px;padding:20px;background:linear-gradient(120deg,#12385c,#176386);color:#fff;box-shadow:inset 0 -4px #10285055}
.summary div {padding-left:8px;border-left:3px solid #68d8f1}
.summary strong {font:750 30px/1.15 system-ui;display:block;color:#fff}
.box-tool :is(a,button).cta {background:#ffda71;color:#193552;border-color:#ffda71;box-shadow:0 3px #be8430;text-align:center}
.dispatch,details {background:var(--soft);border:1px solid var(--line);border-radius:10px;padding:13px 16px;margin:12px 0}
.preview {border-color:var(--vp-c-brand-1)}
.heading {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px}
.preview .heading {margin-top:8px}
.dispatch dl {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:8px;margin:8px 0}
.dispatch dl div {background:var(--pc-surface);border-radius:7px;padding:8px 12px}
.dispatch dt {font-size:13px;color:var(--vp-c-text-2)}
.dispatch dd {margin:0;font-weight:650}
.manual {color:var(--pc-warn)}
.dispatch p {font-size:14px;margin:6px 0}
.dispatch .tip {border-top:1px solid var(--line);padding-top:8px;margin-top:10px}
.bar {display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:10px 0}
.search {margin-top:22px}
.search input {flex:1 1 190px;min-width:0}
.collection {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(137px,45%),1fr));gap:10px}
article {background:radial-gradient(ellipse at 50% 42%,color-mix(in srgb,var(--tone) 23%,transparent),transparent 65%),var(--pc-surface);text-align:center;border:1px solid var(--line);border-bottom:3px solid var(--tone);border-radius:12px;padding:10px 5px;font-size:14px;overflow-wrap:anywhere}
article small {display:block}
article img {margin:0 auto;width:70px;height:64px;object-fit:contain;image-rendering:pixelated}
.gold {color:var(--pc-warn);font-weight:700}
.more {display:block;margin:15px auto}
@media(max-width:650px){.summary {grid-template-columns:repeat(3,1fr);padding:14px;gap:12px 6px}.summary .cta {grid-column:1/-1}.summary small {font-size:12px}}
</style>
