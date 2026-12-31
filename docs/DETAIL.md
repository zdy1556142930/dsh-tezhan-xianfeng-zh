# 特战先锋 · 设计与实现

## 1. 定位

特战先锋是原“总裁智囊团”方案的单专家独立分支：

- **没有总裁**，不创建 `team.leader` 字段，也不注册 `leader` 人类角色。
- **只保留一位特战专家**。这一位专家按其唯一绑定的 `provider/model`，依次承担合理性诊断、计划、各节点执行、自检复核、综合裁决和最终综合。
- 保留原方案中与角色数量无关的能力：受控状态机、DAG、验收/返工/尝试上限、用户决定、能力自动安装与持久复用、`advance` 自动推进、快速停止、图形看板、节点调整、原地换模型、任务隔离安全门。rc.4 新增数据缺口、带缺口通过、节点未完成与关键依赖跳过的容错流程。

### 1.1 独立标识

| 项目 | 特战先锋取值 |
|---|---|
| npm 包名 | `@local/dsh-tezhan-xianfeng` |
| 公共预设 | `tezhan`（显示名“特战先锋”） |
| 角色预设 | `tezhan-role`（受控特战专家） |
| Host 工具前缀 | `tezhan_*` |
| 任务目录 | `<工作区>/.tezhan/runs/tz-.../` |
| 看板接口 | `/tezhan-dashboard/api` |
| Client 槽位 | `tezhan-dashboard`（order 25） |
| 持久能力库环境变量 | `TEZHAN_LIBRARY_DIR` |

这些标识与原 `@local/dsh-zongcai-thinktank`、`zongcai` / `zongcai-role`、`.zongcai/runs/zc-...`、`/zongcai-dashboard/api` 互不冲突，可并存。

## 1.2 数据缺口与节点失败容错（rc.4）

- `lib/resilience.mjs` 定义可用节点状态（`passed` / `passed_with_gaps`）、终态集合与失败关键前置；所有普通/关键前置进入终态且无失败关键前置才派工。关键前置失败时，下游自动 `skipped` 并可传递；普通依赖未完成时下游继续并读取缺口。
- `normalizeResult` 新增 `completion_status`、`data_gaps`；`normalizeReview` 新增 `pass_with_gaps`、`incomplete` 与 `data_gaps`；`normalizePlan` 新增 `critical_depends_on`（必须是 `depends_on` 子集）；`normalizeOptions` 新增 `failure_policy`（`continue` 默认 / `escalate`）与 `max_gap_reworks`（0–3，默认 1）。
- 默认容错下，尝试上限、数据缺口返工上限、`reject` 或 `incomplete` 会把节点记录为 `incomplete` 并继续；`failure_policy=escalate` 保留旧版 `blocked`/`rejected` + `escalated` 人工追加尝试门。所有节点终态后进入裁决；全部节点无成果时直接生成《任务未完成说明》。
- `synthesize`/`direct` 会追加“数据缺口与未完成事项（系统记录）”，并在 `manifest.json` 写入 `node_status_counts`、`data_gaps`、`unfinished`。看板对 `passed_with_gaps`、`incomplete`、`skipped` 显示独立状态与原因。

## 1.3 看板唤醒消息修复（rc.5）

- `lib/control.mjs` 新增 `createFollowupUserMessage(text)`，返回完整 DSH UserMessage：`id=randomUUID()`、`role:"user"`、`content:[{type:"text",text}]`、`source:{kind:"user"}`。`resume` 与 `reassignNode` 的所有 `agent.followup` 调用改为传入完整消息，不再发送裸 `{content, source}`。
- 该修复覆盖“继续任务”“原地换模型”两条看板唤醒路径；看板测试新增断言要求每次 followup 都带 id、role、content、source。
- `lib/session-repair.mjs` 与 `scripts/repair-poisoned-session.mjs` 提供旧会话修复：给 `user/message` 与 `agent/inbox/spliced.inserted` 中缺失的 `role`/`id` 补值，其他事件原样保留；写入前生成备份并验证 zstd 回环。仅在 DSH 完全退出后运行。
- 验证：全量 91 项通过；doctor 通过。

## 1.4 长任务提速：并行、预算、缓存、熔断与 HTN（rc.6）

