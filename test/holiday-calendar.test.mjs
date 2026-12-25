/**
 * 2027 statutory holiday calendar, peak/off-peak rule, coverage warning,
 * and single-source consistency between the top-bar badge and log-based cost.
 *
 * Official source: 国务院办公厅关于2027年部分节假日安排的通知
 * 国办发明电〔2026〕10号，2026-11-05
 * https://www.gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html
 * (including footnote ① correcting 2月5日 to 周五).
 */
import { readFileSync } from 'node:fs'
import {
  HOLIDAY_CALENDAR, COVERAGE, isYearCovered, isHoliday,
  isPeakTime, tariffOf, calendarCoverageFor, coverageLabel,
} from '../lib/holiday-calendar.js'
import { splitUsageEvents } from '../lib/usage-split.js'

const pass = []
const fail = []
const check = (label, fn) => {
  try { fn(); pass.push(label) } catch (error) { fail.push(`${label}: ${error.message}`) }
}
const assert = (cond, message) => { if (!cond) throw new Error(message) }
const assertEq = (a, b, message) => { if (a !== b) throw new Error(`${message}: got ${a}, expected ${b}`) }

/** Beijing wall-clock -> epoch ms (UTC = Beijing - 8h). */
const bj = (y, m, d, h = 10, min = 0) => Date.UTC(y, m - 1, d, h - 8, min)
const days = (startIso, n) => {
  const out = []
  const t = Date.parse(startIso + 'T00:00:00Z')
  for (let i = 0; i < n; i += 1) out.push(new Date(t + i * 86_400_000).toISOString().slice(0, 10))
  return out
}
const usageEvent = (ms) => ({
  type: 'assistant/message',
  time: ms,
  data: { usage: { inputTokens: 1000, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 100 } },
})

const OFFICE_2027 = {
  '元旦': days('2027-01-01', 3),
  '春节': days('2027-02-05', 9),
  '清明': days('2027-04-03', 3),
  '劳动节': days('2027-05-01', 5),
  '端午': ['2027-06-09'],
  '中秋': ['2027-09-15'],
  '国庆': days('2027-10-01', 7),
}

// ── Coverage metadata ───────────────────────────────────────────────────────
check('日历覆盖范围显式标注为 2026–2027', () => {
  assertEq(COVERAGE.firstYear, 2026, 'firstYear')
  assertEq(COVERAGE.lastYear, 2027, 'lastYear')
  assertEq(coverageLabel(), '2026–2027', 'coverageLabel')
  assertEq(isYearCovered(2026), true, '2026 covered')
  assertEq(isYearCovered(2027), true, '2027 covered')
  assertEq(isYearCovered(2028), false, '2028 uncovered')
})

check('2027 日历与国办发明电〔2026〕10号逐日一致（29 天，7 个假期）', () => {
  const expected = Object.values(OFFICE_2027).flat()
  assertEq(expected.length, 29, 'official holiday day count')
  const actual = [...HOLIDAY_CALENDAR[2027].holidays].sort()
  assertEq(JSON.stringify(actual), JSON.stringify(expected.sort()), '2027 holiday list')
  assertEq(HOLIDAY_CALENDAR[2027].docNo, '国办发明电〔2026〕10号', 'docNo')
  assertEq(HOLIDAY_CALENDAR[2027].publishedAt, '2026-11-05', 'publishedAt')
  assertEq(JSON.stringify(HOLIDAY_CALENDAR[2027].makeUpWorkdays.sort()),
    JSON.stringify(['2027-01-31', '2027-02-14', '2027-05-08', '2027-09-26', '2027-10-09'].sort()),
    'make-up workdays')
})

// ── Every 2027 statutory holiday ────────────────────────────────────────────
for (const [name, dates] of Object.entries(OFFICE_2027)) {
  check(`2027 ${name}（${dates[0]}–${dates[dates.length - 1]}，共 ${dates.length} 天）全天谷时`, () => {
    for (const iso of dates) {
      const [y, m, d] = iso.split('-').map(Number)
      assertEq(isHoliday(iso), true, `${iso} must be a holiday`)
      for (const hour of [0, 9, 10, 11, 14, 15, 17, 18, 23]) {
        const t = bj(y, m, d, hour)
        assertEq(isPeakTime(t), false, `${iso} ${hour}:00 must be off-peak`)
        assertEq(tariffOf(t).covered, true, `${iso} must be covered`)
      }
    }
  })
}

