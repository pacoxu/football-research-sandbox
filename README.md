# 青训球员追踪站

[![deploy-pages](https://github.com/pacoxu/football-research-sandbox/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/pacoxu/football-research-sandbox/actions/workflows/deploy-pages.yml)
[![validate-data](https://github.com/pacoxu/football-research-sandbox/actions/workflows/validate-data.yml/badge.svg)](https://github.com/pacoxu/football-research-sandbox/actions/workflows/validate-data.yml)
[![data generated](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpacoxu%2Ffootball-research-sandbox%2Fmain%2Fdata%2Fsite%2Foverview.json&query=%24.generated_at&label=data%20generated&color=blue)](data/site/overview.json)
![scope](https://img.shields.io/badge/scope-research%20sample-lightgrey)

当前状态：研究样本库，最近维护日期 `2026-09-02`。本站不是中国足协、AFC、FIFA、俱乐部或任何第三方平台的官方数据库；页面里的球员、留洋和教练数量只代表本仓库已经结构化并通过当前来源口径纳入的样本，不代表官方全量人数。

当前结构化基线：574 名球员、29 项赛事快照、10 个专题项目，覆盖 9 个国家/地区。

维护入口：

- 贡献流程：[CONTRIBUTING.md](CONTRIBUTING.md)
- 项目范围与非官方声明：[docs/scope.md](docs/scope.md)
- 来源政策与冲突处理：[docs/source-policy.md](docs/source-policy.md)
- 数据字典：[docs/data-dictionary.md](docs/data-dictionary.md)
- 网站发布与字段边界：[docs/publication-policy.md](docs/publication-policy.md)
- 世界杯预测方法：[docs/world-cup-forecast.md](docs/world-cup-forecast.md)
- 覆盖矩阵：[docs/coverage-matrix.md](docs/coverage-matrix.md)
- 代码与数据授权边界：[LICENSE](LICENSE)
- 路线图：[ROADMAP.md](ROADMAP.md)
- 审查所有权：[.github/CODEOWNERS](.github/CODEOWNERS)
- 安全与隐私报告：[SECURITY.md](SECURITY.md)
- 已知限制：[docs/known-limitations.md](docs/known-limitations.md)
- 快照机制：[docs/snapshots.md](docs/snapshots.md)

Issue 新增、数据纠错、来源失效、页面问题和口径讨论分别使用 `.github/ISSUE_TEMPLATE/**` 中的结构化模板。数据与脚本改动通过 PR 模板声明 raw 文件、来源、校验结果和口径影响。

一个适合放到 GitHub Pages 的静态站点，用来维护青训球员名单、青训归属、赛事参与和外部资料链接。当前初始化版本重点放在：

- `AFC U17 Asian Cup Saudi Arabia 2026`
- `AFC U23 Asian Cup Saudi Arabia 2026`
- `Chinese Super League 2026` 青年样本
- 中国足协—会员协会—学校/社会青训/俱乐部治理链，日本、韩国 U18 / 大学 / 职业桥梁体系，以及挪威、丹麦、瑞典青训项目与学院认证样本
- 江苏省城市足球联赛 2025/2026 赛事快照与可核青训球员路径样本
- 根宝足球基地专题：七个代际、26 名代表球员、当前状态与来源边界
- 中国青训与董路足球小将专题追踪
- 中日韩留洋历史数据的建档模板
- 中国足协海外球员资助政策：区分“青少年励志计划”与“未来之星计划”的对象、金额、申请状态，以及俱乐部培训补偿与个人补贴的边界；另含未来之星 28 人公示名单、温州市留洋人才资助首批 3 人与浙江/温州瓦伦西亚留洋基地
- 球员照片与国旗：232 张 Wikimedia Commons 自由许可照片（逐张保留作者与许可，数据中心“图片来源”页可查），国家名称旁显示 flag-icons（MIT）国旗；整体采用紧凑的 Wikipedia 风格
- 五大联赛亚洲教练记录，区分 AFC 主口径与土耳其 / 以色列等广义边界项
- 五大联赛之外的亚洲主教练试点，区分欧洲非五大、AFC 国字号和亚洲顶级联赛任期
- 单页数据中心集中展示覆盖质量、中国/日韩/北欧六国青训路径比较、项目目录与教练目录
- 国内青训教练独立页面，当前覆盖校园、足校、职业梯队、基地、地区体校和民间项目 13 位具名样本
- 国内青少年培训协议与合同纠纷汇总页，对照年龄、违约金、足协态度和最终结果
- 2030—2042 亚洲世界杯长期预测，公开名额假设、模型权重、回测和不确定区间；附各国归化／代表资格与青训／留洋路径参考，保留证据日期和待核状态，不重复加分
- 本地 `JSON + SQLite` 双轨存储

按项目初始化时点 `2026-05-22` 来看，最近一届需要优先跟踪的是 `AFC U17 Asian Cup Saudi Arabia 2026`。项目种子数据已经按这个时间点初始化；当前维护状态见本文顶部日期。

## 本地使用

先生成站点数据和本地 SQLite：

```bash
node scripts/prepare-data.mjs
```

提交数据变更前建议运行完整检查：

```bash
npm run validate-data
npm test
npm run build-data
npm run check-generated
```

本地预览：

```bash
python3 -m http.server 4173
```

然后打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。

## 目录结构

```text
.
├── assets/                  # 页面样式和前端脚本
├── spain.html               # 西班牙青训设计、五国对比与日本校园通道、球员落点
├── overseas.html            # 当前/历史样本、双口径对照、留洋政策与项目
├── big-five.html            # 五大联赛角色对照、欧洲前八日韩完整名册/系数/身价
├── players.html             # 球员目录与中国归化球员专题
├── stories.html             # 人物故事与全球华裔球员专题
├── coaches.html             # 基层、国字号青训教练与五大联赛亚洲教练
├── youth-disputes.html      # 国内青少年培训协议与合同纠纷案件汇总
├── data/
│   ├── raw/                 # 手工维护的数据源
│   │   ├── players/         # 按年龄段分组的球员 JSON
│   │   ├── spain-football-system.json # 培养机制、五国比较、职业/U19/U16 金字塔与球员落点
│   │   ├── youth-development-systems.json # 多国青训体系、项目与赛事关系
│   │   ├── europe-top-leagues-japan-korea.json # UEFA 前八联赛日韩一线队全量快照
│   │   ├── overseas-history.json
│   │   ├── projects.json
│   │   └── tournaments.json
│   ├── schema/              # Draft 2020-12 JSON Schema 与校验 manifest
│   └── site/                # 前端聚合 JSON；meta.json 公开构建与质量元信息
├── docs/                    # 研究说明、收集口径和待核清单
├── scripts/                 # 校验、聚合、同步 SQLite
├── storage/                 # 本地 SQLite 输出目录
├── CONTRIBUTING.md          # 数据维护与提交流程
├── LICENSE                  # 代码、数据与第三方内容授权边界
└── .github/workflows/       # GitHub Pages 发布流程
```

## 数据维护约定

- 球员原始数据先按年龄段放在 `data/raw/players/*.json`。
- 每条球员记录至少带上 `birth_date`、`registration_club`、`training_pathway`、`tournament_participation`、`external_links`。
- `registration_club.organization_type` 区分高中、俱乐部梯队、基层 / 社区俱乐部、大学、职业队、成年军队球队、海外梯队和国家级学院；韩国合作高中不能覆盖母俱乐部字段。
- `data/raw/youth-development-systems.json` 维护中国、日韩与北欧样本的稳定体系结构；中国条目区分足协/会员协会治理、中国青少年足球联赛、历史预备队联赛、U21联赛、B队中乙通道、U19/U17/U15赛事和苏超成年桥梁，年度队数与赛季规则只放在 `annual_snapshot`。
- `coaches.html` 展示基层教练、国字号 U 系列教练组和五大联赛亚洲教练，保留 AFC 主口径与 UEFA 边界项，并逐条提供原始来源入口。
- `overseas.html` 的当前建档样本与 `big-five.html` 的欧洲前八赛季快照是独立统计范围，不应比较或相加；页面提供来源、覆盖说明、真实归属日期以及带赛季/赛事/截止日的已核出场，未知保持未知。
- `data/raw/dossiers.json` 的 `genbao-football-base` 记录根宝基地代际、代表球员、当前状态、可信度和现状来源；无法确认的当前去向必须标记为待复核。
- `data/raw/big-five-debut-forecast.json` 维护中国球员下一位五大联赛首秀的透明评分快照；生成结果是研究概率与公平赔率，不是博彩公司盘口。
- 若外部资料存在冲突，以 `verification.status` 和 `verification.notes` 标记，而不是直接覆盖。
- `data/raw/overseas-history.json` 先作为中日韩留洋建档模板，后续补全五大联赛、欧洲其他、亚洲其他、大洋洲其他、美洲其他等层级。
- `data/raw/europe-top-leagues-japan-korea.json` 独立维护 UEFA 年终五年协会系数前八联赛的日韩一线队全量快照；租借计入当前俱乐部，二级联赛与青年/预备队不计入，缺失身价不得推算。
- `data/raw/big-five-cjk-squad-roles.json` 只给五大联赛中日韩一线队标角色。角色按国内联赛分钟占比现算；没有分钟就保持待核，不用身价推算。
- 留洋国家条目可选带 `featured_records`，用于补真实个案，至少保留赛季、联赛、俱乐部、正式比赛出场与摘要。
- `data/raw/big-five-asian-coaches.json` 维护五大联赛顶级联赛亚洲教练样本，战绩优先按联赛场次统计，并用 `counted_in` 区分 AFC 主口径与广义亚洲边界口径。
- `data/raw/asian-coaches.json` 维护五大联赛之外的亚洲主教练任期，以 `role_scope` 和 `competition_scope` 区分俱乐部一线队、成年/青年国家队及赛事范围，不复制五大联赛主表战绩。
- `data/raw/china-youth-development-coaches.json` 维护国内具名青训教练、机构类型、年龄段、任期/赛季快照和逐条来源；`coaches.html` 负责前端展示与筛选。
- `docs/research/data-governance-and-quality-rules.md` 固化 `verification.status`、`external_links.type`、`squad_status`、死链、重复球员和过期复核规则。
- `docs/scope.md` 明确项目是研究样本库，不是官方全量数据库；当前留洋样本不能解释为官方全量人数。
- `docs/source-policy.md` 说明来源优先级、交叉验证、冲突处理和未来生效转会口径。
- `docs/data-dictionary.md` 解释 raw JSON、site JSON、SQLite 和核心字段。
- `docs/known-limitations.md` 集中说明非官方数据库、第三方来源冲突、青年球员资料滞后和当前注册非实时转会等限制。
- `docs/snapshots.md` 定义月度、赛事节点和口径变更快照的 release/tag 流程。
- `docs/coverage-matrix.md` 维护 U 系列赛事、留洋、历史五大联赛、足球小将、亚洲对照组和教练数据的覆盖状态与缺口清单。
- `docs/research/asian-chinese-player-coach-collection.md` 记录亚洲/中国球员与教练的信息收集口径、当前覆盖和待核队列。
- `docs/research/scouting-source-directory.md` 维护海外青训、球探平台、青年球员报告和公开数据站的后续检索方向。
- `docs/research/china-league-pyramid-and-regional-super-leagues.md` 区分中国职业联赛层级、中冠通道和苏超/东北超/赣超/湘超等地方城市赛事。
- `docs/research/china-2026-youth-breakthroughs.md` 对照 2026 U23 亚洲杯亚军、U17 进世少赛和亚运会铜牌的历史间隔口径。
- 页面入口：[milestones.html](milestones.html)
- `docs/research/china-fa-system-and-jiangsu-city-league-youth.md` 说明中国足协与地方会员协会的青训治理链、江苏青训结构，以及苏超青年球员的建档边界。
- 同一说明同步维护中国足协海外球员资助政策，并把申请资格、评审、公示、实际获款和 FIFA 培训补偿分开记录。
- `docs/research/china-football-system-and-2034-cup-tree.md` 用树状图拆分足协治理、成年比赛、职业球员培养、青年/青少年比赛及 2034 杯 U12 赛制。

## 现阶段种子范围

- 中国 U17：已补齐 2026 赛事完整报名名单，后续继续补留洋、学校和俱乐部路径。
- 日本 U17：已补齐 2026 赛事完整报名名单、组织类型和 AFC 来源层，并纳入学校/俱乐部并行体系。
- 韩国 U17：已补齐 2026 赛事完整报名名单、组织类型和 AFC 来源层；职业俱乐部 U18 与合作高中分别记录。
- 日韩 U17/U23：四队各 23 人、合计 92 人完成基础来源覆盖；16 名深度样本至少有一条不同 URL 的独立官方来源。
- 中国/日本/韩国 U23：已补齐 2026 年 1 月 AFC U23 Asian Cup 完整终报名名单，当前先保留 AFC 注册拼写。
- 男足 U20 赛事档案：完整覆盖 1985—2025 的 21 届 FIFA 世青赛周期和 21 届 AFC 亚青赛周期，保留 2021/2020 取消届快照，并收录截至 2026-07-12 已确认的两项 2027 主办信息及亚青赛 44 队资格赛抽签；其他 AFC U23 / U17 / U16 档案继续保留。
- 上海明日之星冠军杯：已录入 2026 男足 U17 完整 8 队与分组、上海 U17 的 23 人名单和阿森纳 U17 的 22 人赛事名单；中国 U17 第五期 28 人集训名单继续与逐场报名、首发和出场口径分开。
- 青年欧冠：资格规则已更新到 2026/27，并为刘凯源建立“年龄合格、比利亚雷亚尔已入围、球员报名待确认”的观察边界。
- 2030 世界杯：已按 FIFA 官方说明录入六支自动晋级球队，区分摩洛哥/葡萄牙/西班牙的赛事主办身份与阿根廷/巴拉圭/乌拉圭的百年庆典承办身份；剩余 42 席和分组保持待定。
- 五大联赛亚洲教练：主口径收录 Patrick Kisnorbo、Ange Postecoglou 两名 AFC 成员协会教练；广义边界项另列 Özcan Arkoç、Fatih Terim、Avram Grant、Tayfun Korkut、Nuri Şahin 等土耳其 / 以色列样本。
- 亚洲教练扩展：首批落库 Ange Postecoglou、Tony Popovic、Hajime Moriyasu、Hong Myung-bo、Chan Yuen-ting 五名 AFC 成员协会教练，共 10 段官方来源任期。
- 中超 2026 青年样本：已开始补当前一线队 U21 和具备留洋经历的 U23，中国球员若已在库内建档则直接补中超/留洋字段，不重复建第二条。
- 苏超 2025/2026：已建立两届赛事快照，首批收录苗润东、周禹呈、刘靖磊、常永浩、赵启森 5 名可核青年路径样本；正式报名、出场和赛季前观察分开记录。
- 乌兹别克斯坦 U17：已按 AFC 2026 最终报名补齐 23 人，并新增青年成绩、青训基础设施和 Khusanov 留洋路径研究说明。
- 董路足球小将：已补专题卡片、公开批次主干和录入规范，下一步继续拆逐名档案。

## 已知限制

- 本项目是公开资料研究样本库，不是官方、全量或实时数据库。
- 第三方资料可能改版、失效或互相冲突；重要结论应回查 raw 数据和原始来源。
- 青年球员资料公开不稳定，当前注册、学校、梯队和试训信息可能滞后。
- 当前留洋样本只统计仓库已纳入并通过当前口径复核的样本，不代表官方全量人数。

更完整说明见 [docs/known-limitations.md](docs/known-limitations.md)。

## GitHub Pages

仓库已包含 Actions 部署配置：

- push 到 `main` 后自动生成聚合 JSON
- 复制静态资源到 `dist/`
- 使用 `actions/deploy-pages` 发布