- `lib/scheduler.mjs`：以 `estimated_minutes` 计算 CPM 最早完成时间、下游尾长和关键节点；`prioritizeReadyNodes` 按关键路径尾长、关键性、下游数量、难度和计划顺序排序。`failureSignature` 将 `defects`/`required_changes` 规范化并哈希，`shouldTripFailureBreaker` 按 `max_same_failure` 判断。
- `lib/evidence-cache.mjs`：任务内证据/查询缓存，按 URL+主张去重，用 BM25 与拉丁词项/CJK 二元组余弦两路粗排、RRF 融合、MMR 降冗；`formatEvidenceCache` 生成提示片段。缓存写在各任务目录 `evidence-cache.json`，不跨任务共享。
- `Coordinator.optimization` 默认值：`max_parallel=2`、`attempt_timeout_ms=1_800_000`、`max_search_queries=8`、`max_fetched_pages=20`、`max_same_failure=2`、`evidence_cache=true`、`auto_split_on_failure=false`、`hedge_after_ms=0`、`adaptive_rate_limit=true`、`saturation_queries=2`、`max_low_score_reviews=3`、`cheap_review_screen=true`、`bandit_routing=true`。`normalizeOptions` 校验全部新选项；`normalizePlan` 校验 5–480 的 `estimated_minutes`；`normalizeResult` 接受可选 `search_log`；`normalizeSubtasks` 校验 HTN 拆分结果。
- `callRole` 支持 Host 硬超时、`runSignal` 与并发 `roles` 追踪；超时抛 `TEZHAN_ROLE_TIMEOUT` 并消耗尝试。`callRoleHedged` 对关键路径首试在延迟后启动备份，先成功返回者胜出，另一个取消。
- `dispatchExpertBatch` 是 `advance` 的批量执行核心：一次装载状态 → 批量准备节点与提示 → `Promise.all` 并发调用角色 → 结果逐个串行解析、处理能力申请、保存证据和提交。它保证每个节点独立落盘，避免并发覆盖 `mission.json`；单节点故障不回滚其他节点已提交成果。
- 模型路由优先级为：用户看板 `model_override` > `model_cascade` 调度路由 > 专家基础模型。级联在 `start` 预检；计划难度决定首试档位，返工逐级升级。
- `lib/rate-control.mjs`：`AdaptiveLimiter` 默认窗口 2、连续 4 次健康完成加 1，429/限流乘性减半并冷却，慢响应降窗；`advance` 有效并发取 `min(max_parallel, limiter.limit())`，不会突破配置上限。
- `lib/early-stop.mjs`：`searchSaturated` 在连续 `saturation_queries` 次无新增缓存时触发 VOI 搜索饱和；`lowScorePlateau` 在连续 `max_low_score_reviews` 次低分后触发 SPRT 式早停；`cheapReviewScreen` 在 `cheap_review_screen=true` 时跳过明显不可用成果的完整复核调用。
- `lib/model-bandit.mjs`：`ensureRouteStats`/`selectBanditArm`/`recordBanditPull`/`recordBanditOutcome` 用 UCB1 在 `model_cascade` 各臂间平衡探索；看板 `model_override` 永远优先。
- 失败签名熔断在 `review` 的返工分支执行；重复达到阈值且仍有尝试次数时直接记录 `repeated_failure`，不再启动完整尝试。`auto_split_on_failure=true` 时，`tryAutoSplitNode` 把原节点改为归并节点、生成 `T1-1` 等 2–4 个子节点，继承原依赖；拆分失败则回退熔断未完成。
- 看板 `MissionControl` 的 `active.roles` 记录并发角色列表，`active.role` 保留最近角色；单节点 `expert` 也使用硬超时、缓存和路由。搜索/抓取次数是角色提示预算，Host 保证的硬约束是超时、并发上限、熔断、缓存和合并。
- 验证：`optimization.test.mjs` 16 项；全量 107 项通过，`doctor` 通过。

## 1.5 自动并发：任务画像、硬件护栏与 provider 级 AIMD（rc.7）

