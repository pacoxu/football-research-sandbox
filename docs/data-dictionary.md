# 数据字典

更新时间：2026-12-17

本文解释仓库中核心 JSON 文件和常用字段。程序化校验范围见 `docs/validation.md`，数据流见 `docs/data-flow.md`，来源状态规则见 `docs/research/data-governance-and-quality-rules.md`。

## 文件分层

| 路径 | 角色 | 是否手工维护 |
| --- | --- | --- |
| `data/raw/players/*.json` | 球员源数据，按年龄段、国家或专题拆分。 | 是 |
| `data/raw/tournaments.json` | 当前页面使用的赛事卡片。 | 是 |
| `data/raw/tournament-archive.json` | 历史赛事、赛果、中国队档案和来源版本。 | 是 |
| `data/raw/overseas-history.json` | 中日韩留洋历史、分层 bucket 和 featured records。 | 是 |
| `data/raw/player-photos.json` | Wikimedia Commons 自由许可球员照片登记表；缩略图在 `assets/photos/`。 | 由 `scripts/collect-player-photos.mjs` 生成，可人工复核 |
| `data/raw/europe-top-leagues-japan-korea.json` | UEFA 前八协会男子顶级联赛日韩一线队完整赛季快照、协会系数和可核身价。 | 是 |
| `data/raw/big-five-asian-coaches.json` | 五大联赛亚洲教练主表和边界说明。 | 是 |
| `data/raw/asian-coaches.json` | 五大联赛之外的亚洲主教练实体、任期、范围和官方来源。 | 是 |
| `data/raw/china-youth-development-coaches.json` | 中国基层、校园、足校、职业梯队与民间项目的具名青训教练样本。 | 是 |
| `data/raw/dossiers.json` | 专题档案，例如董路足球小将。 | 是 |
| `data/raw/football-stories.json` | 职业球员转型、教练实践、校园机构与公开争议的来源化故事。 | 是 |
| `data/raw/youth-training-disputes.json` | 国内青少年培训协议、自由身、违约金与培训补偿公开案例。 | 是 |
| `data/raw/player-name-overrides.json` | 球员姓名覆盖和展示修正。 | 是 |
| `data/raw/tournament-name-overrides.json` | 赛事中文展示名，按赛事 `id` 映射 `zh` / `short_zh`；英文 canonical 名仍写在 `tournaments.json` 与 `tournament-archive.json`。 | 是 |
| `data/raw/player-market-values.json` | 全量球员 Transfermarkt 覆盖状态、完整历史、独立替代来源序列及带来源说明的手工修正。 | 是，通常由脚本辅助刷新 |
| `data/raw/youth-development-systems.json` | 中国、日韩与北欧青训体系、项目、竞赛关系和年度快照。 | 是 |
| `data/raw/spain-football-system.json` | 西班牙成年职业联赛金字塔、U19/U16 青年联赛金字塔，以及本站中国球员在这些层级的落点。 | 是 |
| `data/raw/women-football.json` | 女足专题：U17 女足世界杯届次、2026 中国队赛果、2027 资格赛抽签、女子五大联赛和旅欧样本。 | 是 |
| `data/raw/forecast/model.json` | 亚洲世界杯预测的国家研究指数、历史训练快照、名额假设和来源映射。 | 是 |
| `data/raw/big-five-debut-forecast.json` | 中国球员五大联赛首秀研究盘的市场口径、模型权重、快照评分和来源。 | 是 |
| `data/raw/big-five-u19-appearances.json` | 本赛季五大联赛联赛出场的 U19（按出生年份）球员、逐联赛完赛场次和生日补充来源。 | 是，由 `npm run sync-big-five-u19` 生成；生日补充可手工维护 |
| `data/site/players.json` | 前端使用的球员聚合 JSON。 | 否，由脚本生成 |
| `data/site/overview.json` | 首页和专题页使用的聚合总览。 | 否，由脚本生成 |
| `data/site/world-cup-forecast.json` | 2030—2042 概率、区间、分档、回测、对手和敏感度输出。 | 否，由脚本生成 |
| `data/site/big-five-debut-forecast.json` | 排阵容页使用的首秀概率、公平赔率、变化和球员展示信息。 | 否，由脚本生成 |
| `data/site/big-five-u19-appearances.json` | 五大联赛页 U19 出场榜使用的球员行、联赛统计和年份汇总。 | 否，由脚本生成 |
| `storage/youth-football.sqlite` | 本地 SQLite 查询库。 | 否，不提交 |

## 球员记录

`data/raw/players/*.json` 每条球员记录至少包含：

| 字段 | 含义 |
| --- | --- |
| `id` | 稳定唯一 ID，通常包含国家、姓名和出生年份。 |
| `name` | 英文或拉丁字母展示名。 |
| `local_name` | 中文展示名或本地常用名。 |
| `names` | 多语言姓名块，至少有 `zh`、`en`、`native`；日本球员应有 `ja`，韩国球员应有 `ko`。 |
| `country` | 代表国家/地区或当前研究归属。 |
| `birth_date` | 出生日期，格式 `YYYY-MM-DD`。 |
| `age_band` | 年龄段，例如 `u17`、`u20`、`u21`、`u23`。 |
| `primary_position` | 主要位置。 |
| `registration_club` | 注册组织或有明确日期的赛事报名归属，包含 `name`、`country`，可含状态、快照日期、组织类型、母组织和合作学校。 |
| `training_pathway` | 训练、学校、俱乐部、国家队或项目路径数组。 |
| `focus_tags` | 页面筛选、专题和研究标签。 |
| `tournament_participation` | 赛事、集训、留洋或专题参与记录。 |
| `external_links` | 外部来源链接数组。 |
| `verification` | 核验状态、日期和说明。 |

可选字段包括 `height_cm`、`weight_kg`、`source_layers`、`league_system_override`、`overseas_bucket_override`、`overseas_status`、`market_value` 等。

留洋判断比较代表协会与注册地，先统一 `IR Iran` / `Iran` 等别名；无俱乐部的自由球员不计入。地区未识别时分入 `unknown`（未确认），不默认归为美洲。英、西、德、意、法注册的球员，只有当季顶级联赛和俱乐部一线队均有依据时才计为 `big-five`。已核低级别成年联赛用 `big-five-lower-tier`，俱乐部青年队或预备队用 `big-five-youth`；国字号 U 系列报名或球员年龄本身不能证明俱乐部层级。

