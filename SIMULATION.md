# 模拟战计算原理与数据依据

本文整合本站所有战斗模拟相关功能：胜率模拟器、攻略页带入模拟、我的 Box 配队（地下通道 / 宝可方块首领 / 糖果工厂 / 精英挑战）以及世界首领「我的 Box」。每个玩法的公式、数据版本、算法步骤、已知边界和验证方式都记录在这里。

## 1. 整体结构与代码入口

模拟系统分为三层：

| 层 | 代码 | 说明 |
| --- | --- | --- |
| 战斗引擎与统计 | `docs/.vitepress/theme/utils/winModes.mjs`、`winStats.mjs`、`winCombat.mjs`、`winTimed.mjs`、`winFloors.mjs`、`winRate.mjs`、`winRouteReport.mjs`、`winClimbReport.mjs`、`winBlocReport.mjs`、`captureClock.mjs` | 生成战斗配置、计算属性、执行单场/连续战斗、汇总统计与捕获用时 |
| 独立模拟器与攻略带入 | `WinRateView.vue`、`winRate.worker.mjs`、`TeamSimulationLink.vue`、`teamSimulation.mjs`、`elitePublicSimulation.mjs`、`blocPublicSimulation.mjs`、`candySimulation.mjs`、`undergroundSimulation.mjs` | 页面手动模拟、从攻略带入公开配置、带 Box 配队结果去复测 |
| 我的 Box 配队 | `BoxTeamPanel.vue`、`boxTeam/*`、`undergroundBoxSolver.mjs`、`blocBox.mjs`、`candyBox.mjs`、`eliteBox.mjs`、`worldBossBox.mjs`、`WorldBossBoxView.vue` | 根据玩家本机导入的 Box 生成配队建议；四种玩法共用 `boxTeam` 框架，世界首领为独立页面模块 |

浏览器中的并行方式：

- 独立模拟器 `WinRateView.vue` 通过 `winRate.worker.mjs` 调用 `winRate.mjs` 的 `simulate()`，支持 100 / 1,000 / 10,000 场。
- Box 四玩法通过 `boxTeam/blockPool.mjs` 创建多个 Worker（`compute.worker.mjs` / `computeBlock.mjs`）并行执行 `simulateBatch()`；每个批次最大 100 场，主线程按任务号、导入版本、块号和种子区间校验结果。
- Box 配队搜索本身由 `recommendationClient.mjs` 启动 `recommend.worker.mjs`，运行时再按需创建计算 Worker；取消、导入变更、页面卸载都会终止任务。

## 2. 数据来源与版本

| 数据文件 | 用途 | 当前版本 |
| --- | --- | --- |
| `docs/.vitepress/data/win-rules.json` | 宝可梦基础种族值、招式与学习等级、属性克制、天气/昼夜、暴击/命中/异常状态、怒气/光环/反击/回合上限等战斗规则 | 游戏 `0.6.342` / build `89eb0ac82c` |
| `docs/.vitepress/data/win-targets.json` | 各个玩法的目标（区域、精英、联盟、对战塔、糖果工厂、地下、方块、世界首领等）与对应的 HP/倍率/步数/种子参数 | `0.6.342` / `89eb0ac82c` |
| `docs/.vitepress/data/win-reference.json` | 部分模式的历史对照样本 | `0.6.342` / `89eb0ac82c` |
| `docs/.vitepress/data/box-rules.json` | Box 解析、地区图鉴池、口味点上限/上限分布/忌口、形态对应规则 | 随 `win-rules` 同步 |
| `docs/.vitepress/data/pokemon-index.json` | 宝可梦基础资料、传说/幻之标记 | `0.6.342` |
| `docs/.vitepress/data/pokedex-full.json` / `pokedex-grid.json` | 图鉴页与模拟器间共用的基础资料 | 随版本更新 |
| `docs/.vitepress/data/world-boss.json` | 世界首领公开护盾表、捕获对策、护盾/捕获机制参数 | 游戏 `0.6.21` / build `f4cf2d402b`（2026-12-10 生成，由 `scripts/solve-world-boss.mjs` 产出） |
| 各攻略数据（`elite-*`、`bloc-boss.json`、`candy-guide.json`、`underground-*`、`league-challenges.json` 等） | 攻略页推荐队和公开预设模拟的输入 | 各自由 `scripts/build-*.mjs` / `solve-*.mjs` 生成 |
| 玩家导入的 Box | 实际等级、进阶、异色、口味点、禁用招式、地区归属、来源（盒中/地下/寄养）与自动换人设置 | `docs/.vitepress/theme/utils/box.mjs` 解析得到 |

数据一致性与版本检查：

- `winModes.mjs` 导出 `sameBuild`，要求 `win-rules.json`、`win-targets.json`、`win-reference.json` 的 `version` 与 `build` 一致；不一致时多类模式会隐藏或拒绝模拟。
- `boxTeam/request.mjs` 的 `inventory()` 校验 `box-rules.json`、`win-targets.json` 与 `win-rules.json` 同版本，不一致抛出 `RULE_MISMATCH`。
- `world-boss.json` 的公开表版本目前与战斗规则数据不同（0.6.21 对 0.6.342）；升级任一侧数据时需同时重跑世界首领数据生成与 `scripts/world-boss-box.test.mjs`（上游）、`scripts/world-boss-mybox.test.mjs`（fork 我的 Box 扩展）。
- 数据生成脚本包括 `scripts/build-win-rate.mjs`、`scripts/build-win-reference.mjs`、`scripts/solve-bloc-boss.mjs`、`scripts/solve-candy-*.mjs`、`scripts/solve-world-boss.mjs`、`scripts/solve-legend-challenges.mjs`、`scripts/solve-league-challenges.mjs`、`scripts/solve-underground*.mjs`、`scripts/solve-chapter-mega-raids.mjs` 等；校验脚本包括 `scripts/validate-*.mjs`。