- `lib/auto-concurrency.mjs` 新增 `HardwareSampler`、`profileTask`、`hardwareGuard`、`AutoConcurrencyManager`。硬件采样使用 `os.availableParallelism()`、CPU 时间差、`os.freemem()`/`os.totalmem()`；任务画像读取 mission、plan、节点任务/交付物和 `estimated_minutes`，识别 research/coding/document/local_heavy/mixed/general。
- 初始并发公式：`initial = min(ready_width, task_suggestion, hardware_guard, provider_suggestion, hard_cap, 6)`；`hard_cap` 在 `max_parallel="auto"` 时为 `auto_ceiling`，在显式数字时为该数字。未知 provider 从 `provider_default_limit=2` 起，`provider_limits` 可为具体 provider 声明 1–6 配额；同一 DSH 进程内同一 provider 跨任务共享一个 AIMD 窗口，不同 provider 独立，任务自身上限再次封顶。
- `state.concurrency` 保存任务画像、硬件样本/护栏原因、provider 计数、各 provider 目标/当前窗口、选中节点、全局窗口与最近反馈；节点 `last_attempt_metrics` 保存 `provider`、`throttled`、`duration_ms`、`timeout` 和 `concurrency_after`。429 作为 transport 失败不消耗有效尝试，但仍记录反馈并降窗。缓存/重启恢复从该快照开始。
- `Coordinator.selectAutoConcurrentNodes` 通过 `loadForExec` 读取任务，统计当前会话其他活动任务，调用管理器选择 provider-aware 批次；`dispatchExpertBatch` 串行提交结果并调用 `observe` 更新全局/provider 窗口。`optimization()` 的默认 `max_parallel='auto'`，`normalizeOptions` 校验 auto/数字、`auto_ceiling`、`provider_default_limit`、`provider_limits`。
- 验证：`optimization.test.mjs` 21 项（新增单就绪/同 provider/多 provider/显式配额、硬件护栏、provider 独立 AIMD 与重启恢复、`advance` 归档、429 反馈降窗）；全量 112 项通过，`doctor` 通过。

## 1.6 网络搜索/爬虫/网页下载能力优先（rc.8）

- `catalog/free-capabilities.json` 扩展到 852 条/742 条免费开源；新增 SearXNG、Jina Reader、Stagehand、newspaper3k、Mozilla Readability 代码包和 web-access skill，均含 GitHub URL、许可证、安装方式与任务标签。
- 新增 `web-search`、`web-download` 分类及中英文关键词；`crawler`、`web-search`、`web-download` 进入 `SPECIFIC_CATEGORY`。`searchCatalog` 根据任务上下文识别调研/爬虫/下载意图，对匹配条目加权：`webPriority:true` +30，普通匹配 +18，同时保留类型/许可/安装方式/tier/stars 原评分。
- 既有 Scrapling、Crawl4AI、Firecrawl、browser-use、Playwright、Playwright MCP、Crawlee、Scrapy、trafilatura、ScrapeGraphAI 等高星项及对应 skill 标记 `webPriority`/tier1；`evidenceRules` 增加调研/搜索/爬虫/下载任务优先复用和申请这些能力的提示。
- 验证：`catalog.test.mjs` 新增 2 项（新条目完整性、调研/爬虫/下载排序）；全量 114 项通过，`doctor` 通过。

## 2. 团队模型与唯一专家约束

`lib/validation.mjs` 中：

- `MIN_EXPERTS = 1`，`MAX_EXPERTS = 1`。
- `normalizeTeam` 接受 `{"expert": {...}}`、单个角色对象或 `{"experts":[{...}]}`（数组必须恰好 1 项）。
- 传入 `team.leader` 直接拒绝（“特战先锋不设总裁”）；`team.experts` 多于或少于 1 项拒绝。
- 专家的 `id` 可省略（默认 `expert`），但必须是字母开头的合法标识，且不能为保留值 `leader`。
- 每个角色必须有：`role`、非空 `skills`、非空 `knowledge`、`model.{provider,model}`；可选 `reasoning_effort`、`max_tokens`、`discipline`、`tech_stack`、`responsibilities`、`notes`。
- `max_nodes` 选项允许 1–48，以支持单专家把简单任务做成一个节点，或把复杂任务拆成多个节点。

`normalizePlan` 仍校验：所有节点 `owner` 都属于 `team.experts`；唯一专家至少负责一个有实质交付的节点；依赖存在；依赖图无环，节点数不超过 `max_nodes`。

## 3. 单一专家承担全部阶段

`Coordinator.stage(args, exec)` 是唯一统筹入口，`stage` 可取：

- `triage` → `triagePrompt`，产出 `triage.json`
- `plan` → `planPrompt`，产出 `plan.json` / `plan.md`
- `review` → `reviewPrompt`，产出每节点 `review.json`
- `adjudicate` → `adjudicatePrompt`，产出 `adjudication.json`
- `synthesize` → `synthesizePrompt`，产出 `synthesis.json` 与 `final/`

`Coordinator.expert(args, exec)` 负责 `tezhan_execute`，将 `pending` / `needs_rework` 节点交给唯一专家模型执行并保存成果回执。