// ── Ordinary workday / weekend / hour boundaries (2027) ─────────────────────
check('2027 普通工作日按 09:00–12:00、14:00–18:00 峰时', () => {
  // 2027-03-02 周二
  const cases = [
    [8, 59, false], [9, 0, true], [11, 59, true], [12, 0, false],
    [13, 59, false], [14, 0, true], [17, 59, true], [18, 0, false],
  ]
  for (const [h, m, expected] of cases) {
    assertEq(isPeakTime(bj(2027, 3, 2, h, m)), expected, `2027-03-02 ${h}:${String(m).padStart(2, '0')}`)
  }
})

check('2027 普通周末全天谷时', () => {
  for (const iso of ['2027-03-06', '2027-03-07']) {
    const [y, m, d] = iso.split('-').map(Number)
    for (const hour of [10, 15, 17]) assertEq(isPeakTime(bj(y, m, d, hour)), false, `${iso} ${hour}:00`)
  }
})

check('2027 调休上班的周末仍按周末谷时（1/31、2/14、5/8、9/26、10/9）', () => {
  for (const iso of HOLIDAY_CALENDAR[2027].makeUpWorkdays) {
    const [y, m, d] = iso.split('-').map(Number)
    for (const hour of [10, 15]) {
      assertEq(isPeakTime(bj(y, m, d, hour)), false, `调休 ${iso} ${hour}:00 应为谷时`)
    }
  }
})

check('2027 假期前后的工作日边界判定正确', () => {
  const peaks = [
    '2027-01-04', // 元旦后周一
    '2027-02-04', // 春节前周四
    '2027-04-06', // 清明后周二
    '2027-05-06', // 劳动节后周四
    '2027-06-10', // 端午后周四
    '2027-09-16', // 中秋后周四
    '2027-10-08', // 国庆后周五
  ]
  for (const iso of peaks) {
    const [y, m, d] = iso.split('-').map(Number)
    assertEq(isPeakTime(bj(y, m, d, 10)), true, `${iso} 10:00 应为峰时`)
    assertEq(isPeakTime(bj(y, m, d, 15)), true, `${iso} 15:00 应为峰时`)
  }
})

// ── Cross-year boundary ─────────────────────────────────────────────────────
check('跨年边界 2026-12-31 → 2027-01-01 → 2027-01-04', () => {
  const dec31 = bj(2026, 12, 31, 10)
  const jan1 = bj(2027, 1, 1, 10)
  const jan4 = bj(2027, 1, 4, 10)
  assertEq(tariffOf(dec31).peak, true, '2026-12-31 周四 10:00 峰时')
  assertEq(tariffOf(dec31).covered, true, '2026-12-31 已覆盖')
  assertEq(tariffOf(dec31).year, 2026, '2026-12-31 年份')
  assertEq(tariffOf(jan1).peak, false, '2027-01-01 元旦 10:00 谷时')
  assertEq(tariffOf(jan1).covered, true, '2027-01-01 已覆盖')
  assertEq(tariffOf(jan1).year, 2027, '2027-01-01 年份')
  assertEq(tariffOf(bj(2027, 1, 3, 15)).peak, false, '2027-01-03 元旦最后一天谷时')
  assertEq(tariffOf(jan4).peak, true, '2027-01-04 周一 10:00 恢复峰时')
  // 北京时间跨年不等于 UTC 跨年：2026-12-31 16:00 UTC = 2027-01-01 00:00 北京
  const utcCross = Date.UTC(2026, 11, 31, 16)
  assertEq(calendarCoverageFor(utcCross).year, 2027, 'UTC 2026 但北京时间已是 2027')
  assertEq(isPeakTime(utcCross), false, '2027 元旦零点谷时')
})

// ── Uncovered future years ──────────────────────────────────────────────────
check('未覆盖年份显式标记数据不完整，不静默当作完整日历', () => {
  const y2028 = tariffOf(bj(2028, 1, 3, 10)) // 周一 10:00，但 2028 通知未收录
  assertEq(y2028.covered, false, '2028 covered 必须为 false')
  assertEq(y2028.year, 2028, 'year')
  assertEq(y2028.firstYear, 2026, 'firstYear')
  assertEq(y2028.lastYear, 2027, 'lastYear')
  assertEq(y2028.source, null, '未覆盖年份无通知来源')
  assertEq(tariffOf(bj(2028, 1, 1, 10)).covered, false, '2028 元旦也不得声称有官方日历')
})

