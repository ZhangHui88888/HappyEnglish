# 练习模块 API

> 本文维护练习模块 `/api/practice` 的接口契约（2026-11-28，共 61 个端点）。业务流程见[功能设计文档](../design/功能设计文档.md)，表结构见[数据库设计文档](./数据库设计文档.md)，通用约定见 [API设计文档](./API设计文档.md)。
>
> 前端契约类型：`src/models/practice.ts`、`practice-listening.ts`、`practice-plan.ts`；客户端：`src/services/practice-api.ts`（`PracticeApi`）、`practice-listening-api.ts`（`PracticeListeningApi`）、`practice-plan-api.ts`（`PracticePlanApi`），每个函数对应下表一个端点。

## 通用约定

| 项目       | 约定                                                                                                                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 认证       | 无；与书库 API 一样只监听回环地址，本机单用户                                                                                                                                                                         |
| 入口       | `server/practice/practice-api-handler.ts` 在学习接口之后注册，只认领 `/api/practice/**`；没有匹配的方法或路径交回书库分发链（普通 404）                                                                               |
| 请求体     | JSON。**所有 POST 必须带 `Content-Type: application/json`，否则 415**（防跨站请求伪造，见技术架构文档）；没有业务参数的 POST 也发送 `{}`                                                                            |
| 字段与日期 | JSON 用 camelCase；日期 `YYYY-MM-DD`，按天统计的接口都由客户端传本地日历日 `localDate`，服务端不从 `now()` 推算“今天”；时间戳为 ISO 8601                                                                             |
| 可选字段   | 没有值时省略，不返回 `null`（类型写明 `\| null` 的除外）                                                                                                                                                             |
| 路径 id    | 1–15 位数字，否则 400                                                                                                                                                                                                 |
| 分页（P）  | `page` 从 1 开始，默认 1；`pageSize` 默认 50、最大 200；响应 `{ items, total, page, pageSize }`，列表顺序都是全序                                                                                                     |
| 错误响应   | `{ "error": "<中文日志信息>", "code": "<错误码>" }`。界面只按 `code` 显示本地化文案（`src/services/practice-error.ts`），不显示 `error`。PostgreSQL 唯一约束冲突 → 409 `conflict`，其余未预期异常 → 500 `internal_error` |

| 状态    | 错误码                                                                                                                                                                       |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400     | `validation_failed`、`no_words`、`too_many_words`、`text_too_long`、`chapter_not_translated`                                                                                |
| 404     | `book_not_found`、`chapter_not_found`、`session_not_found`、`word_not_found`、`material_not_found`、`sentence_not_found`、`task_not_found`、`test_not_found`、`story_not_found` |
| 409     | `builtin_readonly`、`dictionary_empty`、`no_words_available`、`all_mastered`、`review_limit_reached`、`material_changed`、`plan_exists`、`test_already_finished`、`conflict`   |
| 415     | `validation_failed`（POST 不是 JSON）                                                                                                                                        |
| 500/502 | `internal_error`、`tts_unavailable`（Kokoro 合成失败）；`not_implemented`（501）为保留码，当前没有端点使用                                                                   |
| 仅前端  | `network`（请求没有到达服务器）、`unknown`（响应里没有错误码）                                                                                                               |

## 词书（9）

