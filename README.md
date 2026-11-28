# HappyEnglish

> 基于 Tsukuyomi 阅读器二次开发的本机英语学习应用：中文小说 AI 中译英、词典卡、中英短语联动与统一声线听书。

## 构建与运行

```powershell
bun install
docker compose up -d postgres kokoro-tts
bun run dictionary:import
bun run dictionary:import-ipa
bun run dev
```

本机服务默认使用 PostgreSQL `127.0.0.1:5433`、Bun API `127.0.0.1:8791` 和 Kokoro `127.0.0.1:8880`。大型词典与音频位于 `data/`，不提交到 Git。

## 架构概览

- **技术栈**：Vue 3、Quasar、PrimeVue、Pinia、Bun、PostgreSQL 16、Kokoro-FastAPI
- **架构模式**：SPA + 本机 Bun API + PostgreSQL + 单并发 GPU 媒体队列
- **核心模块**：书库与翻译、ECDICT 词典、可校验中英对齐、词典发音、统一声线听书
- **详细设计**：见 [`docs/tech/技术架构文档.md`](docs/tech/技术架构文档.md)

```mermaid
flowchart LR
  UI[Vue 阅读器] --> API[Bun 本机 API]
  API --> DB[(PostgreSQL)]
  API --> Q[单并发媒体队列]
  Q --> TTS[Kokoro GPU]
  Q --> FS[data/audio]
  DICT[ECDICT + IPA] --> DB
```

```text
Vue 阅读器 → Bun 本机 API → PostgreSQL
                         ↘ 单并发媒体队列 → Kokoro GPU → data/audio
ECDICT + IPA ───────────────────────────→ PostgreSQL
```

## 目录结构与模块映射

词库模块：`src/pages/VocabularyPage.vue`、`src/pages/vocabulary-page.css`、`src/stores/vocabulary.ts`、`server/vocabulary-service.ts`；已实现雅思词库选择、搜索、学习进度、待学习/已掌握分组与词形高亮过滤。阅读词卡可直接更新共享掌握状态；章节接口统一返回数字词条编号，测试见 `src/__tests__/vocabulary-store.test.ts`、`src/__tests__/learning-vocabulary-mastery.test.ts`。

在技术栈和模块确定后，维护一张“模块 → 实现目录 → 测试目录 → 状态”的映射表。它是项目源码的导航入口，避免模块职责、实现位置和测试位置分散或失联。

```text
项目根目录/
├── src/                           # Vue 阅读器、状态、服务与自动化测试
├── server/                        # Bun API、词典/对齐/听书服务与媒体任务
├── migrations/                    # 按版本顺序执行的 PostgreSQL 迁移
├── scripts/                       # 词典导入、开发启动与质量工具
├── data/                          # 本地词典源和音频缓存，不提交
├── docs/                          # 需求、设计、架构、SQL 与测试记录
├── public/                        # 静态资源
└── docker-compose.yml             # PostgreSQL 与 Kokoro GPU 服务
```

| 模块            | 实现位置                                                                                             | 测试位置                                        | 状态         |
| --------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------ |
| 书库与章节 API  | `server/library-*.ts`、`src/services/library-api.ts`                                                 | `src/__tests__/`、HTTP 烟测                     | 已实现       |
| PostgreSQL 迁移 | `migrations/`                                                                                        | `docs/test/基础项目验证记录.md`                 | 已实现       |
| 前端书库数据层  | `src/services/`                                                                                      | `src/__tests__/`                                | 已实现       |
| 中文 TXT 导入   | `src/services/txt-book-import-service.ts`                                                            | `src/__tests__/txt-book-import-service.test.ts` | 已实现       |
| 词典与词形      | `server/dictionary-service.ts`、`scripts/import-*.ts`                                                | `src/__tests__/learning-text.test.ts`           | 已实现       |
| 中英学习对齐    | `server/learning-service.ts`、`src/services/ai/tasks/alignment-service.ts`                           | `src/__tests__/learning-text.test.ts`           | 已实现       |
| 听书与媒体队列  | `server/audiobook-service.ts`、`server/media-job-worker.ts`、`src/composables/useAudiobookPlayer.ts` | `docs/test/词典与听书验证记录.md`               | 已实现       |
| 阅读器学习交互  | `src/components/novel/`                                                                              | 页面验收                                        | 已实现       |
| 界面国际化      | `src/i18n/`、`src/constants/languages.ts`                                                            | `docs/test/国际化验证记录.md`                   | 九种界面语言 |
| 阅读工作台外观  | `src/css/`、`src/components/novel/`                                                                  | `docs/test/界面外观验证记录.md`                 | 已实现       |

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
| Kokoro-FastAPI         | 本地 GPU 单词发音、听书音频与时间戳 |

## 文档导航

- **需求与设计** → [`docs/design/`](docs/design/)
- **技术文档** → [`docs/tech/`](docs/tech/)
- **测试记录** → [`docs/test/`](docs/test/)
- **数据库脚本** → [`docs/sql/`](docs/sql/)

完整文档索引见 [`docs/README.md`](docs/README.md)
