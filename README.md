# HappyEnglish

> 基于 Tsukuyomi 阅读器二次开发的本机英语学习应用：中文小说 AI 中译英、词典卡、中英短语联动、统一声线听书，以及爱听写式的词汇与听力练习。

## 构建与运行

```powershell
bun install
docker compose up -d postgres kokoro-tts
bun run dictionary:import
bun run dictionary:import-ipa
bun run start   # 日常使用：生产构建，产物过期时自动重新构建
bun run dev     # 开发：Vite 开发服务器 + 热更新（与 start 共用端口，不能同时运行）
```

本机服务默认使用 PostgreSQL `127.0.0.1:5433`、Bun API `127.0.0.1:8791`、网页 `localhost:9000` 和 Kokoro `127.0.0.1:8880`。大型词典与音频位于 `data/`，不提交到 Git。桌面启动器 `scripts/start-happyenglish.ps1` 走 `bun run start`，详见 [`docs/tech/部署指南.md`](docs/tech/部署指南.md)。

## 架构概览

- **技术栈**：Vue 3、Quasar、PrimeVue、Pinia、Bun、PostgreSQL 16、Kokoro-FastAPI
- **架构模式**：SPA + 本机 Bun API + PostgreSQL + 单并发 GPU 媒体队列
- **核心模块**：书库与翻译、ECDICT 词典、可校验中英对齐、词典发音、统一声线听书、练习（词书、单词听写、FSRS 复习、精听、专项听写、打字、学习计划、词汇量测试、AI 小故事）
- **导航**：主导航“练习”（`/practice`）取代原“词库”入口；原词库页 `/vocabulary` 保留为“阅读词库”
- **详细设计**：见 [`docs/tech/技术架构文档.md`](docs/tech/技术架构文档.md)

```mermaid
flowchart LR
  UI[Vue 阅读器] --> API[Bun 本机 API]
  API --> DB[(PostgreSQL)]
  API --> Q[单并发媒体队列]
  Q --> TTS[Kokoro GPU]
  Q --> FS[data/audio]
  PR[Vue 练习] --> PAPI["/api/practice"]
  PAPI --> DB
  PAPI --> SP[练习语音按需合成]
  SP --> TTS
  SP --> FS
  DICT[ECDICT + IPA] --> DB
  PR -. AI 小故事 / 例句 .-> LLM[用户配置的模型]
```

```text
Vue 阅读器 → Bun 本机 API → PostgreSQL
                         ↘ 单并发媒体队列 → Kokoro GPU → data/audio
Vue 练习 → /api/practice → PostgreSQL（词书、学习记录、会话、精听、计划）
                        ↘ 练习语音按需合成 → Kokoro GPU → data/audio/practice-speech
Vue 练习 ┄ AI 小故事 / 例句 ┄→ 用户配置的模型（浏览器直接调用）
ECDICT + IPA ───────────────────────────→ PostgreSQL
```

## 目录结构与模块映射

词库模块：`src/pages/VocabularyPage.vue`、`src/pages/vocabulary-page.css`、`src/stores/vocabulary.ts`、`server/vocabulary-service.ts`；已实现雅思词库选择、搜索、学习进度、待学习/已掌握分组与词形高亮过滤。阅读词卡可直接更新共享掌握状态；章节接口统一返回数字词条编号，测试见 `src/__tests__/vocabulary-store.test.ts`、`src/__tests__/learning-vocabulary-mastery.test.ts`。2026-11-28 起主导航入口改为“练习”，词库页保留为“阅读词库”；掌握状态改存本机数据库 `learner_words`（与练习共用），浏览器只保留副本与待同步的修改。

练习模块：服务端 `server/practice/<领域>/` + `server/practice/routes/`，前端 `src/pages/practice-page/`（视图）、`src/pages/practice-session/`（会话）、`src/services/practice/`（纯引擎）、`src/composables/practice/`、`src/components/practice/`，测试统一为 `src/__tests__/practice-<领域>-*.test.ts`；各领域见下表，接口见 [`docs/tech/练习模块API.md`](docs/tech/练习模块API.md)，验证见 [`docs/test/练习模块验证记录.md`](docs/test/练习模块验证记录.md)。

在技术栈和模块确定后，维护一张“模块 → 实现目录 → 测试目录 → 状态”的映射表。它是项目源码的导航入口，避免模块职责、实现位置和测试位置分散或失联。