| 方法与路径                                    | 用途                                     | 主要请求 → 响应                                                                                                                                                                                                                                       | 错误                                                    |
| --------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| GET `/books`                                  | 词书列表；缺少或过期的内置词书在此生成   | → `{ books: WordBookSummary[] }`：内置 8 本按 ielts、toefl、gre、cet6、cet4、ky、gk、zk 在前，自定义新→旧。摘要含 `builtinKey`、`skipTags`、`skippedWords`、`wordsPerChapter`、`wordOrder`、`wordCount`、`chapterCount`、`inLibrary`、`lastStudiedAt`、`progress` | 500                                                     |
| POST `/books`                                 | 新建自定义词书（粘贴词表）               | `WordBookInput { title 1–80, description? ≤500, wordsPerChapter 5–500, chapters: [{ title? ≤80, text }] }` → 201 `{ book, duplicates, invalidLines, unmatched }`（样例各最多 50 条）                                                                    | 400 `validation_failed` / `no_words` / `too_many_words` |
| GET `/books/:id`                              | 词书详情                                 | → `{ book: WordBookDetail }`；每章含 `wordCount`、`learnedWords`、`masteredWords`、`lastAccuracy?`、`lastSessionAt?`、`completed?`，有未完成会话时带 `unfinishedSessionId`、`unfinishedMode`、`unfinishedCompleted`、`unfinishedTotal`              | 404 `book_not_found`                                    |
| PUT `/books/:id`                              | 整体替换自定义词书                       | 同 POST → `WordBookSaveResult`；章节全部换新 id，该书未完成的章节会话被结束                                                                                                                                                                           | 400；404；409 `builtin_readonly`                        |
| PATCH `/books/:id`                            | 改标题 / 简介（仅自定义）、加入我的词书  | `{ title?, description?, inLibrary? }` → `{ book: WordBookSummary }`                                                                                                                                                                                  | 400；404；409（内置书改标题或简介）                     |
| DELETE `/books/:id`                           | 删除自定义词书                           | → 204；历史会话保留，书和章节引用置空                                                                                                                                                                                                                 | 404；409                                                |
| POST `/books/:id/rechapter`                   | 重新分章                                 | `{ wordsPerChapter, wordOrder, skipTags? }` → `{ book: WordBookDetail }`。`original` 仅自定义，`frequency` 与 `skipTags` 仅内置                                                                                                                       | 400 `validation_failed` / `no_words`；404               |
| GET `/books/:id/chapters/:chapterId/words`    | 章节单词载荷                             | `?options=1` 附带选择题选项 → `{ book, chapter, words: PracticeWord[] }`                                                                                                                                                                              | 404 `book_not_found` / `chapter_not_found`              |
| GET `/books/:id/source`                       | 读取自定义词书的原始提交（编辑用）       | → `{ input: WordBookInput }`                                                                                                                                                                                                                           | 404；409 `builtin_readonly`                             |

`PracticeWord` 主要字段：`wordKey`、`headword`、`entryId?`、`phoneticUk?` / `phoneticUs?`（只取第一个变体）、`partsOfSpeech`、`definition`、`senses`、`shortDefinition?`（≤ 24 字）、`syllables`（`com·mit·tee`）、`example?`（`en`、`zh`、`match`、`source`，优先级 user > ai > novel）、`options?`（4 个打乱的选项，凑不齐 4 个时省略）、`state`（当前学习状态）。

## 会话（6）

| 方法与路径                     | 用途                                  | 主要请求 → 响应                                                                                                                                                                                                                                                                        | 错误                                                                                    |
| ------------------------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| POST `/sessions`               | 开始单词会话                          | `{ kind: chapter\|review\|errors\|favorites, mode: smart\|dictation\|recall\|listen_choice\|read_choice\|walkman, localDate, bookId?, chapterId?, wordKeys? ≤500, errorFilter?, limit?, dailyLimit?, shuffle?, includeMastered? }` → 201 `WordSessionState { session, words, answered, skippedWithoutDefinition, skippedMastered, nextChapterId? }` | 400（含复习 + 随身听）；404；409 `no_words_available` / `all_mastered` / `review_limit_reached` |
| GET `/sessions/:id`            | 按保存的词序重建单词会话              | → `WordSessionState`；`answered` 为已记录的首答（旧→新），`state` 为最新学习状态。活动会话 → 404                                                                                                                                                                                        | 404 `session_not_found`                                                                 |
| POST `/sessions/:id/attempts`  | 批量记录作答（1–50 条，一个事务）     | `{ localDate, attempts: [{ clientId, wordKey, mode, isCorrect, isFirstTry, wordOutcome?, answer?, responseMs? }] }` → `{ states: LearnerWordState[] }`（每个不同的词一项）                                                                                                              | 400（整批不写）；404                                                                    |
| PATCH `/sessions/:id`          | 进度、活跃时长、完成、meta            | `{ localDate, activeMsDelta?, totalItems?, completedItems?, correctItems?, wrongItems?, isCompleted?, meta? }` → `{ session }`                                                                                                                                                         | 400；404                                                                                |
| GET `/sessions`                | 最近会话                              | `?kind=&limit=`（默认 20，最大 100）→ `{ sessions }`，按开始时间倒序                                                                                                                                                                                                                   | 400                                                                                     |
| POST `/activity-sessions`      | 一次写入一轮精听 / 打字 / 专项听写    | `{ kind: listening\|typing\|drill, mode, title, localDate, materialId?, totalItems?…, activeMs? ≤4 h, isCompleted?, meta? }` → 201 `{ session }`                                                                                                                                       | 400                                                                                     |