## 3. 基础战斗模型

### 3.1 数值与成员合法性

独立模拟器通过 `validMember()` 检查成员：ID 存在、等级 1–100、进阶 0–`db.maxRank`、异色布尔值、异色加成 0–20% 且为 2% 的整数倍、口味与忌口合法。

`statsOf(m, tier, enemy)` 计算实际战斗属性：

```
raw(k) = floor(2 * base(k) * level / 100) + (k === 'hp' ? level + 10 : 5)
effectiveRank = (tier && rank > tier) ? tier + (rank - tier) * db.over : rank
multiplier = (1 + shinyBonus) * (m.statMult ?? 1) * (db.rank ^ effectiveRank)
stat(k) = floor(raw(k) * multiplier * tasteMultiplier(k))
```

- 异色加成：普通战斗取 Box/手动输入的 `shinyBonus / 100`；敌方取固定 `db.shinyFoe`（世界首领护盾为固定 10%，见第 7 节）。
- 口味：Box 以原始点数 `up` / 忌口 `h` 表示，经 `tasteBoost(points)` 换算为加成再减去忌口惩罚；手动/攻略配置可用百分比 `taste` / `penalty` / `tastePct` / `penaltyPct`，也可通过 `tasteEdits` 精确覆盖单项百分比。口味点公式与上限来自 `box-rules.json`。
- 连续战斗（塔/工厂/地下）的 `tier` 可能限制进阶的有效倍率，具体由 `winStats.mjs` 按玩法传入。

### 3.2 回合制战斗引擎（`winCombat.mjs`）

适用于大多数模式（精英、超级团体战、章节团体战、联盟、地区开荒、对战塔、糖果工厂、地下通道、自定义对战、世界首领捕捉）。

- 单位准备 `unit()`：按等级筛选已学招式、排除 `blacklisted`，处理 Box/手动禁招；某只宝可梦仍有可用攻击招式时排除被禁招式，全部攻击被禁或没有攻击招式时回退为原有可用招式。
- 选招 `choices()`：按属性克制倍率、本系加成（1.5×）、天气/昼夜加成、物攻/特攻与对方防御计算期望，排除无效招式，优先可造成伤害的招式；异常状态会修改物理/特殊攻防系数。命中、暴击、连击（包括 2–5 次随机次数）、附加效果与状态概率均从 `win-rules.json` 读取，伤害最低为 1。
- 异常状态：麻痹、灼伤、中毒、冰冻、睡眠、混乱等；效果命中/持续/上限、Boss 抗性衰减、每回合异常伤害以及冰冻解冻、睡眠/麻痹跳过行动均按规则表处理。电属性免疫麻痹等版本差异由 `win-rules.json` 的 `immunity` / 规则数据体现。
- 行动顺序 `turnQueue()`：按速度排序，麻痹速度 ×0.25；同速按随机插入顺序处理，支持线性与二分两种回放顺序（用于复核多人同速影响）。
- 换人与队位：`selectTeam()` 依据对当前对手的平均对位评分决定出战与后备；`autoSwitch !== false` 时按评分排序选择上场，否则保留当前在场成员；`keepSlots()` 保持已在场的格子。地下通道每场由系统自动换人。
- 敌方行为：`battlePlan()` 为目标生成敌方队伍与参数；根据目标模式（普通区域、精英、团体战、章节、联盟、世界首领捕捉等）附加光环（HP/攻击倍率由队伍强度、异色数量、等级与进阶折算）、反击招式与怒气爆发。Boss 按开战人数累积怒气，`rageTeam` 使用初始队伍人数计算，队员倒下后增速不变；状态跳过不增加怒气。部分模式（如双打/三打训练家）按规则表决定同时上场人数与随机招式选择。
- 回合上限与僵局：达到 `db.rounds` 或连续无进展触发 `db.stall` 时，按当前双方存活/剩余体力比例判定结果（塔/工厂按双方存活规模折算，严格比较）。普通战败按模式判定；地下通道的逃跑/退出算作推进路线，不计为击倒守卫。
- 统计记录 `recordParty()`：每只成员的伤害、存活、先手/换人次数、阵亡数、平均回合、捕获率等由 `winRate.mjs` 在试验循环中累加，不保存完整战斗日志到主线程。

### 3.3 限时模式引擎（`winTimed.mjs`）

- `worldboss` 护盾战：`shield(model)` 主要按战力与 20–80 秒时长模拟个人伤害。每场按固定随机流给两次状态随机数及每名队员创建 UID，再用均匀分布生成 ±10% 的浮动，伤害达标（总伤害 >= 目标伤害）计为达标场次。护盾战力与公式见第 7 节。
- `bloc` 宝可方块首领：`blockBattle(model)` 模拟整场计时战斗（默认目标表 150 秒相关配置见 `win-targets.json`）。按阶段逐步处理首领血量、轮换招式、每只队员的伤害/回复/阵亡与随机目标，支持口味、属性克制、暴击、异常状态概率；结束后按通过阶段换算普通/虹色方块等奖励。

### 3.4 随机种子与统计口径

