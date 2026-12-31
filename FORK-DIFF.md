# Fork 与上游原站的差异说明

本仓库是 `moxuan1105/pokecatch-online-guide`，fork 自上游原站 `EEEEEEEEdison/pokecatch-online-guide`。

- 上游地址：`git@github.com:EEEEEEEEdison/pokecatch-online-guide.git`
- 本 fork 地址：`git@github.com:moxuan1105/pokecatch-online-guide.git`
- 当前同步基线：`upstream/main` 的 `v1.5.0`（游戏 `0.6.401`），合并提交 `47c4b77 Merge upstream/main v1.5.0 (game 0.6.401)`

本文记录本 fork 相对 `upstream/main` 的额外改动。核对差异请以命令为准：

```bash
git diff upstream/main HEAD
```

## 差异总览

| 类别 | 涉及文件 | 说明 |
| --- | --- | --- |
| 精英挑战按 Lv.100 推算并标注待练成员 | `docs/.vitepress/theme/utils/eliteMaxLevel.mjs`、`docs/.vitepress/theme/components/EliteBoxSettings.vue`、`BoxTeamPanel.vue`、`EliteBoxResult.vue`、`EliteEarningsView.vue` | 精英挑战「我的 Box」与「劳动所得」可切换「按 100 级计算」，求解与带队模拟使用 Lv.100 派生 Box，结果、复制配队与核对配置中标注未练满成员的「当前等级 → Lv.100」 |
| 新增功能：当前版本成长路线求解器 | `scripts/solve-growth-route-v8.mjs`、`scripts/validate-growth-route-v8.mjs`、`docs/.vitepress/data/growth-route-v8.json`、`docs/.vitepress/theme/components/GrowthRouteV8View.vue` | 按站点当前 0.6.342 战斗引擎与现行「精英联盟每队最多 1 只传说/幻兽」规则，重新求解 183 关（25 联盟 + 158 区域精英）的合法阵容与练度目标，每关 1,000 场复核；旧版 16 周 `growth-route.json`（v0.5.22）保留为历史参考 |
| 模拟页快捷切换 Box 存档位 | `docs/.vitepress/theme/components/BoxSlotSwitcher.vue`、`BoxTeamPanel.vue`、`EliteEarningsView.vue`、`WorldBossBoxView.vue`、`WinRateView.vue` | 在使用「我的 Box」的各个模拟/攻略页显示 5 个存档位与数量，点击即可切换当前存档并重算，无需返回「我的 Box」页 |
| 新增功能：抓宠推荐位置 | `docs/tools/catch-locations.md`、`docs/en/tools/catch-locations.md`、`docs/.vitepress/theme/components/CatchLocationView.vue`、`docs/.vitepress/config.mts` | 新增「抓宠推荐位置 / Catch Locations」工具页，搜索宝可梦并查看推荐捕捉位置，章节号展开为地区与章节名称，含进化链与天气入口 |
| 新增功能：BOX 导入联动图鉴 | `docs/.vitepress/theme/utils/dexProgress.ts`、`docs/.vitepress/theme/components/MyBoxView.vue`、`shared/feature-releases.mjs` | 在「我的 Box」确认导入或替换时，把 Box 中的宝可梦同步点亮为图鉴大全的「已抓」，与手动标记合并、不清除已有进度 |
| 新增功能：世界首领我的 Box 配队与捕获养成路线 | `docs/.vitepress/theme/utils/worldBossBox.mjs`、`docs/.vitepress/theme/components/WorldBossBoxView.vue`、`docs/.vitepress/theme/components/WorldBossCapturePlan.vue`、`docs/.vitepress/theme/components/WorldBossView.vue` | 世界首领页（上游 v0.19.0 新版大众推荐页）保留 fork 的「我的 Box」视图：护盾战按 Box 实际等级、进阶与异色计算 18 人三轮配队并均衡战力；捕获战用固定种子模拟 100 场，从 Box 中选拔胜率最高、回合更短的 6 人队；捕获结果可「带队去模拟」，下方按 50/90/95% 累计捕获概率、24/8 小时窗口与 4×/1× 速度换算所需胜率与预计捕获概率，并用练度规划引擎模拟等级/进阶养成路线。计算模块沿用 fork 原路径 `worldBossBox.mjs`，与上游同名导出合并到同一模块（上游 `worldRequest` / `worldKey` / `solveWorld` + fork 护盾/捕获计算）；上游 `WorldBossBox.vue` 等保留供其测试使用，fork 自有测试改名为 `world-boss-mybox.test.mjs` |
| 胜率模拟导入配队 | `docs/.vitepress/theme/utils/teamImport.mjs`、`docs/.vitepress/theme/components/WinRateView.vue`、`docs/.vitepress/theme/utils/teamSimulation.mjs` | 胜率模拟器新增「导入配队」：可粘贴本站或浏览器插件复制的配队文本（含标题、括号提示、中英文名称、`#编号`、形态名或 JSON），自动还原等级、进阶、异色与图鉴加成、口味和禁用招式；同时允许世界首领捕获队带队进入 `worldCatch` 模拟 |
| 精英挑战 Box 结果复制配队 | `docs/.vitepress/theme/components/EliteBoxResult.vue`、`shared/feature-releases.mjs` | 「我的 Box」推荐编队在标题栏新增「复制配队」，按出战顺序复制成员、等级、进阶、异色图鉴加成、口味组，以及最终禁招或招式恢复调整 |
| 糖果工厂 Box 结果复制配队 | `docs/.vitepress/theme/components/CandyBoxResult.vue`、`docs/.vitepress/theme/utils/copyTeamText.mjs` | 「我的 Box」推荐编队新增「复制配队」，用插件导入格式复制成员、等级、进阶、异色加成、口味与禁招/恢复调整 |
| 宝可方块首领 Box 结果复制配队 | `docs/.vitepress/theme/components/BlocBoxResult.vue`、`docs/.vitepress/theme/utils/copyTeamText.mjs` | 「我的 Box」推荐编队新增「复制配队」，按插件导入格式复制最多 10 名成员、等级、进阶、异色加成、口味与禁招/恢复调整 |
| 地区开荒复制阵容适配插件导入 | `docs/.vitepress/theme/components/ChapterProgressionExplorer.vue`、`docs/.vitepress/theme/utils/copyTeamText.mjs` | 「复制阵容」改用插件可导入的 `/` 分隔格式，等级与首选伙伴写在名称后的括号中；原多行说明移至「复制详情」 |
| 神兽战 / 精英战练度规划 | `docs/.vitepress/theme/components/EliteTrainingPlan.vue`、`docs/.vitepress/theme/utils/boxTrainingPlan.mjs`、`boxTrainingPlan.worker.mjs` | 「我的 Box」推荐下方新增「练度规划」：以当前推荐队为起点，用共享战斗模型模拟等级与进阶升级，给出达到 80% / 95% / 99% 通关率的下一步优先培养对象与目标练度 |
| 图鉴与章节标签扩展 | `docs/.vitepress/theme/components/ChapterProgressionExplorer.vue`、`docs/.vitepress/theme/components/QuickDexModal.vue` | 章节号展开为具体地区与章节名称；支持为第 86 章喷火龙等双 Mega 选项选择 X/Y 形态；移除过时的「优先已抓」队伍排序 |
| 构建数据监听路径 | `docs/.vitepress/theme/utils/corePools.data.ts`、`docs/.vitepress/theme/utils/pokedexSprites.data.ts` | VitePress data loader 的 `watch` 路径改为仓库根相对路径，适配独立克隆的站点仓库 |
| Fork 来源标识 | `docs/.vitepress/theme/components/SiteFooterLine.vue` | 页脚增加「原站」与「Fork 自 EEEEEEEEdison/pokecatch-online-guide」链接 |
| 部署归档来源 | `.github/workflows/deploy.yml` | 构建前从本 fork 的 `data/daily-raids` 分支拉取最新团战名单归档，再执行 `--load-archive` |
| 浅色主题可读性 | `docs/.vitepress/theme/components/SnowballRouteTracker.vue` | 修正波次下拉选项在浅色主题下的文字与背景色 |

