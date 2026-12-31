# 特战先锋 · `tezhan-xianfeng`

一个可独立安装的 DeepSeek Harness（DSH）单专家任务插件：**没有总裁，只保留一位特战专家。**

它在独立文件夹中保留原“总裁智囊团”方案的任务看板、DAG、受控流程、能力自动安装、自动推进、快速停止和安全门，但把团队收缩到一位专家：这位专家亲自完成合理性诊断、计划、全部节点执行、自检复核、综合裁决与最终交付。

当前版本：`0.2.0-rc.8`。本机 Desktop profile 已链接到此目录，重启 DSH 后加载 rc.8 的搜索/爬虫能力优先、rc.7 的自动并发、rc.6 的长任务提速与 rc.5 看板唤醒修复。

> **v0.2.0-rc.3 能力调研、直接执行与自进化（2026-12-28）：**
> 
> **① 87 项调研并入目录：** 新增 74 个新仓库条目（其余为已覆盖/替换/非 GitHub），目录扩展到 **846 条，其中免费开源 736 条**；详见 [总裁智囊团 README 的调研说明](../../candidates/zongcai-thinktank-ui-mount/zongcai-thinktank/README.md) 或 `docs/安装使用配置说明书.md`。4 个 GitHub 404 的替换/例外、LEMMA 歧义、非开源/无许可仅参考策略与总裁智囊团一致。
> 
> **② 先判断是否需要工作流：** `tezhan_stage("triage")` 必须输出 `workflow_mode/complexity/estimated_nodes/workflow_rationale`；简单单步任务为 `direct`（estimated_nodes=1），由唯一特战专家直接执行并交付，**不创建 plan/DAG/多节点**；否则 `workflow` 并按最少必要节点规划。新增状态 `ready_for_direct`，原受控流程、质量门、用户决定门与能力审批门不变。
> 
> **③ 原生自进化引擎：** 与总裁智囊团相同的 `lib/evolution.mjs` 内核（品牌/包名/环境变量独立）：交付时只记录任务统计；默认电脑空闲、无活动任务、CPU≤20%、可用内存≥20% 且≥1024MB 时运行；规则注入提示、快照回滚、质量下降自动回滚；不记录正文/密钥/附件/模型回复。数据默认 `evolution/`，可用 `TEZHAN_EVOLUTION_DIR` 或 `evolutionDir` 修改。
> 
> **④ 外部自进化能力包：** `evolution-kit.json` 登记同样的 15 项（14 个仓库 + SkillOpt-Sleep），按许可/形态区分 skill、Python wheel、源码、仅参考；激活动态插件不会自动启动这些仓库，按任务需要经目录匹配、固定提交与审批策略安装/复用。
> 
> **⑤ 自更新：** 新工具 `tezhan_evolve`（action 同总裁）：本地 `dist/` 的 `特战先锋-dsh-portable-<semver>.zip` + `.sha256`，或 `TEZHAN_UPDATE_URL` 清单。更新必须经 SHA-256、包名/版本、`doctor` 与完整测试；默认不自动暂存/覆盖；`apply_update` 需用户明确要求并在应用前备份，应用/回滚后需重启 DSH。
> 
> **⑥ 启动优化：** 看板只在当前会话 `agentPreset=tezhan` 时轮询；无任务/终态 5 秒、活动任务 1500ms、页面隐藏暂停；持久能力库首次使用时才创建/读取；自进化只有一个 `unref` 定时器。实际启动耗时需目标电脑重启后实测。数据未变化时跳过 React 重渲染；只有实际运行角色才更新耗时计时器；任务列表通过每工作区 `runs/index.json` 按会话索引只加载本会话任务，旧工作区自动重建索引、损坏索引自动恢复。
> 
> **⑪ 网络搜索/爬虫/下载优先（rc.8）：** 能力目录扩展到 **852 条/742 条免费开源**，新增 SearXNG、Jina Reader、Stagehand、newspaper3k、Mozilla Readability 和 web-access skill；Scrapling、Crawl4AI、Firecrawl、browser-use、Playwright、Crawlee、Scrapy、trafilatura 等标记 `webPriority`/`tier1`。新增 `web-search`、`web-download` 分类；调研、爬虫、网页下载任务上下文会获得重点能力 +30/普通匹配 +18 的优先加权；提示词要求优先复用/申请这些搜索抓取能力。详见说明书 7.13。
>
> **验证（rc.8）：** 全量 **114 项测试通过**，`doctor` 通过；新增 2 项目录条目与任务排序测试。
>
> **⑩ 自动并发（rc.7）：** 新任务默认 `max_parallel="auto"`。系统根据 ready frontier 宽度、拓扑、平均预计时长、任务/节点类型、CPU/内存硬件护栏、当前会话其他活动任务和 provider 分布计算初始并发：`min(就绪宽度, 任务建议, 硬件护栏, provider建议, 6)`；运行时全局与 provider 级 AIMD 根据成功/429/慢响应调整，同一 provider 共享窗口、不同 provider 独立。支持 `auto_ceiling`、`provider_default_limit`、`provider_limits`；节点档案记录延迟/429/provider/窗口快照，`state.concurrency` 保存完整决策并可恢复。详见说明书 7.12。
>
> **验证（rc.7）：** 全量 **112 项测试通过**，`doctor` 通过；新增 5 项任务画像/硬件护栏/provider 级 AIMD/429 档案测试。
>
> **⑨ 长任务提速（rc.6）：** `tezhan_advance` 改为 **CPM/HEFT 关键路径优先的有界并行 DAG 调度**，默认 `max_parallel=2`，多个就绪节点真实并发调用角色、完成结果串行合并；**AIMD 自适应限流**按成功/429/慢响应增减有效并发；每次角色尝试有 **30 分钟 Host 硬超时**（`attempt_timeout_ms`）及搜索 8 次/抓取 20 页的提示预算；**VOI 搜索饱和早停**、**相同失败签名熔断**、**SPRT 式低分平台早停**、**低成本预筛**（cheap_review_screen）；任务内 `evidence-cache.json` 用 **BM25+余弦、RRF 融合、MMR 降冗**复用已读证据与查询；`model_cascade` 用 **DAAO 难度首路由 + UCB1 bandit 选择升级**（看板手动覆盖优先）；可选 `auto_split_on_failure` 做 HTN 自动拆分、`hedge_after_ms` 对关键路径首试启动冗余备份。详见说明书 7.11。
>
> **验证（rc.6）：** 全量 **107 项测试通过**，`doctor` 通过；新增 16 项并发/AIMD/VOI/SPRT/BM25+RFF+MMR/UCB bandit/HTN/hedged 测试。
>
> **⑧ 看板唤醒消息修复（rc.5）：** `agent.followup` 现在发送完整的 DSH UserMessage（`id` / `role:"user"` / `content` / `source`），修复点击“继续任务”、原地换模型后写入缺少 role/id 的消息导致会话后续请求 `INVALID_REQUEST: missing field role` 的问题。附 `scripts/repair-poisoned-session.mjs` 可在完全退出 DSH 后修复已污染的旧会话（先备份），详见说明书 7.10。
>
> **验证（rc.5）：** 全量 **91 项测试通过**，`doctor` 通过；新增 session-repair 测试与看板唤醒消息结构断言。
>
> **⑦ 数据缺口与节点失败容错（rc.4）：** 专家回执可记录 `completion_status`（completed / completed_with_gaps / cannot_complete）与结构化 `data_gaps`；自检复核支持 `pass_with_gaps` 与 `incomplete`。外部数据有限次尝试仍搜不到时应停止，不再无限返工；数据缺口返工受 `max_gap_reworks`（默认 1）硬上限约束。节点失败默认记录为 `incomplete` 并继续，不再必然暂停等用户追加尝试；只有 `failure_policy="escalate"` 保留旧的 `escalated` 人工门。DAG 用 `critical_depends_on` 标注决定性依赖：普通依赖未完成时下游继续并读取缺口，关键依赖失败的下游自动 `skipped` 并可传递；最终稿自动附加“数据缺口与未完成事项（系统记录）”。全部节点无成果时直接生成《任务未完成说明》。看板显示带缺口通过、未完成、跳过及原因。
>
> **验证（rc.4）：** 全量 **89 项测试通过**，`doctor` 离线校验通过（846/736、kit 15 项）。
> **工作流算法与拓扑优化增补（2026-12-28，与上述调研同日）：** 新增 12 项工作流/编排算法调研与目录条目（EvoAgentX、AFlow、TodoEvolve、AgentForge 多候选、OctaMind、Flash-Searcher、DAAO、OmniNova、Orchflows、rein-orchestrator、gh-aw Adaptive Routing；GitHub Copilot Fusion / HydraFusion 是商业产品，仅作思路参考、不提供开源安装），目录当前 **846 条/736 条免费开源**。新增第 12 个工具 `tezhan_workflow_strategy`，可只读评估任务并推荐 `workflow_mode / topology（single/linear/dag/parallel_dag/hierarchical/adaptive）/ optimization_goal / 2–6 个算法` 及下载入口。`triage` 同时输出并校验算法选择（direct 为空）；`plan` 阶段由原生 `lib/workflow.mjs` 做拓扑排序、传递约简、并行层、关键路径、节点难度/模型路由建议，结果写入 `plan.optimization` 与 `summary.workflow_optimization`。算法是结构优化视角；任务开始前主机自动获取所选算法对应的免费开源包（wheel/skill/source 到任务隔离环境，持久能力库优先），无明确许可/商业产品/超大仓库或 manual 项降级为原生实现；只下载固定提交或安装二进制 wheel/技能，不执行未知构建/启动脚本，也不绕过验收、审批与安全门。配置 workflowAcquisition:false 可关闭自动获取。`workflow-algorithms.json` 记录 12 项调研的仓库/许可/下载链接与商业产品标注。
> **独立并存：**包名为 `@local/dsh-tezhan-xianfeng`，预设为 `tezhan` / `tezhan-role`，工具前缀 `tezhan_*`，任务目录 `.tezhan/runs`，看板接口 `/tezhan-dashboard/api`。不会修改原“总裁智囊团”的目录、预设、任务或看板。