- 随机流由 `winFloors.mjs` 的 `randomStream()` / Park–Miller 生成；每场试验使用 `seed + j`（地下通道使用独立流 `(seed+j)^0x80000000`），同一条件下固定种子可复现。
- 独立模拟支持 `runs` 为 100、1,000、10,000；模式内固定测试/验证阶段种子范围必须互不重叠（Box 调度器会校验）。
- 输出包括：胜场 `wins`、胜率 `rate`、平均回合 `avgTurns`、平均伤害 `avgDamage`、各成员伤害/存活、阵亡数、平均阵亡、胜场回合、失败原因分布、段位直方图（`depth`）、置信区间（Wilson 公式 `interval()`）、捕获相关字段（`catchRate`、`catchChance`、捕获次数期望等，来自 `captureRates()`）。
- 从攻略带入的预设模拟通常固定 `seed: 23001`、`runs: 1000`（部分测试为 100 场）；我的 Box 推荐默认快速/标准/深度分别初筛 10/30/100 场、复测 100/1000/10000 场（以 `boxTeam/statistics.mjs` 的 `budgets` 为准，特殊搜索模式有自己的候选预算）。

## 4. 胜率模拟器全部模式

入口为 `/tools/win-rate`（`WinRateView.vue`），顶部模式选择见 `SimModes.vue`。共同的请求结构为 `{mode, target, night, autoSwitch, runs, seed, team}`，不同模式附加 `tier`、`date`、`fromFloor`、`flavor`、`targetDmg`、`boost`、`enemies` 等字段。

| 模式 | 引擎/报告 | 主要输入 | 主要输出与说明 |
| --- | --- | --- | --- |
| `elite` 精英挑战 | `winCombat` + 路线报告 | 首领 ID、难度 tier 1–5、遭遇类型（`zone`/`roam`/`mega`/`chroma`/`league`/`chapterRaid`）、形态/异色对手等 | 胜率、平均回合、平均阵亡、成员伤害/存活、捕获概率；与 `challengeStage()` 的舞台选择对应 |
| `mega` 超级团体战捕捉 | `winCombat` | 超级团体战首领 | 击败率与捕获概率分开显示；可估算 1×/4× 战斗用时 |
| `chapterRaid` 章节超级团体战 | `winCombat` | 章节超进化 Boss、`shinyFoe` 标志 | 胜率/回合/成员表现；不投球，无捕获 |
| `worldboss` 世界首领护盾 | `winTimed.shield` | 队伍、`targetDmg` 最大伤害目标、`boost` ×1/×1.5/×2 | 达标率、平均伤害；固定 10% 异色且不吃口味/图鉴/招式 |
| `worldCatch` 世界首领捕捉 | `winCombat` | 队伍（阿尔宙斯 #493） | 胜率、平均回合、平均阵亡、捕获率；用作世界首领捕获配队的基础 |
| `bloc` 宝可方块首领 | `winTimed.blockBattle` + `winBlocReport` | 首领 ID、口味（`all` 或单味）、队伍 | 阶段推进、平均突破阶段、虹色/普通方块收益分布 |
| `chapter` 地区开荒 | `winCombat` + `winRouteReport` | 章节 target、队伍 | 逐节点停留位置、通关/止步战斗、成员表现 |
| `league` 精英联盟 | `winCombat` + `winRouteReport` | 地区、难度、昼夜、队伍 | 多关连战胜率、逐战表现、平均阵亡、胜场回合 |
| `tower` 对战塔 | `winCombat` + `winClimbReport` | 队伍或「我的 Box」整盒、起始层、日期/周主题、`autoSwitch` | 通过层数分布、中位数/分位点、BP 估算、止步原因；整盒模式使用练度与后备轮换规则 |
| `candy` 糖果工厂 | `winCombat` + `winClimbReport` | 属性主题、队伍或导入配置、日期、起始层 | 通过层数分布、罕见糖果/大糖果/小糖果期望、奖励节点估算 |
| `underground` 地下通道 | `winCombat` + `winClimbReport` | 单趟派遣队伍、起始层、洞窟/主题 | 单趟平均通过层数、最高/最低层复盘、守卫击败与退出统计；奖励未经完整实测校准 |
| `duel` 自定义对战 | `winCombat` | 我方队伍、1–6 名敌方成员 | 自定义对战胜利/失败、回合、伤害与存活 |

引擎内部还支持 `zone`、`chroma`、`roam`、`gym`、`event`、`raid` 等模式，用于精英舞台切换（0 阶普通/团战/游走、6 阶异色）、章节/联盟流程的对手配置、攻略数据生成以及带特殊形态/多协助团战的复测；它们不作为顶部独立模式按钮，但共享同一战斗引擎和 `battlePlan()` 分支。

特殊规则补充：

- `elite` 舞台选择：`challengeStage()` 把 0 阶映射为普通 `zone`/`roam`/`mega`，1–5 阶映射为 `elite`，6 阶映射为 `chroma`（仅有异色目标的 Boss）；代欧奇希斯的不同形态使用 `forme` 选择独立参数。
- 塔/工厂/地下的层数生成：`winFloors.mjs` 根据日期、主题/周主题和目标生成每层训练家/对手组合；`depthSummary()` 计算均值、中位数、10%/90% 分位、最低/最高层与标准差；`winClimbReport` 只重放最低层和最高层样本用于展示，不把完整回放发送到主线程。
- 模式版本与更新记录：每种 `sim/*` 模式在 `shared/feature-releases.mjs` 各自维护独立历史；游戏规则更新时按修复/兼容变化/规则不兼容升补丁/次位/主位，并在页面标题旁展示版本按钮入口。

## 5. 攻略数据带入模拟

攻略页中的「带队去模拟」通过 `TeamSimulationLink.vue` 把经过校验的请求写入 `sessionStorage`（键 `pokecatch-guide:team-sim:v1`），然后跳转到 `/tools/win-rate?from=team`；`WinRateView` 接收后允许玩家调整等级、进阶、异色加成、口味点和禁用招式，并用同一组随机种子对比原队与调整队。