- `kind=chapter`：默认跳过已掌握的词（`includeMastered` 保留），全部已掌握 → 409 `all_mastered`；带 `wordKeys` 为“再练错词”子集会话（`meta.subset = true`）。书自动加入“我的词书”并记录最近学习章节。开始章节会话只结束本章**同一类**的旧未完成会话（常规一类；随身听、子集、学习模式另一类）；学习模式在开始时还不知道，会话第一次 `PATCH meta.studyMode = true` 时改归非常规类，若此时尚无作答，则恢复开始时被它结束的常规会话。
- `kind=review` / `errors` / `favorites`：开始时结束同类型的旧未完成会话。重新打开复习会话（`GET /sessions/:id`）只保留会话当天仍到期的词、本会话答过的词和 `meta.knownWordKeys` 中的词，别处已复习过的词不再重复出现。
- `kind=review`：取最逾期的到期词，数量 `min(limit, dailyLimit − 今天已复习)`；`limit` 默认 50、最大 200，`dailyLimit` 10–500、默认 100。没有到期词 → 409 `no_words_available`，达到每日上限 → 409 `review_limit_reached`；不能用随身听模式。
- `kind=errors`：`wordKeys`（按给定顺序）或 `errorFilter`（与 `GET /words/errors` 同一套筛选，最多 500 词）；两者都不给时取最新 200 个错词。`kind=favorites`：`wordKeys`，不给时取最新收藏的 200 个词。
- 作答：`clientId` 由客户端生成，同一会话内重复提交只生效一次；每个词每个会话只有一条作答带 `wordOutcome`，第二条静默跳过。下列批次整批 400：词不在会话里、模式没有该步骤（随身听不收作答，smart 只收 listen_choice 与 dictation）、循环答带 outcome、outcome 与 `isCorrect` 矛盾。已完成的会话仍接受迟到的作答。`answer` 截断为 200 字符，`responseMs` 限制在 0–3 600 000。
- PATCH：`activeMsDelta` 每次最多计 120 000，负数忽略，并累加到 `practice_daily_time(localDate, kind)`；完成是单向的，设置 `endedAt` 并计入当天会话数；`meta` 浅合并。

`meta` 约定：`subset: true`（子集会话）、`studyMode: true`（显示单词的学习模式，不记录作答）——两者都不计入章节完成度、正确率和计划提示；`knownWordKeys`（会话中标熟的词，恢复时再次排除）、`skippedWordKeys`（连续听写中跳过的词，恢复时仍记为跳过）；专项听写 `skippedItems`、`missed`；打字 `wpm`、`accuracy`、`characters`、`errors`、`score`、`level`，以及与语言无关的来源描述 `source`（章节 / 材料 / 错词 / 自定义），界面据此按当前语言显示标题，`title` 只作旧记录的后备。

## 学习记录（12）

