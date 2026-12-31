#!/usr/bin/env node
/** Build a dsh-portable ZIP from the allow-listed dsh-bag contents. No dependencies. */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'portable.json'), 'utf8'))
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const dist = path.resolve(root, '..', 'dist')
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'tezhan-portable-'))
const bag = path.join(stage, 'tezhan-xianfeng')
fs.mkdirSync(bag, { recursive: true })

function copy(relative) {
  const src = path.join(root, relative)
  const dst = path.join(bag, relative)
  if (!fs.existsSync(src)) throw new Error(`缺少要打包的文件：${relative}`)
  const stat = fs.statSync(src)
  if (stat.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true })
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db' || entry.name.endsWith('.tmp')) continue
      copy(path.join(relative, entry.name))
    }
  } else {
    fs.mkdirSync(path.dirname(dst), { recursive: true })
    fs.copyFileSync(src, dst)
  }
}

function listFiles(dir, base = dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(p, base))
    else out.push(path.relative(base, p).replaceAll('\\', '/'))
  }
  return out.sort()
}

for (const relative of manifest.include) copy(relative)
if (!fs.existsSync(path.join(bag, 'docs', 'DETAIL.md'))) throw new Error('缺少详情文档 docs/DETAIL.md')
if (!fs.existsSync(path.join(bag, pkg.dsh.bundle.patch.replace(/^\.\//, '')))) throw new Error('缺少 bundle patch')

const readme = [
  '# 特战先锋 · dsh-portable',
  '',
  `版本 ${pkg.version}，DSH版本策略：${pkg.engines?.dsh ?? '不锁定；按实际运行兼容性验证'}。`,
  '',
  '1. 将 tezhan-xianfeng 文件夹保存到固定目录。',
  '2. 在 DSH 的 插件 → 添加插件/本地目录 中安装该文件夹。',
  '3. 在 DSH 设置中配置本机模型与搜索凭据；复制代码包不包含密钥。',
  '4. 新建会话选“特战先锋”，说“先列出可用模型”，按真实返回的 provider/model 配置唯一特战专家。没有总裁，也不需要其他专家。',
  '5. 自动化测试（114项）：node --test tezhan-xianfeng/test/validation.test.mjs tezhan-xianfeng/test/coordinator.test.mjs tezhan-xianfeng/test/capabilities.test.mjs tezhan-xianfeng/test/catalog.test.mjs tezhan-xianfeng/test/dashboard.test.mjs tezhan-xianfeng/test/library.test.mjs tezhan-xianfeng/test/ui-mount.test.mjs tezhan-xianfeng/test/evolution.test.mjs tezhan-xianfeng/test/workflow.test.mjs tezhan-xianfeng/test/store-index.test.mjs tezhan-xianfeng/test/resilience.test.mjs tezhan-xianfeng/test/session-repair.test.mjs tezhan-xianfeng/test/optimization.test.mjs',
  '',
  'v0.2.0-rc.8 搜索/爬虫能力优先：目录扩展到852条/742条免费开源；新增 SearXNG、Jina Reader、Stagehand、newspaper3k、Mozilla Readability 代码包与 web-access skill；Scrapling/Crawl4AI/Firecrawl/browser-use/Playwright/Crawlee/Scrapy/trafilatura 等标记 webPriority 与 tier1；新增 web-search、web-download 分类和调研/爬虫/网页下载上下文优先加权（重点能力 +30，普通匹配 +18）；prompt 要求调研任务优先复用/申请这些搜索抓取能力；新增2项目录与排序测试。',
  'v0.2.0-rc.7 自动并发：max_parallel 默认改为 "auto"（也可显式设 1–6 作为硬上限）。自动模式按就绪 frontier 宽度、拓扑、平均预计时长、任务类型（research/coding/document/local_heavy/mixed）、硬件 CPU/内存护栏、当前会话其他活动任务和 provider 分布计算初始并发：min(就绪宽度,任务建议,硬件护栏,provider建议,6)。运行时使用全局与 provider 级 AIMD 窗口：连续成功加窗、429 乘性减半、慢响应/超时降窗；不同 provider 独立统计。支持 options.auto_ceiling、provider_default_limit、provider_limits；每次尝试在 node.last_attempt_metrics 记录 provider、throttled、durations 与 concurrency_after（global/provider 窗口），state.concurrency 保存任务画像、硬件护栏、选择节点、全局/各 provider 窗口和最近反馈，重启可从任务档案恢复。新增 5 项自动并发/硬件/provider AIMD/429档案测试。',
  'v0.2.0-rc.6 长任务提速：`advance` 改为关键路径（CPM/HEFT列表调度）优先的有界并行DAG执行，默认 max_parallel=2，多个就绪节点在同一批真实并发调用角色，完成后串行合并 mission.json 避免覆盖；AIMD 自适应限流按成功/429/慢响应增减有效并发（上限仍受 max_parallel 约束）；每节点每次尝试有 attempt_timeout_ms 硬超时（默认30分钟）以及提示级 max_search_queries=8 / max_fetched_pages=20 预算；VOI/Pandora 饱和早停；相同失败签名达到 max_same_failure=2 熔断（可设0关闭），低分平台早停与低成本预筛；任务内 evidence-cache.json 使用 BM25+余弦、RRF 融合、MMR 多样性复用已读证据与查询；model_cascade 按难度首路由、返工 UCB bandit 选择升级（用户看板覆盖优先）；可选 auto_split_on_failure 在重复失败后自动 HTN 拆分并生成归并节点；可选 hedge_after_ms 对关键路径首试启动冗余备份。新增 optimization.test.mjs 16项算法/并发/预算/缓存/级联/HTN/hedged 测试。',
  'v0.2.0-rc.5 看板唤醒消息修复：`agent.followup` 现在接收完整的 DSH UserMessage（id/role/content/source），修复“继续任务”和“原地换模型”写入缺少 role/id 的消息后导致所有后续请求 Invalid Request 的问题；附 `scripts/repair-poisoned-session.mjs`，可在完全退出 DSH 后扫描并修复已被旧版污染的历史会话（自动备份）。',
  'v0.2.0-rc.4 数据缺口与节点失败容错：专家可报告 data_gaps、completion_status 与无法完成原因；自检复核支持 pass_with_gaps / incomplete，数据缺口返工受 max_gap_reworks 硬上限保护；多节点任务用 critical_depends_on 区分决定性依赖，普通依赖未完成时下游仍继续并读取缺口，关键依赖失败的下游自动跳过；全部节点终态后进入裁决/综合，全部无成果时自动生成未完成说明；最终稿由主机自动附加“数据缺口与未完成事项（系统记录）”；新增 failure_policy（continue 默认 / escalate 严格）与 max_gap_reworks（默认1）；看板增加带缺口通过、未完成、跳过状态与原因显示。',
  'v0.2.0-rc.3 调研/工作流算法/自进化/流畅性：87项调研+12项工作流调研并入后目录846条/736条免费开源；workflow-algorithms.json登记12项算法调研；triage先判定direct/workflow并选择拓扑/算法；任务进入plan前自动获取所选算法对应的免费开源包（wheel/skill/source，持久能力库优先；无许可/商业/超大/manual项降级为原生算法，不执行未知构建/启动脚本），配置workflowAcquisition:false可关闭；plan做拓扑排序/传递约简/并行层/关键路径/难度提示；原生空闲低资源自进化（仅任务统计、规则提示、快照/回归回滚）；evolution-kit.json登记15项外部能力包按需安装/参考；tezhan_evolve自更新必须通过SHA-256/包名版本/doctor/完整测试，默认不自动覆盖，应用/回滚后需重启；看板仅在本预设会话轮询（活动1500ms/空闲5秒/隐藏暂停），payload不变不重渲染，仅运行角色时更新耗时，任务列表按每工作区index.json会话索引加载，能力库首次使用时才初始化。',
  'v0.1.0-rc.1 单专家独立插件：不设总裁，只保留一位特战专家；这一位专家亲自完成诊断、计划、节点执行、自检复核、综合裁决和交付。保留原方案的图形看板（紧凑/展开/放大/还原、文档 Portal 防裁切、草稿暂存）、DAG、自动能力安装与持久复用、自动推进、60 秒释放上限的快速停止、节点调整、原地换模型与全部安全门。使用独立的 @local/dsh-tezhan-xianfeng 包、tezhan 预设、.tezhan/runs 任务目录和 /tezhan-dashboard/api 接口，可与原总裁智囊团并存。',
  '持久开源能力库：首次激活在插件目录创建本插件的 capability-library/（或 TEZHAN_LIBRARY_DIR / capabilityLibraryDir 指定），成功安装的免费开源技能、Python/Node运行时和源码带版本/许可/逐文件SHA-256存入；后续类似任务自动校验复用，损坏对象拒绝信任并回退正常检索。原生DSH插件仍由管理器全局持有，仅记录来源。库是可写本机数据，不包含在静态发布ZIP内。',
  '完整说明见 tezhan-xianfeng/README.md、docs/安装使用配置说明书.docx 与 docs/安装与移植.md。更新已安装插件后请重启DSH。',
  'SHA256SUMS.txt 用于传输后核对文件完整性。',
  '',
].join('\n')
fs.writeFileSync(path.join(stage, '先读我-dsh-portable.md'), readme, 'utf8')

const files = listFiles(bag)
const sums = files.map(relative => {
  const data = fs.readFileSync(path.join(bag, ...relative.split('/')))
  return `${crypto.createHash('sha256').update(data).digest('hex')}  ${relative}`
})
fs.writeFileSync(path.join(stage, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`, 'utf8')
const info = {
  schemaVersion: 1,
  kind: 'dsh-portable',
  title: '特战先锋',
  version: pkg.version,
  dshEngine: pkg.engines?.dsh ?? null,
  builtAt: new Date().toISOString(),
  containsSecrets: false,
  bag: 'tezhan-xianfeng',
  fileCount: files.length + 1,
  checksumsFile: 'SHA256SUMS.txt',
  note: '仅包含代码、文档、示例和测试；不包含 DSH 本体、API 密钥、登录态、缓存或任务数据。',
}
fs.writeFileSync(path.join(stage, 'portable-info.json'), JSON.stringify(info, null, 2), 'utf8')

fs.mkdirSync(dist, { recursive: true })
const zipPath = path.join(dist, `特战先锋-dsh-portable-${pkg.version}.zip`)
if (fs.existsSync(zipPath)) fs.rmSync(zipPath)
let result
if (process.platform === 'win32') {
  result = spawnSync('tar.exe', ['-a', '-c', '-f', zipPath, '-C', stage, 'tezhan-xianfeng', 'SHA256SUMS.txt', 'portable-info.json', '先读我-dsh-portable.md'], { encoding: 'utf8' })
} else {
  result = spawnSync('zip', ['-qr', zipPath, 'tezhan-xianfeng', 'SHA256SUMS.txt', 'portable-info.json', '先读我-dsh-portable.md'], { cwd: stage, encoding: 'utf8' })
}
if (result.status !== 0) {
  console.error(result.stderr || result.stdout || '无法创建 ZIP')
  console.error(`暂存目录保留在 ${stage}，可手动压缩后删除。`)
  process.exit(1)
}
fs.rmSync(stage, { recursive: true, force: true })
const size = fs.statSync(zipPath).size
const sha = crypto.createHash('sha256').update(fs.readFileSync(zipPath)).digest('hex')
fs.writeFileSync(`${zipPath}.sha256`, `${sha}  ${path.basename(zipPath)}\n`, 'utf8')
console.log(JSON.stringify({ zip: zipPath, bytes: size, files: info.fileCount, sha256: sha }, null, 2))