公开预设请求构造器对归档数据做严格把关，防止页面展示的数据与模拟口径不一致：

- `elitePublicSimulation.elitePublicRequest()`：校验目标、6 人阵容与每条构建记录；按归档的闪光地区要求换算 `shinyBonus` 与口味点；固定战斗时间/昼夜规则（区域/团战使用夜晚判定、联盟/章节使用白天）、`autoSwitch: true`、`runs: 1000`、`seed: 23001`。
- `blocPublicSimulation.blocPublicRequest()`：仅接受公开表的 R0/R5 档位与合法口味；Lv.100，异色 R5 固定 +20% 与满单味，`runs: 1000`、`seed: 23001`。
- `candySimulation.candySimulationRequest()`：按属性主题、日期生成；R5 校验口味配置，成员 Lv.100、R5、异色 +20%。
- `undergroundSimulation`：按单趟派遣或每日样本生成 `mode: 'underground'` 请求；地下通道强制自动换人。
- `teamSimulation.mjs`：只传递合法战斗成员字段到 Worker，不转发 Box 库存、存储键或任意属性覆盖；用于 Box 配队结果「去模拟」链接（`simulationLink.mjs`）。

## 6. 我的 Box 配队体系（四种玩法）

这一部分针对 `BoxTeamPanel.vue` 承载的四种玩法：地下通道（`underground`）、宝可方块首领（`bloc`）、糖果工厂（`candy`）、精英挑战（`elite`）。世界首领的「我的 Box」是独立实现，见第 7 节。

### 6.1 输入与准入

`boxTeam/request.mjs` 的 `inventory(revision, box)` 把导入的 Box 投影为库存成员：

- 每个成员带 `key = revision + ':' + 下标`，下标为导入文件中的自有库存顺序；重新导入会产生新版本，旧计划失效。
- `boxMembers()` 为异色成员附带地区异色图鉴加成 `shinyBonus`，保留等级、进阶、来源（`box` / `under` / `daycare`）、`away` 标记、口味点（`up` / `h`）与禁用招式。
- `requestContext(input)` 决定成员是否可用与目标是否合法：
  - `night` 决定部分昼夜阶段；`context.unlocked` 等目标前置由页面/调用方提供，缺省返回 `pending`，明确未开放返回 `locked`。
  - `under` 成员在非地下或未确认归队时不可用；`daycare` 成员在普通计划中不可用；`factoryIndices`/`inCandy` 与进行中的工厂挑战按上下文排除；`away` 与 `linkTo` 决定未合流地区哪一侧可出战。
  - `context.simulation: true` 时，四玩法推荐与独立对战塔模拟按自有成员已从地下归队、从寄养取回、工厂本趟已结束计算；但地区、队伍互斥与已派位置等约束仍然生效。原始来源与练度不变。
- `orderedTeam(scope, {order, themes, fromFloor})` 校验候选队伍：队伍人数、成员是否存在、身份/形态不重复、传说位限制、同队互斥等，并生成可交给引擎的 `condition` 与规范化队伍。
- `openRequest()`（`openMoves.mjs`）在四玩法推荐时把自有成员的可用招式全部开启作为起点；导入的禁招仍保留在 Box 中，仅用于提示需要调整的内容。

### 6.2 通用调度、缓存与方案保存

- `createScheduler()`（`scheduler.mjs`）：同一候选队先做初筛再做独立复测，预算见 `statistics.mjs`：
  - 快速：初筛 10 场 / 复测 100 场
  - 标准：初筛 30 场 / 复测 1,000 场
  - 深度：初筛 100 场 / 复测 10,000 场
  - 默认初筛种子 13001、复测种子 23001；两段种子区间不能重叠；前后队使用相同种子比较，不重复累计。
- `orderedTeam`、候选生成与排序分别由各模式求解器负责；共享层只校验候选与汇总统计。
- `createBlockPool()`：内存缓存最近 16 份报告（按规则版本、导入版本、目标、设置、候选与预算区分）以及 2048 个完整样本块；切换目标或档位能复用相同计算，导入、清空 Box 或离开页面时丢弃。
- 完成的方案写入浏览器 IndexedDB（`planStore.mjs`，每个玩法保留最近 3 组），页面设置（来源、目标、档位、选择）保存在 `localStorage`（键前缀 `pokecatch-guide:box-settings` / `box-slots` 等），与导入标识、规则版本、模式、档位、目标、时段与上下文绑定；重新导入或清空 Box 后旧方案失效。
- 页面默认展示「大众推荐」；切到「我的 Box」后需要点击「生成推荐」才会开始计算，避免页面加载即占用性能。
- 规则或玩法回放口径改变时，需要同步更新 `request.mjs` 的 `version`（当前格式为 `box-team-7-open/<win版本>/<build>`），必要时调整方案存储格式 `plans-1`。

### 6.3 各模式求解器

