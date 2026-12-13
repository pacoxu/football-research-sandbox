# SQLite 本地库

更新时间：2026-12-13

`scripts/sync-sqlite.mjs` 会把当前 JSON 数据同步到 `storage/youth-football.sqlite`。这个数据库用于本地查询、调试和后续分析，不提交仓库，也不发布到 GitHub Pages。

## 生成方式

```bash
npm run sync-sqlite
```

或：

```bash
npm run prepare-data
```

脚本每次运行都会删除旧的 `storage/youth-football.sqlite` 并重建。`storage/*.sqlite`、`storage/*.sqlite-shm`、`storage/*.sqlite-wal` 已在 `.gitignore` 中排除。

## ER 图

```mermaid
erDiagram
  players ||--o{ player_pathways : has
  players ||--o{ player_competitions : has
  players ||--o{ player_links : has
  players ||--o{ player_source_layers : has
  overseas_buckets ||--o{ overseas_records : has

  china_youth_development_coaches {
    TEXT id PK
    TEXT name_zh
    TEXT organization_name
    TEXT organization_type
    TEXT role
    TEXT age_bands_json
    TEXT period_json
    TEXT source_links_json
    TEXT verification_json
  }

  players {
    TEXT id PK
    TEXT name
    TEXT local_name
    TEXT country
    TEXT birth_date
    TEXT age_band
    TEXT primary_position
    INTEGER height_cm
    INTEGER weight_kg
    TEXT registration_club_name
    TEXT registration_club_country
    TEXT registration_organization_type
    TEXT parent_organization_json
    TEXT education_partner_json
    TEXT league_system_override
    TEXT overseas_bucket_override
    TEXT overseas_status
    TEXT focus_tags_json
    TEXT verification_status
    TEXT verification_last_checked
    TEXT verification_notes
  }

  player_pathways {
    TEXT player_id FK
    INTEGER stage_order
    TEXT stage_label
    TEXT organization
    TEXT country
    TEXT organization_type
    TEXT parent_organization_json
    TEXT education_partner_json
    TEXT competition_context_ids_json
    TEXT note
  }

  player_competitions {
    TEXT player_id FK
    TEXT competition_id
    TEXT label
    TEXT team_name
    TEXT squad_status
    INTEGER appearances
    INTEGER goals
    INTEGER minutes
    TEXT note
  }

  player_links {
    TEXT player_id FK
    INTEGER link_order
    TEXT link_type
    TEXT label
    TEXT url
  }

  player_source_layers {
    TEXT player_id FK
    INTEGER layer_order
    TEXT layer_type
    TEXT label
    TEXT url
    TEXT checked_at
    TEXT confidence
    TEXT fields_json
    TEXT claim
  }

  tournaments {
    TEXT id PK
    TEXT name
    TEXT short_name
    TEXT focus_level
    TEXT status
    TEXT last_checked
    TEXT start_date
    TEXT end_date
    TEXT date_precision
    TEXT focus_teams_json
    TEXT headline
    TEXT notes_json
    TEXT sources_json
  }

  projects {
    TEXT id PK
    TEXT name
    TEXT status
    TEXT priority
    TEXT focus_tags_json
    TEXT summary
    TEXT next_step
    TEXT watch_items_json
  }

  overseas_buckets {
    TEXT country PK
    TEXT status
    INTEGER verified_records
    TEXT bucket_focus_json
    TEXT seed_examples_json
    TEXT big_five_appearance_checklist_json
    TEXT notes
  }

  overseas_records {
    TEXT id PK
    TEXT country FK
    TEXT name
    TEXT local_name
    TEXT bucket
    TEXT league
    TEXT club
    TEXT season
    TEXT status
    TEXT history_year_range
    INTEGER appearances
    TEXT appearance_label
    INTEGER active_abroad
    INTEGER competitive_debut
    TEXT summary
    TEXT notes_json
  }

  dossiers {
    TEXT id PK
    TEXT name
    TEXT status
    TEXT last_reviewed
    TEXT focus_tags_json
    TEXT summary
    TEXT source_title
    TEXT source_path
    TEXT supporting_documents_json
    TEXT scope_note
    TEXT role_model_json
    TEXT timeline_json
    TEXT roster_views_json
    TEXT link_audit_json
    TEXT search_disambiguation_json
    TEXT controversies_json
    TEXT open_questions_json
  }

  dossier_people {
    TEXT dossier_id PK, FK
    TEXT person_id PK
    TEXT player_id FK
    TEXT name
    TEXT local_name
    TEXT role
    TEXT current_status_category
    TEXT current_organization
    TEXT status_as_of
    TEXT status_source_url
  }

  dossier_roster_members {
    TEXT dossier_id PK, FK
    TEXT roster_view_id PK
    TEXT person_id PK, FK
    INTEGER member_order
    TEXT relationship
    TEXT verification_status
    TEXT historical_organization
  }

  tournament_archive {
    TEXT id PK
    TEXT confederation
    TEXT competition_name
    TEXT level
    TEXT edition_label
    TEXT source_version_json
    TEXT source_checked_at
    TEXT source_conflict_note
    TEXT competition_name_history_json
    TEXT host
    TEXT start_date
    TEXT end_date
    TEXT date_precision
    TEXT status
    TEXT champion
    TEXT runner_up
    TEXT china_status
    TEXT china_summary
    TEXT china_detail_scope
    TEXT china_squad_json
    TEXT source_links_json
    TEXT china_matches_json
    TEXT china_key_players_json
    TEXT participants_json
    TEXT final_draw_json
    TEXT qualifiers_json
  }

  youth_development_systems {
    TEXT id PK
    TEXT country
    TEXT name_json
    TEXT summary_json
    TEXT checked_at
    TEXT registration_categories_json
    TEXT competitions_json
    TEXT source_links_json
  }

  big_five_u19_leagues ||--o{ big_five_u19_appearances : has

  big_five_u19_leagues {
    TEXT id PK
    TEXT season
    INTEGER min_birth_year
    INTEGER completed_matches
    INTEGER u19_players
  }

  big_five_u19_appearances {
    TEXT id PK
    TEXT league_id FK
    TEXT espn_athlete_id
    TEXT name
    TEXT birth_date
    TEXT birth_date_source
    TEXT club
    INTEGER appearances
    INTEGER starts
    INTEGER minutes
    INTEGER goals
    INTEGER assists
  }
```

