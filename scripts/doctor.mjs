#!/usr/bin/env node
/** Offline preflight for the copied bag. Runtime model/search checking is done by DSH after install. */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const problems = []
const notes = []
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const need = (p) => { if (!fs.existsSync(path.join(root, p))) problems.push(`缺少 ${p}`) }
for (const p of ['package.json', 'cordis.patch.yml', 'index.js', 'client.js', 'portable.json', 'README.md', 'docs/DETAIL.md', 'docs/安装与移植.md', 'locale/zh.json', 'locale/en.json', 'icon.svg', 'skills/tezhan-xianfeng/SKILL.md', 'catalog/free-capabilities.json', 'evolution-kit.json', 'workflow-algorithms.json']) need(p)
let pkg, manifest
try { pkg = JSON.parse(read('package.json')); manifest = JSON.parse(read('portable.json')) } catch (e) { problems.push(`清单 JSON 无法解析：${e.message}`) }
if (pkg && manifest) {
  if (pkg.name !== manifest.name) problems.push('package.json 与 portable.json 的包名不一致')
  if (pkg.dsh?.bundle?.patch !== './cordis.patch.yml') problems.push('package.json 没有声明 ./cordis.patch.yml bundle patch')
  if (pkg.dsh?.client?.platform !== 'web') problems.push('package.json 没有声明 web Client 模块')
  if (pkg.exports?.['./client'] !== './client.js') problems.push('package.json 没有导出 ./client.js')
  if (!pkg.engines?.dsh) notes.push('未声明 engines.dsh：不按DSH版本拒绝加载；实际兼容性由运行时行为与测试保证')
  const patch = read('cordis.patch.yml')
  if (!patch.includes('id: tezhan') || !patch.includes('id: tezhan-role')) problems.push('patch 缺少 tezhan 或 tezhan-role 预设')
  if (!patch.includes('@local/dsh-tezhan-xianfeng')) problems.push('patch 未挂载本包插件')
  if (!patch.includes('id: tezhan-dashboard-client') || !patch.includes('dashboardClientOnly: true')) problems.push('patch 缺少根级、无副作用的 Client 挂载载体；DSH 0.4 可能扫描不到预设内插件')
  if (!patch.includes('tezhan_catalog_search')) notes.push('根 persona 尚未提及 tezhan_catalog_search')
  const catalog = JSON.parse(read('catalog/free-capabilities.json'))
  if (!Array.isArray(catalog.entries) || catalog.entries.length < 846) problems.push('内置免费能力目录条目不足或损坏')
  else {
    if (new Set(catalog.entries.map(e => e.id)).size !== catalog.entries.length) problems.push('内置目录存在重复 id')
    const free = catalog.entries.filter(e => e.freeOpenSource === true)
    if (free.length < 736) problems.push('内置目录免费开源条目不足')
    if (catalog.entries.some(e => !/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(e.url))) problems.push('内置目录含非法非GitHub URL')
    if (catalog.entries.some(e => e.freeOpenSource && e.install?.mode === 'reference')) { /* freely-licensed reference lists are allowed */ }
    notes.push(`内置目录：${catalog.entries.length} 条，免费开源 ${free.length} 条，其余 ${catalog.entries.length - free.length} 条仅参考（自定义/非商业/无明确许可/归档）`)
  }
  const kit = JSON.parse(read('evolution-kit.json'))
  if (!Array.isArray(kit.repos) || kit.repos.length < 14) problems.push('自进化能力包登记不足（应为用户列出的仓库与 SkillOpt-Sleep）')
  else if (!kit.repos.some(r => r.kitId === 'skillopt-sleep')) problems.push('自进化能力包缺少 SkillOpt-Sleep 条目')
  else if (kit.repos.some(r => !r.repo || !r.url || !r.role)) problems.push('自进化能力包条目缺少 repo/url/role')
  else notes.push(`自进化能力包：${kit.repos.length} 项外部仓库登记（原生内核位于 lib/evolution.mjs；外部仓库按需安装或参考）`)
  const html = read('icon.svg')
  const workflowAlgorithms = JSON.parse(read('workflow-algorithms.json'))
  if (!Array.isArray(workflowAlgorithms.items) || workflowAlgorithms.items.length < 12) problems.push('工作流算法调研登记不足（应为 12 项）')
  else if (!workflowAlgorithms.items.some(i => i.status === 'commercial-not-open-source')) problems.push('工作流算法调研缺少对商业产品（Copilot Fusion/HydraFusion）的明确标注')
  else notes.push(`工作流算法调研：${workflowAlgorithms.items.length} 项；原生优化器位于 lib/workflow.mjs，第三方包按许可/形态按需获取或仅参考`)
  if (!/<svg[^>]+viewBox="0 0 36 36"/.test(html) || /<script|<foreignObject/.test(html)) problems.push('icon.svg 不符合自包含 36×36 图标约定')
}
for (const forbidden of ['.env', '.credentials.yaml', 'credentials.json', '.tezhan', 'dist', 'test/probe.out.json', 'test/e2e-git.out.json']) {
  if (fs.existsSync(path.join(root, forbidden))) notes.push(`当前目录含有不应打进便携包的运行数据/凭据候选：${forbidden}。构建脚本会排除，但请勿手动把整个目录压缩分发。`)
}
const major = Number(process.versions.node.split('.')[0])
if (major < 20) problems.push(`Node.js 版本过低（${process.versions.node}）；建议 DSH 自带 Node 运行打包/测试脚本`)
// Import-only checks catch syntax errors before installing.
for (const file of ['lib/validation.mjs', 'lib/store.mjs', 'lib/prompts.mjs', 'lib/schemas.mjs', 'lib/catalog.mjs', 'lib/library.mjs', 'lib/capabilities.mjs', 'lib/coordinator.mjs', 'lib/evolution.mjs', 'lib/workflow.mjs']) {
  try { await import(new URL(`../${file}`, import.meta.url)) } catch (e) { problems.push(`模块无法加载 ${file}：${e.message}`) }
}
console.log(JSON.stringify({ package: pkg?.name, version: pkg?.version, dshEngine: pkg?.engines?.dsh, offlineChecks: problems.length ? 'failed' : 'passed', problems, notes, runtimeChecks: ['把本目录安装到 DSH → 新建会话选“特战先锋” → 让主持人调用 tezhan_routes 查看真实模型路由', '确认搜索/抓取服务可用后，再让专家开展需要联网取证的任务'] }, null, 2))
if (problems.length) process.exit(1)
