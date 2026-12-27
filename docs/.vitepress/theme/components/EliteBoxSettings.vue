<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useLocale } from '../utils/i18n';
import { challengeRegion, eliteScope, eliteNight } from '../utils/eliteBoxGate.mjs';
import { sideForSimulation, useBoxClock } from '../utils/boxTeam/simulation.mjs';
import { rememberFields } from '../utils/boxTeam/session';
import { cardBonuses, guestAccess, needsReplayChoice } from '../utils/eliteBoxGuest.mjs';

const props = defineProps<{
  box: {linkTo?: string | null; mons: unknown[]; eliteProgress?:object};
  revision: number | string;
  target: {id: number | string; tier: number; encounter?:string};
}>();
const emit = defineEmits<{
  change: [value: {ready: boolean; night: boolean; context: Record<string, unknown>}];
}>();
const { t, tf, regionName } = useLocale();
const { night } = useBoxClock();
const phase = computed(() => eliteNight(props.target.id, night.value));
const region = computed(() => challengeRegion(props.target));
const side = computed(() => sideForSimulation(props.box, region.value));
const choice = ref('');
rememberFields('elite/'+region.value,{choice});
const link = computed(() => side.value !== undefined ? side.value : choice.value === 'home' ? null : choice.value || undefined);
const enabled=ref(false),rank=ref(5),bonus=ref<number|string>(20),taste=ref(true);
rememberFields('elite/guest',{enabled,rank,bonus,taste});
const teamCount=ref(1);
rememberFields('elite',{teamCount});
const previous=ref<number|''>('');
rememberFields('elite/guest/'+props.target.id,{previous});
const askReplay=computed(()=>needsReplayChoice(props.box,props.target));
const best=computed(()=>askReplay.value&&previous.value!==''?previous.value:undefined);
const reason=computed(()=>guestAccess(props.box,props.target,link.value,best.value));
const borrowing=computed(()=>enabled.value&&!reason.value);
const messages: Record<string,[string,string]>={
  roam:['普通游走使用冒险队，不能借员。','Roaming uses the adventure party. Guests cannot join.'],
  confirm:['借员仅可参加首次通关，请先选择挑战类型。','Select the attempt type. Guests can join a first clear only.'],
  replay:['精英 V 复战会移除借员，只推荐自有队。','Elite V rematches remove guests. Only owned teams apply.'],
  cleared:['已完成这个阶段，无法再次借员进场。','This stage is already complete. Guests cannot enter again.'],
  previous:['需先完成前序阶段，异色捕获需通过 V。','Clear earlier tiers first. Shiny capture requires tier V.'],
  region:['需通关目标和借员所在地区的联盟，且队伍需在同一侧。','Clear both regional Leagues and check the linked side.'],
  base:['需先持有对应的宝可梦本体。','Obtain the required base Pokémon first.'],
  unlock:['需先解锁地下通道。','Unlock the Underground first.'],
  forms:['需先登记代欧奇希斯的四种形态。','Register all four Deoxys forms first.'],
  genesect:['需先捕获异色盖诺赛克特本体。','Catch shiny Genesect in its base form first.'],
  capture:['需先完成普通团战捕获。','Complete the normal raid capture first.']
};
const context = computed(() => ({
  simulation:true, linkTo:link.value, eliteTeamCount:teamCount.value, eliteRoster:borrowing.value?'guest':'own',
  ...best.value!==undefined&&{eliteBest:best.value},
  ...borrowing.value&&{eliteGuest:{rank:rank.value,bonus:bonus.value,taste:taste.value}}
}));
const check = computed(() => eliteScope({ ...props, night: phase.value, context: context.value }));
watch(check, value => emit('change', {
  ready: value.status === 'ready', night: phase.value, context: context.value
}), {immediate:true});
</script>

