# API设计文档

> 本文维护 API 契约；业务流程见功能设计文档，数据库字段见数据库设计文档。

## 项目状态

当前实现本机单用户书库 API，默认只监听 `127.0.0.1:8791`。Vite 开发环境以 `/api` 反向代理；因此内置与外部浏览器无需各自配置 CORS。

2026-11-28 新增练习模块 `/api/practice`（61 个端点：词书、会话、学习记录、例句与语音、统计、精听、学习计划、词汇量测试、AI 小故事），接口明细单独维护在 [练习模块API.md](./练习模块API.md)。

## 认证与权限

| 项目     | 约定                 | 状态   |
| -------- | -------------------- | ------ |
| 认证方式 | 无；仅限本机回环地址 | 已实现 |
| 权限传递 | 不适用               | 已实现 |
| 数据范围 | 单个本机书库         | 已实现 |

## 命名空间

| 命名空间        | 用途                                                       | 状态   |
| --------------- | ---------------------------------------------------------- | ------ |
| `/api`          | 本机书库数据                                               | 已实现 |
| `/api/practice` | 练习模块，见 [练习模块API.md](./练习模块API.md)            | 已实现 |

## 通用响应

成功读取返回 JSON；写入或删除成功返回 `204 No Content`。参数或数据校验失败返回 `400`，引用不存在书籍的章节写入返回 `409`。

## 通用约定

| 项目               | 约定                                                                                        | 状态   |
| ------------------ | ------------------------------------------------------------------------------------------- | ------ |
| 路径与字段命名     | 路径使用 kebab-case，JSON 字段使用 camelCase                                                | 已实现 |
| 时间格式与时区     | ISO 8601/UTC；音频时间轴使用整数毫秒                                                        | 已实现 |
| 分页参数与响应结构 | 目录按卷固定每页 10 章；学习与媒体清单按章节返回                                            | 已实现 |
| 错误码与错误响应   | `400` 参数错误、`404` 资源/音频未就绪、`409` 书籍归属冲突、`503` TTS 不可用；响应含 `error`。练习模块另带机器可读的 `code`，POST 非 JSON 返回 `415` | 已实现 |
| 幂等性与重复提交   | 章节准备按译文/声线/速度哈希复用；媒体任务按资源唯一键去重                                  | 已实现 |

## 接口清单

| 模块     | 方法           | 路径                                        | 说明                              | 状态   |
| -------- | -------------- | ------------------------------------------- | --------------------------------- | ------ |
| 书库     | GET            | `/api/books`                                | 获取书籍元数据列表                | 已实现 |
| 书库     | PUT            | `/api/books/:id`                            | 原子保存书籍与已加载章节内容      | 已实现 |
| 书库     | PATCH          | `/api/books/:id`                            | 仅更新书籍最后编辑时间            | 已实现 |
| 书库     | DELETE         | `/api/books/:id`                            | 删除书籍及章节正文                | 已实现 |
| 章节     | GET/PUT/DELETE | `/api/chapter-contents/:id`                 | 章节正文读写                      | 已实现 |
| 章节     | POST/DELETE    | `/api/chapter-contents/batch`               | 批量读取或删除章节正文            | 已实现 |
| 词典     | GET            | `/api/dictionary/lookup?word=...`           | 词形归一后读取本地词条与发音状态  | 已实现 |
| 词典     | GET            | `/api/dictionary/entries/:id/audio/:accent` | 返回已生成英式/美式单词音频       | 已实现 |
| 词典     | GET            | `/api/dictionary/pronunciation?word=&accent=` | 按实际词形取单词发音并缓存：优先有道词典发音，取不到时本地 Kokoro 合成兜底（词卡点击发音、练习单词发音） | 已实现 |
| 词库     | GET            | `/api/vocabulary/ielts`                     | 雅思词库词条（阅读高亮词库页）    | 已实现 |
| 学习数据 | GET            | `/api/learning/chapters/:id`                | 获取中英对齐与本章 IELTS 词形索引 | 已实现 |
| 学习数据 | POST           | `/api/learning/chapters/:id/prepare`        | 重建句子、词表并保存已校验对齐    | 已实现 |
| 听书     | POST           | `/api/audiobook/chapters/:id/prepare`       | 创建或复用本章音频任务            | 已实现 |
| 听书     | GET            | `/api/audiobook/chapters/:id/manifest`      | 获取片段、状态和句子时间轴        | 已实现 |
| 媒体     | GET            | `/api/media/:assetId`                       | Range 读取本地听书音频            | 已实现 |
| 任务     | GET            | `/api/jobs/:jobId`                          | 查询持久化媒体任务                | 已实现 |
| TTS      | GET            | `/api/tts/health`                           | 检查 Kokoro 服务                  | 已实现 |
| 练习     | 多种           | `/api/practice/**`                          | 练习模块 61 个端点，见 [练习模块API.md](./练习模块API.md) | 已实现 |