```text
项目根目录/
├── src/                           # Vue 阅读器与练习界面、状态、服务与自动化测试
├── server/                        # Bun API、词典/对齐/听书服务、媒体任务与练习服务（practice/）
├── migrations/                    # 按版本顺序执行的 PostgreSQL 迁移
├── scripts/                       # 词典导入、开发 / 生产启动与质量工具
├── data/                          # 本地词典源和音频缓存，不提交
├── docs/                          # 需求、设计、架构、SQL 与测试记录
├── public/                        # 静态资源
└── docker-compose.yml             # PostgreSQL 与 Kokoro GPU 服务
```

| 模块            | 实现位置                                                                                             | 测试位置                                        | 状态         |
| --------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------ |
| 书库与章节 API  | `server/library-*.ts`、`src/services/library-api.ts`                                                 | `src/__tests__/`、HTTP 烟测                     | 已实现       |
| 生产模式站点服务 | `server/{production-server,web-handler,static-site,ai-proxy,build-freshness}.ts`、`src/shared/ai-proxy-path.ts`、`scripts/start-production.ts`、`scripts/start-happyenglish.ps1` | `src/__tests__/web-server.test.ts`、`docs/test/生产模式启动验证记录.md` | 已实现 |
| PostgreSQL 迁移 | `migrations/`                                                                                        | `docs/test/基础项目验证记录.md`                 | 已实现       |
| 前端书库数据层  | `src/services/`                                                                                      | `src/__tests__/`                                | 已实现       |
| 中文 TXT 导入   | `src/services/txt-book-import-service.ts`                                                            | `src/__tests__/txt-book-import-service.test.ts` | 已实现       |
| 词典与词形      | `server/dictionary-service.ts`、`scripts/import-*.ts`                                                | `src/__tests__/learning-text.test.ts`           | 已实现       |
| 中英学习对齐    | `server/learning-service.ts`、`src/services/ai/tasks/alignment-service.ts`                           | `src/__tests__/learning-text.test.ts`           | 已实现       |
| 听书与媒体队列  | `server/audiobook-service.ts`、`server/media-job-worker.ts`、`src/composables/useAudiobookPlayer.ts` | `docs/test/词典与听书验证记录.md`               | 已实现       |
| 阅读器学习交互  | `src/components/novel/`                                                                              | 页面验收                                        | 已实现       |
| 界面国际化      | `src/i18n/`（练习文案在 `src/i18n/<locale>/practice/`）、`src/constants/languages.ts`、`src/i18n/plural-rules.ts` | `docs/test/国际化验证记录.md`、`src/__tests__/practice-locale-modules.test.ts` | 九种界面语言 |
| 阅读工作台外观  | `src/css/`、`src/components/novel/`、`src/theme/tsukuyomi-preset.ts`                                 | `docs/test/界面外观验证记录.md`                 | 已实现       |
| 阅读词库掌握同步 | `src/stores/vocabulary.ts`、`src/components/novel/WordCardLearningActions.vue`                      | `vocabulary-store.test.ts`、`word-card-mastery.test.ts`、`practice-vocabulary-facade.test.ts` | 已实现 |
| 练习：契约与共享模块 | `src/models/practice*.ts`、`src/shared/{practice-words,dictionary-format,sentence-diff}.ts`、`src/constants/practice.ts`、`src/utils/{practice-dates,local-preferences}.ts` | `practice-shared-*`、`practice-sentence-diff.test.ts` | 已实现 |
| 练习：前端 API 与偏好 | `src/services/{api-client,practice-api,practice-listening-api,practice-plan-api,practice-error}.ts`、`src/services/practice/shared/`、`src/stores/practice-preferences.ts` | `practice-shared-*` | 已实现 |
| 练习：服务端入口与迁移 | `server/http-helpers.ts`、`server/practice/{practice-api-handler,route-table}.ts`、`server/practice/routes/`、`server/chapter-content-loader.ts`、`migrations/005`–`007` | `practice-shared-server-*`、HTTP 烟测 | 已实现 |
| 练习：页面外壳与学习中心 | `src/pages/PracticePage.vue`、`src/pages/PracticeSessionPage.vue`、`src/pages/practice-page/`（壳、分区导航、`hub/`、`views/PracticeHubView.vue`）、`src/composables/practice/shared/`、`src/components/practice/{PracticeAsyncState,PracticeSectionHeader,PracticePlaceholder}.vue` | `practice-shell-*`、`practice-hub-*` | 已实现 |
| 练习：词书 | `server/practice/books/`；`src/pages/practice-page/books/`、`views/PracticeBooksView.vue`、`PracticeBookDetailView.vue`、`src/components/practice/PracticeChapterPicker.vue` | `practice-books-server-*`、`practice-books-ui-*` | 已实现 |
| 练习：会话核心 | `server/practice/sessions/`；`src/services/practice/sessions/`、`src/composables/practice/sessions/`、`src/components/practice/{PracticeSessionShell,PracticeWordRow,PracticeSpeakButton}.vue` | `practice-sessions-*`、`practice-session-core-*` | 已实现 |
| 练习：单词会话、随身听与设置 | `src/pages/practice-session/words/`（含 `walkman/`）、`src/pages/practice-session/shared/settings/` | `practice-word-session-ui-*`、`practice-settings-*` | 已实现 |
| 练习：学习记录与复习 | `server/practice/learner/`；`src/pages/practice-page/{mistakes,mastery}/`、`views/Practice{Mistakes,Favorites,Mastery}View.vue` | `practice-learner-*`、`practice-lists-*` | 已实现 |
| 练习：例句、语音与统计 | `server/practice/{media,stats}/`；`src/pages/practice-page/stats/`、`views/PracticeStatsView.vue`、`src/components/practice/PracticeReviewCard.vue` | `practice-media-*`、`practice-stats-server-*`、`practice-stats-ui-*` | 已实现 |
| 练习：精听 | `server/practice/listening/`；`src/pages/practice-page/listening/`、`views/PracticeListeningView.vue`、`src/pages/practice-session/listening/`、`src/composables/practice/listening/`、`src/components/practice/{PracticeMaterialPicker,PracticeLookupText}.vue`、阅读器工具栏“精听”按钮 | `practice-listening-server-*`、`practice-listening-library-*`、`practice-listening-session-*` | 已实现 |
| 练习：专项听写 | `src/services/practice/drills/`、`src/pages/practice-page/drills/`、`views/PracticeDrillsView.vue`、`src/pages/practice-session/drill/` | `practice-drills-*` | 已实现 |
| 练习：打字 | `src/services/practice/typing/`、`src/pages/practice-page/typing/`、`views/PracticeTypingView.vue`、`src/pages/practice-session/typing/` | `practice-typing-*` | 已实现 |
| 练习：学习计划 | `server/practice/plan/`；`src/services/practice/plan/`、`src/pages/practice-page/plan/`、`views/PracticePlanView.vue` | `practice-plan-server-*`、`practice-plan-ui-*` | 已实现 |
| 练习：词汇量测试 | `server/practice/vocab-test/`；`src/pages/practice-page/vocab-test/`、`views/PracticeVocabTestView.vue`、`src/pages/practice-session/vocab-test/` | `practice-vocab-test-server-*`、`practice-vocab-test-ui-*` | 已实现 |
| 练习：AI 小故事与例句 | `server/practice/stories/`；`src/services/ai/tasks/practice-*.ts`、`src/services/ai/tasks/prompts/practice-*.ts`；`src/pages/practice-page/stories/`、`views/PracticeStoriesView.vue` | `practice-stories-server-*`、`practice-ai-*`、`practice-stories-ui-*` | 已实现 |