| 模式 | 求解器 | 候选与搜索 | 目标与结果 |
| --- | --- | --- | --- |
| 地下通道 | `undergroundBoxSolver.mjs` + `undergroundBox*.mjs` | 按洞窟主题、起始层与队伍顺序生成候选；支持多趟/每日排班、分批波次、借位与好友亲密度档位比较、招式调整试验；内部使用 Worker 样本并行 | 输出单趟或全天计划（最多 10 趟），逐趟给出预计层数与最优排班；结果受 `lootVersion` 与版本标记约束；当前地下「单趟层数」模拟不把掉落收益当作实测已验证 |
| 宝可方块首领 | `blocBox.mjs` + `blocBoxCandidates.mjs` / `blocBoxRewards.mjs` | 搜索队伍顺序与招式调整；快速/标准/深的 orders 36 / 108 / 336（不同深度另有初筛样本与决选队伍数）；初筛后进行 Worker 复测 | 按方块奖励表比较普通方块与虹色方块期望；先通过阶段采样估计收益，再用同种子复测；同时校验方块日历中的首领与口味是否匹配日期 |
| 糖果工厂 | `candyBox.mjs` + `candyBoxSearch.mjs` / `candyBoxRewards.mjs` | 搜索队伍顺序、替换与招式编辑；快速/标准/深度的候选数 24 / 60 / 144，关闭自动换人时增加换人候选，候选筛选后进入 Worker 复测 | 按 `rare`（罕见糖果）/ `xl` / `big` 等指标比较，返回候选方案对应的期望资源；校验今日主题与已挑战状态 |
| 精英挑战 | `eliteBox.mjs` + `eliteBoxCandidates.mjs` / `eliteBoxGate.mjs` | 按精英关卡门禁（是否持有目标、已过最高难度、前置难度、开放时段、形态/Mega 等上下文）过滤；搜索队伍顺序与招式调整；快速/标准/深度候选预算 24/72/180 orders 等；支持双人同速复核与单人招式试验 | 以胜率为首要指标，无胜场时比较平均伤害，胜场相同时比较平均胜场回合、改动数量与队伍序号；输出局数、胜率、回合、成员统计及调整建议 |

各求解器在 `recommendationReport()`（`openMoves.mjs`）中统一包装为 `status`、`plans`/`recommended`/`recommendation` 等页面报告；`BoxTeamPanel.vue` 根据模式选择展示不同结果组件，并通过 `simulationLink.mjs` 提供「去模拟」链接。

### 6.4 练度规划（神兽战与精英战）

`EliteTrainingPlan.vue` 位于「我的 Box」推荐结果下方，计算模块为 `boxTrainingPlan.mjs`，在 `boxTrainingPlan.worker.mjs` 中执行，避免阻塞页面。它以当前 Box 推荐队（含已接受的招式调整）为起点，回答「还差多少练度、下一步该练谁」：

1. 目标通关/击败率可选 80% / 95% / 99%，默认 80%（与公开榜单的 80 胜稳定线一致）。
2. 候选升级只考虑等级与进阶：每只成员按下一整十级（至 Lv.100）与进阶 +1 / +2 / 满 R5 生成候选，不修改口味、招式、异色或队伍顺序。
3. 同一轮候选全部使用固定种子 `23001` 的 100 场 `simulateBatch()`；按「胜率增益 / 估算培养成本（等级 1 点、进阶 25 点）」贪心选出下一步，再基于新队伍重复生成候选，最多 8 步。
4. 对初始队伍与最终队伍分别用固定种子 `33001` 做 1,000 场复测，显示当前与规划后胜率、下一步优先培养对象、逐步练度变化和最终目标。

边界：贪心搜索只寻找单步等级/进阶升级，不保证全局最优，也不替代换队或补招式调整；100 场初筛与 1,000 场复测都有抽样波动。对应功能版本为 `guide/legendary-challenges 1.11.0`，测试见 `scripts/box-training-plan.test.mjs`。同一规划引擎也被世界首领阿尔宙斯捕获战复用，见 7.3.1。

### 6.5 带队去模拟与导入配队

- `TeamSimulationLink.vue` 把配队请求写入 `sessionStorage` 的 `pokecatch-guide:team-sim:v1`，再跳转到 `/tools/win-rate?from=team`。`WinRateView` 先用上游 `worldBossTransfer.mjs` 的 `receiveWorldTeam()` 识别 `worldboss` / `worldCatch` 请求（校验目标 `#493`、`night: false`、种子、场次、`autoSwitch`、护盾 `targetDmg`/`boost` 与合法队伍并剥离库存字段），再用 `teamSimulation.mjs` 的 `receiveTeam()` 处理四种 Box 玩法；两者读取一次后都立即删除。世界首领捕获战的「我的 Box」结果通过该入口把捕获队带队去模拟。
- 胜率模拟的「导入配队」使用 `teamImport.mjs` 的 `parseTeamText(text, { maxSize })`：忽略首行标题（标题中含 `·` 且不含 `/` 等分隔符时整行忽略），按 `/`、逗号、分号、竖线、制表符或换行拆分成员；名称支持中英文、`#编号`、形态全名（如 `代欧奇希斯（攻击形态）`）以及 JSON 数组 / `team` / `mons`。括号内解析 `Lv.`、`R`、`闪`/`S`/`★`、`图鉴`/`Dex +X%`、口味属性（正负百分比按 `tasteBoost` 反函数换算为加点点数，非 20% 的单项减成保留百分比配置）与 `禁用`/`Disable` 招式（用中英文招式字典反查招式 key）。单次最多导入 `modeLimit` 只（通常 6），重复或超出上限的成员计入提示。


## 7. 世界首领「我的 Box」

同步上游 v0.19.0 后，世界首领页（`WorldBossView.vue`）采用上游新版大众推荐（`world-teams.json` 的破盾三队与捕捉队，并带 `WorldBossLink` 带队模拟）；「我的 Box」仍使用 fork 的独立组件 `WorldBossBoxView.vue`，计算模块沿用 fork 原路径 `worldBossBox.mjs`（同一模块内同时保留上游 `worldRequest` / `worldKey` / `solveWorld` 与 fork 的护盾/捕获计算；上游 `worldBossCapture.mjs`、`worldBossShield.mjs`、`WorldBossBox.vue` 等保留给上游库与测试；fork 自有测试改名 `world-boss-mybox.test.mjs`）。它不属于通用 `boxTeam` 四玩法调度器，直接使用 Box 数据、世界首领机制参数与 `winRate.simulate()`。