## 1. 核心规则

- **不设总裁，只有一位特战专家。**`team_json` 只接受一位专家；传入 `leader`、专家 id 为 `leader` 或多位专家都会被拒绝。
- **同一位专家完成全部阶段。**`tezhan_stage` 与 `tezhan_execute` 都调用这一位专家的同一模型、技能和知识配置。
- **不是独立第二人复核。**节点 `review` 是同一专家按验收标准做严格自检复核；程序仍强制 DAG、验收标准、尝试次数、返工/拒绝门、用户决定与能力审批，但不会把自检说成外部独立验证。
- **模型路由真实存在。**创建前用 DSH 的真实 `llm.resolveCallConfig` 预检；没有密钥被保存或输出。
- **用户保留决定权。**任务修订、取消、追加尝试、未自动批准的能力安装都必须由用户明确表达决定。

## 2. 安装与开始

1. 将 `tezhan-xianfeng` 文件夹放到固定目录。
2. 在 DSH 的 **插件 → 添加插件/本地目录** 中选择本文件夹并安装、启用；若提示重启则重启 DSH。
3. 在 DSH 设置中配置本机模型与搜索凭据；代码包不包含密钥。
4. 新建会话，在模式菜单中选择 **特战先锋**，说“先列出可用模型”，再按真实返回的 `provider/model` 确认唯一专家配置。

