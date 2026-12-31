import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeTeam, normalizePlan, normalizeOptions, normalizeTriage, normalizeReview, normalizeResult, normalizeSynthesis,
  TezhanInputError,
} from '../lib/validation.mjs'
import { canonicalJson } from '../index.js'

const model = (name) => ({ provider: 'provider-x', model: name })
const expert = (id = 'solo') => ({ id, role: '特战专家', skills: ['分析'], knowledge: ['领域知识'], model: model('m-solo') })
const validTeam = () => ({ expert: expert('solo') })

test('特战先锋不设总裁，只允许恰好一位特战专家', () => {
  const team = normalizeTeam(validTeam())
  assert.equal(team.experts.length, 1)
  assert.equal(team.experts[0].id, 'solo')
  assert.equal(team.leader, undefined)
  assert.equal(normalizeTeam({ experts: [expert('solo')] }).experts[0].id, 'solo')
  assert.equal(normalizeTeam(expert('solo')).experts[0].id, 'solo')
  assert.equal(normalizeTeam({ expert: { role: '特战专家', skills: ['分析'], knowledge: ['领域知识'], model: model('m-solo') } }).experts[0].id, 'expert')
  assert.throws(() => normalizeTeam({ leader: { role: '专家', skills: ['x'], knowledge: ['y'], model: model('x') }, experts: [expert('solo')] }), /不设总裁/)
  assert.throws(() => normalizeTeam({ experts: [] }), /恰好包含 1 项/)
  assert.throws(() => normalizeTeam({ experts: [expert('a'), expert('b')] }), /恰好包含 1 项/)
  assert.throws(() => normalizeTeam({ experts: [expert('a'), expert('b'), expert('c')] }), /恰好包含 1 项/)
  assert.throws(() => normalizeTeam({ expert: expert('leader') }), /不能使用保留值 leader/)
})

test('角色需要技能、知识背景与明确模型，密钥字段不会被接受为模型的一部分', () => {
  const t = validTeam(); t.expert.skills = []
  assert.throws(() => normalizeTeam(t), /skills/)
  const t2 = validTeam(); t2.expert.knowledge = []
  assert.throws(() => normalizeTeam(t2), /knowledge/)
  const t3 = validTeam(); t3.expert.model = { ...model('x'), api_key: 'secret' }
  assert.throws(() => normalizeTeam(t3), /api_key/)
})

test('特战专家计划：所有节点归唯一专家、有效依赖、可检测环', () => {
  const team = normalizeTeam(validTeam())
  const options = normalizeOptions({})
  const raw = { strategy: '单专家分阶段执行与自检复核', nodes: [
    { id: 'T1', title: '甲', owner: 'solo', task: '做甲', acceptance_criteria: ['有证据'] },
    { id: 'T2', title: '乙', owner: 'solo', task: '做乙', depends_on: ['T1'], acceptance_criteria: ['已复核'] },
    { id: 'T3', title: '丙', owner: 'solo', task: '做丙', acceptance_criteria: ['有反方意见'] },
  ] }
  const plan = normalizePlan(raw, team, options)
  assert.equal(plan.nodes.length, 3)
  assert.equal(normalizeOptions({ max_nodes: 1 }).max_nodes, 1)
  const empty = structuredClone(raw); empty.nodes = []
  assert.throws(() => normalizePlan(empty, team, options), /不能为空/)
  const cycle = structuredClone(raw); cycle.nodes[0].depends_on = ['T2']
  assert.throws(() => normalizePlan(cycle, team, options), /存在环/)
  const badOwner = structuredClone(raw); badOwner.nodes[0].owner = 'ghost'
  assert.throws(() => normalizePlan(badOwner, team, options), /不是已登记专家/)
  const noCriterion = structuredClone(raw); noCriterion.nodes[0].acceptance_criteria = []
  assert.throws(() => normalizePlan(noCriterion, team, options), /acceptance_criteria/)
})

test('人工决策路径保留安全默认项；返工复核必须有可执行反馈', () => {
  const mission = { title: 't', background: 'b', objective: 'o' }
  const triage = normalizeTriage({ verdict: 'revise', assessment: '目标冲突', rationale: '需要取舍', user_options: [{ label: '批准修订', effect: 'approve_revised', description: '按新范围' }, { label: '取消', effect: 'cancel' }] }, mission)
  assert.deepEqual(triage.user_options.map(o => o.effect), ['approve_revised', 'cancel', 'needs_more_info'])
  assert.throws(() => normalizeReview({ verdict: 'rework', feedback: '' }), /具体 feedback/)
  assert.equal(normalizeReview({ verdict: 'pass', score: 82, feedback: '可以' }).verdict, 'pass')
  assert.ok(new TezhanInputError('x') instanceof Error)
})