## 功能版本登记

本 fork 的玩家可见功能更新登记在 `shared/feature-releases.mjs`，与上游同步时须保留以下条目：

- `tools/box` `1.4.1`：确认导入 Box 时同步点亮图鉴大全的已抓标记
- `tools/elite-earnings` `1.2.4`：劳动所得按 100 级推算并标注待练成员
- `sim/elite` `1.5.1` / `guide/legendary-challenges` `1.12.0`：精英挑战「我的 Box」按 100 级推算并标注待练成员
- `guide/growth-route` `1.2.0`：当前版本成长路线求解器（183 关合法阵容与 1,000 场复核）
- `tools/box` `1.7.3`：模拟页快捷切换 5 个 Box 存档位
- `tools/box` `1.7.2`：导入 Box 时跳过当前数据未收录的新宝可梦并提示数量，其余成员与地下/工厂位置索引正常映射（同步上游 v0.19.1 的 1.7.1 后上移）
- `reference/pokedex` `1.2.2`：我的 Box 导入后自动点亮已抓并与手动标记合并
- `tools/catch-locations` `baseline`：抓宠推荐位置页首次登记
- `guide/world-boss` `1.1.0`：世界首领页新增「我的 Box」护盾与捕获配队（全站模拟战计算原理与数据依据见 [SIMULATION.md](SIMULATION.md)）
- `guide/world-boss` `1.2.0`：阿尔宙斯捕获战「我的 Box」结果下方新增捕获胜率条件与养成路线（见 [SIMULATION.md](SIMULATION.md) 7.3.1）
- `guide/world-boss` `1.4.0`：同步上游世界首领并入精英挑战页签的大众推荐页（起步 9 只 / 9+5 / 合计培养 39 只）与带队模拟
- `guide/world-boss` `1.3.0`：阿尔宙斯捕获配队结果新增「带队去模拟」
- `guide/world-boss` `1.3.1`：优化「我的 Box」捕获配队搜索（候选池去重扩大、属性适配、零胜比较修正与单只替换）
- `tools/win-rate` `1.8.0`：胜率模拟新增「导入配队」，支持复制文本、名称、编号与 JSON（见 [SIMULATION.md](SIMULATION.md) 6.5；同步上游后 fork 条目版本号由 1.7.0 上移）
- `sim/worldCatch` `1.4.0`：世界首领捕获战可直接从配队结果带队进入模拟器复核
- `guide/legendary-challenges` `1.11.0`：神兽战与精英战「我的 Box」新增练度规划（1.10.1 复制配队适配插件导入；同步上游后 fork 条目版本号上移，1.10.0 / 1.10.1 为原 1.9.0 / 1.9.1）
- `guide/candy-factory` `1.6.1`：糖果工厂「我的 Box」推荐编队支持复制配队
- `guide/bloc-boss` `1.6.1`：宝可方块首领「我的 Box」推荐编队支持复制配队
- `guide/progression-teams` `1.2.1`：地区开荒「复制阵容」适配插件导入，另提供「复制详情」，两个按钮保持相邻右对齐