check('历史费用统计 splitUsageEvents 对 2028 年份标记 uncoveredYears', () => {
  const events = [
    usageEvent(bj(2027, 1, 1, 10)),  // 元旦 → off
    usageEvent(bj(2027, 3, 2, 10)),  // 普通工作日 → peak
    usageEvent(bj(2028, 1, 3, 10)),  // 未覆盖年份 → off? 不，weekday 规则给 peak，但须标记未覆盖
    usageEvent(bj(2029, 6, 6, 10)),  // 另一个未覆盖年份
  ]
  const split = splitUsageEvents(events)
  assertEq(split.requests, 4, 'requests')
  assertEq(split.peak.uncached, 3000, 'peak uncached (2027 工作日 + 2028 周一)')
  assertEq(split.off.uncached, 1000, 'off uncached (2027 元旦)')
  assertEq(JSON.stringify(split.uncoveredYears), '[2028,2029]', 'uncoveredYears')
})

check('历史费用统计：2027 各节假日请求全部落入谷桶', () => {
  const events = Object.values(OFFICE_2027).flat().map(iso => {
    const [y, m, d] = iso.split('-').map(Number)
    return usageEvent(bj(y, m, d, 10))
  })
  const split = splitUsageEvents(events)
  assertEq(split.requests, 29, '29 holiday requests')
  assertEq(split.peak.uncached, 0, 'no holiday request in peak bucket')
  assertEq(split.off.uncached, 29000, 'all holiday requests in off bucket')
  assertEq(JSON.stringify(split.uncoveredYears), '[]', 'no uncovered years')
})

// ── Single-source consistency: top banner vs historical cost ────────────────
const client = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const b = client.indexOf('    // BEGIN GENERATED HOLIDAY CALENDAR (scripts/sync-calendar.mjs) — DO NOT EDIT BY HAND')
const e = client.indexOf('    // END GENERATED HOLIDAY CALENDAR', b)
check('client.js 内嵌日历与 holiday-calendar.js 完全一致（防漂移）', () => {
  assert(b >= 0 && e > b, 'generated calendar block missing')
  const generated = new Function(client.slice(b, e) + '\nreturn { HOLIDAY_CALENDAR_DATA, CALENDAR_COVERAGE, CN_HOLIDAYS, BEIJING_OFFSET_MS }')()
  assertEq(JSON.stringify(generated.HOLIDAY_CALENDAR_DATA), JSON.stringify(HOLIDAY_CALENDAR), 'calendar data drift')
  assertEq(JSON.stringify(generated.CALENDAR_COVERAGE), JSON.stringify(COVERAGE), 'coverage drift')
  assertEq(generated.BEIJING_OFFSET_MS, 8 * 3600e3, 'timezone offset drift')
  assertEq(generated.CN_HOLIDAYS.size, HOLIDAY_CALENDAR[2026].holidays.length + HOLIDAY_CALENDAR[2027].holidays.length, 'holiday set size')
})

check('顶栏 peakState 与历史计费 isPeakTime 在 2026/2027/2028 逐日一致', () => {
  const start = client.indexOf('    function beijingClock(now) {')
  const end = client.indexOf('    function peakNow(now = Date.now()) {', start)
  assert(start >= 0 && end > start, 'client peak helpers missing')
  // 传入 client.js 的真实日历常量与北京时间偏移，执行顶栏的判定函数本体
  const gen = new Function(client.slice(b, e)
    + '\nreturn { CN_HOLIDAYS, CALENDAR_COVERAGE, BEIJING_OFFSET_MS }')()
  const probe = new Function('CN_HOLIDAYS', 'CALENDAR_COVERAGE', 'BEIJING_OFFSET_MS',
    client.slice(start, end).replace('    function peakState(now = Date.now()) {', '    function peakState(now) {')
    + '\nreturn { peakState, calendarCovered }')(
      gen.CN_HOLIDAYS, gen.CALENDAR_COVERAGE, gen.BEIJING_OFFSET_MS)
  for (const year of [2026, 2027, 2028]) {
    for (let m = 1; m <= 12; m += 1) {
      const dim = new Date(Date.UTC(year, m, 0)).getUTCDate()
      for (let d = 1; d <= dim; d += 1) {
        for (const hour of [10, 15]) {
          const t = bj(year, m, d, hour)
          const badge = probe.peakState(t)
          const billing = tariffOf(t)
          assertEq(badge.peak, billing.peak, `banner/billing peak mismatch ${year}-${m}-${d} ${hour}:00`)
          assertEq(badge.covered, billing.covered, `banner/billing coverage mismatch ${year}-${m}-${d}`)
        }
      }
    }
  }
  assertEq(probe.calendarCovered('2027-01-01'), true, 'sanity 2027 covered')
})