test('工具输出边界会移除 undefined 可选字段以满足 DSH lossless JSON 校验', () => {
  const result = canonicalJson({ ok: true, data: { nodes: [{ id: 'T1', feedback: undefined }], note: undefined } })
  assert.deepEqual(result, { ok: true, data: { nodes: [{ id: 'T1' }] } })
})

test('triage 输出执行路径与复杂度，direct 强制单节点；缺省时按复杂度回退', () => {
  const mission = { title: 't', background: 'b', objective: 'o' }
  const direct = normalizeTriage({ verdict: 'proceed', workflow_mode: 'direct', complexity: 'simple', estimated_nodes: 9, workflow_rationale: '单步', assessment: '可执行' }, mission)
  assert.equal(direct.workflow_mode, 'direct')
  assert.equal(direct.estimated_nodes, 1)
  assert.equal(direct.workflow_rationale, '单步')
  const fallback = normalizeTriage({ verdict: 'proceed', assessment: '可执行' }, mission)
  assert.equal(fallback.workflow_mode, 'workflow')
  assert.equal(fallback.complexity, 'moderate')
  assert.equal(fallback.estimated_nodes, 4)
  const simple = normalizeTriage({ verdict: 'proceed', complexity: 'simple', assessment: '可执行' }, mission)
  assert.equal(simple.workflow_mode, 'direct')
})

test('synthesis 保留 direct 模式的文件产物列表以进行交付验证', () => {
  const s = normalizeSynthesis({ title: 't', executive_summary: 'e', final_markdown: '# x', artifacts: [{ path: 'outputs/a.txt', description: 'a' }] })
  assert.deepEqual(s.artifacts, [{ path: 'outputs/a.txt', description: 'a' }])
  assert.equal(normalizeSynthesis({ title: 't', final_markdown: '# x' }).artifacts.length, 0)
})

test('容错选项、关键依赖、数据缺口回执与带缺口通过/无法完成评审均可校验', () => {
  const options = normalizeOptions({ failure_policy: 'continue', max_gap_reworks: 1 })
  assert.equal(options.failure_policy, 'continue')
  assert.equal(options.max_gap_reworks, 1)
  assert.throws(() => normalizeOptions({ failure_policy: 'stop' }), /failure_policy/)
  assert.throws(() => normalizeOptions({ max_gap_reworks: 4 }), /max_gap_reworks/)
  const team = normalizeTeam(validTeam())
  const plan = normalizePlan({
    nodes: [
      { id: 'T1', title: '数据', owner: 'solo', task: '搜集数据', acceptance_criteria: ['记录可得数据'] },
      { id: 'T2', title: '分析', owner: 'solo', task: '分析', depends_on: ['T1'], critical_depends_on: [], acceptance_criteria: ['形成结论'] },
      { id: 'T3', title: '复核', owner: 'solo', task: '复核', acceptance_criteria: ['指出风险'] },
    ],
  }, team, options)
  assert.deepEqual(plan.nodes[1].critical_depends_on, [])
  assert.throws(() => normalizePlan({
    nodes: plan.nodes.map(n => n.id === 'T2' ? { ...n, critical_depends_on: ['T3'] } : n),
  }, team, options), /critical_depends_on/)
  const result = normalizeResult({ completion_status: 'cannot_complete', data_gaps: [{ gap: '某细分市场数据不可得', why_unavailable: '公开来源未披露', impact: '规模测算不完整' }], limitations: ['已停止继续搜索'] })
  assert.equal(result.completion_status, 'cannot_complete')
  assert.equal(result.data_gaps[0].gap, '某细分市场数据不可得')
  assert.ok(result.summary)
  const review = normalizeReview({ verdict: 'pass_with_gaps', feedback: '核心方法成立，缺口已披露', data_gaps: [{ gap: '价格数据缺失', impact: '置信度下降' }] })
  assert.equal(review.verdict, 'pass_with_gaps')
  assert.equal(review.data_gaps[0].impact, '置信度下降')
  assert.equal(normalizeReview({ verdict: 'incomplete', feedback: '关键数据无法获得' }).verdict, 'incomplete')
})