### `player-name-overrides.json` 与 `name_verification`

中国、日本、韩国和乌兹别克斯坦球员在 `data/raw/player-name-overrides.json` 中维护本土姓名审计。`native_verification.status` 只允许 `verified` 或 `unresolved`：前者必须包含 `language_tag`、官方 `sources` 和核查日期，后者不得写入 `native`，必须列出 `attempts` 和未确认说明。日本的 `native/ja`、韩国的 `native/ko` 必须一致；乌兹别克姓名允许 `uz-Latn` 或 `uz-Cyrl`。

loader 在内存数据中保留 `name_verification` 供质量统计使用，并把已验证的姓名来源合并到 `source_layers`。站点生成器会移除 `name_verification` 审计过程；中文译名不自动等同于已核本土姓名，`unresolved` 球员的 `names.native` 回退为英文注册名。字段发布契约见 `docs/publication-policy.md`。

### `tournament-name-overrides.json`

按赛事 `id` 提供中文展示名。`zh` 用于标题，`short_zh` 用于卡片短名。英文 `name` / `competition_name` 仍是 canonical 字段；前端在中文界面通过覆盖表显示。

### `overseas_status`

中国留洋相关球员使用顶层 `overseas_status` 解释当前状态；与留洋无关的球员不需要填写。

| 值 | 含义 | 是否进入当前留洋统计 |
| --- | --- | --- |
| `active-registered` | 当前有效海外注册。 | 是 |
| `pending-effective` | 转会已确认但尚未到生效日。 | 否 |
| `trial-watch` | 试训或明确关注线索，尚无正式注册。 | 否 |
| `returned` | 有可信海外经历，当前已回国内注册。 | 否 |
| `historical-only` | 退役或仅为历史研究保留的球员实体。 | 否 |

`historical-only` 只用于球员实体，不写入 `overseas-history.json` 的单段 `featured_records`。状态的来源与最近核查日期继续由 `verification`、`external_links` 和相关路径 / 参与记录承载。

## `registration_club`

| 字段 | 含义 |
| --- | --- |
| `name` | 注册俱乐部、学校队或赛事名单所记录的组织名。 |
| `country` | 俱乐部或组织所在国家/地区。 |
| `status` | 可选；`current` 表示有当前注册来源，`tournament-snapshot` 表示只确认赛事报名时点。旧记录缺少该字段时按 `current` 兼容处理。 |
| `as_of` | 可选 ISO 日期；`tournament-snapshot` 必填，用于明确赛事报名快照时点。 |
| `organization_type` | `high-school`、`club-academy`、`community-club`、`university`、`professional-club`、`professional-club-unspecified`、`football-school`、`military-service-club`、`overseas-academy` 或 `national-academy`。基层青少年组织使用 `community-club`；Aspire 等国家级、非俱乐部学院使用 `national-academy`。只有官方一线队或成年联赛注册可使用 `professional-club`；只确认母俱乐部而未确认梯队层级时使用 `professional-club-unspecified`。 |
| `parent_organization` | 可选母俱乐部对象，包含 `name`、`country`；韩国职业梯队使用。 |
| `education_partner` | 可选合作高中对象，包含 `name`、`country`；不得覆盖当前注册组织。 |

没有较新的官方俱乐部或联赛注册来源时，赛事名单中的俱乐部必须标为 `tournament-snapshot`，页面显示“赛事报名归属”，不得称为当前俱乐部。不要把未来生效转会、试训、短训或媒体传闻写进 `registration_club`；这些应写在路径、参与记录或核验备注中。

## `training_pathway`

每个路径节点说明球员发展或核验链中的一个阶段。

| 字段 | 含义 |
| --- | --- |
| `stage_label` | 阶段名称。 |
| `organization` | 俱乐部、学校、国家队、项目或机构。 |
| `country` | 阶段所在国家/地区。 |
| `note` | 该阶段的来源背景、口径和限制。 |
| `organization_type` | 可选，沿用当前组织类型枚举。 |
| `competition_context_ids` | 可选，引用 `youth-development-systems.json` 中的竞赛 ID。 |
| `parent_organization`、`education_partner` | 可选，保留路径节点当时的俱乐部/教育双重语境。 |

## 多国青训体系与项目

`data/raw/youth-development-systems.json` 将稳定制度与年度快照分开：

| 字段 | 含义 |
| --- | --- |
| `systems[]` | 国家级体系条目，当前为中国、日本、韩国、挪威、丹麦、瑞典。中国条目把历史预备队联赛、现行U21联赛和成年B队通道拆开记录。 |
| `registration_categories[]` | 年龄层、注册类别和允许组织类型。 |
| `competitions[]` | 稳定竞赛或青训项目 ID、类型、适用组织、层级关系和官方来源。 |
| `stable_structure` | 不随单一赛季变化的制度说明。 |
| `annual_snapshot` | 可选赛季快照，例如 2026 队数；不当作永久规则。 |
| `source_links[]` | 官方来源、URL 和核查日期。 |

球员只能通过 `training_pathway[].competition_context_ids` 引用竞赛 ID。该引用表示培养环境，不自动断言球员在某赛季实际出场。

## 西班牙联赛与青训设计

`data/raw/spain-football-system.json` 把制度分析、成年职业金字塔、U19/U16 青年金字塔和球员落点分开建模，不并入六国 `youth-development-systems.json`。