## 学习接口约定

- `lookup` 返回 `{ entry: null }` 表示本地词典无可靠词条，不调用 AI 补写。
- `accent` 只接受 `en-GB` 或 `en-US`；音频未完成返回 `404` 和“发音仍在准备中”。
- 对齐提交字段为 `paragraphId`、中英文字符起止位置和 `confidence`；服务端只保存范围合法且置信度不低于 `0.75` 的项。
- 听书准备请求可传 `bookId`、`voiceId`、`speed`；默认 `bf_emma`、`0.95`。章节进入时可直接读取 manifest；翻译完成后的可选生成和播放器中的“生成语音”按钮均复用该准备接口。
- manifest 中每个 segment 包含 `status`、`audioUrl` 和 sentence cues；未准备时为 `pending/processing`，失败保留可重试错误。
- `/api/media/:assetId` 支持 `Range: bytes=start-end`，返回 `206`、`Content-Range` 和 `Accept-Ranges: bytes`。

## 关键接口明细

### `PATCH /api/books/:id`

- 请求：`{ lastEdited: string }`，时间必须为可解析的 ISO 日期时间。
- 行为：只更新书籍 JSON 中的 `lastEdited`、排序字段和数据库更新时间，不上传或改写 `volumes` 与章节正文。章节翻译的正文已由 `/api/chapter-contents/:id` 独立保存，翻译收尾使用本接口避免大书重复上传整本元数据。
- 响应：成功返回 `204`；时间无效返回 `400`；书籍不存在返回 `404`。

### `GET /api/vocabulary/ielts`

- 本机单用户接口，无认证；只读现有词典中带 `ielts` 标签的词条，不触发音频生成。
- 返回 `{ entries: [{ id, headword, definitionZh }] }`，按词头排序；没有词库数据时返回空数组。
- 分组、搜索、分页在前端执行。词库选择和掌握记录的本机副本由 Pinia 管理，保存在当前浏览器 localStorage 的 `happyenglish-vocabulary-preferences`。
- 2026-11-28 起掌握记录以本机数据库 `learner_words.is_mastered` 为准（与练习模块共用）：`useVocabularyStore` 仍是同步门面，应用启动时 `hydrate()` 一次——首次把浏览器里的旧记录经 `POST /api/practice/words/mastered-entry-ids/import` 上传（成功后写入 `happyenglish-vocabulary-mastery-uploaded-v1`），再用 `GET /api/practice/words/mastered-entry-ids` 下载并与未确认的本地修改合并；之后每次修改发送 `PUT /api/practice/words/mastery { entryId, mastered }`。服务器未确认的修改存在同一 localStorage 键的 `pendingMastery` 里，下次启动重发。词卡新增“加入生词本”（`PUT /api/practice/words/favorite`）。

### `POST /api/learning/chapters/:id/prepare`

- 请求：`{ bookId, alignments?: [{ paragraphId, targetStart, targetEnd, sourceStart, sourceEnd, confidence }] }`。
- 行为：重建句子边界、词元和 IELTS 索引；只保存范围合法且 `confidence >= 0.75` 的对齐。
- 响应：`{ chapterId, sentenceCount, alignmentCount, vocabularyCount }`。

### `POST /api/audiobook/chapters/:id/prepare`

- 请求：`{ bookId, voiceId?: "bf_emma", speed?: 0.95 }`。
- 行为：复用同一译文哈希缓存；按当前片段、后续两片段、下一章首片段和单词音频的优先级入队。重复调用是幂等的，已完成片段不会重复合成；译文、声线或速度变化后使用新的缓存键。
- 响应：`AudiobookManifest`，其中 `segments[].status` 表示 `pending`、`processing`、`ready` 或 `failed`。

### `GET /api/media/:assetId`

- 行为：仅读取 `data/audio/` 下已登记的媒体文件；支持 `Range: bytes=start-end`。
- 响应：完整读取 `200`，范围读取 `206`，含 `Accept-Ranges`、`Content-Range` 与 `Content-Length`。
