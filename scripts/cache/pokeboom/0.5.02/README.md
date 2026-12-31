# Poke'Boom 战斗数据存档（v0.5.02）

## 这是什么

Poke'Boom（`https://pokeboom-online.club/`，v0.5.02，发布于 2026-11-16）游戏 bundle 的**原样留存**。
`browser-entry.js` 是该游戏唯一的引擎脚本，内嵌全部战斗数据（PokeCatch 里对应
`bundle/app.<hash>.js` 与 `win-rules.json` / `win-targets.json` 的数据来源）：

- 属性 / 种族值 / 招式表（`db.stats` / moves）
- 首领与挑战目标（区域首领、游走、超级团体战、章节团体战、联盟等）
- 伤害 / 命中 / 状态等战斗公式参数（`rulesVersion: "0.5.02"`）

## 用途

**仅留存（provenance），不展示、不参与构建**：

- 站点的 `docs/.vitepress/data/*.json` 全部来自 PokeCatch（0.6.401）提取管线，
  本目录不会进入 `build-*.mjs` / `build-solver` / VitePress 构建的任何环节；
- 任何读取本目录的脚本都**不存在**——后续若要为 Poke'Boom 生成战斗数据，
  需要仿照 `win-battle-source.mjs` 的缓存布局（manifest + app bundle + 语言文件）
  为该 build 注册校验信息后另行开发提取脚本。

## 校验信息

| 项 | 值 |
| --- | --- |
| 版本 | v0.5.02（CHANGELOG 日期 2026-11-16） |
| 构建 | `487adf5665339a50294c8a1b`（`/static/<build>/browser-entry.js` 路径段） |
| SHA-256 | `fccedc415fbbcbb3e276f5e33a46cf9ed0ef3b04d9bdfb7e82fe15e31debf4f4` |
| 大小 | 5,591,028 字节 |
| 抓取时间 | 2026-12-31 |
| 来源 | `https://pokeboom-online.club/static/487adf5665339a50294c8a1b/browser-entry.js` |

## 背景

PokeCatch 助手扩展（pokecatch-box-exporter）的本机求解器使用 PokeCatch 0.6.401
规则数据；在 Poke'Boom 中运行时 Boss 强度与战斗表不一致，模拟胜率与实战可能出现
明显偏差（例如游走炎帝的全场 AOE 在 PokeCatch 数据中不存在）。本存档即为此留底，
供后续为 Poke'Boom 搭建独立提取管线时使用。
