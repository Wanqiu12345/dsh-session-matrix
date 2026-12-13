// 压缩计数口径回归：全量压缩按 compactionId 去重（summary 优先，checkpoint 兜底），
// prune 单独计数、绝不并进「压缩次数」，失败事务（只有 compaction/end + error）不计。
//
// 口径依据（三方一致）：
//   - 0.3.0-rc.1 dsh-compaction-basic：成功事务在同步提交步写 compaction/summary +
//     checkpoint 用户消息；失败只写 compaction/end（带 error），不产生 summary。
//   - 社区插件 dsh-compaction-counter：只数 summary，明确「prune 不是压缩」。
//   - 真机日志实测：一次裁剪会产生多条 compaction/prune（一条工具输出一条事件），
//     合并计入会把次数放大数倍。
import assert from 'node:assert/strict'
import { countCheckpoints } from '../lib/index.js'

let passed = 0
function it(name, fn) {
  try {
    fn()
    passed += 1
    console.log('  ok', name)
  } catch (error) {
    console.error('  FAIL', name, '\n', error?.stack ?? error)
    process.exitCode = 1
  }
}

// 一次成功的压缩事务：start → summary → checkpoint 用户消息 → end
function compaction(seq, id, time) {
  return [
    { seq, time, type: 'compaction/start', data: { compactionId: id } },
    { seq: seq + 1, time, type: 'compaction/summary', data: { compactionId: id, shadowedSeqs: [1, 2] } },
    { seq: seq + 2, time, type: 'user/message', data: { content: 'summary', source: { kind: 'compact-checkpoint', compactionId: id } } },
    { seq: seq + 3, time, type: 'compaction/end', data: { compactionId: id } },
  ]
}

// 一次失败的压缩尝试：start → end（带 error），没有 summary/checkpoint
function failedCompaction(seq, id, time) {
  return [
    { seq, time, type: 'compaction/start', data: { compactionId: id } },
    { seq: seq + 1, time, type: 'compaction/end', data: { compactionId: id, error: { message: 'boom' } } },
  ]
}

it('每次成功压缩只计一次（summary 与 checkpoint 去重）', () => {
  const events = [...compaction(0, 'c1', 1000)]
  const r = countCheckpoints(events)
  assert.equal(r.compactions, 1, '一次事务 = 一次压缩')
  assert.equal(r.fullCompactions, 1)
  assert.equal(r.pruneCompactions, 0)
  assert.equal(r.lastCompactionAt, 1000)
})

it('多次压缩按 compactionId 累加', () => {
  const events = [...compaction(0, 'c1', 1000), ...compaction(10, 'c2', 2000), ...compaction(20, 'c3', 3000)]
  const r = countCheckpoints(events)
  assert.equal(r.compactions, 3)
  assert.equal(r.lastCompactionAt, 3000, '取最后一次成功压缩时间')
})

it('失败事务不计（只有 start + end(error)）', () => {
  const events = [...failedCompaction(0, 'f1', 1000), ...compaction(10, 'c1', 2000)]
  const r = countCheckpoints(events)
  assert.equal(r.compactions, 1)
})

it('prune 单独计数，不并入压缩次数', () => {
  const prunes = Array.from({ length: 5 }, (_, i) => ({
    seq: 100 + i, time: 5000 + i, type: 'compaction/prune', data: { shadowedSeqs: [i] },
  }))
  const r = countCheckpoints([...compaction(0, 'c1', 1000), ...prunes])
  assert.equal(r.compactions, 1, '裁剪 5 条工具输出仍是 1 次压缩')
  assert.equal(r.pruneCompactions, 5, '裁剪条数如实单列')
})

it('lastCompactionAt 不被 prune 推进（十分钟降级只认全量压缩）', () => {
  const r = countCheckpoints([
    ...compaction(0, 'c1', 1000),
    { seq: 50, time: 9999, type: 'compaction/prune', data: { shadowedSeqs: [1] } },
  ])
  assert.equal(r.lastCompactionAt, 1000)
})

it('只有 checkpoint 的旧格式仍可计数（无 summary 时兜底）', () => {
  const r = countCheckpoints([
    { seq: 0, time: 1000, type: 'user/message', data: { source: { kind: 'compact-checkpoint', compactionId: 'old1' } } },
    { seq: 1, time: 2000, type: 'user/message', data: { source: { kind: 'compact-checkpoint', compactionId: 'old2' } } },
  ])
  assert.equal(r.compactions, 2)
  assert.equal(r.lastCompactionAt, 2000)
})

it('混装日志：无 id 的旧 checkpoint 不重复计入同次 summary', () => {
  // 0.3.0 之前的 checkpoint 没有 compactionId；升级后同一会话还会有带 id 的
  // summary。若把无 id 的 checkpoint 也计数，一次压缩会被算成两次。
  const r = countCheckpoints([
    { seq: 0, time: 500, type: 'user/message', data: { source: { kind: 'compact-checkpoint' } } },
    { seq: 1, time: 1000, type: 'compaction/summary', data: { compactionId: 'new1' } },
    { seq: 2, time: 1000, type: 'user/message', data: { source: { kind: 'compact-checkpoint', compactionId: 'new1' } } },
  ])
  assert.equal(r.compactions, 1, 'summary 与配对 checkpoint 只算一次')
})

it('普通用户消息与 checkpoint 区分', () => {
  const r = countCheckpoints([
    { seq: 0, time: 1000, type: 'user/message', data: { content: 'hi', source: { kind: 'user' } } },
    { seq: 1, time: 2000, type: 'assistant/message', data: { message: { content: 'yo' } } },
  ])
  assert.equal(r.compactions, 0)
  assert.equal(r.lastCompactionAt, null)
})

console.log(`compaction-count.test.mjs — ${passed} passed, ${process.exitCode ? 1 : 0} failed`)