## 表说明

| 表 | 来源 | 说明 |
| --- | --- | --- |
| `players` | `data/raw/players/*.json` 经 loader 补全 | 球员主表；多语言姓名、注册俱乐部、留洋状态、校验状态和标签压到一行。 |
| `player_pathways` | `players[].training_pathway` | 球员青训、学校、项目和俱乐部路径，按 `stage_order` 排序。 |
| `player_competitions` | `players[].tournament_participation` | 球员赛事报名、赛季与层级、出场/首发/替补/进球/分钟、统计截止日、来源核查日和名单状态。 |
| `player_links` | `players[].external_links` | 球员外部来源链接。 |
| `player_source_layers` | `players[].source_layers` | 可选来源层级说明；把来源类型、支撑字段、confidence 和 claim 结构化。 |
| `tournaments` | `data/raw/tournaments.json` | 当前重点赛事卡。 |
| `projects` | `data/raw/projects.json` | 专题项目卡。 |
| `overseas_buckets` | `data/raw/overseas-history.json` 的国家层 | 留洋国家线、bucket 说明、代表样本数量和备注。 |
| `overseas_records` | `countries[].featured_records` | 留洋精选记录；不是官方全量人数表。 |
| `china_naturalized_players` | `countries[China PR].naturalized_players.profiles` | 中国归化球员主档、国家队状态、来源与专题核查日期；不并入当前留洋人数。 |
| `china_naturalized_career_segments` | `naturalized_players.profiles[].career_segments` | 归化前后海外职业路径，按球员和顺序拆行。 |
| `chinese_heritage_players` | `chinese_heritage_players.profiles` | 全球华裔球员观察主档、代表队边界、2026 世界杯状态、双语摘要及来源。 |
| `overseas_training_programs` | `overseas_training_programs.programs` | 健力宝、08 之星、500 星、万达等成批出国培养项目的机制、人数边界、成果与来源。 |
| `overseas_training_program_stages` | `overseas_training_programs.programs[].stages` | 各项目按顺序拆分的启动、调整、分流和收口时间线。 |
| `dossiers` | `data/raw/dossiers.json` | 深度专题档案。 |
| `football_stories` | `data/raw/football-stories.json` | 人物与机构故事、时间线、争议和来源 JSON。 |
| `football_story_entities` | `football_stories[].related_entities` | 故事与教练、专题、留洋记录及其他故事的关联。 |
| `scouting_watchlist_meta` | `scouting-watchlist.json.source/scope` | Football Talent Scout 观察池来源与覆盖范围。 |
| `scouting_watchlist_records` | `scouting-watchlist.json.records[]` | FTS 亚洲青年球员公开报告线索。 |
| `scouting_watchlist_collections` | `scouting-watchlist.json.related_collections[]` | FTS 国家和专题合集入口。 |
| `scouting_source_audits` | `scouting-watchlist.json.source_audits[]` | Eyeball 等登录型球探来源的公开访问审计。 |
| `scouting_asia_linked_leads` | `source_audits[].asia_linked_leads[]` | 与 AFC 联赛/俱乐部有关、但不计入 AFC 国籍球员的具名公开线索。 |
| `tournament_archive` | `data/raw/tournament-archive.json` | 历史赛事归档和中国队相关结果。可选的 `cfi_scouting_map_json` 单独保存作者推荐顺序、逐人评分及其来源，不计入官方球员统计。 |
| `tournament_scouting_watch` | `tournament_archive[].scouting_watch` | 非官方赛事球探观察线索及报告角色评分；可选关联球员主档，不代表正式报名或官方统计。 |
| `tournament_knockout_matches` | `tournament_archive[].knockout_update`、`china_knockout_match` | 淘汰赛已完赛比分、点球决胜和中国队下一场赛程；赛果与赛程分开标注。 |
| `youth_development_systems` | `data/raw/youth-development-systems.json` | 中国、日韩与北欧体系稳定结构、年度快照、竞赛 ID 和官方来源。 |
| `big_five_u19_leagues` | `data/raw/big-five-u19-appearances.json` 的 `leagues[]` | 五大联赛 U19 出场统计的赛季、出生年份门槛、完赛场次、统计窗口和 U19 人数。 |
| `big_five_u19_appearances` | `big-five-u19-appearances.json.players[]` | 每名 2007+ 出生球员在一个联赛一家俱乐部的出场、首发、分钟、进球、助攻、生日来源和 ESPN 链接；`league_id` 外键到 `big_five_u19_leagues`。 |