`team_json` 示例（只有一位专家）：

```json
{
  "expert": {
    "id": "expert",
    "role": "特战专家（领域研究与核验）",
    "skills": ["任务分析", "领域方法", "自检复核"],
    "knowledge": ["相关领域知识"],
    "model": { "provider": "你的 provider", "model": "你的模型", "reasoning_effort": "high" }
  }
}
```

`id` 可省略，默认 `expert`；字母开头，不能是保留值 `leader`。也接受直接传单个角色对象或 `{"experts":[{...}]}`（数组必须恰好 1 项）。完整模板见 `examples/sample-team-deepseek.json` 和 `examples/sample-prompt.md`。

`options_json` 可省略：`max_attempts` 1–8（默认 2），`max_nodes` 1–48（默认 24），`max_parallel` `"auto"` 或 1–6（默认 `"auto"`；显式数字作硬上限），`attempt_timeout_ms` 30000–14400000（默认 1800000），`max_search_queries` 0–50（默认 8），`max_fetched_pages` 0–100（默认 20），`max_same_failure` 0–6（默认 2），`auto_ceiling`（默认 6）、`provider_default_limit`（默认 2）、`provider_limits`（provider→1–6），`adaptive_rate_limit`（默认 true）、`saturation_queries`（默认 2）、`max_low_score_reviews`（默认 3）、`cheap_review_screen`（默认 true）、`bandit_routing`（默认 true）、`evidence_cache`、`auto_split_on_failure`、`hedge_after_ms`、`model_cascade`、`language` 可选。完整说明见 7.11。