### 7.1 成员筛选与地区归属

`worldBossRoster(box, linkTo, revision)`：

1. 由 `boxMembers(box)` 读取成员（附带地区异色图鉴加成、口味点与禁招）。
2. 排除阿尔宙斯本体及形态：`#493` 与 `#49301`–`#49399`。
3. 按神奥地区归属过滤：仅保留 `member.away === (linkTo === 'sinnoh')` 的成员。`linkTo === null` 使用非 `away` 成员；`linkTo === 'sinnoh'` 使用 `away` 成员。
4. 地区归属由 `sideForSimulation(box, 'sinnoh')` 推断；旧版分两地 Box 无法判断时，面板询问「原有地区 / 正在连接的新地区」，保存到本机设置 `worldboss/choice`。

在途、寄养和工厂成员按已归队计算；面板对此有说明。捕获模拟使用 Box 的口味/异色加成，护盾战力忽略口味、招式与地区图鉴加成。

### 7.2 护盾阶段计算

#### 7.2.1 单只战力

依据 `winTimed.mjs` 的 `shield()` 与公开护盾表 `WorldBoss.power`：

```
attack = max(base.atk, base.spa)
raw = floor(2 * attack * level / 100) + 5
shinyMultiplier = (shiny 且非传说/幻之) ? (1 + db.shinyFoe) : 1
power = floor(raw * shinyMultiplier * db.rank ^ rank)
```

其中 `db.shinyFoe = 0.1`（异色固定 +10%，不受地区异色图鉴影响）、`db.rank = 1.15`、`rank` 为 Box 进阶阶数（0–5）。传说/幻之按普通色计算，与公开表「传说使用普通色」和自选试算器一致。`wbPower()` 已按 `world-boss.json` 的 `powerRanking` 验算，例如战槌龙 #409 在 Lv.100 时 `R0=335 / 异色R0=368 / 闪R1=423 / 闪R2=487 / 闪R5=741`。

#### 7.2.2 18 人选取与去重

`buildShieldPlan(roster, boost)`：

1. 计算 `power`、`maxOff = max(atk, spa)` 与攻击侧重（`atk` 或 `spa`）。
2. 按 `power` 降序、`maxOff` 降序、ID 升序、成员 key 升序排序。
3. 依次取前 18 只；同一 `beingOf({...member, shiny:false})` 只取 1 只；超级进化形态在 `beingOf` 中都归为 `mega`，因此 18 人中至多一只 Mega 形态。
4. 不足 18 只时按实际人数分轮并返回 `shortfall = 18 - selected.length`，面板提示。

#### 7.2.3 时长、伤害与追赶倍率

依据 `world-boss.json` 的 `mechanics`：

| 参数 | 值 | 含义 |
| --- | --- | --- |
| `runS` | 60 | 基准时长 |
| `refPower` | 1300 | 基准战力 |
| `runExp` | 0.5 | 战力开方成长 |
| `minS` / `maxS` | 20 / 80 | 时长上下限（80 秒封顶） |
| `capPowerThreshold` | ≈2311.11 | 单队战力达到该值时时长封顶 80 秒 |
| `spread` | 0.1 | 期望伤害 ±10% 区间 |
| `boostThresholds` | 全服进度 <80% 触发 ×1.5，<50% 触发 ×2 | 追赶倍率 |

对任意一队战力 `powers`（`boost` 为 ×1/×1.5/×2）：

```
sumPower = Σ powers
duration = clamp(60 * (sumPower / 1300) ^ 0.5, 20, 80)
expected = Σ round(power_i * duration * boost)
minDmg   = Σ round(power_i * duration * boost * 0.9)
maxDmg   = Σ round(power_i * duration * boost * 1.1)
```

口味、招式、属性克制、速度、双防、地区异色图鉴均不参与护盾计算；追赶倍率线性放大每轮伤害，不改变时长。`teamDamage()` 为纯函数实现。

#### 7.2.4 三轮分队与均衡

`splitShieldTeams(picks, boost)`：

1. 按战力降序贪心放入三队（每队最多 6 只），放入时避开同队冲突组合 `TEAM_APART`（`#643 ↔ #64602`、`#644 ↔ #64601`）；放不下时补入仍空位的队伍。
2. 以三轮期望总伤害之和为目标，重复 2-opt 队间互换与 3 路轮换搜索，最多 80 轮迭代，只在总伤害严格提高且交换后无冲突时接受。
3. 结果按每队期望伤害降序排列；`gain = 均衡后总伤害 - 贪心总伤害`，`gain > 0` 时面板显示均衡增益。

切换追赶倍率会重新计算伤害与分队；`boost` 保存在本机设置 `worldboss/boost`。护盾结果是确定性公式计算，可直接与游戏面板对照。

### 7.3 捕获阶段计算

捕获阶段使用 `mode: 'worldCatch'`、目标 `#493`，调用 `winRate.mjs` 的 `simulate()`：

- 对手与机制：阿尔宙斯 Lv.100、HP 15356；`win-targets.json` 的 `world` 提供 `hp: 3.9`、`power: 0.8`、怒气招式 `judgment`、`exp: 0.5`、`size: 6`、单胜捕获率 `1%`；无树果和大师球保底。
- 我方数值：使用 Box 实际等级、进阶、异色、地区异色加成、口味点、禁用招式与 `autoSwitch` 设置。
- 固定种子 `23001`，每次评估 100 场；所有候选队伍使用同一段种子，便于横向比较，结果可复现但受 100 场抽样波动影响。

`recommendCaptureTeam(roster, {seed, runs, poolLimit, autoSwitch})` 的贪心步骤：