| 字段 | 含义 |
| --- | --- |
| `development_design.checked_at` / `scope_note` | 制度核查的独立日期与适用性说明，不刷新原有球员样本日期。“英国”比较仅指英格兰；地方、历史例子单独限定。 |
| `development_design.principles[]` | 以 `rule`、`benefit`、`risk` 分开已核规则、可能收益和代价；`source_ids` 引用本块来源。三年试错属于效果分析，不冒充官方创制动机或留队承诺。 |
| `development_design.comparisons[]` | 西班牙、德国、英格兰、法国、日本的 `formats`、`competition`、`youth`、`reserves` 与 `tradeoff`；两张表分别使用 `format_source_ids`、`pathway_source_ids`。 |
| `development_design.japan_pathway` | 区分 JFA 注册类别、学校/大学赛事与职业升降级；说明共赛、特别指定与杯赛桥梁、培养效果及东京 U11 争下季 U12 名额的地方实例，配双语文本及 `source_ids`。 |
| `development_design.sources[]` | 唯一 `id`、双语 `label` / `note`、官方 `url` 和 `checked_at`；说明赛季、地域及全文/搜索索引核查边界。正文、分析和来源说明均须双语，引用须可解析。 |
| `pyramids[]` | 固定三条：`senior`、`u19`、`u16`。 |
| `layers[]` | 层级 ID、tier、稳定赛制说明和官方来源。西甲俱乐部青训不等于西甲出场。 |
| `contract_types[]` | `professional`、`youth-formation`、`unknown`。 |
| `placements[]` | 一名球员在某一层级的样本。必须带 `player_id` 或 `featured_record_id`。 |
| `appearance_status` | `appeared`、`registered-no-appearance`、`contract-only`、`observation`。 |

`spain.html` 先展示培养机制、两张五国对照表与日本校园通道，再按金字塔和落点表连接球员。比赛人数、是否记分、是否公布排名、球队是否跨季升降、个人是否可上调是独立维度；Juvenil B/C 不能混作成年 B/C 队。培训协议、年龄参赛许可、职业合同和正式出场必须分开读。制度块由 `build-site-data.mjs` 原样输出到 `overview.json`，不可手改生成数据。

## 青训机构专题现状

七个重点青训专题采用 `schema_version: 2`。`people[]` 保存专题内唯一人物，`roster_views[].members[]` 只保存人物与批次的关系；其他旧专题仍可保留内嵌 `players[]`。

| 字段 | 含义 |
| --- | --- |
| `people[].id` | 专题内稳定人物 ID；跨批次重复出现仍只保留一个人物。 |
| `people[].player_id` | 可选的主球员库 ID；仅在现有身份可可靠匹配时关联。 |
| `members[].relationship` | `development-core`、`batch-participant`、`short-training`、`tournament-only`、`partner-player`、`project-adjacent` 或 `prediction-only`。 |
| `members[].verification_status` | `verified` 或 `needs-review`；待核线索不计入已验证人数。 |
| `counting` | 批次的公开人数、已列人数、唯一人数、已核人数、待核人数、完整度和口径说明。 |
| `event_records`、`program_metrics` | 赛事结果和项目宣传/执行数字，不得伪装成人物。 |

万达西班牙计划的批次视图增加 `cohort`（期数）、`year`（年份）和可用的 `source_url`。`counting.count_basis` 区分 `approximate-program-count`（项目概数）、`conditional-selection-quota`（审核后选送名额）、`announced-selection`（公示入围）及 `unknown`。`reported_count: null` 仅用于 `unknown` 且 `completeness: partial` 的未知人数，页面显示 `-`，不能当作零或用累计差额推算。

万达的 `program_metrics` 延续 `name/local_name/role/note/source_url`，补充 `id`、`metric_type`、数值 `value`、`time_scope`、`as_of`、`source_published_at`、`source_checked_at` 和 `verification_status`。其中 `as_of` 是来源陈述的快照截止日；精确统计日期未给出时以文章日期为界，并在 `time_scope` 明确实际统计期间（如 2025 赛季初），不伪造日期。`breakdown` 保存分项，`person_id/person_ids` 引用专题人物；`competition_name` 标明生涯累计所属联赛，不挂到某一赛季的赛事 ID。单一非官方来源使用 `provisional`；这些历史统计不参与已验证人物人数，也不覆盖主球员库当前注册或赛季统计。

`dossiers[].people[].current_status` 用于专题人物唯一的当前状态：

| 字段 | 含义 |
| --- | --- |
| `category` | `active-first-team`、`active-reserve`、`active-professional`、`retired`、`retired-coach`、`youth-development` 或 `needs-review`。 |
| `organization`、`role` | 当前可核组织和球员/教练角色。 |
| `as_of` | 现状核查日期。 |
| `confidence` | `high`、`medium` 或 `low`。 |
| `source_label`、`source_url` | 当前状态的直接来源。 |

专题名单是代表性产出档案，不等同于基地完整毕业生名册。当前去向无法可靠确认时使用 `needs-review`，不得沿用过期俱乐部冒充现状。

## 足球故事

`data/raw/football-stories.json` 为人物和机构提供可复用故事结构。`related_entities[]` 可引用教练、专题、专题人物、留洋记录或另一篇故事；页面只把引用用于导航，不改变原实体事实。

`data/raw/youth-training-disputes.json` 汇总国内青少年培训协议纠纷。`cases[]` 必须同时记录年龄、主张金额、足协态度和最终结果；`claimed_amount` 是机构或当事人主张，不是已裁决金额。`cfa_rules[]` 记录协会文件口径，不替代个案结果。

`public_disputes[]` 必须包含日期、主题、`claim_status`、`response_status`、具名发言人的转述、原始链接和编辑边界。单方有关违法、牟利、举报或伤害的说法只能记录为有归因主张，除非存在生效裁判或主管机关结论。故事中的身份辨析属于强约束：孙继海就读大连实验小学，不得列为东北路小学校友；1986年出生的王晓龙不得与1979年同名球员或王啸龙混合。

## `tournament_participation`

该字段不只记录正式赛事，也可记录集训、留洋跟踪和专题参与，但必须用 `squad_status` 区分状态。

