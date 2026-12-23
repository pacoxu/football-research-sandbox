import {
  buildCoachCatalog,
  buildProjectCatalog,
  buildU20Honours,
  buildYouthSystemComparison,
  deriveQualityStatus,
  getSourceTier
} from "./data-insights.js";
import { formatIsoDate, getLocalIsoDate } from "./dates.js";
import { pickFocusTournament } from "./home-focus.js";
import {
  getOverseasAppearanceEvidence,
  getOverseasRecordCheckedAt,
  getRegionBucket,
  getRegistrationCheckedAt,
  hasForeignRegistration,
  inferOverseasBucket,
  isActiveOverseasRecord,
  isNationalTeamStep,
  isOverseasCheckStale,
  normalizeCountry
} from "./overseas-registration.js";

const page = document.body.dataset.page;
const pageDate = document.body.dataset.date || "2026-06-25";
const LANGUAGE_STORAGE_KEY = "youth-tracker-language";
const SITE_ASSET_VERSION =
  (() => {
    const script = document.querySelector('script[src*="./assets/app.js"], script[src*="/assets/app.js"], script[src*="assets/app.js"]');
    if (!script?.src) {
      return "";
    }

    try {
      return new URL(script.src, window.location.href).searchParams.get("v") ?? "";
    } catch {
      return "";
    }
  })() || pageDate.replaceAll("-", "");
const SITE_DATA_VERSION = SITE_ASSET_VERSION;

const state = {
  language: "zh",
  players: [],
  overview: null,
  meta: null,
  forecast: null,
  forecastContextTeam: "china-pr",
  enrichedPlayers: [],
  playerFilters: {
    query: "",
    country: "all",
    ageBand: "all",
    competition: "all",
    leagueSystem: "all",
    organizationType: "all",
    tag: "all",
    sort: "default",
    view: "cards"
  },
  scoutingCountry: "all",
  pathwaysCountry: "China PR",
  spainPyramidFilter: "all",
  bigFiveLeague: "all",
  bigFiveU19: null,
  bigFiveU19League: "all",
  bigFiveU19Year: "all",
  tournamentFilters: {
    level: "all"
  },
  dossierProfileFilter: "all",
  youthLeagueFilters: {
    season: "all",
    country: "all",
    status: "all"
  },
  overseasFilters: {
    country: "all",
    bucket: "all",
    teamLevel: "all",
    year: "all"
  },
  dataCenter: {
    view: "quality",
    overviewError: null,
    metaError: null,
    projectQuery: "",
    projectCountry: "all",
    projectCategory: "all",
    projectStatus: "all",
    coachQuery: "",
    coachCategory: "all",
    coachCountry: "all",
    coachStatus: "all"
  },
  forecastYear: 2030,
  forecastShowAll: false,
  womenBucketFilter: "all"
};

const UI_COPY = {
  zh: {
    "page.home.title": "青训球员追踪站",
    "page.home.description": "聚焦中国青训、亚洲青年赛事与中日韩留洋样本的静态数据站。",
    "page.players.title": "球员列表 | 青训球员追踪站",
    "page.players.description": "按国籍、年龄段、赛事、联赛或体系、标签筛选青训与青年球员样本。",
    "page.player-detail.title": "球员详情 | 青训球员追踪站",
    "page.player-detail.description": "查看球员青训路径、赛事经历、当前归属、最近贡献与外部资料链接。",
    "page.tournaments.title": "赛事列表 | 青训球员追踪站",
    "page.tournaments.description": "按赛事层级查看亚洲杯、世界杯、世青赛、世少赛的比赛时间、结果、中国战绩与来源链接。",
    "page.youth-league.title": "欧洲青年冠军联赛 | 青训球员追踪站",
    "page.youth-league.description": "欧洲青年冠军联赛近三个赛季的资格、赛制、淘汰赛与中日韩球员专题。",
    "page.tournament-detail.title": "赛事详情 | 青训球员追踪站",
    "page.tournament-detail.description": "查看单项赛事的时间范围、中国战绩、比赛明细、关键球员与来源链接。",
    "page.u17-world-cup.title": "卡塔尔 U17 世界杯 | 青训球员追踪站",
    "page.u17-world-cup.description": "卡塔尔 U17 世界杯中国队战况、32强赛果、16强对阵与晋级队。",
    "page.overseas.title": "留洋专页 | 青训球员追踪站",
    "page.overseas.description": "查看中日韩当前留洋样本、联赛层级对比与历史记录。",
    "page.pathways.title": "青训体系与项目 | 青训球员追踪站",
    "page.pathways.description": "比较中国、日本、韩国、挪威、丹麦和瑞典的足协治理、学校足球、俱乐部学院、人才识别与职业桥梁。",
    "page.spain-system.title": "西班牙联赛与青训体系 | 青训球员追踪站",
    "page.spain-system.description": "解析西班牙三年 Juvenil 年龄带、青年升降级与成年 B/C 队，比较德国、英格兰、法国、日本的培养设计与校园通道，并对照已建档中国球员落点。",
    "page.women.title": "女足专题 | 青训球员追踪站",
    "page.women.description": "查看 U17 女足世界杯届次、中国队路径，以及旅欧女足球员和女子五大联赛样本。",
    "page.big-five.title": "五大联赛中日韩一线队 | 青训球员追踪站",
    "page.big-five.description": "按英超、西甲、意甲、德甲、法甲切换，对照中日韩一线队球员的核心、主力、轮换、替补和边缘，并列出本赛季五大联赛出场的 U19 球员。",
    "page.coaches.title": "青训教练 | 青训球员追踪站",
    "page.coaches.description": "查看中国基层青训教练与男足 U 系列教练组、执教机构、年龄段及官方来源。",
    "page.data-center.title": "数据质量与对比 | 青训球员追踪站",
    "page.data-center.description": "查看研究样本的数据完整度、来源等级、复核时效、国家青训对比、项目目录与教练目录。",
    "page.dossier-detail.title": "青训专题 | 青训球员追踪站",
    "page.dossier-detail.description": "查看青训机构沿革、代表球员代际、当前状态和来源边界。",
    "page.dossier-player-detail.title": "专题人物 | 青训球员追踪站",
    "page.dossier-player-detail.description": "查看专题人物的公开批次、代表经历、站内关联与来源边界。",
    "page.predictions.title": "亚洲世界杯长期预测 | 青训球员追踪站",
    "page.predictions.description": "结合成年实力、青年比赛、职业转化与质量留洋分钟，研究 2030 至 2042 年亚洲球队世界杯晋级前景。",
    "page.coaches.title": "国内青训教练 | 青训球员追踪站",
    "page.coaches.description": "整理中国校园、足校、职业梯队、独立基地、地区体校与民间项目的具名青训教练样本。",
    "page.stories.title": "足球故事 | 青训球员追踪站",
    "page.stories.description": "查看职业球员、青训教练和校园足球机构的可追溯故事。",
    "page.youth-disputes.title": "青训纠纷案件汇总 | 青训球员追踪站",
    "page.youth-disputes.description": "汇总国内青少年球员培训协议、自由身、违约金与培训补偿公开案例。",
    "page.story-detail.title": "故事详情 | 青训球员追踪站",
    "page.story-detail.description": "查看人物和机构故事的时间线、公开争议与来源边界。",
    "page.milestones.title": "2026 里程碑 | 青训球员追踪站",
    "page.milestones.description": "对照 2026 年 U23 亚洲杯亚军、男足 U17 进世少赛、亚运会铜牌和女足 U17 世界杯八强的历史口径。",
    "site.kicker": "青训追踪台",
    "site.brand": "青训球员追踪站",
    "nav.aria": "主导航",
    "nav.xiaojiang": "小将FC",
    "nav.home": "首页",
    "nav.players": "球员",
    "nav.tournaments": "赛事",
    "nav.milestones": "2026里程碑",
    "nav.overseas": "留洋",
    "nav.women": "女足",
    "women.hero.eyebrow": "Women's Football",
    "women.hero.title": "女足专题",
    "women.hero.text": "对照 U17 女足世界杯、中国队决赛圈路径，以及旅欧球员在女子五大联赛和其他联赛中的阶段。进行中的比赛不预写赛果。",
    "women.hero.players": "查看旅欧样本",
    "women.hero.leagues": "查看女子五大联赛",
    "women.meta.eyebrow": "样本",
    "women.meta.coverage": "{editions} 届档案 · {players} 名球员 · {stages} 段海外阶段",
    "women.meta.checked": "核查于 {date}",
    "women.editions.eyebrow": "U-17 Women's World Cup",
    "women.editions.title": "U17 女足世界杯",
    "women.editions.year": "年份",
    "women.editions.host": "主办",
    "women.editions.status": "状态",
    "women.editions.final": "决赛",
    "women.editions.china": "中国队",
    "women.draw.eyebrow": "Morocco 2027",
    "women.draw.title": "2027 资格赛抽签",
    "women.draw.path": "路径",
    "women.draw.status": "状态",
    "women.draw.groups": "分组或已出线球队",
    "women.draw.finals": "正赛抽签未举行",
    "women.draw.qualified": "已出线",
    "women.draw.status.draw-held": "已抽签",
    "women.draw.status.qualifying": "资格赛进行中",
    "women.draw.status.qualified": "已出线",
    "women.draw.status.pending": "待公布",
    "women.matches.eyebrow": "Morocco 2026",
    "women.matches.title": "2026 中国队赛果",
    "women.matches.date": "日期",
    "women.matches.stage": "阶段",
    "women.matches.opponent": "对手",
    "women.matches.score": "比分",
    "women.matches.scorers": "进球",
    "women.matches.groupLine": "E 组第 {rank}，{played} 场 {won} 胜，进 {goalsFor} 球失 {goalsAgainst} 球，{points} 分。",
    "women.matches.unplayed": "未赛",
    "women.leagues.eyebrow": "Leagues",
    "women.leagues.title": "女子五大联赛与相邻联赛",
    "women.leagues.bigFive": "女子五大联赛",
    "women.leagues.other": "相邻联赛",
    "women.players.eyebrow": "Europe",
    "women.players.title": "旅欧与海外阶段",
    "women.players.filter": "层级",
    "women.players.filterAll": "全部阶段",
    "women.players.meta": "当前显示 {count} 段",
    "women.players.player": "球员",
    "women.players.league": "联赛",
    "women.players.club": "俱乐部",
    "women.players.season": "赛季",
    "women.players.status": "口径",
    "women.players.note": "说明",
    "women.players.clubOpen": "俱乐部待核",
    "women.sources.eyebrow": "Sources",
    "women.sources.title": "来源与核查时间",
    "women.status.completed": "已完赛",
    "women.status.cancelled": "取消",
    "women.status.in-progress": "进行中",
    "women.status.upcoming": "未开赛",
    "women.china.not-in-finals": "未进决赛圈",
    "women.china.group-stage": "小组赛",
    "women.china.round-of-16": "十六强",
    "women.china.quarter-final-scheduled": "八强待赛",
    "women.china.quarter-final": "八强",
    "women.china.qualifying": "资格赛",
    "women.china.not-applicable": "不适用",
    "women.stage.group": "小组赛",
    "women.stage.round-of-16": "十六强",
    "women.stage.quarter-final": "八强",
    "women.bucket.big-five": "女子五大联赛",
    "women.bucket.europe-other": "欧洲其他",
    "women.bucket.americas": "美洲",
    "women.bucket.oceania": "大洋洲",
    "women.appearance.appeared": "有出场报道",
    "women.appearance.registration-reported": "加盟已报道",
    "women.verify.verified": "官方",
    "women.verify.mixed-source": "交叉来源",
    "women.verify.provisional": "暂定",
    "women.verify.needs-review": "待核",
    "nav.pathways": "青训体系",
    "nav.coaches": "青训教练",
    "nav.stories": "故事",
    "nav.disputes": "青训纠纷",
    "home.quickLinks.storiesTitle": "足球故事",
    "home.quickLinks.storiesText": "阅读球员转型、校园传统和公开争议的来源化时间线。",
    "home.quickLinks.disputesTitle": "青训纠纷",
    "home.quickLinks.disputesText": "对照培训协议案例的年龄、主张金额、足协态度和最终结果。",
    "nav.dataCenter": "数据中心",
    "nav.predictions": "世界杯预测",
    "milestones.hero.eyebrow": "2026 Milestones",
    "milestones.hero.title": "2026 中国足球里程碑",
    "milestones.hero.text": "对照 U23 亚洲杯亚军、男足 U17 进世少赛、亚运会铜牌和女足 U17 世界杯八强，以及每条成绩不能写成什么。",
    "milestones.coverage.eyebrow": "Coverage",
    "milestones.coverage.value": "{count} 项已核成绩",
    "milestones.coverage.checked": "核查至 {date}",
    "milestones.poster.eyebrow": "Share Card",
    "milestones.poster.title": "分享图",
    "milestones.card.viewTournament": "查看赛事档案",
    "milestones.card.boundary": "口径",
    "milestones.empty": "当前没有可展示的 2026 里程碑。",
    "header.language": "语言",
    "common.loading": "加载中",
    "common.loadingData": "数据载入中",
    "common.friendlyLinks": "友情链接",
    "common.updatedAt": "聚合生成：{date}",
    "common.pageRenderErrorTitle": "页面渲染失败",
    "common.pending": "待补",
    "photo.credit": "照片：{author}，{license}，来自 Wikimedia Commons",
    "photo.creditShort": "{license} · {author}",
    "common.none": "暂无",
    "common.unknown": "未知",
    "common.noTags": "无标签",
    "common.noLinks": "暂无外链",
    "common.age": "{age} 岁",
    "home.hero.eyebrow": "Tracker",
    "home.hero.title": "青训球员追踪站",
    "home.hero.text": "追踪中国青训球员、赛事表现与留洋动态。",
    "home.hero.ctaPlayers": "查看球员",
    "home.hero.ctaTournaments": "查看赛事",
    "home.nextEvent.eyebrow": "当前重点赛事",
    "home.stats.aria": "数据概览",
    "home.stats.players": "球员样本",
    "home.stats.overseas": "当前留洋样本",
    "home.stats.archive": "赛事档案",
    "home.stats.updated": "更新至",
    "home.recentMatches.eyebrow": "Recent Matches",
    "home.recentMatches.title": "最近比赛",
    "home.recentMatches.link": "查看赛事",
    "home.quickLinks.eyebrow": "Quick Links",
    "home.quickLinks.title": "快捷入口",
    "home.quickLinks.playersTitle": "球员",
    "home.quickLinks.playersText": "按国籍、年龄段、赛事和标签筛选球员样本。",
    "home.quickLinks.tournamentsTitle": "赛事",
    "home.quickLinks.tournamentsText": "查看赛事时间、结果和中国队比赛明细。",
    "home.quickLinks.milestonesTitle": "2026里程碑",
    "home.quickLinks.milestonesText": "对照四项成绩的历史口径，以及不能写成什么。",
    "home.quickLinks.overseasTitle": "留洋",
    "home.quickLinks.overseasText": "区分当前留洋样本与历史记录。",
    "home.quickLinks.spainTitle": "西班牙体系",
    "home.quickLinks.spainText": "对照西甲到自治区联赛、U19 层级，以及本站中国球员落点。",
    "home.quickLinks.bigFiveTitle": "五大联赛角色",
    "home.quickLinks.bigFiveText": "按联赛对照中日韩一线队的核心、主力、轮换、替补和边缘。",
    "bigFive.hero.eyebrow": "Big Five",
    "bigFive.hero.title": "五大联赛中日韩一线队",
    "bigFive.hero.text": "切换英超、西甲、意甲、德甲和法甲，对照中国、日本、韩国一线队球员处在核心、主力、轮换、替补还是边缘。",
    "bigFive.hero.board": "查看角色对照",
    "bigFive.hero.back": "返回留洋",
    "bigFive.meta.eyebrow": "2026/27",
    "bigFive.meta.coverage": "{count} 名一线队球员",
    "bigFive.meta.checked": "角色核至 {date}",
    "bigFive.board.eyebrow": "Roles",
    "bigFive.board.title": "按联赛看三人组",
    "bigFive.board.meta": "{count} 人 · 统计窗口写在每张卡片上",
    "bigFive.board.all": "全部联赛",
    "bigFive.switch.aria": "切换五大联赛",
    "bigFive.summary.players": "当前范围",
    "bigFive.summary.core": "核心",
    "bigFive.summary.starter": "主力",
    "bigFive.summary.rotation": "轮换",
    "bigFive.summary.substitute": "替补",
    "bigFive.summary.fringe": "边缘",
    "bigFive.summary.unrated": "待核",
    "bigFive.matrix.league": "联赛",
    "bigFive.matrix.emptyCountry": "无线上一线队",
    "bigFive.card.minutes": "{minutes} 分钟 / {matches} 场",
    "bigFive.card.share": "占比 {share}",
    "bigFive.card.asOf": "截至 {date}",
    "bigFive.card.loan": "租借",
    "bigFive.card.inferred": "分钟为推断",
    "bigFive.card.unrated": "待核",
    "bigFive.method.eyebrow": "Method",
    "bigFive.method.title": "角色怎么划",
    "bigFive.method.scale": "占比门槛",
    "bigFive.method.core": "核心 ≥75%",
    "bigFive.method.starter": "主力 ≥50%",
    "bigFive.method.rotation": "轮换 ≥25%",
    "bigFive.method.substitute": "替补 <25% 且已出场",
    "bigFive.method.fringe": "边缘 = 0 分钟",
    "bigFive.method.unrated": "待核 = 没有联赛分钟",
    "bigFive.hero.u19": "U19 出场榜",
    "bigFiveU19.eyebrow": "U19",
    "bigFiveU19.title": "五大联赛 U19 出场",
    "bigFiveU19.meta": "{count} 人 · 比赛截至 {date}",
    "bigFiveU19.leagueAria": "切换 U19 出场联赛",
    "bigFiveU19.yearAria": "按出生年份筛选",
    "bigFiveU19.allLeagues": "全部联赛",
    "bigFiveU19.allYears": "全部年份",
    "bigFiveU19.year": "{year} 年生",
    "bigFiveU19.scope": "{season} 赛季，{year} 年及以后出生（只看年份，不看月份）的球员在五大联赛联赛中的出场；不含杯赛、欧战。分钟按 90 分钟口径，由 ESPN 首发、换人和红牌时间计算，补时不计；赛季中转会的球员按俱乐部分行。{tm} 人 ESPN 缺生日，改用 Transfermarkt。",
    "bigFiveU19.summary.players": "球员",
    "bigFiveU19.summary.starters": "有首发",
    "bigFiveU19.summary.minutes500": "500 分钟+",
    "bigFiveU19.summary.goals": "进球",
    "bigFiveU19.col.player": "球员",
    "bigFiveU19.col.born": "出生日期",
    "bigFiveU19.col.nationality": "国籍",
    "bigFiveU19.col.position": "位置",
    "bigFiveU19.col.club": "俱乐部",
    "bigFiveU19.col.league": "联赛",
    "bigFiveU19.col.apps": "出场（首发）",
    "bigFiveU19.col.minutes": "分钟",
    "bigFiveU19.col.goals": "进球",
    "bigFiveU19.col.assists": "助攻",
    "bigFiveU19.tmBirth": "TM",
    "bigFiveU19.tmBirthTitle": "生日来自 Transfermarkt",
    "bigFiveU19.empty": "当前筛选下没有球员",
    "bigFiveU19.unavailable": "U19 出场数据暂时无法加载",
    "bigFiveU19.source.espn": "ESPN 比赛数据",
    "bigFiveU19.source.tm": "Transfermarkt 生日补充",
    "overseas.europeTop.openBigFive": "打开五大联赛角色专题",
    "home.quickLinks.genbaoTitle": "根宝足球基地",
    "home.quickLinks.genbaoText": "按代际查看基地代表球员、培养路径与当前状态。",
    "home.quickLinks.coachesTitle": "青训教练",
    "home.quickLinks.coachesText": "查看基层教练、国字号 U 系列教练组与官方来源。",
    "home.quickLinks.predictionsTitle": "世界杯预测",
    "home.quickLinks.predictionsText": "查看 2030—2042 亚洲晋级概率、区间和中国主要对手。",
    "home.overseasSummary.eyebrow": "Overseas Overview",
    "home.overseasSummary.title": "留洋概览",
    "home.overseasSummary.link": "查看留洋",
    "home.recent.noContrib": "本场暂无已录入的进球 / 助攻事件。",
    "home.recent.matchLabel": "{stage} · {date} · 中国 vs {opponent} {score}",
    "home.nextQueue.china": "中国：{summary}",
    "home.overseasSummary.playerGroup": "{country}球员",
    "home.overseasSummary.currentCount": "当前样本 {count} 人",
    "home.overseasSummary.history": "历史记录 {count} 条",
    "home.overseasSummary.currentShort": "当前",
    "home.overseasSummary.historyShort": "历史",
    "home.focus.record": "{matches} 场 · {wins} 胜 {draws} 平 {losses} 负",
    "home.focus.recordFallback": "{team}：{summary}",
    "home.focus.status": "状态：{value}",
    "home.focus.period": "周期：{value}",
    "home.focus.scope": "建档：{value}",
    "home.focus.latest": "最近进展：{value}",
    "home.focus.sources": "来源：{count} 条",
    "home.project.goal": "目标：{value}",
    "home.project.completed": "已完成：{value}",
    "home.project.nextStep": "下一步：{value}",
    "home.topic.eyebrow": "Special Topic",
    "home.topic.title": "中国足球小将专题",
    "home.topic.link": "查看相关球员",
    "home.topic.timelineTitle": "项目时间线",
    "home.topic.timelineLink": "查看球员标签",
    "home.topic.batchesTitle": "公开可核批次主干",
    "home.topic.roleTitle": "董路在项目里的角色",
    "home.topic.scopeTitle": "当前专题口径",
    "home.topic.completedTitle": "当前已补内容",
    "home.topic.nextTitle": "下一步",
    "home.topic.taggedPlayers": "已建档相关球员 {count} 人",
    "home.topic.batchCount": "公开批次 {count} 组",
    "home.topic.timelineCount": "关键节点 {count} 个",
    "home.topic.batchPlayers": "已核名字 {count} 个",
    "home.topic.batchWindow": "时间窗口：{value}",
    "home.topic.batchSample": "样本：{value}",
    "home.topic.empty": "当前还没有可展示的足球小将专题。",
    "home.topic.batchesEmpty": "当前还没有可展示的批次主干。",
    "home.overseasCard.current": "当前：{value}",
    "home.overseasCard.region": "地区：{value}",
    "home.overseasCard.origin": "国内出身：{value}",
    "home.overseasCard.path": "留洋经历：{value}",
    "home.overseasCard.sample": "样本：{value}",
    "home.overseasCard.league": "赛事或联赛：{value}",
    "players.hero.eyebrow": "Player Directory",
    "players.hero.title": "球员列表",
    "players.hero.text": "这里是球员库总入口。支持按国籍、年龄段、赛事、联赛或体系及专题标签过滤，并展示当前球员库身价排行；下方另列中日韩留洋历史代表样本峰值榜。",
    "players.view.eyebrow": "View Modes",
    "players.view.aria": "视图切换",
    "players.view.cards": "卡片",
    "players.view.table": "列表",
    "players.rankings.eyebrow": "Transfermarkt",
    "players.rankings.currentTitle": "当前身价排行",
    "players.rankings.peakTitle": "当前球员库峰值排行",
    "players.rankings.note": "仅统计本页当前球员库中已关联 Transfermarkt 个人页且已有估值的球员；排行会跟随当前筛选更新，不代表中日韩留洋历史全榜。",
    "players.rankings.coverageCurrent": "当前筛选已补当前身价 {count} / {total} 人",
    "players.rankings.coveragePeak": "当前筛选已补历史峰值 {count} / {total} 人",
    "players.rankings.currentEmpty": "当前筛选下还没有可用的当前身价数据。",
    "players.rankings.peakEmpty": "当前筛选下还没有可用的历史峰值数据。",
    "players.rankings.currentMeta": "峰值 {value} · {date}",
    "players.rankings.peakMeta": "当前 {value} · 达峰于 {date}",
    "players.rankings.peakMetaNoCurrent": "达峰于 {date}",
    "players.rankings.historyTitle": "中日韩留洋历史峰值排行",
    "players.rankings.historyCoverage": "已建档历史代表样本 {count} 人 · 独立于上方球员筛选",
    "players.rankings.historyMeta": "{club} · {date} · {age} 岁",
    "players.rankings.historyCurrent": "当前 {value}",
    "players.rankings.historyRetired": "已退役",
    "players.rankings.historyNote": "口径：仅统计留洋史已建档且有 Transfermarkt 历史估值的中日韩代表样本，不是亚洲球员全量榜。金额为当时名义欧元估值，不做通胀或年代校正；早期球员的历史曲线可能覆盖不完整。",
    "players.rankings.historyEmpty": "暂没有可展示的留洋历史峰值数据。",
    "players.filters.search": "搜索",
    "players.filters.searchPlaceholder": "中文名、原文名、英文名、俱乐部、标签",
    "players.filters.country": "国籍",
    "players.filters.ageBand": "年龄段",
    "players.filters.competition": "赛事",
    "players.filters.league": "联赛 / 体系",
    "players.filters.organizationType": "培养组织类型",
    "players.filters.tag": "标签",
    "players.filters.sort": "排序",
    "players.sort.default": "默认顺序",
    "players.sort.ageAsc": "年龄：从小到大",
    "players.sort.ageDesc": "年龄：从大到小",
    "players.sort.marketValueDesc": "身价：从高到低",
    "players.sort.marketValueAsc": "身价：从低到高",
    "players.filters.actions": "操作",
    "players.filters.reset": "重置筛选",
    "players.filters.allCountry": "全部国籍",
    "players.filters.allAgeBand": "全部年龄段",
    "players.filters.allCompetition": "全部赛事",
    "players.filters.allLeague": "全部联赛 / 体系",
    "players.filters.allOrganizationType": "全部组织类型",
    "players.filters.allTag": "全部标签",
    "players.table.player": "球员",
    "players.table.country": "国籍",
    "players.table.age": "年龄",
    "players.table.marketValue": "当前身价",
    "players.table.marketValuePeak": "峰值 {value}",
    "players.table.club": "球队 / 报名归属",
    "players.table.league": "联赛 / 体系",
    "players.table.tag": "标签",
    "players.table.detail": "查看",
    "players.empty": "当前筛选条件下没有匹配球员。",
    "players.meta.results": "当前命中 {count} / {total} 名球员",
    "players.card.positionPending": "位置待补",
    "players.card.clubPending": "当前球队待补",
    "players.card.marketValueBoth": "当前身价 {current} · 峰值 {peak}",
    "players.card.marketValueCurrentOnly": "当前身价 {current}",
    "players.card.marketValuePeakOnly": "历史峰值 {peak}",
    "players.card.viewProfile": "查看球员档案",
    "players.card.details": "查看",
    "coaches.hero.eyebrow": "Youth Coaches",
    "coaches.hero.title": "青训教练",
    "coaches.hero.text": "集中查看基层、校园、足校和民间青训教练，以及中国男足 U 系列教练组。每条记录保留职责边界和原始来源。",
    "coaches.coverage.eyebrow": "Coverage",
    "coaches.coverage.value": "基层教练 {development} 人 · 国字号周期 {national} 条",
    "coaches.coverage.checked": "基层样本核查至 {development} · 国字号核查至 {national}",
    "coaches.development.eyebrow": "Grassroots & Academy",
    "coaches.development.title": "基层与青训机构教练",
    "coaches.development.note": "只收录能够确认具名机构和实际训练或技术职责的教练，不以行政头衔或球员经历代替执教事实。",
    "coaches.development.period": "任期：{value}",
    "coaches.development.sources": "来源 {count} 条",
    "coaches.development.source": "查看来源",
    "coaches.national.eyebrow": "National Youth Teams",
    "coaches.national.title": "中国男足 U 系列教练组",
    "coaches.national.coach": "主教练：{value}",
    "coaches.national.latest": "最近集训：{value}",
    "coaches.national.window": "时间：{value}",
    "coaches.national.staff": "教练与保障团队",
    "coaches.national.squad": "本期名单",
    "coaches.national.matches": "比赛",
    "coaches.national.matchPending": "未赛",
    "coaches.national.matchReported": "预报，未赛",
    "coaches.national.sources": "官方任命与集训来源",
    "coaches.watchlist.eyebrow": "Research Queue",
    "coaches.watchlist.title": "待补教练与机构",
    "coaches.watchlist.need": "待核：{value}",
    "players.scouting.eyebrow": "Scouting Watchlist",
    "players.scouting.title": "亚洲青年球员观察池",
    "players.scouting.ftsTitle": "Football Talent Scout（S2）",
    "players.scouting.country": "国家 / 地区",
    "players.scouting.allCountry": "全部国家 / 地区",
    "players.scouting.meta": "当前展示 {count} / {total} 人 · 覆盖 {countries} 个 AFC 国家 / 地区",
    "players.scouting.rating": "潜力评分 {value}/10",
    "players.scouting.unrated": "未给出公开评分",
    "players.scouting.original": "查看 FTS 原文",
    "players.scouting.profile": "站内球员档案",
    "players.scouting.checked": "链接核查：{date}",
    "players.scouting.collections": "相关 FTS 合集",
    "players.scouting.type.image-report": "图片报告",
    "players.scouting.type.talent-of-the-day": "每日天才",
    "players.scouting.type.player-profile": "球员报告",
    "players.scouting.type.guest-report": "客座报告",
    "players.scouting.eyeball.title": "Eyeball 亚洲公开线索审计（S3）",
    "players.scouting.eyeball.meta": "公开核得 {count} 名转入沙特联赛的 U21 关联线索 · AFC 国籍具名球员 {afc} 人",
    "players.scouting.eyeball.relation": "亚洲联赛关联",
    "players.scouting.eyeball.boundary": "非 AFC 国籍",
    "players.scouting.eyeball.destination": "Eyeball 发布时去向：{club}",
    "players.scouting.eyeball.source": "查看 Eyeball 公开帖",
    "players.scouting.eyeball.official": "查看联赛官方核验",
    "playerDetail.breadcrumb.list": "球员列表",
    "playerDetail.breadcrumb.detail": "球员详情",
    "playerDetail.pathway.eyebrow": "Pathway",
    "playerDetail.pathway.title": "青训路径与归属变化",
    "playerDetail.competition.eyebrow": "Competition Log",
    "playerDetail.competition.title": "赛事经历",
    "playerDetail.verification.eyebrow": "Verification",
    "playerDetail.verification.title": "校验状态",
    "playerDetail.recent.eyebrow": "Recent Contributions",
    "playerDetail.recent.title": "最近贡献",
    "playerDetail.links.eyebrow": "External Links",
    "playerDetail.links.title": "外部资料与来源",
    "playerDetail.sources.eyebrow": "Source Layers",
    "playerDetail.sources.title": "来源层与培养体系",
    "playerDetail.sources.empty": "当前还没有结构化来源层。",
    "playerDetail.sources.fields": "支撑字段：{fields}",
    "playerDetail.sources.checked": "核查：{date} · 可信度：{confidence}",
    "playerDetail.stats.organizationType": "培养组织类型",
    "playerDetail.stats.parentOrganization": "母俱乐部",
    "playerDetail.stats.educationPartner": "合作学校",
    "playerDetail.pathway.context": "赛事环境",
    "pathways.hero.eyebrow": "Youth Development Systems",
    "pathways.hero.title": "青训体系与项目",
    "pathways.hero.text": "比较学校队、俱乐部学院、国家人才识别、学院认证与职业桥梁，拆解不同国家如何组织球员培养。",
    "pathways.meta.eyebrow": "Coverage",
    "pathways.meta.coverage": "{countries} 国 · {count} 个体系节点",
    "pathways.meta.checked": "体系核查至 {date}",
    "pathways.tabs.aria": "国家切换",
    "pathways.tabs.china": "中国",
    "pathways.tabs.japan": "日本",
    "pathways.tabs.korea": "韩国",
    "pathways.tabs.norway": "挪威",
    "pathways.tabs.denmark": "丹麦",
    "pathways.tabs.sweden": "瑞典",
    "pathways.structure.eyebrow": "Competition Map",
    "pathways.structure.title": "青训项目、竞赛与职业桥梁",
    "pathways.sources.eyebrow": "Official Sources",
    "pathways.sources.title": "官方来源与核查时间",
    "pathways.registration": "体系入口：{value}",
    "pathways.organizationTypes": "适用组织：{value}",
    "pathways.snapshot": "{season} 年度快照：{note}",
    "pathways.viewPlayers": "查看本站样本（{count}）",
    "pathways.noPlayers": "当前无关联样本",
    "pathways.sourceChecked": "最后核查：{date}",
    "pathways.spainLink": "打开西班牙联赛与 U19 专题",
    "spain.hero.eyebrow": "Spain League System",
    "spain.hero.title": "西班牙联赛与青训设计",
    "spain.hero.text": "从三年 Juvenil 年龄带、青年升降级到成年 B/C 队，拆解给球员试错空间的机制与代价；再与德国、英格兰、法国及日本的校园通道对照。保留联赛金字塔和中国球员样本，区分规则、分析与实际出场。",
    "spain.hero.design": "了解培养机制",
    "spain.hero.comparison": "五国设计对照",
    "spain.hero.players": "查看球员落点",
    "spain.hero.back": "返回青训体系",
    "spain.meta.eyebrow": "Sample",
    "spain.meta.coverage": "{layers} 个层级 · {players} 名球员 · {placements} 条落点",
    "spain.meta.checked": "核查至 {date}",
    "spain.contract.eyebrow": "Contracts",
    "spain.contract.title": "职业合同、青训记录与参赛许可",
    "spain.design.eyebrow": "Development Design",
    "spain.design.title": "三年窗口怎样变成真正的成长空间",
    "spain.design.checked": "制度核查：{date}",
    "spain.design.rule": "已核规则",
    "spain.design.benefit": "可能的培养收益（分析）",
    "spain.design.risk": "代价与限制（分析）",
    "spain.design.citations": "规则来源",
    "spain.design.sourceLink": "来源 {number}：{label}",
    "spain.design.sources": "规则来源、赛季范围与核查边界",
    "spain.design.unavailable": "培养机制资料未载入，请刷新页面重试。",
    "spain.comparison.eyebrow": "Five Systems",
    "spain.comparison.title": "欧洲四国与日本：压力放在哪一阶段",
    "spain.comparison.formatsTitle": "低龄阶段：几人制、是否排名、如何分级",
    "spain.comparison.pathwaysTitle": "青年到成年：年龄窗口、二队去向与培养代价",
    "spain.comparison.country": "协会",
    "spain.comparison.formats": "人数与大场起点",
    "spain.comparison.competition": "积分、分级与升降",
    "spain.comparison.youth": "青年年龄带与资格",
    "spain.comparison.reserves": "成年过渡与预备队",
    "spain.comparison.tradeoff": "发展取舍（分析）",
    "spain.japan.link": "日本：校园与职业如何衔接",
    "spain.japan.title": "日本：校园通道不等于职业联赛下级",
    "spain.japan.boundary": "注册类别不是联赛级别（规则）",
    "spain.japan.shared_competitions": "哪些一起踢，哪些分开踢（规则）",
    "spain.japan.bridges": "个人上调、杯赛交汇（规则）",
    "spain.japan.assessment": "俱乐部赛事完整在哪里（分析）",
    "spain.japan.cohort_example": "谁争取名额，谁享受名额（规则与分析）",
    "spain.pyramid.eyebrow": "Pyramids",
    "spain.pyramid.title": "联赛金字塔与样本",
    "spain.pyramid.note": "点层级可跳到下方球员表。西甲俱乐部名字不等于西甲出场。",
    "spain.pyramid.tier": "第 {tier} 级",
    "spain.pyramid.count": "{count} 条样本",
    "spain.worldCup.eyebrow": "U17 世界杯",
    "spain.worldCup.title": "西班牙注册的中国 U17 球员与世少赛",
    "spain.worldCup.checked": "（核对于 {date}）",
    "spain.worldCup.club": "西班牙球队",
    "spain.worldCup.afc": "2026 U17 亚洲杯终报名",
    "spain.worldCup.camp": "世少赛 25 人集训名单",
    "spain.worldCup.note": "说明",
    "spain.worldCup.selected": "入选",
    "spain.worldCup.notSelected": "未入选",
    "spain.worldCup.topicLink": "查看 U17 世界杯专题：赛程、中国名单和亚洲各队名单",
    "spain.u19.eyebrow": "荣誉联赛 + 全国二级",
    "spain.u19.title": "西班牙 U19 中国球员",
    "spain.u19.layer": "层级",
    "spain.u19.player": "球员",
    "spain.u19.age": "年龄",
    "spain.u19.club": "球队",
    "spain.u19.season": "赛季",
    "spain.u19.appearances": "场次",
    "spain.u19.goals": "进球",
    "spain.census.eyebrow": "编译表",
    "spain.census.title": "荣誉联赛 24 人名单",
    "spain.census.player": "球员",
    "spain.census.pathway": "途径",
    "spain.census.club": "首秀球队",
    "spain.census.debut": "首秀",
    "spain.census.apps": "表上出场",
    "spain.census.goals": "表上进球",
    "spain.census.status": "表上现况",
    "spain.census.check": "核对",
    "spain.players.eyebrow": "Placements",
    "spain.players.title": "哪些球员踢过这些层级",
    "spain.players.meta": "当前筛选 {count} 条",
    "spain.players.filter": "金字塔",
    "spain.players.filterAll": "全部层级",
    "spain.players.empty": "当前筛选没有落点。",
    "spain.table.player": "球员",
    "spain.table.layer": "层级",
    "spain.table.club": "俱乐部",
    "spain.table.season": "赛季",
    "spain.table.contract": "合同",
    "spain.table.status": "出场状态",
    "spain.table.note": "说明",
    "spain.status.appeared": "有正式出场",
    "spain.status.registered-no-appearance": "已注册/签约，出场待核",
    "spain.status.contract-only": "仅合同，无该级出场",
    "spain.status.observation": "公开名单观察",
    "spain.sources.eyebrow": "Sources",
    "spain.sources.title": "来源与核查时间",
    "dataCenter.hero.eyebrow": "Data Quality & Comparison",
    "dataCenter.hero.title": "数据质量与对比中心",
    "dataCenter.hero.text": "用同一口径查看覆盖质量、国家青训路径、项目与教练目录。",
    "dataCenter.sampleNotice": "本站统计仅代表仓库研究样本，不代表官方全量。",
    "dataCenter.meta.eyebrow": "Build Metadata",
    "dataCenter.meta.generated": "数据生成：{date}",
    "dataCenter.meta.commit": "构建提交：{value}",
    "dataCenter.meta.unstamped": "本地构建（未注入 commit）",
    "dataCenter.meta.deployed": "部署构建",
    "dataCenter.meta.unavailable": "元信息不可用；目录仍可按现有聚合数据浏览。",
    "dataCenter.tabs.aria": "数据中心视图",
    "dataCenter.tabs.quality": "覆盖质量",
    "dataCenter.tabs.countries": "国家对比",
    "dataCenter.tabs.projects": "青训项目",
    "dataCenter.tabs.coaches": "教练目录",
    "dataCenter.tabs.photos": "图片来源",
    "dataCenter.photos.eyebrow": "Photo Credits",
    "dataCenter.photos.title": "球员照片来源与授权",
    "dataCenter.photos.summary": "共 {count} 张球员照片，覆盖 {records} 条站内记录，核对日期 {date}。仅收录 Wikimedia Commons 上 CC BY、CC BY-SA、CC0 或公有领域授权的图片；没有自由授权照片的球员显示姓名首字占位。",
    "dataCenter.photos.flags": "国旗图标来自 flag-icons（MIT 许可，© Panayiotis Lipiridis）。",
    "dataCenter.photos.player": "球员",
    "dataCenter.photos.author": "作者",
    "dataCenter.photos.license": "授权",
    "dataCenter.photos.file": "Commons 文件",
    "dataCenter.photos.empty": "当前没有收录球员照片。",
    "dataCenter.quality.eyebrow": "Coverage Quality",
    "dataCenter.quality.title": "数据集覆盖与待补字段",
    "dataCenter.quality.empty": "当前没有可展示的质量元信息。",
    "dataCenter.quality.loadError": "质量元信息加载失败；其他目录仍可继续浏览。",
    "dataCenter.quality.datasets": "数据集",
    "dataCenter.quality.records": "记录",
    "dataCenter.quality.stale": "过期",
    "dataCenter.quality.review": "待复核",
    "dataCenter.quality.checked": "核查范围：{oldest} — {newest}",
    "dataCenter.quality.sourceTier": "最佳来源等级分布",
    "dataCenter.quality.missing": "待补字段",
    "dataCenter.quality.noMissing": "当前未识别待补字段",
    "dataCenter.countries.eyebrow": "Pathway Comparison",
    "dataCenter.countries.title": "六国青训路径矩阵",
    "dataCenter.countries.note": "只比较仓库已经按相同结构收录的国家体系，不代表国家青训实力排名。",
    "dataCenter.countries.empty": "当前没有可展示的国家青训路径数据。",
    "dataCenter.countries.loadError": "国家青训路径数据加载失败。",
    "dataCenter.countries.country": "国家",
    "dataCenter.countries.nodes": "体系节点",
    "dataCenter.countries.categories": "注册入口",
    "dataCenter.countries.ages": "年龄范围",
    "dataCenter.countries.organizations": "组织类型",
    "dataCenter.countries.types": "项目类型",
    "dataCenter.countries.sources": "官方来源",
    "dataCenter.honours.eyebrow": "Tournament Honours",
    "dataCenter.honours.title": "1985—2025 U20 历史荣誉榜",
    "dataCenter.honours.note": "FIFA 与 AFC 分开统计，只纳入已完成届次；历史代表队名称保持原样。",
    "dataCenter.honours.empty": "当前没有符合口径的已完成 U20 赛事。",
    "dataCenter.honours.loadError": "U20 赛事档案加载失败。",
    "dataCenter.honours.editions": "{count} 届已完成赛事",
    "dataCenter.honours.team": "代表队",
    "dataCenter.honours.titles": "冠军",
    "dataCenter.honours.runners": "亚军",
    "dataCenter.honours.finals": "决赛",
    "dataCenter.projects.eyebrow": "Programme Directory",
    "dataCenter.projects.title": "青训项目目录",
    "dataCenter.projects.searchPlaceholder": "名称、国家或项目类型",
    "dataCenter.projects.empty": "没有符合当前筛选的青训项目。",
    "dataCenter.projects.loadError": "青训项目数据加载失败。",
    "dataCenter.coaches.eyebrow": "Coach Directory",
    "dataCenter.coaches.title": "教练目录",
    "dataCenter.coaches.searchPlaceholder": "姓名、机构或岗位",
    "dataCenter.coaches.empty": "没有符合当前筛选的教练记录。",
    "dataCenter.coaches.loadError": "教练数据加载失败。",
    "dataCenter.filters.search": "搜索",
    "dataCenter.filters.country": "国家 / 国籍",
    "dataCenter.filters.category": "类别",
    "dataCenter.filters.status": "质量状态",
    "dataCenter.filters.all": "全部",
    "dataCenter.results": "显示 {count} / {total}",
    "dataCenter.card.checked": "核查：{date}",
    "dataCenter.card.sources": "来源 {count} 条 · 等级 {tier}",
    "dataCenter.card.missing": "待补：{fields}",
    "dataCenter.card.open": "查看来源或详情",
    "dataCenter.card.coachRecord": "{team}：{matches} 场（{wins}胜 {draws}平 {losses}负）",
    "dataCenter.card.recordAudit": "战绩逐场审计：{complete}/{total}",
    "dossier.breadcrumb.home": "首页",
    "dossier.breadcrumb.detail": "青训专题",
    "dossier.hero.eyebrow": "Academy Dossier",
    "dossier.hero.lastReviewed": "核查至 {date}",
    "dossier.notFound.title": "未找到对应专题",
    "dossier.notFound.text": "当前专题不存在或尚未进入公开展示范围。",
    "dossier.stats.founded": "基地启用",
    "dossier.stats.generations": "跟踪代际",
    "dossier.stats.players": "代表球员",
    "dossier.stats.currentFocus": "当前梯队",
    "dossier.model.eyebrow": "Development Model",
    "dossier.model.title": "培养模式与专题口径",
    "dossier.timeline.eyebrow": "Timeline",
    "dossier.timeline.title": "基地沿革",
    "dossier.metrics.eyebrow": "Tournament archive",
    "dossier.metrics.title": "赛事届次档案",
    "dossier.metrics.source": "查看届次来源",
    "dossier.metrics.edition": "第{edition}届（{year}）",
    "dossier.metrics.completed": "已完赛",
    "dossier.metrics.ongoing": "进行中",
    "dossier.metrics.snapshot": "截至 {date} 的开赛日快照；8 月 1 日后另补最终赛果。",
    "dossier.metrics.coverage.complete": "资料完整",
    "dossier.metrics.coverage.partial": "公开资料不完整",
    "dossier.metrics.coverage.unavailable": "公开资料不可得",
    "dossier.metrics.regionalScale": "分区规模",
    "dossier.metrics.finalsScale": "总决赛规模",
    "dossier.metrics.teams": "{count} 队",
    "dossier.metrics.players": "{count} 人",
    "dossier.metrics.regions": "{count} 赛区",
    "dossier.metrics.format": "赛制与场地",
    "dossier.metrics.podium": "前四名与决赛",
    "dossier.metrics.awards": "个人奖项",
    "dossier.metrics.noAwards": "暂无可靠公开个人奖项。",
    "dossier.metrics.scorers": "射手榜（公开可核部分）",
    "dossier.metrics.noScorers": "暂无可稳定核验的射手榜条目。",
    "dossier.metrics.scorerRank": "排名",
    "dossier.metrics.scorerPlayer": "球员",
    "dossier.metrics.scorerTeam": "球队",
    "dossier.metrics.scorerGoals": "进球",
    "dossier.metrics.scorerEvidence": "证据状态",
    "dossier.metrics.sharedRank": "并列",
    "dossier.metrics.participation": "参与范围与城市活动",
    "dossier.metrics.organization": "组织与冠名",
    "dossier.metrics.audience": "观众与传播",
    "dossier.metrics.sources": "届次来源",
    "dossier.metrics.confidence": "资料边界",
    "dossier.clubDevelopment.eyebrow": "Club pathway",
    "dossier.clubDevelopment.title": "青训梯队与赛季出场",
    "dossier.clubDevelopment.ladder": "培养梯队",
    "dossier.clubDevelopment.u21Team": "青年梯队联赛",
    "dossier.clubDevelopment.u21Players": "青年队球员数据",
    "dossier.clubDevelopment.firstTeam": "一线队U21适龄球员出场",
    "dossier.clubDevelopment.promotions": "签约 / 升队（不计作出场）",
    "dossier.clubDevelopment.cutoff": "本赛季U21出生日期线：{date}",
    "dossier.clubDevelopment.asOf": "数据截至 {date}",
    "dossier.clubDevelopment.player": "球员",
    "dossier.clubDevelopment.competition": "赛事",
    "dossier.clubDevelopment.appearances": "出场",
    "dossier.clubDevelopment.starts": "首发",
    "dossier.clubDevelopment.minutes": "分钟",
    "dossier.clubDevelopment.goals": "进球",
    "dossier.clubDevelopment.record": "排名 / 战绩",
    "dossier.clubDevelopment.noRows": "暂无可稳定核验的逐名统计。",
    "dossier.generations.eyebrow": "Generations",
    "dossier.generations.title": "代表球员与当前状态",
    "dossier.generations.players": "代表样本 {count} 人",
    "dossier.generations.counts": "公开 {reported} · 已列 {listed} · 已核 {verified} · 待核 {review}",
    "dossier.generations.relationship": "成员类型：{value}",
    "dossier.generations.empty": "当前代际尚无公开稳定球员名单。",
    "dossier.program.coach": "主教练：{value}",
    "dossier.program.ageGroups": "年龄段：{value}",
    "dossier.player.asOf": "截至 {date}",
    "dossier.player.source": "现状来源",
    "dossier.player.profile": "站内球员档案",
    "dossier.player.projectProfile": "专题人物页",
    "dossier.project.open": "查看专题档案",
    "dossier.externalProfiles.eyebrow": "Public Profile Index",
    "dossier.externalProfiles.title": "足球小将人物资料目录",
    "dossier.externalProfiles.note": "本目录按外部资料站公开页面建立索引，不能替代足协、俱乐部或赛事注册证明。",
    "dossier.externalProfiles.all": "全部",
    "dossier.externalProfiles.pending": "年份待补",
    "dossier.externalProfiles.meta": "显示 {count} / {total} 人",
    "dossier.externalProfiles.linked": "已关联主球员库",
    "dossier.externalProfiles.open": "查看人物介绍",
    "dossierPlayer.breadcrumb.dossier": "专题档案",
    "dossierPlayer.breadcrumb.detail": "专题人物",
    "dossierPlayer.hero.eyebrow": "Project Player Profile",
    "dossierPlayer.hero.sourceBoundary": "外部资料索引 · 待回溯原始来源",
    "dossierPlayer.hero.mainProfile": "查看完整球员档案",
    "dossierPlayer.hero.back": "返回专题",
    "dossierPlayer.notFound.title": "未找到对应专题人物",
    "dossierPlayer.notFound.text": "当前人物不存在、专题参数错误，或尚未进入公开资料索引。",
    "dossierPlayer.stats.birthYear": "公开出生年份",
    "dossierPlayer.stats.squad": "资料站批次",
    "dossierPlayer.stats.position": "公开位置",
    "dossierPlayer.stats.checked": "资料核查",
    "dossierPlayer.experience.eyebrow": "Public Profile",
    "dossierPlayer.experience.title": "公开简介与代表经历",
    "dossierPlayer.experience.label": "资料站公开说法",
    "dossierPlayer.experience.boundary": "以下内容按二次资料站页面原意摘要，仅作为检索线索；未回溯原始来源前不进入本站强事实字段。",
    "dossierPlayer.status.eyebrow": "Site Record",
    "dossierPlayer.status.title": "本站现状记录",
    "dossierPlayer.status.organization": "当前机构",
    "dossierPlayer.status.category": "状态",
    "dossierPlayer.status.asOf": "核查日期",
    "dossierPlayer.status.confidence": "置信度",
    "dossierPlayer.status.note": "边界说明",
    "dossierPlayer.relationships.eyebrow": "Roster Context",
    "dossierPlayer.relationships.title": "专题名单关系",
    "dossierPlayer.relationships.empty": "该人物当前只存在于外部资料索引，尚未进入本站已核名单视图。",
    "dossierPlayer.relationships.type": "关系：{value}",
    "dossierPlayer.relationships.verification": "名单核验：{value}",
    "dossierPlayer.evidence.eyebrow": "Evidence Boundary",
    "dossierPlayer.evidence.title": "来源与核验边界",
    "dossierPlayer.evidence.external": "中国足球小将资料站人物页",
    "dossierPlayer.evidence.externalType": "二次公开资料索引",
    "dossierPlayer.evidence.verification": "本站使用边界",
    "dossierPlayer.evidence.conflict": "字段冲突：{field}",
    "dossier.boundaries.eyebrow": "Boundaries",
    "dossier.boundaries.title": "口径与争议",
    "dossier.questions.eyebrow": "Follow-up",
    "dossier.questions.title": "待核问题",
    "dossier.sources.eyebrow": "Sources",
    "dossier.sources.title": "来源与核查日期",
    "dossier.sources.primary": "主来源",
    "dossier.sources.supporting": "补充来源",
    "dossier.sources.checked": "专题核查至 {date}",
    "stories.hero.eyebrow": "Football Stories",
    "stories.hero.title": "足球故事",
    "stories.hero.text": "把球员生涯、教练实践、校园传统、结构议题和公开争议放回时间线，并保留事实边界与原始来源。",
    "stories.coverage.eyebrow": "Coverage",
    "stories.coverage.value": "{count} 个故事",
    "stories.coverage.checked": "核查至 {date}",
    "stories.list.eyebrow": "Profiles, Institutions & Issues",
    "stories.list.title": "人物、机构与议题专题",
    "stories.card.kind.person": "人物",
    "stories.card.kind.institution": "机构",
    "stories.card.kind.issue": "议题",
    "stories.card.timeline": "{count} 个节点",
    "stories.card.open": "查看完整故事",
    "stories.breadcrumb.list": "足球故事",
    "stories.breadcrumb.detail": "故事详情",
    "stories.identity.eyebrow": "Identity",
    "stories.identity.title": "对象与口径辨析",
    "stories.timeline.eyebrow": "Timeline",
    "stories.timeline.title": "事件时间线",
    "stories.context.eyebrow": "Context",
    "stories.context.title": "事实与背景",
    "stories.disputes.eyebrow": "Public Exchange",
    "stories.disputes.title": "公开争议时间线",
    "stories.disputes.note": "以下内容区分当事人主张、回应与编辑边界，不代表本站认定指控成立。",
    "stories.disputes.claimStatus": "主张状态：{value}",
    "stories.disputes.responseStatus": "回应状态：{value}",
    "stories.disputes.editorial": "编辑边界",
    "stories.sources.eyebrow": "Sources",
    "stories.sources.title": "来源与核查说明",
    "stories.sources.checked": "核查：{date}",
    "stories.related.coach": "教练",
    "stories.related.dossier": "专题",
    "stories.related.dossier-person": "专题人物",
    "stories.related.overseas-record": "留洋档案",
    "stories.related.story": "相关故事",
    "stories.notFound.title": "未找到对应故事",
    "stories.notFound.text": "当前故事不存在或尚未公开。",
    "stories.link.open": "查看故事",
    "disputes.hero.eyebrow": "Youth Training Disputes",
    "disputes.hero.title": "青训纠纷案件汇总",
    "disputes.hero.text": "对照国内青少年培训协议与合同纠纷的年龄、主张金额、足协态度和最终结果。违约金由球员或家长承担，培训补偿由新俱乐部支付，两笔钱不混算。",
    "disputes.coverage.eyebrow": "Coverage",
    "disputes.coverage.value": "{count} 个公开案例",
    "disputes.coverage.checked": "核查至 {date}",
    "disputes.rules.eyebrow": "CFA Rules",
    "disputes.rules.title": "足协规则怎么变",
    "disputes.rules.source": "规则来源",
    "disputes.cases.eyebrow": "Case File",
    "disputes.cases.title": "公开可核案例",
    "disputes.table.case": "案例",
    "disputes.table.age": "年龄",
    "disputes.table.amount": "主张金额",
    "disputes.table.cfa": "足协态度",
    "disputes.table.outcome": "最终结果",
    "disputes.detail.eyebrow": "Case Notes",
    "disputes.detail.title": "案件说明与来源",
    "disputes.field.age": "年龄",
    "disputes.field.amount": "主张金额",
    "disputes.field.cfa": "足协态度",
    "disputes.field.outcome": "最终结果",
    "disputes.status.pending": "进行中",
    "disputes.status.settled": "协商解决",
    "disputes.status.withdrawn": "撤诉",
    "disputes.status.judged": "已判决",
    "disputes.status.contrast": "对照样本",
    "disputes.status.blocked": "规则受阻",
    "disputes.status.unresolved": "结果未公开",
    "disputes.confidence": "证据强度：{value}",
    "disputes.excluded.eyebrow": "Excluded",
    "disputes.excluded.title": "明确不入库",
    "tournamentDetail.breadcrumb.list": "赛事列表",
    "tournamentDetail.breadcrumb.detail": "赛事详情",
    "tournamentDetail.hero.eyebrow": "Tournament File",
    "tournamentDetail.result.eyebrow": "Result",
    "tournamentDetail.notFound.title": "未找到对应赛事",
    "tournamentDetail.notFound.text": "当前链接里的赛事 id 不存在，或者这条赛事还没有进入建档库。",
    "tournamentDetail.notFound.back": "返回赛事列表",
    "tournamentDetail.stats.result": "结果",
    "tournamentDetail.stats.confederation": "洲别",
    "tournamentDetail.stats.level": "赛事层级",
    "tournamentDetail.stats.dateRange": "比赛时间",
    "tournamentDetail.stats.host": "举办地",
    "tournamentDetail.stats.status": "状态",
    "tournamentDetail.stats.chinaStage": "中国阶段",
    "tournamentDetail.context.eyebrow": "Context",
    "tournamentDetail.context.title": "赛事背景与当前专题口径",
    "tournamentDetail.context.headline": "当前摘要",
    "tournamentDetail.context.focusTeams": "重点队伍",
    "tournamentDetail.context.empty": "当前只有基础赛事档案，还没有额外专题说明。",
    "tournamentDetail.broadcast.eyebrow": "Broadcast",
    "tournamentDetail.broadcast.title": "转播计划",
    "tournamentDetail.broadcast.status.complete": "官方计划已核实",
    "tournamentDetail.broadcast.status.partial": "部分信息待核",
    "tournamentDetail.broadcast.status.unavailable": "转播信息不可用",
    "tournamentDetail.broadcast.kickoff": "开球：{date} {time}（{timezone}）",
    "tournamentDetail.broadcast.venue": "场地：{venue}",
    "tournamentDetail.broadcast.stage": "阶段：{stage}",
    "tournamentDetail.broadcast.platforms": "转播平台",
    "tournamentDetail.broadcast.checked": "最后核查：{date}",
    "tournamentDetail.broadcast.source": "查看中国足球队官方预告",
    "tournamentDetail.broadcast.poster": "查看官方转播海报",
    "tournamentDetail.ticketing.eyebrow": "Tickets",
    "tournamentDetail.ticketing.title": "现场观赛",
    "tournamentDetail.ticketing.status.announced": "票务已公布",
    "tournamentDetail.ticketing.status.on-sale": "预售进行中",
    "tournamentDetail.ticketing.status.closed": "售票已结束",
    "tournamentDetail.ticketing.status.unavailable": "暂无票务信息",
    "tournamentDetail.ticketing.prices": "男足票档：{prices}",
    "tournamentDetail.ticketing.package": "{people} 人套票优惠 {discount}%",
    "tournamentDetail.ticketing.channels": "销售渠道",
    "tournamentDetail.ticketing.checked": "票务核查：{date}",
    "tournamentDetail.ticketing.source": "查看上海官方票务指南",
    "tournamentDetail.field.eyebrow": "Teams & Draw",
    "tournamentDetail.field.title": "参赛资格与分组",
    "tournamentDetail.field.meta": "决赛圈记录 {count} 支球队 · 最后核查 {date}",
    "tournamentDetail.field.participants": "决赛圈球队",
    "tournamentDetail.field.participantsComplete": "完整参赛名单",
    "tournamentDetail.field.participantsPartial": "当前已确认 / 主办方快照",
    "tournamentDetail.field.participantsCancelled": "赛事取消时的资格快照",
    "tournamentDetail.field.entry.host": "主办国",
    "tournamentDetail.field.entry.qualified": "已晋级",
    "tournamentDetail.field.entry.participant": "参赛",
    "tournamentDetail.field.finalDraw": "决赛圈分组",
    "tournamentDetail.field.drawPending": "决赛圈尚未抽签",
    "tournamentDetail.field.drawCancelled": "赛事已取消；下列为取消前已公布的分组",
    "tournamentDetail.field.qualificationSnapshot": "已获资格球队（按足联）",
    "tournamentDetail.field.qualificationProgress": "已确认 {qualified}/{total} 支 · 剩余 {remaining} 席 · 核查于 {date}",
    "tournamentDetail.field.qualifiers": "资格赛分组",
    "tournamentDetail.field.phase.qualification": "资格阶段",
    "tournamentDetail.field.phase.development": "发展阶段",
    "tournamentDetail.field.phaseDates": "{start} 至 {end}",
    "tournamentDetail.field.groupHost": "赛区：{host}",
    "tournamentDetail.field.group.finalRound": "决赛轮",
    "tournamentDetail.field.group.group": "{name}组",
    "tournamentDetail.history.eyebrow": "History",
    "tournamentDetail.history.title": "中日韩历届战绩",
    "tournamentDetail.history.empty": "当前这条赛事还没有补到中日韩历届战绩。",
    "tournamentDetail.history.appearances": "决赛圈 {count} 次",
    "tournamentDetail.history.bestFinish": "最佳：{stage}",
    "tournamentDetail.history.bestYears": "最佳届次：{years}",
    "tournamentDetail.history.table.edition": "届次",
    "tournamentDetail.history.table.host": "举办地",
    "tournamentDetail.history.table.china": "中国",
    "tournamentDetail.history.table.japan": "日本",
    "tournamentDetail.history.table.korea": "韩国",
    "tournamentDetail.watch.eyebrow": "Watchlist",
    "tournamentDetail.watch.title": "区域年轻球员观察",
    "tournamentDetail.watch.empty": "当前这条赛事还没有补到区域观察池。",
    "tournamentDetail.watch.sampleCount": "{label} 池 {count} 人",
    "tournamentDetail.watch.overseasCount": "当前留洋 {count} 人",
    "tournamentDetail.watch.allPlayers": "全名单",
    "tournamentDetail.watch.overseasPlayers": "留洋样本",
    "tournamentDetail.watch.noOverseas": "当前已建档池里没有留洋样本。",
    "tournamentDetail.squad.eyebrow": "Squad List",
    "tournamentDetail.squad.title": "中国完整名单",
    "tournamentDetail.squad.empty": "当前还没有录入中国完整名单。",
    "tournamentDetail.squad.latestLabel": "最新公开名单",
    "tournamentDetail.squad.latestNote":
      "按最新公开名单图整理；这份视图用于跟踪当前中国 U17 队名单，不替代 2026 U17 亚洲杯终报名表。",
    "tournamentDetail.squad.headCoach": "主教练：{name}",
    "tournamentDetail.squad.staff": "教练与保障团队",
    "tournamentDetail.squad.finalsToggle": "查看 2026 U17 亚洲杯终报名表",
    "tournamentDetail.matches.eyebrow": "China Matches",
    "tournamentDetail.matches.title": "中国队比赛明细",
    "tournamentDetail.keyPlayers.eyebrow": "Key Players",
    "tournamentDetail.keyPlayers.title": "中国关键球员",
    "tournamentDetail.keyPlayers.empty": "当前还没有录入中国关键球员汇总。",
    "tournamentDetail.keyPlayers.statLine": "{goals} 球 · {assists} 助攻",
    "tournamentDetail.sources.eyebrow": "Sources",
    "tournamentDetail.sources.title": "赛事来源链接",
    "tournamentDetail.fixtures.scheduled": "未赛",
    "tournamentDetail.fixtures.vs": "对 {opponent}",
    "tournamentDetail.fixtures.local": "当地 {time}",
    "tournamentDetail.fixtures.beijing": "北京时间 {date} {time}",
    "tournamentDetail.teams.eyebrow": "Teams",
    "tournamentDetail.teams.title": "亚洲球队与同组对手名单",
    "tournamentDetail.teams.scope": "名单按各国足协或可靠媒体的公布口径录入；已建档球员可点进球员页。",
    "tournamentDetail.teams.role.china": "中国",
    "tournamentDetail.teams.role.asia": "其他亚洲球队",
    "tournamentDetail.teams.role.group-opponent": "中国同组对手",
    "tournamentDetail.teams.status.announced-21": "已公布 21 人",
    "tournamentDetail.teams.status.camp-list": "集训名单",
    "tournamentDetail.teams.status.afc-base": "亚洲杯终报名（世少赛名单待补）",
    "tournamentDetail.teams.status.not-captured": "名单待补",
    "tournamentDetail.teams.listed": "已录入 {count} 人",
    "tournamentDetail.teams.announced": "公布于 {date}",
    "tournamentDetail.teams.qualification": "晋级途径：{text}",
    "tournamentDetail.teams.fixtures": "已知赛程",
    "tournamentDetail.teams.noFixtures": "赛程待补。",
    "playerDetail.notFound.title": "未找到对应球员",
    "playerDetail.notFound.text": "当前链接里的球员 id 不存在，或者该样本还没有进入建档库。",
    "playerDetail.notFound.back": "返回球员列表",
    "playerDetail.marketValue.eyebrow": "Market Value",
    "playerDetail.marketValue.title": "Transfermarkt 身价",
    "playerDetail.marketValue.withLink": "Transfermarkt 外链已关联",
    "playerDetail.marketValue.withoutLink": "暂无稳定身价来源",
    "playerDetail.marketValue.note": "身价参考 Transfermarkt；球员页区分当前值与历史峰值，列表页同步提供排行。",
    "playerDetail.marketHistory.eyebrow": "Market Value History",
    "playerDetail.marketHistory.title": "身价历史",
    "playerDetail.marketHistory.source": "来源：{provider}",
    "playerDetail.marketHistory.updated": "最后检查：{date}",
    "playerDetail.marketHistory.manualUpdate": "该身价根据用户提供的截图手工更新，尚未独立核实。",
    "playerDetail.marketHistory.empty": "已完成公开来源检索，但暂未找到可展示的身价历史。",
    "playerDetail.marketHistory.date": "日期",
    "playerDetail.marketHistory.value": "估值",
    "playerDetail.marketHistory.providerNote": "不同平台采用不同估值方法；替代来源不会进入 Transfermarkt 排行。",
    "playerDetail.hero.summary": "{country} · {birthYear} 年生 · {position}。现属 {club}。",
    "playerDetail.actions.links": "查看外部资料",
    "playerDetail.actions.competition": "查看赛事记录",
    "playerDetail.status.eyebrow": "Data Status",
    "playerDetail.status.title": "资料状态",
    "playerDetail.status.currentTeam": "当前球队",
    "playerDetail.status.registrationSnapshot": "赛事报名归属",
    "playerDetail.status.transfermarkt": "Transfermarkt",
    "playerDetail.status.transfermarktLinked": "已关联",
    "playerDetail.status.transfermarktRosterOnly": "仅队页 / 名单页",
    "playerDetail.status.transfermarktMissing": "未关联",
    "playerDetail.status.marketValueCurrent": "当前身价",
    "playerDetail.status.marketValuePeak": "历史峰值",
    "playerDetail.status.marketValueUnavailable": "暂无数值",
    "playerDetail.status.marketValueMissing": "暂无稳定来源",
    "playerDetail.status.externalLinks": "外部链接",
    "playerDetail.status.recentContributions": "最近贡献",
    "playerDetail.status.verification": "资料可信度",
    "playerDetail.status.lastChecked": "最后校验：{date}",
    "playerDetail.profile.eyebrow": "Profile",
    "playerDetail.profile.title": "基本资料",
    "playerDetail.affiliation.eyebrow": "Affiliation",
    "playerDetail.affiliation.title": "当前归属",
    "playerDetail.stats.nameZh": "中文名",
    "playerDetail.stats.nameNative": "原文名",
    "playerDetail.stats.nameEn": "英文名",
    "playerDetail.stats.birthYear": "出生年份",
    "playerDetail.stats.country": "国籍",
    "playerDetail.stats.position": "位置",
    "playerDetail.stats.tags": "核心标签",
    "playerDetail.stats.currentTeam": "当前球队",
    "playerDetail.stats.registrationSnapshot": "赛事报名归属",
    "playerDetail.stats.parentClub": "俱乐部",
    "playerDetail.stats.currentSquad": "梯队",
    "playerDetail.stats.currentLeague": "参赛体系",
    "playerDetail.stats.transfermarktStatus": "Transfermarkt 状态",
    "playerDetail.stats.marketValueCurrent": "当前身价",
    "playerDetail.stats.marketValuePeak": "历史峰值",
    "playerDetail.stats.marketValueCurrentDate": "当前值更新",
    "playerDetail.stats.marketValuePeakDate": "峰值日期",
    "playerDetail.nameMeta.zh": "中文：{value}",
    "playerDetail.nameMeta.native": "原文：{value}",
    "playerDetail.nameMeta.en": "英文：{value}",
    "playerDetail.pathway.countryPending": "国家待补",
    "playerDetail.pathway.youthSetup": "青训梯队",
    "playerDetail.pathway.youthTeam": "青年队",
    "playerDetail.pathway.empty": "当前样本尚未补到可用的青训路径。",
    "playerDetail.participation.empty": "当前样本还没有赛事参与记录。",
    "playerDetail.participation.statLine": "{appearances} 场 · {goals} 球 · {minutes} 分钟",
    "playerDetail.participation.statsPending": "详细出场数据待补",
    "playerDetail.participation.scope": "统计层级：{level} · 截止 {date}",
    "playerDetail.participation.sourceChecked": "来源核查：{date}",
    "playerDetail.participation.partial": "部分统计",
    "playerDetail.verification.lastChecked": "最后校验：{date}",
    "playerDetail.verification.noNote": "暂无补充说明",
    "playerDetail.recent.empty": "当前还没有匹配到这名球员的结构化比赛贡献。",
    "playerDetail.links.empty": "当前样本没有外部链接。",
    "tournaments.hero.eyebrow": "Tournament Directory",
    "tournaments.hero.title": "赛事列表",
    "tournaments.hero.text": "这里汇总 1985 年以来的男足 U20 世青赛与亚青赛完整届次，并保留其他亚洲杯、世界杯和世少赛档案。",
    "tournaments.filter.eyebrow": "Filter",
    "tournaments.focus.eyebrow": "Focus Pool",
    "tournaments.focus.title": "重点赛事",
    "tournaments.archive.eyebrow": "Archive",
    "tournaments.archive.title": "赛事档案",
    "tournaments.empty": "当前标签下没有匹配赛事。",
    "tournaments.tabs.all": "全部",
    "tournaments.meta.count": "当前标签下 {count} 项赛事",
    "tournaments.archive.completedResult": "{champion} 冠军 / {runnerUp} 亚军",
    "tournaments.archive.ongoingResult": "进行中 / 结果待定",
    "tournaments.archive.upcomingResult": "即将开始 / 结果待定",
    "tournaments.archive.cancelledResult": "赛事取消 / 无冠军",
    "tournaments.archive.fieldSummary": "决赛圈球队 {count} 支 · {draw}",
    "tournaments.archive.drawComplete": "分组已确认",
    "tournaments.archive.drawPending": "分组待定",
    "tournaments.archive.drawCancelled": "取消前分组快照",
    "tournaments.archive.matchLabel": "中国 vs {opponent} {score} ({result})",
    "tournaments.archive.noContrib": "本场暂无已录入的进球 / 助攻事件。",
    "tournaments.archive.noChinaMatches": "中国队在该赛事无已录入比赛，或未参赛。",
    "tournaments.archive.chinaSummary": "中国战绩：{summary}",
    "tournaments.archive.chinaStage": "中国阶段：{stage}",
    "tournaments.archive.matchStatsTitle": "比赛统计",
    "tournaments.archive.lineupToggle": "中国阵容{formation}",
    "tournaments.archive.lineupTitle": "中国首发{formation}",
    "tournaments.archive.benchTitle": "中国替补名单",
    "tournaments.archive.substituteMinute": "{minute}' 替补出场",
    "tournaments.archive.substituteUnused": "未出场",
    "tournaments.card.open": "查看赛事",
    "tournaments.youthLeague.eyebrow": "Special Topic",
    "tournaments.youthLeague.title": "欧洲青年冠军联赛",
    "tournaments.youthLeague.text": "查看近三个完整赛季的资格、赛制、八强以后赛果与中日韩球员核验。",
    "tournaments.youthLeague.open": "进入专题",
    "youthLeague.hero.eyebrow": "UEFA Youth League",
    "youthLeague.hero.title": "欧洲青年冠军联赛",
    "youthLeague.hero.text": "近三个完整赛季的资格、赛制、淘汰赛与中日韩球员核验，并单列 2026/27 参赛观察。",
    "youthLeague.hero.cjkLink": "查看中日韩球员",
    "youthLeague.hero.back": "返回赛事列表",
    "youthLeague.qualification.eyebrow": "Entry & eligibility",
    "youthLeague.qualification.title": "如何参赛",
    "youthLeague.watch.eyebrow": "2026/27 Watch",
    "youthLeague.watch.title": "新赛季参赛观察",
    "youthLeague.watch.note": "这里区分年龄合格、俱乐部入围、球员报名和实际出场；前三项不能自动推出下一项。",
    "youthLeague.seasons.eyebrow": "Three seasons",
    "youthLeague.seasons.title": "近三季赛事情况",
    "youthLeague.cjk.eyebrow": "China · Japan · Korea",
    "youthLeague.cjk.title": "中日韩球员",
    "youthLeague.cjk.note": "主统计严格按 UEFA 官方国籍识别；双国籍或血缘关联只进入边界观察。",
    "youthLeague.spotlights.eyebrow": "Curated, not exhaustive",
    "youthLeague.spotlights.title": "其他国家精选球员",
    "youthLeague.spotlights.note": "这里只收录最佳射手、决赛进球者和官方赛季回顾中的重点人物，不是完整球员名单。",
    "youthLeague.sources.eyebrow": "Source ledger",
    "youthLeague.sources.title": "官方来源",
    "overseas.hero.eyebrow": "Overseas Tracker",
    "overseas.hero.title": "留洋专页",
    "overseas.hero.text": "当前页把“现役海外样本”和“历史记录”拆开。现役部分默认显示当前仍在海外的球员，历史部分默认显示当前已不在海外的样本；切换年份后，可回看当年仍在海外的球员列表。",
    "overseas.note.eyebrow": "Note",
    "overseas.note.text": "这里展示的是当前已建档样本，不是官方全量留洋人数。中国样本包含较多 U19 / 青年队球员；日韩青年队尚未系统收集，不能直接横向比较。",
    "overseas.quickJump.label": "年份快切",
    "overseas.quickJump.note": "直接切换历史年份，页面会同步到下方筛选。",
    "overseas.filters.country": "国别",
    "overseas.filters.bucket": "联赛桶",
    "overseas.filters.teamLevel": "队伍层级",
    "overseas.filters.year": "历史年份",
    "overseas.filters.actions": "操作",
    "overseas.filters.reset": "重置筛选",
    "overseas.filters.allCountry": "全部国别",
    "overseas.filters.allBucket": "全部联赛桶",
    "overseas.filters.allTeamLevel": "全部队伍层级",
    "overseas.filters.allYear": "全部年份",
    "overseas.nav.aria": "页内导航",
    "overseas.nav.policy": "中国留洋政策与项目",
    "overseas.nav.topics": "相关专题",
    "overseas.scope.link": "为什么两组人数不同？",
    "overseas.scope.title": "两套数据，两个统计范围",
    "overseas.scope.note": "当前建档样本不是全体留洋人数；欧洲前八联赛名册是独立赛季快照，两组人数不可直接比较或相加。中国含较多青年队样本，日韩青年队尚未系统收集。",
    "overseas.scope.filters": "国别统计展示未筛选的当前样本；下方筛选只影响当前列表和历史记录。",
    "overseas.scope.sample": "建档样本：跨地区、跨队伍层级，按人去重，过期归属单列待复核。",
    "overseas.scope.snapshot": "欧洲前八：独立的当季顶级联赛一线队名册，不含低级别、预备队或青年队；不是全球留洋总人数。",
    "overseas.scope.source": "数据来源",
    "overseas.scope.coverage": "覆盖范围 / 截止日期",
    "overseas.scope.counts": "样本内人数",
    "overseas.scope.count": "{country} {count}（其中五大联赛一线队 {bigFive}）",
    "overseas.scope.dates": "归属记录日期：{start}—{end}",
    "overseas.scope.undated": "归属记录日期未知",
    "overseas.scope.countryCoverage": "球员档案 {profiles} · 历史建档 {history} · 其中赛事报名快照 {snapshots}",
    "overseas.scope.snapshotWarning": "赛事报名归属不是实时俱乐部名册，覆盖仅限已收录赛事。",
    "overseas.registration.checked": "归属核查：{date}",
    "overseas.registration.snapshot": "赛事报名归属截至：{date}",
    "overseas.card.affiliation": "球队 / 报名归属：{value}",
    "overseas.card.background": "建档背景",
    "overseas.appearances.note": "出场按赛季、球队和赛事范围展示。未知不等于零；单场记录不是赛季累计，注册核查日期也不是出场统计截止日。",
    "overseas.appearances.title": "本赛季出场",
    "overseas.appearances.unknown": "赛季累计未知（未核到带范围和日期的统计）",
    "overseas.appearances.count": "{count} 场",
    "overseas.appearances.countUnknown": "场次未知",
    "overseas.appearances.minutes": "{count} 分钟",
    "overseas.appearances.total": "已核赛季统计",
    "overseas.appearances.partial": "已核单场，非赛季累计",
    "overseas.appearances.asOf": "统计截至 {date} · 来源核查 {checked}",
    "overseas.europeTop.openRoster": "完整名册、系数与身价榜",
    "overseas.current.eyebrow": "Current Abroad",
    "overseas.current.title": "当前留洋样本",
    "overseas.current.empty": "当前筛选条件下没有匹配的现役留洋样本。",
    "overseas.review.summary": "待复核：俱乐部信息超过 12 个月未确认（{count}）",
    "overseas.review.note": "这些球员最近一次确认的俱乐部已超过 12 个月，可能已转会或回国，暂不计入上方当前样本和各国统计。",
    "overseas.review.chip": "待复核 · 截至 {date}",
    "overseas.review.chipUndated": "待复核 · 无核对日期",
    "overseas.current.eyebrow.year": "Year Snapshot",
    "overseas.current.title.year": "年份回看",
    "overseas.current.empty.year": "{year} 年当前筛选条件下没有匹配的海外样本。",
    "overseas.notes.eyebrow": "Country Notes",
    "overseas.notes.title": "国别说明",
    "overseas.history.eyebrow": "History",
    "overseas.history.title": "历史记录",
    "overseas.history.empty": "当前筛选条件下没有匹配的历史样本。",
    "overseas.comparison.current": "当前留洋样本",
    "overseas.comparison.history": "历史记录 {count} 条",
    "overseas.current.meta": "当前筛选下 {count} 名现役海外样本",
    "overseas.current.meta.year": "{year} 年筛选下 {count} 名当年在海外的样本",
    "overseas.current.teamLevelHistoryNote": "历史记录暂未按队伍层级统计；年份回看会忽略队伍层级筛选。",
    "overseas.history.meta.default": "当前筛选下 {count} 条当前已不在海外的历史样本",
    "overseas.history.meta.year": "{year} 年命中 {count} 条当年在海外的样本",
    "overseas.countryNotes.noNote": "暂无说明",
    "overseas.countryNotes.empty": "当前没有可展示的国别说明。",
    "overseas.countryNotes.playerCount": "{count} 人",
    "overseas.countryNotes.sources": "来源",
    "overseas.status.title": "中国留洋状态口径",
    "overseas.status.note": "当前留洋总数只统计“当前有效注册”；待生效、试训观察、已回流和仅历史不会计入当前人数。",
    "overseas.europeTop.eyebrow": "UEFA Top 8",
    "overseas.europeTop.title": "欧洲前八联赛日韩球员全景",
    "overseas.europeTop.meta": "{season} 赛季 · 核验至 {date}",
    "overseas.europeTop.rosterEyebrow": "Complete roster",
    "overseas.europeTop.rosterTitle": "按 UEFA 系数排序的完整名册",
    "overseas.europeTop.rosterMeta": "{count} 人 · 8 个顶级联赛",
    "overseas.europeTop.valueEyebrow": "Market values",
    "overseas.europeTop.valueTitle": "日韩球员身价排行榜",
    "overseas.europeTop.valueMeta": "已核身价 {valued}/{total} 人",
    "overseas.europeTop.total": "日韩合计",
    "overseas.europeTop.japan": "日本球员",
    "overseas.europeTop.korea": "韩国球员",
    "overseas.europeTop.bigFive": "五大联赛合计",
    "overseas.europeTop.coefficient": "UEFA 系数",
    "overseas.europeTop.players": "日韩球员",
    "overseas.europeTop.breakdown": "日本 {japan} · 韩国 {korea}",
    "overseas.europeTop.player": "球员",
    "overseas.europeTop.country": "国别",
    "overseas.europeTop.club": "俱乐部",
    "overseas.europeTop.position": "位置",
    "overseas.europeTop.status": "状态",
    "overseas.europeTop.value": "身价",
    "overseas.europeTop.rank": "排名",
    "overseas.europeTop.league": "联赛",
    "overseas.europeTop.loan": "租借",
    "overseas.europeTop.registered": "当前注册",
    "overseas.europeTop.valueMissing": "未核到",
    "overseas.europeTop.sources": "名册、系数与身价来源",
    "overseas.naturalized.eyebrow": "Naturalized Players",
    "overseas.naturalized.title": "中国归化球员与海外履历",
    "overseas.naturalized.meta": "{count} 人 · 核验至 {date}",
    "overseas.naturalized.empty": "当前还没有可展示的中国归化球员海外履历。",
    "overseas.naturalized.scope": "收录口径",
    "overseas.naturalized.boundary": "统计边界",
    "overseas.naturalized.career": "海外职业路径",
    "overseas.naturalized.sources": "来源",
    "overseas.naturalized.birthCountry": "出生地：{country}",
    "overseas.naturalized.position": "位置：{position}",
    "overseas.naturalized.path.heritage": "血缘入籍",
    "overseas.naturalized.path.non-heritage": "非血缘入籍",
    "overseas.naturalized.status.senior-capped": "中国成年队已出场",
    "overseas.naturalized.status.senior-squad": "中国成年队已征召",
    "overseas.naturalized.phase.pre-naturalization": "归化前",
    "overseas.naturalized.phase.post-naturalization": "归化后海外阶段",
    "overseas.naturalized.phase.pre-naturalization-and-return": "原成长体系及回归阶段",
    "overseas.heritage.eyebrow": "Chinese Heritage",
    "overseas.heritage.title": "全球华裔球员观察",
    "overseas.heritage.meta": "{count} 人 · 2026 世界杯 {worldCupCount} 人 · 核验至 {date}",
    "overseas.heritage.empty": "当前还没有可展示的全球华裔球员记录。",
    "overseas.heritage.scope": "口径说明",
    "overseas.heritage.heritage": "华裔背景",
    "overseas.heritage.football": "足球履历",
    "overseas.heritage.worldCup": "2026 世界杯",
    "overseas.heritage.sources": "来源",
    "overseas.heritage.representedTeam": "代表队：{team}",
    "overseas.heritage.targetTeam": "资格申请目标：{team}",
    "overseas.heritage.status.senior-international": "成年国脚",
    "overseas.heritage.status.youth-international": "青年国脚",
    "overseas.heritage.status.eligibility-watch": "代表资格观察",
    "overseas.heritage.status.association-locked": "已绑定其他足协",
    "overseas.heritage.status.wartime-unofficial": "战时非正式代表",
    "overseas.heritage.worldCup.final-squad": "终报名名单",
    "overseas.heritage.worldCup.played": "已出场",
    "overseas.support.eyebrow": "Overseas Player Support",
    "overseas.support.title": "海外球员资助政策（全国与地方）",
    "overseas.support.meta": "{count} 项政策 · 核验至 {date}",
    "overseas.support.empty": "当前还没有可展示的海外资助政策。",
    "overseas.support.scope": "收录口径",
    "overseas.support.target": "适用对象",
    "overseas.support.eligibility": "主要条件",
    "overseas.support.funding": "资助结构",
    "overseas.support.costs": "可用于",
    "overseas.support.application": "申报与发放",
    "overseas.support.boundary": "阅读边界",
    "overseas.support.nonSubsidy": "不要混同为球员补贴",
    "overseas.support.sources": "来源",
    "overseas.support.period": "计划周期：{value}",
    "overseas.support.organizers": "实施方：{value}",
    "overseas.support.amount": "{value}",
    "overseas.support.reportedMaximum": "发布会理论上限：{value}",
    "overseas.support.window": "申报期：{start}—{end} {time}（北京时间）",
    "overseas.support.status.first-cycle": "首个周期已启动",
    "overseas.support.status.application-open": "2026 申报中",
    "overseas.support.status.recipients-noticed": "2026 拟资助名单已公示",
    "overseas.support.status.first-recipients": "首批受助球员已公布",
    "overseas.support.level.national": "全国",
    "overseas.support.level.provincial": "省级",
    "overseas.support.level.municipal": "市级",
    "overseas.support.progress": "最新进展",
    "overseas.support.fund": "资金来源",
    "overseas.support.recipients": "{label} · {count} 人",
    "overseas.support.recipientNotice": "公示期：{start}—{end}；{order}",
    "overseas.support.recipientName": "姓名",
    "overseas.support.recipientBirth": "出生",
    "overseas.support.recipientClub": "现效力俱乐部",
    "overseas.support.recipientCountry": "俱乐部所在国",
    "overseas.training.eyebrow": "Overseas Training Programs",
    "overseas.training.title": "中国球员出国培训计划",
    "overseas.training.meta": "{count} 个计划 · 核验至 {date}",
    "overseas.training.empty": "当前还没有可展示的出国培训计划。",
    "overseas.training.scope": "统计口径",
    "overseas.training.participants": "人数口径",
    "overseas.training.path": "项目路径",
    "overseas.training.outcome": "后续成果",
    "overseas.training.boundary": "核验边界",
    "overseas.training.sources": "来源",
    "overseas.training.openDossier": "查看逐名专题",
    "overseas.training.openRoster": "查看专题名单",
    "overseas.training.destinations": "目的地：{value}",
    "overseas.training.organizers": "组织方：{value}",
    "overseas.training.model.centralized-national-cohort": "国字号整队驻外",
    "overseas.training.model.national-team-preparation": "大赛备战集训",
    "overseas.training.model.distributed-club-placement": "多俱乐部分流",
    "overseas.training.model.elite-academy-placement": "精英学院嵌入",
    "overseas.training.model.provincial-overseas-base": "省市共建海外基地",
    "overseas.coaches.eyebrow": "Coaches",
    "overseas.coaches.title": "五大联赛亚洲教练",
    "overseas.coaches.empty": "当前还没有可展示的五大联赛亚洲教练记录。",
    "overseas.coaches.meta": "校验至 {date}",
    "overseas.coaches.afcCount": "AFC 主口径人数",
    "overseas.coaches.broadCount": "广义口径人数",
    "overseas.coaches.primaryRecord": "主口径总战绩",
    "overseas.coaches.sourceCount": "总来源",
    "overseas.coaches.recordLine": "{matches} 场 · {wins} 胜 {draws} 平 {losses} 负",
    "overseas.coaches.points": "{points} 分",
    "overseas.coaches.primaryScope": "主口径：{count} 人；只统计执教时所属足协为 AFC 成员协会的教练。",
    "overseas.coaches.broadScope": "广义口径：{count} 人；另列土耳其、以色列等 UEFA 边界项。",
    "overseas.coaches.clubRecord": "{league} · {club} · {season}",
    "overseas.coaches.period": "周期：{value}",
    "overseas.coaches.scope": "口径：{value}",
    "overseas.coaches.confidence": "可信度：{value}",
    "overseas.coaches.sources": "来源",
    "overseas.coaches.scope.afc": "AFC 成员口径",
    "overseas.coaches.scope.broad": "广义亚洲边界项",
    "coaches.hero.eyebrow": "China Youth Coaching",
    "coaches.hero.title": "国内青训教练",
    "coaches.hero.text": "从校园启蒙到职业梯队，按具名教练、实际岗位、年龄段和可复核来源整理。",
    "coaches.scope.eyebrow": "收录口径",
    "coaches.scope.text": "不与成年一线队或国字号主教练任期混算；单届赛事带队只记为赛季快照。",
    "coaches.scope.count": "{count} 位具名教练",
    "coaches.scope.checked": "资料核验至 {date}",
    "coaches.filters.query": "搜索姓名或机构",
    "coaches.filters.queryPlaceholder": "例如：阿勒泰、鲁能、董路",
    "coaches.filters.type": "机构类型",
    "coaches.filters.allTypes": "全部机构类型",
    "coaches.list.eyebrow": "Verified Profiles",
    "coaches.list.title": "具名教练列表",
    "coaches.list.meta": "显示 {shown} / {total} 人",
    "coaches.list.empty": "没有符合当前筛选的教练。",
    "coaches.card.period": "任期 / 快照",
    "coaches.card.current": "至今（公开报道）",
    "coaches.card.snapshot": "{year} 赛事快照",
    "coaches.card.sources": "来源与核验",
    "coaches.card.verification": "核验：{status}",
    "coaches.watchlist.eyebrow": "Next Pass",
    "coaches.watchlist.title": "待继续补齐",
    "coaches.type.campus-school": "校园学校",
    "coaches.type.private-academy": "民营青训机构",
    "coaches.type.independent-base": "独立青训基地",
    "coaches.type.professional-academy": "职业俱乐部 / 足校",
    "coaches.type.independent-project": "民间项目",
    "coaches.type.sports-school": "地区体校",
    "coaches.verification.verified": "已核实",
    "coaches.verification.mixed-source": "混合来源"
  },
  en: {
    "page.home.title": "Youth Player Tracking Desk",
    "page.home.description": "A static data site focused on Chinese youth development, Asian youth tournaments, and overseas player samples across China, Japan, and South Korea.",
    "page.players.title": "Player Directory | Youth Player Tracking Desk",
    "page.players.description": "Filter youth and young player samples by nationality, age band, competition, league system, and tags.",
    "page.player-detail.title": "Player Detail | Youth Player Tracking Desk",
    "page.player-detail.description": "View player pathways, tournament logs, current club, recent contributions, and external references.",
    "page.tournaments.title": "Tournament Directory | Youth Player Tracking Desk",
    "page.tournaments.description": "Browse Asian Cups, World Cups, U-20 World Cups, and U-17 World Cups by level with China results and source links.",
    "page.youth-league.title": "UEFA Youth League | Youth Player Tracking Desk",
    "page.youth-league.description": "Qualification, formats, knockouts and China-Japan-Korea player research across the latest three UEFA Youth League seasons.",
    "page.tournament-detail.title": "Tournament Detail | Youth Player Tracking Desk",
    "page.tournament-detail.description": "View one tournament at a time with date range, China results, match detail, key players, and source links.",
    "page.u17-world-cup.title": "U-17 World Cup Qatar | Youth Player Tracking Desk",
    "page.u17-world-cup.description": "China PR matches, Round-of-32 results, Round-of-16 fixtures and qualifiers.",
    "page.overseas.title": "Overseas Tracker | Youth Player Tracking Desk",
    "page.overseas.description": "Compare current overseas samples and historical records for China, Japan, and South Korea.",
    "page.pathways.title": "Youth Systems and Programmes | Youth Player Tracking Desk",
    "page.pathways.description": "Compare association governance, school football, club academies, talent identification and professional bridges across China, Japan, South Korea, Norway, Denmark and Sweden.",
    "page.spain-system.title": "Spain leagues and youth system | Youth Player Tracking Desk",
    "page.spain-system.description": "Explore Spain's Juvenil window, youth promotion and senior B/C teams; compare Germany, England, France and Japan's school pathways, alongside documented Chinese player samples.",
    "page.women.title": "Women's football | Youth Player Tracking Desk",
    "page.women.description": "U-17 Women's World Cup editions, China PR's path, and Chinese players in Europe and the women's big five.",
    "page.big-five.title": "Big Five CJK first teams | Youth Player Tracking Desk",
    "page.big-five.description": "Switch across the Premier League, La Liga, Serie A, the Bundesliga and Ligue 1 to compare Chinese, Japanese and Korean first-team roles, plus every U19 player used in Big Five league matches this season.",
    "page.coaches.title": "Youth Coaches | Youth Player Tracking Desk",
    "page.coaches.description": "Explore Chinese grassroots youth coaches and men's youth national-team staffs with organizations, age groups, and source links.",
    "page.data-center.title": "Data Quality and Comparison | Youth Player Tracking Desk",
    "page.data-center.description": "Review sample completeness, source tiers, freshness, country comparisons, programme directories and coach directories.",
    "page.dossier-detail.title": "Academy Dossier | Youth Player Tracking Desk",
    "page.dossier-detail.description": "Explore an academy's history, player generations, current status, and source boundaries.",
    "page.dossier-player-detail.title": "Project Player | Youth Player Tracking Desk",
    "page.dossier-player-detail.description": "Review a project player's public cohort, representative experience, site links and evidence boundary.",
    "page.predictions.title": "Long-range Asian World Cup Forecast | Youth Player Tracking Desk",
    "page.predictions.description": "A research forecast for Asian World Cup qualification from 2030 to 2042, combining senior strength, youth results, professional transition and quality-weighted overseas minutes.",
    "page.coaches.title": "Youth Development Coaches in China | Youth Player Tracking Desk",
    "page.coaches.description": "Named youth coaches working across schools, academies, professional youth teams, regional sports schools and independent projects in China.",
    "page.stories.title": "Football Stories | Youth Player Tracking Desk",
    "page.stories.description": "Traceable stories about professional players, youth coaches and school-football institutions.",
    "page.youth-disputes.title": "Youth Training Dispute Cases | Youth Player Tracking Desk",
    "page.youth-disputes.description": "Public Chinese youth training-agreement, free-agent, damages and compensation cases.",
    "page.story-detail.title": "Story Detail | Youth Player Tracking Desk",
    "page.story-detail.description": "Timelines, public exchanges and source boundaries for people and institutions.",
    "page.milestones.title": "2026 Milestones | Youth Player Tracking Desk",
    "page.milestones.description": "Compare China’s 2026 U23 Asian Cup runners-up, men’s U17 World Cup qualification, Asian Games bronze and U17 women’s World Cup quarter-final.",
    "site.kicker": "Youth Tracking Desk",
    "site.brand": "Youth Player Tracking Desk",
    "nav.aria": "Main navigation",
    "nav.xiaojiang": "Xiaojiang FC",
    "nav.home": "Home",
    "nav.players": "Players",
    "nav.tournaments": "Tournaments",
    "nav.milestones": "2026 milestones",
    "nav.overseas": "Overseas",
    "nav.women": "Women",
    "women.hero.eyebrow": "Women's Football",
    "women.hero.title": "Women's football",
    "women.hero.text": "Compare U-17 Women's World Cup editions, China PR's finals path, and European spells across the women's big five and neighbouring leagues. In-progress matches stay without a result.",
    "women.hero.players": "View overseas spells",
    "women.hero.leagues": "View the women's big five",
    "women.meta.eyebrow": "Sample",
    "women.meta.coverage": "{editions} editions · {players} players · {stages} spells",
    "women.meta.checked": "Checked {date}",
    "women.editions.eyebrow": "U-17 Women's World Cup",
    "women.editions.title": "U-17 Women's World Cup",
    "women.editions.year": "Year",
    "women.editions.host": "Host",
    "women.editions.status": "Status",
    "women.editions.final": "Final",
    "women.editions.china": "China PR",
    "women.draw.eyebrow": "Morocco 2027",
    "women.draw.title": "2027 qualifying draws",
    "women.draw.path": "Path",
    "women.draw.status": "Status",
    "women.draw.groups": "Groups or qualified teams",
    "women.draw.finals": "Finals draw not held",
    "women.draw.qualified": "Qualified",
    "women.draw.status.draw-held": "Draw held",
    "women.draw.status.qualifying": "Qualifying in progress",
    "women.draw.status.qualified": "Qualified",
    "women.draw.status.pending": "Pending",
    "women.matches.eyebrow": "Morocco 2026",
    "women.matches.title": "China PR 2026 results",
    "women.matches.date": "Date",
    "women.matches.stage": "Stage",
    "women.matches.opponent": "Opponent",
    "women.matches.score": "Score",
    "women.matches.scorers": "Scorers",
    "women.matches.groupLine": "Group E, rank {rank}: {played} played, {won} wins, {goalsFor} scored, {goalsAgainst} conceded, {points} points.",
    "women.matches.unplayed": "Not played",
    "women.leagues.eyebrow": "Leagues",
    "women.leagues.title": "Women's big five and neighbouring leagues",
    "women.leagues.bigFive": "Women's big five",
    "women.leagues.other": "Neighbouring leagues",
    "women.players.eyebrow": "Europe",
    "women.players.title": "European and overseas spells",
    "women.players.filter": "Tier",
    "women.players.filterAll": "All spells",
    "women.players.meta": "Showing {count} spells",
    "women.players.player": "Player",
    "women.players.league": "League",
    "women.players.club": "Club",
    "women.players.season": "Season",
    "women.players.status": "Status",
    "women.players.note": "Note",
    "women.players.clubOpen": "Club unchecked",
    "women.sources.eyebrow": "Sources",
    "women.sources.title": "Sources and check date",
    "women.status.completed": "Completed",
    "women.status.cancelled": "Cancelled",
    "women.status.in-progress": "In progress",
    "women.status.upcoming": "Upcoming",
    "women.china.not-in-finals": "Finals not reached",
    "women.china.group-stage": "Group stage",
    "women.china.round-of-16": "Round of 16",
    "women.china.quarter-final-scheduled": "Quarter-final scheduled",
    "women.china.quarter-final": "Quarter-final",
    "women.china.qualifying": "Qualifying",
    "women.china.not-applicable": "Not applicable",
    "women.stage.group": "Group",
    "women.stage.round-of-16": "Round of 16",
    "women.stage.quarter-final": "Quarter-final",
    "women.bucket.big-five": "Women's big five",
    "women.bucket.europe-other": "Other Europe",
    "women.bucket.americas": "Americas",
    "women.bucket.oceania": "Oceania",
    "women.appearance.appeared": "Appearance reported",
    "women.appearance.registration-reported": "Signing reported",
    "women.verify.verified": "Official",
    "women.verify.mixed-source": "Cross-checked",
    "women.verify.provisional": "Provisional",
    "women.verify.needs-review": "Needs review",
    "nav.pathways": "Youth Systems",
    "nav.coaches": "Coaches",
    "nav.stories": "Stories",
    "nav.disputes": "Disputes",
    "home.quickLinks.storiesTitle": "Football stories",
    "home.quickLinks.storiesText": "Read sourced timelines about player transitions, school traditions and public exchanges.",
    "home.quickLinks.disputesTitle": "Youth disputes",
    "home.quickLinks.disputesText": "Compare ages, claimed sums, CFA positions and outcomes in training-agreement cases.",
    "nav.dataCenter": "Data",
    "nav.predictions": "World Cup Forecast",
    "milestones.hero.eyebrow": "2026 Milestones",
    "milestones.hero.title": "China's 2026 milestones",
    "milestones.hero.text": "Compare the U23 Asian Cup runners-up finish, the men's U17 World Cup qualification, the Asian Games bronze and the U17 women's World Cup quarter-final, including what not to claim.",
    "milestones.coverage.eyebrow": "Coverage",
    "milestones.coverage.value": "{count} verified results",
    "milestones.coverage.checked": "Checked {date}",
    "milestones.poster.eyebrow": "Share Card",
    "milestones.poster.title": "Share graphic",
    "milestones.card.viewTournament": "Open tournament archive",
    "milestones.card.boundary": "Boundary",
    "milestones.empty": "No 2026 milestones are available.",
    "header.language": "Language",
    "common.loading": "Loading",
    "common.loadingData": "Loading data",
    "common.friendlyLinks": "Football links",
    "common.updatedAt": "Aggregated: {date}",
    "common.pageRenderErrorTitle": "Page render failed",
    "common.pending": "TBD",
    "photo.credit": "Photo: {author}, {license}, via Wikimedia Commons",
    "photo.creditShort": "{license} · {author}",
    "common.none": "N/A",
    "common.unknown": "Unknown",
    "common.noTags": "No tags",
    "common.noLinks": "No external links",
    "common.age": "{age} yrs",
    "home.hero.eyebrow": "Tracker",
    "home.hero.title": "Youth Player Tracker",
    "home.hero.text": "Track Chinese youth players, tournament results, and overseas movement.",
    "home.hero.ctaPlayers": "View players",
    "home.hero.ctaTournaments": "View tournaments",
    "home.nextEvent.eyebrow": "Focus Event",
    "home.stats.aria": "Data overview",
    "home.stats.players": "Player samples",
    "home.stats.overseas": "Active overseas samples",
    "home.stats.archive": "Tournament archive",
    "home.stats.updated": "Updated",
    "home.recentMatches.eyebrow": "Recent Matches",
    "home.recentMatches.title": "Recent matches",
    "home.recentMatches.link": "View tournaments",
    "home.quickLinks.eyebrow": "Quick Links",
    "home.quickLinks.title": "Quick Links",
    "home.quickLinks.playersTitle": "Players",
    "home.quickLinks.playersText": "Filter player samples by country, age band, competition, and tags.",
    "home.quickLinks.tournamentsTitle": "Tournaments",
    "home.quickLinks.tournamentsText": "Check tournament dates, results, and China match detail.",
    "home.quickLinks.milestonesTitle": "2026 milestones",
    "home.quickLinks.milestonesText": "See the historical frame for each of the four results, and what not to claim.",
    "home.quickLinks.overseasTitle": "Overseas",
    "home.quickLinks.overseasText": "Separate current overseas samples from historical records.",
    "home.quickLinks.spainTitle": "Spain system",
    "home.quickLinks.spainText": "Compare LaLiga through regional leagues, the U19 ladder, and documented Chinese placements.",
    "home.quickLinks.bigFiveTitle": "Big Five roles",
    "home.quickLinks.bigFiveText": "Compare Chinese, Japanese and Korean first-team roles across the five leagues.",
    "bigFive.hero.eyebrow": "Big Five",
    "bigFive.hero.title": "China, Japan and Korea in the Big Five",
    "bigFive.hero.text": "Switch the Premier League, La Liga, Serie A, the Bundesliga and Ligue 1, and compare who is a core player, starter, rotation piece, substitute or fringe.",
    "bigFive.hero.board": "Open the role board",
    "bigFive.hero.back": "Back to overseas",
    "bigFive.meta.eyebrow": "2026/27",
    "bigFive.meta.coverage": "{count} first-team players",
    "bigFive.meta.checked": "Roles checked through {date}",
    "bigFive.board.eyebrow": "Roles",
    "bigFive.board.title": "Three countries, one league at a time",
    "bigFive.board.meta": "{count} players · each card keeps its own cutoff",
    "bigFive.board.all": "All five leagues",
    "bigFive.switch.aria": "Switch Big Five league",
    "bigFive.summary.players": "In view",
    "bigFive.summary.core": "Core",
    "bigFive.summary.starter": "Starter",
    "bigFive.summary.rotation": "Rotation",
    "bigFive.summary.substitute": "Substitute",
    "bigFive.summary.fringe": "Fringe",
    "bigFive.summary.unrated": "Unrated",
    "bigFive.matrix.league": "League",
    "bigFive.matrix.emptyCountry": "No first-team player",
    "bigFive.card.minutes": "{minutes} min / {matches} matches",
    "bigFive.card.share": "{share} of available minutes",
    "bigFive.card.asOf": "Through {date}",
    "bigFive.card.loan": "Loan",
    "bigFive.card.inferred": "Minutes inferred",
    "bigFive.card.unrated": "Unrated",
    "bigFive.method.eyebrow": "Method",
    "bigFive.method.title": "How roles are graded",
    "bigFive.method.scale": "Share thresholds",
    "bigFive.method.core": "Core ≥75%",
    "bigFive.method.starter": "Starter ≥50%",
    "bigFive.method.rotation": "Rotation ≥25%",
    "bigFive.method.substitute": "Substitute below 25%, but played",
    "bigFive.method.fringe": "Fringe = 0 minutes",
    "bigFive.method.unrated": "Unrated = no league minutes",
    "bigFive.hero.u19": "U19 appearances",
    "bigFiveU19.eyebrow": "U19",
    "bigFiveU19.title": "U19 players in Big Five leagues",
    "bigFiveU19.meta": "{count} players · matches through {date}",
    "bigFiveU19.leagueAria": "Switch U19 league",
    "bigFiveU19.yearAria": "Filter by birth year",
    "bigFiveU19.allLeagues": "All leagues",
    "bigFiveU19.allYears": "All years",
    "bigFiveU19.year": "Born {year}",
    "bigFiveU19.scope": "{season} Big Five league appearances by players born in {year} or later (birth year only, month ignored); cups and European competitions are excluded. Minutes use a 90-minute basis calculated from ESPN line-ups, substitutions and red cards, without stoppage time; players who moved mid-season get one row per club. {tm} birth dates missing on ESPN come from Transfermarkt.",
    "bigFiveU19.summary.players": "Players",
    "bigFiveU19.summary.starters": "Started",
    "bigFiveU19.summary.minutes500": "500+ minutes",
    "bigFiveU19.summary.goals": "Goals",
    "bigFiveU19.col.player": "Player",
    "bigFiveU19.col.born": "Born",
    "bigFiveU19.col.nationality": "Nationality",
    "bigFiveU19.col.position": "Position",
    "bigFiveU19.col.club": "Club",
    "bigFiveU19.col.league": "League",
    "bigFiveU19.col.apps": "Apps (starts)",
    "bigFiveU19.col.minutes": "Minutes",
    "bigFiveU19.col.goals": "Goals",
    "bigFiveU19.col.assists": "Assists",
    "bigFiveU19.tmBirth": "TM",
    "bigFiveU19.tmBirthTitle": "Birth date from Transfermarkt",
    "bigFiveU19.empty": "No players match this filter",
    "bigFiveU19.unavailable": "U19 appearance data could not be loaded",
    "bigFiveU19.source.espn": "ESPN match data",
    "bigFiveU19.source.tm": "Transfermarkt birth dates",
    "overseas.europeTop.openBigFive": "Open the Big Five role page",
    "home.quickLinks.genbaoTitle": "Genbao Football Base",
    "home.quickLinks.genbaoText": "Browse representative generations, pathways and current status.",
    "home.quickLinks.coachesTitle": "Youth coaches",
    "home.quickLinks.coachesText": "Explore grassroots coaches, China youth national-team staffs, and official sources.",
    "home.quickLinks.predictionsTitle": "World Cup Forecast",
    "home.quickLinks.predictionsText": "Explore Asian qualification probabilities, intervals, and China's main rivals from 2030 to 2042.",
    "home.overseasSummary.eyebrow": "Overseas Overview",
    "home.overseasSummary.title": "Overseas overview",
    "home.overseasSummary.link": "View overseas",
    "home.recent.noContrib": "No recorded goal or assist event for this match yet.",
    "home.recent.matchLabel": "{stage} · {date} · China vs {opponent} {score}",
    "home.nextQueue.china": "China: {summary}",
    "home.overseasSummary.playerGroup": "{country} players",
    "home.overseasSummary.currentCount": "{count} current samples",
    "home.overseasSummary.history": "{count} historical records",
    "home.overseasSummary.currentShort": "Active",
    "home.overseasSummary.historyShort": "History",
    "home.focus.record": "{matches} matches · {wins}W {draws}D {losses}L",
    "home.focus.recordFallback": "{team}: {summary}",
    "home.focus.status": "Status: {value}",
    "home.focus.period": "Dates: {value}",
    "home.focus.scope": "Coverage: {value}",
    "home.focus.latest": "Latest: {value}",
    "home.focus.sources": "Sources: {count}",
    "home.project.goal": "Goal: {value}",
    "home.project.completed": "Done: {value}",
    "home.project.nextStep": "Next: {value}",
    "home.topic.eyebrow": "Special Topic",
    "home.topic.title": "Donglu Football Boys",
    "home.topic.link": "View related players",
    "home.topic.timelineTitle": "Project timeline",
    "home.topic.timelineLink": "Open tag filter",
    "home.topic.batchesTitle": "Verified batch outline",
    "home.topic.roleTitle": "Donglu's role in the project",
    "home.topic.scopeTitle": "Current scope note",
    "home.topic.completedTitle": "Current coverage",
    "home.topic.nextTitle": "Next step",
    "home.topic.taggedPlayers": "{count} tagged players",
    "home.topic.batchCount": "{count} verified batches",
    "home.topic.timelineCount": "{count} key milestones",
    "home.topic.batchPlayers": "{count} verified names",
    "home.topic.batchWindow": "Window: {value}",
    "home.topic.batchSample": "Examples: {value}",
    "home.topic.empty": "No featured Football Boys dossier is available yet.",
    "home.topic.batchesEmpty": "No verified batch outline is available yet.",
    "home.overseasCard.current": "Current: {value}",
    "home.overseasCard.region": "Region: {value}",
    "home.overseasCard.origin": "Home-country origin: {value}",
    "home.overseasCard.path": "Overseas path: {value}",
    "home.overseasCard.sample": "Sample: {value}",
    "home.overseasCard.league": "League: {value}",
    "players.hero.eyebrow": "Player Directory",
    "players.hero.title": "Player directory",
    "players.hero.text": "This is the player-directory entry point. Filter by nationality, age band, competition, league system, and topical tags, and compare directory market values; a separate China-Japan-Korea overseas-history peak ranking appears below.",
    "players.view.eyebrow": "View Modes",
    "players.view.aria": "View switch",
    "players.view.cards": "Cards",
    "players.view.table": "Table",
    "players.rankings.eyebrow": "Transfermarkt",
    "players.rankings.currentTitle": "Current market value ranking",
    "players.rankings.peakTitle": "Current directory peak ranking",
    "players.rankings.note": "Only players in this current directory with a linked Transfermarkt player page and a listed valuation are counted. Rankings follow the current filters and are not an all-time overseas ranking.",
    "players.rankings.coverageCurrent": "{count} / {total} filtered players with a current market value",
    "players.rankings.coveragePeak": "{count} / {total} filtered players with a peak market value",
    "players.rankings.currentEmpty": "No current market value is available in this filter yet.",
    "players.rankings.peakEmpty": "No peak market value is available in this filter yet.",
    "players.rankings.currentMeta": "Peak {value} · {date}",
    "players.rankings.peakMeta": "Current {value} · peaked on {date}",
    "players.rankings.peakMetaNoCurrent": "Peaked on {date}",
    "players.rankings.historyTitle": "China-Japan-Korea overseas all-time peaks",
    "players.rankings.historyCoverage": "{count} archived representative samples · independent of the filters above",
    "players.rankings.historyMeta": "{club} · {date} · age {age}",
    "players.rankings.historyCurrent": "Current {value}",
    "players.rankings.historyRetired": "Retired",
    "players.rankings.historyNote": "Scope: representative China, Japan, and Korea overseas-history records with a verified Transfermarkt valuation history, not a complete Asian-player table. Values are nominal euros with no inflation or era adjustment; early-career histories may be incomplete.",
    "players.rankings.historyEmpty": "No overseas-history peak data is available yet.",
    "players.filters.search": "Search",
    "players.filters.searchPlaceholder": "Chinese name, native name, English name, club, tag",
    "players.filters.country": "Country",
    "players.filters.ageBand": "Age band",
    "players.filters.competition": "Competition",
    "players.filters.league": "League / system",
    "players.filters.organizationType": "Development organization",
    "players.filters.tag": "Tag",
    "players.filters.sort": "Sort",
    "players.sort.default": "Default order",
    "players.sort.ageAsc": "Age: youngest first",
    "players.sort.ageDesc": "Age: oldest first",
    "players.sort.marketValueDesc": "Value: highest first",
    "players.sort.marketValueAsc": "Value: lowest first",
    "players.filters.actions": "Actions",
    "players.filters.reset": "Reset filters",
    "players.filters.allCountry": "All countries",
    "players.filters.allAgeBand": "All age bands",
    "players.filters.allCompetition": "All competitions",
    "players.filters.allLeague": "All leagues / systems",
    "players.filters.allOrganizationType": "All organization types",
    "players.filters.allTag": "All tags",
    "players.table.player": "Player",
    "players.table.country": "Country",
    "players.table.age": "Age",
    "players.table.marketValue": "Current value",
    "players.table.marketValuePeak": "Peak {value}",
    "players.table.club": "Club / registration",
    "players.table.league": "League / system",
    "players.table.tag": "Tag",
    "players.table.detail": "View",
    "players.empty": "No players match the current filters.",
    "players.meta.results": "{count} / {total} players in this filter",
    "players.card.positionPending": "Position TBD",
    "players.card.clubPending": "Club TBD",
    "players.card.marketValueBoth": "Current {current} · Peak {peak}",
    "players.card.marketValueCurrentOnly": "Current {current}",
    "players.card.marketValuePeakOnly": "Peak {peak}",
    "players.card.viewProfile": "View player file",
    "coaches.hero.eyebrow": "Youth Coaches",
    "coaches.hero.title": "Youth coaches",
    "coaches.hero.text": "Explore grassroots, school, academy, and independent youth coaches alongside China's men's youth national-team staffs. Every record retains its role boundary and original sources.",
    "coaches.coverage.eyebrow": "Coverage",
    "coaches.coverage.value": "{development} development coaches · {national} national-team cycles",
    "coaches.coverage.checked": "Development checked {development} · national teams checked {national}",
    "coaches.development.eyebrow": "Grassroots & Academy",
    "coaches.development.title": "Grassroots and academy coaches",
    "coaches.development.note": "Only named coaches with a verified organization and an actual training or technical role are included; administrative titles and playing careers are not treated as coaching evidence.",
    "coaches.development.period": "Period: {value}",
    "coaches.development.sources": "{count} sources",
    "coaches.development.source": "Open source",
    "coaches.national.eyebrow": "National Youth Teams",
    "coaches.national.title": "China men's youth national-team staffs",
    "coaches.national.coach": "Head coach: {value}",
    "coaches.national.latest": "Latest camp: {value}",
    "coaches.national.window": "Window: {value}",
    "coaches.national.staff": "Coaching and support staff",
    "coaches.national.squad": "Camp squad",
    "coaches.national.matches": "Matches",
    "coaches.national.matchPending": "not played",
    "coaches.national.matchReported": "reported, not played",
    "coaches.national.sources": "Official appointment and camp sources",
    "coaches.watchlist.eyebrow": "Research Queue",
    "coaches.watchlist.title": "Coaches and organizations to verify",
    "coaches.watchlist.need": "Research need: {value}",
    "players.scouting.eyebrow": "Scouting Watchlist",
    "players.scouting.title": "AFC youth scouting watchlist",
    "players.scouting.ftsTitle": "Football Talent Scout (S2)",
    "players.scouting.country": "Country / region",
    "players.scouting.allCountry": "All countries / regions",
    "players.scouting.meta": "Showing {count} / {total} players across {countries} AFC countries / regions",
    "players.scouting.rating": "Potential rating {value}/10",
    "players.scouting.unrated": "No public rating",
    "players.scouting.original": "Open FTS source",
    "players.scouting.profile": "Site player file",
    "players.scouting.checked": "Link checked: {date}",
    "players.scouting.collections": "Related FTS collections",
    "players.scouting.type.image-report": "Image report",
    "players.scouting.type.talent-of-the-day": "Talent of the Day",
    "players.scouting.type.player-profile": "Player profile",
    "players.scouting.type.guest-report": "Guest report",
    "players.scouting.eyeball.title": "Eyeball public Asia-lead audit (S3)",
    "players.scouting.eyeball.meta": "{count} public U21 leads tied to moves into the Saudi league · {afc} named AFC-national players",
    "players.scouting.eyeball.relation": "Asia-league link",
    "players.scouting.eyeball.boundary": "Not an AFC-national player",
    "players.scouting.eyeball.destination": "Destination in the Eyeball post: {club}",
    "players.scouting.eyeball.source": "Open Eyeball public post",
    "players.scouting.eyeball.official": "Open official league check",
    "players.card.details": "View",
    "playerDetail.breadcrumb.list": "Players",
    "playerDetail.breadcrumb.detail": "Player detail",
    "playerDetail.pathway.eyebrow": "Pathway",
    "playerDetail.pathway.title": "Pathway and affiliation changes",
    "playerDetail.competition.eyebrow": "Competition Log",
    "playerDetail.competition.title": "Competition log",
    "playerDetail.verification.eyebrow": "Verification",
    "playerDetail.verification.title": "Verification status",
    "playerDetail.recent.eyebrow": "Recent Contributions",
    "playerDetail.recent.title": "Recent contributions",
    "playerDetail.links.eyebrow": "External Links",
    "playerDetail.links.title": "External sources",
    "playerDetail.sources.eyebrow": "Source Layers",
    "playerDetail.sources.title": "Source layers and development system",
    "playerDetail.sources.empty": "No structured source layer has been recorded yet.",
    "playerDetail.sources.fields": "Supported fields: {fields}",
    "playerDetail.sources.checked": "Checked: {date} · Confidence: {confidence}",
    "playerDetail.stats.organizationType": "Development organization",
    "playerDetail.stats.parentOrganization": "Parent club",
    "playerDetail.stats.educationPartner": "Education partner",
    "playerDetail.pathway.context": "Competition context",
    "pathways.hero.eyebrow": "Youth Development Systems",
    "pathways.hero.title": "Youth systems and programmes",
    "pathways.hero.text": "Compare school teams, club academies, national talent identification, academy certification and professional bridges across different countries.",
    "pathways.meta.eyebrow": "Coverage",
    "pathways.meta.coverage": "{countries} countries · {count} system nodes",
    "pathways.meta.checked": "System checked through {date}",
    "pathways.tabs.aria": "Country switch",
    "pathways.tabs.china": "China",
    "pathways.tabs.japan": "Japan",
    "pathways.tabs.korea": "South Korea",
    "pathways.tabs.norway": "Norway",
    "pathways.tabs.denmark": "Denmark",
    "pathways.tabs.sweden": "Sweden",
    "pathways.structure.eyebrow": "Competition Map",
    "pathways.structure.title": "Development programmes, competitions and professional bridges",
    "pathways.sources.eyebrow": "Official Sources",
    "pathways.sources.title": "Official sources and check dates",
    "pathways.registration": "Pathway entry: {value}",
    "pathways.organizationTypes": "Eligible organizations: {value}",
    "pathways.snapshot": "{season} snapshot: {note}",
    "pathways.viewPlayers": "View site samples ({count})",
    "pathways.noPlayers": "No linked samples yet",
    "pathways.sourceChecked": "Last checked: {date}",
    "pathways.spainLink": "Open the Spain league and U19 briefing",
    "spain.hero.eyebrow": "Spain League System",
    "spain.hero.title": "Spain's leagues and youth development design",
    "spain.hero.text": "Explore the opportunities and costs of a three-cohort Juvenil window, youth promotion and senior B/C teams, then compare Germany, England, France and Japan's school pathways. League pyramids and Chinese player samples remain alongside the analysis, with rules and actual appearances kept distinct.",
    "spain.hero.design": "Explore development mechanisms",
    "spain.hero.comparison": "Compare five systems",
    "spain.hero.players": "View player placements",
    "spain.hero.back": "Back to youth systems",
    "spain.meta.eyebrow": "Sample",
    "spain.meta.coverage": "{layers} layers · {players} players · {placements} placements",
    "spain.meta.checked": "Checked through {date}",
    "spain.contract.eyebrow": "Contracts",
    "spain.contract.title": "Professional contracts, academy records and playing licences",
    "spain.design.eyebrow": "Development Design",
    "spain.design.title": "Turning three eligible seasons into room to develop",
    "spain.design.checked": "Rules checked: {date}",
    "spain.design.rule": "Verified rule",
    "spain.design.benefit": "Potential development benefit (analysis)",
    "spain.design.risk": "Costs and limits (analysis)",
    "spain.design.citations": "Rule sources",
    "spain.design.sourceLink": "Source {number}: {label}",
    "spain.design.sources": "Rule sources, seasons and verification limits",
    "spain.design.unavailable": "Development design data could not be loaded. Refresh the page to retry.",
    "spain.comparison.eyebrow": "Five Systems",
    "spain.comparison.title": "Four European systems and Japan: when to introduce pressure",
    "spain.comparison.formatsTitle": "Childhood: team sizes, standings and ability groups",
    "spain.comparison.pathwaysTitle": "Youth to senior: age windows, reserves and trade-offs",
    "spain.comparison.country": "Association",
    "spain.comparison.formats": "Team sizes and the full-pitch transition",
    "spain.comparison.competition": "Standings, grouping and promotion",
    "spain.comparison.youth": "Youth age bands and eligibility",
    "spain.comparison.reserves": "Senior transition and reserve teams",
    "spain.comparison.tradeoff": "Development trade-off (analysis)",
    "spain.japan.link": "Japan: connecting school and professional football",
    "spain.japan.title": "Japan: a school pathway, not a lower professional division",
    "spain.japan.boundary": "Registration category is not league tier (rules)",
    "spain.japan.shared_competitions": "Shared leagues and separate competitions (rules)",
    "spain.japan.bridges": "Player access and cup crossover (rules)",
    "spain.japan.assessment": "What makes the club pathway substantial (analysis)",
    "spain.japan.cohort_example": "Who earns access, who benefits (rule and analysis)",
    "spain.pyramid.eyebrow": "Pyramids",
    "spain.pyramid.title": "League pyramids and samples",
    "spain.pyramid.note": "Jump from a layer to the table below. A La Liga club name is not a La Liga appearance.",
    "spain.pyramid.tier": "Tier {tier}",
    "spain.pyramid.count": "{count} samples",
    "spain.worldCup.eyebrow": "U17 World Cup",
    "spain.worldCup.title": "Spain-registered China U17 players and the World Cup",
    "spain.worldCup.checked": "(checked {date})",
    "spain.worldCup.club": "Team in Spain",
    "spain.worldCup.afc": "AFC U17 Asian Cup 2026 finals list",
    "spain.worldCup.camp": "World Cup camp list (25)",
    "spain.worldCup.note": "Note",
    "spain.worldCup.selected": "Selected",
    "spain.worldCup.notSelected": "Not selected",
    "spain.worldCup.topicLink": "Open the U17 World Cup page: fixtures, China's list and the Asian squads",
    "spain.u19.eyebrow": "Honour league + second tier",
    "spain.u19.title": "Chinese players in Spanish U19 football",
    "spain.u19.layer": "Layer",
    "spain.u19.player": "Player",
    "spain.u19.age": "Age",
    "spain.u19.club": "Club",
    "spain.u19.season": "Season",
    "spain.u19.appearances": "Appearances",
    "spain.u19.goals": "Goals",
    "spain.census.eyebrow": "Compilation",
    "spain.census.title": "24-name honour-league sheet",
    "spain.census.player": "Player",
    "spain.census.pathway": "Pathway",
    "spain.census.club": "Debut club",
    "spain.census.debut": "Debut",
    "spain.census.apps": "Sheet appearances",
    "spain.census.goals": "Sheet goals",
    "spain.census.status": "Sheet status",
    "spain.census.check": "Check",
    "spain.players.eyebrow": "Placements",
    "spain.players.title": "Which players reached these layers",
    "spain.players.meta": "Showing {count} placements",
    "spain.players.filter": "Pyramid",
    "spain.players.filterAll": "All layers",
    "spain.players.empty": "No placements match this filter.",
    "spain.table.player": "Player",
    "spain.table.layer": "Layer",
    "spain.table.club": "Club",
    "spain.table.season": "Season",
    "spain.table.contract": "Contract",
    "spain.table.status": "Appearance status",
    "spain.table.note": "Note",
    "spain.status.appeared": "Competitive appearance",
    "spain.status.registered-no-appearance": "Registered/signed, appearance pending",
    "spain.status.contract-only": "Contract only, no appearance at this layer",
    "spain.status.observation": "Public squad observation",
    "spain.sources.eyebrow": "Sources",
    "spain.sources.title": "Sources and check dates",
    "dataCenter.hero.eyebrow": "Data Quality & Comparison",
    "dataCenter.hero.title": "Data quality and comparison centre",
    "dataCenter.hero.text": "Review coverage quality, national pathways, programmes and coaches under one consistent scope.",
    "dataCenter.sampleNotice": "Statistics describe repository research samples, not official complete totals.",
    "dataCenter.meta.eyebrow": "Build Metadata",
    "dataCenter.meta.generated": "Data generated: {date}",
    "dataCenter.meta.commit": "Build commit: {value}",
    "dataCenter.meta.unstamped": "Local build (commit not stamped)",
    "dataCenter.meta.deployed": "Deployed build",
    "dataCenter.meta.unavailable": "Metadata is unavailable; directories remain browsable from the current aggregate.",
    "dataCenter.tabs.aria": "Data centre views",
    "dataCenter.tabs.quality": "Coverage quality",
    "dataCenter.tabs.countries": "Country comparison",
    "dataCenter.tabs.projects": "Programmes",
    "dataCenter.tabs.coaches": "Coaches",
    "dataCenter.tabs.photos": "Photo credits",
    "dataCenter.photos.eyebrow": "Photo Credits",
    "dataCenter.photos.title": "Player photo sources and licences",
    "dataCenter.photos.summary": "{count} player photos cover {records} site records (checked {date}). Only Wikimedia Commons images under CC BY, CC BY-SA, CC0 or public-domain terms are used; players without a free photo show an initials placeholder.",
    "dataCenter.photos.flags": "Flag icons come from flag-icons (MIT licence, © Panayiotis Lipiridis).",
    "dataCenter.photos.player": "Player",
    "dataCenter.photos.author": "Author",
    "dataCenter.photos.license": "Licence",
    "dataCenter.photos.file": "Commons file",
    "dataCenter.photos.empty": "No player photos are registered yet.",
    "dataCenter.quality.eyebrow": "Coverage Quality",
    "dataCenter.quality.title": "Dataset coverage and missing fields",
    "dataCenter.quality.empty": "No quality metadata is available.",
    "dataCenter.quality.loadError": "Quality metadata failed to load; the other directories remain available.",
    "dataCenter.quality.datasets": "Datasets",
    "dataCenter.quality.records": "Records",
    "dataCenter.quality.stale": "Stale",
    "dataCenter.quality.review": "Needs review",
    "dataCenter.quality.checked": "Checked range: {oldest} — {newest}",
    "dataCenter.quality.sourceTier": "Best-source tier distribution",
    "dataCenter.quality.missing": "Missing recommended fields",
    "dataCenter.quality.noMissing": "No missing recommended field detected",
    "dataCenter.countries.eyebrow": "Pathway Comparison",
    "dataCenter.countries.title": "Six-country pathway matrix",
    "dataCenter.countries.note": "Only systems stored under the same repository structure are compared; this is not a ranking of national development strength.",
    "dataCenter.countries.empty": "No national pathway data is available.",
    "dataCenter.countries.loadError": "National pathway data failed to load.",
    "dataCenter.countries.country": "Country",
    "dataCenter.countries.nodes": "System nodes",
    "dataCenter.countries.categories": "Entry routes",
    "dataCenter.countries.ages": "Age bands",
    "dataCenter.countries.organizations": "Organizations",
    "dataCenter.countries.types": "Programme types",
    "dataCenter.countries.sources": "Official sources",
    "dataCenter.honours.eyebrow": "Tournament Honours",
    "dataCenter.honours.title": "1985–2025 U20 honours tables",
    "dataCenter.honours.note": "FIFA and AFC are counted separately and only completed editions are included; historical team labels are preserved.",
    "dataCenter.honours.empty": "No completed U20 tournaments match the current scope.",
    "dataCenter.honours.loadError": "U20 tournament archive data failed to load.",
    "dataCenter.honours.editions": "{count} completed editions",
    "dataCenter.honours.team": "Team",
    "dataCenter.honours.titles": "Titles",
    "dataCenter.honours.runners": "Runners-up",
    "dataCenter.honours.finals": "Finals",
    "dataCenter.projects.eyebrow": "Programme Directory",
    "dataCenter.projects.title": "Youth programme directory",
    "dataCenter.projects.searchPlaceholder": "Name, country or programme type",
    "dataCenter.projects.empty": "No youth programme matches the current filters.",
    "dataCenter.projects.loadError": "Youth programme data failed to load.",
    "dataCenter.coaches.eyebrow": "Coach Directory",
    "dataCenter.coaches.title": "Coach directory",
    "dataCenter.coaches.searchPlaceholder": "Name, organization or role",
    "dataCenter.coaches.empty": "No coach record matches the current filters.",
    "dataCenter.coaches.loadError": "Coach data failed to load.",
    "dataCenter.filters.search": "Search",
    "dataCenter.filters.country": "Country / nationality",
    "dataCenter.filters.category": "Category",
    "dataCenter.filters.status": "Quality status",
    "dataCenter.filters.all": "All",
    "dataCenter.results": "Showing {count} / {total}",
    "dataCenter.card.checked": "Checked: {date}",
    "dataCenter.card.sources": "{count} sources · tier {tier}",
    "dataCenter.card.missing": "Missing: {fields}",
    "dataCenter.card.open": "Open source or details",
    "dataCenter.card.coachRecord": "{team}: {matches} matches ({wins}W {draws}D {losses}L)",
    "dataCenter.card.recordAudit": "Match-level record audit: {complete}/{total}",
    "dossier.breadcrumb.home": "Home",
    "dossier.breadcrumb.detail": "Academy dossier",
    "dossier.hero.eyebrow": "Academy Dossier",
    "dossier.hero.lastReviewed": "Checked through {date}",
    "dossier.notFound.title": "Dossier not found",
    "dossier.notFound.text": "This dossier does not exist or is not yet available on the public site.",
    "dossier.stats.founded": "Base opened",
    "dossier.stats.generations": "Generations",
    "dossier.stats.players": "Representative players",
    "dossier.stats.currentFocus": "Current squads",
    "dossier.model.eyebrow": "Development Model",
    "dossier.model.title": "Development model and scope",
    "dossier.timeline.eyebrow": "Timeline",
    "dossier.timeline.title": "Base timeline",
    "dossier.metrics.eyebrow": "Tournament archive",
    "dossier.metrics.title": "Tournament editions",
    "dossier.metrics.source": "Open edition source",
    "dossier.metrics.edition": "Edition {edition} ({year})",
    "dossier.metrics.completed": "Completed",
    "dossier.metrics.ongoing": "Ongoing",
    "dossier.metrics.snapshot": "Opening-day snapshot as of {date}; final results will be added after August 1.",
    "dossier.metrics.coverage.complete": "Complete coverage",
    "dossier.metrics.coverage.partial": "Partial public coverage",
    "dossier.metrics.coverage.unavailable": "Public data unavailable",
    "dossier.metrics.regionalScale": "Regional scale",
    "dossier.metrics.finalsScale": "Finals scale",
    "dossier.metrics.teams": "{count} teams",
    "dossier.metrics.players": "{count} players",
    "dossier.metrics.regions": "{count} regions",
    "dossier.metrics.format": "Format and venues",
    "dossier.metrics.podium": "Top four and final",
    "dossier.metrics.awards": "Individual awards",
    "dossier.metrics.noAwards": "No reliable public individual-award record.",
    "dossier.metrics.scorers": "Scorers (publicly verified subset)",
    "dossier.metrics.noScorers": "No stable public scorer-table row is available.",
    "dossier.metrics.scorerRank": "Rank",
    "dossier.metrics.scorerPlayer": "Player",
    "dossier.metrics.scorerTeam": "Team",
    "dossier.metrics.scorerGoals": "Goals",
    "dossier.metrics.scorerEvidence": "Evidence",
    "dossier.metrics.sharedRank": "Tied",
    "dossier.metrics.participation": "Participation and city activities",
    "dossier.metrics.organization": "Organization and title sponsor",
    "dossier.metrics.audience": "Audience and reach",
    "dossier.metrics.sources": "Edition sources",
    "dossier.metrics.confidence": "Evidence boundary",
    "dossier.clubDevelopment.eyebrow": "Club pathway",
    "dossier.clubDevelopment.title": "Academy ladder and season usage",
    "dossier.clubDevelopment.ladder": "Development ladder",
    "dossier.clubDevelopment.u21Team": "Youth-team competition",
    "dossier.clubDevelopment.u21Players": "Youth-team player stats",
    "dossier.clubDevelopment.firstTeam": "U21-eligible first-team usage",
    "dossier.clubDevelopment.promotions": "Signed / promoted (not appearances)",
    "dossier.clubDevelopment.cutoff": "U21 birth-date cutoff: {date}",
    "dossier.clubDevelopment.asOf": "Data as of {date}",
    "dossier.clubDevelopment.player": "Player",
    "dossier.clubDevelopment.competition": "Competition",
    "dossier.clubDevelopment.appearances": "Apps",
    "dossier.clubDevelopment.starts": "Starts",
    "dossier.clubDevelopment.minutes": "Minutes",
    "dossier.clubDevelopment.goals": "Goals",
    "dossier.clubDevelopment.record": "Rank / record",
    "dossier.clubDevelopment.noRows": "No stable player-level statistics are publicly verifiable.",
    "dossier.generations.eyebrow": "Generations",
    "dossier.generations.title": "Representative players and current status",
    "dossier.generations.players": "{count} representative players",
    "dossier.generations.counts": "Reported {reported} · listed {listed} · verified {verified} · review {review}",
    "dossier.generations.relationship": "Member type: {value}",
    "dossier.generations.empty": "No stable public player list is available for this generation yet.",
    "dossier.program.coach": "Head coach: {value}",
    "dossier.program.ageGroups": "Age groups: {value}",
    "dossier.player.asOf": "As of {date}",
    "dossier.player.source": "Status source",
    "dossier.player.profile": "Site player profile",
    "dossier.player.projectProfile": "Project player profile",
    "dossier.project.open": "Open dossier",
    "dossier.externalProfiles.eyebrow": "Public Profile Index",
    "dossier.externalProfiles.title": "China Football Boys profile directory",
    "dossier.externalProfiles.note": "This directory indexes pages from a secondary public profile site; it does not replace association, club or competition registration evidence.",
    "dossier.externalProfiles.all": "All",
    "dossier.externalProfiles.pending": "Year pending",
    "dossier.externalProfiles.meta": "Showing {count} / {total}",
    "dossier.externalProfiles.linked": "Linked to main player database",
    "dossier.externalProfiles.open": "Open profile",
    "dossierPlayer.breadcrumb.dossier": "Dossier",
    "dossierPlayer.breadcrumb.detail": "Project player",
    "dossierPlayer.hero.eyebrow": "Project Player Profile",
    "dossierPlayer.hero.sourceBoundary": "Secondary profile index · primary sources pending",
    "dossierPlayer.hero.mainProfile": "Open full player profile",
    "dossierPlayer.hero.back": "Back to dossier",
    "dossierPlayer.notFound.title": "Project player not found",
    "dossierPlayer.notFound.text": "This person does not exist, the dossier parameter is invalid, or the profile is not published.",
    "dossierPlayer.stats.birthYear": "Public birth year",
    "dossierPlayer.stats.squad": "Listed cohort",
    "dossierPlayer.stats.position": "Public position",
    "dossierPlayer.stats.checked": "Checked",
    "dossierPlayer.experience.eyebrow": "Public Profile",
    "dossierPlayer.experience.title": "Public summary and representative experience",
    "dossierPlayer.experience.label": "Secondary-site claim",
    "dossierPlayer.experience.boundary": "The following is a concise summary of a secondary profile page. It remains a research lead until its primary sources are checked.",
    "dossierPlayer.status.eyebrow": "Site Record",
    "dossierPlayer.status.title": "Current site record",
    "dossierPlayer.status.organization": "Current organization",
    "dossierPlayer.status.category": "Status",
    "dossierPlayer.status.asOf": "Checked",
    "dossierPlayer.status.confidence": "Confidence",
    "dossierPlayer.status.note": "Boundary note",
    "dossierPlayer.relationships.eyebrow": "Roster Context",
    "dossierPlayer.relationships.title": "Dossier roster relationships",
    "dossierPlayer.relationships.empty": "This person currently appears only in the external profile index and not in a verified site roster view.",
    "dossierPlayer.relationships.type": "Relationship: {value}",
    "dossierPlayer.relationships.verification": "Roster verification: {value}",
    "dossierPlayer.evidence.eyebrow": "Evidence Boundary",
    "dossierPlayer.evidence.title": "Sources and verification boundary",
    "dossierPlayer.evidence.external": "China Football Boys profile page",
    "dossierPlayer.evidence.externalType": "Secondary public profile index",
    "dossierPlayer.evidence.verification": "Site usage boundary",
    "dossierPlayer.evidence.conflict": "Field conflict: {field}",
    "dossier.boundaries.eyebrow": "Boundaries",
    "dossier.boundaries.title": "Scope and caveats",
    "dossier.questions.eyebrow": "Follow-up",
    "dossier.questions.title": "Open questions",
    "dossier.sources.eyebrow": "Sources",
    "dossier.sources.title": "Sources and check date",
    "dossier.sources.primary": "Primary source",
    "dossier.sources.supporting": "Supporting source",
    "dossier.sources.checked": "Dossier checked through {date}",
    "stories.hero.eyebrow": "Football Stories",
    "stories.hero.title": "Football stories",
    "stories.hero.text": "Place playing careers, coaching practice, school traditions, structural issues and public exchanges on a sourced timeline with clear factual boundaries.",
    "stories.coverage.eyebrow": "Coverage",
    "stories.coverage.value": "{count} stories",
    "stories.coverage.checked": "Checked through {date}",
    "stories.list.eyebrow": "Profiles, Institutions & Issues",
    "stories.list.title": "People, institutions and issue stories",
    "stories.card.kind.person": "Person",
    "stories.card.kind.institution": "Institution",
    "stories.card.kind.issue": "Issue",
    "stories.card.timeline": "{count} timeline entries",
    "stories.card.open": "Open full story",
    "stories.breadcrumb.list": "Football stories",
    "stories.breadcrumb.detail": "Story detail",
    "stories.identity.eyebrow": "Identity",
    "stories.identity.title": "Identity and scope",
    "stories.timeline.eyebrow": "Timeline",
    "stories.timeline.title": "Event timeline",
    "stories.context.eyebrow": "Context",
    "stories.context.title": "Facts and context",
    "stories.disputes.eyebrow": "Public Exchange",
    "stories.disputes.title": "Public dispute timeline",
    "stories.disputes.note": "The entries distinguish attributed claims, responses and editorial boundaries; inclusion does not establish an allegation as fact.",
    "stories.disputes.claimStatus": "Claim status: {value}",
    "stories.disputes.responseStatus": "Response status: {value}",
    "stories.disputes.editorial": "Editorial boundary",
    "stories.sources.eyebrow": "Sources",
    "stories.sources.title": "Sources and verification",
    "stories.sources.checked": "Checked: {date}",
    "stories.related.coach": "Coach",
    "stories.related.dossier": "Dossier",
    "stories.related.dossier-person": "Dossier person",
    "stories.related.overseas-record": "Overseas record",
    "stories.related.story": "Related story",
    "stories.notFound.title": "Story not found",
    "stories.notFound.text": "This story does not exist or is not public.",
    "stories.link.open": "Open story",
    "disputes.hero.eyebrow": "Youth Training Disputes",
    "disputes.hero.title": "Youth training dispute cases",
    "disputes.hero.text": "Compare ages, claimed amounts, CFA positions and outcomes in Chinese youth training-agreement disputes. Liquidated damages sit with players or parents; training compensation is paid by the new club.",
    "disputes.coverage.eyebrow": "Coverage",
    "disputes.coverage.value": "{count} public cases",
    "disputes.coverage.checked": "Checked through {date}",
    "disputes.rules.eyebrow": "CFA Rules",
    "disputes.rules.title": "How CFA rules changed",
    "disputes.rules.source": "Rule sources",
    "disputes.cases.eyebrow": "Case File",
    "disputes.cases.title": "Publicly checkable cases",
    "disputes.table.case": "Case",
    "disputes.table.age": "Age",
    "disputes.table.amount": "Claimed amount",
    "disputes.table.cfa": "CFA position",
    "disputes.table.outcome": "Outcome",
    "disputes.detail.eyebrow": "Case Notes",
    "disputes.detail.title": "Notes and sources",
    "disputes.field.age": "Age",
    "disputes.field.amount": "Claimed amount",
    "disputes.field.cfa": "CFA position",
    "disputes.field.outcome": "Outcome",
    "disputes.status.pending": "Pending",
    "disputes.status.settled": "Settled",
    "disputes.status.withdrawn": "Withdrawn",
    "disputes.status.judged": "Judged",
    "disputes.status.contrast": "Contrast",
    "disputes.status.blocked": "Blocked",
    "disputes.status.unresolved": "Unpublished outcome",
    "disputes.confidence": "Evidence: {value}",
    "disputes.excluded.eyebrow": "Excluded",
    "disputes.excluded.title": "Explicitly excluded",
    "tournamentDetail.breadcrumb.list": "Tournaments",
    "tournamentDetail.breadcrumb.detail": "Tournament detail",
    "tournamentDetail.hero.eyebrow": "Tournament File",
    "tournamentDetail.result.eyebrow": "Result",
    "tournamentDetail.notFound.title": "Tournament not found",
    "tournamentDetail.notFound.text": "The tournament id in this URL does not exist, or the tournament has not been added to the dataset yet.",
    "tournamentDetail.notFound.back": "Back to tournaments",
    "tournamentDetail.stats.result": "Result",
    "tournamentDetail.stats.confederation": "Confederation",
    "tournamentDetail.stats.level": "Level",
    "tournamentDetail.stats.dateRange": "Date range",
    "tournamentDetail.stats.host": "Host",
    "tournamentDetail.stats.status": "Status",
    "tournamentDetail.stats.chinaStage": "China stage",
    "tournamentDetail.context.eyebrow": "Context",
    "tournamentDetail.context.title": "Tournament context and current desk scope",
    "tournamentDetail.context.headline": "Current headline",
    "tournamentDetail.context.focusTeams": "Focus teams",
    "tournamentDetail.context.empty": "Only the base archive record is available for this tournament so far.",
    "tournamentDetail.broadcast.eyebrow": "Broadcast",
    "tournamentDetail.broadcast.title": "Broadcast plan",
    "tournamentDetail.broadcast.status.complete": "Official plan verified",
    "tournamentDetail.broadcast.status.partial": "Partially verified",
    "tournamentDetail.broadcast.status.unavailable": "Broadcast details unavailable",
    "tournamentDetail.broadcast.kickoff": "Kickoff: {date} {time} ({timezone})",
    "tournamentDetail.broadcast.venue": "Venue: {venue}",
    "tournamentDetail.broadcast.stage": "Stage: {stage}",
    "tournamentDetail.broadcast.platforms": "Broadcast platforms",
    "tournamentDetail.broadcast.checked": "Last checked: {date}",
    "tournamentDetail.broadcast.source": "View the official China National Team announcement",
    "tournamentDetail.broadcast.poster": "View the official broadcast poster",
    "tournamentDetail.ticketing.eyebrow": "Tickets",
    "tournamentDetail.ticketing.title": "Attend in person",
    "tournamentDetail.ticketing.status.announced": "Ticketing announced",
    "tournamentDetail.ticketing.status.on-sale": "Pre-sales open",
    "tournamentDetail.ticketing.status.closed": "Ticket sales closed",
    "tournamentDetail.ticketing.status.unavailable": "Ticketing unavailable",
    "tournamentDetail.ticketing.prices": "Men's ticket tiers: {prices}",
    "tournamentDetail.ticketing.package": "{people}-person package: {discount}% off",
    "tournamentDetail.ticketing.channels": "Sales channels",
    "tournamentDetail.ticketing.checked": "Ticketing checked: {date}",
    "tournamentDetail.ticketing.source": "View the official Shanghai ticketing guide",
    "tournamentDetail.field.eyebrow": "Teams & Draw",
    "tournamentDetail.field.title": "Qualification and groups",
    "tournamentDetail.field.meta": "{count} finals teams recorded · Last checked {date}",
    "tournamentDetail.field.participants": "Finals teams",
    "tournamentDetail.field.participantsComplete": "Complete participant list",
    "tournamentDetail.field.participantsPartial": "Currently confirmed / host snapshot",
    "tournamentDetail.field.participantsCancelled": "Qualification snapshot when cancelled",
    "tournamentDetail.field.entry.host": "Host",
    "tournamentDetail.field.entry.qualified": "Qualified",
    "tournamentDetail.field.entry.participant": "Participant",
    "tournamentDetail.field.finalDraw": "Finals groups",
    "tournamentDetail.field.drawPending": "The finals draw has not taken place",
    "tournamentDetail.field.drawCancelled": "Tournament cancelled; groups shown were announced before cancellation",
    "tournamentDetail.field.qualificationSnapshot": "Qualified teams by confederation",
    "tournamentDetail.field.qualificationProgress": "{qualified}/{total} confirmed · {remaining} places remaining · Checked {date}",
    "tournamentDetail.field.qualifiers": "Qualifying groups",
    "tournamentDetail.field.phase.qualification": "Qualification Phase",
    "tournamentDetail.field.phase.development": "Development Phase",
    "tournamentDetail.field.phaseDates": "{start} to {end}",
    "tournamentDetail.field.groupHost": "Group host: {host}",
    "tournamentDetail.field.group.finalRound": "Final round",
    "tournamentDetail.field.group.group": "Group {name}",
    "tournamentDetail.history.eyebrow": "History",
    "tournamentDetail.history.title": "China, Japan and Korea Republic by edition",
    "tournamentDetail.history.empty": "No East Asia edition history is attached to this tournament yet.",
    "tournamentDetail.history.appearances": "{count} finals appearances",
    "tournamentDetail.history.bestFinish": "Best: {stage}",
    "tournamentDetail.history.bestYears": "Best editions: {years}",
    "tournamentDetail.history.table.edition": "Edition",
    "tournamentDetail.history.table.host": "Host",
    "tournamentDetail.history.table.china": "China PR",
    "tournamentDetail.history.table.japan": "Japan",
    "tournamentDetail.history.table.korea": "Korea Republic",
    "tournamentDetail.watch.eyebrow": "Watchlist",
    "tournamentDetail.watch.title": "Regional young-player watch",
    "tournamentDetail.watch.empty": "No regional watchlist has been attached to this tournament yet.",
    "tournamentDetail.watch.sampleCount": "{count} players in the {label} pool",
    "tournamentDetail.watch.overseasCount": "{count} currently abroad",
    "tournamentDetail.watch.allPlayers": "Full pool",
    "tournamentDetail.watch.overseasPlayers": "Overseas players",
    "tournamentDetail.watch.noOverseas": "No current overseas player is left in this archived pool.",
    "tournamentDetail.squad.eyebrow": "Squad List",
    "tournamentDetail.squad.title": "China full squad",
    "tournamentDetail.squad.empty": "No China full-squad record has been added for this tournament yet.",
    "tournamentDetail.squad.latestLabel": "Latest public roster",
    "tournamentDetail.squad.latestNote":
      "Compiled from the latest public roster graphic; this view tracks the current China U17 pool and does not replace the 2026 AFC U17 finals squad list.",
    "tournamentDetail.squad.headCoach": "Head coach: {name}",
    "tournamentDetail.squad.staff": "Coaching and support staff",
    "tournamentDetail.squad.finalsToggle": "View the 2026 AFC U17 finals squad list",
    "tournamentDetail.matches.eyebrow": "China Matches",
    "tournamentDetail.matches.title": "China match detail",
    "tournamentDetail.keyPlayers.eyebrow": "Key Players",
    "tournamentDetail.keyPlayers.title": "China key players",
    "tournamentDetail.keyPlayers.empty": "No China key-player summary has been recorded for this tournament yet.",
    "tournamentDetail.keyPlayers.statLine": "{goals} goals · {assists} assists",
    "tournamentDetail.sources.eyebrow": "Sources",
    "tournamentDetail.sources.title": "Tournament source links",
    "tournamentDetail.fixtures.scheduled": "Scheduled",
    "tournamentDetail.fixtures.vs": "vs {opponent}",
    "tournamentDetail.fixtures.local": "local {time}",
    "tournamentDetail.fixtures.beijing": "Beijing {date} {time}",
    "tournamentDetail.teams.eyebrow": "Teams",
    "tournamentDetail.teams.title": "Asian teams and China's group opponents",
    "tournamentDetail.teams.scope": "Squads follow each federation's announcement or a reliable report; players with a profile link to it.",
    "tournamentDetail.teams.role.china": "China PR",
    "tournamentDetail.teams.role.asia": "Other Asian teams",
    "tournamentDetail.teams.role.group-opponent": "China's group opponents",
    "tournamentDetail.teams.status.announced-21": "21 announced",
    "tournamentDetail.teams.status.camp-list": "Camp list",
    "tournamentDetail.teams.status.afc-base": "AFC finals list (World Cup 21 pending)",
    "tournamentDetail.teams.status.not-captured": "Squad pending",
    "tournamentDetail.teams.listed": "{count} listed",
    "tournamentDetail.teams.announced": "Announced {date}",
    "tournamentDetail.teams.qualification": "Route: {text}",
    "tournamentDetail.teams.fixtures": "Known fixtures",
    "tournamentDetail.teams.noFixtures": "Fixtures to be added.",
    "playerDetail.notFound.title": "Player not found",
    "playerDetail.notFound.text": "The player id in this URL does not exist, or the sample has not entered the dataset yet.",
    "playerDetail.notFound.back": "Back to players",
    "playerDetail.marketValue.eyebrow": "Market Value",
    "playerDetail.marketValue.title": "Transfermarkt values",
    "playerDetail.marketValue.withLink": "Transfermarkt linked",
    "playerDetail.marketValue.withoutLink": "No stable market value source yet",
    "playerDetail.marketValue.note": "Values follow Transfermarkt. The player page separates current and peak value, and the list page shows rankings for both.",
    "playerDetail.marketHistory.eyebrow": "Market Value History",
    "playerDetail.marketHistory.title": "Market value history",
    "playerDetail.marketHistory.source": "Source: {provider}",
    "playerDetail.marketHistory.updated": "Last checked: {date}",
    "playerDetail.marketHistory.manualUpdate": "Market value manually updated from a user-provided screenshot; not independently verified.",
    "playerDetail.marketHistory.empty": "Public sources were checked, but no market-value history is available yet.",
    "playerDetail.marketHistory.date": "Date",
    "playerDetail.marketHistory.value": "Value",
    "playerDetail.marketHistory.providerNote": "Providers use different valuation methods; alternatives are excluded from Transfermarkt rankings.",
    "playerDetail.hero.summary": "{country} · born {birthYear} · {position}. Currently with {club}.",
    "playerDetail.actions.links": "View external sources",
    "playerDetail.actions.competition": "View competition log",
    "playerDetail.status.eyebrow": "Data Status",
    "playerDetail.status.title": "Data status",
    "playerDetail.status.currentTeam": "Current team",
    "playerDetail.status.registrationSnapshot": "Tournament registration",
    "playerDetail.status.transfermarkt": "Transfermarkt",
    "playerDetail.status.transfermarktLinked": "Linked",
    "playerDetail.status.transfermarktRosterOnly": "Roster or team page only",
    "playerDetail.status.transfermarktMissing": "Missing",
    "playerDetail.status.marketValueCurrent": "Current value",
    "playerDetail.status.marketValuePeak": "Peak value",
    "playerDetail.status.marketValueUnavailable": "No listed value",
    "playerDetail.status.marketValueMissing": "No stable source",
    "playerDetail.status.externalLinks": "External links",
    "playerDetail.status.recentContributions": "Recent contributions",
    "playerDetail.status.verification": "Confidence",
    "playerDetail.status.lastChecked": "Last checked: {date}",
    "playerDetail.profile.eyebrow": "Profile",
    "playerDetail.profile.title": "Basic profile",
    "playerDetail.affiliation.eyebrow": "Affiliation",
    "playerDetail.affiliation.title": "Current affiliation",
    "playerDetail.stats.nameZh": "Chinese name",
    "playerDetail.stats.nameNative": "Native name",
    "playerDetail.stats.nameEn": "English name",
    "playerDetail.stats.birthYear": "Birth year",
    "playerDetail.stats.country": "Country",
    "playerDetail.stats.position": "Position",
    "playerDetail.stats.tags": "Core tags",
    "playerDetail.stats.currentTeam": "Current team",
    "playerDetail.stats.registrationSnapshot": "Tournament registration",
    "playerDetail.stats.parentClub": "Club",
    "playerDetail.stats.currentSquad": "Squad",
    "playerDetail.stats.currentLeague": "Competition system",
    "playerDetail.stats.transfermarktStatus": "Transfermarkt status",
    "playerDetail.stats.marketValueCurrent": "Current value",
    "playerDetail.stats.marketValuePeak": "Peak value",
    "playerDetail.stats.marketValueCurrentDate": "Current value updated",
    "playerDetail.stats.marketValuePeakDate": "Peak date",
    "playerDetail.nameMeta.zh": "Chinese: {value}",
    "playerDetail.nameMeta.native": "Native: {value}",
    "playerDetail.nameMeta.en": "English: {value}",
    "playerDetail.pathway.countryPending": "Country TBD",
    "playerDetail.pathway.youthSetup": "Youth setup",
    "playerDetail.pathway.youthTeam": "Youth team",
    "playerDetail.pathway.empty": "No usable pathway has been added for this sample yet.",
    "playerDetail.participation.empty": "No tournament participation record has been added for this sample yet.",
    "playerDetail.participation.statLine": "{appearances} apps · {goals} goals · {minutes} mins",
    "playerDetail.participation.statsPending": "Detailed appearance data pending",
    "playerDetail.participation.scope": "Scope: {level} · through {date}",
    "playerDetail.participation.sourceChecked": "Sources checked: {date}",
    "playerDetail.participation.partial": "Partial statistics",
    "playerDetail.verification.lastChecked": "Last checked: {date}",
    "playerDetail.verification.noNote": "No additional note",
    "playerDetail.recent.empty": "No structured match contribution has been matched to this player yet.",
    "playerDetail.links.empty": "No external links for this sample yet.",
    "tournaments.hero.eyebrow": "Tournament Directory",
    "tournaments.hero.title": "Tournament directory",
    "tournaments.hero.text": "This archive covers every men's U-20 World Cup and AFC U20 Asian Cup cycle since 1985, alongside the existing Asian Cup, World Cup, and U-17 records.",
    "tournaments.filter.eyebrow": "Filter",
    "tournaments.focus.eyebrow": "Focus Pool",
    "tournaments.focus.title": "Focus tournaments",
    "tournaments.archive.eyebrow": "Archive",
    "tournaments.archive.title": "Tournament archive",
    "tournaments.empty": "No tournaments match the current tab.",
    "tournaments.tabs.all": "All",
    "tournaments.meta.count": "{count} tournaments in this filter",
    "tournaments.archive.completedResult": "{champion} champions / {runnerUp} runners-up",
    "tournaments.archive.ongoingResult": "Ongoing / result pending",
    "tournaments.archive.upcomingResult": "Upcoming / result pending",
    "tournaments.archive.cancelledResult": "Tournament cancelled / no champion",
    "tournaments.archive.fieldSummary": "{count} finals teams · {draw}",
    "tournaments.archive.drawComplete": "draw confirmed",
    "tournaments.archive.drawPending": "draw pending",
    "tournaments.archive.drawCancelled": "pre-cancellation draw snapshot",
    "tournaments.archive.matchLabel": "China vs {opponent} {score} ({result})",
    "tournaments.archive.noContrib": "No recorded goal or assist event for this match yet.",
    "tournaments.archive.noChinaMatches": "No China match has been recorded for this tournament, or China did not qualify.",
    "tournaments.archive.chinaSummary": "China summary: {summary}",
    "tournaments.archive.chinaStage": "China stage: {stage}",
    "tournaments.archive.matchStatsTitle": "Match stats",
    "tournaments.archive.lineupToggle": "China lineup{formation}",
    "tournaments.archive.lineupTitle": "China starting XI{formation}",
    "tournaments.archive.benchTitle": "China bench",
    "tournaments.archive.substituteMinute": "on {minute}'",
    "tournaments.archive.substituteUnused": "unused",
    "tournaments.card.open": "View tournament",
    "tournaments.youthLeague.eyebrow": "Special Topic",
    "tournaments.youthLeague.title": "UEFA Youth League",
    "tournaments.youthLeague.text": "Explore qualification, formats, quarter-finals onward and verified CJK players across the latest three completed seasons.",
    "tournaments.youthLeague.open": "Open topic",
    "youthLeague.hero.eyebrow": "UEFA Youth League",
    "youthLeague.hero.title": "UEFA Youth League",
    "youthLeague.hero.text": "Qualification, formats, knockouts and verified CJK players across the latest three completed seasons, plus a separate 2026/27 entry watch.",
    "youthLeague.hero.cjkLink": "View CJK players",
    "youthLeague.hero.back": "Back to tournaments",
    "youthLeague.qualification.eyebrow": "Entry & eligibility",
    "youthLeague.qualification.title": "How clubs and players qualify",
    "youthLeague.watch.eyebrow": "2026/27 Watch",
    "youthLeague.watch.title": "New-season participation watch",
    "youthLeague.watch.note": "Age eligibility, club entry, player registration and an actual appearance are separate checkpoints; none automatically proves the next.",
    "youthLeague.seasons.eyebrow": "Three seasons",
    "youthLeague.seasons.title": "The latest three seasons",
    "youthLeague.cjk.eyebrow": "China · Japan · Korea",
    "youthLeague.cjk.title": "CJK players",
    "youthLeague.cjk.note": "The main count follows official UEFA nationality. Dual-nationality or heritage links belong only in the separate boundary watch.",
    "youthLeague.spotlights.eyebrow": "Curated, not exhaustive",
    "youthLeague.spotlights.title": "Selected players from elsewhere",
    "youthLeague.spotlights.note": "This section only includes leading scorers, final goalscorers and players highlighted in UEFA season coverage. It is not a complete player list.",
    "youthLeague.sources.eyebrow": "Source ledger",
    "youthLeague.sources.title": "Official sources",
    "overseas.hero.eyebrow": "Overseas Tracker",
    "overseas.hero.title": "Overseas tracker",
    "overseas.hero.text": "This page separates active overseas samples from historical records. The active section defaults to players who are still abroad right now, while the history section defaults to players who are no longer abroad; once you switch the year filter, it becomes a year-by-year view of who was abroad in that season window.",
    "overseas.note.eyebrow": "Note",
    "overseas.note.text": "This page shows archived samples, not an official full headcount. The China sample includes many U19 / youth players; Japan and South Korea youth coverage is not systematic, so the totals are not directly comparable.",
    "overseas.quickJump.label": "Year jump",
    "overseas.quickJump.note": "Pick a historical year here and the main filter below will stay in sync.",
    "overseas.filters.country": "Country",
    "overseas.filters.bucket": "League bucket",
    "overseas.filters.teamLevel": "Team level",
    "overseas.filters.year": "History year",
    "overseas.filters.actions": "Actions",
    "overseas.filters.reset": "Reset filters",
    "overseas.filters.allCountry": "All countries",
    "overseas.filters.allBucket": "All league buckets",
    "overseas.filters.allTeamLevel": "All team levels",
    "overseas.filters.allYear": "All years",
    "overseas.nav.aria": "On this page",
    "overseas.nav.policy": "China policies & programs",
    "overseas.nav.topics": "Related topics",
    "overseas.scope.link": "Why do the counts differ?",
    "overseas.scope.title": "Two datasets, two scopes",
    "overseas.scope.note": "Documented current samples are not all overseas players. The UEFA top-eight roster is an independent season snapshot: do not compare or add the two counts directly. China includes many youth-team samples; Japanese and Korean youth teams are not systematically covered.",
    "overseas.scope.filters": "Country totals show unfiltered current samples. Filters below affect only the current list and historical records.",
    "overseas.scope.sample": "Documented samples across regions and team levels, deduplicated by player; stale club records are separated for review.",
    "overseas.scope.snapshot": "Top eight: a separate first-team, top-division season roster, excluding lower tiers, reserves and youth teams; not a worldwide overseas total.",
    "overseas.scope.source": "Dataset source",
    "overseas.scope.coverage": "Coverage / cutoff",
    "overseas.scope.counts": "Players in each dataset",
    "overseas.scope.count": "{country} {count} (Big Five first teams: {bigFive})",
    "overseas.scope.dates": "Club evidence dates: {start}–{end}",
    "overseas.scope.undated": "Club evidence date unknown",
    "overseas.scope.countryCoverage": "Player profiles {profiles} · History profiles {history} · Including tournament snapshots {snapshots}",
    "overseas.scope.snapshotWarning": "Tournament club affiliations are not a live club roster; coverage is limited to documented tournaments.",
    "overseas.registration.checked": "Club last checked: {date}",
    "overseas.registration.snapshot": "Tournament club affiliation as of: {date}",
    "overseas.card.affiliation": "Team / registered affiliation: {value}",
    "overseas.card.background": "Record background",
    "overseas.appearances.note": "Appearances retain their season, team and competition scope. Unknown is not zero; a single match is not a season total, and club checks are not statistical cutoffs.",
    "overseas.appearances.title": "This season's appearances",
    "overseas.appearances.unknown": "Season total unknown (no scoped, dated statistics verified)",
    "overseas.appearances.count": "{count} apps",
    "overseas.appearances.countUnknown": "Appearance count unknown",
    "overseas.appearances.minutes": "{count} mins",
    "overseas.appearances.total": "Verified season statistics",
    "overseas.appearances.partial": "Verified single match, not a season total",
    "overseas.appearances.asOf": "Statistics through {date} · Source checked {checked}",
    "overseas.europeTop.openRoster": "Full roster, coefficients & values",
    "overseas.current.eyebrow": "Current Abroad",
    "overseas.current.title": "Current overseas samples",
    "overseas.current.empty": "No active overseas sample matches the current filters.",
    "overseas.review.summary": "Needs review: club not confirmed in the last 12 months ({count})",
    "overseas.review.note": "These players' clubs were last confirmed more than 12 months ago and may have moved or returned home, so they are left out of the current list and country counts above.",
    "overseas.review.chip": "Needs review · as of {date}",
    "overseas.review.chipUndated": "Needs review · no check date",
    "overseas.current.eyebrow.year": "Year Snapshot",
    "overseas.current.title.year": "Year snapshot",
    "overseas.current.empty.year": "No overseas sample matches the filters for {year}.",
    "overseas.notes.eyebrow": "Country Notes",
    "overseas.notes.title": "Country notes",
    "overseas.history.eyebrow": "History",
    "overseas.history.title": "Historical records",
    "overseas.history.empty": "No historical record matches the current filters.",
    "overseas.comparison.current": "Current abroad samples",
    "overseas.comparison.history": "{count} historical records",
    "overseas.current.meta": "{count} active overseas samples in this filter",
    "overseas.current.meta.year": "{count} samples were abroad in {year}",
    "overseas.current.teamLevelHistoryNote": "Historical records are not yet classified by team level. Year snapshots ignore the team-level filter.",
    "overseas.history.meta.default": "{count} historical records currently no longer abroad in this filter",
    "overseas.history.meta.year": "{count} records abroad in {year}",
    "overseas.countryNotes.noNote": "No note yet",
    "overseas.countryNotes.empty": "No country note is available for display.",
    "overseas.countryNotes.playerCount": "{count} players",
    "overseas.countryNotes.sources": "Sources",
    "overseas.status.title": "China overseas status scope",
    "overseas.status.note": "The current total only counts active registrations. Pending moves, trial watches, returned players and historical-only entities are excluded.",
    "overseas.europeTop.eyebrow": "UEFA Top 8",
    "overseas.europeTop.title": "Japanese and Korean players across Europe's top eight leagues",
    "overseas.europeTop.meta": "{season} season · checked through {date}",
    "overseas.europeTop.rosterEyebrow": "Complete roster",
    "overseas.europeTop.rosterTitle": "Full roster ordered by UEFA coefficient",
    "overseas.europeTop.rosterMeta": "{count} players · 8 top divisions",
    "overseas.europeTop.valueEyebrow": "Market values",
    "overseas.europeTop.valueTitle": "Japan–Korea market-value ranking",
    "overseas.europeTop.valueMeta": "{valued} of {total} values verified",
    "overseas.europeTop.total": "Combined total",
    "overseas.europeTop.japan": "Japan players",
    "overseas.europeTop.korea": "Korea players",
    "overseas.europeTop.bigFive": "Big-five total",
    "overseas.europeTop.coefficient": "UEFA coefficient",
    "overseas.europeTop.players": "Japan + Korea",
    "overseas.europeTop.breakdown": "Japan {japan} · Korea {korea}",
    "overseas.europeTop.player": "Player",
    "overseas.europeTop.country": "Country",
    "overseas.europeTop.club": "Club",
    "overseas.europeTop.position": "Position",
    "overseas.europeTop.status": "Status",
    "overseas.europeTop.value": "Value",
    "overseas.europeTop.rank": "Rank",
    "overseas.europeTop.league": "League",
    "overseas.europeTop.loan": "Loan",
    "overseas.europeTop.registered": "Registered",
    "overseas.europeTop.valueMissing": "Not verified",
    "overseas.europeTop.sources": "Roster, coefficient and value sources",
    "overseas.naturalized.eyebrow": "Naturalized Players",
    "overseas.naturalized.title": "China PR naturalized players and overseas careers",
    "overseas.naturalized.meta": "{count} players · checked through {date}",
    "overseas.naturalized.empty": "No verified overseas career of a China PR naturalized player is available yet.",
    "overseas.naturalized.scope": "Scope",
    "overseas.naturalized.boundary": "Boundary",
    "overseas.naturalized.career": "Overseas career path",
    "overseas.naturalized.sources": "Sources",
    "overseas.naturalized.birthCountry": "Born in {country}",
    "overseas.naturalized.position": "Position: {position}",
    "overseas.naturalized.path.heritage": "Heritage naturalization",
    "overseas.naturalized.path.non-heritage": "Non-heritage naturalization",
    "overseas.naturalized.status.senior-capped": "China PR senior appearance",
    "overseas.naturalized.status.senior-squad": "China PR senior call-up",
    "overseas.naturalized.phase.pre-naturalization": "Before naturalization",
    "overseas.naturalized.phase.post-naturalization": "Overseas after naturalization",
    "overseas.naturalized.phase.pre-naturalization-and-return": "Original pathway and return",
    "overseas.heritage.eyebrow": "Chinese Heritage",
    "overseas.heritage.title": "Global footballers of Chinese heritage",
    "overseas.heritage.meta": "{count} players · {worldCupCount} at the 2026 World Cup · checked through {date}",
    "overseas.heritage.empty": "No global Chinese-heritage player record is available yet.",
    "overseas.heritage.scope": "Scope",
    "overseas.heritage.heritage": "Heritage background",
    "overseas.heritage.football": "Football record",
    "overseas.heritage.worldCup": "FIFA World Cup 2026",
    "overseas.heritage.sources": "Sources",
    "overseas.heritage.representedTeam": "Represented team: {team}",
    "overseas.heritage.targetTeam": "Eligibility target: {team}",
    "overseas.heritage.status.senior-international": "Senior international",
    "overseas.heritage.status.youth-international": "Youth international",
    "overseas.heritage.status.eligibility-watch": "Eligibility watch",
    "overseas.heritage.status.association-locked": "Association-locked",
    "overseas.heritage.status.wartime-unofficial": "Unofficial wartime representative",
    "overseas.heritage.worldCup.final-squad": "Final squad",
    "overseas.heritage.worldCup.played": "Appeared",
    "overseas.support.eyebrow": "Overseas Player Support",
    "overseas.support.title": "Overseas player support policies (national and local)",
    "overseas.support.meta": "{count} policies · checked through {date}",
    "overseas.support.empty": "No overseas player support policy is available yet.",
    "overseas.support.scope": "Coverage",
    "overseas.support.target": "Target group",
    "overseas.support.eligibility": "Main criteria",
    "overseas.support.funding": "Funding structure",
    "overseas.support.costs": "Eligible costs",
    "overseas.support.application": "Application and payment",
    "overseas.support.boundary": "Reading boundary",
    "overseas.support.nonSubsidy": "Not a player subsidy",
    "overseas.support.sources": "Sources",
    "overseas.support.period": "Program period: {value}",
    "overseas.support.organizers": "Administrators: {value}",
    "overseas.support.amount": "{value}",
    "overseas.support.reportedMaximum": "Published theoretical maximum: {value}",
    "overseas.support.window": "Application: {start}–{end} {time} (China time)",
    "overseas.support.status.first-cycle": "First cycle launched",
    "overseas.support.status.application-open": "2026 applications open",
    "overseas.support.status.recipients-noticed": "2026 recipients on public notice",
    "overseas.support.status.first-recipients": "First recipients named",
    "overseas.support.level.national": "National",
    "overseas.support.level.provincial": "Provincial",
    "overseas.support.level.municipal": "Municipal",
    "overseas.support.progress": "Latest progress",
    "overseas.support.fund": "Funding source",
    "overseas.support.recipients": "{label} · {count} players",
    "overseas.support.recipientNotice": "Notice period: {start}–{end}; {order}",
    "overseas.support.recipientName": "Name",
    "overseas.support.recipientBirth": "Born",
    "overseas.support.recipientClub": "Current club",
    "overseas.support.recipientCountry": "Club country",
    "overseas.training.eyebrow": "Overseas Training Programs",
    "overseas.training.title": "China player development programs abroad",
    "overseas.training.meta": "{count} programs · checked through {date}",
    "overseas.training.empty": "No overseas training program is available yet.",
    "overseas.training.scope": "Scope",
    "overseas.training.participants": "Participant scope",
    "overseas.training.path": "Program pathway",
    "overseas.training.outcome": "Outcomes",
    "overseas.training.boundary": "Evidence boundary",
    "overseas.training.sources": "Sources",
    "overseas.training.openDossier": "Open roster dossier",
    "overseas.training.openRoster": "Open cohort roster",
    "overseas.training.destinations": "Destination: {value}",
    "overseas.training.organizers": "Organizers: {value}",
    "overseas.training.model.centralized-national-cohort": "Centralized national cohort",
    "overseas.training.model.national-team-preparation": "Tournament preparation",
    "overseas.training.model.distributed-club-placement": "Distributed club placements",
    "overseas.training.model.elite-academy-placement": "Elite academy placement",
    "overseas.training.model.provincial-overseas-base": "Provincial–city overseas base",
    "overseas.coaches.eyebrow": "Coaches",
    "overseas.coaches.title": "Asian head coaches in the big five leagues",
    "overseas.coaches.empty": "No big-five Asian coach record is available yet.",
    "overseas.coaches.meta": "Checked through {date}",
    "overseas.coaches.afcCount": "AFC primary count",
    "overseas.coaches.broadCount": "Broad count",
    "overseas.coaches.primaryRecord": "Primary-scope record",
    "overseas.coaches.sourceCount": "Total sources",
    "overseas.coaches.recordLine": "{matches} matches · {wins}W {draws}D {losses}L",
    "overseas.coaches.points": "{points} pts",
    "overseas.coaches.primaryScope": "Primary scope: {count} coaches whose association was an AFC member at the time of the spell.",
    "overseas.coaches.broadScope": "Broad scope: {count} coaches, adding UEFA boundary cases such as Turkey and Israel.",
    "overseas.coaches.clubRecord": "{league} · {club} · {season}",
    "overseas.coaches.period": "Period: {value}",
    "overseas.coaches.scope": "Scope: {value}",
    "overseas.coaches.confidence": "Confidence: {value}",
    "overseas.coaches.sources": "Sources",
    "overseas.coaches.scope.afc": "AFC member scope",
    "overseas.coaches.scope.broad": "Broad Asian boundary",
    "coaches.hero.eyebrow": "China Youth Coaching",
    "coaches.hero.title": "Youth development coaches in China",
    "coaches.hero.text": "Named coaches, actual roles, age bands and traceable sources—from school football to professional academies.",
    "coaches.scope.eyebrow": "Scope",
    "coaches.scope.text": "Senior first-team and national youth-team appointments are tracked separately; one-off tournament roles remain dated snapshots.",
    "coaches.scope.count": "{count} named coaches",
    "coaches.scope.checked": "Checked through {date}",
    "coaches.filters.query": "Search name or organization",
    "coaches.filters.queryPlaceholder": "e.g. Altay, Luneng, Dong Lu",
    "coaches.filters.type": "Organization type",
    "coaches.filters.allTypes": "All organization types",
    "coaches.list.eyebrow": "Verified Profiles",
    "coaches.list.title": "Named coach list",
    "coaches.list.meta": "Showing {shown} of {total}",
    "coaches.list.empty": "No coach matches the current filters.",
    "coaches.card.period": "Tenure / snapshot",
    "coaches.card.current": "present (publicly reported)",
    "coaches.card.snapshot": "{year} competition snapshot",
    "coaches.card.sources": "Sources and verification",
    "coaches.card.verification": "Verification: {status}",
    "coaches.watchlist.eyebrow": "Next Pass",
    "coaches.watchlist.title": "Coverage still to add",
    "coaches.type.campus-school": "School football",
    "coaches.type.private-academy": "Private academy",
    "coaches.type.independent-base": "Independent base",
    "coaches.type.professional-academy": "Professional academy",
    "coaches.type.independent-project": "Independent project",
    "coaches.type.sports-school": "Regional sports school",
    "coaches.verification.verified": "verified",
    "coaches.verification.mixed-source": "mixed sources"
  }
};

const YOUTH_LEAGUE_COPY = {
  zh: {
    seasonCount: "完整赛季",
    entrantTotal: "球队赛季",
    cjkCount: "中日韩球员",
    currentRules: "资格规则以 2026/27 赛季为基线",
    routeNote: "卫冕与重复资格",
    playerRules: "球员准入",
    oldFormat: "旧制",
    newFormat: "新制",
    entrants: "{count} 支参赛队",
    champion: "冠军",
    runnerUp: "亚军",
    semiFinalists: "其他四强",
    topScorers: "最佳射手",
    knockout: "八强至决赛",
    teams: "查看全部 {count} 支参赛队",
    championsLeaguePath: "欧冠路径",
    domesticPath: "国内青年冠军路径",
    quarterFinal: "八强",
    semiFinal: "半决赛",
    final: "决赛",
    penalties: "点球 {score}",
    filtersSeason: "赛季",
    filtersCountry: "国家 / 地区",
    filtersStatus: "参赛状态",
    all: "全部",
    china: "中国",
    japan: "日本",
    korea: "韩国",
    appeared: "已出场",
    registeredOnly: "仅报名",
    resultCount: "当前显示 {count} / {total} 人",
    player: "球员",
    club: "俱乐部",
    status: "状态",
    apps: "出场",
    starts: "首发",
    minutes: "分钟",
    goals: "进球",
    assists: "助攻",
    profile: "本站详情",
    uefaNationality: "UEFA 国籍",
    noPlayers: "当前筛选下没有球员。三季已核验样本中没有仅报名未出场者。",
    spotlightSeason: "{season} 精选",
    sourceNote: "来源以 UEFA 规则、赛季历史、官方比赛数据及俱乐部资料为主。",
    methodology: "不是全量名单",
    methodologyText: "三季共有 238 个球队赛季；若按每队最多 40 人导入，会产生数千条记录。因此其他国家只保留赛事代表人物，中日韩按 UEFA 官方国籍逐季核验。",
    provisional: "待报名确认",
    evidence: "已核证据",
    nextCheck: "下一核查节点"
  },
  en: {
    seasonCount: "completed seasons",
    entrantTotal: "team-seasons",
    cjkCount: "CJK players",
    currentRules: "Eligibility baseline: 2026/27 regulations",
    routeNote: "Title holder and duplicate qualification",
    playerRules: "Player eligibility",
    oldFormat: "Old format",
    newFormat: "New format",
    entrants: "{count} entrants",
    champion: "Champions",
    runnerUp: "Runners-up",
    semiFinalists: "Other semi-finalists",
    topScorers: "Top scorer(s)",
    knockout: "Quarter-finals through final",
    teams: "View all {count} entrants",
    championsLeaguePath: "Champions League path",
    domesticPath: "Domestic champions path",
    quarterFinal: "Quarter-final",
    semiFinal: "Semi-final",
    final: "Final",
    penalties: "pens {score}",
    filtersSeason: "Season",
    filtersCountry: "Country",
    filtersStatus: "Participation",
    all: "All",
    china: "China",
    japan: "Japan",
    korea: "South Korea",
    appeared: "Appeared",
    registeredOnly: "Registered only",
    resultCount: "Showing {count} of {total}",
    player: "Player",
    club: "Club",
    status: "Status",
    apps: "Apps",
    starts: "Starts",
    minutes: "Minutes",
    goals: "Goals",
    assists: "Assists",
    profile: "Site profile",
    uefaNationality: "UEFA nationality",
    noPlayers: "No players match these filters. None of the verified players across these seasons were registered without appearing.",
    spotlightSeason: "{season} picks",
    sourceNote: "Sources prioritize UEFA regulations, season histories, official match data and club profiles.",
    methodology: "Not a full roster dump",
    methodologyText: "The three seasons represent 238 team-seasons. Importing up to 40 players per club would create thousands of records, so other nationalities are curated while CJK players are checked season by season using UEFA nationality.",
    provisional: "Registration pending",
    evidence: "Verified evidence",
    nextCheck: "Next checkpoint"
  }
};

function yt(key, variables = {}) {
  const dictionary = YOUTH_LEAGUE_COPY[state.language] ?? YOUTH_LEAGUE_COPY.zh;
  let template = dictionary[key] ?? YOUTH_LEAGUE_COPY.zh[key] ?? key;
  for (const [name, value] of Object.entries(variables)) {
    template = template.replaceAll(`{${name}}`, String(value));
  }
  return template;
}

const FORECAST_COPY = {
  zh: {
    "hero.eyebrow": "Research Forecast",
    "hero.title": "亚洲世界杯长期预测",
    "hero.text": "结合成年实力、青年比赛、职业转化与质量留洋分钟，观察 2030—2042 年亚洲球队的世界杯晋级前景。",
    "hero.status": "实验性研究模型",
    "hero.asOf": "数据截点 {date}",
    "hero.pool": "AFC 候选池 {count} 队",
    "hero.bootstrap": "固定种子抽样 {count} 次",
    "edition.eyebrow": "Forecast Horizon",
    "edition.title": "选择预测届次",
    "edition.qualification": "晋级预测",
    "edition.system": "长期体系展望",
    "edition.meta": "提前 {lead} 年 · 预期名额 {slots} · 本届可信度 {confidence}",
    "edition.host": "{team} 为已确认东道主，按 100% 展示并占用一个 AFC 预期席位。",
    "edition.scenario": "名额与赛制尚未由 FIFA 最终确认；当前沿用 AFC 8.5 席情景，不代表官方赛制。",
    "expected.eyebrow": "Expected Field",
    "expected.title": "预期晋级组",
    "expected.note": "按概率中位数展示前 8 队，不是确定名单。",
    "expected.host": "东道主",
    "expected.bubble": "附加赛与临界竞争圈",
    "ranking.eyebrow": "AFC Probability Table",
    "ranking.title": "亚洲晋级概率榜",
    "ranking.meta": "默认显示 2027 亚洲杯球队、概率前 20 名和中国队，共 {shown} / {total} 队",
    "ranking.all": "显示全部 AFC 球队",
    "ranking.focus": "恢复重点队伍",
    "ranking.rank": "排名",
    "ranking.team": "球队",
    "ranking.probability": "晋级概率",
    "ranking.interval": "80% 区间",
    "ranking.tier": "分档",
    "ranking.trend": "趋势",
    "ranking.confidence": "数据可信度",
    "ranking.asianCup": "2027 亚洲杯",
    "context.shortTitle": "球员路径参考",
    "context.title": "归化补强与青训／留洋规划",
    "context.scope": "仅作定性参考，不额外加分；已有出场与留洋成果不重复计入。海外出生、血缘资格、入籍和转换足协不是同一概念。",
    "context.meta": "整理于 {date} · {covered} / {total} 队有至少一类来源；并非完整现役名单。各卡片保留自身证据日期，旧证据不代表当前状态。",
    "context.view": "查看 {team} 的球员路径",
    "context.eligibility": "归化／代表资格补强",
    "context.development": "青训／留洋规划",
    "context.evidenceDate": "证据快照：{date}",
    "context.notReviewed": "本轮尚未建立可引用记录；不代表没有归化球员或培养计划，也不视为零。",
    "context.senior-evidence": "已有成年队出场样本",
    "context.mixed-evidence": "出场／征召分层记录",
    "context.eligibility-risk": "资格风险，不能计作可用补强",
    "context.pathway-evidence": "已有培养路径证据",
    "context.programme": "项目已公布，转化待验证",
    "context.not-reviewed": "待核",
    "context.horizon2030": "2030：优先看代表资格、当届年龄和成年正式分钟。已反映在成年实力或留洋指标中的成果不重复加分；传闻、意向和资助公告不作概率输入。",
    "context.horizon2034": "2034：重点看当前 U17／U20 的职业转化与补强球员届时的年龄；必须有持续出场证据，不能把今天的国脚名单平移八年。",
    "context.horizonLong": "{year}：仅参考人才供给能否跨代持续。当前归化球员、单个天才或一次性项目不直接推算到这一届。",
    "china.eyebrow": "China Focus",
    "china.title": "中国队专题",
    "china.summary": "第 {rank} 位 · 晋级概率 {probability} · 80% 区间 {interval}",
    "china.rivals": "最接近的主要竞争者",
    "china.drivers": "主要信号",
    "china.sensitivity": "敏感度，不是正式预测",
    "china.youthScenario": "青年指标提高 1 个标准差",
    "china.overseasScenario": "质量留洋分钟提高 25%",
    "china.delta": "概率变化 {delta}",
    "method.eyebrow": "Method & Backtest",
    "method.title": "模型方法与滚动回测",
    "method.note": "成年模型与梯队模型分别做 L2 正则化，再按世界杯周期滚动回测学习混合权重。概率经名额约束校准；区间来自按周期抽样与输入不确定性。",
    "method.lead": "提前量",
    "method.samples": "回测样本",
    "method.weights": "成年 / 梯队权重",
    "method.baseline": "成年基线 Brier",
    "method.combined": "组合 Brier",
    "method.loss": "组合 Log loss",
    "method.sources": "依据与来源",
    "method.limitations": "边界：历史训练仅覆盖 18 支主要竞争队；国家指标是可复核资料形成的 0—100 研究指数，不是 FIFA 官方评分。2038/2042 尚缺完整适龄球员，因此只用于体系展望。",
    "tier.stable": "稳定区",
    "tier.contender": "主要竞争区",
    "tier.outside": "外围竞争区",
    "tier.watch": "长期观察区",
    "confidence.high": "高",
    "confidence.medium": "中",
    "confidence.medium-low": "中低",
    "confidence.low": "低",
    "trend.baseline": "基准",
    "trend.up": "上升",
    "trend.down": "下降",
    "trend.stable": "持平",
    "driver.senior": "成年基线",
    "driver.youth": "青年成绩",
    "driver.overseas": "质量留洋",
    "driver.transition": "职业转化",
    "driver.continuity": "体系持续性",
    "driver.positive": "高于 AFC 均值 {delta}",
    "driver.negative": "低于 AFC 均值 {delta}",
    "empty": "预测数据暂不可用。"
  },
  en: {
    "hero.eyebrow": "Research Forecast",
    "hero.title": "Long-range Asian World Cup Forecast",
    "hero.text": "A 2030–2042 qualification outlook combining senior strength, youth results, professional transition and quality-weighted overseas minutes.",
    "hero.status": "Experimental research model",
    "hero.asOf": "Data cut-off {date}",
    "hero.pool": "{count}-team AFC candidate pool",
    "hero.bootstrap": "{count} seeded bootstrap draws",
    "edition.eyebrow": "Forecast Horizon",
    "edition.title": "Select an edition",
    "edition.qualification": "Qualification forecast",
    "edition.system": "Long-range system outlook",
    "edition.meta": "{lead}-year lead · {slots} expected slots · {confidence} confidence",
    "edition.host": "{team} are confirmed hosts, shown at 100% and consuming one expected AFC slot.",
    "edition.scenario": "FIFA has not confirmed the final allocation or format; the page carries forward an 8.5-slot AFC scenario, not an official format.",
    "expected.eyebrow": "Expected Field",
    "expected.title": "Expected qualification group",
    "expected.note": "The top eight median probabilities are a forecast set, not a confirmed line-up.",
    "expected.host": "Host",
    "expected.bubble": "Play-off and qualification bubble",
    "ranking.eyebrow": "AFC Probability Table",
    "ranking.title": "Asian qualification probabilities",
    "ranking.meta": "Showing 2027 Asian Cup teams, the top 20, and China: {shown} / {total} teams",
    "ranking.all": "Show every AFC team",
    "ranking.focus": "Restore focus view",
    "ranking.rank": "Rank",
    "ranking.team": "Team",
    "ranking.probability": "Qualification",
    "ranking.interval": "80% interval",
    "ranking.tier": "Tier",
    "ranking.trend": "Trend",
    "ranking.confidence": "Data confidence",
    "ranking.asianCup": "2027 Asian Cup",
    "context.shortTitle": "Player pathways",
    "context.title": "Eligibility recruitment, youth and overseas development",
    "context.scope": "Qualitative reference only, with no extra probability bonus or double-counting of senior appearances and overseas outcomes. Foreign birth, heritage eligibility, naturalisation and association changes are distinct.",
    "context.meta": "Compiled {date} · {covered} / {total} teams have evidence in at least one category; not a complete active squad list. Each card retains its evidence date; historical evidence is not current availability.",
    "context.view": "View player pathways for {team}",
    "context.eligibility": "Naturalisation / eligibility recruitment",
    "context.development": "Youth / overseas development",
    "context.evidenceDate": "Evidence snapshot: {date}",
    "context.notReviewed": "No citable record compiled in this review; this does not mean there are no eligible recruits or development programmes, and is not treated as zero.",
    "context.senior-evidence": "Senior appearance examples",
    "context.mixed-evidence": "Appearances / call-ups distinguished",
    "context.eligibility-risk": "Eligibility risk, not available reinforcement",
    "context.pathway-evidence": "Documented development pathway",
    "context.programme": "Programme announced, conversion unproven",
    "context.not-reviewed": "Needs review",
    "context.horizon2030": "2030: prioritise eligibility, age at the tournament and competitive senior minutes. Do not double-count outcomes in senior or overseas indices; rumours, intentions and grant announcements are not probability inputs.",
    "context.horizon2034": "2034: track professional transition of today's U17/U20 cohorts and recruits' future ages. Sustained appearances matter; today's senior squad cannot simply be carried forward eight years.",
    "context.horizonLong": "{year}: consider only whether talent supply persists across generations. Current naturalised players, individual stars or one-off programmes are not projected directly into this edition.",
    "china.eyebrow": "China Focus",
    "china.title": "China outlook",
    "china.summary": "Rank {rank} · {probability} qualification · 80% interval {interval}",
    "china.rivals": "Closest major competitors",
    "china.drivers": "Main signals",
    "china.sensitivity": "Sensitivity, not a forecast",
    "china.youthScenario": "Youth index improves by one standard deviation",
    "china.overseasScenario": "Quality overseas minutes rise by 25%",
    "china.delta": "Probability change {delta}",
    "method.eyebrow": "Method & Backtest",
    "method.title": "Method and rolling backtest",
    "method.note": "L2-regularized senior and pipeline models are blended with weights learned by rolling World Cup-cycle backtests. Probabilities are quota-calibrated; intervals combine cycle bootstrap and input uncertainty.",
    "method.lead": "Lead",
    "method.samples": "Test rows",
    "method.weights": "Senior / pipeline",
    "method.baseline": "Senior Brier",
    "method.combined": "Combined Brier",
    "method.loss": "Combined log loss",
    "method.sources": "Evidence and sources",
    "method.limitations": "Boundary: historical training covers 18 primary contenders. National inputs are transparent 0–100 research indices built from cited evidence, not official FIFA scores. 2038/2042 lack complete age-eligible cohorts and are system outlooks only.",
    "tier.stable": "Stable",
    "tier.contender": "Contender",
    "tier.outside": "Outside chance",
    "tier.watch": "Long-range watch",
    "confidence.high": "High",
    "confidence.medium": "Medium",
    "confidence.medium-low": "Medium-low",
    "confidence.low": "Low",
    "trend.baseline": "Baseline",
    "trend.up": "Up",
    "trend.down": "Down",
    "trend.stable": "Flat",
    "driver.senior": "Senior baseline",
    "driver.youth": "Youth results",
    "driver.overseas": "Quality overseas",
    "driver.transition": "Pro transition",
    "driver.continuity": "Pipeline continuity",
    "driver.positive": "{delta} above AFC mean",
    "driver.negative": "{delta} below AFC mean",
    "empty": "Forecast data is unavailable."
  }
};

function ft(key, variables = {}) {
  const dictionary = FORECAST_COPY[state.language] ?? FORECAST_COPY.zh;
  let template = dictionary[key] ?? FORECAST_COPY.zh[key] ?? key;
  for (const [name, value] of Object.entries(variables)) {
    template = template.replaceAll(`{${name}}`, String(value));
  }
  return template;
}

const PAGE_METADATA = {
  home: { title: "page.home.title", description: "page.home.description" },
  players: { title: "page.players.title", description: "page.players.description" },
  "player-detail": {
    title: "page.player-detail.title",
    description: "page.player-detail.description"
  },
  tournaments: {
    title: "page.tournaments.title",
    description: "page.tournaments.description"
  },
  "youth-league": {
    title: "page.youth-league.title",
    description: "page.youth-league.description"
  },
  "tournament-detail": {
    title: "page.tournament-detail.title",
    description: "page.tournament-detail.description"
  },
  "u17-world-cup": {
    title: "page.u17-world-cup.title",
    description: "page.u17-world-cup.description"
  },
  overseas: { title: "page.overseas.title", description: "page.overseas.description" },
  pathways: { title: "page.pathways.title", description: "page.pathways.description" },
  "spain-system": { title: "page.spain-system.title", description: "page.spain-system.description" },
  women: { title: "page.women.title", description: "page.women.description" },
  "big-five": { title: "page.big-five.title", description: "page.big-five.description" },
  coaches: { title: "page.coaches.title", description: "page.coaches.description" },
  stories: { title: "page.stories.title", description: "page.stories.description" },
  "youth-disputes": { title: "page.youth-disputes.title", description: "page.youth-disputes.description" },
  "story-detail": { title: "page.story-detail.title", description: "page.story-detail.description" },
  "data-center": { title: "page.data-center.title", description: "page.data-center.description" },
  "dossier-detail": { title: "page.dossier-detail.title", description: "page.dossier-detail.description" },
  "dossier-player-detail": {
    title: "page.dossier-player-detail.title",
    description: "page.dossier-player-detail.description"
  },
  predictions: { title: "page.predictions.title", description: "page.predictions.description" },
  milestones: { title: "page.milestones.title", description: "page.milestones.description" }
};

const COUNTRY_LABELS = {
  zh: {
    Argentina: "阿根廷",
    Australia: "澳大利亚",
    Austria: "奥地利",
    Belgium: "比利时",
    Canada: "加拿大",
    Chile: "智利",
    China: "中国",
    "China PR": "中国",
    Croatia: "克罗地亚",
    Denmark: "丹麦",
    England: "英格兰",
    France: "法国",
    Germany: "德国",
    Indonesia: "印度尼西亚",
    "IR Iran": "伊朗",
    Iran: "伊朗",
    Israel: "以色列",
    Italy: "意大利",
    Japan: "日本",
    "Korea Republic": "韩国",
    Mexico: "墨西哥",
    Netherlands: "荷兰",
    Norway: "挪威",
    Portugal: "葡萄牙",
    Russia: "俄罗斯",
    Qatar: "卡塔尔",
    "Saudi Arabia": "沙特阿拉伯",
    Serbia: "塞尔维亚",
    Spain: "西班牙",
    Sweden: "瑞典",
    Thailand: "泰国",
    Turkey: "土耳其",
    "United Arab Emirates": "阿联酋",
    "United States": "美国",
    Uzbekistan: "乌兹别克斯坦",
    "Canada / Mexico / United States": "加拿大 / 墨西哥 / 美国",
    Algeria: "阿尔及利亚",
    Brazil: "巴西",
    Cameroon: "喀麦隆",
    Colombia: "哥伦比亚",
    "Costa Rica": "哥斯达黎加",
    "Côte d'Ivoire": "科特迪瓦",
    Cuba: "古巴",
    Ecuador: "厄瓜多尔",
    Egypt: "埃及",
    Fiji: "斐济",
    Greece: "希腊",
    Haiti: "海地",
    Honduras: "洪都拉斯",
    Jamaica: "牙买加",
    Mali: "马里",
    Montenegro: "黑山",
    Morocco: "摩洛哥",
    Mozambique: "莫桑比克",
    "New Caledonia": "新喀里多尼亚",
    "New Zealand": "新西兰",
    Panama: "巴拿马",
    "Republic of Ireland": "爱尔兰",
    Romania: "罗马尼亚",
    Senegal: "塞内加尔",
    Tajikistan: "塔吉克斯坦",
    Tanzania: "坦桑尼亚",
    Uganda: "乌干达",
    Uruguay: "乌拉圭",
    USA: "美国",
    Venezuela: "委内瑞拉",
    Vietnam: "越南",
    Afghanistan: "阿富汗",
    Azerbaijan: "阿塞拜疆",
    Bahrain: "巴林",
    Bangladesh: "孟加拉国",
    Bhutan: "不丹",
    "Brunei Darussalam": "文莱",
    Cambodia: "柬埔寨",
    "Chinese Taipei": "中国台北",
    "DPR Korea": "朝鲜",
    "Korea DPR": "朝鲜",
    Guam: "关岛",
    "Hong Kong, China": "中国香港",
    India: "印度",
    Iraq: "伊拉克",
    Jordan: "约旦",
    Kuwait: "科威特",
    "Kyrgyz Republic": "吉尔吉斯斯坦",
    Laos: "老挝",
    Lebanon: "黎巴嫩",
    Macau: "中国澳门",
    Malaysia: "马来西亚",
    Maldives: "马尔代夫",
    Mongolia: "蒙古",
    Myanmar: "缅甸",
    Nepal: "尼泊尔",
    "Northern Mariana Islands": "北马里亚纳群岛",
    Oman: "阿曼",
    Pakistan: "巴基斯坦",
    Palestine: "巴勒斯坦",
    Philippines: "菲律宾",
    Singapore: "新加坡",
    "Sri Lanka": "斯里兰卡",
    Syria: "叙利亚",
    Tahiti: "塔希提",
    Turkmenistan: "土库曼斯坦",
    Ukraine: "乌克兰",
    Yemen: "也门",
    Albania: "阿尔巴尼亚",
    Austria: "奥地利",
    "Bosnia and Herzegovina": "波黑",
    "Guinea-Bissau": "几内亚比绍",
    "Ivory Coast": "科特迪瓦",
    Mauritania: "毛里塔尼亚",
    Nigeria: "尼日利亚",
    Poland: "波兰",
    Slovakia: "斯洛伐克",
    Slovenia: "斯洛文尼亚"
  },
  en: {
    Australia: "Australia",
    China: "China",
    "China PR": "China PR",
    Israel: "Israel",
    "Korea Republic": "South Korea",
    Denmark: "Denmark",
    Norway: "Norway",
    Sweden: "Sweden",
    Turkey: "Turkey",
    "United Arab Emirates": "United Arab Emirates",
    "Saudi Arabia": "Saudi Arabia",
    "Canada / Mexico / United States": "Canada / Mexico / United States"
  }
};

const POSITION_LABELS = {
  zh: {
    "Attacking Midfield": "前腰 / 中场",
    "Central Midfield": "中前卫",
    "Centre-Back": "中后卫",
    "Centre-Forward": "中锋",
    Defender: "后卫",
    "Defender/Midfielder/Forward": "后卫 / 中场 / 前锋",
    Forward: "前锋",
    Goalkeeper: "门将",
    "Left Winger": "左边锋",
    Midfielder: "中场",
    "Right-Back": "右边后卫",
    "Right Winger": "右边锋"
  },
  en: {
    "Attacking Midfield": "Attacking Midfield",
    "Central Midfield": "Central Midfield",
    "Centre-Back": "Centre-Back",
    "Centre-Forward": "Centre-Forward",
    Defender: "Defender",
    "Defender/Midfielder/Forward": "Defender / Midfielder / Forward",
    Forward: "Forward",
    Goalkeeper: "Goalkeeper",
    "Left Winger": "Left Winger",
    Midfielder: "Midfielder",
    "Right-Back": "Right-Back",
    "Right Winger": "Right Winger"
  }
};

const STATUS_LABELS = {
  completed: { zh: "已结束", en: "Completed" },
  ongoing: { zh: "进行中", en: "Ongoing" },
  upcoming: { zh: "未开始", en: "Upcoming" },
  cancelled: { zh: "已取消", en: "Cancelled" },
  "in-progress": { zh: "进行中", en: "In progress" }
};

const CHINA_STATUS_LABELS = {
  "group-stage": { zh: "小组赛", en: "Group stage" },
  "round-of-32": { zh: "三十二强", en: "Round of 32" },
  "round-of-16": { zh: "十六强", en: "Round of 16" },
  "quarter-final": { zh: "八强", en: "Quarter-final" },
  "semi-final": { zh: "四强", en: "Semi-final" },
  champion: { zh: "冠军", en: "Champions" },
  "runner-up": { zh: "亚军", en: "Runners-up" },
  "third-place": { zh: "季军", en: "Third place" },
  "finalist-ongoing": { zh: "决赛进行中", en: "Final in progress" },
  qualified: { zh: "已晋级", en: "Qualified" },
  host: { zh: "主办国", en: "Host" },
  preparation: { zh: "备战", en: "Preparation" },
  "qualification-pending": { zh: "资格赛待定", en: "Qualification pending" },
  "did-not-qualify": { zh: "未晋级", en: "Did not qualify" },
  "did-not-participate": { zh: "未参赛", en: "Did not participate" },
  "qualification-cancelled": { zh: "资格路径取消", en: "Qualification cancelled" },
  bronze: { zh: "铜牌", en: "Bronze" }
};

const TOURNAMENT_HISTORY_STAGE_LABELS = {
  Champion: { zh: "冠军", en: "Champions" },
  "Runners-up": { zh: "亚军", en: "Runners-up" },
  "Quarter-finals": { zh: "八强", en: "Quarter-finals" },
  "Round of 16": { zh: "十六强", en: "Round of 16" },
  "Round of 32": { zh: "三十二强", en: "Round of 32" },
  "Group stage": { zh: "小组赛", en: "Group stage" },
  Qualified: { zh: "已获资格", en: "Qualified" },
  "Did not qualify": { zh: "未晋级", en: "Did not qualify" },
  "Did not enter": { zh: "未报名参赛", en: "Did not enter" }
};

const CONTRIBUTION_TYPE_LABELS = {
  goal: { zh: "进球", en: "Goal" },
  assist: { zh: "助攻", en: "Assist" }
};

const CONTRIBUTION_ROLE_LABELS = {
  starter: { zh: "首发", en: "Starter" },
  substitute: { zh: "替补", en: "Substitute" },
  unknown: { zh: "身份待补", en: "Role TBD" }
};

const LEVEL_LABELS = {
  senior: { zh: "亚洲杯", en: "Asian Cup" },
  u23: { zh: "U23", en: "U23" },
  u20: { zh: "U20", en: "U20" },
  u17: { zh: "U17", en: "U17" },
  "senior-world-cup": { zh: "世界杯", en: "World Cup" },
  "u20-world-cup": { zh: "世青赛", en: "U-20 World Cup" },
  "u17-world-cup": { zh: "世少赛", en: "U-17 World Cup" },
  "regional-city-league": { zh: "地方城市联赛", en: "Regional city league" }
};

const BUCKET_LABELS = {
  "big-five": { zh: "五大联赛一线队", en: "Big five first team" },
  "big-five-youth": { zh: "五大联赛国家青训 / 梯队", en: "Big five academy / youth squad" },
  "big-five-lower-tier": { zh: "五大联赛国家低级别联赛", en: "Lower-tier league in a big five country" },
  "europe-other": { zh: "欧洲其他", en: "Other Europe" },
  "asia-other": { zh: "亚洲其他", en: "Other Asia" },
  "oceania-other": { zh: "大洋洲其他", en: "Other Oceania" },
  "americas-other": { zh: "美洲其他", en: "Other Americas" },
  unknown: { zh: "未确认", en: "Unconfirmed" }
};

const OVERSEAS_TEAM_LEVEL_LABELS = {
  "first-team": { zh: "一线队", en: "First team" },
  "u21-u23": { zh: "U21 / U23 / 预备队", en: "U21 / U23 / reserves" },
  "u19-youth": { zh: "U19 / 青年队", en: "U19 / youth" },
  unknown: { zh: "未确认", en: "Unconfirmed" }
};

const OVERSEAS_TEAM_LEVEL_ORDER = ["first-team", "u21-u23", "u19-youth", "unknown"];
const OVERSEAS_TEAM_LEVEL_SUMMARY_ORDER = ["first-team", "u21-u23", "u19-youth"];

const OVERSEAS_STATUS_LABELS = {
  "active-registered": { zh: "当前有效注册", en: "Active registration" },
  "pending-effective": { zh: "待生效", en: "Pending effective date" },
  "trial-watch": { zh: "试训观察", en: "Trial watch" },
  returned: { zh: "已回流", en: "Returned" },
  "historical-only": { zh: "仅历史", en: "Historical only" }
};

const OVERSEAS_STATUS_ORDER = [
  "active-registered",
  "pending-effective",
  "trial-watch",
  "returned",
  "historical-only"
];

const AGE_BAND_LABELS = {
  u17: { zh: "U17", en: "U17" },
  u20: { zh: "U20", en: "U20" },
  u21: { zh: "U21", en: "U21" },
  u23: { zh: "U23", en: "U23" },
  senior: { zh: "成年", en: "Senior" }
};

const LEAGUE_LABELS = {
  "Chinese Super League": { zh: "中超", en: "Chinese Super League" },
  "China League One": { zh: "中甲", en: "China League One" },
  "China domestic system": { zh: "国内职业体系", en: "China domestic system" },
  "Japan pro system": { zh: "日本职业体系", en: "Japan pro system" },
  "Korea pro system": { zh: "韩国职业体系", en: "South Korea pro system" },
  "Europe big five": { zh: "五大联赛一线队", en: "Big five first team" },
  "Europe big five academy": { zh: "五大联赛国家青训 / 梯队", en: "Big five academy / youth squad" },
  "Europe big five lower-tier": { zh: "五大联赛国家低级别联赛", en: "Lower-tier league in a big five country" },
  "Europe other": { zh: "欧洲其他联赛", en: "Other European leagues" },
  "Serbian youth league": { zh: "塞尔维亚青年联赛", en: "Serbian youth league" },
  "Asia other": { zh: "亚洲其他联赛", en: "Other Asian leagues" },
  "High school football": { zh: "高中足球", en: "High school football" },
  "University football": { zh: "大学足球", en: "University football" },
  "待补": { zh: "待补", en: "TBD" }
};

const TAG_LABELS = {
  "afc-u23-2026": { zh: "AFC U23 2026", en: "AFC U23 2026" },
  "500-star-portugal": { zh: "500星计划", en: "500 Star Portugal" },
  "asia-u17-2026": { zh: "U17 亚洲杯 2026", en: "AFC U17 2026" },
  "asia-u23-2026": { zh: "U23 亚洲杯 2026", en: "AFC U23 2026" },
  "bayern-pathway": { zh: "拜仁路径", en: "Bayern pathway" },
  "big-five-lower-tier": { zh: "五大联赛次级别", en: "Big five lower tier" },
  "big-five-youth": { zh: "五大联赛青训", en: "Big five youth" },
  "china-overseas-current": { zh: "中国当前留洋", en: "China current overseas" },
  "china-youth": { zh: "中国青训", en: "China youth" },
  "csl-2026": { zh: "2026 中超", en: "CSL 2026" },
  "csl-u21-current": { zh: "中超 U21", en: "CSL U21" },
  "csl-u23-overseas": { zh: "中超 U23 留洋", en: "CSL U23 overseas" },
  "defender-watch": { zh: "后卫观察", en: "Defender watch" },
  "donglu-football-boys": { zh: "中国足球小将", en: "Donglu Football Boys" },
  "qingdao-west-coast-academy": { zh: "青岛西海岸青训", en: "Qingdao West Coast academy" },
  "europe-other": { zh: "欧洲其他联赛", en: "Other European leagues" },
  "germany-pathway": { zh: "德国路径", en: "Germany pathway" },
  "olympic-stars-germany": { zh: "08之星赴德", en: "Olympic Stars Germany" },
  homegrown: { zh: "本土培养", en: "Homegrown" },
  "japan-youth": { zh: "日本青训", en: "Japan youth" },
  "jiangsu-city-league-youth": { zh: "苏超青年样本", en: "Suchao youth sample" },
  "k-league": { zh: "K 联赛体系", en: "K League system" },
  "korea-youth": { zh: "韩国青训", en: "Korea youth" },
  "loan-pathway": { zh: "租借路径", en: "Loan pathway" },
  "midfield-watch": { zh: "中场观察", en: "Midfield watch" },
  "mixed-source": { zh: "多源校验", en: "Mixed source" },
  "netherlands-pathway": { zh: "荷兰路径", en: "Netherlands pathway" },
  "overseas-asia": { zh: "亚洲留洋", en: "Overseas in Asia" },
  "overseas-europe": { zh: "欧洲留洋", en: "Overseas in Europe" },
  "premier-league-academy": { zh: "英超青训", en: "Premier League academy" },
  "professional-system": { zh: "职业体系", en: "Professional system" },
  "recent-outbound-2025": { zh: "2025 新增留洋", en: "2025 outbound wave" },
  "recent-outbound-2026": { zh: "2026 新增留洋", en: "2026 outbound wave" },
  "salzburg-pathway": { zh: "萨尔茨堡路径", en: "Salzburg pathway" },
  "school-system": { zh: "学校体系", en: "School system" },
  "suchao-2026": { zh: "苏超 2026", en: "Suchao 2026" },
  "striker-watch": { zh: "前锋观察", en: "Striker watch" },
  "u21-watch": { zh: "U21 观察", en: "U21 watch" },
  "u23-overseas": { zh: "U23 留洋", en: "U23 overseas" },
  "u23-watch": { zh: "U23 观察", en: "U23 watch" },
  "uzbekistan-youth": { zh: "乌兹别克青训", en: "Uzbekistan youth" },
  "winger-watch": { zh: "边路观察", en: "Winger watch" },
  "asian-games-men-2026": { zh: "亚运会男足 2026", en: "Asian Games men 2026" },
  "asian-games-overage": { zh: "亚运超龄", en: "Asian Games overage" },
  "china-senior-2026": { zh: "中国成年队 2026", en: "China senior 2026" }
};

const VERIFICATION_STATUS_LABELS = {
  verified: { zh: "已校验", en: "Verified" },
  "mixed-source": { zh: "多源混合", en: "Mixed source" },
  conflict: { zh: "来源冲突", en: "Source conflict" }
};

const DATA_QUALITY_STATUS_LABELS = {
  complete: { zh: "完整", en: "Complete" },
  mixed: { zh: "多源说明", en: "Mixed" },
  partial: { zh: "部分完整", en: "Partial" },
  "needs-review": { zh: "待复核", en: "Needs review" },
  stale: { zh: "已过期", en: "Stale" },
  excluded: { zh: "已排除", en: "Excluded" }
};

const DATA_PROJECT_CATEGORY_LABELS = {
  "research-project": { zh: "研究项目", en: "Research project" },
  "national-programme": { zh: "国家体系项目", en: "National programme" }
};

const DATA_COACH_CATEGORY_LABELS = {
  "youth-development": { zh: "基层 / 青训教练", en: "Youth-development coach" },
  "china-national-youth": { zh: "中国国字号青年队", en: "China national youth" },
  "big-five": { zh: "五大联赛", en: "Big-five leagues" },
  "asia-expanded": { zh: "亚洲扩展", en: "Asian expanded scope" }
};

const DATA_SOURCE_TIER_LABELS = {
  1: { zh: "1 · 足协 / 官方", en: "1 · Association / official" },
  2: { zh: "2 · 俱乐部 / 学校", en: "2 · Club / school" },
  3: { zh: "3 · 官方统计", en: "3 · Official statistics" },
  4: { zh: "4 · 可靠媒体", en: "4 · Reliable media" },
  5: { zh: "5 · 公共数据库", en: "5 · Public database" },
  6: { zh: "6 · 线索来源", en: "6 · Lead source" },
  unclassified: { zh: "未分类", en: "Unclassified" }
};

const SQUAD_STATUS_LABELS = {
  registered: { zh: "已报名", en: "Registered" },
  tracked: { zh: "观察样本", en: "Tracked" }
};

const LINK_TYPE_LABELS = {
  official: { zh: "官方", en: "Official" },
  wikipedia: { zh: "维基", en: "Wikipedia" },
  profile: { zh: "资料页", en: "Profile" },
  club: { zh: "俱乐部", en: "Club" },
  stats: { zh: "数据", en: "Stats" },
  news: { zh: "新闻", en: "News" },
  transfermarkt: { zh: "Transfermarkt", en: "Transfermarkt" },
  school: { zh: "学校", en: "School" },
  external: { zh: "外部链接", en: "External" }
};

const ORGANIZATION_TYPE_LABELS = {
  "high-school": { zh: "高中足球部", en: "High-school team" },
  "club-academy": { zh: "职业俱乐部梯队", en: "Club academy" },
  "community-club": { zh: "基层 / 社区俱乐部", en: "Grassroots / community club" },
  university: { zh: "大学球队", en: "University team" },
  "professional-club": { zh: "职业一线队", en: "Professional first team" },
  "provincial-youth-team": { zh: "省级青训 / 代表队", en: "Provincial youth team" },
  "city-representative-team": { zh: "城市代表队", en: "City representative team" },
  "military-service-club": { zh: "成年军队球队", en: "Senior military-service club" },
  "overseas-academy": { zh: "海外青训梯队", en: "Overseas academy" },
  "national-academy": { zh: "国家级青训学院", en: "National academy" },
  "football-school": { zh: "足球学校", en: "Football school" },
  "professional-club-unspecified": { zh: "职业俱乐部（梯队未明）", en: "Professional club (squad level unconfirmed)" }
};

const SOURCE_LAYER_TYPE_LABELS = {
  "afc-registration": { zh: "AFC 报名", en: "AFC registration" },
  "national-fa-profile": { zh: "国家足协", en: "National association" },
  "school-profile": { zh: "学校", en: "School" },
  "university-profile": { zh: "大学", en: "University" },
  "club-academy-profile": { zh: "俱乐部梯队", en: "Club academy" },
  "club-profile": { zh: "职业俱乐部", en: "Professional club" },
  "league-registration": { zh: "联赛", en: "League" }
};

const SOURCE_LAYER_CONFIDENCE_LABELS = {
  high: { zh: "高", en: "High" },
  medium: { zh: "中", en: "Medium" },
  low: { zh: "低", en: "Low" }
};

const ACADEMY_CURRENT_STATUS_LABELS = {
  "active-first-team": { zh: "一线队现役", en: "Active first-team player" },
  "active-reserve": { zh: "预备队 / B队现役", en: "Active reserve / B-team player" },
  "active-professional": { zh: "职业球员", en: "Active professional" },
  "retired-coach": { zh: "退役后执教", en: "Retired, now coaching" },
  retired: { zh: "已退役", en: "Retired" },
  "youth-development": { zh: "青训上升期", en: "Youth development pathway" },
  "needs-review": { zh: "当前去向待复核", en: "Current destination needs review" },
  "active-development-program": { zh: "在训梯队", en: "Active development programme" }
};

const DOSSIER_MEMBER_RELATIONSHIP_LABELS = {
  "development-core": { zh: "长期培养核心", en: "Development core" },
  "batch-participant": { zh: "批次成员", en: "Batch participant" },
  "short-training": { zh: "短期集训", en: "Short training" },
  "tournament-only": { zh: "赛会名单", en: "Tournament only" },
  "partner-player": { zh: "合作球员", en: "Partner player" },
  "project-adjacent": { zh: "项目相邻对象", en: "Project-adjacent" },
  "prediction-only": { zh: "预测线索", en: "Prediction only" }
};

const YOUTH_COMPETITION_TYPE_LABELS = {
  "league-pyramid": { zh: "联赛金字塔", en: "League pyramid" },
  "league-final": { zh: "联赛总决赛", en: "League final" },
  "school-cup": { zh: "学校杯赛", en: "School cup" },
  "club-cup": { zh: "俱乐部赛事", en: "Club competition" },
  "university-league": { zh: "大学联赛", en: "University league" },
  "university-cup": { zh: "大学杯赛", en: "University cup" },
  "professional-bridge": { zh: "职业桥梁", en: "Professional bridge" },
  "school-league": { zh: "高中联赛", en: "High-school league" },
  "school-championship": { zh: "高中冠军赛", en: "High-school championship" },
  "club-league": { zh: "俱乐部梯队联赛", en: "Club academy league" },
  "talent-development-program": { zh: "人才培养项目", en: "Talent-development programme" },
  "academy-certification": { zh: "学院认证", en: "Academy certification" },
  "club-development-program": { zh: "俱乐部发展项目", en: "Club-development programme" },
  "player-development-framework": { zh: "球员培养框架", en: "Player-development framework" },
  "regional-city-league": { zh: "地方城市联赛桥梁", en: "Regional city-league bridge" }
};

const MATCH_RESULT_LABELS = {
  W: { zh: "胜", en: "W" },
  D: { zh: "平", en: "D" },
  L: { zh: "负", en: "L" },
  TBD: { zh: "待定", en: "TBD" }
};

const MATCH_STAT_LABELS = {
  expected_goals: { zh: "预期进球 xG", en: "Expected goals (xG)" },
  possession: { zh: "控球率", en: "Possession" },
  big_chances: { zh: "绝佳机会", en: "Big chances" },
  total_shots: { zh: "总射门", en: "Total shots" },
  shots_on_target: { zh: "射正", en: "Shots on target" },
  shots_off_target: { zh: "射偏", en: "Shots off target" },
  shots_inside_box: { zh: "禁区内射门", en: "Shots inside the box" },
  shots_outside_box: { zh: "禁区外射门", en: "Shots outside the box" }
};

const PROJECT_PRIORITY_LABELS = {
  high: { zh: "高优先级", en: "High priority" },
  medium: { zh: "中优先级", en: "Medium priority" }
};

const chineseSuperLeagueClubs = new Set([
  "Changchun Yatai FC",
  "Chengdu Rongcheng FC",
  "Dalian Yingbo FC",
  "Henan FC",
  "Qingdao Hainiu FC",
  "Qingdao West Coast FC",
  "Shandong Taishan FC",
  "Shanghai Port FC",
  "Shanghai Shenhua FC",
  "Shenzhen Peng City FC",
  "Zhejiang FC"
]);
const chinaLeagueOneClubs = new Set([
  "Chongqing Tonglianglong FC",
  "Shijiazhuang Gongfu FC",
  "Suzhou Dongwu FC"
]);
const PLAYER_MARKET_VALUE_RANK_LIMIT = 8;

document.addEventListener("DOMContentLoaded", () => {
  initializeLanguage();
  void boot();
});

async function boot() {
  try {
    const dataCenterPage = page === "data-center";
    const [players, overview, meta, forecast, bigFiveU19] = await Promise.all([
      dataCenterPage ? Promise.resolve([]) : fetchJson("./data/site/players.json"),
      dataCenterPage
        ? fetchJson("./data/site/overview.json").catch((error) => {
            state.dataCenter.overviewError = error;
            return {};
          })
        : fetchJson("./data/site/overview.json"),
      dataCenterPage
        ? fetchJson("./data/site/meta.json").catch((error) => {
            state.dataCenter.metaError = error;
            return null;
          })
        : Promise.resolve(null),
      page === "predictions"
        ? fetchJson("./data/site/world-cup-forecast.json")
        : Promise.resolve(null),
      page === "big-five"
        ? fetchJson("./data/site/big-five-u19-appearances.json").catch((error) => {
            console.error(error);
            return null;
          })
        : Promise.resolve(null)
    ]);

    state.players = players;
    state.overview = overview;
    state.meta = meta;
    state.forecast = forecast ?? null;
    state.bigFiveU19 = bigFiveU19 ?? null;
    state.enrichedPlayers = players.map((player) => enrichPlayer(player, overview));

    setActiveNavigation();
    setGlobalUpdatedLabel();

    if (page === "home") {
      renderHomePage();
      return;
    }

    if (page === "players") {
      initializePlayerFilters();
      renderPlayersPage();
      renderPlayerIdentityTopics();
      return;
    }

    if (page === "player-detail") {
      renderPlayerDetailPage();
      return;
    }

    if (page === "dossier-detail") {
      renderDossierDetailPage();
      return;
    }

    if (page === "dossier-player-detail") {
      renderDossierPlayerDetailPage();
      return;
    }

    if (page === "tournament-detail") {
      renderTournamentDetailPage();
      return;
    }

    if (page === "u17-world-cup") {
      renderU17WorldCupPage();
      return;
    }

    if (page === "tournaments") {
      initializeTournamentFilters();
      renderTournamentsPage();
      return;
    }

    if (page === "youth-league") {
      initializeYouthLeagueFilters();
      renderYouthLeaguePage();
      return;
    }

    if (page === "overseas") {
      initializeOverseasFilters();
      renderOverseasPage();
      return;
    }

    if (page === "pathways") {
      initializePathwaysPage();
      renderPathwaysPage();
      return;
    }

    if (page === "spain-system") {
      initializeSpainSystemPage();
      renderSpainSystemPage();
      return;
    }

    if (page === "women") {
      initializeWomenPage();
      renderWomenPage();
      return;
    }

    if (page === "big-five") {
      initializeBigFivePage();
      renderBigFivePage();
      renderEuropeTopLeaguesSnapshot();
      return;
    }

    if (page === "coaches") {
      renderCoachesPage();
      renderBigFiveAsianCoaches();
      return;
    }

    if (page === "milestones") {
      renderMilestonesPage();
      return;
    }

    if (page === "stories") {
      renderStoriesPage();
      renderPlayerIdentityTopics();
      return;
    }

    if (page === "youth-disputes") {
      renderYouthDisputesPage();
      return;
    }

    if (page === "story-detail") {
      renderStoryDetailPage();
      return;
    }

    if (page === "data-center") {
      initializeDataCenterPage();
      renderDataCenterPage();
      return;
    }

    if (page === "predictions") {
      initializeForecastPage();
      renderForecastPage();
    }
  } catch (error) {
    console.error(error);
    renderGlobalError(error);
  }
}

async function fetchJson(url) {
  const requestUrl = new URL(url, window.location.href);
  requestUrl.searchParams.set("_v", SITE_DATA_VERSION);

  const response = await fetch(requestUrl, {
    cache: "no-store"
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${requestUrl.pathname}: ${response.status}`);
  }

  return response.json();
}

function renderGlobalError(error) {
  const shells = document.querySelectorAll(".content-panel, .hero-spotlight, .page-hero");
  if (shells.length === 0) {
    return;
  }

  const message = `
    <div class="error-box">
      <strong>${escapeHtml(t("common.pageRenderErrorTitle"))}</strong>
      <p>${String(error.message ?? error)}</p>
    </div>
  `;

  const target = shells[0];
  target.insertAdjacentHTML("beforeend", message);
}

function setActiveNavigation() {
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (
      link.dataset.nav === page ||
      (page === "player-detail" && link.dataset.nav === "players") ||
      (page === "story-detail" && link.dataset.nav === "stories") ||
      (page === "tournament-detail" && link.dataset.nav === "tournaments") ||
      (page === "u17-world-cup" && link.dataset.nav === "tournaments") ||
      (page === "youth-league" && link.dataset.nav === "tournaments") ||
      (page === "spain-system" && link.dataset.nav === "pathways") ||
      (page === "big-five" && link.dataset.nav === "overseas") ||
      (page === "women" && link.dataset.nav === "women")
    ) {
      link.classList.add("is-active");
    }
  });
}

function setGlobalUpdatedLabel() {
  const node = document.querySelector("#globalUpdatedLabel");
  if (!node || !state.overview) {
    return;
  }

  node.textContent = t("common.updatedAt", { date: formatDate(state.overview.generated_at) });
}

function getSavedLanguage() {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === "en" ? "en" : "zh";
  } catch (error) {
    return "zh";
  }
}

function setSavedLanguage(language) {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch (error) {
    // Ignore storage failures and keep in-memory state only.
  }
}

function t(key, variables = {}) {
  const dictionary = UI_COPY[state.language] ?? UI_COPY.zh;
  const fallbackDictionary = UI_COPY.zh;
  let template = dictionary[key] ?? fallbackDictionary[key] ?? key;

  for (const [name, value] of Object.entries(variables)) {
    template = template.replaceAll(`{${name}}`, String(value));
  }

  return template;
}

function getLabel(map, key, fallback = "-") {
  if (key === undefined || key === null || key === "") {
    return fallback;
  }

  const entry = map[key];
  if (!entry) {
    return fallback ?? key;
  }

  return entry[state.language] ?? entry.zh ?? fallback ?? key;
}

function localizeText(value, fallback = "") {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const localized = value[state.language] ?? value.zh ?? value.en;
    return localized ?? fallback;
  }

  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  return String(value);
}

function getClubNameOverrides() {
  return state.overview?.club_name_overrides ?? {};
}

function translateClubSegment(segment, overrides = getClubNameOverrides()) {
  const value = String(segment ?? "").trim();
  if (!value) {
    return value;
  }

  if (overrides[value]) {
    return overrides[value];
  }

  const youthMatch = value.match(/^(.*)\s+Youth$/i);
  if (youthMatch) {
    const base = translateClubSegment(youthMatch[1], overrides);
    return base === youthMatch[1] ? `${base} Youth` : `${base}青年队`;
  }

  const reserveMatch = value.match(/^(.*)\s+II$/);
  if (reserveMatch) {
    const base = translateClubSegment(reserveMatch[1], overrides);
    return base === reserveMatch[1] ? `${base} II` : `${base}二队`;
  }

  const ageTeamMatch = value.match(/^(.*)\s+U-?(\d{2})$/i);
  if (ageTeamMatch) {
    const base = translateClubSegment(ageTeamMatch[1], overrides);
    return base === ageTeamMatch[1] ? `${base} U${ageTeamMatch[2]}` : `${base}U${ageTeamMatch[2]}队`;
  }

  return value;
}

function localizeClubName(value, language = state.language, overrides = getClubNameOverrides()) {
  const text = String(value ?? "").trim();
  if (!text || language === "en") {
    return text;
  }

  if (overrides[text]) {
    return overrides[text];
  }

  if (text.includes(" / ")) {
    return text
      .split(" / ")
      .map((segment) => translateClubSegment(segment, overrides))
      .join(" / ");
  }

  return translateClubSegment(text, overrides);
}

function formatClubName(value) {
  if (!value) {
    return t("common.pending");
  }

  return localizeClubName(value);
}

function applyPageMetadata() {
  const metadata = PAGE_METADATA[page];
  if (!metadata) {
    return;
  }

  document.title = t(metadata.title);
  const descriptionNode = document.querySelector('meta[name="description"]');
  if (descriptionNode) {
    descriptionNode.setAttribute("content", t(metadata.description));
  }
}

function applyStaticTranslations() {
  document.documentElement.lang = state.language === "en" ? "en" : "zh-CN";
  document.body.dataset.language = state.language;
  applyPageMetadata();

  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.setAttribute("placeholder", t(node.dataset.i18nPlaceholder));
  });

  document.querySelectorAll("[data-i18n-aria-label]").forEach((node) => {
    node.setAttribute("aria-label", t(node.dataset.i18nAriaLabel));
  });

  updateLanguageToggle();
}

function updateLanguageToggle() {
  const button = document.querySelector("#languageToggleButton");
  const value = document.querySelector("#languageToggleValue");
  if (!button || !value) {
    return;
  }

  const nextLanguage = state.language === "zh" ? "en" : "zh";
  value.textContent = nextLanguage === "en" ? "EN" : "中文";
  button.setAttribute(
    "aria-label",
    nextLanguage === "en" ? "Switch to English" : "切换到中文"
  );
}

function initializeLanguage() {
  state.language = getSavedLanguage();
  applyStaticTranslations();

  document.querySelector("#languageToggleButton")?.addEventListener("click", () => {
    const nextLanguage = state.language === "zh" ? "en" : "zh";
    setSavedLanguage(nextLanguage);
    window.location.reload();
  });
}

function getLocale() {
  return state.language === "en" ? "en-US" : "zh-CN";
}

function getSortLocale() {
  return state.language === "en" ? "en" : "zh-CN";
}

const COUNTRY_FLAG_CODES = {
  Afghanistan: "af", Albania: "al", Algeria: "dz", Argentina: "ar", Australia: "au", Austria: "at",
  Azerbaijan: "az", Bahrain: "bh", Bangladesh: "bd", Belarus: "by", Belgium: "be", Bhutan: "bt",
  "Bosnia and Herzegovina": "ba", Brazil: "br", "Brunei Darussalam": "bn", Cambodia: "kh", Cameroon: "cm",
  Canada: "ca", Chile: "cl", China: "cn", "China PR": "cn", CHN: "cn", Colombia: "co", "Costa Rica": "cr",
  "Côte d'Ivoire": "ci", "Ivory Coast": "ci", Croatia: "hr", Cuba: "cu", "Curaçao": "cw", Denmark: "dk",
  "DPR Korea": "kp", "Korea DPR": "kp", "Dominican Republic": "do", Ecuador: "ec", Egypt: "eg",
  England: "gb-eng", Fiji: "fj", Finland: "fi", France: "fr", Gabon: "ga", Germany: "de", Greece: "gr",
  Guam: "gu", "Guinea-Bissau": "gw", Haiti: "ht", Honduras: "hn", "Hong Kong, China": "hk", India: "in",
  Indonesia: "id", "IR Iran": "ir", Iran: "ir", Iraq: "iq", Israel: "il", Italy: "it", Jamaica: "jm",
  Japan: "jp", JPN: "jp", Jordan: "jo", "Korea Republic": "kr", KOR: "kr", "South Korea": "kr", Kuwait: "kw",
  "Kyrgyz Republic": "kg", Laos: "la", Lebanon: "lb", Macau: "mo", Malaysia: "my", Maldives: "mv", Mali: "ml",
  Mauritania: "mr", Mexico: "mx", Mongolia: "mn", Montenegro: "me", Morocco: "ma", Mozambique: "mz",
  Myanmar: "mm", Nepal: "np", Netherlands: "nl", "New Caledonia": "nc", "New Zealand": "nz", Nigeria: "ng",
  "Northern Ireland": "gb-nir", "Northern Mariana Islands": "mp", Norway: "no", Oman: "om", Pakistan: "pk",
  Palestine: "ps", Panama: "pa", Paraguay: "py", Peru: "pe", Philippines: "ph", Poland: "pl", Portugal: "pt",
  Qatar: "qa", "Republic of Ireland": "ie", Romania: "ro", Russia: "ru", "Saudi Arabia": "sa",
  Scotland: "gb-sct", Senegal: "sn", Serbia: "rs", "Sierra Leone": "sl", Singapore: "sg", Slovakia: "sk",
  Slovenia: "si", Spain: "es", "Sri Lanka": "lk", Sweden: "se", Switzerland: "ch", Syria: "sy", Tahiti: "pf",
  Tajikistan: "tj", Tanzania: "tz", Thailand: "th", "Trinidad and Tobago": "tt", Turkey: "tr", "Türkiye": "tr",
  Turkmenistan: "tm", Uganda: "ug", Ukraine: "ua", "United Arab Emirates": "ae", "United States": "us",
  USA: "us", Uruguay: "uy", Uzbekistan: "uz", Venezuela: "ve", Vietnam: "vn", Wales: "gb-wls", Yemen: "ye"
};

function formatCountryName(value) {
  if (!value) {
    return t("common.pending");
  }

  return COUNTRY_LABELS[state.language]?.[value] ?? COUNTRY_LABELS.zh[value] ?? value;
}

function resolveCountryFlagCodes(value) {
  const text = String(value ?? "").trim();
  if (!text) {
    return [];
  }

  const direct = COUNTRY_FLAG_CODES[text] ?? COUNTRY_FLAG_CODES[text.replace(/\s+U-?\d+$/i, "")];
  if (direct) {
    return [direct];
  }

  if (text.includes(" / ")) {
    const codes = text.split(" / ").map((part) => COUNTRY_FLAG_CODES[part.trim()]);
    return codes.every(Boolean) ? [...new Set(codes)].slice(0, 6) : [];
  }

  const region = text.includes(",") ? COUNTRY_FLAG_CODES[text.split(",").pop().trim()] : null;
  return region ? [region] : [];
}

function renderCountryFlag(value) {
  return resolveCountryFlagCodes(value)
    .map((code) => `<img class="flag-icon" src="./assets/flags/${code}.svg" alt="" width="20" height="15" loading="lazy" decoding="async">`)
    .join("");
}

function renderCountryLabel(value, label = formatCountryName(value)) {
  const flag = renderCountryFlag(value);
  return flag ? `<span class="country-label">${flag}${escapeHtml(label)}</span>` : escapeHtml(label);
}

let playerPhotoIndexSource = null;
let playerPhotoIndex = new Map();

function getPlayerPhotoIndex() {
  const registry = state.overview?.player_photos ?? null;
  if (registry !== playerPhotoIndexSource) {
    playerPhotoIndexSource = registry;
    playerPhotoIndex = new Map();
    for (const photo of registry?.photos ?? []) {
      for (const key of photo.entity_keys ?? []) {
        playerPhotoIndex.set(key, photo);
      }
    }
  }
  return playerPhotoIndex;
}

function findPlayerPhoto(keys) {
  const index = getPlayerPhotoIndex();
  for (const key of [keys].flat()) {
    if (key && index.has(key)) {
      return index.get(key);
    }
  }
  return null;
}

function getNameInitials(name) {
  const text = String(name ?? "").trim();
  if (!text) {
    return "?";
  }
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(text)) {
    return [...text.replace(/[\s·・]/g, "")][0];
  }
  return text
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function renderPlayerAvatar(keys, name, size = "sm") {
  const photo = findPlayerPhoto(keys);
  if (!photo) {
    return `<span class="player-avatar player-avatar-${size} player-avatar-placeholder" aria-hidden="true">${escapeHtml(getNameInitials(name))}</span>`;
  }
  const credit = t("photo.credit", { author: photo.author, license: photo.license });
  return `<img class="player-avatar player-avatar-${size}" src="./${escapeHtml(photo.src)}" alt="${escapeHtml(name)}" title="${escapeHtml(credit)}" loading="lazy" decoding="async">`;
}

function renderPlayerInfoboxImage(keys, name) {
  const photo = findPlayerPhoto(keys);
  if (!photo) {
    return "";
  }
  const license = photo.license_url
    ? `<a href="${escapeHtml(photo.license_url)}" target="_blank" rel="noreferrer">${escapeHtml(photo.license)}</a>`
    : escapeHtml(photo.license);
  return `
    <figure class="infobox-image">
      <a href="${escapeHtml(photo.commons_url)}" target="_blank" rel="noreferrer">
        <img src="./${escapeHtml(photo.src)}" alt="${escapeHtml(name)}" width="${Number(photo.width)}" height="${Number(photo.height)}" loading="lazy" decoding="async">
      </a>
      <figcaption>${escapeHtml(name)}<br><span class="photo-credit">${escapeHtml(photo.author)} · ${license} · <a href="${escapeHtml(photo.commons_url)}" target="_blank" rel="noreferrer">Wikimedia Commons</a></span></figcaption>
    </figure>
  `;
}

function formatPosition(value) {
  if (!value) {
    return t("players.card.positionPending");
  }

  return POSITION_LABELS[state.language]?.[value] ?? POSITION_LABELS.zh[value] ?? value;
}

function formatAge(value) {
  return t("common.age", { age: value });
}

function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

function uniqueNameValues(values) {
  const seen = new Set();
  const items = [];

  for (const value of values) {
    const name = String(value ?? "").trim();
    if (!name) {
      continue;
    }
    const normalized = normalize(name);
    if (seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    items.push(name);
  }

  return items;
}

function getPlayerNames(player) {
  const names = player.names ?? {};
  const englishName = String(names.en ?? player.name ?? "").trim();
  const localName = String(player.local_name ?? "").trim();
  const chineseName = String(names.zh ?? localName ?? englishName).trim() || englishName;
  const nativeName = String(names.native ?? localName ?? englishName).trim() || englishName;

  return {
    zh: chineseName,
    en: englishName,
    native: nativeName,
    ja: String(names.ja ?? "").trim(),
    ko: String(names.ko ?? "").trim()
  };
}

function getPlayerPrimaryName(player) {
  const names = getPlayerNames(player);
  if (state.language === "en") {
    return names.en || names.native || names.zh || player.name;
  }

  return names.zh || names.native || names.en || player.name;
}

function getPlayerSecondaryNames(player) {
  const primary = getPlayerPrimaryName(player);
  const names = getPlayerNames(player);
  const secondaryPool = state.language === "en" ? [names.zh, names.native] : [names.native, names.en];
  return uniqueNameValues(secondaryPool).filter((value) => normalize(value) !== normalize(primary));
}

function getPlayerNameVariants(player) {
  const names = getPlayerNames(player);
  return uniqueNameValues([
    player.name,
    player.local_name,
    names.zh,
    names.en,
    names.native,
    names.ja,
    names.ko
  ]);
}

function getPlayerNameMeta(player) {
  const names = getPlayerNames(player);
  const primary = getPlayerPrimaryName(player);
  const parts = [];

  if (names.zh && normalize(names.zh) !== normalize(primary)) {
    parts.push(t("playerDetail.nameMeta.zh", { value: names.zh }));
  }

  if (
    names.native &&
    normalize(names.native) !== normalize(primary) &&
    normalize(names.native) !== normalize(names.zh)
  ) {
    parts.push(t("playerDetail.nameMeta.native", { value: names.native }));
  }

  if (names.en && normalize(names.en) !== normalize(primary)) {
    parts.push(t("playerDetail.nameMeta.en", { value: names.en }));
  }

  return parts.join(" · ");
}

function getBirthYear(value) {
  return String(value ?? "").slice(0, 4) || t("common.pending");
}

function getPlayerCurrentTeamRaw(player) {
  const registrationCountry = normalizeCountry(player.registration_club?.country);
  const sameCountrySteps = (player.training_pathway ?? []).filter((step) => {
    const stepCountry = normalizeCountry(step.country);
    return registrationCountry ? stepCountry === registrationCountry : true;
  });

  return sameCountrySteps[sameCountrySteps.length - 1]?.organization ?? player.registration_club?.name ?? "";
}

function getPlayerRegistrationStep(player) {
  return (player.training_pathway ?? []).find((step) =>
    normalize(step.stage_label).includes("报名归属") || normalize(step.stage_label).includes("registration")
  );
}

function extractSquadLabel(value) {
  const text = String(value ?? "").trim();
  if (!text) {
    return "";
  }

  const match = text.match(/\b(U-?\d{2}|II|Youth)\b/i);
  if (!match) {
    return "";
  }

  return match[1].replace("U-", "U");
}

function getPlayerAffiliation(player) {
  const currentTeamRaw = getPlayerCurrentTeamRaw(player);
  const registrationStep = getPlayerRegistrationStep(player);
  const parentClubRaw = registrationStep?.organization ?? player.registration_club?.name ?? currentTeamRaw;
  const squadLabel = extractSquadLabel(currentTeamRaw);
  const explicitParent = player.registration_club?.parent_organization?.name ?? "";
  const educationPartner = player.registration_club?.education_partner?.name ?? "";
  const organizationType = player.registration_club?.organization_type ?? "";
  const isTournamentSnapshot = player.registration_club?.status === "tournament-snapshot";
  const registrationAsOf = player.registration_club?.as_of ?? "";
  const formattedTeam = formatClubName(currentTeamRaw || t("common.pending"));
  const currentTeam = isTournamentSnapshot
    ? state.language === "en"
      ? `${formattedTeam} (as of ${formatDate(registrationAsOf)})`
      : `${formattedTeam}（截至 ${formatDate(registrationAsOf)}）`
    : formattedTeam;
  const directoryTeam = isTournamentSnapshot
    ? state.language === "en"
      ? `Tournament registration: ${currentTeam}`
      : `赛事报名归属：${currentTeam}`
    : currentTeam;

  return {
    currentTeamRaw,
    currentTeam,
    directoryTeam,
    parentClubRaw,
    parentClub: formatClubName(parentClubRaw || t("common.pending")),
    squadLabel: squadLabel || t("common.pending"),
    system: formatLeagueSystem(player.currentLeagueSystem),
    organizationType,
    organizationTypeLabel: getLabel(ORGANIZATION_TYPE_LABELS, organizationType, t("common.pending")),
    explicitParent: explicitParent ? formatClubName(explicitParent) : "",
    educationPartner: educationPartner ? formatClubName(educationPartner) : "",
    isTournamentSnapshot,
    registrationAsOf
  };
}

function collectPlayerMilestones(player) {
  return (player.tournament_participation ?? [])
    .map((entry) => localizeText(entry.headline))
    .filter(Boolean);
}

function buildPlayerHeroSummary(player, affiliation) {
  const birthYear = getBirthYear(player.birth_date);
  const lead = state.language === "en"
    ? `${formatCountryName(player.country)} · born ${birthYear} · ${formatPosition(player.primary_position)}`
    : `${formatCountryName(player.country)} · ${birthYear} 年生 · ${formatPosition(player.primary_position)}`;

  const fragments = [];
  if ((player.focus_tags ?? []).includes("donglu-football-boys")) {
    fragments.push(state.language === "en" ? "has a China Football Boys background" : "曾有中国足球小将经历");
  }

  const narrativeStep =
    (player.training_pathway ?? []).find((step) => /成长|青训|出身/.test(localizeText(step.stage_label))) ?? null;
  if (narrativeStep) {
    fragments.push(
      state.language === "en"
        ? `developed in ${formatClubName(narrativeStep.organization)}`
        : `成长于${formatClubName(narrativeStep.organization)}`
    );
  }

  const tail = affiliation.isTournamentSnapshot
    ? state.language === "en"
      ? `AFC tournament registration: ${affiliation.currentTeam}`
      : `AFC 赛事报名归属为${affiliation.currentTeam}`
    : state.language === "en"
      ? `currently with ${affiliation.currentTeam}`
      : `现属${affiliation.currentTeam}`;

  if (fragments.length === 0) {
    return state.language === "en" ? `${lead}. ${tail}.` : `${lead}。${tail}。`;
  }

  const clause = fragments.join(state.language === "en" ? ", " : "，");
  const normalizedClause =
    state.language === "en" ? `${clause.charAt(0).toUpperCase()}${clause.slice(1)}` : clause;

  return state.language === "en"
    ? `${lead}. ${normalizedClause}, ${tail}.`
    : `${lead}。${normalizedClause}，${tail}。`;
}

function formatTagList(tags) {
  return (tags ?? []).map(formatTag).join(" / ") || t("common.noTags");
}

function formatParticipationStatLine(entry) {
  const parts = [];
  if (entry.appearances !== null && entry.appearances !== undefined) {
    parts.push(state.language === "en" ? `${entry.appearances} apps` : `${entry.appearances} 场`);
  }
  if (entry.starts !== null && entry.starts !== undefined) {
    parts.push(state.language === "en" ? `${entry.starts} starts` : `${entry.starts} 次首发`);
  }
  if (entry.substitute_appearances !== null && entry.substitute_appearances !== undefined) {
    parts.push(state.language === "en" ? `${entry.substitute_appearances} sub apps` : `${entry.substitute_appearances} 次替补`);
  }
  if (entry.goals !== null && entry.goals !== undefined) {
    parts.push(state.language === "en" ? `${entry.goals} goals` : `${entry.goals} 球`);
  }
  if (entry.minutes !== null && entry.minutes !== undefined) {
    parts.push(state.language === "en" ? `${entry.minutes} mins` : `${entry.minutes} 分钟`);
  }
  if (entry.yellow_cards !== null && entry.yellow_cards !== undefined) {
    parts.push(state.language === "en" ? `${entry.yellow_cards} yellow` : `${entry.yellow_cards} 黄牌`);
  }
  if (entry.red_cards !== null && entry.red_cards !== undefined) {
    parts.push(state.language === "en" ? `${entry.red_cards} red` : `${entry.red_cards} 红牌`);
  }
  return parts.join(" · ") || t("playerDetail.participation.statsPending");
}

function formatCompetitionLevel(value) {
  const labels = {
    "senior-top-flight": { zh: "成年顶级联赛", en: "senior top flight" },
    "senior-second-tier": { zh: "成年第二级联赛", en: "senior second tier" },
    "senior-third-tier": { zh: "成年第三级联赛", en: "senior third tier" },
    "senior-cup": { zh: "成年杯赛", en: "senior cup" },
    "youth-u21": { zh: "U21 青年联赛", en: "U21 youth league" },
    "senior-amateur-fourth-tier": { zh: "成年业余第四级联赛", en: "senior amateur fourth tier" }
  };
  return labels[value]?.[state.language] ?? value ?? "-";
}

function formatDate(value) {
  return formatIsoDate(value, { locale: getLocale(), language: state.language });
}

function formatRange(range) {
  if (!range?.start && !range?.end) {
    return t("common.pending");
  }
  return `${formatDate(range.start)} - ${range.end ? formatDate(range.end) : getLabel(STATUS_LABELS, "in-progress")}`;
}

function getAge(birthDate, asOfDate) {
  const birth = new Date(`${birthDate}T00:00:00Z`);
  const asOf = new Date(`${asOfDate}T00:00:00Z`);
  let age = asOf.getUTCFullYear() - birth.getUTCFullYear();
  const monthDiff = asOf.getUTCMonth() - birth.getUTCMonth();
  const dayDiff = asOf.getUTCDate() - birth.getUTCDate();

  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    age -= 1;
  }

  return age;
}

function uniqueValues(values) {
  return [...new Set(values.filter(Boolean))].sort((left, right) =>
    left.localeCompare(right, getSortLocale())
  );
}

function summarizePathway(pathway) {
  if (!Array.isArray(pathway) || pathway.length === 0) {
    return t("common.pending");
  }

  return pathway
    .map((step) => `${localizeText(step.stage_label)}: ${formatClubName(step.organization)}`)
    .join(" / ");
}

function getDomesticOriginStep(pathway, country) {
  if (!Array.isArray(pathway) || pathway.length === 0) {
    return null;
  }

  const normalizedCountry = normalizeCountry(country);
  const clubSteps = pathway.filter((step) => !isNationalTeamStep(step, country));
  return (
    clubSteps.find((step) => normalizeCountry(step.country) === normalizedCountry) ??
    clubSteps.find((step) => normalize(step.stage_label).includes("国内")) ??
    null
  );
}

function getLatestForeignPathwayStep(pathway, country) {
  if (!Array.isArray(pathway) || pathway.length === 0) {
    return null;
  }

  const normalizedCountry = normalizeCountry(country);
  const foreignSteps = pathway.filter((step) => {
    const stepCountry = normalizeCountry(step.country);
    return stepCountry && stepCountry !== normalizedCountry;
  });

  return foreignSteps[foreignSteps.length - 1] ?? null;
}

function inferPathwayTeamBand(step) {
  const text = [step?.organization ?? "", localizeText(step?.stage_label, "")].join(" ");
  const uMatch = text.match(/\bU[\s-]?(\d{2})([AB])?\b/i);
  if (uMatch) {
    return `U${uMatch[1]}${(uMatch[2] ?? "").toUpperCase()}`;
  }

  const cadetMatch = text.match(/\bCadet(?:e)?\s*([AB])\b/i);
  if (cadetMatch) {
    return `Cadet ${cadetMatch[1].toUpperCase()}`;
  }

  const juvenilMatch = text.match(/\bJuvenil\s*([AB])\b/i);
  if (juvenilMatch) {
    return `Juvenil ${juvenilMatch[1].toUpperCase()}`;
  }

  if (/青年队/.test(text)) {
    return t("playerDetail.pathway.youthTeam");
  }

  if (/青训|youth/i.test(text)) {
    return t("playerDetail.pathway.youthSetup");
  }

  return "";
}

function buildPathwayMetaLabels(step) {
  const labels = [];
  const seen = new Set();

  const push = (value) => {
    const label = typeof value === "string" ? value : localizeText(value, "");
    if (!label) {
      return;
    }

    const key = normalize(label);
    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    labels.push(label);
  };

  push(formatCountryName(step?.country ?? t("playerDetail.pathway.countryPending")));
  push(inferPathwayTeamBand(step));
  for (const item of step?.pathway_meta ?? []) {
    push(item);
  }

  return labels;
}

function cleanStageLabel(value) {
  return String(localizeText(value) ?? "")
    .replace(/报名归属/g, "赛事报名归属")
    .replace(/口径/g, "")
    .replace(/节点/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatOverseasPathSummary(step) {
  if (!step) {
    return t("common.pending");
  }

  const label = cleanStageLabel(step.stage_label);
  const organization = formatClubName(step.organization);
  return label ? `${label} · ${organization}` : organization;
}

function getCountryPlayerLabel(country) {
  return t("home.overseasSummary.playerGroup", { country: formatCountryName(country) });
}

function getFocusTournamentLatestNote(tournament) {
  const notes = tournament.notes ?? [];
  return (
    notes.find((note) => /中国|China/i.test(localizeText(note))) ??
    notes[0] ??
    localizeText(tournament.headline)
  );
}

function formatStatus(status) {
  return getLabel(STATUS_LABELS, status, status ?? "-");
}

function formatChinaStatus(status) {
  return getLabel(CHINA_STATUS_LABELS, status, status ?? "-");
}

function formatTournamentHistoryStage(stage) {
  return getLabel(TOURNAMENT_HISTORY_STAGE_LABELS, stage, stage ?? "-");
}

function formatContributionType(type) {
  return getLabel(CONTRIBUTION_TYPE_LABELS, type, type ?? "-");
}

function formatContributionRole(role) {
  return getLabel(CONTRIBUTION_ROLE_LABELS, role, role ?? "-");
}

function formatLevelTag(level) {
  return getLabel(LEVEL_LABELS, level, level);
}

function formatBucket(bucket) {
  return getLabel(BUCKET_LABELS, bucket, bucket ?? "-");
}

function formatOverseasTeamLevel(teamLevel) {
  return getLabel(OVERSEAS_TEAM_LEVEL_LABELS, teamLevel, teamLevel ?? "-");
}

function formatOverseasStatus(status) {
  return getLabel(OVERSEAS_STATUS_LABELS, status, status ?? "-");
}

function formatAgeBand(ageBand) {
  return getLabel(AGE_BAND_LABELS, ageBand, ageBand ?? "-");
}

function formatLeagueSystem(value) {
  if (!value) {
    return t("common.pending");
  }

  if (LEAGUE_LABELS[value]) {
    return LEAGUE_LABELS[value][state.language] ?? LEAGUE_LABELS[value].zh;
  }

  if (value.endsWith(" academy")) {
    return state.language === "en"
      ? `${value.replace(/ academy$/, "")} academy`
      : `${value.replace(/ academy$/, "")} 青训体系`;
  }

  if (value.endsWith(" pro system")) {
    return state.language === "en"
      ? value
      : `${value.replace(/ pro system$/, "")} 职业体系`;
  }

  return value ?? "-";
}

function inferLeagueSystem(player, bucket) {
  if (player.league_system_override) {
    return player.league_system_override;
  }

  const clubName = player.registration_club?.name ?? "";
  const clubCountry = player.registration_club?.country ?? "";

  if (chineseSuperLeagueClubs.has(clubName)) {
    return "Chinese Super League";
  }

  if (chinaLeagueOneClubs.has(clubName)) {
    return "China League One";
  }

  if (/High School/i.test(clubName)) {
    return "High school football";
  }

  if (/University/i.test(clubName)) {
    return "University football";
  }

  if (bucket === "big-five") return "Europe big five";
  if (bucket === "big-five-youth") return "Europe big five academy";
  if (bucket === "big-five-lower-tier") return "Europe big five lower-tier";
  if (bucket === "unknown") return "待补";

  if (/Youth/i.test(clubName) || /\bU(?:17|18|19)\b/.test(clubName) || /SC U-18/i.test(clubName)) {
    return `${clubCountry || "Youth"} academy`;
  }

  if (clubCountry === "Japan") {
    return "Japan pro system";
  }

  if (clubCountry === "Korea Republic") {
    return "Korea pro system";
  }

  if (clubCountry === "China") {
    return "China domestic system";
  }

  const region = getRegionBucket(clubCountry);
  if (region === "europe-other") {
    return "Europe other";
  }

  if (region === "asia-other") {
    return "Asia other";
  }

  if (clubCountry) {
    return `${clubCountry} pro system`;
  }

  return "待补";
}

function inferOverseasTeamLevelFromEvidence(clubName, affiliationText, evidenceText) {
  const club = String(clubName ?? "");
  const affiliation = [club, affiliationText].filter(Boolean).join(" ");
  const evidence = [affiliation, evidenceText].filter(Boolean).join(" ");

  if (/\bU[- ]?(?:15|16|17|18|19)(?:[AB])?\b|Youth|Academy|Juvenil|Cadet|青年队|青训/i.test(affiliation)) {
    return "u19-youth";
  }

  if (
    /\bU[- ]?(?:21|23)(?:[AB])?\b|\bReserve(?:s)?\b|\bII\b|二队|预备队|B队/i.test(affiliation) ||
    /\b[A-Z]{2,}FC2\b/.test(club)
  ) {
    return "u21-u23";
  }

  const isAmbiguous =
    /仍需|待(?:确认|核实|跟进)|未(?:确认|核实)|需要.{0,12}(?:确认|核实|跟进)|needs?.{0,20}(?:verification|confirmation|follow-up)|not (?:yet )?(?:confirmed|verified)/i.test(
      evidence
    );
  if (isAmbiguous) {
    return "unknown";
  }

  if (
    /一线队|职业一线|\bfirst[- ]team\b|\bsenior (?:team|squad)\b|official squad profile|顶级联赛|top[- ]flight|Premier League|LaLiga|Bundesliga|Serie A|Ligue 1|Eredivisie|Primeira Liga|Liga Portugal|Austrian Bundesliga|Belgian Pro League|Danish Superliga|S[üu]per Lig|Scottish Premiership|EFL Championship|J[123] League|K League|葡超|荷甲|奥超|丹超|土超|德乙|职业联赛实际比赛/i.test(
      evidence
    )
  ) {
    return "first-team";
  }

  return "unknown";
}

function inferOverseasTeamLevel(player) {
  if (!hasForeignRegistration(player)) {
    return "unknown";
  }

  const clubName = player.registration_club?.name ?? "";
  const currentForeignStep = getLatestForeignPathwayStep(player.training_pathway, player.country);
  // A national U17/U23 registration label describes the tournament, not the club squad.
  const stage = JSON.stringify(currentForeignStep?.stage_label ?? "");
  const affiliationText = [
    currentForeignStep?.organization,
    /AFC\b.*\bregistration|赛事报名|亚洲杯报名/i.test(stage) ? "" : stage
  ]
    .filter(Boolean)
    .join(" ");
  const evidenceText = [player.registration_club?.note, currentForeignStep?.note, player.verification?.notes]
    .map((value) => JSON.stringify(value ?? ""))
    .join(" ");

  return inferOverseasTeamLevelFromEvidence(clubName, affiliationText, evidenceText);
}

function inferHistoricalOverseasTeamLevel(record) {
  const evidenceText = [record.league, record.appearance_label, record.summary, ...(record.notes ?? [])]
    .map((value) => JSON.stringify(value ?? ""))
    .join(" ");
  const inferredLevel = inferOverseasTeamLevelFromEvidence(record.club, record.club, evidenceText);
  return inferredLevel === "unknown" && record.bucket === "big-five"
    ? "first-team"
    : inferredLevel;
}

function collectPlayerContributions(player, overview) {
  const nameSet = new Set(getPlayerNameVariants(player).map((entry) => normalize(entry)));
  const items = [];

  for (const tournament of overview.tournament_archive) {
    for (const match of tournament.china_matches ?? []) {
      for (const contribution of match.china_contributions ?? []) {
        const matchedById = contribution.player_id && contribution.player_id === player.id;
        const matchedByName = nameSet.has(normalize(contribution.player));

        if (!matchedById && !matchedByName) {
          continue;
        }

        items.push({
          tournamentId: tournament.id,
          tournament: tournament.competition_name,
          date: match.date,
          stage: match.stage,
          opponent: match.opponent,
          score: buildScore(match),
          type: contribution.type,
          player_id: contribution.player_id,
          player: contribution.player,
          minute: contribution.minute,
          role: contribution.role
        });
      }
    }
  }

  return items.sort((left, right) => right.date.localeCompare(left.date));
}

function buildScore(match) {
  if (match.score_for === null || match.score_against === null) {
    return state.language === "en" ? "TBD" : "待定";
  }
  return `${match.score_for}-${match.score_against}`;
}

function buildPlayerSearchBlob(player, currentLeagueSystem) {
  const tagLabels = (player.focus_tags ?? []).flatMap((tag) => {
    const preset = TAG_LABELS[tag];
    return preset ? [tag, preset.zh, preset.en] : [tag];
  });
  const participationLabels = (player.tournament_participation ?? []).flatMap((entry) => [
    entry.competition_id,
    entry.label,
    entry.team,
    getTournamentDisplayName(entry.competition_id)
  ]);

  return [
    ...getPlayerNameVariants(player),
    player.country,
    formatCountryName(player.country),
    player.registration_club?.name,
    localizeClubName(player.registration_club?.name, "zh", state.overview?.club_name_overrides ?? {}),
    player.registration_club?.country,
    formatCountryName(player.registration_club?.country),
    formatPosition(player.primary_position),
    currentLeagueSystem,
    ...tagLabels,
    ...participationLabels,
    ...(player.training_pathway ?? []).flatMap((item) => [
      item.organization,
      localizeClubName(item.organization, "zh", state.overview?.club_name_overrides ?? {})
    ])
  ]
    .filter(Boolean)
    .join(" ");
}

function buildPlayerDetailUrl(id) {
  return `./player.html?id=${encodeURIComponent(id)}`;
}

function buildDossierPlayerDetailUrl(dossierId, profileId) {
  return `./dossier-player.html?dossier=${encodeURIComponent(dossierId)}&id=${encodeURIComponent(profileId)}`;
}

function buildTournamentDetailUrl(id) {
  return `./tournament.html?id=${encodeURIComponent(id)}`;
}

function buildPlayerTagUrl(tag) {
  return `./players.html?tag=${encodeURIComponent(tag)}`;
}

function getArchiveTournamentById(id) {
  return state.overview?.tournament_archive.find((tournament) => tournament.id === id) ?? null;
}

function hasArchiveTournament(id) {
  return Boolean(getArchiveTournamentById(id));
}

function getFocusTournamentById(id) {
  return state.overview?.tournaments.find((tournament) => tournament.id === id) ?? null;
}

function hasTournamentDetail(id) {
  return Boolean(getArchiveTournamentById(id) || getFocusTournamentById(id));
}

function getProjectById(id) {
  return state.overview?.projects?.find((project) => project.id === id) ?? null;
}

function getDossierById(id) {
  return state.overview?.dossiers?.find((dossier) => dossier.id === id) ?? null;
}

function renderDossierPlayer(player, member = null, dossier = null) {
  const status = player.current_status ?? {
    category: "needs-review",
    organization: "-",
    role: "player",
    as_of: "",
    confidence: "low"
  };
  const nameMarkup = player.player_id
    ? `<a class="inline-link" href="${buildPlayerDetailUrl(player.player_id)}">${escapeHtml(player.local_name)}</a>`
    : escapeHtml(player.local_name);
  const projectProfile = (dossier?.external_player_profiles ?? []).find(
    (profile) => profile.person_id === player.id
  );
  return `
    <article class="academy-player-card">
      <div class="academy-player-heading">
        ${renderPlayerAvatar([`dossier:${player.id}`, player.player_id ? `player:${player.player_id}` : ""], player.local_name || player.name, "md")}
        <div>
          <h4>${nameMarkup}</h4>
          <p class="small-note">${escapeHtml(player.name)} · ${escapeHtml(localizeText(player.role))}</p>
        </div>
        <span class="chip academy-status-${escapeHtml(status.category)}">${escapeHtml(getLabel(ACADEMY_CURRENT_STATUS_LABELS, status.category, status.category))}</span>
      </div>
      <p><strong>${escapeHtml(formatClubName(status.organization))}</strong></p>
      <p>${escapeHtml(localizeText(player.note))}</p>
      ${member ? `<p class="small-note">${escapeHtml(t("dossier.generations.relationship", { value: getLabel(DOSSIER_MEMBER_RELATIONSHIP_LABELS, member.relationship, member.relationship) }))}</p>` : ""}
      <div class="academy-player-footer">
        <span class="small-note">${status.as_of ? escapeHtml(t("dossier.player.asOf", { date: formatDate(status.as_of) })) : "-"} · ${escapeHtml(getLabel(SOURCE_LAYER_CONFIDENCE_LABELS, status.confidence, status.confidence))}</span>
        ${status.source_url ? `<a class="inline-link" href="${escapeHtml(status.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("dossier.player.source"))}</a>` : ""}
        ${player.player_id ? `<a class="inline-link" href="${buildPlayerDetailUrl(player.player_id)}">${escapeHtml(t("dossier.player.profile"))}</a>` : ""}
        ${projectProfile ? `<a class="inline-link" href="${buildDossierPlayerDetailUrl(dossier.id, projectProfile.id)}">${escapeHtml(t("dossier.player.projectProfile"))}</a>` : ""}
        ${player.story_id ? `<a class="inline-link" href="./story.html?id=${encodeURIComponent(player.story_id)}">${escapeHtml(t("stories.link.open"))}</a>` : ""}
      </div>
    </article>
  `;
}

function renderDossierGeneration(view, dossier) {
  const personById = new Map((dossier.people ?? []).map((person) => [person.id, person]));
  const entries = view.members
    ? view.members.map((member) => ({ member, player: personById.get(member.person_id) })).filter((entry) => entry.player)
    : (view.players ?? []).map((player) => ({ member: null, player }));
  const counting = view.counting;
  const programme = view.program_status;
  return `
    <article class="academy-generation-card">
      <div class="section-head compact-head">
        <div>
          <div class="chip-row">
            <span class="chip">${escapeHtml(view.confidence ?? "-")}</span>
            <span class="chip">${escapeHtml(t("dossier.generations.players", { count: entries.length }))}</span>
          </div>
          <h3>${escapeHtml(localizeText(view.name))}</h3>
        </div>
      </div>
      <p>${escapeHtml(localizeText(view.description))}</p>
      ${counting ? `<p class="small-note">${escapeHtml(t("dossier.generations.counts", { reported: counting.reported_count ?? "-", listed: counting.listed_count, verified: counting.verified_people_count, review: counting.needs_review_count }))}</p><p class="small-note">${escapeHtml(localizeText(counting.note))}</p>` : ""}
      ${
        programme
          ? `<div class="academy-program-card">
              <span class="chip">${escapeHtml(getLabel(ACADEMY_CURRENT_STATUS_LABELS, programme.category, programme.category))}</span>
              <h4>${escapeHtml(formatClubName(programme.organization))}</h4>
              <p>${escapeHtml(t("dossier.program.coach", { value: programme.head_coach }))}</p>
              <p>${escapeHtml(t("dossier.program.ageGroups", { value: programme.age_groups.join(" / ") }))}</p>
              <a class="inline-link" href="${escapeHtml(programme.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(programme.source_label)}</a>
            </div>`
          : ""
      }
      ${entries.length > 0 ? `<div class="academy-player-grid">${entries.map(({ player, member }) => renderDossierPlayer(player, member, dossier)).join("")}</div>` : `<div class="empty-inline">${escapeHtml(t("dossier.generations.empty"))}</div>`}
    </article>
  `;
}

function renderDossierExternalProfiles(dossier) {
  const section = document.querySelector("#dossierExternalProfilesSection");
  const filters = document.querySelector("#dossierExternalProfileFilters");
  const meta = document.querySelector("#dossierExternalProfileMeta");
  const container = document.querySelector("#dossierExternalProfiles");
  const profiles = dossier.external_player_profiles ?? [];
  if (!section || !filters || !meta || !container || profiles.length === 0) {
    if (section) section.hidden = true;
    return;
  }

  const filterOptions = [
    { value: "all", label: t("dossier.externalProfiles.all") },
    ...["2009", "2010", "2012", "2013", "2014", "2015"].map((year) => ({
      value: year,
      label: `${year}队`
    })),
    { value: "pending", label: t("dossier.externalProfiles.pending") }
  ];
  if (!filterOptions.some((option) => option.value === state.dossierProfileFilter)) {
    state.dossierProfileFilter = "all";
  }

  const visibleProfiles = profiles.filter((profile) => {
    if (state.dossierProfileFilter === "all") return true;
    if (state.dossierProfileFilter === "pending") return !profile.birth_year;
    return profile.birth_year === state.dossierProfileFilter;
  });
  const personById = new Map((dossier.people ?? []).map((person) => [person.id, person]));

  filters.innerHTML = filterOptions
    .map(
      (option) => `
        <button
          class="chip profile-filter-button${option.value === state.dossierProfileFilter ? " is-active" : ""}"
          type="button"
          data-dossier-profile-filter="${escapeHtml(option.value)}"
        >${escapeHtml(option.label)}</button>
      `
    )
    .join("");
  meta.textContent = t("dossier.externalProfiles.meta", {
    count: visibleProfiles.length,
    total: profiles.length
  });
  container.innerHTML = visibleProfiles
    .map((profile) => {
      const person = personById.get(profile.person_id);
      return `
        <article class="academy-player-card external-profile-card">
          <div class="academy-player-heading">
            <div>
              <h4>${escapeHtml(profile.display_name)}</h4>
              <p class="small-note">${escapeHtml(profile.birth_year ?? t("common.pending"))} · ${escapeHtml(profile.position ?? person?.role ?? t("common.pending"))}</p>
            </div>
            <span class="chip">${escapeHtml(profile.squad)}</span>
          </div>
          <p>${escapeHtml(profile.representative_experience)}</p>
          ${profile.player_id ? `<p class="small-note profile-linked-note">${escapeHtml(t("dossier.externalProfiles.linked"))}</p>` : ""}
          <div class="academy-player-footer">
            <a class="inline-link" href="${buildDossierPlayerDetailUrl(dossier.id, profile.id)}">${escapeHtml(t("dossier.externalProfiles.open"))}</a>
          </div>
        </article>
      `;
    })
    .join("");

  filters.querySelectorAll("[data-dossier-profile-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.dossierProfileFilter = button.dataset.dossierProfileFilter;
      renderDossierExternalProfiles(dossier);
    });
  });
  section.hidden = false;
}

function formatDossierStat(value) {
  return value === null || value === undefined ? t("common.pending") : String(value);
}

function renderDossierPlayerStatsTable(rows, personById, fallbackCompetition = "") {
  if (!rows.length) return `<p class="small-note">${escapeHtml(t("dossier.clubDevelopment.noRows"))}</p>`;
  return `
    <div class="dossier-table-wrap">
      <table class="dossier-data-table">
        <thead><tr>
          <th>${escapeHtml(t("dossier.clubDevelopment.player"))}</th>
          <th>${escapeHtml(t("dossier.clubDevelopment.competition"))}</th>
          <th>${escapeHtml(t("dossier.clubDevelopment.appearances"))}</th>
          <th>${escapeHtml(t("dossier.clubDevelopment.starts"))}</th>
          <th>${escapeHtml(t("dossier.clubDevelopment.minutes"))}</th>
          <th>${escapeHtml(t("dossier.clubDevelopment.goals"))}</th>
        </tr></thead>
        <tbody>${rows.map((row) => {
          const person = personById.get(row.person_id);
          const name = person?.local_name ?? person?.name ?? row.person_id;
          return `<tr>
            <td><a href="${escapeHtml(row.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(name)}</a></td>
            <td>${escapeHtml(row.competition ?? fallbackCompetition)}</td>
            <td>${escapeHtml(formatDossierStat(row.appearances))}</td>
            <td>${escapeHtml(formatDossierStat(row.starts))}</td>
            <td>${escapeHtml(formatDossierStat(row.minutes))}</td>
            <td>${escapeHtml(formatDossierStat(row.goals))}</td>
          </tr>`;
        }).join("")}</tbody>
      </table>
    </div>
  `;
}

function renderDossierClubDevelopment(dossier) {
  const section = document.querySelector("#dossierClubDevelopmentSection");
  const container = document.querySelector("#dossierClubDevelopment");
  const snapshots = dossier.season_snapshots ?? [];
  const ladder = dossier.development_ladder ?? [];
  if (!section || !container || (snapshots.length === 0 && ladder.length === 0)) {
    if (section) section.hidden = true;
    return;
  }

  const personById = new Map((dossier.people ?? []).map((person) => [person.id, person]));
  const ladderMarkup = ladder.length ? `
    <section class="dossier-club-block">
      <h3>${escapeHtml(t("dossier.clubDevelopment.ladder"))}</h3>
      <div class="dossier-ladder-grid">${ladder.map((item) => `
        <article class="dossier-ladder-card">
          <div class="chip-row"><span class="chip">${escapeHtml(item.status)}</span></div>
          <h4>${escapeHtml(item.name)}</h4>
          <p>${escapeHtml(item.note)}</p>
          <a class="inline-link" href="${escapeHtml(item.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("dossier.player.source"))}</a>
        </article>
      `).join("")}</div>
    </section>
  ` : "";

  const snapshotMarkup = snapshots.map((snapshot) => {
    const youth = snapshot.u21_team;
    const usage = snapshot.first_team_u21_usage;
    const record = youth.record;
    const recordParts = record ? [
      record.rank !== null && record.rank !== undefined ? `#${record.rank} ${record.rank_scope ?? ""}`.trim() : null,
      record.played !== null && record.played !== undefined ? `${record.played}场` : null,
      record.wins !== null && record.wins !== undefined ? `${record.wins}胜` : null,
      record.draws !== null && record.draws !== undefined ? `${record.draws}平` : null,
      record.losses !== null && record.losses !== undefined ? `${record.losses}负` : null,
      record.goals_for !== null && record.goals_for !== undefined && record.goals_against !== null && record.goals_against !== undefined ? `${record.goals_for}:${record.goals_against}` : null,
      record.points !== null && record.points !== undefined ? `${record.points}分` : null
    ].filter(Boolean) : [];
    const promotions = snapshot.promotions.map((promotion) => {
      const person = personById.get(promotion.person_id);
      return `<li><a href="${escapeHtml(promotion.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(person?.local_name ?? person?.name ?? promotion.person_id)}</a> · ${escapeHtml(formatDate(promotion.date))} · ${escapeHtml(promotion.status)} · ${escapeHtml(t("dossier.clubDevelopment.appearances"))} ${escapeHtml(formatDossierStat(promotion.first_team_appearances))}</li>`;
    }).join("");
    return `
      <article class="story-card dossier-season-card">
        <div class="academy-player-heading">
          <div>
            <h3>${escapeHtml(String(snapshot.season))}</h3>
            <p class="small-note">${escapeHtml(t("dossier.clubDevelopment.asOf", { date: snapshot.as_of }))}</p>
          </div>
          <span class="chip">${escapeHtml(t(`dossier.metrics.coverage.${youth.coverage}`))}</span>
        </div>
        <p class="dossier-edition-snapshot">${escapeHtml(t("dossier.clubDevelopment.cutoff", { date: snapshot.u21_eligibility_birth_date }))}</p>
        <section class="dossier-edition-group">
          <h4>${escapeHtml(t("dossier.clubDevelopment.u21Team"))}</h4>
          <p><strong>${escapeHtml(youth.competition)}</strong></p>
          <p>${escapeHtml(t("dossier.clubDevelopment.record"))}：${escapeHtml(recordParts.join(" · ") || t("common.pending"))}</p>
          <p class="small-note">${escapeHtml(youth.note)}</p>
        </section>
        <section class="dossier-edition-group">
          <h4>${escapeHtml(t("dossier.clubDevelopment.u21Players"))}</h4>
          ${renderDossierPlayerStatsTable(youth.player_stats, personById, youth.competition)}
        </section>
        <section class="dossier-edition-group">
          <h4>${escapeHtml(t("dossier.clubDevelopment.firstTeam"))}</h4>
          ${renderDossierPlayerStatsTable(usage.rows, personById)}
          <p class="small-note">${escapeHtml(usage.note)}</p>
        </section>
        <section class="dossier-edition-group">
          <h4>${escapeHtml(t("dossier.clubDevelopment.promotions"))}</h4>
          ${promotions ? `<ul class="mini-bullet-list">${promotions}</ul>` : `<p class="small-note">${escapeHtml(t("dossier.clubDevelopment.noRows"))}</p>`}
        </section>
      </article>
    `;
  }).join("");

  container.innerHTML = `${ladderMarkup}<div class="dossier-season-grid">${snapshotMarkup}</div>`;
  section.hidden = false;
}

function renderDossierDetailPage() {
  const params = new URLSearchParams(window.location.search);
  const dossier = getDossierById(params.get("id"));
  const hero = document.querySelector("#dossierHero");
  const body = document.querySelector("#dossierBody");
  if (!dossier || !hero || !body) {
    if (hero) {
      hero.innerHTML = `<div class="hero-copy"><p class="eyebrow">${escapeHtml(t("dossier.hero.eyebrow"))}</p><h1>${escapeHtml(t("dossier.notFound.title"))}</h1><p class="hero-text">${escapeHtml(t("dossier.notFound.text"))}</p></div>`;
    }
    return;
  }

  const stats = dossier.headline_stats ?? {};
  document.title = `${dossier.name} | ${t("dossier.breadcrumb.detail")}`;
  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">${escapeHtml(t("dossier.hero.eyebrow"))}</p>
      <h1>${escapeHtml(dossier.name)}</h1>
      <p class="hero-text">${escapeHtml(localizeText(dossier.summary))}</p>
      <div class="chip-row">
        <span class="chip">${escapeHtml(formatStatus(dossier.status))}</span>
        <span class="chip">${escapeHtml(t("dossier.hero.lastReviewed", { date: formatDate(dossier.last_reviewed) }))}</span>
      </div>
    </div>
    <aside class="hero-spotlight">
      <p class="eyebrow">${escapeHtml(t("dossier.stats.players"))}</p>
      <h2>${escapeHtml(String(stats.tracked_players ?? 0))}</h2>
      <p>${escapeHtml(localizeText(stats.official_output_claim))}</p>
    </aside>
  `;

  document.querySelector("#dossierStats").innerHTML = [
    [t("dossier.stats.founded"), stats.founded ?? "-"],
    [t("dossier.stats.generations"), String(stats.tracked_generations ?? 0)],
    [t("dossier.stats.players"), String(stats.tracked_players ?? 0)],
    [t("dossier.stats.currentFocus"), localizeText(stats.current_training_focus)]
  ].map(([label, value]) => `<article class="stat-card"><p class="stat-label">${escapeHtml(label)}</p><p class="stat-value stat-value-small">${escapeHtml(value)}</p></article>`).join("");

  document.querySelector("#dossierModel").innerHTML = [
    `<article class="story-card"><h3>${escapeHtml(t("dossier.model.title"))}</h3>${(dossier.role_model ?? []).map((line) => `<p>${escapeHtml(localizeText(line))}</p>`).join("")}</article>`,
    `<article class="story-card"><h3>${escapeHtml(t("dossier.boundaries.title"))}</h3><p>${escapeHtml(localizeText(dossier.scope_note))}</p></article>`
  ].join("");
  document.querySelector("#dossierTimeline").innerHTML = (dossier.timeline ?? []).map((item) => `<article class="timeline-item"><p class="timeline-label">${escapeHtml(item.date)}</p><h3>${escapeHtml(localizeText(item.label))}</h3><p>${escapeHtml(localizeText(item.detail))}</p></article>`).join("");
  renderDossierClubDevelopment(dossier);
  const metrics = dossier.tournament_editions ?? [];
  const metricsSection = document.querySelector("#dossierMetricsSection");
  if (metricsSection && metrics.length > 0) {
    document.querySelector("#dossierMetrics").innerHTML = metrics.map((item) => {
      const qualifyingScale = [
        item.qualifying.regions !== null ? t("dossier.metrics.regions", { count: item.qualifying.regions }) : null,
        item.qualifying.teams !== null ? t("dossier.metrics.teams", { count: item.qualifying.teams }) : null,
        item.qualifying.players !== null ? t("dossier.metrics.players", { count: item.qualifying.players }) : null
      ].filter(Boolean).join(" · ");
      const finalsScale = [
        t("dossier.metrics.teams", { count: item.finals.teams }),
        item.finals.players !== null ? t("dossier.metrics.players", { count: item.finals.players }) : null
      ].filter(Boolean).join(" · ");
      const podiumData = item.podium ?? item.finals;
      const podium = [
        podiumData.champion ? `冠军：${podiumData.champion}` : null,
        podiumData.runner_up ? `亚军：${podiumData.runner_up}` : null,
        podiumData.third_place ? `季军：${podiumData.third_place}` : null,
        podiumData.fourth_place ? `殿军：${podiumData.fourth_place}` : null,
        podiumData.final_score ? `决赛：${podiumData.final_score}` : null
      ].filter(Boolean);
      const participation = [
        ...(item.international_participation ?? []),
        ...(item.community_impact ?? [])
      ];
      const organization = [
        item.organization.title_sponsor ? `冠名：${item.organization.title_sponsor}` : null,
        item.organization.guidance?.length ? `指导：${item.organization.guidance.join("、")}` : null,
        item.organization.organizers?.length ? `组织：${item.organization.organizers.join("、")}` : null,
        item.organization.note
      ].filter(Boolean);
      const scorerTable = item.scorer_table;
      const scorerRows = scorerTable?.rows ?? [];
      const scorerMarkup = scorerRows.length ? `
        <div class="dossier-table-wrap">
          <table class="dossier-data-table dossier-scorer-table">
            <thead><tr>
              <th>${escapeHtml(t("dossier.metrics.scorerRank"))}</th>
              <th>${escapeHtml(t("dossier.metrics.scorerPlayer"))}</th>
              <th>${escapeHtml(t("dossier.metrics.scorerTeam"))}</th>
              <th>${escapeHtml(t("dossier.metrics.scorerGoals"))}</th>
              <th>${escapeHtml(t("dossier.metrics.scorerEvidence"))}</th>
            </tr></thead>
            <tbody>${scorerRows.map((row) => `<tr>
              <td>${escapeHtml(`${row.shared_rank ? `${t("dossier.metrics.sharedRank")} ` : ""}${row.rank}`)}</td>
              <td><a href="${escapeHtml(row.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(row.player)}</a>${row.aliases?.length ? `<span class="small-note dossier-table-note">${escapeHtml(row.aliases.join(" / "))}</span>` : ""}</td>
              <td>${escapeHtml(row.team)}</td>
              <td>${escapeHtml(formatDossierStat(row.goals))}</td>
              <td>${escapeHtml(row.evidence_status)}${row.note ? `<span class="small-note dossier-table-note">${escapeHtml(row.note)}</span>` : ""}</td>
            </tr>`).join("")}</tbody>
          </table>
        </div>
      ` : `<p>${escapeHtml(t("dossier.metrics.noScorers"))}</p>`;
      return `
        <article class="story-card dossier-edition-card ${item.status === "ongoing" ? "dossier-edition-ongoing" : ""}">
          <div class="academy-player-heading">
            <div>
              <h3>${escapeHtml(t("dossier.metrics.edition", { edition: item.edition, year: item.year }))}</h3>
              <p class="small-note">${escapeHtml(item.title_name)} · ${escapeHtml(formatDate(item.date_start))}—${escapeHtml(formatDate(item.date_end))}</p>
            </div>
            <div class="chip-row">
              <span class="chip">${escapeHtml(t(`dossier.metrics.${item.status}`))}</span>
              ${item.coverage?.status ? `<span class="chip">${escapeHtml(t(`dossier.metrics.coverage.${item.coverage.status}`))}</span>` : ""}
            </div>
          </div>
          ${item.status === "ongoing" ? `<p class="dossier-edition-snapshot">${escapeHtml(t("dossier.metrics.snapshot", { date: item.as_of }))}</p>` : ""}
          ${item.coverage?.note ? `<p class="dossier-edition-snapshot">${escapeHtml(item.coverage.note)}</p>` : ""}
          <div class="dossier-edition-stats">
            <div><span>${escapeHtml(t("dossier.metrics.regionalScale"))}</span><strong>${escapeHtml(qualifyingScale || "-")}</strong></div>
            <div><span>${escapeHtml(t("dossier.metrics.finalsScale"))}</span><strong>${escapeHtml(finalsScale)}</strong></div>
          </div>
          <section class="dossier-edition-group">
            <h4>${escapeHtml(t("dossier.metrics.format"))}</h4>
            <p>${escapeHtml(item.finals.format)}</p>
            <p class="small-note">${escapeHtml(item.finals.city)} · ${escapeHtml(item.finals.venues.join("、"))}</p>
          </section>
          ${podium.length ? `<section class="dossier-edition-group"><h4>${escapeHtml(t("dossier.metrics.podium"))}</h4><ul class="mini-bullet-list">${podium.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul></section>` : ""}
          <section class="dossier-edition-group">
            <h4>${escapeHtml(t("dossier.metrics.awards"))}</h4>
            ${(item.awards ?? []).length ? `<ul class="mini-bullet-list">${item.awards.map((award) => `<li><a href="${escapeHtml(award.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(`${award.type}：${award.recipient}${award.team ? `（${award.team}）` : ""}`)}</a>${award.aliases?.length ? `<span class="small-note dossier-table-note">${escapeHtml(`别名：${award.aliases.join(" / ")}`)}</span>` : ""}${award.note ? `<span class="small-note dossier-table-note">${escapeHtml(award.note)}</span>` : ""}</li>`).join("")}</ul>` : `<p>${escapeHtml(item.award_coverage?.note ?? t("dossier.metrics.noAwards"))}</p>`}
          </section>
          <section class="dossier-edition-group">
            <h4>${escapeHtml(t("dossier.metrics.scorers"))}</h4>
            ${scorerMarkup}
            ${scorerTable ? `<p class="small-note">${escapeHtml(scorerTable.coverage_note)} · ${escapeHtml(t("dossier.clubDevelopment.asOf", { date: scorerTable.as_of }))}</p>` : ""}
          </section>
          ${participation.length ? `<section class="dossier-edition-group"><h4>${escapeHtml(t("dossier.metrics.participation"))}</h4><ul class="mini-bullet-list">${participation.map((entry) => `<li>${escapeHtml(entry.note)}${entry.source_url ? ` <a class="inline-link" href="${escapeHtml(entry.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("dossier.player.source"))} ↗</a>` : ""}${entry.related_story_id ? ` <a class="inline-link" href="./story.html?id=${encodeURIComponent(entry.related_story_id)}">${escapeHtml(entry.related_story_label ?? t("stories.card.open"))}</a>` : ""}</li>`).join("")}</ul></section>` : ""}
          ${item.audience?.length ? `<section class="dossier-edition-group"><h4>${escapeHtml(t("dossier.metrics.audience"))}</h4><ul class="mini-bullet-list">${item.audience.map((entry) => `<li>${escapeHtml(`${entry.label}：${entry.value}。${entry.note}`)}</li>`).join("")}</ul></section>` : ""}
          <section class="dossier-edition-group"><h4>${escapeHtml(t("dossier.metrics.organization"))}</h4>${organization.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}</section>
          <section class="dossier-edition-group dossier-edition-confidence"><h4>${escapeHtml(t("dossier.metrics.confidence"))}</h4><p>${escapeHtml(item.confidence_note)}</p></section>
          <footer class="dossier-edition-sources">
            <strong>${escapeHtml(t("dossier.metrics.sources"))}</strong>
            ${(item.sources ?? []).map((source) => `<a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.title)}</a>`).join("")}
          </footer>
        </article>
      `;
    }).join("");
    metricsSection.hidden = false;
  }
  document.querySelector("#dossierGenerations").innerHTML = (dossier.roster_views ?? []).map((view) => renderDossierGeneration(view, dossier)).join("");
  renderDossierExternalProfiles(dossier);
  document.querySelector("#dossierBoundaries").innerHTML = `<ul class="mini-bullet-list">${(dossier.controversies ?? []).map((item) => `<li>${escapeHtml(localizeText(item))}</li>`).join("")}</ul>`;
  document.querySelector("#dossierQuestions").innerHTML = `<ul class="mini-bullet-list">${(dossier.open_questions ?? []).map((item) => `<li>${escapeHtml(localizeText(item))}</li>`).join("")}</ul>`;

  const sources = [
    { ...dossier.source_document, kind: t("dossier.sources.primary") },
    ...(dossier.supporting_documents ?? []).map((source) => ({ ...source, kind: t("dossier.sources.supporting") }))
  ];
  document.querySelector("#dossierSources").innerHTML = sources.map((source) => `<article class="stack-card"><div class="chip-row"><span class="chip">${escapeHtml(source.kind)}</span></div><h3>${escapeHtml(source.title)}</h3>${source.summary ? `<p>${escapeHtml(localizeText(source.summary))}</p>` : ""}<a class="inline-link" href="${escapeHtml(source.path)}" target="_blank" rel="noreferrer">${escapeHtml(source.path)}</a></article>`).join("");
  body.hidden = false;
}

function renderDossierPlayerDetailPage() {
  const params = new URLSearchParams(window.location.search);
  const dossierId = params.get("dossier");
  const profileId = params.get("id");
  const dossier = getDossierById(dossierId);
  const profile = dossier?.external_player_profiles?.find((item) => item.id === profileId);
  const person = dossier?.people?.find((item) => item.id === profile?.person_id);
  const mainPlayer = profile?.player_id
    ? state.enrichedPlayers.find((item) => item.id === profile.player_id)
    : null;
  const hero = document.querySelector("#dossierPlayerHero");
  const body = document.querySelector("#dossierPlayerBody");
  const backLink = document.querySelector("#dossierPlayerBackLink");

  if (backLink && dossierId) {
    backLink.href = `./dossier.html?id=${encodeURIComponent(dossierId)}`;
  }
  if (!dossier || !profile || !person || !hero || !body) {
    if (hero) {
      hero.innerHTML = `
        <div class="hero-copy">
          <p class="eyebrow">${escapeHtml(t("dossierPlayer.hero.eyebrow"))}</p>
          <h1>${escapeHtml(t("dossierPlayer.notFound.title"))}</h1>
          <p class="hero-text">${escapeHtml(t("dossierPlayer.notFound.text"))}</p>
          <div class="hero-actions">
            <a class="primary-link" href="./dossier.html?id=${encodeURIComponent(dossierId ?? "donglu-football-boys")}">${escapeHtml(t("dossierPlayer.hero.back"))}</a>
          </div>
        </div>
      `;
    }
    return;
  }

  const status = person.current_status;
  const relationships = (dossier.roster_views ?? [])
    .map((view) => ({
      view,
      member: view.members?.find((member) => member.person_id === person.id)
    }))
    .filter((entry) => entry.member);

  document.title = `${profile.display_name} | ${t("page.dossier-player-detail.title")}`;
  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">${escapeHtml(t("dossierPlayer.hero.eyebrow"))}</p>
      <h1>${escapeHtml(profile.display_name)}</h1>
      <p class="hero-text">${escapeHtml(profile.representative_experience)}</p>
      ${profile.milestone ? `<p class="hero-milestone">${escapeHtml(localizeText(profile.milestone))}</p>` : ""}
      <div class="chip-row">
        <span class="chip">${escapeHtml(profile.squad)}</span>
        <span class="chip">${escapeHtml(profile.birth_year ?? t("common.pending"))}</span>
        <span class="chip">${escapeHtml(profile.position ?? person.role ?? t("common.pending"))}</span>
      </div>
      <div class="hero-actions detail-action-row">
        ${mainPlayer ? `<a class="primary-link" href="${buildPlayerDetailUrl(mainPlayer.id)}">${escapeHtml(t("dossierPlayer.hero.mainProfile"))}</a>` : ""}
        <a class="${mainPlayer ? "secondary-link" : "primary-link"}" href="./dossier.html?id=${encodeURIComponent(dossier.id)}">${escapeHtml(t("dossierPlayer.hero.back"))}</a>
      </div>
    </div>
    <aside class="hero-spotlight status-spotlight">
      <p class="eyebrow">${escapeHtml(t("dossierPlayer.evidence.eyebrow"))}</p>
      <h2>${escapeHtml(t("dossierPlayer.hero.sourceBoundary"))}</h2>
      <p>${escapeHtml(profile.verification_note)}</p>
      <p class="small-note">${escapeHtml(formatDate(profile.checked_at))}</p>
    </aside>
  `;

  document.querySelector("#dossierPlayerStats").innerHTML = [
    [t("dossierPlayer.stats.birthYear"), profile.birth_year ?? t("common.pending")],
    [t("dossierPlayer.stats.squad"), profile.squad],
    [t("dossierPlayer.stats.position"), profile.position ?? person.role ?? t("common.pending")],
    [t("dossierPlayer.stats.checked"), formatDate(profile.checked_at)]
  ]
    .map(
      ([label, value]) => `
        <article class="stat-card">
          <p class="stat-label">${escapeHtml(label)}</p>
          <p class="stat-value stat-value-small">${escapeHtml(value)}</p>
        </article>
      `
    )
    .join("");

  document.querySelector("#dossierPlayerExperience").innerHTML = `
    <article class="stack-card evidence-claim-card">
      <div class="chip-row"><span class="chip">${escapeHtml(t("dossierPlayer.experience.label"))}</span></div>
      ${profile.summary ? `<p>${escapeHtml(profile.summary)}</p>` : ""}
      <p><strong>${escapeHtml(profile.representative_experience)}</strong></p>
      <p class="small-note">${escapeHtml(t("dossierPlayer.experience.boundary"))}</p>
    </article>
  `;

  document.querySelector("#dossierPlayerStatus").innerHTML = `
    <dl class="status-list">
      ${renderStatusItem(t("dossierPlayer.status.organization"), formatClubName(status.organization))}
      ${renderStatusItem(t("dossierPlayer.status.category"), getLabel(ACADEMY_CURRENT_STATUS_LABELS, status.category, status.category))}
      ${renderStatusItem(t("dossierPlayer.status.asOf"), formatDate(status.as_of))}
      ${renderStatusItem(t("dossierPlayer.status.confidence"), getLabel(SOURCE_LAYER_CONFIDENCE_LABELS, status.confidence, status.confidence))}
    </dl>
    <p class="small-note">${escapeHtml(status.notes ?? t("common.pending"))}</p>
  `;

  const relationshipSection = document.querySelector("#dossierPlayerRelationshipsSection");
  const relationshipContainer = document.querySelector("#dossierPlayerRelationships");
  relationshipContainer.innerHTML = relationships.length > 0
    ? relationships
        .map(
          ({ view, member }) => `
            <article class="stack-card">
              <h3>${escapeHtml(localizeText(view.name))}</h3>
              <p class="small-note">${escapeHtml(t("dossierPlayer.relationships.type", {
                value: getLabel(DOSSIER_MEMBER_RELATIONSHIP_LABELS, member.relationship, member.relationship)
              }))}</p>
              <p class="small-note">${escapeHtml(t("dossierPlayer.relationships.verification", {
                value: member.verification_status
              }))}</p>
              ${member.note ? `<p>${escapeHtml(localizeText(member.note))}</p>` : ""}
            </article>
          `
        )
        .join("")
    : `<div class="empty-inline">${escapeHtml(t("dossierPlayer.relationships.empty"))}</div>`;
  relationshipSection.hidden = false;

  const conflictCards = (profile.conflicts ?? []).map(
    (conflict) => `
      <article class="stack-card conflict-card">
        <div class="chip-row"><span class="chip">${escapeHtml(t("dossierPlayer.evidence.conflict", { field: conflict.field }))}</span></div>
        <p>${escapeHtml(conflict.note)}</p>
      </article>
    `
  );
  document.querySelector("#dossierPlayerEvidence").innerHTML = `
    <article class="stack-card">
      <div class="chip-row"><span class="chip">${escapeHtml(t("dossierPlayer.evidence.externalType"))}</span></div>
      <h3>${escapeHtml(t("dossierPlayer.evidence.external"))}</h3>
      <a class="inline-link" href="${escapeHtml(profile.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(profile.source_url)}</a>
      <p class="small-note">${escapeHtml(formatDate(profile.checked_at))}</p>
    </article>
    <article class="stack-card">
      <h3>${escapeHtml(t("dossierPlayer.evidence.verification"))}</h3>
      <p>${escapeHtml(profile.verification_note)}</p>
    </article>
    ${conflictCards.join("")}
  `;

  body.hidden = false;
}

function getPlayersByTag(tag) {
  return state.enrichedPlayers.filter((player) => (player.focus_tags ?? []).includes(tag));
}

function getTournamentNameOverrides() {
  return state.overview?.tournament_name_overrides ?? {};
}

function getTournamentDisplayName(id, { short = false } = {}) {
  const override = getTournamentNameOverrides()[id];
  const archive = getArchiveTournamentById(id);
  const focus = getFocusTournamentById(id);
  const english = archive?.competition_name ?? focus?.name ?? id;

  if (state.language === "en") {
    if (short) {
      return focus?.short_name ?? english;
    }
    return english;
  }

  if (short && override?.short_zh) {
    return override.short_zh;
  }

  return override?.zh ?? english;
}

function getTournamentResultSummary(tournament) {
  if (tournament.status === "completed") {
    return t("tournaments.archive.completedResult", {
      champion: formatClubName(tournament.champion || "-"),
      runnerUp: formatClubName(tournament.runner_up || "-")
    });
  }
  if (tournament.status === "cancelled") {
    return t("tournaments.archive.cancelledResult");
  }
  return tournament.status === "ongoing"
    ? t("tournaments.archive.ongoingResult")
    : t("tournaments.archive.upcomingResult");
}

function mergeTournamentLinks(archiveTournament, focusTournament) {
  const merged = [...(archiveTournament?.source_links ?? []), ...(focusTournament?.sources ?? [])];
  const seen = new Set();

  return merged.filter((link) => {
    const url = String(link?.url ?? "").trim();
    if (!url || seen.has(url)) {
      return false;
    }

    seen.add(url);
    return true;
  });
}

function getPlayerById(id) {
  if (!id) {
    return null;
  }

  return state.enrichedPlayers.find((player) => player.id === id) ?? state.players.find((player) => player.id === id) ?? null;
}

function findPlayerByName(name) {
  const normalizedName = normalize(name);
  if (!normalizedName) {
    return null;
  }

  return (
    state.enrichedPlayers.find((player) =>
      getPlayerNameVariants(player).some((variant) => normalize(variant) === normalizedName)
    ) ?? null
  );
}

function resolvePlayerReference(reference) {
  if (!reference) {
    return null;
  }

  if (typeof reference === "string") {
    return findPlayerByName(reference);
  }

  return getPlayerById(reference.player_id ?? reference.id) ?? findPlayerByName(reference.player ?? reference.name);
}

function getPlayerReferenceLabel(reference) {
  const player = resolvePlayerReference(reference);
  if (player) {
    return getPlayerPrimaryName(player);
  }

  if (typeof reference === "string") {
    return localizeText(reference, t("common.pending"));
  }

  return localizeText(reference.player ?? reference.name, t("common.pending"));
}

function renderPlayerReference(reference, className = "inline-link") {
  const player = resolvePlayerReference(reference);
  const label = getPlayerReferenceLabel(reference);

  if (!player) {
    return escapeHtml(label);
  }

  return `<a class="${className}" href="${buildPlayerDetailUrl(player.id)}">${escapeHtml(label)}</a>`;
}

function renderPlayerLink(player, className = "inline-link") {
  if (!player?.id) {
    return escapeHtml(localizeText(player?.name ?? player?.local_name, t("common.pending")));
  }

  return `<a class="${className}" href="${buildPlayerDetailUrl(player.id)}">${escapeHtml(getPlayerPrimaryName(player))}</a>`;
}

function renderContributionItem(entry) {
  return `<li>${formatContributionType(entry.type)}: ${renderPlayerReference(entry)}${entry.minute ? ` ${escapeHtml(entry.minute)}'` : ""}${entry.role ? ` · ${formatContributionRole(entry.role)}` : ""}</li>`;
}

function formatLineupSubstituteNote(item) {
  const replacement = item.replaced_player
    ? state.language === "en"
      ? `, replaced ${getPlayerReferenceLabel({ player_id: item.replaced_player_id, player: item.replaced_player })}`
      : `，换下 ${getPlayerReferenceLabel({ player_id: item.replaced_player_id, player: item.replaced_player })}`
    : "";
  if (item.minute) {
    return `${t("tournaments.archive.substituteMinute", { minute: item.display_minute ?? item.minute })}${replacement}`;
  }
  if (item.status === "unused") {
    return t("tournaments.archive.substituteUnused");
  }
  return "";
}

function renderLineupItem(item, options = {}) {
  const note = options.showSubstituteNote ? formatLineupSubstituteNote(item) : "";
  return `<li>${renderPlayerReference(item)}${note ? ` <span class="lineup-entry-meta">· ${escapeHtml(note)}</span>` : ""}</li>`;
}

function renderStartingLineup(match, options = {}) {
  const starters = match.china_lineup?.starters ?? [];
  const substitutes = options.includeSubstitutes ? match.china_lineup?.substitutes ?? [] : [];
  if (starters.length === 0) {
    return "";
  }

  const formationSuffix = match.china_lineup?.formation ? `（${escapeHtml(match.china_lineup.formation)}）` : "";
  const formationLabel =
    match.china_lineup?.formation && state.language === "en"
      ? ` (${escapeHtml(match.china_lineup.formation)})`
      : formationSuffix;

  return `
    <details class="archive-lineup-toggle">
      <summary>${escapeHtml(t("tournaments.archive.lineupToggle", { formation: formationLabel }))}</summary>
      <div class="archive-lineup">
        <p class="small-note">${escapeHtml(t("tournaments.archive.lineupTitle", { formation: formationLabel }))}</p>
        <ul class="mini-bullet-list">
          ${starters.map((item) => renderLineupItem(item)).join("")}
        </ul>
        ${
          substitutes.length > 0
            ? `
              <p class="small-note">${escapeHtml(t("tournaments.archive.benchTitle"))}</p>
              <ul class="mini-bullet-list">
                ${substitutes.map((item) => renderLineupItem(item, { showSubstituteNote: true })).join("")}
              </ul>
            `
            : ""
        }
      </div>
    </details>
  `;
}

function renderChinaCards(match) {
  const cards = match.china_cards ?? [];
  if (cards.length === 0) {
    return "";
  }

  const labels = {
    yellow: { zh: "黄牌", en: "Yellow card" },
    "second-yellow-red": { zh: "两黄变红", en: "Second-yellow red" },
    "straight-red": { zh: "直接红牌", en: "Straight red" }
  };

  return `
    <p class="small-note">${escapeHtml(state.language === "en" ? "China cards" : "中国队牌事件")}</p>
    <ul class="mini-bullet-list">
      ${cards
        .map((card) => `<li>${escapeHtml(localizeText(labels[card.type], card.type))}: ${renderPlayerReference(card)}${card.minute ? ` ${escapeHtml(card.minute)}'` : ""}</li>`)
        .join("")}
    </ul>
  `;
}

function formatTournamentMatchStatLabel(key) {
  return getLabel(MATCH_STAT_LABELS, key, key);
}

function renderTournamentMatchStats(match) {
  const rows = match.match_stats ?? [];
  if (rows.length === 0) {
    return "";
  }

  return `
    <div class="archive-match-stats">
      <p class="small-note">${escapeHtml(t("tournaments.archive.matchStatsTitle"))}</p>
      <div class="archive-match-stats-grid">
        ${rows
          .map(
            (row) => `
              <div class="archive-match-stat-row">
                <span class="archive-match-stat-value">${escapeHtml(String(row.china ?? "—"))}</span>
                <span class="archive-match-stat-label">${escapeHtml(formatTournamentMatchStatLabel(row.key))}</span>
                <span class="archive-match-stat-value archive-match-stat-value-opponent">${escapeHtml(String(row.opponent ?? "—"))}</span>
              </div>
            `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderTournamentMatchContent(match, options = {}) {
  const contributions =
    (match.china_contributions ?? []).length > 0
      ? `
        <ul class="mini-bullet-list">
          ${match.china_contributions.map((entry) => renderContributionItem(entry)).join("")}
        </ul>
      `
      : `<p class="small-note">${escapeHtml(t("tournaments.archive.noContrib"))}</p>`;

  return `
    <p>${escapeHtml(t("tournaments.archive.matchLabel", { opponent: formatCountryName(match.opponent), score: buildScore(match), result: getLabel(MATCH_RESULT_LABELS, match.result, match.result) }))}</p>
    ${match.note ? `<p class="small-note">${escapeHtml(localizeText(match.note))}</p>` : ""}
    ${contributions}
    ${renderChinaCards(match)}
    ${renderTournamentMatchStats(match)}
    ${renderStartingLineup(match, options)}
  `;
}

function renderTournamentDetailMatchCard(match) {
  return `
    <article class="stack-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(getLabel(MATCH_RESULT_LABELS, match.result, match.result))}</span>
      </div>
      <h3>${escapeHtml(localizeText(match.stage))} · ${formatDate(match.date)}</h3>
      ${renderTournamentMatchContent(match, { includeSubstitutes: true })}
    </article>
  `;
}

function getDisplayChinaMatches(matches) {
  return [...(matches ?? [])]
    .map((match, index) => ({ match, index }))
    .sort((left, right) => {
      const dateCompare = String(right.match.date ?? "").localeCompare(String(left.match.date ?? ""));
      if (dateCompare !== 0) {
        return dateCompare;
      }
      return right.index - left.index;
    })
    .map((entry) => entry.match);
}

function renderTournamentKeyPlayerCard(entry) {
  return `
    <article class="stack-card">
      <h3>${renderPlayerReference(entry)}</h3>
      <p>${escapeHtml(t("tournamentDetail.keyPlayers.statLine", { goals: entry.goals ?? 0, assists: entry.assists ?? 0 }))}</p>
      ${entry.role_note ? `<p class="small-note">${escapeHtml(localizeText(entry.role_note))}</p>` : ""}
    </article>
  `;
}

function getTournamentSquadEntries(tournament) {
  const explicitSquad = tournament?.china_squad ?? [];
  const statisticsByPlayer = new Map(
    (tournament?.china_player_statistics?.players ?? []).map((row) => [row.player_id, row])
  );
  if (explicitSquad.length > 0) {
    return explicitSquad
      .map((entry) => ({ ...entry, tournament_statistics: statisticsByPlayer.get(entry.player_id) }))
      .sort((left, right) => (left.squad_number ?? 999) - (right.squad_number ?? 999));
  }

  return state.enrichedPlayers
    .filter(
      (player) =>
        player.country === "China PR" &&
        (player.tournament_participation ?? []).some((entry) => entry.competition_id === tournament?.id)
    )
    .map((player) => ({
      player_id: player.id,
      player: player.name,
      tournament_statistics: statisticsByPlayer.get(player.id)
    }))
    .sort((left, right) => getPlayerReferenceLabel(left).localeCompare(getPlayerReferenceLabel(right), getSortLocale()));
}

function renderTournamentSquadCard(entry) {
  const player = resolvePlayerReference(entry);
  const label = getPlayerReferenceLabel(entry);
  const club = player?.registration_club?.name ?? localizeText(entry.club, t("common.pending"));
  const position = player
    ? formatPosition(player.primary_position)
    : formatPosition(localizeText(entry.position, t("players.card.positionPending")));
  const note = entry.note ? localizeText(entry.note) : "";

  return `
    <article class="player-card player-card-compact">
      <div class="chip-row">
        ${entry.squad_number ? `<span class="chip">#${escapeHtml(entry.squad_number)}</span>` : ""}
        ${player?.age_band ? `<span class="chip">${formatAgeBand(player.age_band)}</span>` : ""}
      </div>
      <h3>${renderPlayerReference(entry)}</h3>
      <p>${escapeHtml(position)}</p>
      <p class="small-note">${escapeHtml(formatClubName(club))}</p>
      ${entry.tournament_statistics ? `<p class="small-note">${escapeHtml(formatParticipationStatLine(entry.tournament_statistics))}</p>` : ""}
      ${note ? `<p class="small-note">${escapeHtml(note)}</p>` : ""}
    </article>
  `;
}

function renderTournamentRosterViewEntry(entry) {
  const affiliation = localizeText(entry.affiliation ?? entry.club, "");
  const note = localizeText(entry.note, "");
  const squadNumber = Number.isInteger(entry.squad_number) ? `#${entry.squad_number}` : "";

  return `
    <li class="roster-group-item">
      <div class="roster-group-player">${squadNumber ? `<span class="chip">${escapeHtml(squadNumber)}</span> ` : ""}${renderPlayerReference(entry)}</div>
      ${affiliation ? `<p class="small-note">${escapeHtml(affiliation)}</p>` : ""}
      ${note ? `<p class="small-note">${escapeHtml(note)}</p>` : ""}
    </li>
  `;
}

function renderTournamentRosterViewGroup(group) {
  const label = localizeText(group.label, "");
  const entries = group.entries ?? [];

  return `
    <article class="stack-card roster-group-card">
      <p class="eyebrow">${escapeHtml(label)}</p>
      <ul class="roster-group-list">
        ${entries.map(renderTournamentRosterViewEntry).join("")}
      </ul>
    </article>
  `;
}

function renderTournamentStaffList(staff) {
  if (!Array.isArray(staff) || staff.length === 0) {
    return "";
  }

  return `
    <p class="timeline-label">${escapeHtml(t("tournamentDetail.squad.staff"))}</p>
    <ul class="mini-bullet-list">
      ${staff
        .map((group) => {
          const role = localizeText(group.role, "");
          const members = (group.members ?? []).join("、");
          return `<li><strong>${escapeHtml(role)}</strong>：${escapeHtml(members)}</li>`;
        })
        .join("")}
    </ul>
  `;
}

function renderTournamentLatestRosterView(view, squadEntries) {
  const groups = view?.groups ?? [];
  const headCoach =
    localizeText(view?.head_coach?.local_name, "") || localizeText(view?.head_coach?.name, "");
  const note = localizeText(view?.note, t("tournamentDetail.squad.latestNote"));
  const label = localizeText(view?.label, t("tournamentDetail.squad.latestLabel"));

  return `
    <article class="stack-card roster-view-card">
      <div class="chip-row">
        <span class="chip accent-chip">${escapeHtml(label)}</span>
      </div>
      <p class="small-note">${escapeHtml(note)}</p>
      ${headCoach ? `<p class="small-note">${escapeHtml(t("tournamentDetail.squad.headCoach", { name: headCoach }))}</p>` : ""}
      ${renderTournamentStaffList(view?.staff)}
      <div class="roster-group-grid">
        ${groups.map(renderTournamentRosterViewGroup).join("")}
      </div>
      ${
        squadEntries.length > 0
          ? `
            <details class="archive-lineup-toggle">
              <summary>${escapeHtml(t("tournamentDetail.squad.finalsToggle"))}</summary>
              <div class="archive-lineup">
                <div class="player-card-grid compact-grid">
                  ${squadEntries.map(renderTournamentSquadCard).join("")}
                </div>
              </div>
            </details>
          `
          : ""
      }
    </article>
  `;
}

function formatFixtureKickoffs(fixture) {
  const parts = [];
  if (fixture.kickoff_local) {
    parts.push(t("tournamentDetail.fixtures.local", { time: fixture.kickoff_local }));
  }
  if (fixture.kickoff_beijing) {
    const [date, time] = fixture.kickoff_beijing.split(" ");
    parts.push(t("tournamentDetail.fixtures.beijing", { date: formatDate(date), time }));
  }
  if (fixture.venue) {
    parts.push(fixture.venue);
  }
  return parts.join(" · ");
}

function renderTournamentFixtureCard(fixture, stage) {
  const kickoffs = formatFixtureKickoffs(fixture);
  return `
    <article class="stack-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(t("tournamentDetail.fixtures.scheduled"))}</span>
      </div>
      <h3>${escapeHtml(formatTournamentGroupName(stage))} · ${formatDate(fixture.date)}</h3>
      <p>${escapeHtml(t("tournamentDetail.fixtures.vs", { opponent: formatCountryName(fixture.opponent) }))}</p>
      ${kickoffs ? `<p class="small-note">${escapeHtml(kickoffs)}</p>` : ""}
    </article>
  `;
}

const TEAM_ROSTER_ROLE_ORDER = ["china", "asia", "group-opponent"];

function renderTournamentTeamRosterCard(team) {
  const entries = (team.groups ?? []).flatMap((group) => group.entries ?? []);
  const coach = localizeText(team.head_coach, "");
  const fixtures = team.fixtures ?? [];
  const fixtureItems = fixtures
    .map((fixture) => {
      const kickoffs = formatFixtureKickoffs(fixture);
      return `<li>${escapeHtml(formatDate(fixture.date))} · ${escapeHtml(t("tournamentDetail.fixtures.vs", { opponent: formatCountryName(fixture.opponent) }))}${kickoffs ? ` · ${escapeHtml(kickoffs)}` : ""}</li>`;
    })
    .join("");

  return `
    <details class="archive-lineup-toggle team-roster-card"${team.role === "china" ? " open" : ""}>
      <summary>
        <strong>${renderCountryLabel(team.country)}</strong>
        · ${escapeHtml(formatTournamentGroupName(team.group))}
        · ${escapeHtml(t(`tournamentDetail.teams.status.${team.squad_status}`))}
        ${entries.length > 0 ? `· ${escapeHtml(t("tournamentDetail.teams.listed", { count: entries.length }))}` : ""}
      </summary>
      <div class="stack-card">
        <div class="chip-row">
          ${coach ? `<span class="chip">${escapeHtml(t("tournamentDetail.squad.headCoach", { name: coach }))}</span>` : ""}
          ${team.announced_at ? `<span class="chip">${escapeHtml(t("tournamentDetail.teams.announced", { date: formatDate(team.announced_at) }))}</span>` : ""}
        </div>
        ${team.qualification ? `<p class="small-note">${escapeHtml(t("tournamentDetail.teams.qualification", { text: localizeText(team.qualification) }))}</p>` : ""}
        <p class="timeline-label">${escapeHtml(t("tournamentDetail.teams.fixtures"))}</p>
        ${fixtureItems ? `<ul class="mini-bullet-list">${fixtureItems}</ul>` : `<p class="small-note">${escapeHtml(t("tournamentDetail.teams.noFixtures"))}</p>`}
        ${team.note ? `<p class="small-note">${escapeHtml(localizeText(team.note))}</p>` : ""}
        ${entries.length > 0 ? `<div class="roster-group-grid">${team.groups.map(renderTournamentRosterViewGroup).join("")}</div>` : ""}
        <div class="pill-row">${renderLinkPills(team.sources ?? [])}</div>
      </div>
    </details>
  `;
}

function renderTournamentTeamRosters(teamRosters) {
  const roles = TEAM_ROSTER_ROLE_ORDER.filter((role) => teamRosters.some((team) => team.role === role));
  return roles
    .map((role) => {
      const cards = teamRosters.filter((team) => team.role === role).map(renderTournamentTeamRosterCard).join("");
      return `
        <div class="section-head compact-head">
          <h3>${escapeHtml(t(`tournamentDetail.teams.role.${role}`))}</h3>
        </div>
        ${cards}
      `;
    })
    .join("");
}

function renderRegionalHistorySummaryCard(entry) {
  const bestYears = (entry.best_years ?? []).join(" / ");

  return `
    <article class="stack-card">
      <h3>${renderCountryLabel(entry.country)}</h3>
      <p>${escapeHtml(t("tournamentDetail.history.appearances", { count: entry.appearances ?? 0 }))}</p>
      <p>${escapeHtml(t("tournamentDetail.history.bestFinish", { stage: formatTournamentHistoryStage(entry.best_finish) }))}</p>
      ${bestYears ? `<p class="small-note">${escapeHtml(t("tournamentDetail.history.bestYears", { years: bestYears }))}</p>` : ""}
      ${entry.note ? `<p class="small-note">${escapeHtml(localizeText(entry.note))}</p>` : ""}
    </article>
  `;
}

function renderRegionalHistoryTable(history) {
  const rows = history?.editions ?? [];
  if (rows.length === 0) {
    return `<div class="empty-inline">${escapeHtml(t("tournamentDetail.history.empty"))}</div>`;
  }

  return `
    <div class="table-shell">
      <table>
        <thead>
          <tr>
            <th>${escapeHtml(t("tournamentDetail.history.table.edition"))}</th>
            <th>${escapeHtml(t("tournamentDetail.history.table.host"))}</th>
            <th>${escapeHtml(t("tournamentDetail.history.table.china"))}</th>
            <th>${escapeHtml(t("tournamentDetail.history.table.japan"))}</th>
            <th>${escapeHtml(t("tournamentDetail.history.table.korea"))}</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (row) => `
                <tr>
                  <td>${escapeHtml(String(row.edition ?? "-"))}</td>
                  <td>${renderCountryLabel(row.host ?? "-")}</td>
                  <td>${escapeHtml(formatTournamentHistoryStage(row.china_pr))}</td>
                  <td>${escapeHtml(formatTournamentHistoryStage(row.japan))}</td>
                  <td>${escapeHtml(formatTournamentHistoryStage(row.korea_republic))}</td>
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function getRegionalWatchPoolLabel(regionalWatch) {
  return localizeText(regionalWatch?.player_pool_label, "U23");
}

function getRegionalWatchGroupPlayers(group, regionalWatch) {
  if (Array.isArray(group?.player_ids) && group.player_ids.length > 0) {
    const playerIds = new Set(group.player_ids);
    return state.enrichedPlayers.filter((player) => playerIds.has(player.id));
  }

  const tag = group?.tag ?? regionalWatch?.tag ?? "";
  const birthDateAfter = group?.birth_date_after ?? regionalWatch?.birth_date_after ?? "";
  return state.enrichedPlayers.filter((player) => {
    if (player.country !== group.country) {
      return false;
    }
    if (tag && !(player.focus_tags ?? []).includes(tag)) {
      return false;
    }
    if (birthDateAfter && player.birth_date <= birthDateAfter) {
      return false;
    }
    return true;
  });
}

function renderRegionalWatchGroupCard(group, regionalWatch) {
  const players = getRegionalWatchGroupPlayers(group, regionalWatch);
  const overseasPlayers = players.filter(hasForeignRegistration);
  const playerLine = players.map((player) => renderPlayerLink(player)).join("、");
  const poolLabel = getRegionalWatchPoolLabel(regionalWatch);

  return `
    <article class="stack-card">
      <h3>${renderCountryLabel(group.country)}</h3>
      <div class="chip-row">
        <span class="chip">${escapeHtml(t("tournamentDetail.watch.sampleCount", { count: players.length, label: poolLabel }))}</span>
        <span class="chip">${escapeHtml(t("tournamentDetail.watch.overseasCount", { count: overseasPlayers.length }))}</span>
      </div>
      ${group.note ? `<p class="small-note">${escapeHtml(localizeText(group.note))}</p>` : ""}
      <p class="timeline-label">${escapeHtml(t("tournamentDetail.watch.allPlayers"))}</p>
      <p>${playerLine || escapeHtml(t("common.pending"))}</p>
      <p class="timeline-label">${escapeHtml(t("tournamentDetail.watch.overseasPlayers"))}</p>
      ${
        overseasPlayers.length > 0
          ? `
            <ul class="mini-bullet-list">
              ${overseasPlayers
                .map(
                  (player) =>
                    `<li>${renderPlayerLink(player)} · ${escapeHtml(formatClubName(player.registration_club?.name ?? t("common.pending")))} · ${renderCountryLabel(player.registration_club?.country ?? t("common.pending"))}</li>`
                )
                .join("")}
            </ul>
          `
          : `<p class="small-note">${escapeHtml(t("tournamentDetail.watch.noOverseas"))}</p>`
      }
    </article>
  `;
}

function enrichPlayer(player, overview) {
  const marketValue = getPlayerMarketValueRecord(player);
  const overseasTeamLevel = inferOverseasTeamLevel(player);
  const overseasBucket = inferOverseasBucket(player, overseasTeamLevel);
  const currentLeagueSystem = inferLeagueSystem(player, overseasBucket);
  return {
    ...player,
    age: getAge(player.birth_date, overview.generated_at),
    currentLeagueSystem,
    organizationType: player.registration_club?.organization_type ?? "",
    overseasBucket,
    overseasTeamLevel,
    foreignRegistration: hasForeignRegistration(player),
    recentContributions: collectPlayerContributions(player, overview),
    searchBlob: buildPlayerSearchBlob(player, currentLeagueSystem),
    marketValueStatus: marketValue?.status ?? "",
    marketValueCurrentEur: marketValue?.current?.eur ?? 0,
    marketValuePeakEur: marketValue?.peak?.eur ?? 0
  };
}

function buildOptions(target, options, selectedValue, label) {
  if (!target) {
    return;
  }

  const list = [{ value: "all", label }, ...options];
  target.innerHTML = list
    .map(
      (option) =>
        `<option value="${escapeHtml(option.value)}" ${option.value === selectedValue ? "selected" : ""}>${escapeHtml(option.label)}</option>`
    )
    .join("");
}

function normalizeFilterValue(value, options) {
  if (value === "all") {
    return "all";
  }

  return options.some((option) => option.value === value) ? value : "all";
}

function setControlValue(selector, value) {
  const node = document.querySelector(selector);
  if (node && node.value !== value) {
    node.value = value;
  }
}

function replaceQueryParams(nextState) {
  const url = new URL(window.location.href);

  for (const [key, value] of Object.entries(nextState)) {
    if (value === undefined || value === null || value === "" || value === "all" || value === "cards") {
      url.searchParams.delete(key);
      continue;
    }
    url.searchParams.set(key, value);
  }

  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState({}, "", nextUrl);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function humanizeTag(value) {
  return String(value ?? "")
    .split("-")
    .filter(Boolean)
    .map((part) => {
      if (/^[a-z]{2,4}\d{2,4}$/i.test(part)) {
        return part.toUpperCase();
      }
      if (/^\d{4}$/.test(part)) {
        return part;
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

function formatTag(value) {
  if (!value) {
    return t("common.pending");
  }

  const preset = TAG_LABELS[value];
  if (preset) {
    return preset[state.language] ?? preset.zh ?? value;
  }

  return state.language === "zh" ? humanizeTag(value) : humanizeTag(value);
}

function renderTagChips(tags) {
  if (!tags || tags.length === 0) {
    return `<span class="chip muted-chip">${escapeHtml(t("common.noTags"))}</span>`;
  }

  return tags.map((tag) => `<span class="chip">${escapeHtml(formatTag(tag))}</span>`).join("");
}

function renderLinkPills(links) {
  if (!links || links.length === 0) {
    return `<span class="small-note">${escapeHtml(t("common.noLinks"))}</span>`;
  }

  return links
    .map(
      (link) =>
        `<a class="pill-link" href="${link.url}" target="_blank" rel="noreferrer">${escapeHtml(localizeText(link.label))}</a>`
    )
    .join("");
}

function sortPlayers(left, right) {
  if (left.country !== right.country) {
    return left.country.localeCompare(right.country, getSortLocale());
  }
  if (left.age !== right.age) {
    return left.age - right.age;
  }
  return getPlayerPrimaryName(left).localeCompare(getPlayerPrimaryName(right), getSortLocale());
}

function getHomeFocusTournament() {
  return pickFocusTournament(state.overview.tournament_archive, {
    today: getLocalIsoDate(),
    getFocusRank: (tournament) => {
      const focusLevel = getFocusTournamentById(tournament.id)?.focus_level;
      if (focusLevel === "primary") {
        return 0;
      }
      if (focusLevel === "reference") {
        return 1;
      }
      return 2;
    }
  });
}

function getRecentChinaMatches(limit = 6) {
  const items = [];
  for (const tournament of state.overview.tournament_archive) {
    for (const match of tournament.china_matches ?? []) {
      if (match.date > state.overview.generated_at) {
        continue;
      }
      if (!["W", "D", "L"].includes(match.result)) {
        continue;
      }

      items.push({
        tournamentId: tournament.id,
        tournament: tournament.competition_name,
        level: tournament.level,
        date: match.date,
        stage: match.stage,
        opponent: match.opponent,
        result: match.result,
        score: buildScore(match),
        contributions: match.china_contributions ?? [],
        note: match.note ?? ""
      });
    }
  }

  return items
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, limit);
}

function getCurrentOverseasPlayers() {
  return state.enrichedPlayers
    .filter((player) =>
      player.country === "China PR"
        ? player.overseas_status === "active-registered"
        : player.foreignRegistration
    )
    .sort(sortPlayers);
}

function parseSeasonRange(season) {
  const text = String(season ?? "").trim();
  const slashMatch = text.match(/^(\d{4})\s*\/\s*(\d{2,4})$/);
  if (slashMatch) {
    const startYear = Number(slashMatch[1]);
    const rawEndYear = Number(slashMatch[2]);
    const normalizedEndYear =
      slashMatch[2].length === 2 ? Math.floor(startYear / 100) * 100 + rawEndYear : rawEndYear;
    return {
      startYear,
      endYear: normalizedEndYear < startYear ? normalizedEndYear + 100 : normalizedEndYear
    };
  }

  const matchedYears = [...text.matchAll(/\d{4}/g)].map((entry) => Number(entry[0]));
  if (matchedYears.length === 0) {
    return { startYear: null, endYear: null };
  }
  if (matchedYears.length === 1) {
    return { startYear: matchedYears[0], endYear: matchedYears[0] };
  }

  return {
    startYear: matchedYears[0],
    endYear: matchedYears[matchedYears.length - 1]
  };
}

function getHistoricalRecordRangeKey(record) {
  return record.history_year_range ?? record.season;
}

function getHistoricalRecordYears(record) {
  const { startYear, endYear } = parseSeasonRange(getHistoricalRecordRangeKey(record));
  if (!Number.isInteger(startYear) || !Number.isInteger(endYear) || endYear < startYear) {
    return [];
  }

  const years = [];
  for (let year = startYear; year <= endYear; year += 1) {
    years.push(String(year));
  }
  return years;
}

function isHistoricalRecordActive(record) {
  return isActiveOverseasRecord(record);
}

function seasonIncludesYear(record, year) {
  const { startYear, endYear } = parseSeasonRange(getHistoricalRecordRangeKey(record));
  return Number.isInteger(startYear) && Number.isInteger(endYear) && startYear <= year && endYear >= year;
}

function sortHistoricalRecords(left, right) {
  if (left.endYear !== right.endYear) {
    return Number(right.endYear ?? 0) - Number(left.endYear ?? 0);
  }
  if (left.startYear !== right.startYear) {
    return Number(right.startYear ?? 0) - Number(left.startYear ?? 0);
  }
  if (left.country !== right.country) {
    return left.country.localeCompare(right.country, getSortLocale());
  }

  return String(left.local_name ?? left.name).localeCompare(
    String(right.local_name ?? right.name),
    getSortLocale()
  );
}

function getOverseasCountryMap() {
  const map = new Map();
  const historyCountries = state.overview.overseas_history.countries;

  for (const entry of historyCountries) {
    map.set(entry.country, {
      country: entry.country,
      currentCount: 0,
      bigFiveFirstTeamCount: 0,
      overseasStatusCounts:
        entry.country === "China PR"
          ? state.overview.stats?.china_overseas_status_counts ?? null
          : null,
      teamLevelCounts: Object.fromEntries(OVERSEAS_TEAM_LEVEL_ORDER.map((level) => [level, 0])),
      verifiedRecords: entry.verified_records,
      notes: entry.notes,
      bucketFocus: entry.bucket_focus,
      specialLists: entry.special_lists ?? []
    });
  }

  for (const item of getCurrentOverseasItems()) {
    if (!map.has(item.country)) {
      map.set(item.country, {
        country: item.country,
        currentCount: 0,
        bigFiveFirstTeamCount: 0,
        overseasStatusCounts: null,
        teamLevelCounts: Object.fromEntries(OVERSEAS_TEAM_LEVEL_ORDER.map((level) => [level, 0])),
        verifiedRecords: 0,
        notes: "",
        bucketFocus: [],
        specialLists: []
      });
    }
    map.get(item.country).currentCount += 1;
    (map.get(item.country).samples ??= []).push(item);
    map.get(item.country).teamLevelCounts[item.overseasTeamLevel] += 1;
    if (item.overseasBucket === "big-five" && item.overseasTeamLevel === "first-team") {
      map.get(item.country).bigFiveFirstTeamCount += 1;
    }
  }

  return [...map.values()].sort((left, right) =>
    left.country.localeCompare(right.country, getSortLocale())
  );
}

function flattenHistoricalOverseasRecords() {
  const records = [];
  for (const countryEntry of state.overview.overseas_history.countries) {
    for (const record of countryEntry.featured_records ?? []) {
      const { startYear, endYear } = parseSeasonRange(getHistoricalRecordRangeKey(record));
      records.push({
        ...record,
        country: countryEntry.country,
        startYear,
        endYear,
        yearKeys: getHistoricalRecordYears(record),
        isActiveAbroad: isHistoricalRecordActive(record)
      });
    }
  }

  return records.sort(sortHistoricalRecords);
}

function extractStartYear(season) {
  const { startYear } = parseSeasonRange(season);
  return Number.isInteger(startYear) ? String(startYear) : t("common.unknown");
}

function getActiveHistoricalOverseasRecords() {
  return flattenHistoricalOverseasRecords().filter((record) => record.isActiveAbroad);
}

function toCurrentHistoricalOverseasItem(record) {
  return {
    ...record,
    sourceType: "history",
    foreignRegistration: true,
    overseasBucket: record.bucket,
    overseasTeamLevel: inferHistoricalOverseasTeamLevel(record)
  };
}

function getCurrentOverseasItemPrimaryName(item) {
  return item.sourceType === "history" ? item.local_name || item.name : getPlayerPrimaryName(item);
}

function getCurrentOverseasIdentity(item) {
  return `${normalize(item.country)}|${normalize(getCurrentOverseasItemPrimaryName(item))}`;
}

function getHistoricalRecordIdentity(record) {
  return `${normalize(record.country)}|${normalize(record.local_name || record.name)}`;
}

function compareCurrentOverseasItems(left, right) {
  if (left.country !== right.country) {
    return left.country.localeCompare(right.country, getSortLocale());
  }
  const buckets = state.overview.overseas_history.bucket_definition;
  const bucketOrder = buckets.indexOf(left.overseasBucket) - buckets.indexOf(right.overseasBucket);
  if (bucketOrder) return bucketOrder;
  return getCurrentOverseasItemPrimaryName(left).localeCompare(
    getCurrentOverseasItemPrimaryName(right),
    getSortLocale()
  );
}

function getOverseasReferenceDate() {
  return String(state.overview?.generated_at ?? pageDate).slice(0, 10);
}

function withOverseasFreshness(item, checkedAt) {
  return { ...item, checkedAt, isStale: isOverseasCheckStale(checkedAt, getOverseasReferenceDate()) };
}

// One card per player: a fresh entry beats a stale one, and a player profile beats a history record.
function getAllCurrentOverseasItems() {
  const items = [
    ...getCurrentOverseasPlayers().map((player) =>
      withOverseasFreshness({ ...player, sourceType: "player" }, getRegistrationCheckedAt(player))
    ),
    ...getActiveHistoricalOverseasRecords()
      .filter((record) => record.country !== "China PR")
      .map((record) =>
        withOverseasFreshness(toCurrentHistoricalOverseasItem(record), getOverseasRecordCheckedAt(record))
      )
  ];
  const byIdentity = new Map();

  for (const item of items) {
    const identity = getCurrentOverseasIdentity(item);
    const existing = byIdentity.get(identity);
    if (!existing || (existing.isStale && !item.isStale)) {
      byIdentity.set(identity, item);
    }
  }

  return [...byIdentity.values()].sort(compareCurrentOverseasItems);
}

function getCurrentOverseasItems() {
  return getAllCurrentOverseasItems().filter((item) => !item.isStale);
}

function getStaleOverseasItems() {
  return getAllCurrentOverseasItems().filter((item) => item.isStale);
}

function getHistoricalYearOptions() {
  const years = new Set();
  for (const record of flattenHistoricalOverseasRecords()) {
    for (const year of record.yearKeys ?? []) {
      if (Number(year) <= Number(getOverseasReferenceDate().slice(0, 4))) years.add(year);
    }
  }

  return [...years]
    .sort((left, right) => Number(right) - Number(left))
    .map((year) => ({
      value: year,
      label: year
    }));
}

function getCurrentlyAbroadIdentitySet() {
  return new Set(getAllCurrentOverseasItems().map(getCurrentOverseasIdentity));
}

function getChinaTeamLabel(level) {
  if (state.language === "en") {
    if (level === "u23") {
      return "China U23";
    }
    if (level === "u20") {
      return "China U20";
    }
    if (level === "u17") {
      return "China U17";
    }
    return "China";
  }

  if (level === "u23") {
    return "中国 U23";
  }
  if (level === "u20") {
    return "中国 U20";
  }
  if (level === "u17") {
    return "中国 U17";
  }
  return "中国队";
}

function summarizeChinaRecord(matches) {
  const items = Array.isArray(matches) ? matches : [];
  if (items.length === 0) {
    return "";
  }

  const counts = { W: 0, D: 0, L: 0 };
  for (const match of items) {
    if (counts[match.result] !== undefined) {
      counts[match.result] += 1;
    }
  }

  const playedMatches = counts.W + counts.D + counts.L;

  return t("home.focus.record", {
    matches: playedMatches || items.length,
    wins: counts.W,
    draws: counts.D,
    losses: counts.L
  });
}

function renderHomeFocusEvent(tournament) {
  if (!tournament) {
    return `<div class="empty-inline">${escapeHtml(t("common.loading"))}</div>`;
  }

  const teamLabel = getChinaTeamLabel(tournament.level);
  const recordText =
    summarizeChinaRecord(tournament.china_matches) ||
    t("home.focus.recordFallback", {
      team: teamLabel,
      summary: localizeText(tournament.china_summary)
    });

  return `
    <p class="eyebrow">${escapeHtml(t("home.nextEvent.eyebrow"))}</p>
    <h2>${escapeHtml(getTournamentDisplayName(tournament.id))}</h2>
    <p class="hero-side-note">${escapeHtml(formatRange(tournament.date_range))}</p>
    <div class="chip-row">
      <span class="chip">${formatLevelTag(tournament.level)}</span>
      <span class="chip">${formatStatus(tournament.status)}</span>
      <span class="chip">${formatChinaStatus(tournament.china_status)}</span>
    </div>
    <p class="focus-team-label">${escapeHtml(teamLabel)}</p>
    <p class="focus-team-record">${escapeHtml(recordText)}</p>
    <a class="primary-link primary-link-inline" href="${buildTournamentDetailUrl(tournament.id)}">${escapeHtml(t("tournaments.card.open"))}</a>
  `;
}

function renderHomeOverseasSummaryRow(entry) {
  return `
    <article class="summary-row">
      <div>
        <strong>${escapeHtml(getCountryPlayerLabel(entry.country))}</strong>
      </div>
      <div class="summary-stat">
        <span class="summary-stat-value">${escapeHtml(String(entry.currentCount))}</span>
        <span class="summary-stat-label">${escapeHtml(t("home.overseasSummary.currentShort"))}</span>
      </div>
      <div class="summary-stat">
        <span class="summary-stat-value">${escapeHtml(String(entry.verifiedRecords))}</span>
        <span class="summary-stat-label">${escapeHtml(t("home.overseasSummary.historyShort"))}</span>
      </div>
    </article>
  `;
}

function renderHomeTopicOverview(project, dossier, taggedPlayers) {
  if (!project || !dossier) {
    return `<div class="empty-inline">${escapeHtml(t("home.topic.empty"))}</div>`;
  }

  const roleLines = dossier.role_model ?? [];
  const batchCount = dossier.batch_roster_outline?.length ?? 0;
  const timelineCount = dossier.timeline?.length ?? 0;

  return `
    <div class="section-head">
      <div>
        <p class="eyebrow">${escapeHtml(t("home.topic.eyebrow"))}</p>
        <h2>${escapeHtml(t("home.topic.title"))}</h2>
      </div>
      <a class="inline-link" href="${buildPlayerTagUrl("donglu-football-boys")}">${escapeHtml(t("home.topic.link"))}</a>
    </div>
    <div class="chip-row">
      <span class="chip">${escapeHtml(formatTag("donglu-football-boys"))}</span>
      <span class="chip">${escapeHtml(t("home.topic.taggedPlayers", { count: taggedPlayers.length }))}</span>
      <span class="chip">${escapeHtml(t("home.topic.batchCount", { count: batchCount }))}</span>
      <span class="chip">${escapeHtml(t("home.topic.timelineCount", { count: timelineCount }))}</span>
    </div>
    <p class="topic-lead">${escapeHtml(localizeText(dossier.summary))}</p>
    <div class="topic-card-grid">
      <article class="story-card">
        <p class="eyebrow">${escapeHtml(t("home.topic.roleTitle"))}</p>
        <p>${escapeHtml(localizeText(roleLines[0], localizeText(dossier.summary)))}</p>
        ${roleLines[1] ? `<p class="small-note">${escapeHtml(localizeText(roleLines[1]))}</p>` : ""}
      </article>
      <article class="story-card">
        <p class="eyebrow">${escapeHtml(t("home.topic.scopeTitle"))}</p>
        <p>${escapeHtml(localizeText(dossier.scope_note))}</p>
      </article>
      <article class="story-card">
        <p class="eyebrow">${escapeHtml(t("home.topic.completedTitle"))}</p>
        <p>${escapeHtml(localizeText(project.completed, localizeText(project.summary)))}</p>
      </article>
      <article class="story-card">
        <p class="eyebrow">${escapeHtml(t("home.topic.nextTitle"))}</p>
        <p>${escapeHtml(localizeText(project.next_step))}</p>
      </article>
    </div>
  `;
}

function renderHomeTopicTimeline(dossier) {
  if (!dossier) {
    return `<div class="empty-inline">${escapeHtml(t("home.topic.empty"))}</div>`;
  }

  const timelineItems = (dossier.timeline ?? []).slice(0, 6);

  return `
    <div class="section-head">
      <div>
        <p class="eyebrow">${escapeHtml(t("home.topic.eyebrow"))}</p>
        <h2>${escapeHtml(t("home.topic.timelineTitle"))}</h2>
      </div>
      <a class="inline-link" href="${buildPlayerTagUrl("donglu-football-boys")}">${escapeHtml(t("home.topic.timelineLink"))}</a>
    </div>
    <div class="timeline-list">
      ${timelineItems
        .map(
          (item) => `
            <article class="timeline-item">
              <p class="timeline-label">${escapeHtml(item.date)}</p>
              <h3>${escapeHtml(localizeText(item.label))}</h3>
              <p>${escapeHtml(localizeText(item.detail))}</p>
            </article>
          `
        )
        .join("")}
    </div>
  `;
}

function renderHomeTopicBatchCard(batch) {
  const verifiedPlayers = batch.verified_players ?? [];
  const sampleNames = verifiedPlayers.slice(0, 6).join("、");

  return `
    <article class="story-card topic-batch-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(batch.confidence ?? "-")}</span>
        <span class="chip">${escapeHtml(t("home.topic.batchPlayers", { count: verifiedPlayers.length }))}</span>
      </div>
      <h3>${escapeHtml(localizeText(batch.label))}</h3>
      <p>${escapeHtml(localizeText(batch.note))}</p>
      <p class="small-note">${escapeHtml(t("home.topic.batchWindow", { value: localizeText(batch.time_window) }))}</p>
      ${sampleNames ? `<p class="topic-batch-meta">${escapeHtml(t("home.topic.batchSample", { value: sampleNames }))}</p>` : ""}
    </article>
  `;
}

function renderHomeTopicBatches(dossier) {
  if (!dossier) {
    return `<div class="empty-inline">${escapeHtml(t("home.topic.empty"))}</div>`;
  }

  const batches = dossier.batch_roster_outline ?? [];
  if (!batches.length) {
    return `<div class="empty-inline">${escapeHtml(t("home.topic.batchesEmpty"))}</div>`;
  }

  return `
    <div class="section-head">
      <div>
        <p class="eyebrow">${escapeHtml(t("home.topic.eyebrow"))}</p>
        <h2>${escapeHtml(t("home.topic.batchesTitle"))}</h2>
      </div>
      <a class="inline-link" href="${buildPlayerTagUrl("donglu-football-boys")}">${escapeHtml(t("home.topic.link"))}</a>
    </div>
    <div class="topic-batch-grid">
      ${batches.map(renderHomeTopicBatchCard).join("")}
    </div>
  `;
}

function renderHomePage() {
  const homePlayerCount = document.querySelector("#homePlayerCount");
  const homeOverseasCount = document.querySelector("#homeOverseasCount");
  const homeArchiveCount = document.querySelector("#homeArchiveCount");
  const homeUpdatedDate = document.querySelector("#homeUpdatedDate");
  const homeNextEventHero = document.querySelector("#homeNextEventHero");
  const homeRecentMatches = document.querySelector("#homeRecentMatches");
  const homeOverseasSummary = document.querySelector("#homeOverseasSummary");
  const homeFeatureTopic = document.querySelector("#homeFeatureTopic");
  const homeFeatureTopicTimeline = document.querySelector("#homeFeatureTopicTimeline");
  const homeFootballBoysBatches = document.querySelector("#homeFootballBoysBatches");

  const overseasPlayers = getCurrentOverseasItems();
  const heroEvent = getHomeFocusTournament();
  const footballBoysProject = getProjectById("donglu-football-boys");
  const footballBoysDossier = getDossierById("donglu-football-boys");
  const footballBoysPlayers = getPlayersByTag("donglu-football-boys");

  homePlayerCount.textContent = String(state.enrichedPlayers.length);
  homeOverseasCount.textContent = String(overseasPlayers.length);
  homeArchiveCount.textContent = String(state.overview.tournament_archive.length);
  homeUpdatedDate.textContent = formatDate(state.overview.generated_at);

  homeNextEventHero.innerHTML = renderHomeFocusEvent(heroEvent);

  homeRecentMatches.innerHTML = getRecentChinaMatches().map(renderRecentMatchCard).join("");

  homeOverseasSummary.innerHTML = getOverseasCountryMap().map(renderHomeOverseasSummaryRow).join("");

  if (homeFeatureTopic) {
    homeFeatureTopic.innerHTML = renderHomeTopicOverview(
      footballBoysProject,
      footballBoysDossier,
      footballBoysPlayers
    );
  }

  if (homeFeatureTopicTimeline) {
    homeFeatureTopicTimeline.innerHTML = renderHomeTopicTimeline(footballBoysDossier);
  }

  if (homeFootballBoysBatches) {
    homeFootballBoysBatches.innerHTML = renderHomeTopicBatches(footballBoysDossier);
  }
}

function renderRecentMatchCard(item) {
  return `
    <article class="match-row">
      <div class="chip-row">
        <span class="chip">${formatLevelTag(item.level)}</span>
        <span class="chip">${escapeHtml(getLabel(MATCH_RESULT_LABELS, item.result, item.result))}</span>
      </div>
      <h3><a class="inline-link" href="${buildTournamentDetailUrl(item.tournamentId)}">${escapeHtml(getTournamentDisplayName(item.tournamentId))}</a></h3>
      <p class="match-row-score">${escapeHtml(`${getChinaTeamLabel(item.level)} ${item.score} ${formatCountryName(item.opponent)}`)}</p>
      <p class="small-note">${escapeHtml(formatDate(item.date))}</p>
    </article>
  `;
}

function renderFocusTournamentCard(tournament) {
  const latest = getFocusTournamentLatestNote(tournament);
  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(getTournamentDisplayName(tournament.id, { short: true }))}</span>
        <span class="chip">${formatStatus(tournament.status)}</span>
      </div>
      <h3>${escapeHtml(getTournamentDisplayName(tournament.id))}</h3>
      <p>${escapeHtml(t("home.focus.status", { value: formatStatus(tournament.status) }))}</p>
      <p>${escapeHtml(t("home.focus.period", { value: formatRange(tournament.date_range) }))}</p>
      <p>${escapeHtml(t("home.focus.scope", { value: localizeText(tournament.headline) }))}</p>
      <p>${escapeHtml(t("home.focus.latest", { value: localizeText(latest) }))}</p>
      <p class="small-note">${escapeHtml(t("home.focus.sources", { count: (tournament.sources ?? []).length }))}</p>
      <a class="primary-link primary-link-inline" href="${buildTournamentDetailUrl(tournament.id)}">${escapeHtml(t("tournaments.card.open"))}</a>
    </article>
  `;
}

function renderProjectCard(project) {
  const goal = project.goal ? localizeText(project.goal) : localizeText(project.summary);
  const completed = project.completed ? localizeText(project.completed) : "";
  const tagChips = (project.focus_tags ?? [])
    .map((tag) => `<span class="chip">${escapeHtml(formatTag(tag))}</span>`)
    .join("");
  const dossier = getDossierById(project.id);
  return `
    <article class="stack-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(getLabel(PROJECT_PRIORITY_LABELS, project.priority, project.priority))}</span>
        <span class="chip">${formatStatus(project.status)}</span>
        ${tagChips}
      </div>
      <h3>${escapeHtml(project.name)}</h3>
      <p>${escapeHtml(t("home.project.goal", { value: goal }))}</p>
      ${completed ? `<p>${escapeHtml(t("home.project.completed", { value: completed }))}</p>` : ""}
      <p class="small-note">${escapeHtml(t("home.project.nextStep", { value: localizeText(project.next_step) }))}</p>
      ${dossier ? `<a class="primary-link primary-link-inline" href="./dossier.html?id=${encodeURIComponent(project.id)}">${escapeHtml(t("dossier.project.open"))}</a>` : ""}
    </article>
  `;
}

function initializePlayerFilters() {
  const params = new URLSearchParams(window.location.search);
  const supportedSorts = new Set(["age-asc", "age-desc", "market-value-desc", "market-value-asc"]);
  state.playerFilters.query = params.get("query") ?? "";
  state.playerFilters.country = params.get("country") ?? "all";
  state.playerFilters.ageBand = params.get("ageBand") ?? "all";
  state.playerFilters.competition = params.get("competition") ?? "all";
  state.playerFilters.leagueSystem = params.get("league") ?? "all";
  state.playerFilters.organizationType = params.get("organizationType") ?? "all";
  state.playerFilters.tag = params.get("tag") ?? "all";
  state.playerFilters.sort = supportedSorts.has(params.get("sort")) ? params.get("sort") : "default";
  state.playerFilters.view = params.get("view") === "table" ? "table" : "cards";

  const countryOptions = uniqueValues(state.enrichedPlayers.map((player) => player.country)).map(
    (value) => ({
      value,
      label: formatCountryName(value)
    })
  );
  const ageOptions = uniqueValues(state.enrichedPlayers.map((player) => player.age_band)).map((value) => ({
    value,
    label: formatAgeBand(value)
  }));
  const competitionOptions = uniqueValues(
    state.enrichedPlayers.flatMap((player) =>
      (player.tournament_participation ?? []).map((entry) => entry.competition_id).filter(Boolean)
    )
  ).map((value) => ({
    value,
    label: getTournamentDisplayName(value)
  }));
  const leagueOptions = uniqueValues(state.enrichedPlayers.map((player) => player.currentLeagueSystem)).map(
    (value) => ({
      value,
      label: formatLeagueSystem(value)
    })
  );
  const organizationTypeOptions = uniqueValues(
    state.enrichedPlayers.map((player) => player.organizationType)
  ).map((value) => ({
    value,
    label: getLabel(ORGANIZATION_TYPE_LABELS, value, value)
  }));
  const tagOptions = uniqueValues(state.enrichedPlayers.flatMap((player) => player.focus_tags ?? [])).map(
    (value) => ({
      value,
      label: formatTag(value)
    })
  );

  buildOptions(
    document.querySelector("#playerCountryFilter"),
    countryOptions,
    state.playerFilters.country,
    t("players.filters.allCountry")
  );
  buildOptions(
    document.querySelector("#playerAgeFilter"),
    ageOptions,
    state.playerFilters.ageBand,
    t("players.filters.allAgeBand")
  );
  buildOptions(
    document.querySelector("#playerCompetitionFilter"),
    competitionOptions,
    state.playerFilters.competition,
    t("players.filters.allCompetition")
  );
  buildOptions(
    document.querySelector("#playerLeagueFilter"),
    leagueOptions,
    state.playerFilters.leagueSystem,
    t("players.filters.allLeague")
  );
  buildOptions(
    document.querySelector("#playerOrganizationTypeFilter"),
    organizationTypeOptions,
    state.playerFilters.organizationType,
    t("players.filters.allOrganizationType")
  );
  buildOptions(
    document.querySelector("#playerTagFilter"),
    tagOptions,
    state.playerFilters.tag,
    t("players.filters.allTag")
  );
  const scoutingCountries = uniqueValues(
    (state.overview?.scouting_watchlist?.records ?? []).map((record) => record.country)
  ).map((value) => ({ value, label: formatCountryName(value) }));
  buildOptions(
    document.querySelector("#scoutingWatchCountryFilter"),
    scoutingCountries,
    state.scoutingCountry,
    t("players.scouting.allCountry")
  );
  const sortSelect = document.querySelector("#playerSortSelect");
  if (sortSelect) {
    const sortOptions = [
      { value: "default", label: t("players.sort.default") },
      { value: "age-asc", label: t("players.sort.ageAsc") },
      { value: "age-desc", label: t("players.sort.ageDesc") },
      { value: "market-value-desc", label: t("players.sort.marketValueDesc") },
      { value: "market-value-asc", label: t("players.sort.marketValueAsc") }
    ];
    sortSelect.innerHTML = sortOptions
      .map(
        (option) =>
          `<option value="${escapeHtml(option.value)}" ${option.value === state.playerFilters.sort ? "selected" : ""}>${escapeHtml(option.label)}</option>`
      )
      .join("");
  }
  setControlValue("#playerSearchInput", state.playerFilters.query);

  document.querySelector("#playerSearchInput")?.addEventListener("input", (event) => {
    state.playerFilters.query = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerCountryFilter")?.addEventListener("change", (event) => {
    state.playerFilters.country = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerAgeFilter")?.addEventListener("change", (event) => {
    state.playerFilters.ageBand = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerCompetitionFilter")?.addEventListener("change", (event) => {
    state.playerFilters.competition = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerLeagueFilter")?.addEventListener("change", (event) => {
    state.playerFilters.leagueSystem = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerOrganizationTypeFilter")?.addEventListener("change", (event) => {
    state.playerFilters.organizationType = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerTagFilter")?.addEventListener("change", (event) => {
    state.playerFilters.tag = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#playerSortSelect")?.addEventListener("change", (event) => {
    state.playerFilters.sort = event.target.value;
    renderPlayersPage();
  });
  document.querySelector("#viewCardsButton")?.addEventListener("click", () => {
    state.playerFilters.view = "cards";
    renderPlayersPage();
  });
  document.querySelector("#viewTableButton")?.addEventListener("click", () => {
    state.playerFilters.view = "table";
    renderPlayersPage();
  });
  document.querySelector("#playerResetButton")?.addEventListener("click", () => {
    state.playerFilters.query = "";
    state.playerFilters.country = "all";
    state.playerFilters.ageBand = "all";
    state.playerFilters.competition = "all";
    state.playerFilters.leagueSystem = "all";
    state.playerFilters.organizationType = "all";
    state.playerFilters.tag = "all";
    state.playerFilters.sort = "default";
    state.playerFilters.view = "cards";
    renderPlayersPage();
  });
  document.querySelector("#scoutingWatchCountryFilter")?.addEventListener("change", (event) => {
    state.scoutingCountry = event.target.value;
    renderPlayersPage();
  });
}

function renderScoutingWatchlist() {
  const watchlist = state.overview?.scouting_watchlist;
  const grid = document.querySelector("#scoutingWatchGrid");
  const meta = document.querySelector("#scoutingWatchMeta");
  const caveat = document.querySelector("#scoutingWatchCaveat");
  const collections = document.querySelector("#scoutingWatchCollections");
  if (!watchlist || !grid || !meta) {
    return;
  }

  const records = (watchlist.records ?? []).filter(
    (record) => state.scoutingCountry === "all" || record.country === state.scoutingCountry
  );
  setControlValue("#scoutingWatchCountryFilter", state.scoutingCountry);
  meta.textContent = t("players.scouting.meta", {
    count: records.length,
    total: watchlist.records.length,
    countries: watchlist.scope.country_count
  });
  if (caveat) {
    caveat.textContent = localizeText(watchlist.source.caveat);
  }
  grid.innerHTML = records
    .map((record) => {
      const rating = record.potential_rating === null
        ? t("players.scouting.unrated")
        : t("players.scouting.rating", { value: record.potential_rating });
      return `
        <article class="player-card">
          <div class="chip-row">
            <span class="chip">${renderCountryLabel(record.country)}</span>
            <span class="chip">${escapeHtml(String(record.birth_year))}</span>
            <span class="chip">${escapeHtml(t(`players.scouting.type.${record.report_type}`))}</span>
          </div>
          <h3>${escapeHtml(record.local_name || record.name)}</h3>
          ${record.local_name ? `<p class="small-note">${escapeHtml(record.name)}</p>` : ""}
          <p>${escapeHtml(rating)}</p>
          <p class="small-note">${escapeHtml(localizeText(record.summary))}</p>
          <p class="small-note">${escapeHtml(t("players.scouting.checked", { date: formatDate(record.source_checked_at) }))}</p>
          <div class="chip-row">
            ${record.player_id ? `<a class="primary-link primary-link-inline" href="${buildPlayerDetailUrl(record.player_id)}">${escapeHtml(t("players.scouting.profile"))}</a>` : ""}
            <a class="primary-link primary-link-inline" href="${escapeHtml(record.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("players.scouting.original"))}</a>
          </div>
        </article>
      `;
    })
    .join("");
  if (collections) {
    collections.innerHTML = (watchlist.related_collections ?? [])
      .map(
        (collection) => `
          <a class="primary-link primary-link-inline" href="${escapeHtml(collection.url)}" target="_blank" rel="noreferrer">
            ${escapeHtml(localizeText(collection.name))} · ${renderCountryLabel(collection.country)}
          </a>
        `
      )
      .join("");
  }

  const eyeballAudit = (watchlist.source_audits ?? []).find((audit) => audit.source?.name === "Eyeball");
  const eyeballMeta = document.querySelector("#eyeballWatchMeta");
  const eyeballCaveat = document.querySelector("#eyeballWatchCaveat");
  const eyeballGrid = document.querySelector("#eyeballWatchGrid");
  if (eyeballAudit && eyeballGrid) {
    const leads = eyeballAudit.asia_linked_leads ?? [];
    if (eyeballMeta) {
      eyeballMeta.textContent = t("players.scouting.eyeball.meta", {
        count: leads.length,
        afc: eyeballAudit.scope?.named_afc_player_count ?? 0
      });
    }
    if (eyeballCaveat) {
      eyeballCaveat.textContent = localizeText(eyeballAudit.source?.caveat);
    }
    eyeballGrid.innerHTML = leads
      .map((lead) => `
        <article class="player-card">
          <div class="chip-row">
            <span class="chip">${renderCountryLabel(lead.nationality)}</span>
            <span class="chip">${escapeHtml(String(lead.birth_year))}</span>
            <span class="chip">${escapeHtml(t("players.scouting.eyeball.relation"))}</span>
            <span class="chip">${escapeHtml(t("players.scouting.eyeball.boundary"))}</span>
          </div>
          <h3>${escapeHtml(lead.name)}</h3>
          <p>${escapeHtml(t("players.scouting.eyeball.destination", { club: lead.destination_club_at_source }))}</p>
          <p class="small-note">${escapeHtml(localizeText(lead.note))}</p>
          <p class="small-note">${escapeHtml(t("players.scouting.checked", { date: formatDate(lead.source_checked_at) }))}</p>
          <div class="chip-row">
            <a class="primary-link primary-link-inline" href="${escapeHtml(lead.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("players.scouting.eyeball.source"))}</a>
            <a class="primary-link primary-link-inline" href="${escapeHtml(lead.official_verification.url)}" target="_blank" rel="noreferrer">${escapeHtml(t("players.scouting.eyeball.official"))}</a>
          </div>
        </article>
      `)
      .join("");
  }
}

function getFilteredPlayers() {
  return state.enrichedPlayers
    .filter((player) => {
      const matchesQuery =
        state.playerFilters.query === "" ||
        normalize(player.searchBlob).includes(normalize(state.playerFilters.query));
      const matchesCountry =
        state.playerFilters.country === "all" || player.country === state.playerFilters.country;
      const matchesAge =
        state.playerFilters.ageBand === "all" || player.age_band === state.playerFilters.ageBand;
      const matchesCompetition =
        state.playerFilters.competition === "all" ||
        (player.tournament_participation ?? []).some(
          (entry) => entry.competition_id === state.playerFilters.competition
        );
      const matchesLeague =
        state.playerFilters.leagueSystem === "all" ||
        player.currentLeagueSystem === state.playerFilters.leagueSystem;
      const matchesOrganizationType =
        state.playerFilters.organizationType === "all" ||
        player.organizationType === state.playerFilters.organizationType;
      const matchesTag =
        state.playerFilters.tag === "all" ||
        (player.focus_tags ?? []).includes(state.playerFilters.tag);

      return matchesQuery && matchesCountry && matchesAge && matchesCompetition && matchesLeague && matchesOrganizationType && matchesTag;
    })
    .sort(getPlayerSortComparator(state.playerFilters.sort));
}

function comparePlayersByAge(direction) {
  return (left, right) => {
    if (left.age !== right.age) {
      return direction === "asc" ? left.age - right.age : right.age - left.age;
    }

    if (left.birth_date !== right.birth_date) {
      return direction === "asc"
        ? right.birth_date.localeCompare(left.birth_date)
        : left.birth_date.localeCompare(right.birth_date);
    }

    return getPlayerPrimaryName(left).localeCompare(getPlayerPrimaryName(right), getSortLocale());
  };
}

function comparePlayersByCurrentMarketValue(direction) {
  return (left, right) => {
    const leftHasValue = left.marketValueCurrentEur > 0;
    const rightHasValue = right.marketValueCurrentEur > 0;
    if (leftHasValue !== rightHasValue) {
      return leftHasValue ? -1 : 1;
    }

    if (leftHasValue && left.marketValueCurrentEur !== right.marketValueCurrentEur) {
      return direction === "asc"
        ? left.marketValueCurrentEur - right.marketValueCurrentEur
        : right.marketValueCurrentEur - left.marketValueCurrentEur;
    }

    return getPlayerPrimaryName(left).localeCompare(getPlayerPrimaryName(right), getSortLocale());
  };
}

function getPlayerSortComparator(sort) {
  if (sort === "age-asc") {
    return comparePlayersByAge("asc");
  }
  if (sort === "age-desc") {
    return comparePlayersByAge("desc");
  }
  if (sort === "market-value-desc") {
    return comparePlayersByCurrentMarketValue("desc");
  }
  if (sort === "market-value-asc") {
    return comparePlayersByCurrentMarketValue("asc");
  }
  return sortPlayers;
}

function comparePlayersByMarketValue(field) {
  return (left, right) => {
    if (right[field] !== left[field]) {
      return right[field] - left[field];
    }

    const rightDate =
      field === "marketValuePeakEur"
        ? right.market_value?.peak?.date ?? ""
        : right.market_value?.current?.date ?? "";
    const leftDate =
      field === "marketValuePeakEur"
        ? left.market_value?.peak?.date ?? ""
        : left.market_value?.current?.date ?? "";

    if (rightDate !== leftDate) {
      return rightDate.localeCompare(leftDate);
    }

    return getPlayerPrimaryName(left).localeCompare(getPlayerPrimaryName(right), getSortLocale());
  };
}

function buildCurrentMarketValueRankingMeta(player) {
  const peakDate = player.market_value?.peak?.date ? formatDate(player.market_value.peak.date) : t("common.pending");
  return t("players.rankings.currentMeta", {
    value: formatMarketValuePoint(player.market_value?.peak),
    date: peakDate
  });
}

function buildPeakMarketValueRankingMeta(player) {
  const peakDate = player.market_value?.peak?.date ? formatDate(player.market_value.peak.date) : t("common.pending");
  if (player.market_value?.current) {
    return t("players.rankings.peakMeta", {
      value: formatMarketValuePoint(player.market_value.current),
      date: peakDate
    });
  }

  return t("players.rankings.peakMetaNoCurrent", {
    date: peakDate
  });
}

function renderPlayerMarketValueRankingPanel(title, coverageLabel, players, amountKey, metaBuilder, emptyKey) {
  return `
    <div class="section-head compact-head">
      <div>
        <p class="eyebrow">${escapeHtml(t("players.rankings.eyebrow"))}</p>
        <h2>${escapeHtml(title)}</h2>
      </div>
    </div>
    <p class="section-note">${escapeHtml(coverageLabel)}</p>
    ${
      players.length > 0
        ? `
          <div class="market-ranking-list">
            ${players
              .map(
                (player, index) => `
                  <article class="market-ranking-row">
                    <span class="market-ranking-rank">${String(index + 1).padStart(2, "0")}</span>
                    ${renderPlayerAvatar(`player:${player.id}`, getPlayerPrimaryName(player))}
                    <div class="market-ranking-body">
                      <a class="market-ranking-link" href="${buildPlayerDetailUrl(player.id)}">${escapeHtml(getPlayerPrimaryName(player))}</a>
                      <p class="small-note">${renderCountryLabel(player.country)} · ${escapeHtml(formatAgeBand(player.age_band))} · ${escapeHtml(formatPosition(player.primary_position))} · ${escapeHtml(getPlayerAffiliation(player).directoryTeam)}</p>
                      <p class="small-note">${escapeHtml(metaBuilder(player))}</p>
                    </div>
                    <div class="market-ranking-value">
                      <strong>${escapeHtml(formatMarketValuePoint(player.market_value?.[amountKey]))}</strong>
                      <span class="small-note">${escapeHtml(formatDate(player.market_value?.[amountKey]?.date ?? getPlayerLastMarketValueCheck(player)))}</span>
                    </div>
                  </article>
                `
              )
              .join("")}
          </div>
        `
        : `<div class="empty-inline">${escapeHtml(t(emptyKey))}</div>`
    }
    <p class="small-note market-ranking-note">${escapeHtml(t("players.rankings.note"))}</p>
  `;
}

function renderHistoricalMarketValueRankingPanel() {
  const ranking = state.overview?.overseas_history?.market_value_peak_ranking;
  const entries = [...(ranking?.entries ?? [])].sort((left, right) => {
    if (right.peak.eur !== left.peak.eur) {
      return right.peak.eur - left.peak.eur;
    }
    return left.name.localeCompare(right.name, getSortLocale());
  });

  return `
    <div class="section-head compact-head">
      <div>
        <p class="eyebrow">${escapeHtml(t("players.rankings.eyebrow"))}</p>
        <h2>${escapeHtml(t("players.rankings.historyTitle"))}</h2>
      </div>
    </div>
    <p class="section-note">${escapeHtml(t("players.rankings.historyCoverage", { count: entries.length }))}</p>
    ${
      entries.length > 0
        ? `<div class="market-ranking-list market-ranking-history-list">
            ${entries
              .map((entry, index) => {
                const previousEntry = entries[index - 1];
                const rank = previousEntry?.peak.eur === entry.peak.eur
                  ? entries.findIndex((candidate) => candidate.peak.eur === entry.peak.eur) + 1
                  : index + 1;
                const primaryName = state.language === "en" ? entry.name : entry.local_name;
                const secondaryName = state.language === "en" ? entry.local_name : entry.name;
                const status = entry.retired
                  ? t("players.rankings.historyRetired")
                  : t("players.rankings.historyCurrent", { value: formatMarketValuePoint(entry.current) });

                return `
                  <article class="market-ranking-row">
                    <span class="market-ranking-rank">${String(rank).padStart(2, "0")}</span>
                    ${renderPlayerAvatar(`mvp:${entry.id}`, primaryName)}
                    <div class="market-ranking-body">
                      <a class="market-ranking-link" href="${escapeHtml(entry.transfermarkt.market_value_url)}" target="_blank" rel="noreferrer">${escapeHtml(primaryName)}</a>
                      <p class="small-note">${escapeHtml(secondaryName)} · ${renderCountryLabel(entry.country)}</p>
                      <p class="small-note">${escapeHtml(t("players.rankings.historyMeta", {
                        club: formatClubName(entry.peak.club),
                        date: formatDate(entry.peak.date),
                        age: entry.peak.age
                      }))}</p>
                    </div>
                    <div class="market-ranking-value">
                      <strong>${escapeHtml(formatMarketValuePoint(entry.peak))}</strong>
                      <span class="small-note">${escapeHtml(status)}</span>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>`
        : `<div class="empty-inline">${escapeHtml(t("players.rankings.historyEmpty"))}</div>`
    }
    <p class="small-note market-ranking-note">${escapeHtml(t("players.rankings.historyNote"))}</p>
  `;
}

function renderPlayersPage() {
  const cardGrid = document.querySelector("#playerCardGrid");
  const tableWrap = document.querySelector("#playerTableWrap");
  const tableBody = document.querySelector("#playerTableBody");
  const emptyState = document.querySelector("#playerListEmptyState");
  const meta = document.querySelector("#playerResultsMeta");
  const cardsButton = document.querySelector("#viewCardsButton");
  const tableButton = document.querySelector("#viewTableButton");
  const currentRankingPanel = document.querySelector("#playerMarketValueCurrent");
  const peakRankingPanel = document.querySelector("#playerMarketValuePeak");
  const historicalRankingPanel = document.querySelector("#playerMarketValueHistorical");

  const players = getFilteredPlayers();
  const allCurrentMarketValuePlayers = players
    .filter((player) => player.marketValueCurrentEur > 0)
    .sort(comparePlayersByMarketValue("marketValueCurrentEur"));
  const currentMarketValuePlayers = allCurrentMarketValuePlayers.slice(0, PLAYER_MARKET_VALUE_RANK_LIMIT);
  const allPeakMarketValuePlayers = players
    .filter((player) => player.marketValuePeakEur > 0)
    .sort(comparePlayersByMarketValue("marketValuePeakEur"));
  const peakMarketValuePlayers = allPeakMarketValuePlayers.slice(0, PLAYER_MARKET_VALUE_RANK_LIMIT);

  setControlValue("#playerSearchInput", state.playerFilters.query);
  setControlValue("#playerCountryFilter", state.playerFilters.country);
  setControlValue("#playerAgeFilter", state.playerFilters.ageBand);
  setControlValue("#playerCompetitionFilter", state.playerFilters.competition);
  setControlValue("#playerLeagueFilter", state.playerFilters.leagueSystem);
  setControlValue("#playerOrganizationTypeFilter", state.playerFilters.organizationType);
  setControlValue("#playerTagFilter", state.playerFilters.tag);
  setControlValue("#playerSortSelect", state.playerFilters.sort);
  replaceQueryParams({
    query: state.playerFilters.query,
    country: state.playerFilters.country,
    ageBand: state.playerFilters.ageBand,
    competition: state.playerFilters.competition,
    league: state.playerFilters.leagueSystem,
    organizationType: state.playerFilters.organizationType,
    tag: state.playerFilters.tag,
    sort: state.playerFilters.sort,
    view: state.playerFilters.view
  });

  meta.textContent = t("players.meta.results", {
    count: players.length,
    total: state.enrichedPlayers.length
  });
  cardsButton.classList.toggle("is-active", state.playerFilters.view === "cards");
  tableButton.classList.toggle("is-active", state.playerFilters.view === "table");
  cardGrid.hidden = state.playerFilters.view !== "cards";
  tableWrap.hidden = state.playerFilters.view !== "table";
  if (currentRankingPanel) {
    currentRankingPanel.innerHTML = renderPlayerMarketValueRankingPanel(
      t("players.rankings.currentTitle"),
      t("players.rankings.coverageCurrent", {
        count: allCurrentMarketValuePlayers.length,
        total: players.length
      }),
      currentMarketValuePlayers,
      "current",
      buildCurrentMarketValueRankingMeta,
      "players.rankings.currentEmpty"
    );
  }
  if (peakRankingPanel) {
    peakRankingPanel.innerHTML = renderPlayerMarketValueRankingPanel(
      t("players.rankings.peakTitle"),
      t("players.rankings.coveragePeak", {
        count: allPeakMarketValuePlayers.length,
        total: players.length
      }),
      peakMarketValuePlayers,
      "peak",
      buildPeakMarketValueRankingMeta,
      "players.rankings.peakEmpty"
    );
  }
  if (historicalRankingPanel) {
    historicalRankingPanel.innerHTML = renderHistoricalMarketValueRankingPanel();
  }
  renderScoutingWatchlist();

  cardGrid.innerHTML = players.map((player) => renderPlayerCard(player, false)).join("");
  tableBody.innerHTML = players.map(renderPlayerTableRow).join("");
  emptyState.hidden = players.length > 0;
}

function renderPlayerCard(player, compact) {
  const primaryName = getPlayerPrimaryName(player);
  const secondaryNames = getPlayerSecondaryNames(player).join(" / ");
  const affiliation = getPlayerAffiliation(player);
  const marketValueSummary = buildPlayerCardMarketValueSummary(player);
  return `
    <article class="player-card ${compact ? "player-card-compact" : ""}">
      <div class="chip-row">
        <span class="chip">${renderCountryLabel(player.country)}</span>
        <span class="chip">${formatAgeBand(player.age_band)}</span>
        ${player.foreignRegistration ? `<span class="chip accent-chip">${formatBucket(player.overseasBucket)}</span>` : ""}
      </div>
      <div class="player-card-head">
        ${renderPlayerAvatar(`player:${player.id}`, primaryName, "md")}
        <div>
          <h3>${escapeHtml(primaryName)}</h3>
          ${secondaryNames ? `<p class="small-note">${escapeHtml(secondaryNames)}</p>` : ""}
        </div>
      </div>
      <p>${escapeHtml(formatPosition(player.primary_position))} · ${escapeHtml(formatAge(player.age))}</p>
      <p class="small-note">${escapeHtml(affiliation.directoryTeam || t("players.card.clubPending"))} · ${escapeHtml(formatLeagueSystem(player.currentLeagueSystem))}</p>
      ${marketValueSummary ? `<p class="small-note">${escapeHtml(marketValueSummary)}</p>` : ""}
      <p class="small-note">${escapeHtml(summarizePathway(player.training_pathway))}</p>
      <div class="chip-row">${renderTagChips((player.focus_tags ?? []).slice(0, compact ? 2 : 4))}</div>
      <a class="primary-link primary-link-inline" href="${buildPlayerDetailUrl(player.id)}">${escapeHtml(t("players.card.viewProfile"))}</a>
    </article>
  `;
}

function renderOverseasReviewChip(item) {
  if (!item.isStale) {
    return "";
  }
  const label = item.checkedAt
    ? t("overseas.review.chip", { date: item.checkedAt })
    : t("overseas.review.chipUndated");
  return `<span class="chip review-chip">${escapeHtml(label)}</span>`;
}

function renderCurrentOverseasItem(item, compact) {
  const historical = item.sourceType === "history";
  const primaryName = getCurrentOverseasItemPrimaryName(item);
  const secondaryNames = historical ? item.name : getPlayerSecondaryNames(item).join(" / ");
  const originStep = getDomesticOriginStep(item.training_pathway, item.country);
  const foreignStep = historical ? null : getLatestForeignPathwayStep(item.training_pathway, item.country);
  const club = historical ? formatClubName(item.club) : getPlayerAffiliation(item).currentTeam;
  const league = historical ? item.league : formatLeagueSystem(item.currentLeagueSystem);
  const sources = historical ? item.source_links ?? [] :
    (item.source_layers ?? []).filter((source) => source.fields?.includes("registration_club"));
  const checkedAt = item.checkedAt ?? (historical ? getOverseasRecordCheckedAt(item) : getRegistrationCheckedAt(item));
  const dateKey = item.registration_club?.status === "tournament-snapshot"
    ? "overseas.registration.snapshot" : "overseas.registration.checked";

  return `
    <article class="player-card ${compact ? "player-card-compact" : ""}">
      <div class="chip-row">
        <span class="chip">${renderCountryLabel(item.country)}</span>
        <span class="chip accent-chip">${formatBucket(item.overseasBucket)}</span>
        <span class="chip team-level-chip team-level-${escapeHtml(item.overseasTeamLevel)}">${escapeHtml(formatOverseasTeamLevel(item.overseasTeamLevel))}</span>
        ${historical ? "" : `<span class="chip">${formatAgeBand(item.age_band)}</span>`}
        ${renderOverseasReviewChip(item)}
      </div>
      <div class="player-card-head">
        ${renderPlayerAvatar(historical ? `history:${item.id}` : `player:${item.id}`, primaryName, "md")}
        <div>
          <h3>${escapeHtml(primaryName)}</h3>
          ${secondaryNames ? `<p class="small-note">${escapeHtml(secondaryNames)}</p>` : ""}
        </div>
      </div>
      ${historical ? "" : `<p>${escapeHtml(formatPosition(item.primary_position))} · ${escapeHtml(formatAge(item.age))}</p>`}
      <p>${escapeHtml(t("overseas.card.affiliation", { value: club || t("players.card.clubPending") }))}</p>
      <p>${escapeHtml(t("home.overseasCard.league", { value: league || t("common.unknown") }))}</p>
      <p class="small-note">${escapeHtml(t(dateKey, { date: checkedAt ? formatDate(checkedAt) : t("common.unknown") }))}</p>
      ${compact ? "" : renderOverseasAppearances(item)}
      ${originStep ? `<p class="small-note">${escapeHtml(t("home.overseasCard.origin", { value: formatClubName(originStep.organization) }))}</p>` : ""}
      ${compact ? "" : `<details><summary>${escapeHtml(t("overseas.card.background"))}</summary>
        ${historical
          ? `<p class="small-note">${escapeHtml(item.season)} · ${escapeHtml(localizeText(item.appearance_label ?? ""))}</p><p class="small-note">${escapeHtml(localizeText(item.summary))}</p>`
          : `<p class="small-note">${escapeHtml(t("home.overseasCard.path", { value: formatOverseasPathSummary(foreignStep) }))}</p>`}
      </details>`}
      ${sources.length ? `<details><summary>${escapeHtml(t("overseas.countryNotes.sources"))}</summary>${renderLinkPills(sources)}</details>` : ""}
      ${historical ? "" : `<a class="primary-link primary-link-inline" href="${buildPlayerDetailUrl(item.id)}">${escapeHtml(t("players.card.viewProfile"))}</a>`}
    </article>
  `;
}

function renderOverseasAppearances(item) {
  const records = getOverseasAppearanceEvidence(item, state.overview, getOverseasReferenceDate());
  const hasTotal = records.some((record) => record.scope === "season-total");
  return `<div class="overseas-appearances">
    <strong class="small-note">${escapeHtml(t("overseas.appearances.title"))}</strong>
    ${hasTotal ? "" : `<p class="small-note">${escapeHtml(t("overseas.appearances.unknown"))}</p>`}
    ${records.map((record) => `
      <p class="small-note">${escapeHtml(`${record.season} · ${formatClubName(record.team)} · ${record.competition}`)}</p>
      <p class="small-note">${escapeHtml(t(record.scope === "single-match" ? "overseas.appearances.partial" : "overseas.appearances.total"))}：
        ${escapeHtml(record.appearances === null ? t("overseas.appearances.countUnknown") : t("overseas.appearances.count", { count: record.appearances }))}
        ${record.minutes === null ? "" : ` · ${escapeHtml(t("overseas.appearances.minutes", { count: record.minutes }))}`}
      </p>
      <p class="small-note">${escapeHtml(t("overseas.appearances.asOf", { date: formatDate(record.asOf), checked: formatDate(record.checkedAt) }))}</p>
      ${record.note ? `<p class="small-note">${escapeHtml(localizeText(record.note))}</p>` : ""}
      ${renderLinkPills(record.sources)}
    `).join("")}
  </div>`;
}

function renderPlayerTableRow(player) {
  const primaryName = getPlayerPrimaryName(player);
  const secondaryNames = getPlayerSecondaryNames(player).join(" / ");
  const affiliation = getPlayerAffiliation(player);
  return `
    <tr>
      <td>
        <div class="table-player">
          ${renderPlayerAvatar(`player:${player.id}`, primaryName)}
          <div>
            <strong>${escapeHtml(primaryName)}</strong>
            <div class="small-note">${escapeHtml(secondaryNames || "-")}</div>
          </div>
        </div>
      </td>
      <td>${renderCountryLabel(player.country)}</td>
      <td>${escapeHtml(formatAge(player.age))}</td>
      <td>${renderPlayerTableMarketValue(player)}</td>
      <td>${escapeHtml(affiliation.directoryTeam || "-")}</td>
      <td>${escapeHtml(formatLeagueSystem(player.currentLeagueSystem))}</td>
      <td>${escapeHtml((player.focus_tags ?? []).slice(0, 3).map(formatTag).join(" / ") || "-")}</td>
      <td><a class="inline-link" href="${buildPlayerDetailUrl(player.id)}">${escapeHtml(t("players.card.details"))}</a></td>
    </tr>
  `;
}

function renderPlayerTableMarketValue(player) {
  const current = player.market_value?.current;
  const peak = player.market_value?.peak;
  if (!current && !peak) {
    return "-";
  }

  return `
    ${current ? `<strong>${escapeHtml(formatMarketValuePoint(current))}</strong>` : `<span>${escapeHtml(t("playerDetail.status.marketValueUnavailable"))}</span>`}
    ${peak ? `<div class="small-note">${escapeHtml(t("players.table.marketValuePeak", { value: formatMarketValuePoint(peak) }))}</div>` : ""}
  `;
}

function renderDetailInfoCard(eyebrow, title, items) {
  return `
    <article class="stack-card info-card">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h3>${escapeHtml(title)}</h3>
      <dl class="info-list">
        ${items
          .map(
            (item) => `
              <div class="info-row">
                <dt>${escapeHtml(item.label)}</dt>
                <dd>${item.html ?? escapeHtml(item.value)}</dd>
              </div>
            `
          )
          .join("")}
      </dl>
    </article>
  `;
}

function renderStatusItem(label, value) {
  return `
    <div class="status-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(value)}</dd>
    </div>
  `;
}

function getYouthSystemsPayload() {
  return state.overview?.youth_development_systems ?? { checked_at: null, systems: [] };
}

function getYouthCompetitionMap() {
  return new Map(
    getYouthSystemsPayload().systems.flatMap((system) =>
      (system.competitions ?? []).map((competition) => [competition.id, { ...competition, country: system.country }])
    )
  );
}

function buildPathwaysUrl(country, competitionId = "") {
  const params = new URLSearchParams();
  if (country) params.set("country", country);
  const suffix = competitionId ? `#${encodeURIComponent(competitionId)}` : "";
  return `./pathways.html?${params.toString()}${suffix}`;
}

function renderPlayerSourceLayers(player) {
  const layers = player.source_layers ?? [];
  if (layers.length === 0) {
    return `<div class="empty-inline">${escapeHtml(t("playerDetail.sources.empty"))}</div>`;
  }

  const order = [
    "afc-registration",
    "national-fa-profile",
    "school-profile",
    "university-profile",
    "club-academy-profile",
    "club-profile",
    "league-registration"
  ];
  const groups = new Map();
  for (const layer of layers) {
    if (!groups.has(layer.type)) groups.set(layer.type, []);
    groups.get(layer.type).push(layer);
  }

  return [...groups.entries()]
    .sort((left, right) => order.indexOf(left[0]) - order.indexOf(right[0]))
    .map(
      ([type, entries]) => `
        <section class="source-layer-group">
          <h3>${escapeHtml(getLabel(SOURCE_LAYER_TYPE_LABELS, type, type))}</h3>
          <div class="story-grid">
            ${entries
              .map(
                (layer) => `
                  <article class="stack-card source-layer-card">
                    <h4>${escapeHtml(layer.label)}</h4>
                    <p>${escapeHtml(localizeText(layer.claim))}</p>
                    <p class="small-note">${escapeHtml(t("playerDetail.sources.fields", { fields: layer.fields.join(", ") }))}</p>
                    <p class="small-note">${escapeHtml(t("playerDetail.sources.checked", {
                      date: formatDate(layer.checked_at),
                      confidence: getLabel(SOURCE_LAYER_CONFIDENCE_LABELS, layer.confidence, layer.confidence)
                    }))}</p>
                    <a class="inline-link" href="${escapeHtml(layer.url)}" target="_blank" rel="noreferrer">${escapeHtml(layer.url)}</a>
                  </article>
                `
              )
              .join("")}
          </div>
        </section>
      `
    )
    .join("");
}

function renderPlayerDetailPage() {
  const hero = document.querySelector("#playerDetailHero");
  const body = document.querySelector("#playerDetailBody");
  const stats = document.querySelector("#playerDetailStats");
  const marketValueHistory = document.querySelector("#playerMarketValueHistory");
  const pathwayTimeline = document.querySelector("#playerPathwayTimeline");
  const sourceLayers = document.querySelector("#playerSourceLayers");
  const participationList = document.querySelector("#playerParticipationList");
  const recentContributions = document.querySelector("#playerRecentContributions");
  const externalLinks = document.querySelector("#playerExternalLinks");

  const params = new URLSearchParams(window.location.search);
  const playerId = params.get("id");
  const player = state.enrichedPlayers.find((item) => item.id === playerId);

  if (!player) {
    document.title = t("page.player-detail.title");
    hero.innerHTML = `
      <div class="hero-copy">
        <p class="eyebrow">${escapeHtml(t("playerDetail.breadcrumb.detail"))}</p>
        <h1>${escapeHtml(t("playerDetail.notFound.title"))}</h1>
        <p class="hero-text">${escapeHtml(t("playerDetail.notFound.text"))}</p>
        <div class="hero-actions">
          <a class="primary-link" href="./players.html">${escapeHtml(t("playerDetail.notFound.back"))}</a>
        </div>
      </div>
    `;
    return;
  }

  const displayName = getPlayerPrimaryName(player);
  const nameMeta = getPlayerNameMeta(player);
  const names = getPlayerNames(player);
  const affiliation = getPlayerAffiliation(player);
  const birthYear = getBirthYear(player.birth_date);
  const marketValue = getPlayerMarketValueRecord(player);
  const transfermarktStatus = getTransfermarktStatusLabel(player);
  const currentMarketValue = marketValue?.current ? formatMarketValuePoint(marketValue.current) : null;
  const peakMarketValue = marketValue?.peak ? formatMarketValuePoint(marketValue.peak) : null;
  const linkedProjectProfile = (state.overview?.dossiers ?? [])
    .flatMap((dossier) =>
      (dossier.external_player_profiles ?? []).map((profile) => ({
        dossierId: dossier.id,
        profile
      }))
    )
    .find((entry) => entry.profile.player_id === player.id);
  const verificationLabel = getLabel(
    VERIFICATION_STATUS_LABELS,
    player.verification?.status,
    player.verification?.status ?? "unverified"
  );

  document.title =
    state.language === "en" ? `${displayName} | Player Detail` : `${displayName} | 球员详情`;

  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">${escapeHtml(t("playerDetail.breadcrumb.detail"))}</p>
      <h1>${escapeHtml(displayName)}</h1>
      ${nameMeta ? `<p class="hero-side-note">${escapeHtml(nameMeta)}</p>` : ""}
      <p class="hero-text">${escapeHtml(buildPlayerHeroSummary(player, affiliation))}</p>
      ${collectPlayerMilestones(player)
        .map((text) => `<p class="hero-milestone">${escapeHtml(text)}</p>`)
        .join("")}
      <div class="chip-row">
        <span class="chip">${renderCountryLabel(player.country)}</span>
        <span class="chip">${formatAgeBand(player.age_band)}</span>
        <span class="chip">${escapeHtml(affiliation.system)}</span>
        ${(player.focus_tags ?? []).slice(0, 5).map((tag) => `<span class="chip">${escapeHtml(formatTag(tag))}</span>`).join("")}
      </div>
      <div class="hero-actions detail-action-row">
        <a class="primary-link" href="#playerLinksSection">${escapeHtml(t("playerDetail.actions.links"))}</a>
        <a class="secondary-link" href="#playerCompetitionSection">${escapeHtml(t("playerDetail.actions.competition"))}</a>
        ${linkedProjectProfile ? `<a class="secondary-link" href="${buildDossierPlayerDetailUrl(linkedProjectProfile.dossierId, linkedProjectProfile.profile.id)}">${escapeHtml(t("dossier.player.projectProfile"))}</a>` : ""}
      </div>
    </div>
    <aside class="hero-spotlight status-spotlight">
      ${renderPlayerInfoboxImage(`player:${player.id}`, displayName)}
      <p class="eyebrow">${escapeHtml(t("playerDetail.status.eyebrow"))}</p>
      <h2>${escapeHtml(t("playerDetail.status.title"))}</h2>
      <dl class="status-list">
        ${renderStatusItem(t(affiliation.isTournamentSnapshot ? "playerDetail.status.registrationSnapshot" : "playerDetail.status.currentTeam"), affiliation.currentTeam)}
        ${renderStatusItem(t("playerDetail.status.transfermarkt"), transfermarktStatus)}
        ${renderStatusItem(
          t("playerDetail.status.marketValueCurrent"),
          currentMarketValue ??
            (hasTransfermarktLink(player)
              ? t("playerDetail.status.marketValueUnavailable")
              : t("playerDetail.status.marketValueMissing"))
        )}
        ${renderStatusItem(
          t("playerDetail.status.marketValuePeak"),
          peakMarketValue ??
            (hasTransfermarktLink(player)
              ? t("playerDetail.status.marketValueUnavailable")
              : t("playerDetail.status.marketValueMissing"))
        )}
        ${renderStatusItem(t("playerDetail.status.externalLinks"), String((player.external_links ?? []).length))}
        ${renderStatusItem(t("playerDetail.status.recentContributions"), String(player.recentContributions.length))}
        ${renderStatusItem(t("playerDetail.status.verification"), verificationLabel)}
      </dl>
      <p class="hero-side-note">${escapeHtml(t("playerDetail.status.lastChecked", { date: formatDate(getPlayerLastMarketValueCheck(player)) }))}</p>
      <p class="small-note">${escapeHtml(localizeText(player.verification?.notes, t("playerDetail.verification.noNote")))}</p>
      <p class="hero-side-note">${escapeHtml(t("playerDetail.marketValue.note"))}</p>
    </aside>
  `;

  const basicItems = [
    { label: t("playerDetail.stats.nameZh"), value: names.zh || t("common.pending") },
    ...(normalize(names.native) !== normalize(names.zh)
      ? [{ label: t("playerDetail.stats.nameNative"), value: names.native || t("common.pending") }]
      : []),
    { label: t("playerDetail.stats.nameEn"), value: names.en || t("common.pending") },
    { label: t("playerDetail.stats.birthYear"), value: birthYear },
    { label: t("playerDetail.stats.country"), value: formatCountryName(player.country), html: renderCountryLabel(player.country) },
    { label: t("playerDetail.stats.position"), value: formatPosition(player.primary_position) },
    { label: t("playerDetail.stats.tags"), value: formatTagList((player.focus_tags ?? []).slice(0, 5)) }
  ];

  const affiliationItems = [
    { label: t(affiliation.isTournamentSnapshot ? "playerDetail.stats.registrationSnapshot" : "playerDetail.stats.currentTeam"), value: affiliation.currentTeam },
    { label: t("playerDetail.stats.parentClub"), value: affiliation.parentClub },
    { label: t("playerDetail.stats.currentSquad"), value: affiliation.squadLabel },
    { label: t("playerDetail.stats.currentLeague"), value: affiliation.system },
    { label: t("playerDetail.stats.organizationType"), value: affiliation.organizationTypeLabel },
    ...(affiliation.explicitParent
      ? [{ label: t("playerDetail.stats.parentOrganization"), value: affiliation.explicitParent }]
      : []),
    ...(affiliation.educationPartner
      ? [{ label: t("playerDetail.stats.educationPartner"), value: affiliation.educationPartner }]
      : [])
  ];

  const marketValueItems = [
    { label: t("playerDetail.stats.transfermarktStatus"), value: transfermarktStatus },
    {
      label: t("playerDetail.stats.marketValueCurrent"),
      value:
        currentMarketValue ??
        (hasTransfermarktLink(player)
          ? t("playerDetail.status.marketValueUnavailable")
          : t("playerDetail.status.marketValueMissing"))
    },
    {
      label: t("playerDetail.stats.marketValuePeak"),
      value:
        peakMarketValue ??
        (hasTransfermarktLink(player)
          ? t("playerDetail.status.marketValueUnavailable")
          : t("playerDetail.status.marketValueMissing"))
    },
    {
      label: t("playerDetail.stats.marketValueCurrentDate"),
      value: marketValue?.current?.date ? formatDate(marketValue.current.date) : t("common.pending")
    },
    {
      label: t("playerDetail.stats.marketValuePeakDate"),
      value: marketValue?.peak?.date ? formatDate(marketValue.peak.date) : t("common.pending")
    }
  ];

  stats.innerHTML = [
    renderDetailInfoCard(t("playerDetail.profile.eyebrow"), t("playerDetail.profile.title"), basicItems),
    renderDetailInfoCard(t("playerDetail.affiliation.eyebrow"), t("playerDetail.affiliation.title"), affiliationItems),
    renderDetailInfoCard(t("playerDetail.marketValue.eyebrow"), t("playerDetail.marketValue.title"), marketValueItems)
  ].join("");

  marketValueHistory.innerHTML = renderPlayerMarketValueHistory(player);

  sourceLayers.innerHTML = renderPlayerSourceLayers(player);

  const youthCompetitionMap = getYouthCompetitionMap();
  pathwayTimeline.innerHTML =
    (player.training_pathway ?? []).length > 0
      ? player.training_pathway
          .map(
            (step) => {
              const metaLabels = buildPathwayMetaLabels(step);
              if (step.organization_type) {
                metaLabels.push(getLabel(ORGANIZATION_TYPE_LABELS, step.organization_type, step.organization_type));
              }
              const competitionContexts = (step.competition_context_ids ?? [])
                .map((id) => youthCompetitionMap.get(id))
                .filter(Boolean);
              return `
              <article class="timeline-item">
                <p class="timeline-label">${escapeHtml(localizeText(step.stage_label))}</p>
                <h3>${escapeHtml(formatClubName(step.organization))}</h3>
                ${
                  metaLabels.length > 0
                    ? `
                      <div class="chip-row pathway-meta-row">
                        ${metaLabels.map((label) => `<span class="chip muted-chip">${escapeHtml(label)}</span>`).join("")}
                      </div>
                    `
                    : ""
                }
                ${
                  competitionContexts.length > 0
                    ? `<p class="small-note pathway-context-links"><strong>${escapeHtml(t("playerDetail.pathway.context"))}：</strong>${competitionContexts
                        .map(
                          (competition) => `<a class="inline-link" href="${buildPathwaysUrl(competition.country, competition.id)}">${escapeHtml(localizeText(competition.name))}</a>`
                        )
                        .join(" · ")}</p>`
                    : ""
                }
                ${step.note ? `<p class="small-note">${escapeHtml(localizeText(step.note))}</p>` : ""}
              </article>
            `;
            }
          )
          .join("")
      : `<div class="empty-inline">${escapeHtml(t("playerDetail.pathway.empty"))}</div>`;

  participationList.innerHTML =
    (player.tournament_participation ?? []).length > 0
      ? player.tournament_participation
          .map(
            (entry) => `
              <article class="stack-card">
                <h3>${
                  entry.competition_id && hasArchiveTournament(entry.competition_id)
                    ? `<a class="inline-link" href="${buildTournamentDetailUrl(entry.competition_id)}">${escapeHtml(localizeText(entry.label))}</a>`
                    : escapeHtml(localizeText(entry.label))
                }</h3>
                <p>${escapeHtml(entry.team ?? "-")} · ${escapeHtml(getLabel(SQUAD_STATUS_LABELS, entry.squad_status, entry.squad_status ?? "-"))}</p>
                ${
                  entry.competition_level
                    ? `<p class="small-note">${escapeHtml(t("playerDetail.participation.scope", {
                        level: formatCompetitionLevel(entry.competition_level),
                        date: formatDate(entry.stats_as_of)
                      }))}${entry.statistics_status === "partial" ? ` · ${escapeHtml(t("playerDetail.participation.partial"))}` : ""}</p>`
                    : ""
                }
                <p class="small-note">${escapeHtml(formatParticipationStatLine(entry))}</p>
                ${entry.source_checked_at ? `<p class="small-note">${escapeHtml(t("playerDetail.participation.sourceChecked", { date: formatDate(entry.source_checked_at) }))}</p>` : ""}
                ${entry.note ? `<p class="small-note">${escapeHtml(localizeText(entry.note))}</p>` : ""}
              </article>
            `
          )
          .join("")
      : `<div class="empty-inline">${escapeHtml(t("playerDetail.participation.empty"))}</div>`;

  recentContributions.innerHTML =
    player.recentContributions.length > 0
      ? player.recentContributions
          .map(
            (item) => `
              <article class="stack-card">
                <h3>${
                  item.tournamentId && hasArchiveTournament(item.tournamentId)
                    ? `<a class="inline-link" href="${buildTournamentDetailUrl(item.tournamentId)}">${escapeHtml(getTournamentDisplayName(item.tournamentId))}</a>`
                    : escapeHtml(getTournamentDisplayName(item.tournamentId) || item.tournament)
                }</h3>
                <p>${escapeHtml(t("home.recent.matchLabel", { stage: localizeText(item.stage), date: formatDate(item.date), opponent: formatCountryName(item.opponent), score: item.score }))}</p>
                <p class="small-note">${formatContributionType(item.type)} · ${renderPlayerReference(item)}${item.minute ? ` ${escapeHtml(item.minute)}'` : ""} · ${formatContributionRole(item.role)}</p>
              </article>
            `
          )
          .join("")
      : `<div class="empty-inline">${escapeHtml(t("playerDetail.recent.empty"))}</div>`;

  externalLinks.innerHTML =
    (player.external_links ?? []).length > 0
      ? player.external_links
          .map(
            (link) => `
              <article class="stack-card">
                <h3>${escapeHtml(link.label)}</h3>
                <p class="small-note">${escapeHtml(getLabel(LINK_TYPE_LABELS, link.type ?? "external", link.type ?? "external"))}</p>
                ${link.note ? `<p class="small-note">${escapeHtml(localizeText(link.note))}</p>` : ""}
                <a class="inline-link" href="${link.url}" target="_blank" rel="noreferrer">${escapeHtml(link.url)}</a>
              </article>
            `
          )
          .join("")
      : `<div class="empty-inline">${escapeHtml(t("playerDetail.links.empty"))}</div>`;

  body.hidden = false;
}

function formatTournamentGroupName(name) {
  if (name === "Final round") {
    return t("tournamentDetail.field.group.finalRound");
  }
  const match = String(name ?? "").match(/^Group\s+(.+)$/i);
  return match
    ? t("tournamentDetail.field.group.group", { name: match[1] })
    : localizeText(name);
}

function getTournamentParticipantStatusLabel(status) {
  const keys = {
    complete: "tournamentDetail.field.participantsComplete",
    partial: "tournamentDetail.field.participantsPartial",
    "cancelled-snapshot": "tournamentDetail.field.participantsCancelled"
  };
  return t(keys[status] ?? "tournamentDetail.field.participantsPartial");
}

function getTournamentEntryStatusLabel(status) {
  return t(`tournamentDetail.field.entry.${status}`);
}

function formatTournamentQualifierPhase(phase) {
  const key = phase === "Development Phase" ? "development" : "qualification";
  return t(`tournamentDetail.field.phase.${key}`);
}

function renderTournamentGroupCard(group) {
  return `
    <article class="tournament-group-card">
      <h3>${escapeHtml(formatTournamentGroupName(group.name))}</h3>
      ${group.host ? `<p class="small-note">${escapeHtml(t("tournamentDetail.field.groupHost", { host: formatCountryName(group.host) }))}</p>` : ""}
      <div class="chip-row">
        ${(group.teams ?? []).map((team) => `<span class="chip">${renderCountryLabel(team)}</span>`).join("")}
      </div>
    </article>
  `;
}

function renderTournamentField(tournament, elements) {
  const { section, meta, participants, finalDraw, qualifiers } = elements;
  if (!section || !tournament?.participants || !tournament?.final_draw) {
    if (section) section.hidden = true;
    return;
  }

  const participantRows = tournament.participants.teams ?? [];
  meta.textContent = t("tournamentDetail.field.meta", {
    count: participantRows.length,
    date: tournament.source_checked_at ? formatDate(tournament.source_checked_at) : t("common.pending")
  });

  participants.innerHTML = `
    <article class="stack-card tournament-field-block">
      <div class="section-head compact-head">
        <h3>${escapeHtml(t("tournamentDetail.field.participants"))}</h3>
        <span class="chip">${escapeHtml(getTournamentParticipantStatusLabel(tournament.participants.status))}</span>
      </div>
      <div class="chip-row">
        ${participantRows
          .map(
            (entry) => `
              <span class="chip tournament-team-chip">
                ${renderCountryLabel(entry.team)}
                <small>${escapeHtml(getTournamentEntryStatusLabel(entry.entry_status))}</small>
              </span>
            `
          )
          .join("")}
      </div>
    </article>
  `;

  const draw = tournament.final_draw;
  const drawHeading = `<div class="section-head compact-head tournament-field-heading tournament-field-span"><h3>${escapeHtml(t("tournamentDetail.field.finalDraw"))}</h3></div>`;
  if (draw.groups?.length) {
    const note = draw.status === "cancelled"
      ? `<p class="small-note tournament-field-note">${escapeHtml(t("tournamentDetail.field.drawCancelled"))}</p>`
      : "";
    finalDraw.innerHTML = `${drawHeading}${note}${draw.groups.map(renderTournamentGroupCard).join("")}`;
  } else {
    finalDraw.innerHTML = `${drawHeading}<div class="empty-inline tournament-field-span">${escapeHtml(t("tournamentDetail.field.drawPending"))}</div>`;
  }

  const qualificationSnapshot = tournament.qualification_snapshot ?? null;
  const qualificationSnapshotMarkup = qualificationSnapshot
    ? `
      <div class="section-head compact-head tournament-field-heading">
        <h3>${escapeHtml(t("tournamentDetail.field.qualificationSnapshot"))}</h3>
      </div>
      <article class="stack-card tournament-field-block">
        <p>${escapeHtml(t("tournamentDetail.field.qualificationProgress", {
          qualified: qualificationSnapshot.qualified_count ?? 0,
          total: qualificationSnapshot.expected_field_size ?? 0,
          remaining: qualificationSnapshot.remaining_slots ?? 0,
          date: qualificationSnapshot.source_checked_at
            ? formatDate(qualificationSnapshot.source_checked_at)
            : t("common.pending")
        }))}</p>
        ${qualificationSnapshot.slot_policy ? `<p class="small-note">${escapeHtml(localizeText(qualificationSnapshot.slot_policy))}</p>` : ""}
        <div class="tournament-group-grid">
          ${(qualificationSnapshot.groups ?? [])
            .map((group) => renderTournamentGroupCard({ name: group.confederation, teams: group.teams }))
            .join("")}
        </div>
      </article>
    `
    : "";

  const qualifierPhases = tournament.qualifiers ?? [];
  const qualifierPhasesMarkup = qualifierPhases.length
    ? `
      <div class="section-head compact-head tournament-field-heading">
        <h3>${escapeHtml(t("tournamentDetail.field.qualifiers"))}</h3>
      </div>
      ${qualifierPhases
        .map(
          (phase) => `
            <article class="stack-card tournament-field-block">
              <div class="section-head compact-head">
                <h3>${escapeHtml(formatTournamentQualifierPhase(phase.phase))}</h3>
                <span class="chip">${escapeHtml(t("tournamentDetail.field.phaseDates", {
                  start: formatDate(phase.date_range.start),
                  end: formatDate(phase.date_range.end)
                }))}</span>
              </div>
              <div class="tournament-group-grid">
                ${phase.groups.map(renderTournamentGroupCard).join("")}
              </div>
            </article>
          `
        )
        .join("")}
    `
    : "";
  qualifiers.innerHTML = `${qualificationSnapshotMarkup}${qualifierPhasesMarkup}`;

  section.hidden = false;
}

function renderTournamentBroadcastPlan(plan, section, container) {
  if (!section || !container) {
    return;
  }

  section.hidden = !plan;
  if (!plan) {
    container.innerHTML = "";
    return;
  }

  const match = plan.match;
  const platformMarkup = (plan.platforms ?? []).length > 0
    ? `
      <p class="timeline-label">${escapeHtml(t("tournamentDetail.broadcast.platforms"))}</p>
      <ul class="mini-bullet-list">
        ${(plan.platforms ?? [])
          .map((platform) => {
            const channels = (platform.channels ?? []).map((channel) => localizeText(channel)).join(" · ");
            return `<li><strong>${escapeHtml(localizeText(platform.name))}</strong>：${escapeHtml(channels)}</li>`;
          })
          .join("")}
      </ul>
    `
    : `<p class="small-note">${escapeHtml(t("common.pending"))}</p>`;
  const sourceLink = plan.source?.url
    ? `<a class="inline-link" href="${escapeHtml(plan.source.url)}" target="_blank" rel="noreferrer">${escapeHtml(t("tournamentDetail.broadcast.source"))}</a>`
    : "";
  const posterLink = plan.source?.poster_url
    ? `<a class="inline-link" href="${escapeHtml(plan.source.poster_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("tournamentDetail.broadcast.poster"))}</a>`
    : "";

  container.innerHTML = `
    <article class="stack-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(t(`tournamentDetail.broadcast.status.${plan.status}`))}</span>
        <span class="chip">${escapeHtml(localizeText(match.stage))}</span>
      </div>
      <h3>${escapeHtml(localizeText(plan.announcement_title))}</h3>
      <p><strong>${escapeHtml(localizeText(match.home_team))}</strong> vs <strong>${escapeHtml(localizeText(match.away_team))}</strong></p>
      <p>${escapeHtml(t("tournamentDetail.broadcast.kickoff", {
        date: formatDate(match.date),
        time: match.kickoff,
        timezone: match.timezone
      }))}</p>
      <p>${escapeHtml(t("tournamentDetail.broadcast.venue", { venue: localizeText(match.venue) }))}</p>
      ${platformMarkup}
      <p class="small-note">${escapeHtml(localizeText(plan.note))}</p>
      <p class="small-note">${escapeHtml(t("tournamentDetail.broadcast.checked", { date: formatDate(plan.checked_at) }))}</p>
      <div class="pill-row">${sourceLink}${posterLink}</div>
    </article>
  `;
}

function renderTournamentTicketing(ticketing, section, container) {
  if (!section || !container) {
    return;
  }

  section.hidden = !ticketing;
  if (!ticketing) {
    container.innerHTML = "";
    return;
  }

  const priceLabels = (ticketing.price_tiers ?? []).map((price) => {
    if (ticketing.currency === "CNY") {
      return state.language === "en" ? `CN¥${price}` : `${price} 元`;
    }
    return `${ticketing.currency} ${price}`;
  });
  const packageMarkup = (ticketing.packages ?? [])
    .map((offer) => `<span class="chip">${escapeHtml(t("tournamentDetail.ticketing.package", {
      people: offer.people,
      discount: offer.discount_percent
    }))}</span>`)
    .join("");
  const channelMarkup = (ticketing.sales_channels ?? [])
    .map((channel) => `<span class="chip">${escapeHtml(localizeText(channel))}</span>`)
    .join("");
  const sourceLink = ticketing.source?.url
    ? `<a class="inline-link" href="${escapeHtml(ticketing.source.url)}" target="_blank" rel="noreferrer">${escapeHtml(t("tournamentDetail.ticketing.source"))}</a>`
    : "";

  container.innerHTML = `
    <article class="stack-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(t(`tournamentDetail.ticketing.status.${ticketing.status}`))}</span>
        ${packageMarkup}
      </div>
      <h3>${escapeHtml(t("tournamentDetail.ticketing.prices", { prices: priceLabels.join(" · ") }))}</h3>
      <p class="timeline-label">${escapeHtml(t("tournamentDetail.ticketing.channels"))}</p>
      <div class="chip-row">${channelMarkup}</div>
      <p>${escapeHtml(localizeText(ticketing.loyalty_offer))}</p>
      <p class="small-note">${escapeHtml(localizeText(ticketing.note))}</p>
      <p class="small-note">${escapeHtml(t("tournamentDetail.ticketing.checked", { date: formatDate(ticketing.checked_at) }))}</p>
      ${sourceLink}
    </article>
  `;
}

function renderKnockoutFixtureCard(match, round) {
  const score = match.score ? ` ${escapeHtml(match.score)} ` : " vs ";
  const penalty = match.penalty_score
    ? ` · ${localizeText({ zh: "点球", en: "pens" })} ${escapeHtml(match.penalty_score)}`
    : "";
  const detail = match.winner
    ? `${localizeText({ zh: "晋级", en: "Advanced" })}：${formatCountryName(match.winner)}${penalty}`
    : `${localizeText({ zh: "待赛", en: "Scheduled" })}${match.venue ? ` · ${escapeHtml(match.venue)}` : ""}`;
  return `<article class="stack-card"><p class="eyebrow">${escapeHtml(formatDate(match.date))} · ${escapeHtml(round)}</p><h3>${renderCountryLabel(match.home)}${score}${renderCountryLabel(match.away)}</h3><p class="small-note">${escapeHtml(detail)}</p></article>`;
}

function renderCfiScoutingMap(report) {
  const section = document.querySelector("#cfiScoutingMap");
  section.hidden = !report;
  if (!report) return;

  const topThree = report.author_top_three.map((player_id) => renderPlayerReference({ player_id }));
  const rows = report.players.map((entry) => `
    <tr>
      <td>${escapeHtml(entry.role)}</td><th scope="row">${escapeHtml(entry.name)}</th>
      <td>${entry.score}</td><td>${entry.age}</td><td>${entry.minutes ?? "—"}</td>
    </tr>
  `).join("");
  section.innerHTML = `
    <div class="section-head"><div><p class="eyebrow">CFI Scouting Map</p>
      <h2>${localizeText({ zh: "中国 U17 球探评分", en: "China U17 scouting ratings" })}</h2></div></div>
    <p>${escapeHtml(localizeText(report.scope_note))}</p>
    <p><strong>${localizeText({ zh: "作者点名的三人（按原帖顺序）：", en: "Author's Top 3 (in post order): " })}</strong>${topThree.join(" · ")}</p>
    <div class="table-shell"><table class="data-table">
      <thead><tr>${[
        { zh: "位置", en: "Position" }, { zh: "图中姓名", en: "Map label" }, "CFI Index 2.0",
        { zh: "年龄", en: "Age" }, { zh: "分钟（— 为未列出）", en: "Minutes (— not shown)" }
      ].map((label) => `<th scope="col">${localizeText(label)}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody></table></div>
    <p><a class="inline-link" href="${escapeHtml(report.source_url)}" target="_blank" rel="noreferrer">${localizeText({ zh: "查看 Capitán Andrés GR 原帖", en: "View the original post by Capitán Andrés GR" })} ↗</a></p>
  `;
}

function renderU17WorldCupPage() {
  const tournament = getArchiveTournamentById("fifa-u17-world-cup-2026");
  if (!tournament) return;

  document.querySelector("#u17Hero").innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">FIFA U-17 World Cup Qatar 2026</p>
      <h1>卡塔尔 U17 世界杯专题</h1>
      <p class="hero-text">${escapeHtml(tournament.china_summary)}</p>
    </div>
  `;

  const knockouts = tournament.knockout_update;
  document.querySelector("#u17KnockoutScope").textContent = localizeText(knockouts.scope_note);
  document.querySelector("#u17RoundOf32").innerHTML = knockouts.round_of_32_results.map((match) => {
    const penalty = match.penalty_score
      ? ` · 点球 ${escapeHtml(match.penalty_score)}`
      : "";
    return `
      <article class="stack-card">
        <p class="eyebrow">${escapeHtml(formatDate(match.date))}</p>
        <h3>${renderCountryLabel(match.home)} ${escapeHtml(match.score)} ${renderCountryLabel(match.away)}${penalty}</h3>
        <p class="small-note">晋级：${renderCountryLabel(match.winner)}</p>
      </article>
    `;
  }).join("");

  document.querySelector("#u17RoundOf16").innerHTML = knockouts.round_of_16_matches.map((match) =>
    renderKnockoutFixtureCard(match, localizeText({ zh: "十六强赛", en: "Round of 16" }))
  ).join("");
  document.querySelector("#u17QuarterFinals").innerHTML = (knockouts.quarter_final_matches ?? []).map((match) =>
    renderKnockoutFixtureCard(match, localizeText({ zh: "八强赛", en: "Quarter-final" }))
  ).join("");
  document.querySelector("#u17SemiFinals").innerHTML = (knockouts.semi_final_matches ?? []).map((match) =>
    renderKnockoutFixtureCard(match, localizeText({ zh: "半决赛", en: "Semi-final" }))
  ).join("");
  document.querySelector("#u17FinalStage").innerHTML = (knockouts.final_stage_matches ?? []).map((match, index) =>
    renderKnockoutFixtureCard(
      match,
      localizeText(index === 0
        ? { zh: "季军赛", en: "Third-place play-off" }
        : { zh: "决赛", en: "Final" })
    )
  ).join("");

  renderCfiScoutingMap(tournament.cfi_scouting_map);
  document.querySelector("#u17ChinaMatches").innerHTML = tournament.china_matches.map((match) => `
    <article class="stack-card">
      <p class="eyebrow">${escapeHtml(formatDate(match.date))} · ${escapeHtml(match.stage)}</p>
      <h3>${renderCountryLabel("China PR")} ${match.score_for}-${match.score_against} ${renderCountryLabel(match.opponent)}</h3>
      <p class="small-note">${match.result === "W" ? "胜" : match.result === "D" ? "平" : "负"}</p>
    </article>
  `).join("");

  document.querySelector("#u17Sources").innerHTML = `
    <div class="source-link-grid">
      ${tournament.knockout_update.sources.map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer"><span>${escapeHtml(source.label)}</span><strong>↗</strong></a>`).join("")}
    </div>
  `;
}

function renderTournamentDetailPage() {
  const hero = document.querySelector("#tournamentDetailHero");
  const body = document.querySelector("#tournamentDetailBody");
  const stats = document.querySelector("#tournamentDetailStats");
  const context = document.querySelector("#tournamentDetailContext");
  const broadcastSection = document.querySelector("#tournamentDetailBroadcastSection");
  const broadcast = document.querySelector("#tournamentDetailBroadcast");
  const ticketingSection = document.querySelector("#tournamentDetailTicketingSection");
  const ticketing = document.querySelector("#tournamentDetailTicketing");
  const fieldSection = document.querySelector("#tournamentDetailFieldSection");
  const fieldMeta = document.querySelector("#tournamentDetailFieldMeta");
  const participants = document.querySelector("#tournamentDetailParticipants");
  const finalDraw = document.querySelector("#tournamentDetailFinalDraw");
  const qualifiers = document.querySelector("#tournamentDetailQualifiers");
  const regionalHistorySection = document.querySelector("#tournamentDetailRegionalHistorySection");
  const regionalHistoryScope = document.querySelector("#tournamentDetailRegionalHistoryScope");
  const regionalHistorySummary = document.querySelector("#tournamentDetailRegionalHistorySummary");
  const regionalHistoryTable = document.querySelector("#tournamentDetailRegionalHistoryTable");
  const regionalWatchSection = document.querySelector("#tournamentDetailRegionalWatchSection");
  const regionalWatchTitle = document.querySelector("#tournamentDetailRegionalWatchTitle");
  const regionalWatchScope = document.querySelector("#tournamentDetailRegionalWatchScope");
  const regionalWatchGrid = document.querySelector("#tournamentDetailRegionalWatchGrid");
  const squad = document.querySelector("#tournamentDetailSquad");
  const matches = document.querySelector("#tournamentDetailMatches");
  const keyPlayers = document.querySelector("#tournamentDetailKeyPlayers");
  const sources = document.querySelector("#tournamentDetailSources");

  const params = new URLSearchParams(window.location.search);
  const tournamentId = params.get("id");
  const archiveTournament = getArchiveTournamentById(tournamentId);
  const focusTournament = getFocusTournamentById(tournamentId);

  if (!archiveTournament && !focusTournament) {
    document.title = t("page.tournament-detail.title");
    hero.innerHTML = `
      <div class="hero-copy">
        <p class="eyebrow">${escapeHtml(t("tournamentDetail.breadcrumb.detail"))}</p>
        <h1>${escapeHtml(t("tournamentDetail.notFound.title"))}</h1>
        <p class="hero-text">${escapeHtml(t("tournamentDetail.notFound.text"))}</p>
        <div class="hero-actions">
          <a class="primary-link" href="./tournaments.html">${escapeHtml(t("tournamentDetail.notFound.back"))}</a>
        </div>
      </div>
    `;
    return;
  }

  const displayName = getTournamentDisplayName(archiveTournament?.id ?? focusTournament?.id) || t("common.pending");
  const displayRange = archiveTournament?.date_range ?? focusTournament?.date_range ?? null;
  const displayStatus = archiveTournament?.status ?? focusTournament?.status ?? "";
  const resultSummary = archiveTournament
    ? getTournamentResultSummary(archiveTournament)
    : formatStatus(displayStatus);
  const heroSummary = focusTournament?.headline ?? archiveTournament?.china_summary ?? t("common.pending");
  const heroMeta = [
    displayRange ? formatRange(displayRange) : "",
    archiveTournament?.host ? formatCountryName(archiveTournament.host) : ""
  ]
    .filter(Boolean)
    .join(" · ");

  document.title =
    state.language === "en" ? `${displayName} | Tournament Detail` : `${displayName} | 赛事详情`;

  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">${escapeHtml(t("tournamentDetail.hero.eyebrow"))}</p>
      <h1>${escapeHtml(displayName)}</h1>
      <p class="hero-text">${escapeHtml(localizeText(heroSummary))}</p>
      <div class="chip-row">
        ${archiveTournament?.level ? `<span class="chip">${formatLevelTag(archiveTournament.level)}</span>` : ""}
        ${displayStatus ? `<span class="chip">${formatStatus(displayStatus)}</span>` : ""}
        ${archiveTournament?.china_status ? `<span class="chip">${formatChinaStatus(archiveTournament.china_status)}</span>` : ""}
      </div>
    </div>
    <aside class="hero-spotlight">
      <p class="eyebrow">${escapeHtml(t("tournamentDetail.result.eyebrow"))}</p>
      <h2>${escapeHtml(resultSummary)}</h2>
      ${heroMeta ? `<p class="hero-side-note">${escapeHtml(heroMeta)}</p>` : ""}
    </aside>
  `;

  const statsItems = [
    { label: t("tournamentDetail.stats.result"), value: resultSummary },
    { label: t("tournamentDetail.stats.confederation"), value: archiveTournament?.confederation ?? "" },
    {
      label: t("tournamentDetail.stats.level"),
      value: archiveTournament?.level ? formatLevelTag(archiveTournament.level) : ""
    },
    {
      label: t("tournamentDetail.stats.dateRange"),
      value: displayRange ? formatRange(displayRange) : ""
    },
    {
      label: t("tournamentDetail.stats.host"),
      value: archiveTournament?.host ? formatCountryName(archiveTournament.host) : ""
    },
    {
      label: t("tournamentDetail.stats.status"),
      value: displayStatus ? formatStatus(displayStatus) : ""
    },
    {
      label: t("tournamentDetail.stats.chinaStage"),
      value: archiveTournament?.china_status ? formatChinaStatus(archiveTournament.china_status) : ""
    }
  ].filter((item) => item.value);

  stats.innerHTML = statsItems
    .map(
      (item) => `
        <article class="stat-card">
          <p class="stat-label">${escapeHtml(item.label)}</p>
          <p class="stat-value stat-value-small">${escapeHtml(item.value)}</p>
        </article>
      `
    )
    .join("");

  const focusTeams = focusTournament?.focus_teams ?? [];
  const focusNotes = focusTournament?.notes ?? [];
  context.innerHTML =
    focusTournament || archiveTournament
      ? `
        <article class="stack-card">
          <p class="timeline-label">${escapeHtml(t("tournamentDetail.context.headline"))}</p>
          <p>${escapeHtml(localizeText(focusTournament?.headline ?? archiveTournament?.china_summary ?? t("tournamentDetail.context.empty")))}</p>
          ${
            focusTeams.length > 0
              ? `
                <p class="timeline-label">${escapeHtml(t("tournamentDetail.context.focusTeams"))}</p>
                <div class="chip-row">
                  ${focusTeams.map((team) => `<span class="chip">${renderCountryLabel(team)}</span>`).join("")}
                </div>
              `
              : ""
          }
          ${
            focusNotes.length > 0
              ? `
                <ul class="mini-bullet-list">
                  ${focusNotes.map((note) => `<li>${escapeHtml(localizeText(note))}</li>`).join("")}
                </ul>
              `
              : ""
          }
        </article>
      `
      : `<div class="empty-inline">${escapeHtml(t("tournamentDetail.context.empty"))}</div>`;

  renderTournamentBroadcastPlan(
    focusTournament?.broadcast_plan ?? archiveTournament?.broadcast_plan ?? null,
    broadcastSection,
    broadcast
  );
  renderTournamentTicketing(
    focusTournament?.ticketing ?? archiveTournament?.ticketing ?? null,
    ticketingSection,
    ticketing
  );

  renderTournamentField(archiveTournament, {
    section: fieldSection,
    meta: fieldMeta,
    participants,
    finalDraw,
    qualifiers
  });

  const regionalHistory = archiveTournament?.regional_history;
  regionalHistorySection.hidden = !regionalHistory;
  if (regionalHistory) {
    regionalHistoryScope.textContent = localizeText(regionalHistory.scope_note, t("common.pending"));
    regionalHistorySummary.innerHTML = (regionalHistory.team_summaries ?? [])
      .map(renderRegionalHistorySummaryCard)
      .join("");
    regionalHistoryTable.innerHTML = renderRegionalHistoryTable(regionalHistory);
  } else {
    regionalHistoryScope.textContent = "";
    regionalHistorySummary.innerHTML = "";
    regionalHistoryTable.innerHTML = "";
  }

  const regionalWatch = archiveTournament?.regional_watch;
  regionalWatchSection.hidden = !regionalWatch;
  if (regionalWatch) {
    if (regionalWatchTitle) {
      regionalWatchTitle.textContent = localizeText(regionalWatch.title, t("tournamentDetail.watch.title"));
    }
    regionalWatchScope.textContent = localizeText(regionalWatch.scope_note, t("common.pending"));
    regionalWatchGrid.innerHTML =
      (regionalWatch.team_groups ?? []).length > 0
        ? regionalWatch.team_groups.map((group) => renderRegionalWatchGroupCard(group, regionalWatch)).join("")
        : `<div class="empty-inline">${escapeHtml(t("tournamentDetail.watch.empty"))}</div>`;
  } else {
    if (regionalWatchTitle) {
      regionalWatchTitle.textContent = t("tournamentDetail.watch.title");
    }
    regionalWatchScope.textContent = "";
    regionalWatchGrid.innerHTML = "";
  }

  renderCfiScoutingMap(archiveTournament?.cfi_scouting_map);
  const scoutingSection = document.querySelector("#tournamentDetailScoutingSection");
  const scoutingWatch = archiveTournament?.scouting_watch;
  if (scoutingSection) {
    scoutingSection.hidden = !scoutingWatch;
    if (scoutingWatch) {
      document.querySelector("#tournamentDetailScoutingTitle").textContent = localizeText(scoutingWatch.title);
      document.querySelector("#tournamentDetailScoutingScope").textContent = localizeText(scoutingWatch.scope_note);
      const source = document.querySelector("#tournamentDetailScoutingSource");
      source.href = scoutingWatch.source_url;
      source.textContent = localizeText({ zh: "原始报告", en: "Original report" });
      document.querySelector("#tournamentDetailScoutingPlayers").innerHTML = scoutingWatch.players.map((entry) => {
        const player = getPlayerById(entry.player_id);
        const name = player ? renderPlayerLink(player) : escapeHtml(entry.name);
        const reportName = player && entry.name !== getPlayerPrimaryName(player)
          ? ` <span class="small-note">(${escapeHtml(entry.name)})</span>` : "";
        const score = entry.score == null ? "" : ` · ${escapeHtml(localizeText({ zh: "角色评分", en: "Role score" }))}: ${entry.score}`;
        return `<article class="stack-card"><h3>${name}${reportName}</h3><p>${renderCountryLabel(entry.country)} · ${escapeHtml(entry.role)}${score}</p></article>`;
      }).join("");
    }
  }

  const knockoutSection = document.querySelector("#tournamentDetailKnockoutSection");
  const knockoutUpdate = archiveTournament?.knockout_update;
  if (knockoutSection) {
    knockoutSection.hidden = !knockoutUpdate;
    if (knockoutUpdate) {
      document.querySelector("#tournamentDetailKnockoutEyebrow").textContent =
        localizeText({ zh: "淘汰赛", en: "Knockout stage" });
      document.querySelector("#tournamentDetailKnockoutTitle").textContent =
        localizeText({ zh: "淘汰赛最新战况", en: "Knockout stage latest" });
      document.querySelector("#tournamentDetailKnockoutScope").textContent =
        localizeText(knockoutUpdate.scope_note);
      const chinaMatch = archiveTournament.china_knockout_match;
      const chinaCard = chinaMatch
        ? chinaMatch.status === "played"
          ? `<article class="stack-card"><h3>${escapeHtml(localizeText({ zh: "中国队 32 强赛", en: "China PR Round of 32" }))}</h3><p>${escapeHtml(formatDate(chinaMatch.date))} · ${renderCountryLabel("China PR")} ${escapeHtml(chinaMatch.score)} ${renderCountryLabel(chinaMatch.opponent)}</p><p class="small-note">${escapeHtml(localizeText({ zh: "止步 32 强", en: "Eliminated in the Round of 32" }))}</p></article>`
          : `<article class="stack-card"><h3>${escapeHtml(localizeText({ zh: "中国队下一场", en: "China PR next match" }))}</h3><p>${escapeHtml(formatDate(chinaMatch.date))} · ${escapeHtml(localizeText({ zh: "三十二强赛", en: chinaMatch.stage }))}</p><p>${renderCountryLabel("China PR")} vs ${renderCountryLabel(chinaMatch.opponent)}</p><p class="small-note">${escapeHtml(formatFixtureKickoffs(chinaMatch))}</p></article>`
        : "";
      const resultCards = knockoutUpdate.round_of_32_results.map((match) => {
        const penalty = match.penalty_score
          ? ` · ${escapeHtml(localizeText({ zh: "点球", en: "pens" }))} ${escapeHtml(match.penalty_score)}`
          : "";
        return `<article class="stack-card"><p class="eyebrow">${escapeHtml(formatDate(match.date))} · ${escapeHtml(localizeText({ zh: "32 强", en: "Round of 32" }))}</p><h3>${renderCountryLabel(match.home)} ${escapeHtml(match.score)} ${renderCountryLabel(match.away)}${penalty}</h3><p class="small-note">${escapeHtml(localizeText({ zh: "晋级", en: "Advanced" }))}：${renderCountryLabel(match.winner)}</p></article>`;
      }).join("");
      const roundOf16Cards = (knockoutUpdate.round_of_16_matches ?? []).map((match) =>
        renderKnockoutFixtureCard(match, localizeText({ zh: "16 强", en: "Round of 16" }))
      ).join("");
      const quarterFinalCards = (knockoutUpdate.quarter_final_matches ?? []).map((match) =>
        renderKnockoutFixtureCard(match, localizeText({ zh: "八强", en: "Quarter-final" }))
      ).join("");
      document.querySelector("#tournamentDetailKnockoutResults").innerHTML =
        `${chinaCard}${quarterFinalCards}${roundOf16Cards}${resultCards}`;
    }
  }

  const displayMatches = getDisplayChinaMatches(archiveTournament?.china_matches);
  const squadEntries = archiveTournament ? getTournamentSquadEntries(archiveTournament) : [];
  const latestRosterView =
    focusTournament?.latest_public_roster_view ?? archiveTournament?.latest_public_roster_view ?? null;
  squad.innerHTML =
    latestRosterView
      ? renderTournamentLatestRosterView(latestRosterView, squadEntries)
      : squadEntries.length > 0
        ? squadEntries.map(renderTournamentSquadCard).join("")
        : `<div class="empty-inline">${escapeHtml(t("tournamentDetail.squad.empty"))}</div>`;

  const groupStage = archiveTournament?.china_group_stage ?? focusTournament?.china_group_stage ?? null;
  const upcomingFixtures = (groupStage?.fixtures ?? [])
    .filter((fixture) => fixture.status === "scheduled" && !displayMatches.some((match) => match.date === fixture.date))
    .sort((left, right) => String(left.date).localeCompare(String(right.date)));
  matches.innerHTML =
    displayMatches.length > 0 || upcomingFixtures.length > 0
      ? [
          ...upcomingFixtures.map((fixture) => renderTournamentFixtureCard(fixture, groupStage.group)),
          ...displayMatches.map(renderTournamentDetailMatchCard)
        ].join("")
      : `<div class="empty-inline">${escapeHtml(t("tournaments.archive.noChinaMatches"))}</div>`;

  const teamRostersSection = document.querySelector("#tournamentDetailTeamRostersSection");
  const teamRostersContainer = document.querySelector("#tournamentDetailTeamRosters");
  const teamRosters = archiveTournament?.team_rosters ?? [];
  if (teamRostersSection && teamRostersContainer) {
    teamRostersSection.hidden = teamRosters.length === 0;
    teamRostersContainer.innerHTML = teamRosters.length > 0 ? renderTournamentTeamRosters(teamRosters) : "";
  }

  keyPlayers.innerHTML =
    (archiveTournament?.china_key_players ?? []).length > 0
      ? archiveTournament.china_key_players.map(renderTournamentKeyPlayerCard).join("")
      : `<div class="empty-inline">${escapeHtml(t("tournamentDetail.keyPlayers.empty"))}</div>`;

  const mergedLinks = mergeTournamentLinks(archiveTournament, focusTournament);
  sources.innerHTML =
    mergedLinks.length > 0
      ? `
        <article class="stack-card">
          <div class="pill-row">${renderLinkPills(mergedLinks)}</div>
        </article>
      `
      : `<div class="empty-inline">${escapeHtml(t("common.noLinks"))}</div>`;

  body.hidden = false;
}

function getTransfermarktLink(player) {
  return (
    (player.external_links ?? []).find(
      (link) =>
        normalize(link.label).includes("transfermarkt") || normalize(link.url).includes("transfermarkt")
    ) ?? null
  );
}

function extractTransfermarktPlayerId(url) {
  return String(url ?? "").match(/spieler\/(\d+)/i)?.[1] ?? "";
}

function hasTransfermarktLink(player) {
  return Boolean(getTransfermarktLink(player));
}

function hasTransfermarktPlayerLink(player) {
  return Boolean(extractTransfermarktPlayerId(getTransfermarktLink(player)?.url));
}

function getPlayerMarketValueRecord(player) {
  return player.market_value && typeof player.market_value === "object" ? player.market_value : null;
}

function getPlayerMarketValueDisplaySeries(player) {
  const record = getPlayerMarketValueRecord(player);
  if (Array.isArray(record?.history) && record.history.length > 0) {
    return {
      provider: record.source?.provider ?? "Transfermarkt",
      sourceUrl: record.source?.market_value_url ?? record.source?.profile_url ?? "",
      checkedAt: record.checked_at,
      history: record.history,
      isAlternative: false
    };
  }

  const alternative = (record?.alternatives ?? []).find(
    (item) => Array.isArray(item?.history) && item.history.length > 0
  );
  if (!alternative) {
    return null;
  }

  return {
    provider: alternative.source?.provider ?? "Alternative provider",
    sourceUrl: alternative.source?.profile_url ?? "",
    checkedAt: alternative.checked_at,
    history: alternative.history,
    isAlternative: true
  };
}

function buildMarketValueChartPoints(history, width, height, padding) {
  const timestamps = history.map((point) => Date.parse(point.date));
  const values = history.map((point) => point.eur);
  const minTime = Math.min(...timestamps);
  const maxTime = Math.max(...timestamps);
  const maxValue = Math.max(...values);
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;

  return history.map((point, index) => {
    const x =
      minTime === maxTime
        ? width / 2
        : padding + ((timestamps[index] - minTime) / (maxTime - minTime)) * chartWidth;
    const y = height - padding - (point.eur / maxValue) * chartHeight;
    return { ...point, x, y };
  });
}

function renderPlayerMarketValueHistory(player) {
  const series = getPlayerMarketValueDisplaySeries(player);
  if (!series) {
    return `<div class="empty-inline">${escapeHtml(t("playerDetail.marketHistory.empty"))}</div>`;
  }
  const manualValueUpdate = getPlayerMarketValueRecord(player)?.manual_value_update;

  const width = 720;
  const height = 260;
  const padding = 34;
  const points = buildMarketValueChartPoints(series.history, width, height, padding);
  const linePoints = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const providerLabel = t("playerDetail.marketHistory.source", { provider: series.provider });
  const providerMarkup = series.sourceUrl
    ? `<a class="inline-link" href="${escapeHtml(series.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(providerLabel)}</a>`
    : `<span>${escapeHtml(providerLabel)}</span>`;

  return `
    <div class="market-history-meta">
      ${providerMarkup}
      <span>${escapeHtml(t("playerDetail.marketHistory.updated", { date: formatDate(series.checkedAt) }))}</span>
    </div>
    ${manualValueUpdate ? `<p class="small-note">${escapeHtml(t("playerDetail.marketHistory.manualUpdate"))}</p>` : ""}
    <div class="market-history-chart-wrap">
      <svg class="market-history-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(t("playerDetail.marketHistory.title"))}">
        <line class="market-history-axis" x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}"></line>
        <line class="market-history-axis" x1="${padding}" y1="${padding}" x2="${padding}" y2="${height - padding}"></line>
        ${points.length > 1 ? `<polyline class="market-history-line" points="${linePoints}"></polyline>` : ""}
        ${points
          .map(
            (point) => `
              <g>
                <circle class="market-history-point" cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="5"></circle>
                <title>${escapeHtml(`${formatDate(point.date)} · ${formatMarketValuePoint(point)}`)}</title>
              </g>
            `
          )
          .join("")}
      </svg>
    </div>
    <div class="market-history-table-wrap">
      <table class="market-history-table">
        <thead><tr><th>${escapeHtml(t("playerDetail.marketHistory.date"))}</th><th>${escapeHtml(t("playerDetail.marketHistory.value"))}</th></tr></thead>
        <tbody>
          ${[...series.history]
            .reverse()
            .map(
              (point) => `<tr><td>${escapeHtml(formatDate(point.date))}</td><td>${escapeHtml(formatMarketValuePoint(point))}</td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
    ${series.isAlternative ? `<p class="small-note">${escapeHtml(t("playerDetail.marketHistory.providerNote"))}</p>` : ""}
  `;
}

function formatMarketValueAmount(value) {
  if (typeof value !== "number" || value <= 0) {
    return t("playerDetail.status.marketValueUnavailable");
  }

  if (value >= 1_000_000) {
    return `€${(value / 1_000_000).toFixed(2)}m`;
  }

  return `€${(value / 1_000).toFixed(2)}k`;
}

function formatMarketValuePoint(point) {
  if (!point) {
    return t("playerDetail.status.marketValueUnavailable");
  }

  return formatMarketValueAmount(point.eur);
}

function getTransfermarktStatusLabel(player) {
  if (!hasTransfermarktLink(player)) {
    return t("playerDetail.status.transfermarktMissing");
  }

  if (!hasTransfermarktPlayerLink(player)) {
    return t("playerDetail.status.transfermarktRosterOnly");
  }

  return t("playerDetail.status.transfermarktLinked");
}

function getPlayerLastMarketValueCheck(player) {
  return getPlayerMarketValueRecord(player)?.checked_at ?? player.verification?.last_checked ?? pageDate;
}

function buildPlayerCardMarketValueSummary(player) {
  const record = getPlayerMarketValueRecord(player);
  const currentValue = record?.current ? formatMarketValuePoint(record.current) : "";
  const peakValue = record?.peak ? formatMarketValuePoint(record.peak) : "";

  if (currentValue && peakValue) {
    return t("players.card.marketValueBoth", {
      current: currentValue,
      peak: peakValue
    });
  }

  if (currentValue) {
    return t("players.card.marketValueCurrentOnly", { current: currentValue });
  }

  if (peakValue) {
    return t("players.card.marketValuePeakOnly", { peak: peakValue });
  }

  return "";
}

function getPathwaysSystem(country = state.pathwaysCountry) {
  return getYouthSystemsPayload().systems.find((system) => system.country === country) ?? null;
}

function getCompetitionSamplePlayers(system, competition) {
  if (competition.sample_focus_tag) {
    return state.enrichedPlayers.filter(
      (player) =>
        player.country === system.country &&
        (player.focus_tags ?? []).includes(competition.sample_focus_tag)
    );
  }
  return state.enrichedPlayers.filter(
    (player) =>
      player.country === system.country &&
      competition.organization_types.includes(player.organizationType) &&
      (player.tournament_participation ?? []).some((entry) =>
        ["afc-u17-2026", "afc-u23-2026"].includes(entry.competition_id)
      )
  );
}

function buildCompetitionSampleUrl(system, competition) {
  const params = new URLSearchParams({ country: system.country });
  if (competition.sample_focus_tag) {
    params.set("tag", competition.sample_focus_tag);
    return `./players.html?${params.toString()}`;
  }
  if (competition.organization_types.length === 1) {
    params.set("organizationType", competition.organization_types[0]);
  }
  return `./players.html?${params.toString()}`;
}

function formatYouthCoachOrganizationType(value) {
  const labels = {
    "campus-school": { zh: "校园足球", en: "School football" },
    "football-school": { zh: "足球学校", en: "Football school" },
    "independent-base": { zh: "独立基地", en: "Independent academy" },
    "independent-project": { zh: "民间青训项目", en: "Independent youth project" },
    "private-academy": { zh: "民办青训机构", en: "Private academy" },
    "professional-academy": { zh: "职业俱乐部青训", en: "Professional club academy" },
    "sports-school": { zh: "体育学校", en: "Sports school" },
    "academy-mixed": { zh: "综合青训机构", en: "Mixed academy" }
  };
  return getLabel(labels, value, value);
}

function formatYouthCoachAgeBand(value) {
  const labels = {
    "primary-school": { zh: "小学", en: "Primary school" },
    "foundation-phase": { zh: "启蒙阶段", en: "Foundation phase" },
    "high-school": { zh: "高中", en: "High school" },
    "youth-mixed": { zh: "多年龄段青训", en: "Mixed youth ages" },
    "middle-school": { zh: "初中", en: "Middle school" },
    youth: { zh: "青少年", en: "Youth" },
    u12: { zh: "U12", en: "U12" },
    u9: { zh: "U9", en: "U9" },
    u13: { zh: "U13", en: "U13" },
    u14: { zh: "U14", en: "U14" },
    u15: { zh: "U15", en: "U15" },
    u16: { zh: "U16", en: "U16" },
    u17: { zh: "U17", en: "U17" },
    u18: { zh: "U18", en: "U18" },
    u19: { zh: "U19", en: "U19" }
  };
  return getLabel(labels, value, value);
}

function formatYouthCoachPeriod(period) {
  const snapshotYear = /^confirmed-(\d{4})$/.exec(period?.status ?? "")?.[1];
  if (period?.precision === "snapshot" && snapshotYear) {
    return state.language === "en" ? `${snapshotYear} snapshot` : `${snapshotYear}年快照`;
  }
  if (!period?.start) {
    return t("common.pending");
  }
  const end = period.end ?? (state.language === "en" ? "present" : "至今");
  return `${period.start}–${end}`;
}

function renderDevelopmentCoachCard(coach) {
  const sources = coach.source_links ?? [];
  const location = [coach.organization?.province, coach.organization?.city].filter(Boolean).join(" · ");
  return `
    <article class="player-card coach-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(formatYouthCoachOrganizationType(coach.organization?.type))}</span>
        ${(coach.age_bands ?? []).map((ageBand) => `<span class="chip">${escapeHtml(formatYouthCoachAgeBand(ageBand))}</span>`).join("")}
      </div>
      <h3>${escapeHtml(localizeText(coach.name))}</h3>
      <p>${escapeHtml(coach.role)}</p>
      <p class="small-note">${escapeHtml(coach.organization?.name ?? t("common.pending"))}${location ? ` · ${escapeHtml(location)}` : ""}</p>
      <p>${escapeHtml(coach.profile_summary)}</p>
      <p class="small-note">${escapeHtml(t("coaches.development.period", { value: formatYouthCoachPeriod(coach.period) }))} · ${escapeHtml(t("coaches.development.sources", { count: sources.length }))}</p>
      <div class="chip-row">${(coach.methodology_tags ?? []).map((tag) => `<span class="chip">${escapeHtml(tag)}</span>`).join("")}</div>
      <div class="source-link-grid">
        ${sources.map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer"><span>${escapeHtml(source.label)}</span><strong>↗</strong></a>`).join("")}
      </div>
      ${coach.story_id ? `<a class="primary-link primary-link-inline" href="./story.html?id=${encodeURIComponent(coach.story_id)}">${escapeHtml(t("stories.link.open"))}</a>` : ""}
    </article>
  `;
}

function formatCampMatch(match) {
  const pending = match.status === "reported-schedule"
    ? t("coaches.national.matchReported")
    : t("coaches.national.matchPending");
  const score = match.score ?? pending;
  const kickoff = match.kickoff ? ` ${match.kickoff}` : "";
  const note = match.note ? `。${match.note}` : "";
  return `${match.date}${kickoff} vs ${match.opponent} ${score}${note}`;
}

function renderNationalYouthCoachCycle(cycle) {
  const headCoach = state.language === "en"
    ? cycle.head_coach?.name
    : cycle.head_coach?.local_name || cycle.head_coach?.name;
  const squad = cycle.latest_camp?.squad ?? [];
  const matches = cycle.latest_camp?.matches ?? [];
  return `
    <article class="story-card">
      <div class="chip-row"><span class="chip">${escapeHtml(cycle.team_label)}</span><span class="chip">${escapeHtml(cycle.age_line)}</span></div>
      <h3>${escapeHtml(t("coaches.national.coach", { value: headCoach }))}</h3>
      <p>${escapeHtml(cycle.current_stage)}</p>
      ${cycle.latest_camp ? `<p class="small-note">${escapeHtml(t("coaches.national.latest", { value: cycle.latest_camp.label }))}<br>${escapeHtml(t("coaches.national.window", { value: cycle.latest_camp.window }))}<br>${escapeHtml(cycle.latest_camp.purpose)}</p>` : ""}
      ${squad.length ? `<p class="timeline-label">${escapeHtml(t("coaches.national.squad"))}</p><ul class="mini-bullet-list">${squad.map((group) => `<li><strong>${escapeHtml(group.unit)}</strong>：${escapeHtml(group.players.join("、"))}</li>`).join("")}</ul>` : ""}
      ${matches.length ? `<p class="timeline-label">${escapeHtml(t("coaches.national.matches"))}</p><ul class="mini-bullet-list">${matches.map((match) => `<li>${escapeHtml(formatCampMatch(match))}</li>`).join("")}</ul>` : ""}
      <p class="timeline-label">${escapeHtml(t("coaches.national.staff"))}</p>
      <ul class="mini-bullet-list">${(cycle.staff ?? []).map((group) => `<li><strong>${escapeHtml(group.role)}</strong>：${escapeHtml(group.members.join("、"))}</li>`).join("")}</ul>
      <p class="timeline-label">${escapeHtml(t("coaches.national.sources"))}</p>
      <div class="source-link-grid">${(cycle.source_links ?? []).map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer"><span>${escapeHtml(source.label)}</span><strong>↗</strong></a>`).join("")}</div>
    </article>
  `;
}

function renderCoachesPage() {
  const development = state.overview?.china_youth_development_coaches;
  const national = state.overview?.china_men_youth_coaches;
  const developmentCoaches = development?.coaches ?? [];
  const nationalCycles = national?.team_cycles ?? [];
  const coverage = document.querySelector("#coachesCoverage");
  const checkedAt = document.querySelector("#coachesCheckedAt");
  const developmentGrid = document.querySelector("#developmentCoachGrid");
  const nationalGrid = document.querySelector("#nationalCoachGrid");
  const nationalNote = document.querySelector("#nationalCoachNote");
  const watchlist = document.querySelector("#coachWatchlist");

  coverage.textContent = t("coaches.coverage.value", {
    development: developmentCoaches.length,
    national: nationalCycles.length
  });
  checkedAt.textContent = t("coaches.coverage.checked", {
    development: formatDate(development?.last_checked),
    national: formatDate(national?.last_checked)
  });
  developmentGrid.innerHTML = developmentCoaches.map(renderDevelopmentCoachCard).join("");
  nationalNote.textContent = national?.scope_note ?? "";
  const seniorWindow = national?.senior_men_window ? [national.senior_men_window] : [];
  nationalGrid.innerHTML = [...seniorWindow, ...nationalCycles].map(renderNationalYouthCoachCycle).join("");
  watchlist.innerHTML = (development?.watchlist ?? []).map((item) => `
    <article class="stack-card">
      <h3>${escapeHtml(item.organization)}</h3>
      <p>${escapeHtml(t("coaches.watchlist.need", { value: item.need }))}</p>
    </article>
  `).join("");
}

function getFootballStories() {
  return state.overview?.football_stories?.stories ?? [];
}

function getFootballStoryById(id) {
  return getFootballStories().find((story) => story.id === id) ?? null;
}

function buildStoryRelatedUrl(entity) {
  if (entity.type === "story") return `./story.html?id=${encodeURIComponent(entity.id)}`;
  if (entity.type === "dossier" || entity.type === "dossier-person") {
    const dossierId = entity.type === "dossier"
      ? entity.id
      : getFootballStories()
          .flatMap((story) => story.related_entities ?? [])
          .find((candidate) => candidate.type === "dossier" && entity.id.startsWith(`${candidate.id}-`))?.id;
    return dossierId ? `./dossier.html?id=${encodeURIComponent(dossierId)}` : "./stories.html";
  }
  if (entity.type === "coach") return "./coaches.html";
  if (entity.type === "overseas-record") return "./overseas.html?country=China%20PR";
  return "./stories.html";
}

function renderFootballStoryCard(story) {
  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(t(`stories.card.kind.${story.kind}`))}</span>
        <span class="chip">${escapeHtml(t("stories.card.timeline", { count: story.timeline?.length ?? 0 }))}</span>
      </div>
      <h3>${escapeHtml(localizeText(story.title))}</h3>
      <p>${escapeHtml(localizeText(story.summary))}</p>
      <p class="small-note">${escapeHtml(t("stories.coverage.checked", { date: formatDate(story.checked_at) }))}</p>
      <a class="primary-link primary-link-inline" href="./story.html?id=${encodeURIComponent(story.id)}">${escapeHtml(t("stories.card.open"))}</a>
    </article>
  `;
}

function renderStoriesPage() {
  const archive = state.overview?.football_stories;
  const stories = archive?.stories ?? [];
  document.querySelector("#storiesCoverage").textContent = t("stories.coverage.value", { count: stories.length });
  document.querySelector("#storiesCheckedAt").textContent = t("stories.coverage.checked", { date: formatDate(archive?.last_checked) });
  document.querySelector("#storiesEditorialPolicy").textContent = localizeText(archive?.editorial_policy);
  document.querySelector("#storiesGrid").innerHTML = stories.map(renderFootballStoryCard).join("");
}

function renderYouthDisputesPage() {
  const archive = state.overview?.youth_training_disputes;
  const cases = archive?.cases ?? [];
  const rules = archive?.cfa_rules ?? [];
  const excluded = archive?.excluded ?? [];
  const coverage = document.querySelector("#disputesCoverage");
  const checked = document.querySelector("#disputesCheckedAt");
  if (coverage) coverage.textContent = t("disputes.coverage.value", { count: cases.length });
  if (checked) checked.textContent = t("disputes.coverage.checked", { date: formatDate(archive?.last_checked) });
  const policy = document.querySelector("#disputesEditorialPolicy");
  const scope = document.querySelector("#disputesScopeNote");
  if (policy) policy.textContent = localizeText(archive?.editorial_policy);
  if (scope) scope.textContent = localizeText(archive?.scope_note);

  const rulesNode = document.querySelector("#disputesRules");
  if (rulesNode) {
    rulesNode.innerHTML = rules.map((rule) => `
      <article class="story-card">
        <div class="chip-row">
          <span class="chip">${escapeHtml(rule.year)}</span>
        </div>
        <h3>${escapeHtml(localizeText(rule.title))}</h3>
        <p>${escapeHtml(localizeText(rule.summary))}</p>
        <p class="timeline-label">${escapeHtml(t("disputes.rules.source"))}</p>
        ${(rule.source_links ?? []).map((source) => `
          <p class="small-note"><a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.label)}</a></p>
        `).join("")}
      </article>
    `).join("");
  }

  const tableBody = document.querySelector("#disputesTableBody");
  if (tableBody) {
    tableBody.innerHTML = cases.map((item) => `
      <tr>
        <td>
          <strong>${escapeHtml(localizeText(item.title))}</strong><br>
          <span class="chip">${escapeHtml(t(`disputes.status.${item.status}`))}</span>
          <span class="small-note">${escapeHtml(item.year_range)}</span>
        </td>
        <td>${escapeHtml(localizeText(item.player_age))}</td>
        <td>${escapeHtml(localizeText(item.claimed_amount))}</td>
        <td>${escapeHtml(localizeText(item.cfa_position))}</td>
        <td>${escapeHtml(localizeText(item.outcome))}</td>
      </tr>
    `).join("");
  }

  const grid = document.querySelector("#disputesCaseGrid");
  if (grid) {
    grid.innerHTML = cases.map((item) => `
      <article class="story-card">
        <div class="chip-row">
          <span class="chip">${escapeHtml(t(`disputes.status.${item.status}`))}</span>
          <span class="chip">${escapeHtml(item.year_range)}</span>
          <span class="chip">${escapeHtml(t("disputes.confidence", { value: item.confidence }))}</span>
        </div>
        <h3>${escapeHtml(localizeText(item.title))}</h3>
        <p>${escapeHtml(localizeText(item.summary))}</p>
        <dl class="dispute-meta-grid">
          <div>
            <dt>${escapeHtml(t("disputes.field.age"))}</dt>
            <dd>${escapeHtml(localizeText(item.player_age))}</dd>
          </div>
          <div>
            <dt>${escapeHtml(t("disputes.field.amount"))}</dt>
            <dd>${escapeHtml(localizeText(item.claimed_amount))}</dd>
          </div>
          <div>
            <dt>${escapeHtml(t("disputes.field.cfa"))}</dt>
            <dd>${escapeHtml(localizeText(item.cfa_position))}</dd>
          </div>
          <div>
            <dt>${escapeHtml(t("disputes.field.outcome"))}</dt>
            <dd>${escapeHtml(localizeText(item.outcome))}</dd>
          </div>
        </dl>
        ${(item.source_links ?? []).map((source) => `
          <p class="small-note"><a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.label)}</a></p>
        `).join("")}
      </article>
    `).join("");
  }

  const excludedSection = document.querySelector("#disputesExcludedSection");
  const excludedNode = document.querySelector("#disputesExcluded");
  if (excludedSection && excludedNode) {
    excludedSection.hidden = excluded.length === 0;
    excludedNode.innerHTML = excluded.map((item) => `
      <article class="stack-card">
        <p>${escapeHtml(localizeText(item.reason))}</p>
      </article>
    `).join("");
  }
}

function renderMilestonesPage() {
  const archive = state.overview?.china_2026_milestones;
  const items = archive?.items ?? [];
  const coverage = document.querySelector("#milestonesCoverage");
  const checked = document.querySelector("#milestonesCheckedAt");
  const scope = document.querySelector("#milestonesScopeNote");
  const grid = document.querySelector("#milestonesGrid");
  const poster = document.querySelector("#milestonesPoster");
  if (coverage) {
    coverage.textContent = t("milestones.coverage.value", { count: items.length });
  }
  if (checked) {
    checked.textContent = t("milestones.coverage.checked", { date: formatDate(archive?.checked_at) });
  }
  if (scope) {
    scope.textContent = localizeText(archive?.scope_note) || localizeText(archive?.lede);
  }
  if (poster) {
    poster.src = archive?.poster?.src || poster.src;
    poster.alt = localizeText(archive?.poster?.alt, poster.alt);
  }
  if (!grid) {
    return;
  }
  if (items.length === 0) {
    grid.innerHTML = `<p class="empty-state">${escapeHtml(t("milestones.empty"))}</p>`;
    return;
  }
  grid.innerHTML = items.map((item) => {
    const tournamentId = item.competition_id;
    return `
      <article class="milestone-card">
        <p class="milestone-metric">${escapeHtml(localizeText(item.metric))}</p>
        <div class="milestone-copy">
          <p class="eyebrow">${escapeHtml(formatDate(item.date))} · ${escapeHtml(localizeText(item.result))}</p>
          <h2>${escapeHtml(localizeText(item.title))}</h2>
          <p class="milestone-interval">${escapeHtml(localizeText(item.interval))}</p>
          <p>${escapeHtml(localizeText(item.summary))}</p>
          <p class="section-notice">${escapeHtml(t("milestones.card.boundary"))}：${escapeHtml(localizeText(item.do_not_write))}</p>
          <div class="chip-row">
            ${(item.sources ?? []).map((source) => `
              <a class="chip" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.label)}</a>
            `).join("")}
            <a class="inline-link" href="${escapeHtml(item.page_href || `./tournament.html?id=${encodeURIComponent(tournamentId)}`)}">${escapeHtml(item.page_label ? localizeText(item.page_label) : t("milestones.card.viewTournament"))}</a>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function renderStoryDispute(dispute) {
  return `
    <article class="stack-card story-dispute-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(formatDate(dispute.date))}</span>
        <span class="chip">${escapeHtml(t("stories.disputes.claimStatus", { value: dispute.claim_status }))}</span>
        <span class="chip">${escapeHtml(t("stories.disputes.responseStatus", { value: dispute.response_status }))}</span>
      </div>
      <h3>${escapeHtml(localizeText(dispute.topic))}</h3>
      <ul class="mini-bullet-list">
        ${(dispute.statements ?? []).map((statement) => `
          <li>
            <strong>${escapeHtml(statement.speaker)} · ${escapeHtml(statement.position)}</strong><br>
            <span>${escapeHtml(localizeText(statement.paraphrase))}</span>
            <a class="inline-link" href="${escapeHtml(statement.source_url)}" target="_blank" rel="noreferrer">↗</a>
          </li>
        `).join("")}
      </ul>
      <p class="timeline-label">${escapeHtml(t("stories.disputes.editorial"))}</p>
      <p class="small-note">${escapeHtml(localizeText(dispute.editorial_note))}</p>
    </article>
  `;
}

function renderStoryDetailPage() {
  const params = new URLSearchParams(window.location.search);
  const story = getFootballStoryById(params.get("id"));
  const hero = document.querySelector("#storyHero");
  const body = document.querySelector("#storyBody");
  if (!story || !hero || !body) {
    if (hero) {
      hero.innerHTML = `<div class="hero-copy"><p class="eyebrow">${escapeHtml(t("stories.hero.eyebrow"))}</p><h1>${escapeHtml(t("stories.notFound.title"))}</h1><p class="hero-text">${escapeHtml(t("stories.notFound.text"))}</p></div>`;
    }
    return;
  }

  document.title = `${localizeText(story.title)} | ${t("stories.breadcrumb.detail")}`;
  hero.innerHTML = `
    <div class="hero-copy">
      <p class="eyebrow">${escapeHtml(t("stories.hero.eyebrow"))}</p>
      <h1>${escapeHtml(localizeText(story.title))}</h1>
      <p class="hero-text">${escapeHtml(localizeText(story.summary))}</p>
      <div class="chip-row">
        <span class="chip">${escapeHtml(t(`stories.card.kind.${story.kind}`))}</span>
        <span class="chip">${escapeHtml(t("stories.coverage.checked", { date: formatDate(story.checked_at) }))}</span>
      </div>
    </div>
  `;
  document.querySelector("#storyFacts").innerHTML = (story.key_facts ?? []).map((fact) => `
    <article class="stat-card">
      <p class="stat-label">${escapeHtml(localizeText(fact.label))}</p>
      <p class="stat-value stat-value-small">${escapeHtml(localizeText(fact.value))}</p>
    </article>
  `).join("");
  document.querySelector("#storyIdentity").textContent = localizeText(story.identity_note);
  document.querySelector("#storyRelated").innerHTML = (story.related_entities ?? []).map((entity) => `
    <a class="chip" href="${escapeHtml(buildStoryRelatedUrl(entity))}">${escapeHtml(t(`stories.related.${entity.type}`))} · ${escapeHtml(entity.label)}</a>
  `).join("");
  document.querySelector("#storyTimeline").innerHTML = (story.timeline ?? []).map((item) => `
    <article class="timeline-item">
      <p class="timeline-label">${escapeHtml(item.date)}</p>
      <h3>${escapeHtml(localizeText(item.label))}</h3>
      <p>${escapeHtml(localizeText(item.detail))}</p>
    </article>
  `).join("");
  document.querySelector("#storySections").innerHTML = (story.sections ?? []).map((section) => `
    <article class="story-card"><h3>${escapeHtml(localizeText(section.title))}</h3><p>${escapeHtml(localizeText(section.body))}</p></article>
  `).join("");
  const disputes = story.public_disputes ?? [];
  document.querySelector("#storyDisputesSection").hidden = disputes.length === 0;
  document.querySelector("#storyDisputes").innerHTML = disputes.map(renderStoryDispute).join("");
  document.querySelector("#storySources").innerHTML = (story.source_links ?? []).map((source) => `
    <article class="story-card">
      <div class="chip-row"><span class="chip">${escapeHtml(source.type)}</span></div>
      <h3>${escapeHtml(source.label)}</h3>
      <p>${escapeHtml(source.claim)}</p>
      <p class="small-note">${escapeHtml(t("stories.sources.checked", { date: formatDate(source.checked_at) }))}</p>
      <a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.url)}</a>
    </article>
  `).join("");
  body.hidden = false;
}

function initializePathwaysPage() {
  const params = new URLSearchParams(window.location.search);
  const requestedCountry = params.get("country");
  const countries = getYouthSystemsPayload().systems.map((system) => system.country);
  if (countries.includes(requestedCountry)) {
    state.pathwaysCountry = requestedCountry;
  }

  document.querySelector("#pathwaysCountryTabs")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-country]");
    if (!button) return;
    state.pathwaysCountry = button.dataset.country;
    replaceQueryParams({ country: state.pathwaysCountry });
    renderPathwaysPage();
  });
}

function renderPathwaysPage() {
  const payload = getYouthSystemsPayload();
  const system = getPathwaysSystem();
  const tabs = document.querySelectorAll("#pathwaysCountryTabs [data-country]");
  const intro = document.querySelector("#pathwaysSystemIntro");
  const competitionGrid = document.querySelector("#pathwaysCompetitionGrid");
  const sources = document.querySelector("#pathwaysSources");
  const coverage = document.querySelector("#pathwaysCoverage");
  const checkedAt = document.querySelector("#pathwaysCheckedAt");
  if (!system || !intro || !competitionGrid || !sources) return;

  tabs.forEach((button) => button.classList.toggle("is-active", button.dataset.country === system.country));
  const systemNodeCount = payload.systems.reduce((total, item) => total + item.competitions.length, 0);
  coverage.textContent = t("pathways.meta.coverage", {
    countries: payload.systems.length,
    count: systemNodeCount
  });
  checkedAt.textContent = t("pathways.meta.checked", { date: formatDate(payload.checked_at) });

  intro.innerHTML = `
    <div>
      <p class="eyebrow">${renderCountryLabel(system.country)}</p>
      <h2>${escapeHtml(localizeText(system.name))}</h2>
      <p>${escapeHtml(localizeText(system.summary))}</p>
    </div>
    <div class="registration-card-grid">
      ${system.registration_categories
        .map(
          (category) => `
            <article class="stack-card">
              <h3>${escapeHtml(localizeText(category.label))}</h3>
              <p class="small-note">${escapeHtml(t("pathways.organizationTypes", {
                value: category.organization_types
                  .map((type) => getLabel(ORGANIZATION_TYPE_LABELS, type, type))
                  .join(" / ")
              }))}</p>
              <a class="inline-link" href="${escapeHtml(category.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("pathways.registration", { value: localizeText(category.label) }))}</a>
            </article>
          `
        )
        .join("")}
    </div>
  `;

  const competitions = [...system.competitions].sort((left, right) => {
    const leftTier = left.tier ?? 99;
    const rightTier = right.tier ?? 99;
    return leftTier - rightTier || left.competition_type.localeCompare(right.competition_type);
  });
  competitionGrid.innerHTML = competitions
    .map((competition) => {
      const samplePlayers = getCompetitionSamplePlayers(system, competition);
      return `
        <article id="${escapeHtml(competition.id)}" class="system-card">
          <div class="chip-row">
            <span class="chip">${escapeHtml(getLabel(YOUTH_COMPETITION_TYPE_LABELS, competition.competition_type, competition.competition_type))}</span>
            ${competition.tier !== undefined ? `<span class="chip">Tier ${escapeHtml(String(competition.tier))}</span>` : ""}
          </div>
          <h3>${escapeHtml(localizeText(competition.name))}</h3>
          <p>${escapeHtml(localizeText(competition.stable_structure))}</p>
          <p class="small-note">${escapeHtml(t("pathways.organizationTypes", {
            value: competition.organization_types.map((type) => getLabel(ORGANIZATION_TYPE_LABELS, type, type)).join(" / ")
          }))}</p>
          ${
            competition.annual_snapshot
              ? `<p class="small-note snapshot-note">${escapeHtml(t("pathways.snapshot", {
                  season: competition.annual_snapshot.season,
                  note: localizeText(competition.annual_snapshot.note)
                }))}</p>`
              : ""
          }
          <div class="system-card-actions">
            <a class="inline-link" href="${escapeHtml(competition.source_url)}" target="_blank" rel="noreferrer">${escapeHtml(t("pathways.sources.title"))}</a>
            ${
              samplePlayers.length > 0
                ? `<a class="primary-link primary-link-inline" href="${buildCompetitionSampleUrl(system, competition)}">${escapeHtml(t("pathways.viewPlayers", { count: samplePlayers.length }))}</a>`
                : `<span class="small-note">${escapeHtml(t("pathways.noPlayers"))}</span>`
            }
          </div>
        </article>
      `;
    })
    .join("");

  sources.innerHTML = system.source_links
    .map(
      (source) => `
        <article class="stack-card">
          <h3>${escapeHtml(source.label)}</h3>
          <p class="small-note">${escapeHtml(t("pathways.sourceChecked", { date: formatDate(source.checked_at) }))}</p>
          <a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.url)}</a>
        </article>
      `
    )
    .join("");

  const hashTarget = window.location.hash ? document.getElementById(decodeURIComponent(window.location.hash.slice(1))) : null;
  hashTarget?.scrollIntoView({ block: "center" });
}

function getCatalogQuality(kind, entry) {
  const published = state.meta?.catalog_quality?.[kind]?.[entry.id];
  if (published) return published;
  const sourceTiers = (entry.sources ?? []).map(getSourceTier).filter(Number.isInteger);
  return {
    id: entry.id,
    status: deriveQualityStatus({
      verificationStatus: entry.verification_status,
      confidence: entry.confidence,
      missingFields: entry.missing_fields ?? [],
      sources: entry.sources ?? []
    }),
    source_tier: sourceTiers.length > 0 ? Math.min(...sourceTiers) : null,
    checked_at: entry.checked_at ?? null,
    missing_fields: entry.missing_fields ?? []
  };
}

function initializeDataCenterPage() {
  const params = new URLSearchParams(window.location.search);
  const allowedViews = new Set(["quality", "countries", "projects", "coaches", "photos"]);
  state.dataCenter.view = allowedViews.has(params.get("view")) ? params.get("view") : "quality";
  state.dataCenter.projectQuery = params.get("pq") ?? "";
  state.dataCenter.projectCountry = params.get("pcountry") ?? "all";
  state.dataCenter.projectCategory = params.get("pcategory") ?? "all";
  state.dataCenter.projectStatus = params.get("pstatus") ?? "all";
  state.dataCenter.coachQuery = params.get("cq") ?? "";
  state.dataCenter.coachCategory = params.get("ccategory") ?? "all";
  state.dataCenter.coachCountry = params.get("ccountry") ?? "all";
  state.dataCenter.coachStatus = params.get("cstatus") ?? "all";

  document.querySelector("#dataViewTabs")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    state.dataCenter.view = button.dataset.view;
    replaceQueryParams({ view: state.dataCenter.view });
    renderDataCenterView();
  });

  const controls = [
    ["#dataProjectQuery", "input", "projectQuery", "pq"],
    ["#dataProjectCountry", "change", "projectCountry", "pcountry"],
    ["#dataProjectCategory", "change", "projectCategory", "pcategory"],
    ["#dataProjectStatus", "change", "projectStatus", "pstatus"],
    ["#dataCoachQuery", "input", "coachQuery", "cq"],
    ["#dataCoachCategory", "change", "coachCategory", "ccategory"],
    ["#dataCoachCountry", "change", "coachCountry", "ccountry"],
    ["#dataCoachStatus", "change", "coachStatus", "cstatus"]
  ];
  for (const [selector, eventName, stateKey, queryKey] of controls) {
    document.querySelector(selector)?.addEventListener(eventName, (event) => {
      state.dataCenter[stateKey] = event.target.value;
      replaceQueryParams({ [queryKey]: event.target.value });
      if (stateKey.startsWith("project")) renderProjectDirectory();
      else renderCoachDirectory();
    });
  }
}

function renderDataCenterPage() {
  renderDataBuildMeta();
  renderDataQuality();
  renderDataCountryComparison();
  renderDataDirectoryControls();
  renderProjectDirectory();
  renderCoachDirectory();
  renderPhotoCredits();
  renderDataCenterView();
}

function renderPhotoCredits() {
  const node = document.querySelector("#dataPhotoCredits");
  if (!node) return;
  const registry = state.overview?.player_photos;
  const photos = registry?.photos ?? [];
  if (photos.length === 0) {
    node.innerHTML = `<div class="empty-inline">${escapeHtml(t("dataCenter.photos.empty"))}</div>`;
    return;
  }
  const records = photos.reduce((total, photo) => total + (photo.entity_keys?.length ?? 0), 0);
  const rows = [...photos]
    .sort((left, right) => (left.subject ?? left.wikidata).localeCompare(right.subject ?? right.wikidata, getSortLocale()))
    .map((photo) => {
      const license = photo.license_url
        ? `<a href="${escapeHtml(photo.license_url)}" target="_blank" rel="noreferrer">${escapeHtml(photo.license)}</a>`
        : escapeHtml(photo.license);
      const label = photo.commons_file.replace(/^File:/, "").replace(/\.[a-z]+$/i, "").replace(/_/g, " ");
      return `
        <tr>
          <td><img class="player-avatar player-avatar-sm" src="./${escapeHtml(photo.src)}" alt="" loading="lazy" decoding="async"></td>
          <td>${escapeHtml(photo.subject ?? "-")} <a class="small-note" href="https://www.wikidata.org/wiki/${escapeHtml(photo.wikidata)}" target="_blank" rel="noreferrer">${escapeHtml(photo.wikidata)}</a></td>
          <td>${escapeHtml(photo.author)}</td>
          <td class="nowrap-cell">${license}</td>
          <td><a href="${escapeHtml(photo.commons_url)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a></td>
        </tr>
      `;
    })
    .join("");
  node.innerHTML = `
    <p class="section-note">${escapeHtml(t("dataCenter.photos.summary", { count: photos.length, records, date: formatDate(registry.checked_at) }))}</p>
    <p class="small-note">${escapeHtml(t("dataCenter.photos.flags"))} <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">github.com/lipis/flag-icons</a></p>
    <div class="table-shell">
      <table class="wikitable photo-credit-table">
        <thead><tr><th></th><th>${escapeHtml(t("dataCenter.photos.player"))}</th><th>${escapeHtml(t("dataCenter.photos.author"))}</th><th>${escapeHtml(t("dataCenter.photos.license"))}</th><th>${escapeHtml(t("dataCenter.photos.file"))}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function renderDataCenterView() {
  document.querySelectorAll("#dataViewTabs [data-view]").forEach((button) => {
    const active = button.dataset.view === state.dataCenter.view;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.panel !== state.dataCenter.view;
  });
}

function renderDataBuildMeta() {
  const node = document.querySelector("#dataBuildMeta");
  const notice = document.querySelector("#dataSampleNotice");
  if (!node) return;
  if (!state.meta) {
    node.innerHTML = `
      <p class="eyebrow">${escapeHtml(t("dataCenter.meta.eyebrow"))}</p>
      <p class="hero-side-note">${escapeHtml(t("dataCenter.meta.unavailable"))}</p>
    `;
    return;
  }
  if (notice) notice.textContent = localizeText(state.meta.sample_notice, t("dataCenter.sampleNotice"));
  const commit = state.meta.build?.commit ? state.meta.build.commit.slice(0, 10) : t("dataCenter.meta.unstamped");
  node.innerHTML = `
    <p class="eyebrow">${escapeHtml(t("dataCenter.meta.eyebrow"))}</p>
    <h2>${escapeHtml(state.meta.build?.status === "deployed" ? t("dataCenter.meta.deployed") : t("dataCenter.meta.unstamped"))}</h2>
    <p class="hero-side-note">${escapeHtml(t("dataCenter.meta.generated", { date: formatDate(state.meta.generated_at) }))}</p>
    <p class="hero-side-note">${escapeHtml(t("dataCenter.meta.commit", { value: commit }))}</p>
  `;
}

function renderDataQuality() {
  const summary = document.querySelector("#dataQualitySummary");
  const grid = document.querySelector("#dataQualityDatasets");
  const empty = document.querySelector("#dataQualityEmpty");
  const meta = state.meta;
  if (!summary || !grid || !empty) return;
  if (!meta) {
    summary.innerHTML = "";
    grid.innerHTML = "";
    empty.textContent = t(state.dataCenter.metaError ? "dataCenter.quality.loadError" : "dataCenter.quality.empty");
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  const metrics = [
    [meta.coverage_summary.dataset_count, t("dataCenter.quality.datasets")],
    [meta.coverage_summary.record_count, t("dataCenter.quality.records")],
    [meta.coverage_summary.stale_records, t("dataCenter.quality.stale")],
    [meta.coverage_summary.needs_review_records, t("dataCenter.quality.review")]
  ];
  summary.innerHTML = metrics
    .map(([value, label]) => `<div class="overview-item"><strong class="overview-value">${escapeHtml(value)}</strong><span class="overview-label">${escapeHtml(label)}</span></div>`)
    .join("");
  grid.innerHTML = meta.datasets.map(renderDatasetQualityCard).join("");
}

function renderDatasetQualityCard(dataset) {
  const statusChips = Object.entries(dataset.quality)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => `<span class="chip quality-chip quality-${escapeHtml(status)}">${escapeHtml(getLabel(DATA_QUALITY_STATUS_LABELS, status, status))} ${escapeHtml(count)}</span>`)
    .join("");
  const sourceTiers = Object.entries(dataset.source_tiers)
    .filter(([, count]) => count > 0)
    .map(([tier, count]) => `${getLabel(DATA_SOURCE_TIER_LABELS, tier, tier)}: ${count}`)
    .join(" · ");
  const missing = dataset.missing_fields.length > 0
    ? dataset.missing_fields.slice(0, 5).map((entry) => `${humanizeTag(entry.field)} (${entry.count})`).join(" · ")
    : t("dataCenter.quality.noMissing");
  return `
    <article class="data-quality-card">
      <div class="section-head compact-head">
        <h3>${escapeHtml(localizeText(dataset.label, dataset.id))}</h3>
        <strong>${escapeHtml(dataset.record_count)}</strong>
      </div>
      <div class="chip-row">${statusChips}</div>
      <p class="small-note">${escapeHtml(t("dataCenter.quality.checked", {
        oldest: dataset.checked_at.oldest ? formatDate(dataset.checked_at.oldest) : t("common.pending"),
        newest: dataset.checked_at.newest ? formatDate(dataset.checked_at.newest) : t("common.pending")
      }))}</p>
      <p><strong>${escapeHtml(t("dataCenter.quality.sourceTier"))}</strong><br><span class="small-note">${escapeHtml(sourceTiers)}</span></p>
      <p><strong>${escapeHtml(t("dataCenter.quality.missing"))}</strong><br><span class="small-note">${escapeHtml(missing)}</span></p>
    </article>
  `;
}

function renderDataCountryComparison() {
  const matrix = document.querySelector("#dataPathwayComparison");
  const matrixEmpty = document.querySelector("#dataCountriesEmpty");
  const honoursNode = document.querySelector("#dataHonoursTables");
  const honoursEmpty = document.querySelector("#dataHonoursEmpty");
  if (!matrix || !matrixEmpty || !honoursNode || !honoursEmpty) return;
  const rows = buildYouthSystemComparison(state.overview ?? {});
  matrixEmpty.textContent = t(state.dataCenter.overviewError ? "dataCenter.countries.loadError" : "dataCenter.countries.empty");
  matrixEmpty.hidden = rows.length > 0;
  matrix.innerHTML = rows.length === 0 ? "" : `
    <table class="data-table">
      <thead><tr>
        <th>${escapeHtml(t("dataCenter.countries.country"))}</th>
        <th>${escapeHtml(t("dataCenter.countries.nodes"))}</th>
        <th>${escapeHtml(t("dataCenter.countries.categories"))}</th>
        <th>${escapeHtml(t("dataCenter.countries.ages"))}</th>
        <th>${escapeHtml(t("dataCenter.countries.organizations"))}</th>
        <th>${escapeHtml(t("dataCenter.countries.types"))}</th>
        <th>${escapeHtml(t("dataCenter.countries.sources"))}</th>
      </tr></thead>
      <tbody>${rows.map((row) => `
        <tr>
          <th>${renderCountryLabel(row.country)}</th>
          <td>${escapeHtml(row.system_nodes)}</td>
          <td>${escapeHtml(row.registration_categories)}</td>
          <td>${escapeHtml(row.age_bands.join(" / "))}</td>
          <td>${escapeHtml(row.organization_types.map((type) => getLabel(ORGANIZATION_TYPE_LABELS, type, type)).join(" / "))}</td>
          <td>${escapeHtml(row.programme_types.map((type) => getLabel(YOUTH_COMPETITION_TYPE_LABELS, type, type)).join(" / "))}</td>
          <td>${escapeHtml(row.source_count)}<br><span class="small-note">${escapeHtml(formatDate(row.checked_at))}</span></td>
        </tr>
      `).join("")}</tbody>
    </table>
  `;
  const honours = buildU20Honours(state.overview ?? {});
  const hasHonours = honours.fifa.editions > 0 || honours.afc.editions > 0;
  honoursEmpty.textContent = t(state.dataCenter.overviewError ? "dataCenter.honours.loadError" : "dataCenter.honours.empty");
  honoursEmpty.hidden = hasHonours;
  honoursNode.innerHTML = hasHonours ? [
    ["FIFA U20", honours.fifa],
    ["AFC U20", honours.afc]
  ].map(([label, group]) => renderHonoursTable(label, group)).join("") : "";
}

function renderHonoursTable(label, group) {
  return `
    <article class="data-honours-card">
      <div class="section-head compact-head"><h3>${escapeHtml(label)}</h3><span class="small-note">${escapeHtml(t("dataCenter.honours.editions", { count: group.editions }))}</span></div>
      <div class="table-shell">
        <table class="data-table compact-table">
          <thead><tr><th>${escapeHtml(t("dataCenter.honours.team"))}</th><th>${escapeHtml(t("dataCenter.honours.titles"))}</th><th>${escapeHtml(t("dataCenter.honours.runners"))}</th><th>${escapeHtml(t("dataCenter.honours.finals"))}</th></tr></thead>
          <tbody>${group.rows.map((row) => `<tr><th>${escapeHtml(row.team)}</th><td>${row.titles}</td><td>${row.runner_ups}</td><td>${row.finals}</td></tr>`).join("")}</tbody>
        </table>
      </div>
    </article>
  `;
}

function renderDataDirectoryControls() {
  const projects = buildProjectCatalog(state.overview ?? {});
  const coaches = buildCoachCatalog(state.overview ?? {});
  const qualityOptions = Object.keys(DATA_QUALITY_STATUS_LABELS).map((value) => ({ value, label: getLabel(DATA_QUALITY_STATUS_LABELS, value, value) }));
  const projectCountries = [...new Set(projects.map((entry) => entry.country))].sort().map((value) => ({ value, label: formatCountryName(value) }));
  const projectCategories = [...new Set(projects.map((entry) => entry.category))].map((value) => ({ value, label: getLabel(DATA_PROJECT_CATEGORY_LABELS, value, value) }));
  const coachCategories = [...new Set(coaches.flatMap((entry) => entry.categories))].map((value) => ({ value, label: getLabel(DATA_COACH_CATEGORY_LABELS, value, value) }));
  const coachCountries = [...new Set(coaches.map((entry) => entry.nationality).filter(Boolean))].sort().map((value) => ({ value, label: formatCountryName(value) }));
  buildOptions(document.querySelector("#dataProjectCountry"), projectCountries, state.dataCenter.projectCountry, t("dataCenter.filters.all"));
  buildOptions(document.querySelector("#dataProjectCategory"), projectCategories, state.dataCenter.projectCategory, t("dataCenter.filters.all"));
  buildOptions(document.querySelector("#dataProjectStatus"), qualityOptions, state.dataCenter.projectStatus, t("dataCenter.filters.all"));
  buildOptions(document.querySelector("#dataCoachCategory"), coachCategories, state.dataCenter.coachCategory, t("dataCenter.filters.all"));
  buildOptions(document.querySelector("#dataCoachCountry"), coachCountries, state.dataCenter.coachCountry, t("dataCenter.filters.all"));
  buildOptions(document.querySelector("#dataCoachStatus"), qualityOptions, state.dataCenter.coachStatus, t("dataCenter.filters.all"));
  setControlValue("#dataProjectQuery", state.dataCenter.projectQuery);
  setControlValue("#dataCoachQuery", state.dataCenter.coachQuery);
}

function renderProjectDirectory() {
  const grid = document.querySelector("#dataProjectGrid");
  const empty = document.querySelector("#dataProjectEmpty");
  const count = document.querySelector("#dataProjectCount");
  if (!grid || !empty || !count) return;
  const projects = buildProjectCatalog(state.overview ?? {}).map((entry) => ({ ...entry, quality: getCatalogQuality("projects", entry) }));
  const query = normalize(state.dataCenter.projectQuery);
  const filtered = projects.filter((entry) => {
    const blob = normalize([
      ...(entry.name && typeof entry.name === "object" ? Object.values(entry.name) : [entry.name]),
      entry.country,
      formatCountryName(entry.country),
      COUNTRY_LABELS.zh[entry.country],
      COUNTRY_LABELS.en[entry.country],
      entry.project_type,
      getLabel(DATA_PROJECT_CATEGORY_LABELS, entry.category, entry.category),
      ...(entry.summary && typeof entry.summary === "object" ? Object.values(entry.summary) : [entry.summary])
    ].join(" "));
    return (!query || blob.includes(query)) &&
      (state.dataCenter.projectCountry === "all" || entry.country === state.dataCenter.projectCountry) &&
      (state.dataCenter.projectCategory === "all" || entry.category === state.dataCenter.projectCategory) &&
      (state.dataCenter.projectStatus === "all" || entry.quality.status === state.dataCenter.projectStatus);
  });
  count.textContent = t("dataCenter.results", { count: filtered.length, total: projects.length });
  grid.innerHTML = filtered.map(renderProjectDirectoryCard).join("");
  empty.textContent = t(state.dataCenter.overviewError ? "dataCenter.projects.loadError" : "dataCenter.projects.empty");
  empty.hidden = filtered.length > 0;
}

function renderProjectDirectoryCard(entry) {
  const tier = entry.quality.source_tier ?? "unclassified";
  return `
    <article class="system-card data-directory-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(getLabel(DATA_PROJECT_CATEGORY_LABELS, entry.category, entry.category))}</span>
        <span class="chip quality-chip quality-${escapeHtml(entry.quality.status)}">${escapeHtml(getLabel(DATA_QUALITY_STATUS_LABELS, entry.quality.status, entry.quality.status))}</span>
      </div>
      <h3>${escapeHtml(localizeText(entry.name))}</h3>
      <p class="small-note">${renderCountryLabel(entry.country)} · ${escapeHtml(getLabel(YOUTH_COMPETITION_TYPE_LABELS, entry.project_type, humanizeTag(entry.project_type)))}</p>
      <p>${escapeHtml(localizeText(entry.summary))}</p>
      <p class="small-note">${escapeHtml(t("dataCenter.card.sources", { count: entry.sources.length, tier: getLabel(DATA_SOURCE_TIER_LABELS, tier, tier) }))}</p>
      <p class="small-note">${escapeHtml(t("dataCenter.card.checked", { date: entry.quality.checked_at ? formatDate(entry.quality.checked_at) : t("common.pending") }))}</p>
      ${entry.quality.missing_fields.length > 0 ? `<p class="data-missing-note">${escapeHtml(t("dataCenter.card.missing", { fields: entry.quality.missing_fields.map(humanizeTag).join(" / ") }))}</p>` : ""}
      ${entry.detail_url ? `<a class="inline-link" href="${escapeHtml(entry.detail_url)}"${entry.detail_url.startsWith("http") ? ' target="_blank" rel="noreferrer"' : ""}>${escapeHtml(t("dataCenter.card.open"))}</a>` : ""}
    </article>
  `;
}

function renderCoachDirectory() {
  const grid = document.querySelector("#dataCoachGrid");
  const empty = document.querySelector("#dataCoachEmpty");
  const count = document.querySelector("#dataCoachCount");
  if (!grid || !empty || !count) return;
  const coaches = buildCoachCatalog(state.overview ?? {}).map((entry) => ({ ...entry, quality: getCatalogQuality("coaches", entry) }));
  const query = normalize(state.dataCenter.coachQuery);
  const filtered = coaches.filter((entry) => {
    const blob = normalize([
      ...(entry.name && typeof entry.name === "object" ? Object.values(entry.name) : [entry.name]),
      entry.local_name,
      entry.nationality,
      entry.nationality ? formatCountryName(entry.nationality) : "",
      COUNTRY_LABELS.zh[entry.nationality],
      COUNTRY_LABELS.en[entry.nationality],
      ...entry.roles,
      ...entry.organizations
    ].join(" "));
    return (!query || blob.includes(query)) &&
      (state.dataCenter.coachCategory === "all" || entry.categories.includes(state.dataCenter.coachCategory)) &&
      (state.dataCenter.coachCountry === "all" || entry.nationality === state.dataCenter.coachCountry) &&
      (state.dataCenter.coachStatus === "all" || entry.quality.status === state.dataCenter.coachStatus);
  });
  count.textContent = t("dataCenter.results", { count: filtered.length, total: coaches.length });
  grid.innerHTML = filtered.map(renderCoachDirectoryCard).join("");
  empty.textContent = t(state.dataCenter.overviewError ? "dataCenter.coaches.loadError" : "dataCenter.coaches.empty");
  empty.hidden = filtered.length > 0;
}

function renderCoachDirectoryCard(entry) {
  const tier = entry.quality.source_tier ?? "unclassified";
  const auditedRecords = entry.records.filter(({ record }) => record !== null);
  const auditTotal = entry.record_audit_counts.complete + entry.record_audit_counts.pending;
  const recordSummary = auditedRecords.map(({ team, record }) => t("dataCenter.card.coachRecord", {
    team,
    matches: record.matches,
    wins: record.wins,
    draws: record.draws,
    losses: record.losses
  })).join(" · ");
  const displayName = entry.local_name && entry.local_name !== localizeText(entry.name)
    ? `${entry.local_name} / ${localizeText(entry.name)}`
    : localizeText(entry.name);
  return `
    <article class="system-card data-directory-card">
      <div class="chip-row">
        ${entry.categories.map((category) => `<span class="chip">${escapeHtml(getLabel(DATA_COACH_CATEGORY_LABELS, category, category))}</span>`).join("")}
        <span class="chip quality-chip quality-${escapeHtml(entry.quality.status)}">${escapeHtml(getLabel(DATA_QUALITY_STATUS_LABELS, entry.quality.status, entry.quality.status))}</span>
      </div>
      <h3>${escapeHtml(displayName)}</h3>
      <p class="small-note">${renderCountryLabel(entry.nationality)}</p>
      <p>${escapeHtml(entry.roles.join(" / ") || t("common.pending"))}</p>
      <p class="small-note">${escapeHtml(entry.organizations.join(" · ") || t("common.pending"))}</p>
      ${recordSummary ? `<p class="small-note">${escapeHtml(recordSummary)}</p>` : ""}
      ${auditTotal > 0 ? `<p class="small-note">${escapeHtml(t("dataCenter.card.recordAudit", { complete: entry.record_audit_counts.complete, total: auditTotal }))}</p>` : ""}
      <p class="small-note">${escapeHtml(t("dataCenter.card.sources", { count: entry.sources.length, tier: getLabel(DATA_SOURCE_TIER_LABELS, tier, tier) }))}</p>
      <p class="small-note">${escapeHtml(t("dataCenter.card.checked", { date: entry.quality.checked_at ? formatDate(entry.quality.checked_at) : t("common.pending") }))}</p>
      ${entry.quality.missing_fields.length > 0 ? `<p class="data-missing-note">${escapeHtml(t("dataCenter.card.missing", { fields: entry.quality.missing_fields.map(humanizeTag).join(" / ") }))}</p>` : ""}
      ${entry.sources[0] ? `<a class="inline-link" href="${escapeHtml(entry.sources[0].url)}" target="_blank" rel="noreferrer">${escapeHtml(t("dataCenter.card.open"))}</a>` : ""}
    </article>
  `;
}

function initializeTournamentFilters() {
  const params = new URLSearchParams(window.location.search);
  const requestedLevel = params.get("level");
  if (requestedLevel) {
    state.tournamentFilters.level = requestedLevel;
  }

  const container = document.querySelector("#tournamentLevelTabs");
  container?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-level]");
    if (!button) {
      return;
    }
    state.tournamentFilters.level = button.dataset.level;
    renderTournamentsPage();
  });
}

function renderTournamentLevelTabs() {
  const container = document.querySelector("#tournamentLevelTabs");
  const levels = [
    { value: "all", label: t("tournaments.tabs.all") },
    { value: "senior", label: formatLevelTag("senior") },
    { value: "u23", label: "U23" },
    { value: "u20", label: "U20" },
    { value: "u17", label: "U17" },
    { value: "senior-world-cup", label: formatLevelTag("senior-world-cup") },
    { value: "u20-world-cup", label: formatLevelTag("u20-world-cup") },
    { value: "u17-world-cup", label: formatLevelTag("u17-world-cup") }
  ];

  container.innerHTML = levels
    .map(
      (item) => `
        <button class="tab-button ${item.value === state.tournamentFilters.level ? "is-active" : ""}" data-level="${item.value}" type="button">
          ${escapeHtml(item.label)}
        </button>
      `
    )
    .join("");
}

function getFilteredTournaments() {
  return state.overview.tournament_archive
    .filter((tournament) => {
      if (state.tournamentFilters.level === "all") {
        return true;
      }
      return tournament.level === state.tournamentFilters.level;
    })
    .sort((left, right) =>
      Number(right.edition_label ?? 0) - Number(left.edition_label ?? 0) ||
      getTournamentDisplayName(left.id).localeCompare(getTournamentDisplayName(right.id), getSortLocale())
    );
}

function getFilteredFocusTournaments() {
  const archiveLevelById = new Map(
    state.overview.tournament_archive.map((tournament) => [tournament.id, tournament.level])
  );

  return state.overview.tournaments.filter((tournament) => {
    const archiveLevel = archiveLevelById.get(tournament.id);
    if (!archiveLevel) {
      return false;
    }

    if (state.tournamentFilters.level === "all") {
      return true;
    }

    return archiveLevel === state.tournamentFilters.level;
  });
}

function renderTournamentsPage() {
  const focusGrid = document.querySelector("#focusTournamentGrid");
  const archiveGrid = document.querySelector("#tournamentArchiveGrid");
  const meta = document.querySelector("#tournamentArchiveMeta");
  const emptyState = document.querySelector("#tournamentArchiveEmptyState");

  renderTournamentLevelTabs();
  replaceQueryParams({
    level: state.tournamentFilters.level
  });
  const focusTournaments = getFilteredFocusTournaments();
  focusGrid.innerHTML =
    focusTournaments.length > 0
      ? focusTournaments.map(renderFocusTournamentCard).join("")
      : `<div class="empty-inline">${escapeHtml(t("tournaments.empty"))}</div>`;

  const tournaments = getFilteredTournaments();
  meta.textContent = t("tournaments.meta.count", { count: tournaments.length });
  archiveGrid.innerHTML = tournaments.map(renderArchiveTournamentCard).join("");
  emptyState.hidden = tournaments.length > 0;
}

function renderArchiveTournamentCard(tournament) {
  const titleResult = getTournamentResultSummary(tournament);
  const displayMatches = getDisplayChinaMatches(tournament.china_matches);
  const matches =
    displayMatches.length > 0
      ? displayMatches
          .map(
            (match) => `
              <article class="archive-match">
                <strong>${escapeHtml(localizeText(match.stage))} · ${formatDate(match.date)}</strong>
                ${renderTournamentMatchContent(match, { includeSubstitutes: true })}
              </article>
            `
          )
          .join("")
      : `<p class="small-note">${escapeHtml(t("tournaments.archive.noChinaMatches"))}</p>`;
  const participantCount = tournament.participants?.teams?.length ?? 0;
  const drawLabel = tournament.final_draw?.status === "complete"
    ? t("tournaments.archive.drawComplete")
    : tournament.final_draw?.status === "cancelled"
      ? t("tournaments.archive.drawCancelled")
      : t("tournaments.archive.drawPending");
  const fieldSummary = tournament.participants
    ? `<p class="small-note">${escapeHtml(t("tournaments.archive.fieldSummary", { count: participantCount, draw: drawLabel }))}</p>`
    : "";

  return `
    <article class="archive-card">
      <div class="section-head compact-head">
        <div>
          <p class="eyebrow">${escapeHtml(tournament.confederation)}</p>
          <h3><a class="inline-link" href="${buildTournamentDetailUrl(tournament.id)}">${escapeHtml(getTournamentDisplayName(tournament.id))}</a></h3>
        </div>
        <div class="chip-row">
          <span class="chip">${formatLevelTag(tournament.level)}</span>
          <span class="chip">${formatStatus(tournament.status)}</span>
        </div>
      </div>
      <p>${formatRange(tournament.date_range)} · ${renderCountryLabel(tournament.host)}</p>
      <p>${escapeHtml(titleResult)}</p>
      ${fieldSummary}
      <p class="small-note">${escapeHtml(t("tournaments.archive.chinaSummary", { summary: localizeText(tournament.china_summary) }))}</p>
      <p class="small-note">${escapeHtml(t("tournaments.archive.chinaStage", { stage: formatChinaStatus(tournament.china_status) }))}</p>
      <div class="archive-match-list">${matches}</div>
      <div class="pill-row">${renderLinkPills(tournament.source_links)}</div>
      <a class="primary-link primary-link-inline" href="${buildTournamentDetailUrl(tournament.id)}">${escapeHtml(t("tournaments.card.open"))}</a>
    </article>
  `;
}

function initializeYouthLeagueFilters() {
  const params = new URLSearchParams(window.location.search);
  for (const key of ["season", "country", "status"]) {
    if (params.get(key)) {
      state.youthLeagueFilters[key] = params.get(key);
    }
  }

  document.querySelector("#youthLeagueFilters")?.addEventListener("change", (event) => {
    const control = event.target.closest("[data-youth-filter]");
    if (!control) {
      return;
    }
    state.youthLeagueFilters[control.dataset.youthFilter] = control.value;
    renderYouthLeaguePlayers();
  });
}

function getYouthLeagueData() {
  return state.overview?.uefa_youth_league ?? null;
}

function renderYouthLeagueHero(topic) {
  const entrantTotal = topic.seasons.reduce((total, season) => total + season.entrant_count, 0);
  const node = document.querySelector("#youthLeagueHeroStats");
  node.innerHTML = `
    <p class="eyebrow">${escapeHtml(yt("currentRules"))}</p>
    <div class="youth-hero-metrics">
      <div><strong>${topic.seasons.length}</strong><span>${escapeHtml(yt("seasonCount"))}</span></div>
      <div><strong>${entrantTotal}</strong><span>${escapeHtml(yt("entrantTotal"))}</span></div>
      <div><strong>${topic.cjk_players.length}</strong><span>${escapeHtml(yt("cjkCount"))}</span></div>
    </div>
  `;
}

function renderYouthLeagueQualification(topic) {
  const node = document.querySelector("#youthLeagueQualification");
  const qualification = topic.qualification;
  const rules = topic.player_eligibility.rules;
  node.innerHTML = `
    <div class="youth-rule-paths">
      ${qualification.paths
        .map(
          (path) => `
            <article class="youth-rule-card">
              <h3>${escapeHtml(localizeText(path.title))}</h3>
              <p>${escapeHtml(localizeText(path.description))}</p>
            </article>
          `
        )
        .join("")}
    </div>
    <article class="youth-rule-note">
      <strong>${escapeHtml(yt("routeNote"))}</strong>
      <p>${escapeHtml(localizeText(qualification.holder_rule))}</p>
      <p>${escapeHtml(localizeText(qualification.duplicate_rule))}</p>
    </article>
    <div class="section-head compact-head"><h3>${escapeHtml(yt("playerRules"))}</h3></div>
    <div class="youth-eligibility-grid">
      ${rules
        .map(
          (rule) => `
            <article class="youth-eligibility-card">
              <h4>${escapeHtml(localizeText(rule.title))}</h4>
              <p>${escapeHtml(localizeText(rule.description))}</p>
            </article>
          `
        )
        .join("")}
    </div>
    <article class="youth-methodology-note">
      <strong>${escapeHtml(yt("methodology"))}</strong>
      <p>${escapeHtml(yt("methodologyText"))}</p>
    </article>
  `;
}

function renderYouthLeagueBoundaryWatch(topic) {
  const section = document.querySelector("#youthLeagueWatchSection");
  const node = document.querySelector("#youthLeagueBoundaryWatch");
  const watches = topic.boundary_watch ?? [];
  section.hidden = watches.length === 0;
  if (watches.length === 0) {
    node.innerHTML = "";
    return;
  }
  node.innerHTML = watches
    .map((watch) => {
      const displayName = state.language === "en" ? watch.names.en : watch.names.zh;
      const nameMarkup = watch.player_id
        ? `<a class="inline-link" href="${buildPlayerDetailUrl(watch.player_id)}">${escapeHtml(displayName)}</a>`
        : `<strong>${escapeHtml(displayName)}</strong>`;
      return `
        <article class="youth-rule-card youth-watch-card">
          <div class="section-head compact-head">
            <h3>${nameMarkup} · ${escapeHtml(watch.club)} · ${escapeHtml(watch.season_id.replace("-", "/"))}</h3>
            <span class="chip">${escapeHtml(watch.status === "provisional" ? yt("provisional") : watch.status)}</span>
          </div>
          <p><strong>${escapeHtml(localizeText(watch.label))}</strong></p>
          <p>${escapeHtml(localizeText(watch.summary))}</p>
          <h4>${escapeHtml(yt("evidence"))}</h4>
          <ul>${(watch.evidence_points ?? []).map((point) => `<li>${escapeHtml(localizeText(point))}</li>`).join("")}</ul>
          <h4>${escapeHtml(yt("nextCheck"))}</h4>
          <p>${escapeHtml(localizeText(watch.next_check))}</p>
        </article>
      `;
    })
    .join("");
}

function formatYouthRound(round) {
  return {
    "quarter-final": yt("quarterFinal"),
    "semi-final": yt("semiFinal"),
    final: yt("final")
  }[round] ?? round;
}

function renderYouthLeagueKnockout(season) {
  const grouped = ["quarter-final", "semi-final", "final"];
  return grouped
    .map((round) => {
      const matches = season.knockout.filter((match) => match.round === round);
      return `
        <div class="youth-knockout-round">
          <h4>${escapeHtml(formatYouthRound(round))}</h4>
          ${matches
            .map(
              (match) => `
                <div class="youth-score-row">
                  <time datetime="${escapeHtml(match.date)}">${escapeHtml(formatDate(match.date))}</time>
                  <span>${escapeHtml(formatClubName(match.home))}</span>
                  <strong>${escapeHtml(match.score)}${match.penalties ? ` <small>${escapeHtml(yt("penalties", { score: match.penalties }))}</small>` : ""}</strong>
                  <span>${escapeHtml(formatClubName(match.away))}</span>
                </div>
              `
            )
            .join("")}
        </div>
      `;
    })
    .join("");
}

function renderYouthLeagueSeasonCard(season) {
  const teams = Object.values(season.teams_by_path).flat();
  const scorerText = season.top_scorers
    .map((scorer) => `${scorer.name} (${formatClubName(scorer.club)}, ${scorer.goals})`)
    .join(" · ");
  const eraLabel = season.format.era === "old" ? yt("oldFormat") : yt("newFormat");
  return `
    <article class="youth-season-card">
      <div class="section-head compact-head">
        <div><p class="eyebrow">${escapeHtml(eraLabel)}</p><h3>${escapeHtml(season.label)}</h3></div>
        <span class="chip">${escapeHtml(yt("entrants", { count: season.entrant_count }))}</span>
      </div>
      <p>${escapeHtml(localizeText(season.format.description))}</p>
      <dl class="youth-season-summary">
        <div><dt>${escapeHtml(yt("champion"))}</dt><dd>${escapeHtml(formatClubName(season.champion))}</dd></div>
        <div><dt>${escapeHtml(yt("runnerUp"))}</dt><dd>${escapeHtml(formatClubName(season.runner_up))}</dd></div>
        <div><dt>${escapeHtml(yt("semiFinalists"))}</dt><dd>${escapeHtml(season.semi_finalists.map(formatClubName).join(" · "))}</dd></div>
        <div><dt>${escapeHtml(yt("topScorers"))}</dt><dd>${escapeHtml(scorerText)}</dd></div>
      </dl>
      <div class="youth-knockout"><h4>${escapeHtml(yt("knockout"))}</h4>${renderYouthLeagueKnockout(season)}</div>
      <details class="youth-team-details">
        <summary>${escapeHtml(yt("teams", { count: teams.length }))}</summary>
        <div class="youth-team-columns">
          <div><h4>${escapeHtml(yt("championsLeaguePath"))}</h4><p>${season.teams_by_path.champions_league.map(formatClubName).map(escapeHtml).join(" · ")}</p></div>
          <div><h4>${escapeHtml(yt("domesticPath"))}</h4><p>${season.teams_by_path.domestic_champions.map(formatClubName).map(escapeHtml).join(" · ")}</p></div>
        </div>
      </details>
    </article>
  `;
}

function getYouthCountryLabel(code) {
  return { CHN: yt("china"), JPN: yt("japan"), KOR: yt("korea") }[code] ?? code;
}

function renderYouthLeagueFilterSelect(key, label, options) {
  const selected = state.youthLeagueFilters[key];
  return `
    <label><span>${escapeHtml(label)}</span>
      <select data-youth-filter="${escapeHtml(key)}">
        ${options.map((option) => `<option value="${escapeHtml(option.value)}"${option.value === selected ? " selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
      </select>
    </label>
  `;
}

function getFilteredYouthLeaguePlayers(topic) {
  return topic.cjk_players.filter((player) => {
    const filters = state.youthLeagueFilters;
    return (filters.season === "all" || player.season_id === filters.season) &&
      (filters.country === "all" || player.country_code === filters.country) &&
      (filters.status === "all" || player.status === filters.status);
  });
}

function renderYouthLeaguePlayers() {
  const topic = getYouthLeagueData();
  const filters = document.querySelector("#youthLeagueFilters");
  const seasons = topic.seasons.map((season) => ({ value: season.id, label: season.label }));
  filters.innerHTML = [
    renderYouthLeagueFilterSelect("season", yt("filtersSeason"), [{ value: "all", label: yt("all") }, ...seasons]),
    renderYouthLeagueFilterSelect("country", yt("filtersCountry"), [
      { value: "all", label: yt("all") }, { value: "CHN", label: yt("china") }, { value: "JPN", label: yt("japan") }, { value: "KOR", label: yt("korea") }
    ]),
    renderYouthLeagueFilterSelect("status", yt("filtersStatus"), [
      { value: "all", label: yt("all") }, { value: "appeared", label: yt("appeared") }, { value: "registered-only", label: yt("registeredOnly") }
    ])
  ].join("");

  replaceQueryParams(state.youthLeagueFilters);
  const players = getFilteredYouthLeaguePlayers(topic);
  document.querySelector("#youthLeagueCjkMeta").textContent = yt("resultCount", { count: players.length, total: topic.cjk_players.length });
  document.querySelector("#youthLeaguePlayerHead").innerHTML = `<tr><th>${escapeHtml(yt("player"))}</th><th>${escapeHtml(yt("filtersSeason"))}</th><th>${escapeHtml(yt("uefaNationality"))}</th><th>${escapeHtml(yt("club"))}</th><th>${escapeHtml(yt("status"))}</th><th>${escapeHtml(yt("apps"))}</th><th>${escapeHtml(yt("starts"))}</th><th>${escapeHtml(yt("minutes"))}</th><th>${escapeHtml(yt("goals"))}</th><th>${escapeHtml(yt("assists"))}</th></tr>`;
  document.querySelector("#youthLeaguePlayerBody").innerHTML = players
    .map((player) => {
      const displayName = state.language === "en" ? player.names.en : player.names.zh;
      const nameMarkup = player.player_id
        ? `<a class="inline-link" href="${buildPlayerDetailUrl(player.player_id)}">${escapeHtml(displayName)}</a>`
        : `<strong>${escapeHtml(displayName)}</strong>`;
      const nativeName = player.names.native && player.names.native !== displayName ? `<small>${escapeHtml(player.names.native)}</small>` : "";
      return `<tr><td>${nameMarkup}${nativeName}</td><td>${escapeHtml(topic.seasons.find((season) => season.id === player.season_id)?.label ?? player.season_id)}</td><td>${escapeHtml(getYouthCountryLabel(player.country_code))}</td><td>${escapeHtml(formatClubName(player.club))}</td><td><span class="chip">${escapeHtml(player.status === "appeared" ? yt("appeared") : yt("registeredOnly"))}</span></td><td>${player.appearances}</td><td>${player.starts}</td><td>${player.minutes}</td><td>${player.goals}</td><td>${player.assists}</td></tr>`;
    })
    .join("");
  const empty = document.querySelector("#youthLeaguePlayerEmpty");
  empty.textContent = yt("noPlayers");
  empty.hidden = players.length > 0;
  document.querySelector(".youth-player-table-shell").hidden = players.length === 0;
}

function renderYouthLeagueSpotlights(topic) {
  const container = document.querySelector("#youthLeagueSpotlights");
  container.innerHTML = topic.seasons
    .map((season) => {
      const players = topic.other_player_spotlights.filter((player) => player.season_id === season.id);
      return `
        <article class="youth-spotlight-season">
          <h3>${escapeHtml(yt("spotlightSeason", { season: season.label }))}</h3>
          <div>${players.map((player) => `<p><strong>${escapeHtml(player.name)}</strong><span>${escapeHtml(formatClubName(player.club))}</span><small>${escapeHtml(localizeText(player.reason))}</small></p>`).join("")}</div>
        </article>
      `;
    })
    .join("");
}

function renderYouthLeagueSources(topic) {
  document.querySelector("#youthLeagueSources").innerHTML = `
    <p class="section-note">${escapeHtml(yt("sourceNote"))}</p>
    <div class="source-link-grid">
      ${topic.sources.map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer"><span>${escapeHtml(source.label)}</span><strong>↗</strong></a>`).join("")}
    </div>
  `;
}

function renderYouthLeaguePage() {
  const topic = getYouthLeagueData();
  if (!topic) {
    throw new Error("UEFA Youth League data is unavailable.");
  }
  renderYouthLeagueHero(topic);
  renderYouthLeagueQualification(topic);
  renderYouthLeagueBoundaryWatch(topic);
  document.querySelector("#youthLeagueSeasonCards").innerHTML = topic.seasons.map(renderYouthLeagueSeasonCard).join("");
  renderYouthLeaguePlayers();
  renderYouthLeagueSpotlights(topic);
  renderYouthLeagueSources(topic);
}

function initializeOverseasFilters() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("country")) {
    state.overseasFilters.country = params.get("country");
  }
  if (params.get("bucket")) {
    state.overseasFilters.bucket = params.get("bucket");
  }
  if (params.get("level")) {
    state.overseasFilters.teamLevel = params.get("level");
  }
  if (params.get("year")) {
    state.overseasFilters.year = params.get("year");
  }

  const countryOptions = getOverseasCountryMap().map((item) => ({
    value: item.country,
    label: formatCountryName(item.country)
  }));
  const bucketOptions = state.overview.overseas_history.bucket_definition.map((bucket) => ({
    value: bucket,
    label: formatBucket(bucket)
  }));
  const teamLevelOptions = OVERSEAS_TEAM_LEVEL_ORDER.map((teamLevel) => ({
    value: teamLevel,
    label: formatOverseasTeamLevel(teamLevel)
  }));
  const yearOptions = getHistoricalYearOptions();
  state.overseasFilters.country = normalizeFilterValue(state.overseasFilters.country, countryOptions);
  state.overseasFilters.bucket = normalizeFilterValue(state.overseasFilters.bucket, bucketOptions);
  state.overseasFilters.teamLevel = normalizeFilterValue(
    state.overseasFilters.teamLevel,
    teamLevelOptions
  );
  state.overseasFilters.year = normalizeFilterValue(state.overseasFilters.year, yearOptions);

  buildOptions(
    document.querySelector("#overseasCountryFilter"),
    countryOptions,
    state.overseasFilters.country,
    t("overseas.filters.allCountry")
  );
  buildOptions(
    document.querySelector("#overseasBucketFilter"),
    bucketOptions,
    state.overseasFilters.bucket,
    t("overseas.filters.allBucket")
  );
  buildOptions(
    document.querySelector("#overseasTeamLevelFilter"),
    teamLevelOptions,
    state.overseasFilters.teamLevel,
    t("overseas.filters.allTeamLevel")
  );
  buildOptions(
    document.querySelector("#overseasYearFilter"),
    yearOptions,
    state.overseasFilters.year,
    t("overseas.filters.allYear")
  );
  document.querySelector("#overseasCountryFilter")?.addEventListener("change", (event) => {
    state.overseasFilters.country = event.target.value;
    renderOverseasPage();
  });
  document.querySelector("#overseasBucketFilter")?.addEventListener("change", (event) => {
    state.overseasFilters.bucket = event.target.value;
    renderOverseasPage();
  });
  document.querySelector("#overseasTeamLevelFilter")?.addEventListener("change", (event) => {
    state.overseasFilters.teamLevel = event.target.value;
    renderOverseasPage();
  });
  document.querySelector("#overseasYearFilter")?.addEventListener("change", (event) => {
    state.overseasFilters.year = event.target.value;
    renderOverseasPage();
  });
  document.querySelector("#overseasResetButton")?.addEventListener("click", () => {
    state.overseasFilters.country = "all";
    state.overseasFilters.bucket = "all";
    state.overseasFilters.teamLevel = "all";
    state.overseasFilters.year = "all";
    renderOverseasPage();
  });
}

function getFilteredCurrentOverseasItems(items = getCurrentOverseasItems()) {
  return items.filter((item) => {
    const matchesCountry =
      state.overseasFilters.country === "all" || item.country === state.overseasFilters.country;
    const matchesBucket =
      state.overseasFilters.bucket === "all" || item.overseasBucket === state.overseasFilters.bucket;
    const matchesTeamLevel =
      state.overseasFilters.teamLevel === "all" ||
      item.overseasTeamLevel === state.overseasFilters.teamLevel;
    return matchesCountry && matchesBucket && matchesTeamLevel;
  });
}

function isHistoricalYearMode() {
  return state.overseasFilters.year !== "all";
}

function getFilteredHistoricalRecords() {
  const currentlyAbroad = getCurrentlyAbroadIdentitySet();
  return flattenHistoricalOverseasRecords().filter((record) => {
    const matchesCountry =
      state.overseasFilters.country === "all" || record.country === state.overseasFilters.country;
    const matchesBucket =
      state.overseasFilters.bucket === "all" || record.bucket === state.overseasFilters.bucket;
    const matchesYear =
      state.overseasFilters.year === "all"
        ? !currentlyAbroad.has(getHistoricalRecordIdentity(record))
        : seasonIncludesYear(record, Number(state.overseasFilters.year));
    return matchesCountry && matchesBucket && matchesYear;
  });
}

function getVisibleOverseasSummaryItems() {
  if (!isHistoricalYearMode()) {
    return getFilteredCurrentOverseasItems();
  }

  return getFilteredHistoricalRecords().map(toCurrentHistoricalOverseasItem);
}

function getEuropeTopLeaguePlayerName(player) {
  const primary = state.language === "en" ? player.name?.en : player.name?.zh;
  return primary || player.name?.en || player.name?.native || player.id;
}

function formatEuropeTopLeagueCountry(value) {
  if (state.language === "en") {
    return value === "Korea Republic" ? "South Korea" : value;
  }
  return formatCountryName(value);
}

function formatEuropeTopLeaguePosition(value) {
  const labels = {
    GK: { zh: "门将", en: "Goalkeeper" },
    DEF: { zh: "后卫", en: "Defender" },
    MID: { zh: "中场", en: "Midfielder" },
    FWD: { zh: "前锋", en: "Forward" }
  };
  return labels[value]?.[state.language] ?? value;
}

function renderEuropeTopLeaguePlayerName(player) {
  const primary = getEuropeTopLeaguePlayerName(player);
  const secondaryNames = state.language === "en"
    ? [player.name?.native, player.name?.zh]
    : [player.name?.native, player.name?.en];
  const secondary = [...new Set(secondaryNames.filter((name) => name && name !== primary))].join(" · ");
  return `
    <div class="table-player">
      ${renderPlayerAvatar(`europe:${player.id}`, primary)}
      <div>
        <strong>${escapeHtml(primary)}</strong>
        ${secondary ? `<div class="small-note">${escapeHtml(secondary)}</div>` : ""}
      </div>
    </div>
  `;
}

function renderEuropeTopLeaguesSnapshot() {
  const snapshot = state.overview?.europe_top_leagues_japan_korea;
  const section = document.querySelector("#europeTopLeaguesSection");
  if (!section) {
    return;
  }

  section.hidden = !snapshot;
  if (!snapshot) {
    return;
  }

  const players = snapshot.players ?? [];
  const leagues = [...(snapshot.coefficient_ranking?.leagues ?? [])].sort(
    (left, right) => left.rank - right.rank
  );
  const japanCount = players.filter((player) => player.country === "Japan").length;
  const koreaCount = players.filter((player) => player.country === "Korea Republic").length;
  const bigFiveLeagues = new Set(leagues.filter((league) => league.rank <= 5).map((league) => league.league));
  const bigFiveCount = players.filter((player) => bigFiveLeagues.has(player.league)).length;
  const valuedPlayers = players
    .filter((player) => Number.isFinite(player.market_value?.eur))
    .sort((left, right) => {
      const valueDifference = right.market_value.eur - left.market_value.eur;
      if (valueDifference !== 0) return valueDifference;
      return getEuropeTopLeaguePlayerName(left).localeCompare(
        getEuropeTopLeaguePlayerName(right),
        getSortLocale()
      );
    });

  const meta = document.querySelector("#europeTopLeaguesMeta");
  const scope = document.querySelector("#europeTopLeaguesScope");
  const stats = document.querySelector("#europeTopLeaguesStats");
  const coefficient = document.querySelector("#europeTopLeaguesCoefficient");
  const rosterMeta = document.querySelector("#europeTopLeaguesRosterMeta");
  const rosters = document.querySelector("#europeTopLeaguesRosters");
  const valueMeta = document.querySelector("#europeTopLeaguesValueMeta");
  const valueNote = document.querySelector("#europeTopLeaguesValueNote");
  const valueRanking = document.querySelector("#europeTopLeaguesValueRanking");
  const sources = document.querySelector("#europeTopLeaguesSources");

  meta.textContent = t("overseas.europeTop.meta", { season: snapshot.season, date: formatDate(snapshot.checked_at) });
  scope.innerHTML = `
    <strong>${escapeHtml(t("overseas.europeTop.rosterTitle"))}：</strong>${escapeHtml(localizeText(snapshot.scope_note))}
    <br>
    <strong>${escapeHtml(t("overseas.europeTop.coefficient"))}：</strong>${escapeHtml(`${snapshot.coefficient_ranking.period} · UEFA ${snapshot.coefficient_ranking.edition}`)}
    <br>${escapeHtml(t("overseas.scope.snapshot"))}
    <a href="./overseas.html#overseasCountScope">${escapeHtml(t("overseas.scope.link"))}</a>
  `;
  stats.innerHTML = [
    [t("overseas.europeTop.total"), players.length],
    [t("overseas.europeTop.japan"), japanCount],
    [t("overseas.europeTop.korea"), koreaCount],
    [t("overseas.europeTop.bigFive"), bigFiveCount]
  ]
    .map(
      ([label, value]) => `
        <article class="stat-card">
          <p class="stat-label">${escapeHtml(label)}</p>
          <p class="stat-value">${value}</p>
        </article>
      `
    )
    .join("");

  sources.innerHTML = `
    <strong class="small-note">${escapeHtml(t("overseas.europeTop.sources"))}</strong>
    ${renderLinkPills(snapshot.sources ?? [])}
  `;
  if (!rosters) return;

  coefficient.innerHTML = leagues
    .map((league) => {
      const leaguePlayers = players.filter((player) => player.league === league.league);
      const leagueJapan = leaguePlayers.filter((player) => player.country === "Japan").length;
      const leagueKorea = leaguePlayers.length - leagueJapan;
      return `
        <article class="europe-league-card">
          <div class="europe-league-rank">#${league.rank}</div>
          <div>
            <h3>${escapeHtml(league.league)}</h3>
            <p class="small-note">${renderCountryLabel(league.association, formatEuropeTopLeagueCountry(league.association))}</p>
          </div>
          <div class="europe-league-numbers">
            <p><span>${escapeHtml(t("overseas.europeTop.coefficient"))}</span><strong>${league.coefficient.toFixed(3)}</strong></p>
            <p><span>${escapeHtml(t("overseas.europeTop.players"))}</span><strong>${leaguePlayers.length}</strong></p>
          </div>
          <p class="small-note">${escapeHtml(t("overseas.europeTop.breakdown", { japan: leagueJapan, korea: leagueKorea }))}</p>
        </article>
      `;
    })
    .join("");

  rosterMeta.textContent = t("overseas.europeTop.rosterMeta", { count: players.length });
  rosters.innerHTML = leagues
    .map((league) => {
      const leaguePlayers = players
        .filter((player) => player.league === league.league)
        .sort((left, right) => {
          if (left.country !== right.country) {
            return left.country === "Japan" ? -1 : 1;
          }
          const clubDifference = left.club.localeCompare(right.club, getSortLocale());
          return clubDifference || getEuropeTopLeaguePlayerName(left).localeCompare(
            getEuropeTopLeaguePlayerName(right),
            getSortLocale()
          );
        });
      return `
        <details class="europe-roster-card" open>
          <summary>
            <span><strong>#${league.rank} · ${escapeHtml(league.league)}</strong></span>
            <span class="section-note">${escapeHtml(t("overseas.europeTop.breakdown", {
              japan: leaguePlayers.filter((player) => player.country === "Japan").length,
              korea: leaguePlayers.filter((player) => player.country === "Korea Republic").length
            }))}</span>
          </summary>
          <div class="table-shell">
            <table class="data-table europe-roster-table">
              <thead>
                <tr>
                  <th>${escapeHtml(t("overseas.europeTop.player"))}</th>
                  <th>${escapeHtml(t("overseas.europeTop.country"))}</th>
                  <th>${escapeHtml(t("overseas.europeTop.club"))}</th>
                  <th>${escapeHtml(t("overseas.europeTop.position"))}</th>
                  <th>${escapeHtml(t("overseas.europeTop.status"))}</th>
                  <th>${escapeHtml(t("overseas.europeTop.value"))}</th>
                </tr>
              </thead>
              <tbody>
                ${leaguePlayers
                  .map(
                    (player) => `
                      <tr>
                        <td>${renderEuropeTopLeaguePlayerName(player)}</td>
                        <td>${renderCountryLabel(player.country, formatEuropeTopLeagueCountry(player.country))}</td>
                        <td>${escapeHtml(player.club)}</td>
                        <td>${escapeHtml(formatEuropeTopLeaguePosition(player.position))}</td>
                        <td>${escapeHtml(t(player.loan ? "overseas.europeTop.loan" : "overseas.europeTop.registered"))}</td>
                        <td>${escapeHtml(player.market_value?.display ?? t("overseas.europeTop.valueMissing"))}</td>
                      </tr>
                    `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </details>
      `;
    })
    .join("");

  valueMeta.textContent = t("overseas.europeTop.valueMeta", {
    valued: valuedPlayers.length,
    total: players.length
  });
  valueNote.innerHTML = `<strong>Transfermarkt：</strong>${escapeHtml(localizeText(snapshot.market_value_methodology?.note))}`;
  let previousValue = null;
  let displayedRank = 0;
  valueRanking.innerHTML = `
    <table class="data-table europe-value-table">
      <thead>
        <tr>
          <th>${escapeHtml(t("overseas.europeTop.rank"))}</th>
          <th>${escapeHtml(t("overseas.europeTop.player"))}</th>
          <th>${escapeHtml(t("overseas.europeTop.country"))}</th>
          <th>${escapeHtml(t("overseas.europeTop.league"))}</th>
          <th>${escapeHtml(t("overseas.europeTop.club"))}</th>
          <th>${escapeHtml(t("overseas.europeTop.value"))}</th>
        </tr>
      </thead>
      <tbody>
        ${valuedPlayers
          .map((player, index) => {
            if (player.market_value.eur !== previousValue) {
              displayedRank = index + 1;
              previousValue = player.market_value.eur;
            }
            return `
              <tr>
                <td><strong>${displayedRank}</strong></td>
                <td>${renderEuropeTopLeaguePlayerName(player)}</td>
                <td>${renderCountryLabel(player.country, formatEuropeTopLeagueCountry(player.country))}</td>
                <td>${escapeHtml(player.league)}</td>
                <td>${escapeHtml(player.club)}</td>
                <td><strong>${escapeHtml(player.market_value.display)}</strong></td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    </table>
  `;
}

const BIG_FIVE_ROLE_ORDER = ["core", "starter", "rotation", "substitute", "fringe", "unrated"];
const BIG_FIVE_COUNTRY_ORDER = ["China PR", "Japan", "Korea Republic"];

function gradeBigFiveSquadRole(record) {
  const minutes = record?.league_minutes;
  const available = record?.matches_available;
  if (
    record?.minutes_basis === "missing" ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(available) ||
    available <= 0
  ) {
    return "unrated";
  }
  if (minutes <= 0) {
    return "fringe";
  }
  const share = minutes / (available * 90);
  if (share >= 0.75) return "core";
  if (share >= 0.5) return "starter";
  if (share >= 0.25) return "rotation";
  return "substitute";
}

function formatBigFiveShare(record) {
  if (!Number.isFinite(record.league_minutes) || !Number.isFinite(record.matches_available) || record.matches_available <= 0) {
    return "";
  }
  const percent = Math.round((record.league_minutes / (record.matches_available * 90)) * 1000) / 10;
  return `${percent}%`;
}

function getBigFiveCjkPayload() {
  return state.overview?.big_five_cjk_squad_roles ?? null;
}

function getBigFiveCjkPlayers() {
  const payload = getBigFiveCjkPayload();
  const roster = new Map(
    (state.overview?.europe_top_leagues_japan_korea?.players ?? []).map((player) => [player.id, player])
  );
  return (payload?.players ?? []).map((record) => {
    const rosterPlayer = roster.get(record.id);
    const merged = {
      ...record,
      country: record.country ?? rosterPlayer?.country,
      name: record.name ?? rosterPlayer?.name,
      position: record.position ?? rosterPlayer?.position,
      club: record.club ?? rosterPlayer?.club,
      league: record.league ?? rosterPlayer?.league,
      loan: Boolean(record.loan ?? rosterPlayer?.loan),
      marketValue: rosterPlayer?.market_value ?? record.market_value ?? null
    };
    return { ...merged, role: gradeBigFiveSquadRole(merged) };
  });
}

function initializeBigFivePage() {
  const u19Section = document.querySelector("#bigFiveU19");
  if (u19Section && !u19Section.dataset.bound) {
    u19Section.dataset.bound = "true";
    u19Section.addEventListener("click", (event) => {
      const button = event.target.closest("[data-u19-league], [data-u19-year]");
      if (!button || !u19Section.contains(button)) return;
      if (button.dataset.u19League) state.bigFiveU19League = button.dataset.u19League;
      if (button.dataset.u19Year) state.bigFiveU19Year = button.dataset.u19Year;
      renderBigFiveU19();
    });
  }
  const payload = getBigFiveCjkPayload();
  const requested = new URLSearchParams(window.location.search).get("league");
  const known = new Set((payload?.leagues ?? []).map((league) => league.id));
  state.bigFiveLeague = known.has(requested) ? requested : "all";
  const board = document.querySelector("#bigFiveBoard");
  if (board && !board.dataset.bound) {
    board.dataset.bound = "true";
    board.addEventListener("click", (event) => {
      const button = event.target.closest("[data-league]");
      if (!button || !board.contains(button)) return;
      state.bigFiveLeague = button.dataset.league;
      replaceQueryParams({ league: state.bigFiveLeague });
      renderBigFivePage();
    });
  }
}

function renderBigFivePlayerCard(player) {
  const share = formatBigFiveShare(player);
  const minuteLine = Number.isFinite(player.league_minutes) && Number.isFinite(player.matches_available)
    ? t("bigFive.card.minutes", { minutes: player.league_minutes, matches: player.matches_available })
    : t("bigFive.card.unrated");
  const note = localizeText(player.note);
  return `
    <article class="big-five-player">
      <div class="big-five-player-head">
        <div>${renderEuropeTopLeaguePlayerName(player)}</div>
        <span class="chip big-five-role big-five-role-${player.role}">${escapeHtml(t(`bigFive.summary.${player.role}`))}</span>
      </div>
      <p class="small-note">${escapeHtml(player.club ?? "")}${player.loan ? ` · ${escapeHtml(t("bigFive.card.loan"))}` : ""} · ${escapeHtml(formatEuropeTopLeaguePosition(player.position))}</p>
      <p class="big-five-minutes">${escapeHtml(minuteLine)}${share ? ` · ${escapeHtml(t("bigFive.card.share", { share }))}` : ""}</p>
      <p class="small-note">${escapeHtml(player.league)} · ${escapeHtml(t("bigFive.card.asOf", { date: formatDate(player.as_of) }))}${player.minutes_basis === "inferred-zero" ? ` · ${escapeHtml(t("bigFive.card.inferred"))}` : ""}</p>
      ${note ? `<p class="small-note">${escapeHtml(note)}</p>` : ""}
    </article>
  `;
}

function renderBigFivePage() {
  renderBigFiveU19();
  const payload = getBigFiveCjkPayload();
  const hero = document.querySelector("#bigFiveHeroStats");
  if (!payload || !hero) {
    return;
  }

  const players = getBigFiveCjkPlayers();
  const leagues = payload.leagues ?? [];
  const selectedLeague = leagues.find((league) => league.id === state.bigFiveLeague) ?? null;
  const visible = selectedLeague
    ? players.filter((player) => player.league === selectedLeague.league)
    : players;
  const switcher = document.querySelector("#bigFiveLeagueSwitch");
  const scope = document.querySelector("#bigFiveScope");
  const summary = document.querySelector("#bigFiveSummary");
  const matrix = document.querySelector("#bigFiveMatrix");
  const columns = document.querySelector("#bigFiveColumns");
  const method = document.querySelector("#bigFiveMethod");
  const sources = document.querySelector("#bigFiveSources");
  const boardMeta = document.querySelector("#bigFiveBoardMeta");

  hero.innerHTML = `
    <p class="eyebrow">${escapeHtml(t("bigFive.meta.eyebrow"))}</p>
    <h2>${escapeHtml(t("bigFive.meta.coverage", { count: players.length }))}</h2>
    <p class="small-note">${escapeHtml(t("bigFive.meta.checked", { date: formatDate(payload.checked_at) }))}</p>
  `;
  if (switcher) {
    switcher.setAttribute("aria-label", t("bigFive.switch.aria"));
    switcher.innerHTML = [
      { id: "all", label: t("bigFive.board.all") },
      ...leagues.map((league) => ({ id: league.id, label: localizeText(league.label) }))
    ]
      .map(
        (league) => `
          <button type="button" data-league="${escapeHtml(league.id)}" class="${state.bigFiveLeague === league.id ? "is-active" : ""}" aria-pressed="${state.bigFiveLeague === league.id}">
            ${escapeHtml(league.label)}
          </button>
        `
      )
      .join("");
  }
  if (scope) {
    scope.textContent = localizeText(payload.scope_note);
  }
  if (boardMeta) {
    boardMeta.textContent = t("bigFive.board.meta", { count: visible.length });
  }
  if (summary) {
    summary.innerHTML = ["players", ...BIG_FIVE_ROLE_ORDER]
      .map((role) => {
        const value = role === "players" ? visible.length : visible.filter((player) => player.role === role).length;
        return `
          <article class="stat-card">
            <p class="stat-label">${escapeHtml(t(`bigFive.summary.${role}`))}</p>
            <p class="stat-value">${value}</p>
          </article>
        `;
      })
      .join("");
  }
  if (matrix) {
    matrix.innerHTML = `
      <table class="data-table big-five-matrix">
        <thead>
          <tr>
            <th>${escapeHtml(t("bigFive.matrix.league"))}</th>
            ${BIG_FIVE_COUNTRY_ORDER.map((country) => `<th>${renderCountryLabel(country, formatEuropeTopLeagueCountry(country))}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${leagues
            .map((league) => {
              const leaguePlayers = players.filter((player) => player.league === league.league);
              return `
                <tr>
                  <td><button type="button" class="text-button" data-league="${escapeHtml(league.id)}">${escapeHtml(localizeText(league.label))}</button></td>
                  ${BIG_FIVE_COUNTRY_ORDER.map((country) => {
                    const group = leaguePlayers.filter((player) => player.country === country);
                    if (group.length === 0) {
                      return `<td class="small-note">${escapeHtml(t("bigFive.matrix.emptyCountry"))}</td>`;
                    }
                    const bits = BIG_FIVE_ROLE_ORDER
                      .map((role) => {
                        const count = group.filter((player) => player.role === role).length;
                        return count ? `${t(`bigFive.summary.${role}`)} ${count}` : "";
                      })
                      .filter(Boolean);
                    return `<td><strong>${group.length}</strong><div class="small-note">${escapeHtml(bits.join(" · "))}</div></td>`;
                  }).join("")}
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  }
  if (columns) {
    columns.innerHTML = BIG_FIVE_COUNTRY_ORDER.map((country) => {
      const group = visible
        .filter((player) => player.country === country)
        .sort((left, right) => {
          const roleGap = BIG_FIVE_ROLE_ORDER.indexOf(left.role) - BIG_FIVE_ROLE_ORDER.indexOf(right.role);
          if (roleGap !== 0) return roleGap;
          return (right.league_minutes ?? -1) - (left.league_minutes ?? -1);
        });
      return `
        <section class="big-five-country">
          <header>
            <h3>${renderCountryLabel(country, formatEuropeTopLeagueCountry(country))}</h3>
            <span class="section-note">${group.length}</span>
          </header>
          ${
            group.length
              ? group.map(renderBigFivePlayerCard).join("")
              : `<p class="empty-inline">${escapeHtml(t("bigFive.matrix.emptyCountry"))}</p>`
          }
        </section>
      `;
    }).join("");
  }
  if (method) {
    method.innerHTML = `
      <article class="stack-card"><p>${escapeHtml(localizeText(payload.methodology))}</p></article>
      <article class="stack-card">
        <h3>${escapeHtml(t("bigFive.method.scale"))}</h3>
        <div class="chip-row">
          ${["core", "starter", "rotation", "substitute", "fringe", "unrated"]
            .map((role) => `<span class="chip big-five-role big-five-role-${role}">${escapeHtml(t(`bigFive.method.${role}`))}</span>`)
            .join("")}
        </div>
      </article>
    `;
  }
  if (sources) {
    sources.innerHTML = renderLinkPills(payload.sources ?? []);
  }
}

const BIG_FIVE_U19_POSITIONS = { G: "GK", D: "DEF", M: "MID", F: "FWD" };

function renderBigFiveU19Tabs(items, active, attribute) {
  return items
    .map(
      (item) => `
        <button type="button" ${attribute}="${escapeHtml(item.id)}" class="${active === item.id ? "is-active" : ""}" aria-pressed="${active === item.id}">
          ${escapeHtml(item.label)}
        </button>
      `
    )
    .join("");
}

function renderBigFiveU19() {
  const section = document.querySelector("#bigFiveU19");
  const tableNode = document.querySelector("#bigFiveU19Table");
  if (!section || !tableNode) return;
  const payload = state.bigFiveU19;
  if (!payload) {
    tableNode.innerHTML = `<div class="empty-inline">${escapeHtml(t("bigFiveU19.unavailable"))}</div>`;
    return;
  }

  const leagues = payload.leagues ?? [];
  const leagueById = new Map(leagues.map((league) => [league.id, league]));
  const leagueName = (league) => (state.language === "en" ? league.name_en : league.name_zh);
  const years = Object.keys(payload.summary?.birth_years ?? {}).sort();
  if (!leagueById.has(state.bigFiveU19League)) state.bigFiveU19League = "all";
  if (!years.includes(state.bigFiveU19Year)) state.bigFiveU19Year = "all";

  const inLeague = payload.players.filter(
    (player) => state.bigFiveU19League === "all" || player.league_id === state.bigFiveU19League
  );
  const visible = inLeague.filter(
    (player) => state.bigFiveU19Year === "all" || String(player.birth_year) === state.bigFiveU19Year
  );
  const lastMatchDate = leagues.map((league) => league.last_match_date).filter(Boolean).sort().at(-1);
  const countPlayers = (rows) => new Set(rows.map((player) => player.espn_athlete_id)).size;

  document.querySelector("#bigFiveU19Meta").textContent = t("bigFiveU19.meta", {
    count: countPlayers(visible),
    date: formatDate(lastMatchDate ?? payload.checked_at)
  });
  document.querySelector("#bigFiveU19LeagueSwitch").innerHTML = renderBigFiveU19Tabs(
    [
      { id: "all", label: `${t("bigFiveU19.allLeagues")} ${countPlayers(payload.players)}` },
      ...leagues.map((league) => ({ id: league.id, label: `${leagueName(league)} ${league.u19_players}` }))
    ],
    state.bigFiveU19League,
    "data-u19-league"
  );
  document.querySelector("#bigFiveU19YearSwitch").innerHTML = renderBigFiveU19Tabs(
    [
      { id: "all", label: t("bigFiveU19.allYears") },
      ...years.map((year) => ({
        id: year,
        label: `${t("bigFiveU19.year", { year })} ${countPlayers(inLeague.filter((player) => String(player.birth_year) === year))}`
      }))
    ],
    state.bigFiveU19Year,
    "data-u19-year"
  );
  document.querySelector("#bigFiveU19Scope").textContent = t("bigFiveU19.scope", {
    season: payload.season,
    year: payload.cohort.min_birth_year,
    tm: payload.summary?.transfermarkt_birth_dates ?? 0
  });
  document.querySelector("#bigFiveU19Summary").innerHTML = [
    ["players", countPlayers(visible)],
    ["starters", countPlayers(visible.filter((player) => player.starts > 0))],
    ["minutes500", countPlayers(visible.filter((player) => player.minutes >= 500))],
    ["goals", visible.reduce((total, player) => total + player.goals, 0)]
  ]
    .map(
      ([key, value]) => `
        <article class="stat-card">
          <p class="stat-label">${escapeHtml(t(`bigFiveU19.summary.${key}`))}</p>
          <p class="stat-value">${value}</p>
        </article>
      `
    )
    .join("");

  if (visible.length === 0) {
    tableNode.innerHTML = `<div class="empty-inline">${escapeHtml(t("bigFiveU19.empty"))}</div>`;
  } else {
    const columns = ["player", "born", "nationality", "position", "club", "league", "apps", "minutes", "goals", "assists"];
    tableNode.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th>
            ${columns.map((column) => `<th>${escapeHtml(t(`bigFiveU19.col.${column}`))}</th>`).join("")}
          </tr>
        </thead>
        <tbody>
          ${visible
            .map((player, index) => {
              const league = leagueById.get(player.league_id);
              const tmBirth = player.birth_date_source === "transfermarkt"
                ? ` <a class="chip" href="${escapeHtml(player.birth_date_source_url)}" target="_blank" rel="noreferrer" title="${escapeHtml(t("bigFiveU19.tmBirthTitle"))}">${escapeHtml(t("bigFiveU19.tmBirth"))}</a>`
                : "";
              return `
                <tr>
                  <td>${index + 1}</td>
                  <td><div class="table-player">${renderPlayerAvatar(`u19:${player.id}`, player.name)}<a href="${escapeHtml(player.source_url)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(player.name)}</strong></a></div></td>
                  <td>${escapeHtml(player.birth_date)}${tmBirth}</td>
                  <td>${player.nationality ? renderCountryLabel(player.nationality) : "-"}</td>
                  <td>${escapeHtml(player.position ? formatEuropeTopLeaguePosition(BIG_FIVE_U19_POSITIONS[player.position]) : "-")}</td>
                  <td>${escapeHtml(formatClubName(player.club))}</td>
                  <td>${escapeHtml(league ? leagueName(league) : player.league_id)}</td>
                  <td>${player.appearances} (${player.starts})</td>
                  <td><strong>${player.minutes}</strong></td>
                  <td>${player.goals}</td>
                  <td>${player.assists}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    `;
  }

  document.querySelector("#bigFiveU19Sources").innerHTML = renderLinkPills([
    { label: t("bigFiveU19.source.espn"), url: payload.source?.url ?? "https://www.espn.com/soccer/" },
    { label: t("bigFiveU19.source.tm"), url: "https://www.transfermarkt.com/" }
  ]);
}

function formatOverseasEvidenceDates(items) {
  const dates = items.map((item) => item.checkedAt).filter(Boolean).sort();
  return dates.length
    ? t("overseas.scope.dates", { start: formatDate(dates[0]), end: formatDate(dates.at(-1)) })
    : t("overseas.scope.undated");
}

function renderOverseasScopeComparison(countries) {
  const snapshot = state.overview.europe_top_leagues_japan_korea;
  const bigFive = new Set(snapshot.coefficient_ranking.leagues.filter((league) => league.rank <= 5).map((league) => league.league));
  const sampleCounts = countries.filter((entry) => ["Japan", "Korea Republic"].includes(entry.country));
  const counts = (snapshotMode) => sampleCounts.map((entry) => {
    const players = snapshot.players.filter((player) => player.country === entry.country);
    return escapeHtml(t("overseas.scope.count", {
      country: formatEuropeTopLeagueCountry(entry.country),
      count: snapshotMode ? players.length : entry.currentCount,
      bigFive: snapshotMode ? players.filter((player) => bigFive.has(player.league)).length : entry.bigFiveFirstTeamCount
    }));
  }).join("<br>");
  document.querySelector("#overseasScopeComparison").innerHTML = `
    <table class="data-table">
      <thead><tr><th>${escapeHtml(t("overseas.scope.source"))}</th><th>${escapeHtml(t("overseas.scope.coverage"))}</th><th>${escapeHtml(t("overseas.scope.counts"))}</th></tr></thead>
      <tbody>
        <tr><td>${escapeHtml(t("overseas.current.title"))}<br>
          <a href="./data/site/overview.json">overseas-history.json → overview.json</a><br>
          <a href="./data/site/players.json">players/*.json → players.json</a>
        </td><td>${escapeHtml(t("overseas.scope.sample"))}<br>${escapeHtml(formatOverseasEvidenceDates(countries.flatMap((entry) => entry.samples ?? [])))}</td><td>${counts(false)}</td></tr>
        <tr><td>${escapeHtml(t("overseas.europeTop.title"))}<br>
          <a href="./data/site/overview.json">europe-top-leagues-japan-korea.json → overview.json</a>
        </td><td>${escapeHtml(t("overseas.scope.snapshot"))}<br>${escapeHtml(t("overseas.europeTop.meta", { season: snapshot.season, date: formatDate(snapshot.checked_at) }))}</td><td>${counts(true)}</td></tr>
      </tbody>
    </table>`;
}

function renderOverseasCountryCoverage(entry) {
  const samples = entry.samples ?? [];
  const profiles = samples.filter((item) => item.sourceType === "player").length;
  const snapshots = samples.filter((item) => item.registration_club?.status === "tournament-snapshot").length;
  return `
    <p class="small-note">${escapeHtml(formatOverseasEvidenceDates(samples))}</p>
    <p class="small-note">${escapeHtml(t("overseas.scope.countryCoverage", { profiles, history: samples.length - profiles, snapshots }))}</p>
    ${snapshots ? `<p class="small-note">${escapeHtml(t("overseas.scope.snapshotWarning"))}</p>` : ""}
  `;
}

function renderOverseasPage() {
  const comparisonStats = document.querySelector("#overseasComparisonStats");
  const currentEyebrow = document.querySelector("#overseasCurrentEyebrow");
  const currentTitle = document.querySelector("#overseasCurrentTitle");
  const currentMeta = document.querySelector("#overseasCurrentMeta");
  const teamLevelNotice = document.querySelector("#overseasTeamLevelNotice");
  const teamLevelFilter = document.querySelector("#overseasTeamLevelFilter");
  const currentPlayers = document.querySelector("#overseasCurrentPlayers");
  const currentEmptyState = document.querySelector("#overseasCurrentEmptyState");
  const countryNotes = document.querySelector("#overseasCountryNotes");
  const historySection = document.querySelector("#overseasHistorySection");
  const historyMeta = document.querySelector("#overseasHistoryMeta");
  const historyCards = document.querySelector("#overseasHistoryCards");
  const historyEmptyState = document.querySelector("#overseasHistoryEmptyState");
  const countryMap = getOverseasCountryMap();
  const filteredCurrent = getVisibleOverseasSummaryItems();
  const filteredHistory = getFilteredHistoricalRecords();
  const historicalYearMode = isHistoricalYearMode();

  setControlValue("#overseasCountryFilter", state.overseasFilters.country);
  setControlValue("#overseasBucketFilter", state.overseasFilters.bucket);
  setControlValue("#overseasTeamLevelFilter", state.overseasFilters.teamLevel);
  setControlValue("#overseasYearFilter", state.overseasFilters.year);
  if (teamLevelFilter) {
    teamLevelFilter.disabled = historicalYearMode;
  }
  if (teamLevelNotice) {
    teamLevelNotice.textContent = t("overseas.current.teamLevelHistoryNote");
    teamLevelNotice.hidden = !historicalYearMode;
  }
  replaceQueryParams({
    country: state.overseasFilters.country,
    bucket: state.overseasFilters.bucket,
    level: state.overseasFilters.teamLevel,
    year: state.overseasFilters.year
  });
  renderOverseasScopeComparison(countryMap);

  comparisonStats.innerHTML = countryMap
    .map(
      (entry) => `
        <article class="stat-card">
          <p class="stat-label">${renderCountryLabel(entry.country)}</p>
          <p class="stat-value">${entry.currentCount}</p>
          <p class="small-note">${escapeHtml(t("overseas.comparison.current"))}</p>
          <p class="small-note">${escapeHtml(t("overseas.comparison.history", { count: entry.verifiedRecords }))}</p>
          ${renderOverseasCountryCoverage(entry)}
          <div class="stat-breakdown">
            <p class="stat-breakdown-item">
              <span>${escapeHtml(formatBucket("big-five"))}</span>
              <strong>${entry.bigFiveFirstTeamCount}</strong>
            </p>
            ${OVERSEAS_TEAM_LEVEL_SUMMARY_ORDER.map(
              (teamLevel) => `
                <p class="stat-breakdown-item">
                  <span>${escapeHtml(formatOverseasTeamLevel(teamLevel))}</span>
                  <strong>${entry.teamLevelCounts[teamLevel]}</strong>
                </p>
              `
            ).join("")}
          </div>
        </article>
      `
    )
    .join("");

  if (currentEyebrow) {
    currentEyebrow.textContent = historicalYearMode
      ? t("overseas.current.eyebrow.year")
      : t("overseas.current.eyebrow");
  }
  if (currentTitle) {
    currentTitle.textContent = historicalYearMode
      ? t("overseas.current.title.year")
      : t("overseas.current.title");
  }

  currentMeta.textContent = historicalYearMode
    ? t("overseas.current.meta.year", {
        count: filteredCurrent.length,
        year: state.overseasFilters.year
      })
    : t("overseas.current.meta", { count: filteredCurrent.length });
  currentPlayers.classList.remove("player-card-grid", "story-grid");
  currentPlayers.classList.add(historicalYearMode ? "story-grid" : "player-card-grid");
  currentPlayers.innerHTML = filteredCurrent
    .map((item, index) => {
      if (historicalYearMode) return renderHistoricalRecordCard(item);
      const heading = index === 0 || filteredCurrent[index - 1].country !== item.country
        ? `<h3 class="overseas-country-heading">${renderCountryLabel(item.country)}</h3>` : "";
      return heading + renderCurrentOverseasItem(item, false);
    })
    .join("");
  currentEmptyState.textContent = historicalYearMode
    ? t("overseas.current.empty.year", { year: state.overseasFilters.year })
    : t("overseas.current.empty");
  currentEmptyState.hidden = filteredCurrent.length > 0;

  const reviewDetails = document.querySelector("#overseasReviewDetails");
  if (reviewDetails) {
    const staleItems = historicalYearMode ? [] : getFilteredCurrentOverseasItems(getStaleOverseasItems());
    reviewDetails.hidden = staleItems.length === 0;
    document.querySelector("#overseasReviewSummary").textContent = t("overseas.review.summary", {
      count: staleItems.length
    });
    document.querySelector("#overseasReviewNote").textContent = t("overseas.review.note");
    document.querySelector("#overseasReviewPlayers").innerHTML = staleItems
      .map((item) => renderCurrentOverseasItem(item, false))
      .join("");
  }
  const selectedCountry =
    state.overseasFilters.country === "all"
      ? null
      : countryMap.find((entry) => entry.country === state.overseasFilters.country);
  document.querySelector("#overseasCountryNotesSection").hidden = !selectedCountry;
  countryNotes.innerHTML = selectedCountry
    ? `
        <article class="stack-card">
          <h3>${renderCountryLabel(selectedCountry.country)}</h3>
          <p class="small-note">${escapeHtml(localizeText(selectedCountry.notes, t("overseas.countryNotes.noNote")))}</p>
        </article>
        ${
          selectedCountry.overseasStatusCounts
            ? `
              <article class="stack-card">
                <h3>${escapeHtml(t("overseas.status.title"))}</h3>
                <div class="stat-breakdown">
                  ${OVERSEAS_STATUS_ORDER.map(
                    (status) => `
                      <p class="stat-breakdown-item">
                        <span>${escapeHtml(formatOverseasStatus(status))}</span>
                        <strong>${selectedCountry.overseasStatusCounts[status] ?? 0}</strong>
                      </p>
                    `
                  ).join("")}
                </div>
                <p class="small-note">${escapeHtml(t("overseas.status.note"))}</p>
              </article>
            `
            : ""
        }
        ${(selectedCountry.bucketFocus ?? [])
          .map(
            (note) => `
              <article class="stack-card">
                <p>${escapeHtml(localizeText(note))}</p>
              </article>
            `
          )
          .join("")}
        ${(selectedCountry.specialLists ?? []).map(renderOverseasSpecialListCard).join("")}
      `
    : `<div class="empty-inline">${escapeHtml(t("overseas.countryNotes.empty"))}</div>`;

  historyMeta.textContent =
    state.overseasFilters.year === "all"
      ? t("overseas.history.meta.default", { count: filteredHistory.length })
      : t("overseas.history.meta.year", {
          count: filteredHistory.length,
          year: state.overseasFilters.year
        });
  if (historySection) {
    historySection.hidden = historicalYearMode;
  }
  document.querySelector("#overseasHistoryNav").href = historicalYearMode
    ? "#overseasCurrentSection" : "#overseasHistorySection";
  historyCards.innerHTML = filteredHistory.map(renderHistoricalRecordCard).join("");
  historyEmptyState.hidden = filteredHistory.length > 0;

  renderOverseasPolicyProjects();
  renderEuropeTopLeaguesSnapshot();
}

function renderPlayerIdentityTopics() {
  const naturalizedSection = document.querySelector("#chinaNaturalizedPlayersSection");
  const naturalizedMeta = document.querySelector("#chinaNaturalizedPlayersMeta");
  const naturalizedScope = document.querySelector("#chinaNaturalizedPlayersScope");
  const naturalizedCards = document.querySelector("#chinaNaturalizedPlayersCards");
  const naturalizedEmptyState = document.querySelector("#chinaNaturalizedPlayersEmptyState");
  const heritageSection = document.querySelector("#chineseHeritagePlayersSection");
  const heritageMeta = document.querySelector("#chineseHeritagePlayersMeta");
  const heritageScope = document.querySelector("#chineseHeritagePlayersScope");
  const heritageGroups = document.querySelector("#chineseHeritagePlayersGroups");
  const heritageEmptyState = document.querySelector("#chineseHeritagePlayersEmptyState");
  const naturalizedPlayers = state.overview.overseas_history.countries.find((entry) => entry.country === "China PR")?.naturalized_players;
  const naturalizedProfiles = naturalizedPlayers?.profiles ?? [];
  if (naturalizedSection) {
    naturalizedSection.hidden = naturalizedProfiles.length === 0;
  }
  if (naturalizedMeta) {
    naturalizedMeta.textContent = t("overseas.naturalized.meta", {
      count: naturalizedProfiles.length,
      date: formatDate(naturalizedPlayers?.checked_at)
    });
  }
  if (naturalizedScope) {
    naturalizedScope.innerHTML = `
      <strong>${escapeHtml(t("overseas.naturalized.scope"))}：</strong>${escapeHtml(localizeText(naturalizedPlayers?.scope))}
      <br>
      <strong>${escapeHtml(t("overseas.naturalized.boundary"))}：</strong>${escapeHtml(localizeText(naturalizedPlayers?.boundary_note))}
    `;
  }
  if (naturalizedCards) {
    naturalizedCards.innerHTML = naturalizedProfiles.map(renderChinaNaturalizedPlayerCard).join("");
  }
  if (naturalizedEmptyState) {
    naturalizedEmptyState.hidden = naturalizedProfiles.length > 0;
  }

  const heritagePlayers = state.overview?.overseas_history?.chinese_heritage_players;
  const heritageProfiles = heritagePlayers?.profiles ?? [];
  const worldCupProfiles = heritageProfiles.filter((profile) => profile.group === "world-cup-2026");
  if (heritageSection) {
    heritageSection.hidden = heritageProfiles.length === 0;
  }
  if (heritageMeta) {
    heritageMeta.textContent = t("overseas.heritage.meta", {
      count: heritageProfiles.length,
      worldCupCount: worldCupProfiles.length,
      date: formatDate(heritagePlayers?.checked_at)
    });
  }
  if (heritageScope) {
    heritageScope.innerHTML = `<strong>${escapeHtml(t("overseas.heritage.scope"))}：</strong>${escapeHtml(localizeText(heritagePlayers?.scope_note))}`;
  }
  if (heritageGroups) {
    heritageGroups.innerHTML = (heritagePlayers?.groups ?? [])
      .map((group) => {
        const profiles = heritageProfiles.filter((profile) => profile.group === group.id);
        return `
          <article class="stack-card">
            <div class="section-head">
              <h3>${escapeHtml(localizeText(group.label))}</h3>
              <span class="section-note">${profiles.length}</span>
            </div>
            <div class="story-grid">${profiles.map(renderChineseHeritagePlayerCard).join("")}</div>
          </article>
        `;
      })
      .join("");
  }
  if (heritageEmptyState) {
    heritageEmptyState.hidden = heritageProfiles.length > 0;
  }
}

function renderOverseasPolicyProjects() {
  const supportSection = document.querySelector("#overseasSupportPoliciesSection");
  const supportMeta = document.querySelector("#overseasSupportPoliciesMeta");
  const supportScope = document.querySelector("#overseasSupportPoliciesScope");
  const supportCards = document.querySelector("#overseasSupportPoliciesCards");
  const supportBoundary = document.querySelector("#overseasSupportPoliciesBoundary");
  const supportEmptyState = document.querySelector("#overseasSupportPoliciesEmptyState");
  const trainingSection = document.querySelector("#overseasTrainingProgramsSection");
  const trainingMeta = document.querySelector("#overseasTrainingProgramsMeta");
  const trainingScope = document.querySelector("#overseasTrainingProgramsScope");
  const trainingCards = document.querySelector("#overseasTrainingProgramsCards");
  const trainingEmptyState = document.querySelector("#overseasTrainingProgramsEmptyState");
  const supportPolicies = state.overview?.overseas_history?.overseas_support_policies;
  const supportPolicyItems = supportPolicies?.policies ?? [];
  if (supportSection) {
    supportSection.hidden = supportPolicyItems.length === 0;
  }
  if (supportMeta) {
    supportMeta.textContent = t("overseas.support.meta", {
      count: supportPolicyItems.length,
      date: formatDate(supportPolicies?.checked_at)
    });
  }
  if (supportScope) {
    supportScope.innerHTML = `<strong>${escapeHtml(t("overseas.support.scope"))}：</strong>${escapeHtml(localizeText(supportPolicies?.scope_note))}`;
  }
  if (supportCards) {
    supportCards.innerHTML = supportPolicyItems.map(renderOverseasSupportPolicyCard).join("");
  }
  if (supportBoundary) {
    supportBoundary.innerHTML = (supportPolicies?.non_subsidy_boundaries ?? [])
      .map(renderOverseasSupportBoundaryCard)
      .join("");
  }
  if (supportEmptyState) {
    supportEmptyState.hidden = supportPolicyItems.length > 0;
  }

  const trainingPrograms = state.overview?.overseas_history?.overseas_training_programs;
  const trainingProgramItems = trainingPrograms?.programs ?? [];
  if (trainingSection) {
    trainingSection.hidden = trainingProgramItems.length === 0;
  }
  if (trainingMeta) {
    trainingMeta.textContent = t("overseas.training.meta", {
      count: trainingProgramItems.length,
      date: formatDate(trainingPrograms?.checked_at)
    });
  }
  if (trainingScope) {
    trainingScope.innerHTML = `<strong>${escapeHtml(t("overseas.training.scope"))}：</strong>${escapeHtml(localizeText(trainingPrograms?.scope_note))}`;
  }
  if (trainingCards) {
    trainingCards.innerHTML = trainingProgramItems.map(renderOverseasTrainingProgramCard).join("");
  }
  if (trainingEmptyState) {
    trainingEmptyState.hidden = trainingProgramItems.length > 0;
  }

}

function renderChinaNaturalizedPlayerCard(profile) {
  const formerNames = (profile.former_registration_names ?? []).filter(
    (name) => name && name !== profile.name
  );
  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(t(`overseas.naturalized.status.${profile.china_team_status}`))}</span>
        <span class="chip">${escapeHtml(t(`overseas.naturalized.path.${profile.naturalization_path}`))}</span>
      </div>
      <div class="player-card-head">
        ${renderPlayerAvatar(`naturalized:${profile.id}`, profile.china_name || profile.name, "md")}
        <h3>${escapeHtml(profile.china_name)} / ${escapeHtml(profile.name)}</h3>
      </div>
      ${formerNames.length > 0 ? `<p class="small-note">${escapeHtml(formerNames.join(" · "))}</p>` : ""}
      <p class="small-note">${escapeHtml(t("overseas.naturalized.birthCountry", { country: "" }))}${renderCountryLabel(profile.birth_country)} · ${escapeHtml(t("overseas.naturalized.position", { position: profile.position }))}</p>
      <p>${escapeHtml(localizeText(profile.summary))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.naturalized.career"))}</p>
      <ul class="mini-bullet-list coach-record-list">
        ${(profile.career_segments ?? [])
          .map(
            (segment) => `
              <li>
                <strong>${escapeHtml(segment.period)} · ${escapeHtml(t(`overseas.naturalized.phase.${segment.phase}`))}</strong><br>
                <span>${escapeHtml(segment.country)} · ${escapeHtml((segment.clubs ?? []).join(" → "))}</span><br>
                <span class="small-note">${escapeHtml(localizeText(segment.summary))}</span>
              </li>
            `
          )
          .join("")}
      </ul>
      <p class="timeline-label">${escapeHtml(t("overseas.naturalized.sources"))}</p>
      <div class="pill-row">${renderLinkPills(profile.source_links ?? [])}</div>
    </article>
  `;
}

function renderChineseHeritagePlayerCard(profile) {
  const displayName = profile.local_name && profile.local_name !== profile.name
    ? `${profile.local_name} / ${profile.name}`
    : profile.name;
  const teamLine = profile.represented_team
    ? t("overseas.heritage.representedTeam", { team: profile.represented_team })
    : t("overseas.heritage.targetTeam", { team: profile.target_team });
  const worldCup = profile.world_cup_2026;
  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(t(`overseas.heritage.status.${profile.representation_status}`))}</span>
        <span class="chip">${escapeHtml(teamLine)}</span>
        ${worldCup ? `<span class="chip">${escapeHtml(t(`overseas.heritage.worldCup.${worldCup.squad_status}`))}</span>` : ""}
      </div>
      <div class="player-card-head">
        ${renderPlayerAvatar(`heritage:${profile.id}`, profile.local_name || profile.name, "md")}
        <h3>${escapeHtml(displayName)}</h3>
      </div>
      <p class="timeline-label">${escapeHtml(t("overseas.heritage.heritage"))}</p>
      <p>${escapeHtml(localizeText(profile.heritage_summary))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.heritage.football"))}</p>
      <p>${escapeHtml(localizeText(profile.football_summary))}</p>
      ${worldCup ? `
        <p class="timeline-label">${escapeHtml(t("overseas.heritage.worldCup"))}</p>
        <p>${escapeHtml(localizeText(worldCup.tournament_summary))}</p>
      ` : ""}
      <p class="timeline-label">${escapeHtml(t("overseas.heritage.sources"))}</p>
      <div class="pill-row">${renderLinkPills(profile.source_links ?? [])}</div>
    </article>
  `;
}

function formatSupportAmountCny(item) {
  const formatter = new Intl.NumberFormat(getLocale());
  const prefix = state.language === "en" ? "CNY " : "¥";
  if (Number.isFinite(item?.amount_cny_min) && Number.isFinite(item?.amount_cny_max)) {
    return `${prefix}${formatter.format(item.amount_cny_min)}–${prefix}${formatter.format(item.amount_cny_max)}`;
  }
  return Number.isFinite(item?.amount_cny)
    ? `${prefix}${formatter.format(item.amount_cny)}`
    : "";
}

function renderOverseasSupportPolicyCard(policy) {
  const applicationWindow = policy.application_window;
  const windowLine = applicationWindow
    ? t("overseas.support.window", {
        start: formatDate(applicationWindow.start),
        end: formatDate(applicationWindow.end),
        time: applicationWindow.closing_time
      })
    : "";
  const theoreticalMaximum = policy.reported_upper_bound
    ? formatSupportAmountCny(policy.reported_upper_bound)
    : "";
  return `
    <article class="story-card">
      <div class="chip-row">
        ${policy.scope_level ? `<span class="chip">${escapeHtml(t(`overseas.support.level.${policy.scope_level}`))}</span>` : ""}
        <span class="chip">${escapeHtml(t(`overseas.support.status.${policy.status}`))}</span>
        <span class="chip">${escapeHtml(policy.period)}</span>
      </div>
      <h3>${escapeHtml(localizeText(policy.name))}</h3>
      <p class="small-note">${escapeHtml(t("overseas.support.organizers", { value: (policy.administrators ?? []).join(" · ") }))}</p>
      ${windowLine ? `<p class="small-note">${escapeHtml(windowLine)}</p>` : ""}
      <p class="timeline-label">${escapeHtml(t("overseas.support.target"))}</p>
      <p>${escapeHtml(localizeText(policy.target_scope))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.support.eligibility"))}</p>
      <ul class="mini-bullet-list coach-record-list">
        ${(policy.eligibility ?? []).map((item) => `<li>${escapeHtml(localizeText(item))}</li>`).join("")}
      </ul>
      <p class="timeline-label">${escapeHtml(t("overseas.support.funding"))}</p>
      <ul class="mini-bullet-list coach-record-list">
        ${(policy.support_items ?? []).map((item) => `
          <li>
            <strong>${escapeHtml(localizeText(item.label))} · ${escapeHtml(formatSupportAmountCny(item))}</strong><br>
            <span>${escapeHtml(localizeText(item.amount_basis))}</span>
          </li>
        `).join("")}
      </ul>
      ${theoreticalMaximum ? `
        <p class="small-note"><strong>${escapeHtml(t("overseas.support.reportedMaximum", { value: theoreticalMaximum }))}</strong> · ${escapeHtml(localizeText(policy.reported_upper_bound.basis))}</p>
      ` : ""}
      ${(policy.covered_costs ?? []).length > 0 ? `
        <p class="timeline-label">${escapeHtml(t("overseas.support.costs"))}</p>
        <ul class="mini-bullet-list coach-record-list">
          ${policy.covered_costs.map((item) => `<li>${escapeHtml(localizeText(item))}</li>`).join("")}
        </ul>
      ` : ""}
      ${policy.funding_note ? `
        <p class="timeline-label">${escapeHtml(t("overseas.support.fund"))}</p>
        <p>${escapeHtml(localizeText(policy.funding_note))}</p>
      ` : ""}
      <p class="timeline-label">${escapeHtml(t("overseas.support.application"))}</p>
      <p>${escapeHtml(localizeText(policy.application_note))}</p>
      ${policy.progress_note ? `
        <p class="timeline-label">${escapeHtml(t("overseas.support.progress"))}</p>
        <p>${escapeHtml(localizeText(policy.progress_note))}</p>
      ` : ""}
      ${renderOverseasSupportRecipientList(policy.recipient_list)}
      <p class="timeline-label">${escapeHtml(t("overseas.support.boundary"))}</p>
      <p class="small-note">${escapeHtml(localizeText(policy.boundary_note))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.support.sources"))}</p>
      <div class="pill-row">${renderLinkPills(policy.source_links ?? [])}</div>
    </article>
  `;
}

function renderOverseasSupportRecipientList(list) {
  if (!list?.entries?.length) {
    return "";
  }
  return `
    <details class="support-recipient-list">
      <summary>${escapeHtml(t("overseas.support.recipients", { label: localizeText(list.label), count: list.entries.length }))}</summary>
      <p class="small-note">${escapeHtml(t("overseas.support.recipientNotice", {
        start: formatDate(list.notice_period?.start),
        end: formatDate(list.notice_period?.end),
        order: localizeText(list.ordering_note)
      }))}</p>
      <div class="table-wrap">
        <table class="wikitable">
          <thead>
            <tr>
              <th>#</th>
              <th>${escapeHtml(t("overseas.support.recipientName"))}</th>
              <th>${escapeHtml(t("overseas.support.recipientBirth"))}</th>
              <th>${escapeHtml(t("overseas.support.recipientClub"))}</th>
              <th>${escapeHtml(t("overseas.support.recipientCountry"))}</th>
            </tr>
          </thead>
          <tbody>
            ${list.entries.map((entry, index) => `
              <tr>
                <td>${index + 1}</td>
                <td>${escapeHtml(entry.name)}</td>
                <td>${escapeHtml(String(entry.birth_year))}</td>
                <td>${escapeHtml(entry.club)}</td>
                <td>${renderCountryLabel(entry.club_country)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </details>
  `;
}

function renderOverseasSupportBoundaryCard(boundary) {
  return `
    <article class="stack-card">
      <p class="timeline-label">${escapeHtml(t("overseas.support.nonSubsidy"))}</p>
      <h3>${escapeHtml(localizeText(boundary.label))}</h3>
      <p>${escapeHtml(localizeText(boundary.note))}</p>
      <div class="pill-row">${renderLinkPills(boundary.source_links ?? [])}</div>
    </article>
  `;
}

function renderOverseasTrainingProgramCard(program) {
  const destinations = (program.destinations ?? []).map(formatCountryName).join(" · ");
  const organizers = (program.organizers ?? []).join(" · ");
  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${escapeHtml(program.period)}</span>
        <span class="chip">${escapeHtml(t(`overseas.training.model.${program.model}`))}</span>
      </div>
      <h3>${escapeHtml(localizeText(program.name))}</h3>
      <p class="small-note">${escapeHtml(t("overseas.training.destinations", { value: destinations }))}</p>
      <p class="small-note">${escapeHtml(t("overseas.training.organizers", { value: organizers }))}</p>
      <p>${escapeHtml(localizeText(program.summary))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.training.participants"))}</p>
      <p>${escapeHtml(localizeText(program.participant_scope))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.training.path"))}</p>
      <ul class="mini-bullet-list coach-record-list">
        ${(program.stages ?? []).map((stage) => `
          <li>
            <strong>${escapeHtml(stage.period)} · ${escapeHtml(localizeText(stage.label))}</strong><br>
            <span>${escapeHtml(localizeText(stage.detail))}</span>
          </li>
        `).join("")}
      </ul>
      <p class="timeline-label">${escapeHtml(t("overseas.training.outcome"))}</p>
      <p>${escapeHtml(localizeText(program.outcome))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.training.boundary"))}</p>
      <p class="small-note">${escapeHtml(localizeText(program.boundary_note))}</p>
      <p class="timeline-label">${escapeHtml(t("overseas.training.sources"))}</p>
      <div class="pill-row">${renderLinkPills(program.source_links ?? [])}</div>
      ${program.dossier_id ? `<a class="primary-link primary-link-inline" href="./dossier.html?id=${encodeURIComponent(program.dossier_id)}">${escapeHtml(t("overseas.training.openDossier"))}</a>` : ""}
      ${program.related_special_list_id ? `<a class="primary-link primary-link-inline" href="./overseas.html?country=China%20PR#overseasCountryNotes">${escapeHtml(t("overseas.training.openRoster"))}</a>` : ""}
    </article>
  `;
}

function renderHistoricalRecordCard(record) {
  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${renderCountryLabel(record.country)}</span>
        <span class="chip">${formatBucket(record.bucket)}</span>
        <span class="chip">${escapeHtml(record.season)}</span>
      </div>
      <h3>${escapeHtml(record.local_name && record.local_name !== record.name ? `${record.local_name} / ${record.name}` : record.name)}</h3>
      <p>${escapeHtml(formatClubName(record.club))} · ${escapeHtml(record.league)}</p>
      <p class="small-note">${escapeHtml(localizeText(record.appearance_label ?? ""))}</p>
      <p>${escapeHtml(localizeText(record.summary))}</p>
      <ul class="mini-bullet-list coach-record-list">
        ${(record.notes ?? []).map((note) => `<li>${escapeHtml(localizeText(note))}</li>`).join("")}
      </ul>
      ${record.story_id ? `<a class="primary-link primary-link-inline" href="./story.html?id=${encodeURIComponent(record.story_id)}">${escapeHtml(t("stories.link.open"))}</a>` : ""}
    </article>
  `;
}

function formatCoachRecord(record) {
  return t("overseas.coaches.recordLine", {
    matches: record?.matches ?? 0,
    wins: record?.wins ?? 0,
    draws: record?.draws ?? 0,
    losses: record?.losses ?? 0
  });
}

function getCoachScopeLabel(coach) {
  return (coach.counted_in ?? []).includes("afc_member_association")
    ? t("overseas.coaches.scope.afc")
    : t("overseas.coaches.scope.broad");
}

function renderCoachRecordStat(label, value, note = "") {
  return `
    <article class="stat-card">
      <p class="stat-label">${escapeHtml(label)}</p>
      <p class="stat-value stat-value-small">${escapeHtml(value)}</p>
      ${note ? `<p class="small-note">${escapeHtml(note)}</p>` : ""}
    </article>
  `;
}

function renderCoachClubRecord(stint) {
  return `
    <li>
      <strong>${escapeHtml(t("overseas.coaches.clubRecord", {
        league: stint.league,
        club: formatClubName(stint.club),
        season: stint.season
      }))}</strong>
      <span class="small-note">${escapeHtml(formatCoachRecord(stint))} · ${escapeHtml(t("overseas.coaches.points", { points: stint.points }))}</span>
      ${stint.period ? `<span class="small-note">${escapeHtml(t("overseas.coaches.period", { value: stint.period }))}</span>` : ""}
      ${stint.outcome ? `<span class="small-note">${escapeHtml(localizeText(stint.outcome))}</span>` : ""}
    </li>
  `;
}

function renderBigFiveAsianCoachCard(coach) {
  const displayName =
    coach.local_name && coach.local_name !== coach.name
      ? `${coach.local_name} / ${coach.name}`
      : coach.name;
  const recordLine = `${formatCoachRecord(coach.top_flight_record)} · ${t("overseas.coaches.points", {
    points: coach.top_flight_record?.points ?? 0
  })}`;
  const sourceLinks = coach.source_links ?? [];

  return `
    <article class="story-card">
      <div class="chip-row">
        <span class="chip">${renderCountryLabel(coach.nationality)}</span>
        <span class="chip">${escapeHtml(getCoachScopeLabel(coach))}</span>
        <span class="chip">${escapeHtml(coach.first_big_five_spell ?? "")}</span>
      </div>
      <h3>${escapeHtml(displayName)}</h3>
      <p>${escapeHtml(recordLine)}</p>
      <p class="small-note">${escapeHtml(t("overseas.coaches.scope", { value: coach.record_scope ?? "top-flight league only" }))}</p>
      <p>${escapeHtml(localizeText(coach.summary))}</p>
      <ul class="mini-bullet-list">
        ${(coach.club_records ?? []).map(renderCoachClubRecord).join("")}
      </ul>
      ${(coach.notes ?? []).length > 0 ? `
        <ul class="mini-bullet-list">
          ${(coach.notes ?? []).map((note) => `<li>${escapeHtml(localizeText(note))}</li>`).join("")}
        </ul>
      ` : ""}
      <p class="small-note">${escapeHtml(t("overseas.coaches.confidence", { value: coach.confidence ?? "-" }))}</p>
      ${
        sourceLinks.length > 0
          ? `
            <p class="timeline-label">${escapeHtml(t("overseas.coaches.sources"))}</p>
            <div class="pill-row">${renderLinkPills(sourceLinks)}</div>
          `
          : ""
      }
    </article>
  `;
}

function renderBigFiveAsianCoaches() {
  const archive = state.overview?.big_five_asian_coaches;
  const statsNode = document.querySelector("#bigFiveAsianCoachStats");
  const sectionNode = document.querySelector("#bigFiveAsianCoachesSection");
  const metaNode = document.querySelector("#bigFiveAsianCoachesMeta");
  const scopeNode = document.querySelector("#bigFiveAsianCoachesScope");
  const cardsNode = document.querySelector("#bigFiveAsianCoachesCards");
  const emptyNode = document.querySelector("#bigFiveAsianCoachesEmptyState");

  if (!statsNode || !sectionNode || !metaNode || !scopeNode || !cardsNode || !emptyNode) {
    return;
  }

  if (!archive) {
    statsNode.hidden = true;
    sectionNode.hidden = true;
    return;
  }

  const coaches = archive.coaches ?? [];
  const sourceCount =
    (archive.source_links ?? []).length +
    coaches.reduce((total, coach) => total + (coach.source_links ?? []).length, 0);

  statsNode.hidden = false;
  sectionNode.hidden = false;
  statsNode.innerHTML = [
    renderCoachRecordStat(
      t("overseas.coaches.afcCount"),
      String(archive.scope_counts?.afc_member_association ?? 0),
      t("overseas.coaches.scope.afc")
    ),
    renderCoachRecordStat(
      t("overseas.coaches.broadCount"),
      String(archive.scope_counts?.geographic_broad ?? coaches.length),
      t("overseas.coaches.scope.broad")
    ),
    renderCoachRecordStat(
      t("overseas.coaches.primaryRecord"),
      formatCoachRecord(archive.primary_scope_record),
      t("overseas.coaches.points", { points: archive.primary_scope_record?.points ?? 0 })
    ),
    renderCoachRecordStat(
      t("overseas.coaches.sourceCount"),
      String(sourceCount),
      formatDate(archive.last_checked)
    )
  ].join("");

  metaNode.textContent = t("overseas.coaches.meta", { date: formatDate(archive.last_checked) });
  scopeNode.textContent = [
    t("overseas.coaches.primaryScope", { count: archive.scope_counts?.afc_member_association ?? 0 }),
    t("overseas.coaches.broadScope", { count: archive.scope_counts?.geographic_broad ?? coaches.length })
  ].join(" ");
  cardsNode.innerHTML = coaches.map(renderBigFiveAsianCoachCard).join("");
  emptyNode.hidden = coaches.length > 0;
}

function renderOverseasSpecialListCard(list) {
  const meta = [
    localizeText(list.period),
    Number.isInteger(list.player_count)
      ? t("overseas.countryNotes.playerCount", { count: list.player_count })
      : ""
  ]
    .filter(Boolean)
    .join(" · ");

  return `
    <article class="stack-card">
      <h3>${escapeHtml(localizeText(list.name))}</h3>
      ${meta ? `<p class="small-note">${escapeHtml(meta)}</p>` : ""}
      <p>${escapeHtml(localizeText(list.summary))}</p>
      ${(list.groups ?? [])
        .map(
          (group) => `
            <div class="special-list-group">
              <p class="timeline-label">${escapeHtml(localizeText(group.label))}</p>
              ${group.note ? `<p class="small-note">${escapeHtml(localizeText(group.note))}</p>` : ""}
              <p class="small-note">${escapeHtml(t("overseas.countryNotes.playerCount", { count: (group.players ?? []).length }))}</p>
              <p>${escapeHtml((group.players ?? []).join("、"))}</p>
            </div>
          `
        )
        .join("")}
      ${
        (list.notes ?? []).length > 0
          ? `
            <ul class="mini-bullet-list">
              ${(list.notes ?? []).map((note) => `<li>${escapeHtml(localizeText(note))}</li>`).join("")}
            </ul>
          `
          : ""
      }
      ${
        (list.source_links ?? []).length > 0
          ? `
            <p class="timeline-label">${escapeHtml(t("overseas.countryNotes.sources"))}</p>
            <div class="pill-row">${renderLinkPills(list.source_links)}</div>
          `
          : ""
      }
    </article>
  `;
}

function formatForecastPercent(value, signed = false) {
  const percentage = Number(value ?? 0) * 100;
  const sign = signed && percentage > 0 ? "+" : "";
  return `${sign}${percentage.toLocaleString(getLocale(), {
    minimumFractionDigits: Math.abs(percentage) < 10 ? 1 : 0,
    maximumFractionDigits: 1
  })}%`;
}

function formatForecastInterval(interval) {
  return `${formatForecastPercent(interval?.lower)}–${formatForecastPercent(interval?.upper)}`;
}

function getForecastEdition() {
  return state.forecast?.editions?.find((edition) => edition.year === state.forecastYear) ?? null;
}

function getForecastTeam(edition, teamId) {
  return edition?.teams?.find((team) => team.team_id === teamId) ?? null;
}

function forecastTeamName(team) {
  return localizeText(team?.name, team?.team_id ?? "-");
}

function forecastConfidenceLabel(value) {
  return ft(`confidence.${value}`);
}

function forecastTierLabel(value) {
  return ft(`tier.${value}`);
}

function getForecastPlayerContext(teamId) {
  return state.forecast.player_context.teams.find((team) => team.team_id === teamId);
}

function initializeForecastPage() {
  const params = new URLSearchParams(window.location.search);
  const requestedYear = Number(params.get("year"));
  if (state.forecast?.editions?.some((edition) => edition.year === requestedYear)) {
    state.forecastYear = requestedYear;
  }
  if (getForecastPlayerContext(params.get("team"))) {
    state.forecastContextTeam = params.get("team");
  }

  document.querySelector("#forecastYearTabs")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-forecast-year]");
    if (!button) {
      return;
    }
    state.forecastYear = Number(button.dataset.forecastYear);
    renderForecastPage();
  });

  document.querySelector("#forecastTableToggle")?.addEventListener("click", () => {
    state.forecastShowAll = !state.forecastShowAll;
    renderForecastRanking(getForecastEdition());
  });
  document.querySelector("#forecastContextTeam")?.addEventListener("change", (event) => {
    state.forecastContextTeam = event.target.value;
    renderForecastPlayerContext(getForecastEdition());
  });
  document.querySelector("#forecastTableBody")?.addEventListener("click", (event) => {
    const link = event.target.closest("[data-forecast-context-team]");
    if (!link) return;
    state.forecastContextTeam = link.dataset.forecastContextTeam;
    renderForecastPlayerContext(getForecastEdition());
    document.querySelector("#forecastContextTeam").focus({ preventScroll: true });
  });
}

function renderForecastStaticCopy() {
  document.querySelectorAll("[data-forecast-copy]").forEach((node) => {
    node.textContent = ft(node.dataset.forecastCopy);
  });
}

function renderForecastHero() {
  const metadata = state.forecast.metadata;
  const node = document.querySelector("#forecastHeroMeta");
  node.innerHTML = `
    <span class="forecast-status-badge">${escapeHtml(ft("hero.status"))}</span>
    <strong>${escapeHtml(ft("hero.asOf", { date: formatDate(metadata.as_of) }))}</strong>
    <span>${escapeHtml(ft("hero.pool", { count: metadata.candidate_team_count }))}</span>
    <span>${escapeHtml(ft("hero.bootstrap", { count: metadata.bootstrap_samples.toLocaleString(getLocale()) }))}</span>
  `;
}

function renderForecastYearTabs() {
  const node = document.querySelector("#forecastYearTabs");
  node.innerHTML = state.forecast.editions
    .map(
      (edition) => `
        <button class="tab-button ${edition.year === state.forecastYear ? "is-active" : ""}" type="button" data-forecast-year="${edition.year}">
          <strong>${edition.year}</strong>
          <small>${escapeHtml(ft(edition.outlook_type === "qualification_forecast" ? "edition.qualification" : "edition.system"))}</small>
        </button>
      `
    )
    .join("");
}

function renderForecastEditionContext(edition) {
  const meta = document.querySelector("#forecastEditionMeta");
  const notice = document.querySelector("#forecastAssumptionNotice");
  meta.textContent = ft("edition.meta", {
    lead: edition.lead_years,
    slots: edition.expected_slots,
    confidence: forecastConfidenceLabel(edition.confidence)
  });
  const notes = [ft("edition.scenario")];
  if (edition.host_team_id) {
    notes.unshift(
      ft("edition.host", {
        team: forecastTeamName(getForecastTeam(edition, edition.host_team_id))
      })
    );
  }
  notice.innerHTML = notes.map((note) => `<p>${escapeHtml(note)}</p>`).join("");
  replaceQueryParams({ year: edition.year });
}

function renderForecastProbabilityCard(team, options = {}) {
  if (!team) {
    return "";
  }
  return `
    <article class="forecast-probability-card ${options.host ? "is-host" : ""}">
      <div>
        <span class="forecast-rank">#${team.rank}</span>
        ${options.host ? `<span class="chip">${escapeHtml(ft("expected.host"))}</span>` : ""}
      </div>
      <h3>${escapeHtml(forecastTeamName(team))}</h3>
      <strong>${formatForecastPercent(team.probability)}</strong>
      <small>${escapeHtml(formatForecastInterval(team.interval_80))}</small>
    </article>
  `;
}

function renderForecastExpectedField(edition) {
  const expected = document.querySelector("#forecastExpectedGrid");
  const bubble = document.querySelector("#forecastBubbleGrid");
  const expectedIds = edition.host_team_id
    ? [edition.host_team_id, ...edition.expected_qualifier_ids]
    : edition.expected_qualifier_ids;
  expected.innerHTML = expectedIds
    .map((teamId) => renderForecastProbabilityCard(getForecastTeam(edition, teamId), { host: teamId === edition.host_team_id }))
    .join("");
  bubble.innerHTML = edition.playoff_bubble_ids
    .map((teamId) => renderForecastProbabilityCard(getForecastTeam(edition, teamId)))
    .join("");
}

function renderForecastTrend(trend) {
  const icons = { up: "↗", down: "↘", stable: "→", baseline: "•" };
  return `<span class="forecast-trend is-${escapeHtml(trend)}">${icons[trend] ?? "•"} ${escapeHtml(ft(`trend.${trend}`))}</span>`;
}

function renderForecastRankingRow(team) {
  const context = getForecastPlayerContext(team.team_id);
  return `
    <tr class="${team.team_id === "china-pr" ? "is-china" : ""}">
      <td><strong>#${team.rank}</strong></td>
      <td>
        <strong>${escapeHtml(forecastTeamName(team))}</strong>
        <div class="chip-row forecast-team-flags">
          ${team.asian_cup_2027 ? `<span class="chip">${escapeHtml(ft("ranking.asianCup"))}</span>` : ""}
          ${team.team_id === "china-pr" ? `<span class="chip is-accent">China focus</span>` : ""}
        </div>
      </td>
      <td>
        <div class="forecast-probability-cell">
          <strong>${formatForecastPercent(team.probability)}</strong>
          <span class="forecast-probability-track"><span style="width:${Math.max(1, team.probability * 100)}%"></span></span>
        </div>
      </td>
      <td>${escapeHtml(formatForecastInterval(team.interval_80))}</td>
      <td><span class="forecast-tier is-${escapeHtml(team.tier)}">${escapeHtml(forecastTierLabel(team.tier))}</span></td>
      <td>${renderForecastTrend(team.trend)}</td>
      <td><span class="forecast-confidence is-${escapeHtml(team.confidence)}">${escapeHtml(forecastConfidenceLabel(team.confidence))} · ${Math.round(team.coverage * 100)}%</span></td>
      <td>
        <a href="#forecastPlayerContext" data-forecast-context-team="${escapeHtml(team.team_id)}" aria-label="${escapeHtml(ft("context.view", { team: forecastTeamName(team) }))}">
          ${escapeHtml(ft(`context.${context.eligibility.status}`))}<br>
          ${escapeHtml(ft(`context.${context.development.status}`))}
        </a>
      </td>
    </tr>
  `;
}

function renderForecastRanking(edition) {
  if (!edition) {
    return;
  }
  const focusedTeams = edition.teams.filter(
    (team) => team.asian_cup_2027 || team.rank <= 20 || team.team_id === "china-pr"
  );
  const teams = state.forecastShowAll ? edition.teams : focusedTeams;
  document.querySelector("#forecastTableBody").innerHTML = teams.map(renderForecastRankingRow).join("");
  document.querySelector("#forecastTableMeta").textContent = ft("ranking.meta", {
    shown: teams.length,
    total: edition.teams.length
  });
  document.querySelector("#forecastTableToggle").textContent = ft(
    state.forecastShowAll ? "ranking.focus" : "ranking.all"
  );
}

function renderForecastDriver(driver) {
  const delta = driver.delta > 0 ? `+${driver.delta}` : String(driver.delta);
  return `
    <article class="forecast-driver-card">
      <div class="section-head compact-head">
        <strong>${escapeHtml(ft(`driver.${driver.key}`))}</strong>
        <span>${driver.value.toLocaleString(getLocale())}</span>
      </div>
      <span class="forecast-index-track"><span style="width:${driver.value}%"></span></span>
      <small class="${driver.direction === "positive" ? "is-positive" : "is-negative"}">
        ${escapeHtml(ft(`driver.${driver.direction}`, { delta }))}
      </small>
    </article>
  `;
}

function renderForecastRival(team, chinaTeam) {
  const comparisons = ["senior", "youth", "overseas"]
    .map((key) => {
      const delta = team.inputs[key] - chinaTeam.inputs[key];
      return `${ft(`driver.${key}`)} ${delta > 0 ? "+" : ""}${delta.toFixed(0)}`;
    })
    .join(" · ");
  return `
    <article class="forecast-rival-card">
      <div>
        <strong>#${team.rank} ${escapeHtml(forecastTeamName(team))}</strong>
        <span>${formatForecastPercent(team.probability)}</span>
      </div>
      <small>${escapeHtml(comparisons)}</small>
    </article>
  `;
}

function renderForecastSensitivity(label, scenario) {
  return `
    <article class="forecast-sensitivity-card">
      <span>${escapeHtml(label)}</span>
      <strong>${formatForecastPercent(scenario.probability)}</strong>
      <small>${escapeHtml(ft("china.delta", { delta: formatForecastPercent(scenario.delta, true) }))}</small>
    </article>
  `;
}

function renderForecastChina(edition) {
  const chinaTeam = getForecastTeam(edition, "china-pr");
  document.querySelector("#forecastChinaSummary").textContent = ft("china.summary", {
    rank: chinaTeam.rank,
    probability: formatForecastPercent(chinaTeam.probability),
    interval: formatForecastInterval(chinaTeam.interval_80)
  });
  document.querySelector("#forecastChinaDrivers").innerHTML = chinaTeam.drivers.map(renderForecastDriver).join("");
  document.querySelector("#forecastChinaRivals").innerHTML = edition.china.rival_ids
    .map((teamId) => renderForecastRival(getForecastTeam(edition, teamId), chinaTeam))
    .join("");
  document.querySelector("#forecastChinaSensitivity").innerHTML = [
    renderForecastSensitivity(ft("china.youthScenario"), edition.china.sensitivity.youth_plus_one_sd),
    renderForecastSensitivity(ft("china.overseasScenario"), edition.china.sensitivity.overseas_minutes_plus_25_percent)
  ].join("");
}

function renderForecastPlayerContext(edition) {
  const context = state.forecast.player_context;
  const selected = getForecastPlayerContext(state.forecastContextTeam);
  const selector = document.querySelector("#forecastContextTeam");
  selector.innerHTML = edition.teams.map((team) =>
    `<option value="${escapeHtml(team.team_id)}">${escapeHtml(forecastTeamName(team))}</option>`
  ).join("");
  selector.value = state.forecastContextTeam;
  replaceQueryParams({ team: state.forecastContextTeam });
  document.querySelector("#forecastContextMeta").textContent = ft("context.meta", {
    date: formatDate(context.reviewed_at),
    covered: context.teams.filter((team) => team.eligibility.status !== "not-reviewed" || team.development.status !== "not-reviewed").length,
    total: context.teams.length
  });
  document.querySelector("#forecastContextHorizon").textContent = ft(
    edition.year <= 2034 ? `context.horizon${edition.year}` : "context.horizonLong",
    { year: edition.year }
  );
  document.querySelector("#forecastContextCards").innerHTML = ["eligibility", "development"].map((key) => {
    const note = selected[key];
    const sources = note.source_ids.map((id) => context.sources.find((source) => source.id === id));
    return `
      <article class="forecast-driver-card">
        <h3>${escapeHtml(ft(`context.${key}`))}</h3>
        <span class="chip">${escapeHtml(ft(`context.${note.status}`))}</span>
        <p>${escapeHtml(note.summary ? localizeText(note.summary) : ft("context.notReviewed"))}</p>
        ${note.evidence_date ? `<p class="section-note">${escapeHtml(ft("context.evidenceDate", { date: formatDate(note.evidence_date) }))}</p>` : ""}
        <div class="source-link-grid">
          ${sources.map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.label)} ↗</a>`).join("")}
        </div>
      </article>
    `;
  }).join("");
}

function renderForecastBacktest() {
  document.querySelector("#forecastBacktestBody").innerHTML = state.forecast.backtest
    .map(
      (row) => `
        <tr class="${row.lead_years === getForecastEdition()?.lead_years ? "is-current" : ""}">
          <td>${row.lead_years} ${state.language === "en" ? "years" : "年"}</td>
          <td>${row.sample_size}</td>
          <td>${Math.round(row.senior_weight * 100)}% / ${Math.round(row.pipeline_weight * 100)}%</td>
          <td>${row.senior_baseline.brier.toFixed(4)}</td>
          <td>${row.combined.brier.toFixed(4)}</td>
          <td>${row.combined.log_loss.toFixed(4)}</td>
        </tr>
      `
    )
    .join("");
  document.querySelector("#forecastSourceGrid").innerHTML = state.forecast.sources
    .map(
      (source) => `
        <a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">
          <span>${escapeHtml(source.label)}</span>
          <small>${escapeHtml(formatDate(source.checked_at))} ↗</small>
        </a>
      `
    )
    .join("");
}

function renderForecastPage() {
  renderForecastStaticCopy();
  if (!state.forecast?.editions?.length) {
    document.querySelector("#forecastPageContent").innerHTML = `<div class="empty-state">${escapeHtml(ft("empty"))}</div>`;
    return;
  }
  const edition = getForecastEdition();
  renderForecastHero();
  renderForecastYearTabs();
  renderForecastEditionContext(edition);
  renderForecastExpectedField(edition);
  renderForecastRanking(edition);
  renderForecastChina(edition);
  renderForecastPlayerContext(edition);
  renderForecastBacktest();
}

function getSpainSystemPayload() {
  return (
    state.overview?.spain_football_system ?? {
      checked_at: null,
      pyramids: [],
      placements: [],
      contract_types: [],
      source_links: []
    }
  );
}

function getSpainLayerMap(payload) {
  const layers = new Map();
  for (const pyramid of payload.pyramids ?? []) {
    for (const layer of pyramid.layers ?? []) {
      layers.set(layer.id, { ...layer, pyramidId: pyramid.id, pyramidName: pyramid.name });
    }
  }
  return layers;
}

function getSpainPlayerHref(placement) {
  if (placement.player_id) return buildPlayerDetailUrl(placement.player_id);
  if (placement.featured_record_id) return "./overseas.html?country=China%20PR";
  return "";
}

function getSpainPlayerLabel(placement) {
  if (placement.player_id) {
    const player = state.enrichedPlayers.find((item) => item.id === placement.player_id);
    if (player) return getPlayerPrimaryName(player);
  }
  return state.language === "en" ? placement.name : placement.local_name || placement.name;
}

function getSpainContractLabel(payload, contractType) {
  const match = (payload.contract_types ?? []).find((item) => item.id === contractType);
  return match ? localizeText(match.label) : contractType;
}

function initializeSpainSystemPage() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("pyramid");
  const payload = getSpainSystemPayload();
  if ((payload.pyramids ?? []).some((pyramid) => pyramid.id === requested) || requested === "all") {
    state.spainPyramidFilter = requested;
  }
  const filters = document.querySelector("#spainPlayerFilters");
  if (filters && !filters.dataset.bound) {
    filters.dataset.bound = "true";
    filters.addEventListener("change", (event) => {
      if (event.target.id !== "spainPyramidFilter") return;
      state.spainPyramidFilter = event.target.value;
      replaceQueryParams({ pyramid: state.spainPyramidFilter === "all" ? null : state.spainPyramidFilter });
      renderSpainSystemPage();
    });
  }
}

function isOpenSpainCount(value) {
  return /[–~]|起|约/.test(value);
}

function renderSpainWorldCupSelection(payload) {
  const block = payload.u17_world_cup_2026;
  const section = document.querySelector("#spainWorldCup");
  const head = document.querySelector("#spainWorldCupHead");
  const body = document.querySelector("#spainWorldCupBody");
  if (!section || !head || !body) return;
  section.hidden = !block;
  if (!block) return;
  const note = document.querySelector("#spainWorldCupNote");
  if (note) {
    note.textContent = `${localizeText(block.summary)} ${t("spain.worldCup.checked", { date: formatDate(block.checked_at) })}`;
  }
  head.innerHTML = `<tr>
    <th>${escapeHtml(t("spain.u19.player"))}</th>
    <th>${escapeHtml(t("spain.worldCup.club"))}</th>
    <th>${escapeHtml(t("spain.worldCup.afc"))}</th>
    <th>${escapeHtml(t("spain.worldCup.camp"))}</th>
    <th>${escapeHtml(t("spain.worldCup.note"))}</th>
  </tr>`;
  body.innerHTML = (block.rows ?? [])
    .map((row) => {
      const player = getPlayerById(row.player_id);
      const label = player ? getPlayerPrimaryName(player) : row.local_name;
      return `<tr>
        <td>${player ? renderPlayerLink(player) : escapeHtml(label)}</td>
        <td>${escapeHtml(localizeText(row.spain_club))}</td>
        <td>${escapeHtml(localizeText(row.afc_u17_2026))}</td>
        <td>${escapeHtml(t(row.world_cup_camp ? "spain.worldCup.selected" : "spain.worldCup.notSelected"))}</td>
        <td>${escapeHtml(localizeText(row.note))}</td>
      </tr>`;
    })
    .join("");
  const extra = document.querySelector("#spainWorldCupExtra");
  if (extra) {
    const related = (block.related ?? []).map((item) => `<li>${escapeHtml(localizeText(item))}</li>`).join("");
    extra.innerHTML = `
      <article class="stack-card">
        ${related ? `<ul class="mini-bullet-list">${related}</ul>` : ""}
        <p><a class="inline-link" href="./tournament.html?id=fifa-u17-world-cup-2026">${escapeHtml(t("spain.worldCup.topicLink"))}</a></p>
        <div class="pill-row">${renderLinkPills(block.sources ?? [])}</div>
      </article>
    `;
  }
}

function renderSpainU19Table(payload, layerMap) {
  const table = payload.u19_table;
  const note = document.querySelector("#spainU19Note");
  const head = document.querySelector("#spainU19Head");
  const body = document.querySelector("#spainU19Body");
  if (!table || !head || !body) return;
  if (note) note.textContent = localizeText(table.note);
  head.innerHTML = `<tr>
    <th>${escapeHtml(t("spain.u19.layer"))}</th>
    <th>${escapeHtml(t("spain.u19.player"))}</th>
    <th>${escapeHtml(t("spain.u19.age"))}</th>
    <th>${escapeHtml(t("spain.u19.club"))}</th>
    <th>${escapeHtml(t("spain.u19.season"))}</th>
    <th>${escapeHtml(t("spain.u19.appearances"))}</th>
    <th>${escapeHtml(t("spain.u19.goals"))}</th>
  </tr>`;
  body.innerHTML = (table.rows ?? [])
    .map((row) => {
      const layer = layerMap.get(row.layer_id);
      const href = getSpainPlayerHref(row);
      const label = state.language === "en" ? row.name : row.local_name || row.name;
      const nameCell = href
        ? `<a class="inline-link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
        : escapeHtml(label);
      const appearances = row.appearances;
      const appearanceCell = isOpenSpainCount(appearances)
        ? `<span class="spain-count-open">${escapeHtml(appearances)}</span>`
        : escapeHtml(appearances);
      const goals = localizeText(row.goals);
      const goalCell = isOpenSpainCount(goals)
        ? `<span class="spain-count-open">${escapeHtml(goals)}</span>`
        : escapeHtml(goals);
      return `<tr>
        <td>${escapeHtml(layer ? localizeText(layer.name) : row.layer_id)}</td>
        <td>${nameCell}</td>
        <td>${escapeHtml(row.age)}</td>
        <td>${escapeHtml(localizeText(row.club))}</td>
        <td>${escapeHtml(row.season)}</td>
        <td>${appearanceCell}</td>
        <td>${goalCell}</td>
      </tr>`;
    })
    .join("");
}

function renderSpainHonorCensus(payload) {
  const census = payload.honor_census;
  const note = document.querySelector("#spainHonorCensusNote");
  const head = document.querySelector("#spainHonorCensusHead");
  const body = document.querySelector("#spainHonorCensusBody");
  if (!census || !head || !body) return;
  if (note) note.textContent = localizeText(census.note);
  const pathways = new Map((census.pathways ?? []).map((pathway) => [pathway.id, pathway]));
  head.innerHTML = `<tr>
    <th>${escapeHtml(t("spain.census.player"))}</th>
    <th>${escapeHtml(t("spain.census.pathway"))}</th>
    <th>${escapeHtml(t("spain.census.club"))}</th>
    <th>${escapeHtml(t("spain.census.debut"))}</th>
    <th>${escapeHtml(t("spain.census.apps"))}</th>
    <th>${escapeHtml(t("spain.census.goals"))}</th>
    <th>${escapeHtml(t("spain.census.status"))}</th>
    <th>${escapeHtml(t("spain.census.check"))}</th>
  </tr>`;
  body.innerHTML = (census.players ?? [])
    .map((player) => {
      const pathway = pathways.get(player.pathway_id);
      const href = getSpainPlayerHref(player);
      const label = state.language === "en" ? player.name : player.local_name;
      const checkLabels = {
        "needs-review": state.language === "en" ? "Sheet only" : "仅编译表",
        conflict: state.language === "en" ? "Conflicts with placed count" : "与已核场次冲突",
        "mixed-source": state.language === "en" ? "Same public count" : "与公开口径同向"
      };
      const nameCell = href
        ? `<a class="inline-link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
        : escapeHtml(label);
      return `<tr>
        <td>${nameCell}</td>
        <td>${escapeHtml(pathway ? localizeText(pathway.label) : player.pathway_id)}</td>
        <td>${escapeHtml(localizeText(player.debut_club))}</td>
        <td>${escapeHtml(`${player.debut_date} · ${player.debut_age}`)}</td>
        <td>${escapeHtml(player.compiler_appearances)}</td>
        <td>${escapeHtml(player.compiler_goals)}</td>
        <td>${escapeHtml(player.compiler_status)}</td>
        <td>${escapeHtml(checkLabels[player.verification_status] || player.verification_status)}</td>
      </tr>`;
    })
    .join("");
}

function renderSpainDevelopmentDesign(design) {
  const intro = document.querySelector("#spainDevelopmentIntro");
  if (!intro) return;
  const comparison = document.querySelector("#spainComparison");
  if (!design) {
    intro.innerHTML = `<p class="empty-inline" role="alert">${escapeHtml(t("spain.design.unavailable"))}</p>`;
    document.querySelector("#spainDevelopmentChecked").textContent = "";
    document.querySelector("#spainPrinciplesGrid").innerHTML = "";
    comparison.hidden = true;
    return;
  }
  comparison.hidden = false;
  const sources = new Map(design.sources.map((source, index) => [source.id, { ...source, number: index + 1 }]));
  const renderReferences = (ids) => `<span class="spain-source-refs">${ids.map((id) => {
    const source = sources.get(id);
    const label = t("spain.design.sourceLink", {
      number: source.number,
      label: localizeText(source.label)
    });
    return `<a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">[${source.number}]</a>`;
  }).join(" ")}</span>`;

  document.querySelector("#spainDevelopmentChecked").textContent = t("spain.design.checked", {
    date: formatDate(design.checked_at)
  });
  intro.innerHTML = `
    <p>${escapeHtml(localizeText(design.summary))}</p>
    <p class="spain-design-callout">${escapeHtml(localizeText(design.counterpoint))}</p>
  `;
  document.querySelector("#spainPrinciplesGrid").innerHTML = design.principles.map((principle) => `
    <article class="stack-card">
      <h3>${escapeHtml(localizeText(principle.title))}</h3>
      <dl class="spain-principle-facts">
        ${["rule", "benefit", "risk"].map((field) => `
          <div>
            <dt>${escapeHtml(t(`spain.design.${field}`))}</dt>
            <dd>${escapeHtml(localizeText(principle[field]))}</dd>
          </div>
        `).join("")}
      </dl>
      <p class="small-note">${escapeHtml(t("spain.design.citations"))} ${renderReferences(principle.source_ids)}</p>
    </article>
  `).join("");
  document.querySelector("#spainComparisonScope").textContent = localizeText(design.scope_note);
  for (const [name, fields, sourceField] of [
    ["Formats", ["formats", "competition"], "format_source_ids"],
    ["Pathways", ["youth", "reserves", "tradeoff"], "pathway_source_ids"]
  ]) {
    document.querySelector(`#spain${name}Head`).innerHTML = `<tr>
      ${["country", ...fields].map((field) => `<th scope="col">${escapeHtml(t(`spain.comparison.${field}`))}</th>`).join("")}
    </tr>`;
    document.querySelector(`#spain${name}Body`).innerHTML = design.comparisons.map((country) => `<tr>
      <th scope="row">${escapeHtml(localizeText(country.country))}${renderReferences(country[sourceField])}</th>
      ${fields.map((field) => `<td>${escapeHtml(localizeText(country[field]))}</td>`).join("")}
    </tr>`).join("");
  }
  document.querySelector("#spainFormatAnalysis").textContent = localizeText(design.format_analysis);
  const japan = design.japan_pathway;
  document.querySelector("#spainJapanDetails").innerHTML = `
    <dl class="spain-principle-facts spain-japan-facts">
      ${["boundary", "shared_competitions", "bridges", "assessment", "cohort_example"].map((field) => `
        <div>
          <dt>${escapeHtml(t(`spain.japan.${field}`))}</dt>
          <dd>${escapeHtml(localizeText(japan[field]))}</dd>
        </div>
      `).join("")}
    </dl>
    <p class="small-note">${escapeHtml(t("spain.design.citations"))} ${renderReferences(japan.source_ids)}</p>
  `;
  document.querySelector("#spainDesignConclusion").textContent = localizeText(design.conclusion);
  document.querySelector("#spainDesignSources").innerHTML = design.sources.map((source) => `
    <li>
      <a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(localizeText(source.label))}</a>
      <p class="small-note">${escapeHtml(t("pathways.sourceChecked", { date: formatDate(source.checked_at) }))}</p>
      <p>${escapeHtml(localizeText(source.note))}</p>
    </li>
  `).join("");
}

function renderSpainSystemPage() {
  const payload = getSpainSystemPayload();
  const layerMap = getSpainLayerMap(payload);
  const placements = payload.placements ?? [];
  const uniquePlayers = new Set(
    placements.map((placement) => placement.player_id || placement.featured_record_id || placement.local_name)
  );
  const heroStats = document.querySelector("#spainHeroStats");
  if (heroStats) {
    heroStats.innerHTML = `
      <p class="eyebrow">${escapeHtml(t("spain.meta.eyebrow"))}</p>
      <h2>${escapeHtml(t("spain.meta.coverage", {
        layers: layerMap.size,
        players: uniquePlayers.size,
        placements: placements.length
      }))}</h2>
      <p class="hero-side-note">${escapeHtml(t("spain.meta.checked", { date: formatDate(payload.checked_at) }))}</p>
      <p class="hero-side-note">${escapeHtml(localizeText(payload.scope_note))}</p>
    `;
  }
  renderSpainDevelopmentDesign(payload.development_design);
  const contractGrid = document.querySelector("#spainContractGrid");
  if (contractGrid) {
    contractGrid.innerHTML = (payload.contract_types ?? [])
      .map(
        (contractType) => `
          <article class="stack-card">
            <h3>${escapeHtml(localizeText(contractType.label))}</h3>
            <p>${escapeHtml(localizeText(contractType.detail))}</p>
          </article>
        `
      )
      .join("");
  }
  const pyramidGrid = document.querySelector("#spainPyramidGrid");
  if (pyramidGrid) {
    pyramidGrid.innerHTML = (payload.pyramids ?? [])
      .map((pyramid) => {
        const cards = (pyramid.layers ?? [])
          .map((layer) => {
            const layerPlacements = placements.filter((placement) => placement.layer_id === layer.id);
            const names = [...new Set(layerPlacements.map((placement) => getSpainPlayerLabel(placement)))];
            const firstId = layerPlacements[0]?.id;
            return `
              <article class="system-card" id="${escapeHtml(layer.id)}">
                <div class="chip-row">
                  <span class="chip">${escapeHtml(t("spain.pyramid.tier", { tier: layer.tier }))}</span>
                  <span class="chip">${escapeHtml(t("spain.pyramid.count", { count: layerPlacements.length }))}</span>
                </div>
                <h3>${
                  firstId
                    ? `<a class="inline-link" href="#${escapeHtml(firstId)}">${escapeHtml(localizeText(layer.name))}</a>`
                    : escapeHtml(localizeText(layer.name))
                }</h3>
                <p>${escapeHtml(localizeText(layer.stable_structure))}</p>
                <p class="small-note">${escapeHtml(names.length ? names.join(" · ") : t("pathways.noPlayers"))}</p>
              </article>
            `;
          })
          .join("");
        return `
          <section class="spain-pyramid-block">
            <div class="section-head">
              <div>
                <p class="eyebrow">${escapeHtml(pyramid.id.toUpperCase())}</p>
                <h3>${escapeHtml(localizeText(pyramid.name))}</h3>
              </div>
            </div>
            <p class="section-note">${escapeHtml(localizeText(pyramid.summary))}</p>
            <div class="system-card-grid">${cards}</div>
          </section>
        `;
      })
          .join("");
  }
  renderSpainWorldCupSelection(payload);
  renderSpainU19Table(payload, layerMap);
  renderSpainHonorCensus(payload);
  const filters = document.querySelector("#spainPlayerFilters");
  if (filters) {
    filters.innerHTML = `
      <label class="filter-item">
        <span>${escapeHtml(t("spain.players.filter"))}</span>
        <select id="spainPyramidFilter">
          <option value="all">${escapeHtml(t("spain.players.filterAll"))}</option>
          ${(payload.pyramids ?? [])
            .map((pyramid) => `<option value="${escapeHtml(pyramid.id)}">${escapeHtml(localizeText(pyramid.name))}</option>`)
            .join("")}
        </select>
      </label>
    `;
  }
  const select = document.querySelector("#spainPyramidFilter");
  if (select) select.value = state.spainPyramidFilter;
  const filtered = placements.filter((placement) => {
    if (state.spainPyramidFilter === "all") return true;
    return layerMap.get(placement.layer_id)?.pyramidId === state.spainPyramidFilter;
  });
  const meta = document.querySelector("#spainPlayerMeta");
  if (meta) meta.textContent = t("spain.players.meta", { count: filtered.length });
  const head = document.querySelector("#spainPlayerHead");
  const body = document.querySelector("#spainPlayerBody");
  const empty = document.querySelector("#spainPlayerEmpty");
  if (head) {
    head.innerHTML = `<tr>
      <th>${escapeHtml(t("spain.table.player"))}</th>
      <th>${escapeHtml(t("spain.table.layer"))}</th>
      <th>${escapeHtml(t("spain.table.club"))}</th>
      <th>${escapeHtml(t("spain.table.season"))}</th>
      <th>${escapeHtml(t("spain.table.contract"))}</th>
      <th>${escapeHtml(t("spain.table.status"))}</th>
      <th>${escapeHtml(t("spain.table.note"))}</th>
    </tr>`;
  }
  if (body) {
    body.innerHTML = filtered
      .map((placement) => {
        const layer = layerMap.get(placement.layer_id);
        const href = getSpainPlayerHref(placement);
        const label = getSpainPlayerLabel(placement);
        const nameCell = href
          ? `<a class="inline-link" href="${escapeHtml(href)}">${escapeHtml(label)}</a>`
          : escapeHtml(label);
        return `<tr id="${escapeHtml(placement.id)}">
          <td>${nameCell}</td>
          <td>${escapeHtml(layer ? localizeText(layer.name) : placement.layer_id)}</td>
          <td>${escapeHtml(placement.club)}</td>
          <td>${escapeHtml(placement.season)}</td>
          <td>${escapeHtml(getSpainContractLabel(payload, placement.contract_type))}</td>
          <td>${escapeHtml(t(`spain.status.${placement.appearance_status}`))}</td>
          <td>${escapeHtml(localizeText(placement.note))}</td>
        </tr>`;
      })
      .join("");
  }
  if (empty) {
    empty.hidden = filtered.length > 0;
    empty.textContent = t("spain.players.empty");
  }
  const sources = document.querySelector("#spainSources");
  if (sources) {
    sources.innerHTML = (payload.source_links ?? [])
      .map(
        (source) => `
          <article class="stack-card">
            <h3>${escapeHtml(source.label)}</h3>
            <p class="small-note">${escapeHtml(t("pathways.sourceChecked", { date: formatDate(source.checked_at) }))}</p>
            <a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.url)}</a>
          </article>
        `
      )
      .join("");
  }
}

function getWomenFootballPayload() {
  return (
    state.overview?.women_football ?? {
      checked_at: null,
      summary: { zh: "", en: "" },
      scope_note: { zh: "", en: "" },
      u17_world_cup: { editions: [], china_2026: { matches: [] }, morocco_2027: { qualifying_draws: [], qualified: [] } },
      big_five_leagues: [],
      other_leagues: [],
      players: [],
      source_links: []
    }
  );
}

function womenLeagueMap(payload) {
  return new Map(
    [...(payload.big_five_leagues ?? []), ...(payload.other_leagues ?? [])].map((league) => [league.id, league])
  );
}

function womenStageRows(payload) {
  return (payload.players ?? []).flatMap((player) =>
    (player.stages ?? []).map((stage) => ({ ...stage, player }))
  );
}

function initializeWomenPage() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("bucket");
  const allowed = ["all", "big-five", "europe-other", "americas", "oceania"];
  if (allowed.includes(requested)) state.womenBucketFilter = requested;
  const filters = document.querySelector("#womenPlayerFilters");
  if (filters && !filters.dataset.bound) {
    filters.dataset.bound = "true";
    filters.addEventListener("change", (event) => {
      if (event.target.id !== "womenBucketFilter") return;
      state.womenBucketFilter = event.target.value;
      replaceQueryParams({ bucket: state.womenBucketFilter === "all" ? null : state.womenBucketFilter });
      renderWomenPage();
    });
  }
}

function renderWomenPage() {
  const payload = getWomenFootballPayload();
  const leagues = womenLeagueMap(payload);
  const rows = womenStageRows(payload);
  const editions = payload.u17_world_cup?.editions ?? [];
  const hero = document.querySelector("#womenHeroStats");
  if (hero) {
    hero.innerHTML = `
      <p class="eyebrow">${escapeHtml(t("women.meta.eyebrow"))}</p>
      <h2>${escapeHtml(t("women.meta.coverage", {
        editions: editions.length,
        players: (payload.players ?? []).length,
        stages: rows.length
      }))}</h2>
      <p class="hero-side-note">${escapeHtml(t("women.meta.checked", { date: formatDate(payload.checked_at) }))}</p>
      <p class="hero-side-note">${escapeHtml(localizeText(payload.scope_note))}</p>
    `;
  }

  const editionNote = document.querySelector("#womenEditionNote");
  if (editionNote) editionNote.textContent = localizeText(payload.u17_world_cup?.summary);
  const editionBody = document.querySelector("#womenEditionBody");
  if (editionBody) {
    editionBody.innerHTML = editions
      .map((edition) => {
        const finalCell = edition.status === "completed"
          ? `${edition.champion} ${edition.final_score} ${edition.runner_up}`
          : t(`women.status.${edition.status}`);
        return `<tr>
          <td>${escapeHtml(String(edition.year))}</td>
          <td>${escapeHtml(edition.host)}</td>
          <td>${escapeHtml(t(`women.status.${edition.status}`))}</td>
          <td>${escapeHtml(finalCell)}</td>
          <td>${escapeHtml(t(`women.china.${edition.china_stage}`))} · ${escapeHtml(localizeText(edition.china_summary))}</td>
        </tr>`;
      })
      .join("");
  }

  const morocco2027 = payload.u17_world_cup?.morocco_2027;
  const drawNote = document.querySelector("#womenDrawNote");
  if (drawNote && morocco2027) {
    const qualified = (morocco2027.qualified ?? []).map((entry) => entry.team).join(" · ");
    drawNote.textContent = `${t("women.draw.finals")} ${localizeText(morocco2027.finals_draw?.note)} ${t("women.draw.qualified")}: ${qualified}`;
  }
  const drawBody = document.querySelector("#womenDrawBody");
  if (drawBody) {
    drawBody.innerHTML = (morocco2027?.qualifying_draws ?? [])
      .map((path) => {
        const groups = (path.groups ?? [])
          .map((group) => `${group.id}: ${group.teams.join(", ")}`)
          .join(" · ");
        const detail = groups || localizeText(path.note) || localizeText(path.qualification_rule);
        return `<tr>
          <td>${escapeHtml(localizeText(path.tournament) || path.confederation)}</td>
          <td>${escapeHtml(t(`women.draw.status.${path.status}`))}</td>
          <td>${escapeHtml(detail)}</td>
        </tr>`;
      })
      .join("");
  }

  const china = payload.u17_world_cup?.china_2026;
  const matchNote = document.querySelector("#womenMatchNote");
  if (matchNote && china) {
    matchNote.textContent = `${t("women.matches.groupLine", {
      rank: china.rank,
      played: china.played,
      won: china.won,
      goalsFor: china.goals_for,
      goalsAgainst: china.goals_against,
      points: china.points
    })} ${localizeText(china.note)}`;
  }
  const matchBody = document.querySelector("#womenMatchBody");
  if (matchBody) {
    matchBody.innerHTML = (china?.matches ?? [])
      .map((match) => `<tr>
        <td>${escapeHtml(formatDate(match.date))}</td>
        <td>${escapeHtml(t(`women.stage.${match.stage}`))}</td>
        <td>${escapeHtml(match.opponent)}</td>
        <td>${escapeHtml(match.played ? match.scoreline : t("women.matches.unplayed"))}</td>
        <td>${escapeHtml(localizeText(match.scorers))}</td>
      </tr>`)
      .join("");
  }

  const leagueGrid = document.querySelector("#womenLeagueGrid");
  if (leagueGrid) {
    const cards = (list, chip) =>
      (list ?? [])
        .map(
          (league) => `
            <article class="system-card" id="${escapeHtml(league.id)}">
              <div class="chip-row"><span class="chip">${escapeHtml(chip)}</span></div>
              <h3>${escapeHtml(localizeText(league.name))}</h3>
              <p>${escapeHtml(localizeText(league.stable_structure))}</p>
            </article>
          `
        )
        .join("");
    leagueGrid.innerHTML = `${cards(payload.big_five_leagues, t("women.leagues.bigFive"))}${cards(payload.other_leagues, t("women.leagues.other"))}`;
  }

  const filters = document.querySelector("#womenPlayerFilters");
  if (filters) {
    filters.innerHTML = `
      <label class="filter-item">
        <span>${escapeHtml(t("women.players.filter"))}</span>
        <select id="womenBucketFilter">
          <option value="all">${escapeHtml(t("women.players.filterAll"))}</option>
          ${["big-five", "europe-other", "americas", "oceania"]
            .map((bucket) => `<option value="${bucket}">${escapeHtml(t(`women.bucket.${bucket}`))}</option>`)
            .join("")}
        </select>
      </label>
    `;
  }
  const select = document.querySelector("#womenBucketFilter");
  if (select) select.value = state.womenBucketFilter;
  const filtered = rows.filter((row) => state.womenBucketFilter === "all" || row.bucket === state.womenBucketFilter);
  const meta = document.querySelector("#womenPlayerMeta");
  if (meta) meta.textContent = t("women.players.meta", { count: filtered.length });
  const head = document.querySelector("#womenPlayerHead");
  const body = document.querySelector("#womenPlayerBody");
  if (head) {
    head.innerHTML = `<tr>
      <th>${escapeHtml(t("women.players.player"))}</th>
      <th>${escapeHtml(t("women.players.league"))}</th>
      <th>${escapeHtml(t("women.players.club"))}</th>
      <th>${escapeHtml(t("women.players.season"))}</th>
      <th>${escapeHtml(t("women.players.status"))}</th>
      <th>${escapeHtml(t("women.players.note"))}</th>
    </tr>`;
  }
  if (body) {
    body.innerHTML = filtered
      .map((row) => {
        const league = leagues.get(row.league_id);
        const name = state.language === "en" ? row.player.name_en : row.player.name_zh;
        const club = row.club || t("women.players.clubOpen");
        return `<tr id="${escapeHtml(row.id)}">
          <td>${escapeHtml(name)}</td>
          <td>${escapeHtml(league ? localizeText(league.name) : row.league_id)}</td>
          <td>${escapeHtml(club)}</td>
          <td>${escapeHtml(localizeText(row.season))}</td>
          <td>${escapeHtml(t(`women.bucket.${row.bucket}`))} · ${escapeHtml(t(`women.appearance.${row.appearance_status}`))} · ${escapeHtml(t(`women.verify.${row.verification_status}`))}</td>
          <td>${escapeHtml(localizeText(row.note))}</td>
        </tr>`;
      })
      .join("");
  }

  const sources = document.querySelector("#womenSources");
  if (sources) {
    sources.innerHTML = (payload.source_links ?? [])
      .map(
        (source) => `
          <article class="stack-card">
            <h3>${escapeHtml(source.label)}</h3>
            <p class="small-note">${escapeHtml(t("pathways.sourceChecked", { date: formatDate(source.checked_at) }))}</p>
            <a class="inline-link" href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.url)}</a>
          </article>
        `
      )
      .join("");
  }
}

