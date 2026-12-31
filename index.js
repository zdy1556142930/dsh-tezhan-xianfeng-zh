/**
 * 特战先锋 — DSH Host preset plugin.
 *
 * Registers twelve model-facing management tools. The current DSH agent is only
 * the task moderator. All real work and judgement happen in one controlled
 * 特战专家 role agent launched on its explicitly configured model route.
 */
import { Coordinator } from './lib/coordinator.mjs'
import { createDashboardHandler, DASHBOARD_PATH } from './lib/dashboard-http.mjs'
import { resolveLibraryDir } from './lib/library.mjs'

export const name = 'tezhan-xianfeng'
export const inject = ['tools', 'subagents', 'workingDirectory', 'userQuestions']

const text = (description) => ({ type: 'string', description })
export const canonicalJson = (value) => JSON.parse(JSON.stringify(value))
const output = {
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['ok', 'message', 'data'],
    properties: {
      ok: { type: 'boolean' },
      message: { type: 'string' },
      data: { type: 'object', additionalProperties: true },
    },
  },
  render(_args, value) {
    return [{ type: 'text', text: `${value.message}\n\n${JSON.stringify(value.data, null, 2)}` }]
  },
}

function tool(name, description, properties, required, run) {
  return {
    name,
    description,
    host: 'independent',
    parameters: { type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}) },
    output,
    async execute(args, exec) {
      const value = await run(args, exec)
      // Tool output is canonical lossless JSON. Optional summary fields are
      // commonly absent, so strip every undefined value at one boundary.
      return canonicalJson(value)
    },
  }
}

const teamShape = [
  'team_json 是 JSON 对象字符串：{"expert": {角色}}。特战先锋不设总裁，只允许这一位专家；不要传 leader，也不要传多位 experts。',
  '为兼容也接受直接传角色对象，或 {"experts":[{角色}]}（数组必须恰好 1 项）。',
  '角色对象包含：id（可选，默认 expert；字母开头、不能为 leader）、role（角色名称）、skills（非空字符串数组）、knowledge（非空字符串数组）、model: {provider, model, reasoning_effort?}；可选 discipline、tech_stack、notes、responsibilities。',
  '这一位专家将亲自完成合理性诊断、计划、各节点执行、自检复核、综合裁决与最终交付；模型和配置由使用者确认，不得编造。不得在参数中包含 API 密钥。',
].join('\n')