| 字段 | 含义 |
| --- | --- |
| `competition_id` | 可选，关联 `data/raw/tournaments.json` 中的赛事 ID。 |
| `label` | 可读名称。 |
| `team` | 代表队、俱乐部或项目名。 |
| `squad_status` | 名单状态，例如 `registered`、`called-up`、`tracked`、`pending-transfer`。 |
| `roster_status` | 可选的细分边界，例如实际赛事名单、赛前替补、被替换或后续集训；具体枚举由赛事 archive 的 `roster_boundary` 说明。 |
| `season` | 统计赛季；国内 2026 分赛事统计固定为 `2026`。 |
| `competition_level` | 赛事层级，例如成年顶级联赛、成年杯赛或 U21 青年联赛；不得跨层级汇总。 |
| `appearances`、`starts`、`substitute_appearances` | 出场、首发、替补出场；已确认未出场写 `0`，未知或未完成逐场复核才用 `null`。 |
| `goals`、`minutes` | 正式比赛进球和标准分钟；点球大战进球不计入，是否计补时由赛事统计说明约定。 |
| `yellow_cards`、`red_cards` | 黄牌、红牌汇总；已确认无牌写 `0`。 |
| `stats_as_of` | 本条累计统计的比赛截止日。 |
| `statistics_status` | `complete` 表示截止日内逐场完整，`partial` 表示只有部分字段或比赛得到确认。 |
| `source_checked_at` | 统计来源最后核查日。 |
| `statistics_sources` | 直接支撑统计的比赛报告或统计页 URL 数组。 |
| `statistics_scope` | 留洋卡片可用的可选范围：`club-match` 为已核俱乐部单场，`club-season` 为明确的俱乐部赛季统计。必须同时有 `season`、`team`、`competition_level`、`stats_as_of`、`source_checked_at` 和 `statistics_sources`；不能用于把国家队或无明确范围的旧记录算作本赛季俱乐部累计。 |
| `note` | 统计范围和来源说明。 |
| `headline` | 可选的页面重点句，中英各一条。只放已经写进本条统计的正式比赛节点；球员详情页会把它放在抬头，不替代 `note` 里的分钟冲突和来源边界。 |

部分赛事会在 `tournament-archive` 集中维护逐人统计，并由 loader 合并到此字段。中国 U20 2025 和中国 U23 2026 均采用这一方式，避免在每个球员文件中重复维护逐场汇总。

`tournament-archive.china_matches[].china_lineup` 保存首发和替补。替补项可包含 `minute`、`display_minute`、`replaced_player_id` 和 `replaced_player`；未使用替补以 `status: "unused"` 明示。`china_cards` 的事件类型只使用 `yellow`、`second-yellow-red`、`straight-red`，每条必须包含球员 ID、球员名和分钟。

## AFC 对照候选批次

`data/raw/afc-comparison-rosters.json` 的 `rows[]` 只保存可由官方终报名闭环的国家队球员。`candidate_batches[]` 用于记录已经确认赛事或项目身份、但尚未取得完整报名表的研究线索。

- `candidate_status: partial-source-audit` 表示只完成来源和实体边界审计，不代表名单完成。
- `eligible_for_player_generation: false`、`known_player_count: 0` 和 `expected_count: null` 必须同时保留；不得用零散明星、比赛截图或昵称生成球员记录。
- `national_team_claim: false` 表示俱乐部学院或邀请联队不得被聚合成国家青年队。
- `country_context` 只记录研究线索所在地区；`country_assignment_status` 说明该归属是否已由可靠来源核实。
- 候选批次在 `tournament-archive[].comparison_roster_candidates` 中保留对应赛事边界；只有获得官方完整名单后，才迁移到 `rows[]` 和 `data/raw/players/*.json`。

## `external_links`

每条来源链接必须包含：

| 字段 | 含义 |
| --- | --- |
| `type` | 来源类型，见治理文档枚举。 |
| `label` | 可读来源标题。 |
| `url` | `http` 或 `https` 链接。 |

常用类型包括 `official`、`club`、`stats`、`news`、`wikipedia`、`transfermarkt`、`school`、`profile`、`match`、`reference`。

## `verification`

| 字段 | 含义 |
| --- | --- |
| `status` | 核验状态，例如 `verified`、`mixed-source`、`provisional`、`needs-review`、`conflict`、`stale`、`rejected`。 |
| `last_checked` | 最近核查日期，格式 `YYYY-MM-DD`。 |
| `notes` | 证据链、冲突、降级使用或待核事项。 |
| `evidence` | 可选，结构化证据数组。 |

`verification.notes` 不应只写“已核实”，应说明哪些来源支撑哪些事实。

复核时效使用 `npm run audit:freshness -- --as-of YYYY-MM-DD` 非阻塞报告；添加 `--format json` 可输出结构化结果，添加 `--strict` 才会因存在过期记录返回失败。

## 赛事记录

`data/raw/tournaments.json` 维护页面赛事卡片。

| 字段 | 含义 |
| --- | --- |
| `id` | 赛事 ID，被球员记录引用。 |
| `name`、`short_name` | 完整名称和短名称。 |
| `focus_level` | 页面关注层级。 |
| `status` | 赛事状态。 |
| `last_checked` | 最近核查日期。 |
| `date_range` | `start` 和 `end` 日期。 |
| `focus_teams` | 重点关注队伍。 |
| `headline` | 页面摘要。 |
| `notes` | 口径、赛果和边界说明。 |
| `broadcast_plan` | 可选的单场转播计划；拆分比赛时间、场地、平台账号、核查状态与官方来源。 |
| `ticketing` | 可选的现场观赛信息；记录销售状态、币种、票档、套票折扣、官方销售渠道与库存边界。 |
| `sources` | 赛事来源列表。 |

`broadcast_plan.status` 使用 `complete`、`partial` 或 `unavailable`。`complete` 至少要有一个已核平台，每个平台用 `name` 和 `channels[]` 区分发布主体与微博、抖音、快手、视频号等具体渠道；比赛对象、阶段、场地使用中英双语字段。平台未被官方预告列出时不得根据上一场比赛、节目表聚合站或惯例补写，边界写入 `note`。

`ticketing.status` 使用 `announced`、`on-sale`、`closed` 或 `unavailable`。`on-sale` 必须同时有公开票档和销售渠道；`price_tiers` 只表示官方公布的价格层级，不代表实时余票，套票与老用户优惠分别写入 `packages`、`loyalty_offer`，退改和库存边界写入 `note`。

`data/raw/tournament-archive.json` 维护更细的历史赛事、赛果、中国队比赛、关键球员、`source_version` 和 `source_conflict_note`。男子 U20 谱系另使用以下统一字段：