| 方法与路径                                | 用途                                 | 主要请求 → 响应                                                                                                                                       | 错误                                 |
| ----------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| GET `/words/errors`                       | 错误本                               | `q?`、`bookId?`、`chapterId?`、`mode?`、`minWrong?`、`from?`、`to?`、`sample?` ≤100、P → `PagedResult<LearnerWordItem>`，按最近答错倒序；`sample` 时返回随机子集 | 400                                  |
| POST `/words/errors/remove`               | 移出错误本                           | `{ wordKeys }` ≤500 → `{ removed }`                                                                                                                   | 400                                  |
| GET `/words/favorites`                    | 生词本                               | `q?`、P → `PagedResult<LearnerWordItem>`，按收藏时间倒序                                                                                              | 400                                  |
| PUT `/words/favorite`                     | 收藏 / 取消收藏                      | `{ wordKey? \| entryId? \| headword?, favorite, addToReview?, localDate? }` → `{ state }`                                                             | 400；404 `word_not_found`（未知词条） |
| GET `/words/mastery`                      | 掌握清单                             | `level=mastered\|familiar`（必填）、`q?`、P → `MasteryList`（多一个 `counts`：两级总数，不受 `q` 影响）                                               | 400                                  |
| PUT `/words/mastery`                      | 标熟 / 取消                          | `{ wordKey? \| entryId?, mastered }` → `{ state }`                                                                                                    | 400；404                             |
| POST `/words/mastery/bulk`                | 整章或多个词批量标熟 / 取消          | `{ wordKeys? ≤500 \| chapterId?, mastered }` → `{ updated }`                                                                                          | 400；404 `chapter_not_found`         |
| GET `/words/mastered-entry-ids`           | 阅读词库同步：已掌握的词条 id        | → `{ entryIds }`（升序）；建行时没有词条 id 的已掌握词按单词对上词典后也包含在内                                                                      | —                                    |
| POST `/words/mastered-entry-ids/import`   | 首次上传浏览器里的旧掌握记录         | `{ entryIds }` ≤20 000 → `{ imported }`；未知 id 跳过                                                                                                 | 400                                  |
| GET `/words/states`                       | 批量读取学习状态                     | `?keys=a,b,c`（规范化去重后 ≤200）→ `{ states }`                                                                                                      | 400                                  |
| GET `/review/summary`                     | 复习概况                             | `?localDate=&dailyLimit=` → `{ inReview, dueNow, reviewedToday, remainingToday, nextDueDate? }`                                                       | 400                                  |
| POST `/review/clear`                      | 清空复习计划（所有词移出复习）       | `{}` → `{ cleared }`                                                                                                                                  | 415                                  |

- 计数返回值都是实际改动的行数：`removed` 只算原本在错误本里的；标熟只算原来未掌握的，取消只算原来已掌握的；`imported` 只算新建或由未掌握改为已掌握的行，重复导入得 0。
- 取消标熟只作用于已掌握的词，并清空其复习卡；未掌握但在复习中的词不受影响。`addToReview` 收藏：新卡当天到期，已在复习中的保留原排期，已掌握的不放回复习；重复收藏不改收藏时间；取消收藏时忽略 `addToReview`。
- 列表与按单词取词的会话（复习、错误本、生词本）显示的释义：只要还有词书收录该词，就用最新词书条目（非空的自定义释义，否则词典释义）；没有任何词书收录时才用学习记录里首次练习时的副本。`q` 在规范化后的 `word_key` 或这一显示释义中做不区分大小写的字面匹配，最长 100 字符。`bookId` / `chapterId` 表示“单词属于该书 / 章”。`reviewDueDate` 只在 `inReview` 时给出。

## 例句、语音、统计（5）

| 方法与路径                | 用途                               | 主要请求 → 响应                                                                                                                       | 错误                                                     |
| ------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| POST `/examples/harvest`  | 从已翻译小说里收割例句             | `{ wordKeys }` ≤40 → `{ examples: Record<wordKey, WordExample> }`，只返回新找到的；总耗时超过 2.5 s 时返回已找到的部分（仍为 200）   | 400                                                      |
| PUT `/examples`           | 保存 AI / 用户例句                 | `{ examples: [{ wordKey, en ≤300, zh ≤300, source, match? }] }` ≤100 → `{ saved, skipped }`；按 `(word_key, source)` 覆盖            | 400                                                      |
| GET `/examples/missing`   | 章节里还没有例句的词               | `?chapterId=` → `{ wordKeys }`                                                                                                        | 400；404 `chapter_not_found`                             |
| GET `/speech`             | 任意练习文本的语音（短语、句子）   | `?text=&accent=en-GB\|en-US&v=1` → `audio/mpeg`，支持 Range                                                                           | 400（规范化后不可朗读或超过 300 字符）；502 `tts_unavailable` |
| GET `/stats/overview`     | 统计概览                           | `?localDate=&days=`（7–90，默认 7）→ `{ today, totals, streakDays, daily, byKind, counts }`                                           | 400                                                      |