## 3. 受控流程

```
主持人收集任务与唯一专家配置
  → tezhan_start（校验并创建任务）
  → tezhan_stage("triage")（先判定 direct / workflow；必要时 tezhan_decide 由用户决定）
  → direct：tezhan_stage("direct") → 直接交付（不创建 DAG）
  → workflow：tezhan_stage("plan")（DAG，全部节点 owner 为唯一专家 id）
  → tezhan_advance / tezhan_execute + tezhan_stage("review")（执行 + 自检复核 + 返工）
  → tezhan_stage("adjudicate")（综合比较自己各节点成果）
  → tezhan_stage("synthesize")（最终成品）
  → present 交付 → final/交付物.md + final/裁决与综合说明.md
```

任务档案保存在 `<工作区>/.tezhan/runs/tz-.../`。模型回复必须是合法 JSON，经主机结构与语义校验后才写入状态；不合格回复不推进阶段。

### 工具（11 个）

| 工具 | 用途 |
|---|---|
| `tezhan_start` | 校验任务和唯一专家，创建任务 |
| `tezhan_routes` | 列出本机真实可用的 provider/model |
| `tezhan_stage` | 唯一专家的统筹/复核阶段：`triage` / `plan` / `review` / `adjudicate` / `synthesize` |
| `tezhan_execute` | 将就绪节点派给唯一专家执行 |
| `tezhan_decide` | 记录用户对任务修订的决定 |
| `tezhan_allow_retry` | 记录用户明确批准的追加尝试 |
| `tezhan_advance` | 同任务内自动连续执行、自检复核与返工（每步最多经过程序校验） |
| `tezhan_capability_decide` | 记录并执行用户对未自动批准能力申请的决定 |
| `tezhan_catalog_search` | 离线检索 760 条内置免费开源能力目录 |
| `tezhan_status` | 读取真实进度、阻塞、能力申请与下一步 |

## 4. 实时看板

看板注册在 `conversation.composer.dock`（slot id `tezhan-dashboard`，order 25），通过同源认证接口 `/tezhan-dashboard/api` 读取与发出控制请求；Desktop `dsh-app://app` 下使用同源相对路径。