`comparison_rosters` 用于声明跨国家对照组的完整名单边界。每项包含 `country`、`status`、`expected_count`、`source_url`、`source_checked_at` 和 `note`；`complete-final-registration` 必须对应 23 条唯一 `final-squad` 参与记录，`not-applicable` 必须为 0 条且不得推断生成球员。

| 字段 | 含义 |
| --- | --- |
| `status` | `completed`、`upcoming` 或 `cancelled`；取消届冠军、亚军为空。 |
| `date_range`、`date_precision` | 精确日期使用 `exact`；官方日期未公布时使用 `tbc`，且开始、结束日期均为 `null`。 |
| `participants.status` | `complete`、`partial` 或 `cancelled-snapshot`。 |
| `participants.teams[]` | 决赛圈球队；包含 `team`、`entry_status`，可选 `qualification_route`、`confirmed_at`。 |
| `participants.teams[].entry_status` | `host`、`qualified` 或 `participant`。主办身份不自动改写为资格赛晋级。 |
| `final_draw.status` | `complete`、`pending` 或 `cancelled`。 |
| `final_draw.groups[]` | 决赛圈小组，每组包含 `name` 和 `teams`；必须与完整参赛队全集一致且不得重复。 |
| `qualifiers[]` | 可选资格赛层，包含阶段、日期、赛制说明、赛区主办地与资格赛分组，不得混入决赛圈 `participants`。 |
| `source_checked_at` | 本届信息的最近核查日期。2027 未来赛事的当前截点为 `2026-07-12`。 |
| `source_version` | 字段级来源版本，说明哪些来源支撑主办、日期、赛果、参赛队和抽签。 |
| `cfi_scouting_map` | 2026 世少赛中国队四场比赛的非官方球探图。`author_top_three` 按作者在原帖中点名的顺序保存球员 ID，不按分数重排。`players` 保留图中原名、位置代号、年龄和 CFI Index 2.0；仅截图显示分钟时记录 `minutes`，缺省不代表零。与小组赛 `scouting_watch` 的角色评分不可混用。 |

`china_status` 允许 `qualification-cancelled`，用于资格路径或赛事因取消而中止的届次。旧届官方资料不足时，可用 RSSSF、赛事技术报告或 Wikipedia 作二级交叉来源，但需保留来源类型和核查日期。

2002 中国成年世界杯与 1983—2005 中国 U16/U17/U20 世界赛的 `china_squad[]` 固定包含 `appearances`、`starts`、`substitute_appearances`、`minutes` 和 `goals`。`minute_status.available_fields` 与 `missing_fields` 必须完整且互斥地声明五个字段的可用性：已核实值使用非负整数，资料不足的字段必须是 `null`，不得按比赛场次、首发阵容、换人时间或标准比赛时长推算。`minute_status.status` 为 `partial` 时必须解释来源边界；只有五项均已从可靠逐场或技术报告核实时才能写 `complete`。

`minute_status.verified_totals` 保存本届中国队的可复算审计总计：`matches` 必须等于 `china_matches` 数量，其他键只能对应 `available_fields`。校验器要求逐人加总与这些值完全一致；存在完整首发数据时，首发总数还必须等于比赛数乘 11，出场总数必须等于首发与替补登场总数之和。分钟总计采用技术报告直接公布的逐人值之和，不以比赛时长倒推，因此红牌等特殊情况不会被错误填平。

## 留洋历史

`data/raw/overseas-history.json` 由留洋分层、国家记录和独立试训记录组成：

| 字段 | 含义 |
| --- | --- |
| `bucket_definition` | 留洋层级定义，例如五大联赛、欧洲其他、亚洲其他、大洋洲其他、美洲其他等。 |
| `countries` | 各国家/地区的留洋摘要、featured records 和 checklist。 |
| `countries[].historical_trial_records` | 有可靠来源的历史海外训练/试训事件；必须明确 `signed`、`registration_changed`，不得混入正式留洋人数。 |
| `countries[].naturalized_players` | 中国归化球员专题；主名单按成年国家队已出场或足协正式征召收录，并保存归化前后海外职业路径。 |
| `chinese_heritage_players` | 全球华裔球员观察专题；按 2026 世界杯、现役资格观察和历史人物分组，保存华裔背景、代表队边界、足球履历与逐人来源。 |
| `overseas_support_policies` | 中国籍球员海外训练比赛资助政策；保存适用对象、准入条件、资助项目/档位、申报窗口、资金用途、理论上限边界及来源。 |
| `overseas_training_programs` | 中国球员成批出国培训计划对照；保存项目机制、人数口径、目的地、组织方、阶段时间线、成果、证据边界及专题关联。 |

留洋历史记录要区分正式一线队联赛、杯赛、梯队、低级别联赛和纯青训经历，不混算。

`big_five_appearance_checklist.entries[].featured_record_id` 必须指向同一国家的 `featured_records[].id`。checklist 的 `appearances` 和 `goals` 只统计五大联赛顶级联赛正式比赛；featured record 可在 `notes` 中说明杯赛、梯队或低级别经历，但不得并入该数字。

`featured_records[]` 中只有 `active_abroad: true` 的记录算“现役留洋”；缺省或 `false` 都视为历史记录。同一国家同一球员（按 `local_name`）最多一条现役记录，`club` 只写一家当前俱乐部，不用 “A / B” 汇总多段经历；转会后把旧记录改为 `active_abroad: false`，在 `notes` 写明去向、在 `verification.notes` 写明与哪条现役记录冲突，再新增一条当季记录。现役记录必须有 `verification.last_checked`（ISO 日期）和 `verification.notes`（核对依据）。日韩现役记录若核对日期不晚于 `europe-top-leagues-japan-korea.json` 的 `checked_at`，俱乐部须与该数据集一致。`appearance_label`、`summary`、`status`、`notes` 会展示给读者，不写编辑流程说明；内部备注放在不展示的 `editorial_notes` 字符串数组中。

留洋专页以 `overview.generated_at` 为参照日：俱乐部最后确认日期超过 12 个月或缺失的现役样本，移入“待复核”折叠区，不计入当前样本和各国统计。球员档案的确认日期取 `source_layers` 中覆盖 `registration_club` 的最新 `checked_at`，否则取 `verification.last_checked`；`registration_club.status` 为 `tournament-snapshot` 时只取赛事快照的 `as_of`。卡片上的“国内出身”只显示本国俱乐部或青训机构，国字号梯队不算；没有记录时不显示该行。