- 收割只针对有词典词条的词：候选句来自该词条出现过的至多 20 个章节，按词头及其词典词形（过去式、分词、复数、比较级等）整词匹配，每词取 25–160 字符中最短的至多 3 句，清理不成对的引号与括号、`I' m` 之类的断开撇号后保存第一句仍含目标词的句子；小说例句的 `zh` 为空字符串，`source_ref` 记录 `书:章:段落`。`PUT /examples` 省略 `match` 时服务端找第一个整词命中，找不到的条目计入 `skipped`。
- 语音规范化：NFKC；弯引号变直引号；去掉 `“ ” " ( ) [ ]`；`…` → `...`；破折号 → `, `；合并空白。结果须为 1–300 字符且含英文字母或数字。声线 `bf_emma`（en-GB）/ `af_sarah`（en-US），3 个词以内语速 0.88、其余 1.0；响应带 `ETag`、`Last-Modified`、`Cache-Control: private, max-age=31536000, immutable`，Range 读取返回 206，范围无效返回 416。Kokoro 返回空音频也按 502 `tts_unavailable` 处理，不写缓存。
- 统计：`daily` 为升序、补零、以 `localDate` 结尾的 `days` 天；`totals` 为截至 `localDate` 的全部历史；`streakDays` 为截至今天（今天还没活动时截至昨天）的连续活跃天数；`byKind` 省略既无时长也无会话的类型；`counts` 含错词、错句、生词、长期 / 短期掌握、复习中与到期数。

## 精听（12）

| 方法与路径                                  | 用途                         | 主要请求 → 响应                                                                                                                                                     | 错误                                                                                     |
| ------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| GET `/listening/materials`                  | 材料列表                     | `?source=chapter\|custom\|story` → `{ materials }`（含 `progress`：已标记、听懂 / 模糊 / 茫然、已听写、平均听写准确率），按最近学习倒序                            | 400                                                                                      |
| POST `/listening/materials`                 | 粘贴英文创建材料             | `{ title ≤200, text 1–20 000 字符 }` → 201 `{ material: ListeningMaterialDetail }`                                                                                  | 400 `text_too_long` / `validation_failed`                                                |
| GET `/listening/chapter-candidates`         | 可导入的已翻译小说章节       | 无参数 → `{ books: [{ bookId, bookTitle, translatedChapters }] }`；`?bookId=` → `{ chapters }`（阅读顺序，已导入的带 `materialId`，未知书为空数组）                 | —                                                                                        |
| POST `/listening/materials/from-chapter`    | 从小说章节导入               | `{ bookId, chapterId, replace? }` → `{ material, status: created\|reused\|replaced }`                                                                               | 400 `chapter_not_translated` / `validation_failed`；404 `chapter_not_found`；409 `material_changed` |
| GET `/listening/materials/:id`              | 材料详情                     | → `{ material }`：`sentences`（`ordinal` 从 1 开始、`textEn`、`textZh`、`paragraphKey`、评级与听写记录）、`names`（材料中的人名词，作提示、不计分）                 | 404 `material_not_found`                                                                 |
| PATCH `/listening/materials/:id`            | 改名                         | `{ title }` → `{ material }`                                                                                                                                        | 400；404                                                                                 |
| DELETE `/listening/materials/:id`           | 删除材料（句子一并删除）     | → 204                                                                                                                                                               | 404                                                                                      |
| PUT `/listening/sentences/:id/rating`       | 标记理解程度                 | `{ rating: understood\|fuzzy\|lost }` → `{ sentence }`                                                                                                              | 400；404 `sentence_not_found`                                                            |
| PUT `/listening/sentences/:id/dictation`    | 单句听写评分                 | `{ input ≤1000, localDate, accept? }` → `{ sentence, diff: { tokens, matched, total, accuracy } }`                                                                 | 400；404                                                                                 |
| GET `/listening/sentences/:id/audio`        | 句子音频                     | `?accent=&v=1` → `audio/mpeg`（Range）                                                                                                                              | 400；404；502                                                                            |
| GET `/listening/errors`                     | 句子错题本                   | P → `PagedResult<SentenceErrorItem>`（带材料 id、标题、听写时间），按听写时间倒序                                                                                   | 400                                                                                      |
| POST `/listening/errors/remove`             | 移出句子错题本               | `{ sentenceIds }` ≤500 → `{ removed }`                                                                                                                              | 400                                                                                      |