1. **候选池预筛**（默认最多 40 个形态家族）：按 `capturePotential` 排序，同一 `beingOf` 家族只保留潜力最高的一只（避免多种 Mega / 形态占满名额）。物种在公开 `counterPool` 中时取公开 `soloScore`；否则用 `15 * max(atk, spa) + 8 * ((hp/2 + def + spd)/2.5)`，并按对一般属性阿尔宙斯的属性适配加权（幽灵免疫一般 ×1.6、抗一般 ×1.15、格斗克制一般 ×1.4 等），再乘 `level/100`、非传说异色的 `1.1` 与 `1.15^rank`。仅用于限制参与模拟的数量。
2. **合法队伍**：最多 6 只、ID 不重复，并通过 `partyIssue('zone', team)`（形态/身份与 `TEAM_APART` 检查；不额外套用公开表的「最多 1 传说」筛选）。
3. **逐只贪心与单只替换**：最多 6 轮；每轮对候选池中所有还能加入的成员分别组成临时队并 `simulate` 100 场。有胜场时按 `[胜率, -平均回合, 平均伤害]` 选最优；全部 0 胜时改用 `[胜率, 平均伤害, -平均回合]`，避免把「更快战败」当成优点。选中者固定进入队伍后，再用剩余候选对 6 个位置做最多 2 轮单只替换，只接受评分严格提高的交换，减少贪心路径造成的次优停滞。
4. **输出**：最终队伍、最后一次模拟统计（`rate`、`avgTurns`、`avgDamage`）、种子与场次。

面板显示模拟胜率 `rate * 100%`、平均回合 `avgTurns`、预估捕获场次 `round(100 / rate)`（单场胜率 `rate`、每次胜利独立 1% 捕获，故期望 100 场胜利，需战斗约 `100/rate` 场；公开页面中的 P50/P90/P95 是所需胜场数，不是战斗场次）。捕获配队需点击「生成捕获配队」显式触发，重新导入、切换地区归属或卸载组件会清空旧结果。

#### 7.3.1 捕获胜率条件与养成路线

`WorldBossCapturePlan.vue` 显示在捕获配队结果下方，读取 `captureRequest()` 同一份 100 场模拟统计（`avgSteps`、`rate`），把「在有限捕获期内靠 1% 单胜捕获率拿到目标累计概率」换算为所需胜率，并用同一练度规划引擎给出升级路线：

1. 单场耗时：`captureStepMs(speed)`，4× 时 `2800 / 2.5 = 1120 ms/步`，1× 时 `2800 ms/步`；`captureBattleTime(stats, speed)` 给出 `battleSeconds = avgSteps * stepMs / 1000`。统计数据缺少 `avgSteps` 时返回 `no-data`。
2. 所需胜场：`world-boss.json` 的 `mechanics.catchP50Wins / catchP90Wins / catchP95Wins` = 69 / 230 / 299，分别为 50% / 90% / 95% 累计捕获概率所需胜场（按 1% 单胜捕获率、每次胜利独立重复计算）。
3. 期限内最多场次：`maxBattles = floor(windowHours * 3600 / battleSeconds)`，窗口可选 24 小时捕获期或 8 小时离线补算（`catchHours` / `offlineHours`）。
4. 所需胜率：`requiredRate = requiredWins / maxBattles`；若 `maxBattles < requiredWins` 则即使全胜也无法达标，返回 `impossible`。当前预计捕获概率：`captureChance(rate, maxBattles, catchRate)` → `expectedWins = max(0, rate * maxBattles)`，`chance = 1 - (1 - catchRate) ^ expectedWins`。
5. 养成路线：点击「生成养成路线」后在 `boxTrainingPlan.worker.mjs` 中调用 `buildTrainingPlan()`，额外传入 `target = { requiredWins, windowSeconds, stepMs }`：
   - 目标改为期限内预计胜场 `expectedWins = rate * maxBattles(avgSteps)`，避免「胜率涨了但场次变少导致预计胜场下降」的误导；达到 `requiredWins` 即视为满足捕获条件。
   - 候选仍是每只成员的下一整十级 / Lv.100 与进阶 +1 / +2 / R5；每轮 100 场（种子 `23001`）用 `simulate()` 计算 `rate` 与 `avgSteps`，按「预计胜场增益 / 培养成本」贪心选一步，最多 8 步。
   - 当所有候选的预计胜场增益都不大于 0（典型为模拟胜率仍为 0、单步升级还看不到胜场）时，改用平均战斗步数增量 / 成本作为后备进展指标，直到首次胜场出现后再切回预计胜场。
   - 最终用固定种子 `33001` 的 1,000 场复测计算 `met`（预计胜场是否达到 `requiredWins`）、`baselineGoal` / `finalGoal`（按各自平均步数重新折算的所需胜率）以及规划后捕获概率。
6. 规划结果同时返回每个步骤的 `gain`（初筛胜率增量）、`auxGain`（平均步数增量）与 `screenSteps`，面板按实际发生变化展示；测试见 `scripts/box-training-plan.test.mjs`（`capture training plan advances even while the win rate is still zero`）与 `scripts/world-boss-mybox.test.mjs`。

### 7.4 世界首领边界与限制

1. 护盾为确定性公式；捕获为 100 场抽样模拟，换种子或增加场次可能改变排序。
2. 捕获队采用候选池前 40 个形态家族 + 逐只贪心 + 单只替换，属于启发式近似最优；不保证全局最优 6 人组合，也不包含树果、临时换人策略或临时修改招式（使用 Box 现有禁招）。
3. 护盾对传说/幻之忽略异色系数；Box 中异色传说仍显示异色标记但不加 10% 战力。
4. 护盾只按形态身份去重，不套用公开池的「纯非传说 / 神奥及以前」等筛选。
5. 在途/寄养/工厂成员按已归队计算，不模拟「当日已出战休息到次日」的占位。
6. 公开护盾数据版本（0.6.21）与战斗规则数据版本（0.6.342）当前不同；升级任一数据前重跑第 9 节验证。
7. 分两地旧 Box 需先选择神奥归属，未选择前不生成配队。