历史试训记录使用 `historical-trial-only`，只说明曾发生训练或试训，不代表签约、注册或正式比赛经历。若俱乐部与国内报道对“训练/试训”用词不同，应在 `summary` 保留口径差异。

归化球员专题不并入 `verified_records` 或当前留洋人数。`china_team_status` 仅允许 `senior-capped`、`senior-squad`；前者须有成年国家队比赛证据，后者只表示中国足协正式征召。`naturalization_path` 区分 `heritage` 与 `non-heritage`。`career_segments[].phase` 标明归化前、归化后海外阶段或原成长体系回归，避免把出生国职业履历误写成“从中国出发留洋”。仅有中国国籍或俱乐部注册、尚无中国成年队出场或正式征召证据的案例不进入主名单。

全球华裔球员观察与中国归化球员专题相互独立。华裔背景不推导中国国籍、中国队参赛资格或个人身份认同；`representation_status` 区分成年国脚、青年国脚、资格观察、已绑定其他足协和战时非正式代表。`world_cup_2026` 仅用于有 FIFA 名单或比赛证据的本届参赛球员。

海外资助政策不并入当前留洋人数。`status` 只表示数据核查时的计划阶段；符合年龄、注册或赛事条件不等于申报成功，申报也不等于已经公示、签约或获款。`support_items` 保留固定金额、区间和系数说明；`reported_upper_bound` 必须标明理论上限，不得写成保底金额。`non_subsidy_boundaries` 用于明确 FIFA/中国足协培训补偿、联合机制补偿属于培养机构之间的补偿，不是发给球员或家庭的海外生活补贴。

每项政策必须有 `scope_level`（`national` 或 `municipal`），全国与地方政策分开呈现、不合并人数。已公示名单写入 `recipient_list`：`label`、`published_at`、`notice_period`、`ordering_note` 和 `entries`；公示名单只表示进入公示，不推导签约、出境或获款。

出国培训计划不并入当前留洋人数。`model` 区分国字号整队驻外、大赛备战集训、多俱乐部分流和精英学院嵌入；`participant_scope` 必须保留首批、累计或报道冲突口径。项目成员、海外训练、当地注册、正式比赛和成年职业出口不能互相推导。万达逐名专题当前固定 2012—2016 五批；2017 年第六批只作为有官方来源的项目时间线事实，取得完整名单前不修改五批人数契约。

留洋页读取已有字段，不从描述文字实时解析数字：欧洲跨年赛季采用 `YYYY-YYYY`（7 月至次年 6 月），自然年赛季采用 `YYYY`，按站点数据参考日筛选。单场记录只展示自身场次，不求和；青年队、B 队与一线队保留各自球队和赛事名。生成器保留这些字段到 `data/site/players.json` 和 `overview.json`，无需新增平行统计库。

## 欧洲前八联赛日韩球员快照

`data/raw/europe-top-leagues-japan-korea.json` 与代表性留洋历史档案分开维护，回答“在标注赛季和核查日，有哪些日本、韩国球员效力于欧洲主要顶级联赛”。完整视图位于 `big-five.html#europeTopLeaguesSection`，留洋页保留摘要和双口径对照。

`overseas.html` 顶部当前样本由球员档案和明确现役的非中国历史记录按人去重得出，包含其他地区及不同队伍层级，并排除缺日期或超过 365 天的待复核归属。它不是前八名册的副本；国别卡中的档案数、历史建档数和赛事快照数均从实际纳入项派生，日期为这些项的归属日期范围。顶部统计不随列表筛选改变。

| 字段 | 含义 |
| --- | --- |
| `checked_at`、`season` | 名册核查日期和赛季。 |
| `scope_note` | 双语统计边界；只统计男子顶级联赛一线队当前注册，租借计入当前俱乐部。 |
| `coefficient_ranking` | UEFA 年终五年协会俱乐部系数版次、覆盖周期及前八联赛排序。 |
| `players[]` | 球员国别、多语姓名、位置、当前俱乐部、联赛、所属协会和租借状态。 |
| `players[].market_value` | 可选的当前欧元估值；只有直接核到 Transfermarkt 国籍榜或个人估值曲线时才填写。 |
| `market_value_methodology` | 估值批量更新时间窗、提供方和“估值不是转会费”的展示边界。 |
| `sources[]` | 系数、名册、夏窗变动与身价来源账本。 |

2026/27 快照固定为日本 60 人、韩国 15 人，共 75 人；其中五大联赛 41 人。身价覆盖 33 人，未覆盖者保留空值，不按合同、转会费、年龄或同队球员估算。

## 五大联赛中日韩一线队角色

`data/raw/big-five-cjk-squad-roles.json` 给 `big-five.html` 使用。日韩球员必须能对上前八联赛快照里的五大联赛一线队；中国另计已核到一线队名单、但不在那份日韩快照里的球员。

| 字段 | 含义 |
| --- | --- |
| `league_minutes`、`matches_available` | 统计窗口内的国内联赛分钟，以及用来做分母的已赛场次。杯赛、欧战和国家队不计入。 |
| `league_appearances` | 可选；同一来源窗口内明确确认的联赛出场次数，未知缺省或为 `null`。不得由分钟或俱乐部已赛场次换算；已知零保留 `0`。 |
| `minutes_basis` | `league-log`、`league-table`、`inferred-zero` 或 `missing`。缺失分钟不得推算角色。 |
| `role_scale` | 核心 ≥75%，主力 ≥50%，轮换 ≥25%，替补为已出场但低于 25%，边缘为 0 分钟。页面按这个比例现算，不另存角色。 |

## 五大联赛 U19 出场

`data/raw/big-five-u19-appearances.json` 给 `big-five.html` 的 U19 出场榜使用，由 `scripts/sync-big-five-u19-appearances.mjs` 从 ESPN 比分板、比赛摘要、球队名单和球员档案生成。

```bash
npm run sync-big-five-u19 -- --as-of 2026-12-13
```