- 章节导入：书的目标语言是英文时取段落选中的译文，原文是英文时取原文，否则 400 `chapter_not_translated`；`textZh` 为段落另一侧的文本（段落级）。内容哈希相同 → `reused`；不同且材料没有进度 → `replaced`；不同且有进度 → 409 `material_changed`，带 `replace: true` 时替换并清空进度。替换保持材料 id 和用户改过的标题。
- 自定义材料按空行分段（`paragraphKey` 为 `1`、`2`…），`textZh` 为空。切句只在段内合并过短片段；超过 250 字符的句子在标点或空格处再切，保证每句都能朗读。
- 听写评分：撇号规范化后按单词与数字切分、忽略大小写做 LCS 对齐；人名（含其所有格，单个字母不算人名）、数字（连同 `4th`、`1990s`、`7pm` 这类后缀，`7 p.m.` 视为 `7pm`）和 Mr / Mrs / Dr 等称谓显示为 `given`，不计入 `total`；`total = 0` 时准确率为 1。准确率 < 1 进句子错题本，= 1 或 `accept: true`（“算我对”，把最近准确率记为 1）移出。评级或听写都会更新材料最近学习时间。

## 学习计划（8）

| 方法与路径                         | 用途                     | 主要请求 → 响应                                                                                                                                                                                 | 错误                                                                                       |
| ---------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| GET `/plan/tasks`                  | 日期范围内的任务与打卡   | `?from=&to=`（含两端最多 100 天）→ `{ tasks, completions, doneHints }`，不含模板                                                                                                                | 400                                                                                        |
| GET `/plan/templates`              | 任务模板                 | → `{ tasks }`                                                                                                                                                                                   | —                                                                                          |
| POST `/plan/tasks`                 | 新建任务或模板           | `{ title 1–60, taskType: vocabulary\|review\|listening\|typing\|custom, startDate, endDate?, repeatRule: once\|daily, resource?: { bookId?, chapterPositions? ≤500, materialId? }, note? ≤300, isTemplate? }` → 201 `{ task }` | 400                                                                                        |
| PUT `/plan/tasks/:id`              | 整体替换任务             | 同上 → `{ task }`                                                                                                                                                                               | 400；404 `task_not_found`                                                                  |
| DELETE `/plan/tasks/:id`           | 删除任务（打卡一并删除） | → 204                                                                                                                                                                                           | 404                                                                                        |
| PUT `/plan/tasks/:id/completion`   | 打卡 / 取消              | `{ date, completed }` → `{ completion: { taskId, date } \| null }`；只能在任务发生的日子打卡                                                                                                    | 400；404                                                                                   |
| POST `/plan/generate`              | 按词书生成计划           | `{ bookId, startDate, chaptersPerDay 1–20 \| targetDate, fromChapterPosition?, title, reviewTitle?, replace? }` → 201 `{ planId, tasks }`                                                       | 400；404 `book_not_found` / `chapter_not_found`；409 `plan_exists` / `no_words_available` |
| DELETE `/plan/generated/:planId`   | 撤销一次生成             | → `{ deleted }`                                                                                                                                                                                 | 400（不是 UUID）                                                                           |

