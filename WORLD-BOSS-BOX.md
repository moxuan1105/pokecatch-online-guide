# 世界首领「我的 Box」配队模拟说明

本文记录世界首领页「我的 Box」配队的计算原理、数据依据、算法步骤与已知边界。对应实现：

- 页面入口：`docs/.vitepress/theme/components/WorldBossView.vue`（「大众推荐 / 我的 Box」切换）
- 面板组件：`docs/.vitepress/theme/components/WorldBossBoxView.vue`
- 计算模块：`docs/.vitepress/theme/utils/worldBossBox.mjs`
- 测试：`scripts/world-boss-box.test.mjs`
- 功能版本：`shared/feature-releases.mjs` → `guide/world-boss` `1.1.0`

## 1. 数据来源与版本

| 来源 | 用途 | 当前版本 |
| --- | --- | --- |
| `docs/.vitepress/data/world-boss.json` | 世界首领机制参数、公开护盾表与捕获对策表、捕获阶段参数 | 游戏 `0.6.21` / build `f4cf2d402b`（2026-12-10 生成，由 `scripts/solve-world-boss.mjs` 产出） |
| `docs/.vitepress/data/win-rules.json` | 宝可梦基础种族值、属性克制、招式、等级/进阶/异色倍率、战斗判定 | 游戏 `0.6.313` / build `9e78ef7b17` |
| `docs/.vitepress/data/win-targets.json` | 捕获战目标（阿尔宙斯 #493）与 `world` 配置（HP/倍率/捕获率等） | `0.6.313` / `9e78ef7b17` |
| `docs/.vitepress/data/pokemon-index.json` | 传说/幻之判定（用于世界首领战力规则） | `0.6.313` |
| `docs/.vitepress/data/box-rules.json` | Box 解析、地区图鉴与口味规则 | 随 `win-rules` 同步 |
| 玩家导入的 Box | 实际等级、进阶、异色、口味点、禁用招式、地区归属、自动换人开关 | `docs/.vitepress/theme/utils/box.mjs` |

公开护盾数据由 `scripts/solve-world-boss.mjs` 使用游戏数据生成，校验脚本为 `scripts/validate-world-boss.mjs`。页面中的「大众推荐」展示的是这批公开预设；「我的 Box」不套用公开预设的固定档位（裸 R0、异色 R0、闪·R1/R2/R5）和 Lv.100 假设，而是使用玩家 Box 中每只宝可梦的实际字段。

## 2. 成员筛选与地区归属

`worldBossRoster(box, linkTo, revision)` 负责生成可用于世界首领的成员：

1. 由 `boxMembers(box)` 读取成员，附带该成员的实际异色图鉴加成（`shinyBonus`）。Box 解析时已校验宝可梦 ID、等级、进阶、异色、来源、地区标记、口味与禁用招式。
2. 排除阿尔宙斯本体及其全部形态：`isBoss(id)` 判断 `#493` 与 `#49301`–`#49399`。世界首领的 Boss 是阿尔宙斯，不参与我方护盾名单。
3. 按神奥地区归属过滤：只有满足 `member.away === (linkTo === 'sinnoh')` 的成员可用。
   - `linkTo === null`（未合流新地区）：使用非 `away` 成员。
   - `linkTo === 'sinnoh'`（新地区为神奥）：使用 `away` 成员。
4. 地区归属由 `sideForSimulation(box, 'sinnoh')` 推断：已有 `linkTo` 时直接采用；无 `away` 成员视为 `null`；存在 `away` 成员但旧文件未记录 `linkTo` 时返回 `undefined`，面板会像精英挑战一样询问「原有地区 / 正在连接的新地区」，选择保存在本机设置 `worldboss/choice`。

在途（`under`）、寄养（`daycare`）和工厂成员按已归队计算，不因临时占用被排除；面板中有对应说明。捕获模拟会使用 `boxMembers` 产生的口味点（`up` / `h`）与异色图鉴加成（`shinyBonus`）；护盾战力则忽略口味、招式和地区图鉴加成（见下节）。

## 3. 护盾阶段计算

### 3.1 成员战力

依据 `winTimed.mjs` 的 `shield()` 与公开护盾表 `WorldBoss.power`，单只宝可梦的护盾战力为：

```
attack = max(base.atk, base.spa)
raw = floor(2 * attack * level / 100) + 5
shinyMultiplier = (shiny 且非传说/幻之) ? (1 + db.shinyFoe) : 1
power = floor(raw * shinyMultiplier * db.rank ^ rank)
```