## 与上游同步时的注意事项

1. **冲突热点**：`SiteFooterLine.vue` 在上游简化结构后，合并时需保留 fork 的原站与 Fork 来源链接；`docs/.vitepress/config.mts` 的中英文导航需保留「抓宠推荐位置」入口。
2. **CI 配置**：`deploy.yml` 的 `git fetch ... data/daily-raids` 是 fork 的归档来源，上游该文件的其他改动（如 `NODE_OPTIONS` 构建内存）可正常合入。
3. **功能版本登记**：fork 新增的 `tools/catch-locations` 已补 baseline 登记，`scripts/win-rate-feature-versions.test.mjs` 的页面与版本记录一致性检查通过。后续新增页面时须同步在 `shared/feature-releases.mjs` 登记。
4. **本地构建**：若 IDE 终端注入 `node-safe-delete-shim`，VitePress 清理 `docs/.vitepress/.temp`（约 1700 个临时图片）时会触发批量删除守卫。构建前对本条命令设置 `CODEBUDDY_SAFE_DELETE_ENABLED=0` 即可，线上 Actions 不受影响。
5. **Box 多存档位与外部写入**：`useBox.js` 的五存档位逻辑在读取 `boxSlotsKey` 后要把直接写入 `boxKey` 的变化同步回当前存档位，并容忍存档位初始化写入失败（如浏览器拒绝存储时仍能读取已有 Box），否则上游的异色交换来源切换与图鉴选择测试会失败。上游 v0.19.1 将 `MyBoxView.vue` 简化为单 Box 界面，合并时须保留 fork 的五存档位 UI 与 `useBox.js` 多存档位逻辑。
6. **地下偏好分组禁招解析**：`boxTeam/openMoves.mjs` 的 `recommendationReport()` 除 `income`/`easy` 顶层 trips 外，还需解析 `report.borrow.fallback.preferences` 下各方案的 trips；上游 v0.19.1 的 `underground-f22.test.mjs` 也依赖该修复，合并时不要覆盖回上游的单层遍历。
7. **上游测试版本断言**：上游 v0.18.0 将数据升级到 0.6.342 后，`box-team-parity.test.mjs`、`box-tie-impact.test.mjs` 的版本列表与 `box-worker-width.test.mjs` 的地下借位候选数断言未同步；fork 同步时已补齐 0.6.341 / 0.6.342；上游 v0.19.1 重写借位求解与 `box-worker-width.test.mjs` 断言（改为 `shortlisted>=3`），当前采用上游断言。
8. **上游 v0.19.0 世界首领重构**：上游新增 `worldBossBox.mjs`、`worldBossCapture.mjs`、`worldBossShield.mjs`、`worldBossReplay.mjs`、`worldBossTransfer.mjs`、`WorldBossBox.vue` 等并重写 `WorldBossView.vue` 与 `docs/guide/world-boss.md`。fork 自研世界首领计算保留在 fork 原路径 `worldBossBox.mjs`，并把上游同名模块的 `worldRequest` / `worldKey` / `solveWorld` 导出合并进同一文件（fork 自有测试命名 `world-boss-mybox.test.mjs`，上游测试仍用 `world-boss-box.test.mjs`）；`WorldBossView.vue` 采用上游新版大众推荐页但把「我的 Box」指向 fork 的 `WorldBossBoxView.vue`；`WorldBossBox.vue` 保持上游版本以通过上游测试，后续合并冲突时两边导出都要保留。
9. **带队模拟转移接口**：上游 v0.19.0 用 `worldBossTransfer.mjs` 的 `receiveWorldTeam()` 处理 `worldboss` / `worldCatch` 转移，`teamSimulation.mjs` 不再接受 `worldCatch`；fork 的捕获配队 `TeamSimulationLink` 仍可通过 `receiveWorldTeam()` 进入模拟器，`WinRateView` 同时保留 fork 的「导入配队」入口。
10. **功能版本条目冲突**：上游 v0.19.0 与 fork 在同日发布了部分相同版本号（`tools/win-rate`、`guide/candy-factory`、`guide/bloc-boss`、`guide/legendary-challenges`、`guide/world-boss`、`sim/worldCatch`）。当前合并把 fork 条目上移到不冲突的版本并保持日期降序与版本降序，后续同步时须保留 `scripts/win-rate-feature-versions.test.mjs` 的通过状态。
11. **只维护中文，不主动补日语/英语**：fork 新增或修改的功能只写中文（`shared/feature-releases.mjs` 与中文文档页）；日语 `shared/feature-releases-ja.mjs`、`docs/ja/`、英语 `docs/en/` 仅在合并上游时继承上游已有内容，不主动新增翻译。合并上游后若上游提供了对应语言则直接合入，否则保持中文即可。日语/英语一致性测试（如 `ja-shell-f175.test.mjs`、`ja-sim-f175.test.mjs`）因缺少 fork 新条目翻译而失败属于已知可接受状态，不再为此补翻译。

## 本次新增的 BOX → 图鉴联动实现

- `dexProgress.ts` 新增 `mergeDexCaught(ids)`：从 `pc-dex-caught` 读取现有普通已抓集合，并入 Box 的宝可梦 id（仅接受图鉴中存在的 id），再写回 `pc-dex-caught` 并更新普通图鉴内存标记。这样即使图鉴页未挂载，也不会覆盖用户此前手动标记的记录，也不影响异色图鉴标记。
- `MyBoxView.vue` 的 `accept()` 在 `save()` 成功后调用 `mergeDexCaught(preview.value.mons.map(m => m.id))`，并给出中英文提示。Box 的宝可梦 id 与图鉴 id 集合一致（均为 909 个），可直接对应。