| 字段 | 含义 |
| --- | --- |
| `cohort.min_birth_year` | 只按出生年份截断，不看月份；2026/27 为 2007，即 2007 年及以后出生。 |
| `competition_scope` | 固定为 `league_only`：只算五大联赛顶级联赛，杯赛、欧战和国家队不计入。 |
| `players[]` | 一名球员在一个联赛一家俱乐部一行；赛季中转会的球员可有多行，`summary.unique_players` 按 ESPN 球员 ID 去重。 |
| `minutes` | 按 90 分钟口径，由首发、换人和红牌时间计算，补时不计；不是官方分钟。`minutes_unresolved_matches` 记录无法确定上下场时间的场次，正常应为 0。 |
| `birth_date_source` | `espn` 或 `transfermarkt`。ESPN 缺生日，或把出场记到同名球员档案时，必须在 `birth_date_overrides[]` 写明生日、Transfermarkt 球员 ID 和 `source_url`（可加 `nationality`、`note`），重跑同步脚本后生效；改正后早于门槛年份的球员会被剔除。 |
| `unresolved_birth_dates[]` | 出场但没有生日的球员；非空时校验失败，不能静默剔除。 |

## 亚洲教练

`data/raw/big-five-asian-coaches.json` 维护五大联赛顶级联赛亚洲教练样本。

| 字段 | 含义 |
| --- | --- |
| `primary_scope_record` | 主口径汇总。 |
| `scope_counts` | AFC 主口径和广义边界统计。 |
| `coaches` | 教练明细。 |
| `excluded_or_boundary_notes` | 排除项和边界样本说明。 |

每名教练应说明 `association_confederation`、`counted_in`、`record_scope`、`top_flight_record`、`club_records`、`confidence` 和来源。

`data/raw/asian-coaches.json` 单独维护五大联赛之外的扩展样本。一个教练实体可挂多个 `stints`，避免国家队和俱乐部经历重复建档。Issue #12 第二批加入 Kevin Muscat、Kim Pan-gon、Akira Nishino、Masatada Ishii、Amir Ghalenoei 和 Choi Kang-hee；这些记录不写入五大联赛主表。

| 字段 | 含义 |
| --- | --- |
| `association`、`association_confederation` | 教练归属足协及洲足联，用于区分 AFC 主口径和 UEFA 地理边界项。 |
| `counted_in` | 统计口径，例如 `afc_member_association`、`geographic_broad`。 |
| `stints[].team_type` | `club`、`senior_national_team` 或 `youth_national_team`。 |
| `stints[].role_scope` | 俱乐部一线队、成年国家队或青年国家队。 |
| `stints[].competition_scope` | 欧洲非五大顶级联赛、AFC 成年/青年国家队、亚洲顶级联赛或 AFC 俱乐部赛事。 |
| `stints[].period` | 结构化开始和结束月份；现任时 `end` 为 `null`。 |
| `record_audit_counts` | 扩展表中 `complete` / `pending` 任期数量；必须与逐段状态加总一致。 |
| `stints[].record` | 声明赛事内的场、胜、平、负、积分；必须满足场次等式和 `points = 3 * wins + draws`。仅 `record_audit.status: pending` 时允许为 `null`。 |
| `stints[].record_audit` | 逐段声明 `competitions`、覆盖起止、逐场来源、核查日、复核日和未闭环说明。开放任期复核间隔不得超过90天。 |
| `stints[].source_links`、`verification` | 官方来源类型、核查日期和事实说明。 |

## 中国青训教练

`data/raw/china-youth-development-coaches.json` 与国字号青年队教练、亚洲一线队主教练分开维护。当前21人覆盖石门五小、王楚、根宝基地、东北路小学、嗨球少年、山东泰山/鲁能足校体系、恒大足校、清华附中、中国足球小将和阿勒泰地区体校；唐晓程、崔鹏分别只按2025年U15、U17赛事快照记录，徐亮、毛剑卿只按2023年快照记录，柳忠云标为前总教练并保留持续返校指导的边界。嗨球少年只写入具名教练，不把近90名未核出生日期的孩子写入主球员库。

| 字段 | 含义 |
| --- | --- |
| `organization` | 教练对应的学校、足校、职业梯队、独立基地、地区体校或民间项目；`type` 明确组织类别。 |
| `role`、`age_bands` | 公开可核的训练职责和年龄段，不从单场带队自动外推为全校总教练。 |
| `period` | 年份任期或赛季快照；`confirmed-2025` 表示只能确认该年度，不等于持续现任。 |
| `methodology_tags` | 来源能够支持的培养特征，用于检索，不作为主观教练排名。 |
| `source_links[].claim` | 逐条说明来源支撑的人名、岗位、成果或任期事实。 |
| `verification` | 核验状态、日期和边界；模糊的“某教练”称呼不得替代全名。 |
| `batch_assignments` | 民间项目按出生年份拆分的实际带队快照；每批次必须写明职责、年龄段、核查年度和独立来源，不能把创办人身份自动外推为所有批次完整教练组。 |

“现任”只在核查日仍有机构或赛事资料支持时使用。单届赛事能够确认的梯队岗位使用 `confirmed-YYYY` 或历史年份任期；没有离任公告不能反向证明持续任职。Issue #12 的国内扩展因此保留“已核样本”和 watchlist 两层，不用跨年份报道拼出一张虚假的现任全表。

## 生成字段

`data/site/**` 由脚本生成，不应手工编辑。`data/site/overview.json` 的 `generated_at` 当前由 `scripts/build-site-data.mjs` 中常量控制，不是构建时自动日期。只改文档时不更新 `generated_at`。

`data/site/meta.json` 额外公开以下派生字段：

| 字段 | 含义 |
| --- | --- |
| `schema_version` | meta 结构版本；当前为 `1`。 |
| `build` | 本地为可复现的 `unstamped`；部署副本才写入 commit、构建时间和 `deployed`。 |
| `sample_notice` | 中英文样本声明，明确仓库研究样本不代表官方全量。 |
| `coverage_summary` | 数据集数、记录数、过期和待复核记录汇总。 |
| `datasets[].quality` | `complete`、`mixed`、`partial`、`needs-review`、`stale`、`excluded` 数量；过期优先于完整度。 |
| `datasets[].source_tiers` | 按现有 1—6 级来源政策汇总；不能确定时归入 `unclassified`。 |
| `datasets[].missing_fields` | 当前样本的待补字段及影响记录数。 |
| `catalog_quality` | 项目目录和教练目录按稳定 ID 发布的质量、来源等级、核查日和待补字段。 |