export function apply(ctx, config = {}) {
  // DSH's Client module scanner only inspects top-level Loader entries. The
  // preset-scoped row below owns all Host tools, task state and the dashboard
  // API. A second top-level row with this reserved flag exists only so
  // client-modules can discover and serve this package's ./client bundle.
  // It must never create another Coordinator, capability library or route.
  if (config?.dashboardClientOnly === true) return

  // Plugin activation creates the persistent library at the package directory
  // by default, or at the user's explicit config/env path.
  const libraryDir = resolveLibraryDir({ config, env: process.env })
  const coordinator = new Coordinator(ctx, {
    ...config,
    capability: {
      ...(config.capability ?? {}),
      libraryDir,
      log: config.capability?.log ?? (message => { try { ctx.logger?.warn?.(`[tezhan] ${message}`) } catch { /* logging is best effort */ } }),
    },
  })
  // Starts only an unref'd timer; no disk, network or model work happens here.
  coordinator.evolution?.start({ isBusy: () => coordinator.controls.runs.size > 0 })
  const definitions = [
    tool(
      'tezhan_start',
      '创建一次“特战先锋”任务并校验唯一专家配置。用于：用户明确要求让特战先锋完成任务，且已收集任务背景和这一位特战专家的角色、技能、知识、模型。硬性规则：不设总裁，团队只保留一位专家。模型路由必须已在本机 DSH 注册。返回 mission_id 和下一步。',
      {
        mission_json: text('任务对象的 JSON 字符串，至少包含 title、background、objective；建议包含 deliverables、acceptance_criteria、constraints、attachments。'),
        team_json: text(teamShape),
        options_json: text('可选 JSON 字符串：{"max_attempts":1-8（默认2）, "max_nodes":1-48（默认24）, "failure_policy":"continue|escalate"（默认continue）, "max_gap_reworks":0-3（默认1）, "max_parallel":"auto"|1-6（默认"auto"：按任务内容/就绪宽度/硬件护栏/provider配额自动计算初始并发；显式数字则作为硬上限并仍自动选择初始窗口）, "attempt_timeout_ms":30000-14400000（默认1800000=30分钟硬超时）, "max_search_queries":0-50（默认8）, "max_fetched_pages":0-100（默认20）, "max_same_failure":0-6（默认2，相同失败签名达到阈值即熔断；0关闭）, "evidence_cache":true|false（默认true；BM25+余弦/RRF/MMR缓存）, "model_cascade":[{"provider":"…","model":"…"}]（最多4个，按难度首路由、返工UCB bandit选择升级）, "auto_split_on_failure":true|false（默认false；熔断时自动做HTN拆分）, "hedge_after_ms":0或20-1800000（默认0关闭；关键路径首试超过该毫秒数仍时启动冗余备份，先完成者胜出）, "adaptive_rate_limit":true|false（默认true，AIMD限流）, "saturation_queries":1-10（默认2，VOI检索饱和早停）, "max_low_score_reviews":0-6（默认3，顺序低分早停；0关闭）, "cheap_review_screen":true|false（默认true，低成本预筛）, "bandit_routing":true|false（默认true，UCB1级联路由）, "auto_ceiling":1-6（默认6，auto模式硬上限）, "provider_default_limit":1-6（默认2，同一provider配额未知时保守初始窗口）, "provider_limits":{"provider-id":1-6}（可选，按模型provider限制并发）, "language":"…"}。'),
      },
      ['mission_json', 'team_json'],
      (args, exec) => coordinator.start(args, exec),
    ),
    tool(
      'tezhan_routes',
      '列出当前 DSH 已注册的模型提供者与模型 ID（不含密钥、不发起生成）。在需要帮使用者选择唯一特战专家的模型时调用；只能推荐实际返回的 provider/model 组合。',
      {}, [],
      (args, exec) => coordinator.listRoutes(args, exec),
    ),
    tool(
      'tezhan_stage',
      '让唯一的特战专家执行一个受控统筹/复核阶段。stage=triage：任务合理性诊断，并先判断是否需要工作流：简单、单步、低风险、可直接验证的任务输出 workflow_mode=direct，否则 workflow 并按最少必要节点规划；stage=direct：仅用于 direct 任务，由专家直接执行并交付，不搭建 DAG/多节点工作流；stage=plan：输出并校验任务 DAG（可由同一位专家负责多个节点，并在 critical_depends_on 标注决定性前置）；stage=review：必须给 node_id，按验收标准自检复核并判断通过/带缺口通过/返工/拒绝/无法完成，外部数据搜不到不得要求无限返工；stage=adjudicate：全部节点进入终态（含带缺口通过、未完成或跳过）后综合比较并裁决，只选有实际成果的节点作主干；stage=synthesize：按裁决生成最终成品并交付，必须说明数据缺口与未完成/跳过事项。没有独立总裁或其他评审者，所有阶段都由同一位专家完成；阶段顺序和质量门由程序强制。若专家报告软件能力缺口，程序会自动检索内置目录、GitHub 与 DSH 插件市场并生成申请；阻塞性缺口会使状态变为 awaiting_capability，必须先取得用户决定。',
      {
        mission_id: text('由 tezhan_start 返回的任务编号。'),
        stage: { type: 'string', enum: ['triage', 'direct', 'plan', 'review', 'adjudicate', 'synthesize'], description: '当前要执行的专家阶段。direct 仅用于简单任务，先由 triage 判断；需多步任务走 plan→执行/复核→adjudicate→synthesize。' },
        node_id: text('stage=review 时必填，表示要评审的节点编号如 T1。'),
      },
      ['mission_id', 'stage'],
      (args, exec) => coordinator.controlled(args, exec, `特战专家阶段：${args.stage ?? ''}`, 'stage', (a, e) => coordinator.stage(a, e)),
    ),
    tool(
      'tezhan_execute',
      '把已就绪的节点派给唯一的特战专家（使用这位专家绑定的模型与工具），等待并保存真实成果。仅在任务状态 executing、节点为 pending 或 needs_rework、且所有前置节点均已进入终态时可用；前置节点未完成/数据缺口不会阻止非关键后续节点，关键前置未完成时本节点会自动跳过。特战专家会真实检索、计算或写文件。若专家报告软件能力缺口，程序会自动检索 GitHub 和 DSH 插件市场并生成建议/申请；阻塞性缺口会暂停流程等待用户批准，不能由主持人自行安装。',
      {
        mission_id: text('任务编号。'),
        node_id: text('计划里的节点编号，如 T1。负责人必须是唯一的特战专家；可在节点详情为该节点单独更换模型。'),
      },
      ['mission_id', 'node_id'],
      (args, exec) => coordinator.controlled(args, exec, `专家执行：${args.node_id ?? ''}`, 'expert', (a, e) => coordinator.expert(a, e)),
    ),
    tool(
      'tezhan_decide',
      '记录任务提出者对任务修订的明确决定，仅在状态 awaiting_decision 时可用。只有在用户本轮或最近回复中清楚表达了决定后才调用；不得把沉默、含糊或你自己的建议当成同意。effect=approve_revised 同意按修订建议继续；proceed_original 仅当专家提供了该选项且用户坚持原任务；needs_more_info 暂缓补充；cancel 取消。通过交互式选择已自动记录时不要重复调用。',
      {
        mission_id: text('任务编号。'),
        effect: { type: 'string', enum: ['approve_revised', 'proceed_original', 'needs_more_info', 'cancel'] },
        user_statement: text('概括任务提出者实际明确表达的决定；保留其限定条件。'),
      },
      ['mission_id', 'effect', 'user_statement'],
      (args, exec) => coordinator.controlled(args, exec, '记录用户任务决定', 'decision', (a, e) => coordinator.decide(a, e)),
    ),
    tool(
      'tezhan_allow_retry',
      '仅当任务因节点 blocked/rejected 暂停（状态 escalated，通常为 failure_policy=escalate 或旧版任务）时，记录任务提出者明确批准追加尝试。默认 continue 模式下节点未完成会自动记录并继续，不需要本工具。禁止专家或主持人自行追加。用户不同意追加时不要调用。',
      {
        mission_id: text('任务编号。'),
        node_id: text('被阻塞或拒绝的节点编号。'),
        user_statement: text('任务提出者明确同意继续/追加尝试的原话或忠实概括。'),
        extra_attempts: { type: 'integer', description: '追加尝试次数，1–5，默认 1。' },
      },
      ['mission_id', 'node_id', 'user_statement'],
      (args, exec) => coordinator.controlled(args, exec, '记录用户追加尝试授权', 'retry', (a, e) => coordinator.allowRetry(a, e)),
    ),
    tool(
      'tezhan_advance',
      '在同一任务内自动连续推进特战专家的节点执行、硬预算与自检复核：有待评提交先复核；有多个就绪节点时按关键路径（CPM/HEFT列表调度）优先，按任务内容/硬件/provider自动计算有效并发（max_parallel 可设 auto 或数字硬上限）并同时调用角色，完成后串行合并状态，再逐一复核；单次尝试达到 attempt_timeout_ms 会被主机强制中止并记为失败；相同失败签名达到 max_same_failure 会熔断（可选自动HTN拆分）；要求返工且仍有预算时自动重新派工，并按 model_cascade 升级模型；关键路径首试可用 hedged 备份尝试。节点未完成/数据缺口/返工耗尽会记录原因并继续其他可执行节点，关键依赖失败的后续节点自动跳过；默认只在待用户决定、待人工能力审批、暂停、取消、交付或步数预算时停止。不得绕过任何审批、证据或质量门，也不得用它创建新任务。',
      {
        mission_id: text('任务编号。'),
        max_steps: { type: 'integer', description: '可选：本次最多自动执行多少步（每次节点执行或复核各算1步），1–60，默认12。' },
      },
      ['mission_id'],
      (args, exec) => coordinator.controlled(args, exec, '自动推进任务', 'auto', (a, e) => coordinator.advance(a, e)),
    ),
    tool(
      'tezhan_capability_decide',
      '记录并执行任务提出者对未自动批准的能力申请的决定。受信国内PyPI镜像的Python二进制wheel与许可清晰的GitHub技能包由用户预先授权的策略自动批准并隔离安装，无需调用本工具；本工具只处理仍需人工批准的申请（例如DSH插件、模型API、Node包、源码/manual、来源/许可不清晰或自动安装失败）。action=approve：用户明确批准所选候选后，程序按类型执行：DSH 插件交给 DSH 原生插件管理器安装；skill 从 GitHub 固定提交下载并安装到当前工作区 .dsh/skills；代码包只安装二进制wheel/npm到任务隔离运行时或下载解压到任务隔离 vendor，不执行源码构建脚本；模型 API 仍需用户手工接入。每个成功安装/下载的开源能力还会复制保存到插件持久能力库（默认在插件目录 capability-library，或用户配置/环境指定目录），带来源、版本、许可与SHA-256完整性清单；以后类似任务自动验证并复用。action=reject：不下载不安装。action=confirm_installed：用户明确表示已手工安装/接入或重启后可用，程序记录并解除阻塞。只能在用户明确表达决定后调用；不得自行批准或代用户选择。candidate_id 省略时用推荐候选，用户选了其他候选时必须传对应 ID。',
      {
        mission_id: text('任务编号。'),
        application_id: text('自动生成的能力申请编号，例如 APP-001，来自 tezhan_status / 阶段返回的 capabilities.applications。'),
        action: { type: 'string', enum: ['approve', 'reject', 'confirm_installed'], description: '用户的决定。批准会立即触发对应下载/安装或人工步骤。' },
        user_statement: text('任务提出者实际明确表达的决定、批准范围或确认已完成的原话/忠实概括。'),
        candidate_id: text('可选候选编号（如 C1、C2），仅在用户明确选择时传；省略表示用户同意系统推荐的候选。'),
      },
      ['mission_id', 'application_id', 'action', 'user_statement'],
      (args, exec) => coordinator.controlled(args, exec, `能力申请：${args.action ?? ''}`, 'capability', (a, e) => coordinator.decideCapability(a, e)),
    ),
    tool(
      'tezhan_catalog_search',
      '离线检索特战先锋内置的「调研免费开源能力目录」：按任务类型/需求关键词推荐匹配的代码包、技能包、DSH插件或参考资料，返回许可证、官方GitHub链接、类别、推荐理由、注意事项和拟安装方式（隔离Python wheel / 隔离npm包 / SKILL.md / DSH插件 / 下载源码 / 人工安装）。不会下载、安装或运行任何东西。插件持久能力库中已批准保存且匹配的同类能力会在任务能力检索中优先自动复用；本查询只展示调研目录。可在发起前或用任务关键词评估可选能力；真正获取须在任务中由角色报告能力缺口并生成审批申请，用户明确批准后执行。',
      {
        query: text('任务能力需求/类型关键词，例如「PDF OCR 表格」「论文组会可编辑PPT」「有限元 结构分析」「CFD OpenFOAM」「Lean4 定理证明」「vLLM 部署」。'),
        kind: { type: 'string', enum: ['code_package', 'skill', 'dsh_plugin', 'reference'], description: '可选；一般默认 code_package，查询含awesome/selfhosted/清单/评测基准等自动按reference只读检索。skill=可安装的SKILL.md技能包；dsh_plugin=DSH插件；reference=调研基准/Awesome目录/条件或未明许可的只读线索（永不可自动安装）。' },
        mission_id: text('可选任务编号。提供时会把该任务的目标/交付物关键词仅在本机加入匹配上下文（不会作为GitHub检索词发送）。'),
        limit: { type: 'integer', description: '可选返回数量1–20，默认8。' },
      },
      ['query'],
      (args, exec) => coordinator.catalogSearch(args, exec),
    ),
    tool(
      'tezhan_status',
      '读取特战先锋任务状态、节点进度、评审反馈、自动能力检索结果与申请（capabilities）、待用户决定事项以及 next_actions。开始新一轮工具调用前若不确定该走哪一步，先调用它。可省略 mission_id 获取当前工作区最近更新的任务。',
      { mission_id: text('可选任务编号。') },
      [],
      (args, exec) => coordinator.status(args, exec),
    ),
    tool(
      'tezhan_workflow_strategy',
      '根据任务类型/需求/复杂度推荐工作流执行路径（direct 或 workflow）、拓扑（single/linear/dag/parallel_dag/hierarchical/adaptive）、优化目标与 2–6 个适用的开源思想算法（dag-toposort/Flash DAG 并行、DAAO 难度路由、AFlow 搜索、EvoAgentX 演化、TodoEvolve 元规划、AgentForge 严格 DAG、OmniNova 分层、Orchflows 组合、Rein 质量门、gh-aw 自适应路由等）。此工具只读；任务开始前主机会自动获取所选算法对应的免费开源包（持久库优先；无许可/商业/超大项降级为原生实现）。可在发起前用 task 查询，或在已有任务上传 mission_id 查询。triage 会自动校验/补齐算法选择，plan 阶段会做拓扑排序、依赖传递约简、并行层/关键路径/难度提示；不会绕过验收、审批或安全门。',
      {
        task: text('可选：任务文本/目标/交付要求；与 mission_id 二选一。'),
        mission_id: text('可选：已有任务编号，将使用该任务内容与 triage 结果。'),
        workflow_mode: { type: 'string', enum: ['direct', 'workflow'], description: '可选：强制评估 direct/workflow；省略时自动推断。' },
        complexity: { type: 'string', enum: ['simple', 'moderate', 'complex'], description: '可选：任务复杂度。' },
        estimated_nodes: { type: 'integer', description: '可选：预计最少必要节点数 1–48。' },
        optimization_goal: { type: 'string', enum: ['speed', 'balanced', 'quality'], description: '可选：最快完成/均衡/最高质量。' },
      },
      [],
      (args, exec) => coordinator.workflowStrategy(args, exec),
    ),
    tool(
      'tezhan_evolve',
      '查看或触发特战先锋原生自进化引擎（默认仅在电脑空闲、低 CPU/内存占用时自动运行）。action=status 查看空闲调度、资源门槛、历史经验统计、当前规则、快照与更新状态；run 立即做一次低资源统计优化（只更新本地方法提示，不改代码）；check_update 检查本地 dist 或更新清单（TEZHAN_UPDATE_URL）；stage_update 下载、校验 SHA-256 并运行 doctor 与完整测试但暂不替换；apply_update 应用已验证更新（必须用户明确要求，完成后需重启 DSH）；rollback 恢复最近一次源码备份；rollback_profile 恢复上一版自进化规则；kit 查看内置自进化能力包登记（外部仓库按需安装或参考，不随激活启动）。经验只记录任务统计，不保存正文/密钥。apply_update/rollback 会覆盖插件源码，只有用户明确要求才可调用。',
      {
        action: { type: 'string', enum: ['status', 'run', 'check_update', 'stage_update', 'apply_update', 'rollback', 'rollback_profile', 'kit'], description: '要执行的自进化动作。' },
      },
      ['action'],
      (args, exec) => coordinator.evolve(args, exec),
    ),
  ]
  for (const definition of definitions) {
    ctx.effect(() => ctx.tools.register(definition))
  }
  ctx.effect(() => () => coordinator.evolution?.stop())
  // Optional Web carrier: base/headless profiles have no webServer and keep
  // working. cordis inject waits for the carrier and owns the route's lifecycle.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], webCtx => {
      webCtx.effect(() => webCtx.webServer.register({
        kind: 'exact', path: DASHBOARD_PATH, auth: 'required', handler: createDashboardHandler(coordinator),
      }))
    })
  }
}