练习模块的测试文件都在 `src/__tests__/`，上表只写文件名前缀；测试辅助为 `practice-test-utils.ts`、`practice-fixtures.ts`。

维护规则：新增模块前先登记映射；移动模块时同步更新本表、构建配置和测试路径；完成模块后更新状态，并同步维护 `docs/design/`、`docs/tech/` 和 `docs/test/` 中的相关记录。

## 编码约定

- **文档**：按 TriCenter 风格的通用软件项目文档组织，统一维护在 `docs/`
- **数据库**：结构变更必须写入 `migrations/`，并包含 migrate up/down
- **测试**：按业务模块维护测试记录

## 外部依赖

| 依赖                   | 用途                                |
| ---------------------- | ----------------------------------- |
| Tsukuyomi / Apache-2.0 | 阅读器、书库和翻译工作台基础        |
| ECDICT 1.0.28 / MIT    | 中文释义、词形、考试标签和基础音标  |
| ipa-dict / 开放数据    | 美式 IPA 补充来源                   |
| Kokoro-FastAPI         | 本地 GPU 听书音频与时间戳、短语句子朗读、单词发音兜底 |
| 有道词典发音（在线）   | 单词发音音源；非官方开放接口，仅限本机个人使用 |
| ts-fsrs 5.4.2 / MIT    | 练习复习排期（FSRS）                |
| hyphen 1.14.1 / ISC    | 练习单词的音节切分（TeX 断字）      |

## 文档导航

- **需求与设计** → [`docs/design/`](docs/design/)
- **技术文档** → [`docs/tech/`](docs/tech/)
- **测试记录** → [`docs/test/`](docs/test/)
- **数据库脚本** → [`docs/sql/`](docs/sql/)

完整文档索引见 [`docs/README.md`](docs/README.md)