// ── Top-bar countdown must not misread coverage changes as peak switches ──
check('顶栏峰谷切换只认 peak 变化，不把跨年覆盖率变化当切换', () => {
  const uiStart = client.indexOf('    function beijingClock(now) {')
  const uiEnd = client.indexOf('    /**\n     * Bottom-left module', uiStart)
  assert(uiStart >= 0 && uiEnd > uiStart, 'client tariff helpers missing')
  const gen = new Function(client.slice(b, e)
    + '\nreturn { CN_HOLIDAYS, CALENDAR_COVERAGE, BEIJING_OFFSET_MS }')()
  const T = {
    tariffPeakNow: 'PEAK_NOW', tariffOffNow: 'OFF_NOW', tariffBeijing: 'BEIJING',
    tariffNextOff: 'nextOff {t}', tariffNextPeak: 'nextPeak {t}',
    tariffCalendarIncomplete: 'incomplete {years} | {year}',
    tariffIn: (h, m) => `${h}h${m}m`, tariffPeak: 'P', tariffOff: 'O',
  }
  const React = { useMemo: fn => fn() }
  const h = (type, props, children) => ({ type, props, children })
  const ui = new Function('CN_HOLIDAYS', 'CALENDAR_COVERAGE', 'BEIJING_OFFSET_MS', 'T', 'React', 'h',
    client.slice(uiStart, uiEnd) + '\nreturn { peakSwitch, peakState, TariffBadge }')(
    gen.CN_HOLIDAYS, gen.CALENDAR_COVERAGE, gen.BEIJING_OFFSET_MS, T, React, h)
  // 2027-12-31 23:30 北京 = 跨入未覆盖的 2028 年，但仍是谷时；下一次峰时是 1/3 周一 09:00
  const next = ui.peakSwitch(bj(2027, 12, 31, 23, 30))
  assertEq(next.at, bj(2028, 1, 3, 9), 'next peak must be 2028-01-03 09:00 Beijing')
  assertEq(next.toPeak, true, 'next peak direction')
  assertEq(next.covered, false, 'target year is uncovered')
  // 2026-12-31 23:30 → 2027 元旦 + 周末后 1/4 周一 09:00，不是 1/1 00:00
  const next2 = ui.peakSwitch(bj(2026, 12, 31, 23, 30))
  assertEq(next2.at, bj(2027, 1, 4, 9), 'next peak must be 2027-01-04 09:00 Beijing')

  const dec30 = ui.TariffBadge({ now: bj(2027, 12, 31, 17, 30) })
  assert(dec30.props['data-tip'].includes('nextOff 0h30m'), 'covered boundary should still count down to 18:00 off-peak')
  assertEq(dec30.children, 'P', 'peak label while still on a covered weekday')

  // 23:30 下一次切换落在未覆盖的 2028 → 收起倒计时，不承诺“X 后进入峰时”
  const dec31 = ui.TariffBadge({ now: bj(2027, 12, 31, 23, 30) })
  assert(!dec31.props['data-tip'].includes('nextPeak'), 'must not promise a switch into uncovered year')
  assert(!dec31.props['data-tip'].includes('incomplete'), 'current instant (2027) is still covered')

  // 真正进入 2028：徽标带 ? 与虚线样式，提示里写明覆盖范围 2026–2027，不给倒计时
  const jan1 = ui.TariffBadge({ now: bj(2028, 1, 1, 12) })
  assertEq(jan1.children, 'O?', 'uncovered label must carry ?')
  assert(jan1.props.className.includes('is-unknown'), 'uncovered badge must use dashed style class')
  assert(jan1.props['data-tip'].includes('incomplete 2026–2027 | 2028'), 'coverage label must be 2026–2027')
  assert(!jan1.props['data-tip'].includes('nextPeak'), 'uncovered years must not show a countdown')
})

console.log(`holiday-calendar.test.mjs — ${pass.length} passed, ${fail.length} failed`)
for (const f of fail) console.log('  ✗ ' + f)
process.exit(fail.length ? 1 : 0)