所有阶段都调用 `state.team.experts[0]`：`callRole` 使用它作为 `role`，请求的 `agentOptions` 始终来自该角色模型。`preflight` 只预检这一条路由。`team` 中不保存 `leader`，`summary` 仅返回 `expert` 和 `experts`（长度 1）。

**自检复核说明：** `review` 的品质门、返工重试、尝试上限和验收标准仍由程序强制执行，但评审者就是执行者本人。提示词明确要求该专家主动查找反例、重算和核验产物，不能因“自己完成”就通过；文件与 README 也明确这不等同于外部独立审计或第二专家复核。

## 4. 状态与文件

任务保存在 `.tezhan/runs/tz-.../`：

- `mission.json`：权威状态（mission、team、options、nodes、reviews、adjudication、synthesis、final 等）
- `ledger.jsonl`：追加事件账本（`mission/created`、`expert/triage`、`expert/plan-accepted`、`node/submitted`、`expert/review`、`expert/adjudicated`、`mission/delivered` 等）
- `triage.json`、`charter.json`、`plan.json`、`plan.md`、`adjudication.json`、`synthesis.json`
- `nodes/<id>/attempt-<n>/`：成果与复核记录、`adjustments.json`、`reassignments.json`
- `final/交付物.md` 与 `final/裁决与综合说明.md`

阶段门保持原语义：`intake → ready_for_plan → executing → ready_for_adjudication → adjudicated → delivered`，以及 `awaiting_decision`、`awaiting_capability`、`escalated`、`paused`、`cancelled` 等。

## 5. Host 工具

`index.js` 注册 10 个面向主持人的工具（预设作用域内）：

1. `tezhan_start`：校验任务与唯一专家，创建任务
2. `tezhan_routes`：列模型提供者/模型
3. `tezhan_stage`：唯一专家的统筹/复核阶段
4. `tezhan_execute`：节点执行
5. `tezhan_decide`：记录用户对任务修订的决定
6. `tezhan_allow_retry`：记录用户明确批准的追加尝试
7. `tezhan_advance`：同任务串行自动执行/复核/返工
8. `tezhan_capability_decide`：记录并执行未自动批准能力申请的用户决定
9. `tezhan_catalog_search`：离线查询内置目录
10. `tezhan_status`：读取真实状态与下一步

`tezhan_start` 和 `cordis.patch.yml` 的主持人提示词明确：不设总裁、只有一位特战专家；主持人不得自行完成任务、评审或综合，不得绕过受控工具。

## 6. 图形看板与端口

- Host：`lib/dashboard-http.mjs` 注册 `/tezhan-dashboard/api`，鉴权与任务归属由 `MissionControl` 校验（`sessionId`/`missionId`）。
- Client：`client.js` 通过 `conversation.composer.dock` 注册 `tezhan-dashboard`，Desktop `dsh-app://app` 下使用同源相对 URL。
- 默认紧凑：`collapsed` 初始为 `true`。
- 普通展开：卡片 `max-height:min(52vh,520px)`、内部滚动、标题 sticky；作战图 `max-height:280px` 双轴滚动。
- 放大：`maximized` 时通过 DSH `useDocumentPortal` 把 `.tz-d-shell` 挂到文档 body（避免输入区 dock 裁切），卡片 `position:fixed;z-index:10001;inset:clamp(8px,2vh,24px) clamp(8px,2vw,32px);max-width:none;max-height:none;height:auto`；标题 sticky、内部滚动；作战图 `max-height:min(58vh,720px)`。
- 还原/Esc/遮罩点击返回普通展开；收起回到紧凑并退出放大。
- Portal 切换会重挂载 `Details`，因此其局部状态使用 `useCachedState` 按 `mission:node` 缓存到 `detailsCacheRef`，保留未保存的编辑/换模型草稿；切换会话清空。
- 控制：`pause`（安全暂停，等当前步骤保存）、`interrupt`（立即中止当前角色，未完成不消耗尝试）、`abort_node`、`adjust_node`（追加版本并进入下次提示词）、`reassign_node`（仅原地换模型）、`resume`、`cancel`。
- 原地换模型：`MissionControl.reassignNode` 只允许一位专家，不能换人；可为本节点覆盖 provider/model/effort，保存前用 `resolveCallConfig` 实测，不可用返回 409 不改状态；成功后写 `nodes/<id>/reassignments.json` 与 `node/reassigned`，非暂停任务唤醒主持人重新派工该节点。
- **无模式切换条：** 本插件不提供“标准/聊天/创造模式”按钮，不调用 `uiWorkspace.startSession`，遵循 DSH 原生模式规则。