<template>
  <section class="eb-settings" data-elite-settings>
    <label v-if="side === undefined">
      {{ tf('这份旧 Box 分为两地。{region}属于哪一侧？','This older Box has two sides. Which includes {region}?',{region:regionName(region)}) }}
      <select v-model="choice" class="pc-select" data-elite-field="linkTo">
        <option value="" disabled>{{ t('选择地区归属','Choose side') }}</option>
        <option value="home">{{ t('原有地区','Home side') }}</option>
        <option :value="region">{{ t('正在连接的新地区','Newly linked side') }}</option>
      </select>
    </label>
    <div v-if="check.reason === 'NO_LEGAL_TEAM'" role="status" data-elite-issue="NO_LEGAL_TEAM">
      {{ t('这个地区没有可出战的成员，请检查地区归属。','No eligible members here. Check the linked region.') }}
    </div>
    <div v-else-if="check.status === 'invalid'" role="status">{{ t('请检查目标和 Box 文件。','Check your target and Box file.') }}</div>
    <template v-else-if="check.status==='ready'">
      <label v-if="askReplay">{{ t('旧 Box · 精英 V','Older Box · Elite V') }}
        <select v-model="previous" class="pc-select" data-guest-previous>
          <option value="">{{ t('未确认','Unknown') }}</option>
          <option :value="4">{{ t('首次挑战 V','First clear attempt') }}</option>
          <option :value="5">{{ t('已通关，准备复战','Rematch') }}</option>
        </select>
      </label>
      <div class="preferences">
        <div class="roster" role="group" :aria-label="t('配队方式','Team source')">
          <button type="button" data-elite-own :aria-pressed="!borrowing" @click="enabled=false">
            {{ t('全自有','Owned only') }}
          </button>
          <button type="button" data-elite-guest :aria-pressed="borrowing" :disabled="!!reason" @click="enabled=true">
            {{ t('借一只','One guest') }}
          </button>
        </div>
        <div class="count">
          <strong>{{ t('推荐队数','Teams to recommend') }}</strong>
          <div class="roster count-options" role="group" :aria-label="t('推荐队数','Teams to recommend')">
            <button v-for="n in [1,5,10]" :key="n" type="button" :data-team-count="n"
              :aria-pressed="teamCount===n" @click="teamCount=n">{{ n }}</button>
          </div>
        </div>
      </div>
      <p v-if="reason" data-guest-reason>{{ t(...messages[reason]) }}</p>
      <div v-else-if="enabled" class="guest">
        <p>{{ t('每队推荐借一只，实际可借成员以游戏好友列表为准。',
          'Each team needs one guest. Check availability in your in-game friend list.') }}</p>
        <p v-if="!box.eliteProgress&&!askReplay">{{ t('旧 Box 未记录进度，按已解锁的首次挑战试算。',
          'No progress in this export. Assumes an unlocked first clear.') }}</p>
        <div class="guest-fields">
          <label>{{ t('借员等级 100 · 进阶','Lv. 100 guest · Rank') }}
            <select class="pc-select" v-model="rank" data-guest-rank>
              <option v-for="n in 6" :key="n" :value="n-1">R{{ n-1 }}</option>
            </select>
          </label>
          <label>{{ t('好友卡颜色与图鉴','Card color and Dex') }}
            <select class="pc-select" v-model="bonus" data-guest-bonus>
              <option value="normal">{{ t('普通色','Regular') }}</option>
              <option v-for="n in cardBonuses" :key="n" :value="n">{{ t('异色','Shiny') }} +{{ n }}%</option>
            </select>
          </label>
        </div>
        <label class="guest-toggle"><input type="checkbox" v-model="taste" data-guest-taste>
          {{ t('满口味加较高攻击，减另一攻击','Max taste for the stronger attack, lower the other') }}
        </label>
        <p>{{ t('借员招式全开。同一好友每天最多借三只。','Guests use all moves. Up to three per friend each day.') }}
          {{ target.encounter==='chapterRaid'?t('章节团战不消耗借员。','Chapter raids do not spend a use.'):
            target.tier?t('首次通过未记过的阶才消耗。','A new stage clear spends a use.'):
            t('新步骤捕获成功才消耗。','Only a successful catch on a new step spends a use.') }}</p>
      </div>
    </template>
  </section>
</template>

<style scoped>
.eb-settings { font-size:14px;color:var(--vp-c-text-2); }
.eb-settings label { display:grid;gap:5px; }
.eb-settings select { width:min(100%,320px);min-height:40px; }
.roster {display:grid;grid-template-columns:1fr 1fr;gap:5px;max-width:355px;background:var(--tint);padding:4px;border-radius:10px;margin:4px 0}
.preferences {display:flex;flex-wrap:wrap;align-items:center;gap:0 22px}
.preferences > .roster {flex:1 1 260px}
.count {display:flex;align-items:center;gap:10px;flex:1 1 286px;max-width:355px}
.count strong {font-size:13px;color:var(--vp-c-text-1)}
.count-options {grid-template-columns:repeat(3,1fr);flex:1}
.count-options button {min-width:38px}
.roster button {border-radius:7px;min-height:38px;font-size:14px;font-weight:700;color:var(--vp-c-text-2);cursor:pointer}
.roster button[aria-pressed=true] {background:var(--accent);color:white;box-shadow:0 2px 4px #152e4424}
.roster button:disabled {opacity:.6;cursor:not-allowed}
.roster button:focus-visible {outline:2px solid var(--accent);outline-offset:2px}
.eb-settings .guest-toggle {display:flex;align-items:center;gap:8px;min-height:36px;cursor:pointer;color:var(--vp-c-text-1);font-weight:600}
.guest-toggle input {width:17px;height:17px;flex-shrink:0;accent-color:var(--accent)}
.eb-settings p {font-size:13px;line-height:1.55;margin:3px 0;overflow-wrap:anywhere}
.guest {padding:10px 12px;background:var(--tint);border-radius:10px}
.guest-fields {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));gap:6px 12px;margin:8px 0}
</style>