其中 `db.shinyFoe = 0.1`（异色固定 +10%，与地区异色图鉴无关）、`db.rank = 1.15`、`rank` 为 Box 中的进阶阶数（0–5）。传说与幻之宝可梦按普通色计算（`pokedex[id].legendary || mythical` 时忽略异色系数），与公开护盾表「传说使用普通色」及自选试算器一致。`wbPower()` 的返回值直接对照 `world-boss.json` 的 `powerRanking` 验算：例如战槌龙 #409 在 Lv.100 时 `R0=335 / 异色R0=368 / 闪R1=423 / 闪R2=487 / 闪R5=741`，测试 `scripts/world-boss-box.test.mjs` 已逐项断言。

### 3.2 18 人选取与去重

`buildShieldPlan(roster, boost)` 的步骤：

1. 为每只成员计算 `power`、`maxOff = max(atk, spa)` 与攻击侧重（`atk` 或 `spa`）。
2. 按 `power` 降序、`maxOff` 降序、ID 升序、成员 key 升序排序。
3. 依次取前 18 只；同一 `beingOf({...member, shiny:false})` 只取 1 只（同一形态/同系身份不重复；超级进化形态在 `beingOf` 中同属 `mega`，因此 18 人中至多一只 Mega 形态）。
4. 可用成员不足 18 时保留实际人数，并返回 `shortfall = 18 - selected.length`，面板提示「按现有成员分轮」。

### 3.3 队伍时长、伤害区间与追赶倍率

依据 `world-boss.json` 的 `mechanics`：

| 参数 | 值 | 含义 |
| --- | --- | --- |
| `runS` | 60 | 基准时长 |
| `refPower` | 1300 | 基准战力 |
| `runExp` | 0.5 | 战力开方成长 |
| `minS` / `maxS` | 20 / 80 | 时长上下限（80 秒为封顶） |
| `capPowerThreshold` | ≈2311.11 | 单队战力达到该值时时长封顶 80 秒 |
| `spread` | 0.1 | 期望伤害 ±10% 区间 |

对任意一队战力列表 `powers`（`boost` 为追赶倍率 ×1 / ×1.5 / ×2）：

```
sumPower = Σ powers
duration = clamp(60 * (sumPower / 1300) ^ 0.5, 20, 80)
expected = Σ round(power_i * duration * boost)
minDmg   = Σ round(power_i * duration * boost * 0.9)
maxDmg   = Σ round(power_i * duration * boost * 1.1)
```

这对应页面说明的机制：战力越高时长越长，但封顶 80 秒；口味、招式、属性克制、速度、双防、地区异色图鉴和 Lv.100 之外的固定档位均不参与护盾战力计算。追赶倍率直接线性放大每轮伤害，不改变时长。`teamDamage()` 是这部分的纯函数实现。

### 3.4 三轮分队与均衡

`splitShieldTeams(picks, boost)` 把最多 18 只成员分到最多 3 队（每队最多 6 只）：

1. 按战力降序贪心放入三队，放入时避开与同队冲突的形态组合（`TEAM_APART`：`#643 ↔ #64602`、`#644 ↔ #64601`，与页面自选试算器的限制一致）。放置不下时优先补入仍有空位的队伍。
2. 以「三轮期望总伤害之和」为目标，反复进行 2-opt 队间互换和 3 路轮换搜索，最多 80 轮迭代；仅接受使总伤害严格提高且交换后各队无冲突的调整。
3. 结果按每队期望伤害降序排列；`gain = 均衡后总伤害 - 贪心总伤害`，`gain > 0` 时面板显示均衡分队多出的伤害。

分队只在单次计算出结果，切换追赶倍率会重新计算伤害与最优分队。护盾阶段的 `boost` 保存在本机设置 `worldboss/boost`。

## 4. 捕获阶段计算

捕获阶段选择 `mode: 'worldCatch'`、目标 `#493`，调用 `docs/.vitepress/theme/utils/winRate.mjs` 的 `simulate()`（标准回合制战斗模型 `winCombat.mjs`，数据见 `win-targets.json` 的 `world` 与 `win-rules.json`）：

- 对手与机制：阿尔宙斯 Lv.100、HP 15356；`world` 配置提供光环保底倍率 `hp: 3.9` / `power: 0.8`、怒气招式 `judgment`、`exp: 0.5`、`size: 6`、每战后单胜捕获率 `1%`（`world.catch = 0.01`）。无树果、无大师球保底。
- 我方数值：使用 Box 中每只成员的实际等级、进阶、异色、异色图鉴加成、口味点、禁用招式和 `autoSwitch` 设置；`unit()` 会根据等级学习招式并按 Box 禁用列表排除，`statsOf()` 应用口味与异色加成，`fight()` 执行光环/反击/速度与状态等判定。
- 种子与次数：固定种子 `23001`，每次评估 100 场；每个候选队伍使用同一段种子，便于横向比较。结果可复现，受 100 场抽样误差影响。