## 7. 能力自动安装与持久能力库

- 内置 760 条目录，671 条免费开源项；`tezhan_catalog_search` 只读。能力需求由专家 `capability_needs` 报告；主机先离线匹配目录，无合格候选才回退 GitHub / DSH 插件市场，生成申请。
- 自动批准策略仍仅覆盖许可清晰的内置 Python 二进制 wheel 与带固定提交的清晰许可 GitHub/bundled 技能包；pip 按清华→阿里云→腾讯云→华为云→中科大 PyPI simple 镜像逐一尝试并回退，`--only-binary=:all:`，任务隔离目录，不构建 sdist；技能固定提交下载后只复制到当前工作区 `.dsh/skills`，不运行仓库脚本。
- DSH 插件、模型 API、Node/npm、源码/manual、许可不明或自动失败仍需用户明确批准。
- 成功且许可清晰的能力存入 `capability-library/`（或 `TEZHAN_LIBRARY_DIR` / 配置路径），带 `library.json` 和逐文件 SHA-256；自动复用先验证完整性。静态包不含运行库。
- 本次为独立插件，使用自己的默认库目录；不自动共享原插件库。

## 8. 自动推进与快速停止

- `tezhan_advance` 调用 `Coordinator.advance`：同一任务内串行复核 `submitted`、派工 `ready_nodes`、提交后立即复核、返工重试；每步重新读取状态；遇能力门、阻塞、暂停、取消、终态或步数预算停止；不新建任务。
- `Coordinator.callRole` 等待模型结果时并行监听 AbortSignal；打断/取消/中止节点立即结束等待，状态先落盘为 `paused`/`cancelled`，未完成调用不消耗有效尝试；取消分支 `activation.dispose` 后台回收，`roleDisposeDeadlineMs` 默认且硬上限 60 秒；正常完成仍等待 dispose。安全暂停不触发 abort。
- 远程供应商可能继续已发出的推理；本机不保证云端立即停止计费。

## 9. 验证与边界

当前测试 62 项全部通过，重点覆盖：

- 仅允许一位专家、拒绝 `leader`/多位专家；
- 同一模型完成 triage/plan/三节点执行/三次自检复核/adjudicate/synthesize 共 10 次受控调用，保存的 `team` 无 `leader`；
- DAG 环/owner/验收标准校验；
- 看板打断、安全暂停、中止节点、调整、原地换模型、自动推进、快速停止、跨会话隔离；
- 能力自动批准、镜像回退、持久库完整性；
- 看板紧凑/展开/放大/还原、文档 Portal、草稿缓存和客户端注册。

边界：单专家没有独立第二人复核；多专家分工、换人、独立总裁评审不适用本插件；自动安装/搜索/模型调用受上游服务、许可、DSH 沙箱与用户授权约束；不把目录线索或自检回执当作已安装或独立验证结论。


## 2026-12-28 · v0.2.0-rc.3

- 目录并入 87 项调研（新增 74 条）：846 条/736 条免费开源，非 OSI/无明确许可仅参考。
- `triage` 前置判定 direct/workflow：direct 由唯一专家直接执行交付，不创建 plan/DAG；状态 `ready_for_direct`。
- 原生自进化引擎、15 项 `evolution-kit.json` 外部能力登记、`tezhan_evolve` 自更新（校验/测试/备份/回滚/需重启）与总裁智囊团同构、品牌独立。
- 看板仅在本预设会话轮询并自适应间隔；能力库懒初始化。
- 验证：78 项测试、doctor、便携包解压复验（详见 docs/验证记录.md）。


## 2026-12-28 · 工作流算法与拓扑优化增补

- 12 项工作流调研与目录条目同总裁智囊团：EvoAgentX、AFlow、TodoEvolve（仅参考）、AgentForge（多候选）、OctaMind、Flash-Searcher、DAAO（仅参考）、OmniNova（仅参考）、Orchflows、rein-orchestrator、gh-aw Adaptive Routing；Copilot Fusion/HydraFusion 为商业产品、仅思路参考。目录当前 **846 条/736 条免费开源**。
- 新增第 12 个工具 `tezhan_workflow_strategy`；triage 选择拓扑/目标/算法，plan 做拓扑排序、传递约简、并行层、关键路径、难度/路由提示；不自动执行第三方代码，不绕过质量门。
- 验证：全量 81 项测试通过（新增 workflow 5 项、coordinator 集成 1 项）；doctor 通过。