- **默认紧凑：**只显示标题、任务名/编号、状态、进度与当前活动。
- **普通展开：**卡片整体限高 `min(52vh, 520px)`，内部滚动、标题栏固定；作战图视口 `max-height:280px` 双轴滚动。
- **放大 / 还原：**展开态标题栏有“放大”和“收起”。放大后通过 DSH `useDocumentPortal` 渲染到文档 body，成为近全屏固定浮层，不受输入区 dock 裁切；标题栏固定、内部滚动、作战图视口扩大到 `min(58vh, 720px)`。点击“还原”、按 `Esc` 或点击遮罩返回普通展开；点“收起”回到紧凑条。
- **草稿暂存：**放大/还原会重新挂载详情区，未保存的节点调整和“原地换模型”草稿按任务:节点暂存，不会丢失；刷新页面或切换会话清空。
- **控制：**打断并调整、安全暂停、中止节点、调整任务/提示词、原地换模型、中止整个任务、继续任务。已通过节点不可修改；已中止节点需编辑重新启用；整任务中止需二次确认。
- **原地换模型：**节点模型可单独改成本机其他已注册 `provider/model/effort`；路由不可用返回 409 且不改状态。**特战先锋只有一位专家，因此不提供换人，只有“原地换模型”。**

## 5. 保留的其他能力

### 能力自动安装与持久复用

- 内置 760 条目录（671 条免费开源）；专家只报告 `capability_needs`，主机先查目录，无合格候选才回退 GitHub / DSH 插件市场并生成申请。
- 许可清晰的 Python 二进制 wheel（如 OpenCV/SymPy）自动批准，按清华、阿里云、腾讯云、华为云、中科大 PyPI simple 镜像顺序尝试并回退；只装二进制 wheel 到任务隔离目录，不构建 sdist、不改系统 Python。
- 许可清晰、带固定提交的 GitHub 技能包自动下载并只复制到工作区 `.dsh/skills`；不执行仓库脚本。
- DSH 插件、模型 API、Node/npm、源码/manual、许可不明或自动安装失败仍需用户明确批准。
- 成功且许可清晰的能力存入本插件持久库（默认插件目录 `capability-library/`，或 `TEZHAN_LIBRARY_DIR` / `capabilityLibraryDir` 指定），带逐文件 SHA-256；后续任务校验后复用。静态 ZIP 不包含运行库。

### 自动推进与快速停止

- `tezhan_advance` 默认最多 12 步（1–60），同任务内自动评审待复核节点、派工就绪节点、自动返工；遇能力门、阻塞、暂停、取消、终态或步数预算即停。非并行执行；节省逐节点主持人往返。
- 打断/取消/中止节点发出 `AbortSignal` 后不等不响应取消的模型结果，快速落盘 `paused`/`cancelled`；资源 `dispose` 后台回收，等待硬上限 60 秒（`roleDisposeDeadlineMs` 可调但最大 60000ms）。安全暂停仍等当前步骤保存。
- 远程供应商可能继续已发出的推理；本机能保证状态切换和等待释放有界，不保证云端立即停止计费。

## 6. 验证

本包随附 **62 项自动化测试**，当前全部通过。测试覆盖单专家约束（拒绝 `leader` 与多位专家）、同一模型完成 10 个受控调用、DAG/评审/返工/裁决/综合完整闭环、看板打断/暂停/中止/调整、原地换模型、能力自动安装、持久库、紧凑/展开/放大与文档 Portal、草稿缓存等。测试命令：

```bash
node --test test/validation.test.mjs test/coordinator.test.mjs test/capabilities.test.mjs test/catalog.test.mjs test/dashboard.test.mjs test/library.test.mjs test/ui-mount.test.mjs
```

`node scripts/doctor.mjs` 做离线体检。详细设计与实现见 `docs/DETAIL.md`，移植说明见 `docs/安装与移植.md`。

## 7. 已知边界

- 单专家自检不能替代外部独立审计、专业签核或第二人复核；重要结论仍需现实责任主体核验。
- “保留其他功能”指原方案中与角色人数无关的功能；多专家分工、换人、独立总裁评审不适用本插件。
- 自动安装仍受上游许可证、模型/搜索服务可用性、DSH 沙箱和用户授权约束；不要把目录线索或自检回执当作已安装或已独立验证。
- 本插件未设置 `engines.dsh` 门槛，按 DSH 0.4 接口实测；DSH 大版本升级后应重新做最小任务回归。
