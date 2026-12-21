// Keys identify a feature across locales. Each history is newest first.
// A baseline records existing behaviour, without claiming a release date.
const entry=(version,date,zh,en)=>({version,date,zh,en});
const baseline=(zh,en)=>[{
  ...entry('1.0.0','2026-12-21',zh,en),baseline:true
}];
export const releases={
  'sim/tower':[
    entry('1.0.2','2026-12-21','修正同速判定。宝可梦被换下时会取消尚未执行的行动，即使同一回合重新上场也要等到下一回合。相关层数和 BP 估算已更新。','Corrected Speed ties. Switching out cancels a pending action even if the Pokémon returns in the same round. This can change projected floors and BP.'),
    entry('1.0.1','2026-12-21','修正开局抽取、异常状态选招和冰冻回合。僵局退出仍推进楼层，单独统计胜场与退出。本周首次通关的 BP 计入每 10 层奖励。','Corrected opening draws, move selection under status effects and freeze timing. Stalemate exits advance the floor and are counted separately from wins. Weekly first-clear BP includes ten-floor milestones.'),
    entry('1.0.0','2026-12-21','可导入我的 Box，用整盒宝可梦模拟连续爬塔，查看通过层数分布和奖励。','Simulate a continuous climb using your full Box and review the distribution of floors cleared and rewards.')
  ],
  'sim/elite':[
    entry('1.0.1','2026-12-21','按精英挑战规则检查队伍中的重复成员和特殊形态，修正同速出手与回合上限判定。','Checked duplicate team members and special forms against Elite Challenge rules. Corrected Speed ties and turn limits.'),
    ...baseline('按首领和难度估算队伍胜率。','Estimate win rates for a specific boss and tier.')
  ],
  'sim/mega':[
    entry('1.0.1','2026-12-21','修正超级团体战的同速出手与回合上限判定，击败和捕捉概率仍分开显示。','Corrected Speed ties and the turn limit in Mega Raids. Victory and capture chances remain separate.'),
    ...baseline('分别查看超级团体战的击败和捕捉概率。','Compare victory and capture chances in a Mega Raid.')
  ],
  'sim/chapterRaid':[
    entry('1.0.1','2026-12-21','修正章节超级团体战的同速出手与回合上限判定。','Corrected Speed ties and the turn limit in Chapter Mega Raids.'),
    ...baseline('选择章节超级团体战对手，模拟队伍表现。','Test a team against a Chapter Mega Raid opponent.')
  ],
  'sim/bloc':[
    entry('1.0.1','2026-12-21','按宝可方块首领规则检查队伍中不能同时上场的成员与形态。','Team checks now enforce which Pokémon and forms can fight together against a Pokéblock boss.'),
    ...baseline('模拟整场计时战斗，查看奖励档位和普通、虹色方块收益。','Run the full timed battle and check reward tiers, regular blocks and rainbow blocks.')
  ],
  'sim/worldboss':baseline('模拟世界首领护盾战，查看伤害与达标率。','Estimate damage and the chance of reaching the World Boss shield target.'),
  'sim/worldCatch':[
    entry('1.0.1','2026-12-21','修正世界首领捕捉战的同速出手与回合上限判定。','Corrected Speed ties and the turn limit in World Boss capture battles.'),
    ...baseline('估算世界首领捕捉战的表现。','Estimate the outcome of World Boss capture battles.')
  ],
  'sim/chapter':[
    entry('1.0.1','2026-12-21','修正地区开荒中同速出手的顺序与连续战斗的回合上限判定。','Corrected Speed ties and turn limits during regional runs.'),
    ...baseline('模拟地区开荒，查看队伍在哪一战止步。','Find which battle stops a regional run.')
  ],
  'sim/league':[
    entry('1.0.1','2026-12-21','修正联盟连战中的同速出手与回合上限判定。','Corrected Speed ties and turn limits in League battles.'),
    ...baseline('模拟联盟连战，逐场检查队伍表现。','Review individual battles in a League run.')
  ],
  'sim/candy':[
    entry('1.0.1','2026-12-21','修正工厂连战中的换人、同速、僵局退出和楼层奖励模拟。换下的成员不会在同一回合回场后补行动。','Corrected switches, Speed ties, stalemate exits and reward estimates during Factory runs. Returning in the same round no longer restores a cancelled action.'),
    ...baseline('查看连续挑战的通过层数及糖果奖励。','See floors cleared and candy rewards in a continuous run.')
  ],
  'sim/underground':[
    entry('1.0.1','2026-12-21','修正地下探索的编队检查、回合上限和僵局判定。退出战斗与击败守卫分别统计。','Corrected party checks, turn limits and stalemates in Underground runs. Exiting a battle is tracked separately from defeating a guard.'),
    ...baseline('模拟地下探索，回看最高与最低层数对应的战斗。','Replay the highest and lowest Underground runs.')
  ],
  'sim/duel':[
    entry('1.0.1','2026-12-21','修正自定义对战中的同速出手与回合上限判定。','Corrected Speed ties and the turn limit in custom battles.'),
    ...baseline('选择对战双方并比较模拟结果。','Choose both sides and compare battle outcomes.')
  ],

  'tools/box':[
    entry('1.1.1','2026-12-21','旧 Box 会标出缺失的地下进度、地区归属和工厂占用信息。需要更新导出书签时，可直接查看重新导入的方法。','Older exports now flag missing Underground progress, region links and Factory assignments. Follow the import instructions to refresh your export bookmark when needed.'),
    entry('1.1.0','2026-12-21','一次导入可用于地下通道、宝可方块首领、糖果工厂和精英挑战配队。各攻略默认展示大众推荐。切换到「我的 Box」后可选择快速、标准或深度计算，结果在本机复用。','Import once for Underground, Pokéblock bosses, Candy Factory and Elite Challenges. Guides still open with public teams. Select My Box to run a quick, standard or deep search and reuse results locally.'),
    ...baseline('在本机导入和管理 Box，保留个体练度和禁用招式。','Import a Box locally with individual training levels and disabled moves.')
  ],
  'tools/win-rate':[
    entry('1.0.1','2026-12-21','修正回合制对战的同速判定和回合上限，按玩法检查编队限制。各场景的具体调整见标题旁的更新记录。','Corrected Speed ties and turn limits in turn-based battles. Team checks now follow the rules of each mode. Open the history beside a mode title for details.'),
    ...baseline('配置队伍与对战条件，比较多次模拟的结果。各玩法的更新记录在对战场景标题旁。','Configure teams and conditions and compare simulation results. Each mode has its own history beside the arena title.')
  ],
  'guide/underground':[
    entry('1.2.2','2026-12-22','我的 Box 会把可从培育屋取回的成员计入可用数量和派遣方案。入选时，在对应趟次标出要取回的宝可梦及 Box 编号。','My Box now counts Pokémon in Day Care as available for expeditions. Each trip lists the names and Box numbers of any Pokémon to collect before sending the team.'),
    entry('1.2.1','2026-12-21','修正旧 Box 因神奥地区归属而无法组队的问题。通常只需选择当前洞窟，按全天上限和在途成员已归队模拟。切换收益与省操作方案时，可预览各自的首队。','Fixed a Sinnoh region mismatch that could leave older Boxes without a team. Usually you only need to select the current caves. The plan assumes a full day with expedition members back. Preview the first team for each plan.'),
    entry('1.2.0','2026-12-21','切换到「我的 Box」，按已开启的坑洞和每日最大派遣次数安排全天队伍。可比较总收益优先和省操作优先两套方案，收益和回访次数均为估算。','Switch to My Box to plan a full day using your open slots and daily dispatch limit. Compare Yield first with Fewer visits. Rewards and visit counts are estimates.'),
    entry('1.1.0','2026-12-19','支持多个位置的替补选择与全天队伍冲突检查。','Choose replacements for multiple slots and check team conflicts across the day.'),
    entry('1.0.0','2026-12-13','按波次查看全天派遣队伍。','View daily expeditions by wave.')
  ],
  'guide/candy-factory':[
    entry('1.1.2','2026-12-22','寄养中的宝可梦也能参加工厂配队。即使可用成员都在培育屋，也能生成推荐。入选后会提示取回。','My Box can now suggest a Factory team even when all eligible Pokémon are in Day Care. The lineup shows which Pokémon to collect.'),
    entry('1.1.1','2026-12-21','我的 Box 只需选属性，自动按游戏日期和当前昼夜从第 1 层模拟新一趟。直接预览推荐队伍和每趟收益，可展开多人同速复核。','Choose a type in My Box to simulate a fresh run from floor 1. The game date and time of day are set automatically. Preview your team and rewards per run, and expand the Speed tie comparison for details.'),
    entry('1.1.0','2026-12-21','选择工厂主题和游戏日期后，用「我的 Box」规划从第 1 层开始的新一趟，查看队伍、招式调整和糖果收益。多人同速时可对比两种出手顺序的估算。','Choose the Factory type and game date. Use My Box to plan a new run from floor 1 and review the lineup, move changes and expected candy rewards. Compare two turn orders when several Pokémon tie for Speed.'),
    entry('1.0.1','2026-12-15','更新工厂的糖果奖励估算。','Updated candy reward estimates.'),
    entry('1.0.0','2026-12-14','提供 R0 和 R5 两档核心队伍。','Added core teams for R0 and R5.')
  ],
  'guide/legendary-challenges':[
    entry('1.2.1','2026-12-22','我的 Box 会在目标地区的可用成员中考虑寄养的宝可梦。主队和备选队分别列出需要从培育屋取回的成员。','My Box now considers Pokémon in Day Care when they belong to the target region. The main and alternative teams each show which Pokémon to collect.'),
    entry('1.2.0','2026-12-21','选定首领和难度，就能用我的 Box 预演尚未解锁的挑战。自动匹配限定昼夜，预览推荐首发与胜率，可展开多人同速复核。','Choose a boss and tier to try a challenge in My Box before unlocking it in the game. Day or night restrictions are matched automatically. Preview your lead and win rate, and expand Speed tie details.'),
    entry('1.1.0','2026-12-21','选定首领和难度后，可从「我的 Box」生成推荐，查看胜率、出场顺序与招式调整。多人同速时会复核主队和备选的表现。','Pick a boss and tier to generate a My Box team. Review its win rate, lineup and suggested move changes. When several Pokémon tie for Speed, compare the main team with an alternative.'),
    entry('1.0.1','2026-12-18','按捕捉队伍展示已实测的最低异色图鉴要求。','Show the lowest tested shiny Pokédex requirement for each capture team.')
  ],
  'guide/bloc-boss':[
    entry('1.1.2','2026-12-22','我的 Box 选队和复测都会纳入寄养成员。推荐队伍中如有需要从培育屋取回的宝可梦，会显示名字和 Box 编号。','My Box now includes Pokémon in Day Care when selecting and retesting teams. The recommendation lists the names and Box numbers of any Pokémon to collect.'),
    entry('1.1.1','2026-12-21','我的 Box 只需选首领，自动匹配最近一次轮换和口味。对战横幅展示推荐首发，收益和出战顺序优先显示。','Just pick a boss in My Box. The guide matches the next rotation and flavor, previews your lead against the boss and shows rewards and party order first.'),
    entry('1.1.0','2026-12-21','选择方块首领后，可用「我的 Box」按现有练度配队，查看预计方块收益、出场顺序与招式建议。大众推荐仍可使用。','Select a Pokéblock boss and use My Box to build a team at current training levels. Review expected rewards, lineup and move suggestions, or keep using public teams.'),
    entry('1.0.0','2026-12-14','按方块首领查看 R0 和 R5 核心阵容。','Compare R0 and R5 core teams for each Pokéblock boss.')
  ],
  'guide/core-growth':[entry('1.0.0','2026-12-19','列出核心成员的出战形态、适用玩法与进阶要求。','Review forms, activities and rank requirements for core team members.')],
  'guide/shiny-trade':[entry('1.0.0','2026-12-19','按稀有度和地区图鉴增量选择交换目标。','Choose trades by rarity and regional Pokédex gains.')],
  'guide/core-pokemon-pools':baseline('对照两个核心池的用途和形态清单。','Compare the two core pools and their form lists.'),
  'guide/farming':baseline('按资源需求查找挂机地点。','Compare locations for idle farming.'),
  'guide/growth-route':baseline('查看养成阶段和路线建议。','Review progression stages and route recommendations.'),
  'guide/legendary-route':baseline('从起步阶段规划传说宝可梦获取顺序。','Plan the order of legendary encounters from the start.'),
  'guide/progression-teams':baseline('按地区和章节查看开荒队伍。','Look up progression teams by region and chapter.'),
  'guide/rank-priority':baseline('对比宝可梦的进阶优先级。','Compare rank-up priorities.'),
  'guide/shiny-priority':baseline('查看优先培养的异色宝可梦。','Find shiny Pokémon to train first.'),
  'guide/shiny-rank-priority':baseline('保留旧版异色与进阶优先级，供历史对照。','Archived shiny and rank-up priorities for comparison.'),
  'guide/taste-priority':baseline('对比不同宝可梦的口味培养优先级。','Compare flavor training priorities.'),
  'guide/type-tier-list':baseline('按属性比较宝可梦强度。','Compare Pokémon by type.'),
  'guide/world-boss':baseline('查看世界首领的战斗建议。','Review World Boss battle recommendations.'),
  'reference/boss-aura':baseline('查看光环适用范围，计算首领血量与伤害系数。','Check when Boss Aura applies and calculate HP and damage multipliers.'),
  'reference/casino':baseline('查看兑换项目、代币预算和游戏奖励。','Check prize lists, token costs and game rewards.'),
  'reference/evolutions':baseline('查询进化条件和特殊形态。','Look up evolution requirements and special forms.'),
  'reference/honey-tree':baseline('查看甜甜蜜树的出现时段与宝可梦。','Check Honey Tree times and encounter pools.'),
  'reference/legendary-obtaining':baseline('查询传说与幻之宝可梦的获取条件。','Look up requirements for legendary and mythical Pokémon.'),
  'reference/mega':baseline('查看超级进化条件和可用形态。','Check Mega Evolution requirements and available forms.'),
  'reference/pokedex':baseline('检索宝可梦并查看个体资料。','Search the Pokédex and inspect Pokémon details.'),
  'reference/secrets':baseline('查看谜题条件和解法。','Check puzzle requirements and solutions.'),
  'reference/trade-market':baseline('查看当前行情、异色交换需求和愿望单规则。','Check market conditions, shiny trade demand and wishlist rules.'),
  'home/daily':baseline('展示当日异色团体战和往期名单。名单每日单独更新。','Shows today’s shiny raids and archived lineups. The roster updates separately each day.'),
  'home/safari':baseline('查看朋友狩猎轮换与倒计时。','Check the Friend Safari rotation and countdown.'),
  'home/legendary':baseline('查看传说超级团体战时段与首领。','Check Legendary Mega Raid times and bosses.'),
  'home/market':baseline('展示当前市场行情与后续变化。','See the current market and upcoming changes.'),
  'home/chapter':baseline('查看章节团体战时间表与对手。','Review the Chapter Mega Raid schedule and opponents.')
};