## 球探观察池

`data/raw/scouting-watchlist.json` 使用 `schema_version: 2`，保存不能单独作为官方事实的公开球探报告线索和来源访问审计。首个球员级来源为 Football Talent Scout（S2）；Eyeball（S3）因 Portal 需要登录，先以 `source_audits` 保存公开层核查结果。

| 字段 | 含义 |
| --- | --- |
| `source` | 来源名称、运营者、官网、服务条款、等级、核查日和中英文风险说明。 |
| `records[].player_id` | 可选站内稳定球员 ID；仅用于关联，不允许反向覆盖主球员事实。 |
| `report_type` | `image-report`、`talent-of-the-day`、`player-profile` 或 `guest-report`。 |
| `source_scope` | 链接指向 `individual`、`country-index` 或 `category-index`。 |
| `potential_rating` | 来源发布时的 10 分制报告快照；未公开评分为 `null`。 |
| `summary` | 报告的中英文短摘要，不复制全文。 |
| `source_url`、`source_checked_at` | 原始公开页面或索引及最近链接核查日。 |
| `related_collections` | 同一来源的国家/专题合集入口。 |
| `source_audits[]` | 付费或登录型球探来源的公开访问状态、目标口径、风险说明和可复核结果。 |
| `source_audits[].scope.named_afc_player_count` | 公开材料中实际具名、且满足 AFC 国籍口径的球员数量；不得用平台覆盖规模推算。 |
| `source_audits[].asia_linked_leads` | 在亚洲联赛/俱乐部出现、但不满足 AFC 国籍口径的具名线索；必须保留 `afc_national_player=false` 和官方交叉核验。 |

观察池不得出现 `registration_club`、`national_team`、`market_value` 或 `verification` 等核心事实覆盖字段。Eyeball 首轮公开审计只确认 4 名非 AFC 国籍球员的沙特联赛关联，因此不增加亚洲球员主表人数。
## UEFA Youth League historical season index

`data/raw/uefa-youth-league.json` 中的 `historical_season_index` 保存青年欧冠赛季级历史档案。它与用于页面深度展示的 `seasons` 分开：历史索引现已包含 2013/14—2022/23 的完整球队边界，逐场比赛仍可分阶段补齐。

2010—2013 的赛事边界单独保存在 `lineage`，不混入正式赛季索引：`prehistory` 中的 `precursor-event` 表示 2010 UEFA Under-18 Challenge 前身试验赛，`not-established` 表示 2010/11—2012/13 赛事尚未创办，`launch-approved` 表示 2012 年获批且首届定于 2013/14。`not-established` 不得填写参赛队、比赛或冠亚军，也不能与 `cancelled`（赛事已经存在但当季取消）混用。

| `lineage` 字段 | 类型 | 说明 |
| --- | --- | --- |
| `coverage_start_year` / `coverage_end_season` | integer / string | 当前谱系覆盖边界为 2010 至 2022/23。 |
| `first_official_season` | string | 首个正式 UEFA Youth League 赛季，固定为 `2013/14`。 |
| `boundary_note` | localized text | 解释前身试验赛、未创办周期与正式赛季的统计边界。 |
| `prehistory` | object[] | 按时间保存前身事件、未创办周期和赛事获批节点，并逐条引用 UEFA 官方来源。 |

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` / `label` | string | 内部赛季 ID 使用 `YYYY-YY`，展示名使用 UEFA 的 `YYYY/YY`。 |
| `status` | enum | `completed`、因赛历中断而延期完成的 `completed-delayed`，或未进行比赛的 `cancelled`。 |
| `start_date` / `end_date` | date \| null | 已举办赛季使用 ISO 日期；取消且未开赛的赛季必须为 `null`。 |
| `entrant_count` | integer | 已举办赛季的参赛规模；取消赛季可记录官方抽签规模，但须在冲突说明中注明并非实际出赛数。 |
| `paths` | string[] | 当季资格路径，如欧冠路径和国内青年冠军路径。 |
| `teams_by_path` | object | 已举办赛季的完整参赛队。键固定为 `champions_league`；2015/16 起另有 `domestic_champions`。各路径球队不得重复，合计必须等于 `entrant_count`。 |
| `published_draw_teams_by_path` | object | 仅用于 2020/21：保存 UEFA 取消赛事前已公布的两路径抽签球队。它不是实际参赛统计，取消赛季不得同时出现 `teams_by_path`。 |
| `format_summary` | localized text | 当季赛制、路径和特殊赛历说明。 |
| `champion` / `runner_up` | string \| null | 取消赛季必须为 `null`。 |
| `semi_finalists` | string[] | 两支止步半决赛的球队；取消赛季为空数组。 |
| `top_scorers` | object[] | UEFA 官方赛季最佳射手及俱乐部、进球数；并列时全部保留，来源冲突写入 `source_conflict_note`。 |
| `final` | object \| null | 决赛日期、场地、城市、国家、双方与比分；取消赛季为 `null`。 |
| `coverage` | object | 分别标记完整参赛队、淘汰赛和全量逐场比赛是否已采集。已举办历史赛季的 `participating_teams` 为 `complete`；2020/21 为 `draw-published-not-played`。 |
| `source_version` | string | 本条采用的 UEFA 页面或公告版本说明。 |
| `source_checked_at` | date | 最近核查日期。 |
| `source_conflict_note` | string | 命名、延期、场地例外、取消赛季参赛规模等口径说明；无冲突时也明确记录。 |
| `source_ids` | string[] | 指向同文件 `sources` 中的官方来源。 |

世界杯预测字段、模型边界和更新方式见 `docs/world-cup-forecast.md`。`world-cup-forecast.json` 的顶层结构为 `metadata`、`methodology`、`assumptions`、`backtest`、`editions` 和 `sources`；概率使用 0—1 小数，`interval_80` 保存第 10—90 百分位。