例如列出五大联赛 U19 出场分钟最多的球员：

```sql
SELECT name, birth_date, club, league_id, appearances, starts, minutes
FROM big_five_u19_appearances
ORDER BY minutes DESC
LIMIT 20;
```

## JSON 字段

SQLite 表只把高频查询字段拆成列，其余复杂结构以 `*_json` 文本保存，例如：

- `focus_tags_json`
- `notes_json`
- `sources_json`
- `watch_items_json`
- `china_matches_json`
- `participants_json`
- `final_draw_json`
- `qualifiers_json`
- `supporting_documents_json`

赛事的 `start_date`、`end_date` 允许为空；当未来届次尚未公布日期时，`date_precision` 为 `tbc`。资格赛、决赛圈参赛队和决赛圈抽签分别保存在独立 JSON 列中，避免把资格赛球队误当作决赛圈球队。

查询时需要在应用层或 SQLite JSON 函数中解析这些字段。当前脚本不依赖 JSON1 扩展特性，主要保证 Node 内置 SQLite 能生成数据库。

## 不进入 SQLite 的内容

当前 SQLite 不包含：

- `data/site/**` 的前端聚合结果。
- Transfermarkt market value 的独立历史点明细；球员身价只在 loader 合并后进入玩家对象，但 `sync-sqlite.mjs` 目前没有单独建 market value 表。
- `club_name_overrides` 的独立表。
- 页面 UI 文案、CSS、图片或输出产物。

后续可做：

- 增加 `player_market_values` 表，拆出 current、peak、checked_at、source URL。
- 增加 `source_links` 通用表，统一 tournaments、dossiers、coaches 和 archive 的来源链接。
- 给 `competition_id` 增加外键到 `tournaments(id)` 或独立赛事维表；当前 `player_competitions.competition_id` 允许为空，也可能引用 archive 之外的文本口径。
- 增加 schema version 表，记录 SQLite 结构变更。