### 4.1 候选池与逐只贪心选拔

`recommendCaptureTeam(roster, {seed, runs, poolLimit, autoSwitch})`：

1. **候选池预筛**（最多 24 只）：按 `capturePotential` 排序。
   - 若物种在公开 `counterPool` 中，取公开 `soloScore`；
   - 否则用估算分 `15 * max(atk, spa) + 8 * ((hp/2 + def + spd) / 2.5)`；
   - 再乘 `level / 100`、非传说异色的 `1.1`、以及 `1.15 ^ rank`。
   - 这一步只是限制参与模拟的候选数量（避免 Box 很大时计算过久），不是最终判据。
2. **合法队伍约束**：每次加入新成员时要求队伍不超过 6 只、ID 互不重复，并通过 `partyIssue('zone', team)` 校验（身份/形态不重复、`TEAM_APART` 冲突检查；不额外套用公开表的「最多 1 传说」筛选，仅遵守游戏队伍合法性）。
3. **逐只贪心**：重复最多 6 轮；每轮把候选池中所有还可加入的成员分别与当前队组成临时队伍，调用 `simulate` 跑 100 场，按 `[胜率, -平均回合数, 平均伤害]` 取最优；选中的成员固定进入队伍，直到 6 只或没有合法候选。
4. **输出**：返回最终队伍（Box 成员原始数据）、最后一次模拟的统计（`rate` 胜率、`avgTurns` 平均回合、`avgDamage` 平均伤害）、种子与模拟场次。

面板显示：

- 模拟胜率：`rate * 100%`
- 平均回合：`avgTurns`
- 预估捕获场次：`round(100 / rate)`。推导：单场胜率为 `rate`，每次胜利独立有 1% 捕获概率，因此累计捕获所需的期望胜场为 `100` 场，所需战斗场次期望为 `100 / rate`（此处的 100 是「期望 100 场胜利」，与页面公开数据的 `catchExpectedWins = 100` 一致；页面另列的 P50/P90/P95 是达到累计概率 50%/90%/95% 所需胜场数，不是战斗场次）。

捕获生成是显式按钮操作（「生成捕获配队」），不会在切换页面或导入 Box 时自动长时间占用主线程；重新导入、切换地区归属或组件卸载会清空旧结果。固定种子与贪心结果在相同 Box、相同设置下可重复。

## 5. 边界与已知限制

1. 护盾阶段是确定性公式计算，结果可直接对照游戏面板；捕获阶段是抽样模拟，100 场的胜率和回合数存在统计波动，换种子或增加场次可能得到不同的最优成员顺序。
2. 捕获队使用贪心逐只加入与候选池前 24 名的启发式，属于近似最优；不保证全局最优 6 人组合，也不包含树果、换人策略调整或招式自定义编辑（直接使用 Box 现有禁招设置）。
3. 护盾战力对传说/幻之忽略异色系数，沿用公开护盾表与页面自选器的约定；Box 中的实际异色传说仍会显示异色标记，但战力不加 10%。
4. 护盾选取只按单一形态身份去重，不额外检查公开选池使用的图鉴池限制（非传说/神奥前非传说）；因此玩家 Box 中符合地区归属的成员均可参选。
5. 在途、寄养、工厂成员按已归队计算，不会模拟「当日已出战休息到次日」的占位；这是面向下一次 3 轮排班的规划。
6. 公开护盾数据版本（`world-boss.json` 0.6.21）与战斗规则数据版本（`win-rules.json` 0.6.313）当前不同；升级任一侧数据后应先运行 `scripts/world-boss-box.test.mjs`、`scripts/validate-world-boss.mjs` 与构建验证。
7. 地区归属不明的旧 Box 会要求玩家先选择神奥归属，未选择前不生成配队。

## 6. 验证清单

- `node --test scripts/world-boss-box.test.mjs`：校验战力公式与公开表、地区归属与阿尔宙斯排除、18 人分队与 80 秒均衡、伤害区间公式、捕获模拟的确定性与独立复算一致性。
- `node --test scripts/win-rate-feature-versions.test.mjs`：校验 `guide/world-boss 1.1.0` 功能版本记录及日期顺序。
- `CODEBUDDY_SAFE_DELETE_ENABLED=0 npm run build`：确认页面与客户端打包通过。
