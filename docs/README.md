# 文档入口

更新时间：2026-10-04

## 技术维护

- [项目范围与非官方声明](scope.md)：定义统计边界、样本库 vs 全量库、当前留洋样本提示和维护入口。
- [来源政策与冲突处理](source-policy.md)：定义来源优先级、交叉验证、冲突处理、当前注册和未来生效转会口径。
- [数据字典](data-dictionary.md)：解释核心 JSON 文件、生成文件和常用字段。
- [数据流与生成产物](data-flow.md)：raw JSON、site JSON、SQLite、本地预览和 GitHub Pages 的生成链路。
- [SQLite 本地库](sqlite.md)：ER 图、表结构和字段说明。
- [本地开发与故障排查](local-development.md)：Node、`node:sqlite`、Python 静态服务和 Pages 构建失败处理。
- [数据校验脚本](validation.md)：`scripts/validate-data.mjs` 校验什么、不校验什么。
- [Transfermarkt 身价刷新说明](transfermarkt-market-values.md)：外部身价快照的刷新流程、频率和人工复核责任。
- [静态 JSON API 说明](api.md)：`data/site/*.json` 能否作为公开数据接口使用。
- [Release 与数据快照机制](snapshots.md)：月度、赛事节点和口径变更快照的命名、检查和 release 说明。
- [已知限制](known-limitations.md)：非官方、非实时、第三方来源冲突和青年球员资料滞后等使用边界。

## 研究口径

- [数据治理、来源状态与质量控制规则](research/data-governance-and-quality-rules.md)
- [亚洲/中国球员与教练信息收集说明](research/asian-chinese-player-coach-collection.md)
- [日韩 U17/U23 青训路径来源层补充](research/japan-korea-u17-u23-source-layers.md)
- [2026 爱知-名古屋亚运会中国男足](research/china-asian-games-men-2026.md)
- [2026 中国足球四项成绩的历史对照](research/china-2026-youth-breakthroughs.md)
- [伊朗及剩余 U20/U23 官方名单来源审计](research/issue-55-iran-remaining-u20-u23-source-audit.md)
- [海外青训、球探与青年球员检索源目录](research/scouting-source-directory.md)
- [比利亚雷亚尔 U19 梯队注册与年龄结构（2026/27）](research/villarreal-u19-registration-2026-27.md)
- [中国球员在西班牙青少年荣誉联赛的千分钟记录](research/spain-youth-honor-minutes.md)
- 站点页 `spain.html`：西班牙职业联赛、U19/U16 金字塔与已建档中国球员落点。
- [中国足球联赛层级与地方城市联赛说明](research/china-league-pyramid-and-regional-super-leagues.md)

## 变更记录

- [CHANGELOG](../CHANGELOG.md)
- [CONTRIBUTING](../CONTRIBUTING.md)
- [SECURITY](../SECURITY.md)