## 8. 捕获用时与概率（`captureClock.mjs`）

`captureClock(condition, stats, {speed})` 将模拟得到的平均战斗步数、胜率 `rate` 与单胜捕获率 `catchRate` 换算为用时估计：

- 仅对已审计构建启用（当前包含 `0.6.292/34d9d7d808`、`0.6.31/3414d6b575`、`0.6.311/3d4b31f6fd`、`0.6.313/9e78ef7b17`、`0.6.32/d26d21e3d6`、`0.6.33/85caf67db8`、`0.6.341/2211e63b0a`、`0.6.342/89eb0ac82c`、`0.6.332/e2057e16bb`，其中带 SHA256 校验的构建需摘要一致）；其他构建或不在范围内的目标返回 `unsupported`。从 `0.6.33` 起，普通静态首领的失败投球会累计保底进度（`LEGEND_PITY`）。
- 每步基础耗时 `2800 ms`；4× 速度使用 `SPEED_PACE[4] = 2.5`，即每步 `2800 / 2.5 = 1120 ms`。战斗步数与「Elapsed」字段分别处理 `battleStart` 与结算刻的差异。
- 支持目标范围：普通区域 `zone`（tier 0）、超级团体战 `mega`、异色 `chroma`、游走 `roam`、章节团体战 `chapterRaid`、世界首领捕捉 `worldCatch`；部分目标有昼夜/轮换门禁标记（`gates`）。
- 特殊状态：`chapterRaid` 不投球（`no-throw`）；`roam` 为游走目标；`worldCatch` 受世界首领窗口限制；初始队伍进入部分区域的 `approach` 节点需要额外步骤（`approach`）。
- 连续捕获期望：命中率 `q = rate * catchRate`；胜利并结算后若失败需重新进入循环；普通区域失败可能消耗一次区域循环（静态全灭/漏球），而精英等模式的直接战败立即重置；公式区分这两种情况，无法确认的旧平均步数返回 `unknown-retries` 边界而非虚假置信区间。`expectedSteps = avgSteps / q + loops`，`loops = max(0, 1 - q - directDefeats/n) / q`。

## 9. 验证与维护清单

### 9.1 本地产物验证命令

```bash
# 世界首领我的 Box：公式、地区归属、分队均衡、捕获模拟与独立复算
node --test scripts/world-boss-box.test.mjs scripts/world-boss-mybox.test.mjs

# 功能版本登记与日期/顺序校验
node --test scripts/win-rate-feature-versions.test.mjs

# 主要模拟引擎/Box 配队/攻略带入测试（完整环境包含本地引擎时）
node --test scripts/win-rate*.test.mjs scripts/box-team*.test.mjs scripts/box-*.test.mjs \
  scripts/elite-public-simulation.test.mjs scripts/bloc-public-simulation.test.mjs \
  scripts/candy-sim-entry.test.mjs scripts/team-simulation.test.mjs scripts/team-import.test.mjs scripts/capture-clock.test.mjs \
  scripts/capture-metrics.test.mjs scripts/world-boss-box.test.mjs scripts/world-boss-mybox.test.mjs

# 数据生成/校验脚本示例
node scripts/validate-world-boss.mjs
node scripts/validate-mega-raid-challenges.mjs
node scripts/validate-league-challenges.mjs
node scripts/validate-legend-challenges.mjs
```

说明：单靠独立站点仓库克隆时，部分测试（如涉及原生游戏引擎的 `box-team-native` 或 `sim/core/engine.mjs` 的历史复核）会因缺少父级 `sim` 引擎目录而失败；这类失败不是站点代码回归。生产构建统一使用：

```bash
CODEBUDDY_SAFE_DELETE_ENABLED=0 NODE_OPTIONS=--max-old-space-size=6144 npm run build
```

（`CODEBUDDY_SAFE_DELETE_ENABLED=0` 用于避免 IDE 终端的安全删除守卫在清理 VitePress 临时目录时误拦，线上构建不需要。）

### 9.2 升级/改动时的检查顺序

1. 更新游戏数据与 `win-rules.json` / `win-targets.json` / `win-reference.json` / `box-rules.json`（及对应的 `world-boss.json`、攻略公开数据），运行对应的 `solve-*.mjs` / `build-*.mjs` 生成脚本。
2. 若玩法机制、判定顺序、选招、异常状态、怒气、奖励口径或界面结果口径变化，按 `shared/feature-releases.mjs` 规则更新对应 `sim/*` / `guide/*` / `tools/*` 的功能版本与中英文说明，不要把草案写成已上线版本。
3. 运行该玩法及相关引擎测试；改动 `boxTeam/request.mjs` 的规则时更新 `version`，改动方案存储结构时同步调整 `planStore` 格式。
4. 运行生产构建并确认页面结果、移动端布局与更新记录按钮。

## 10. 参考与历史研究资料

- 地下通道历史求解与排班研究：`scripts/UG-DEVELOPMENT-HANDOFF.md`、`scripts/UG-OPENING-V3.md`、`scripts/UG-WALL-V4.md`。
- 抓捕/团战数据复核记录：`scripts/capture-0247.md`、`scripts/elite-dex-101.md`。
- Box 配队接口与验收样例：`docs/.vitepress/theme/utils/boxTeam/README.md`。
- 本 fork 额外改动清单与同步注意事项：`FORK-DIFF.md`。