- 任务发生规则：`once` 在开始日；`daily` 在开始日到结束日之间（无结束日则一直重复）。`once` 任务的结束日只校验不保存；`chapterPositions` 去重、保持顺序，必须同时给 `bookId`。`doneHints` 为当天其全部章节都有已完成常规会话的单词任务。
- 生成：从第一个没有已完成常规会话的章节（或 `fromChapterPosition`）开始，每天一个 `once` 任务，共用一个 `planId`；给 `targetDate` 时每天章节数 = 剩余章节 ÷ 天数（向上取整）；`reviewTitle` 另建一个不设结束日的每日复习任务（`resource.bookId` 标识所属词书）。同一本书已有开始日及以后的生成任务时 409 `plan_exists`；`replace: true` 删除这些任务及其打卡，并结束更早开始的每日复习任务。所有章节都已完成时 409 `no_words_available`。

## 词汇量测试（4）

| 方法与路径                     | 用途                       | 主要请求 → 响应                                                                                                                         | 错误                                         |
| ------------------------------ | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| POST `/vocab-tests`            | 开始测试                   | `{ kind: listening\|reading, localDate }` → 201 `{ test, questions: [{ id, headword, options }] }`（60 题，每题 4 个选项，不含答案）     | 400；409 `dictionary_empty`                  |
| GET `/vocab-tests/:id`         | 读取（未交卷的可继续）     | → `{ test, questions }`；交卷后 `questions` 为空                                                                                        | 404 `test_not_found`                         |
| POST `/vocab-tests/:id/finish` | 交卷                       | `{ answers: [{ questionId, optionIndex \| null }] }`（`null` = 不认识）→ `{ test, missed: [{ headword, meaning }] }`                    | 400；404；409 `test_already_finished`        |
| GET `/vocab-tests`             | 历史                       | `?limit=`（默认 20，1–100）、`?unfinished=1` → `{ tests }`，新→旧；默认只列已交卷的                                                      | 400                                          |

`test` 含 `estimatedSize`（各段答对率 × 1000 求和，取整到 100）和 20 个频段的 `bands`；答错和不认识的词只在交卷响应的 `missed` 里返回一次。

## AI 小故事（5）

| 方法与路径                    | 用途                                        | 主要请求 → 响应                                                                                                                         | 错误                  |
| ----------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| POST `/stories`               | 保存故事，同时创建 `story` 精听材料         | `{ title 1–80, words 1–30（每个 ≤64）, sentences 1–40, modelName ≤120 }` → 201 `{ story }`；故事与材料在同一事务中创建                  | 400                   |
| GET `/stories`                | 故事列表                                    | → `{ stories }`，新→旧                                                                                                                  | —                     |
| GET `/stories/:id`            | 故事详情                                    | → `{ story }`                                                                                                                           | 404 `story_not_found` |
| POST `/stories/:id/material`  | 精听材料被删除后重建                        | `{}` → `{ story }`；材料仍在时原样返回，并发请求只建一份                                                                                | 404                   |
| DELETE `/stories/:id`         | 删除故事                                    | → 204；对应精听材料保留                                                                                                                 | 404                   |

故事句子 `en` 必填、≤ 250 字符且必须含英文字母或数字（保证能朗读），`zh` 可省、≤ 250 字符；`words` 按 `word_key` 去重。故事和例句由浏览器调用用户自己配置的模型生成，服务端只负责保存。

## 练习使用的既有接口

| 方法与路径                                        | 练习中的用途                                                                                  |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| GET `/api/dictionary/pronunciation?word=&accent=` | 单个英文词的发音：有道词典发音优先，取不到时 Kokoro 合成兜底（`practiceSpeechUrl` 对单词走这里并带 `v=2`，短语和句子走 `/api/practice/speech`）     |
| GET `/api/dictionary/lookup?word=`                | 精听正文点词查词卡                                                                            |
| GET `/api/tts/health`                             | 进入有声模式时检查一次 Kokoro；不可用时显示横幅，建议改用默写或看词选义                       |
