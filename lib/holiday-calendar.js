/**
 * China statutory holiday calendar + DeepSeek peak/off-peak tariff rule.
 *
 * DATA ONLY lives in {@link HOLIDAY_CALENDAR}: one entry per calendar year,
 * with the official State Council notice as its source. Extending to a new year
 * means adding ONE entry here (then running `node scripts/sync-calendar.mjs`
 * to mirror the data into the browser half) — no edit to the billing core,
 * the top-bar badge, or the tests' rule logic.
 *
 * Official DeepSeek tariff rule (Beijing time):
 *   - 09:00–12:00 and 14:00–18:00 on Mon–Fri are peak (2×).
 *   - All other hours, weekends, and statutory holidays are off-peak all day.
 *   - Make-up workdays (调休上班) that fall on a Saturday/Sunday stay off-peak:
 *     the official rule keys off the day of week, not the work schedule.
 *     `makeUpWorkdays` below is documentation only and never affects pricing.
 *
 * Coverage: {@link COVERAGE} names the exact years backed by an official notice.
 * Callers must check `covered` from {@link tariffOf} / {@link calendarCoverageFor}
 * and surface an incomplete-data warning for years outside that range instead of
 * presenting a weekday-only calculation as a complete estimate.
 */

export const BEIJING_OFFSET_MS = 8 * 3600e3

/** Inclusive ISO date range, UTC-based (dates are calendar labels, not instants). */
function range(startIso, days) {
  const list = []
  const t = Date.parse(startIso + 'T00:00:00Z')
  for (let i = 0; i < days; i += 1) list.push(new Date(t + i * 86_400_000).toISOString().slice(0, 10))
  return list
}

export const HOLIDAY_CALENDAR = {
  2026: {
    source: '国务院办公厅关于2026年部分节假日安排的通知',
    docNo: null,
    publishedAt: '2025-11-04',
    url: 'https://www.gov.cn/',
    holidays: [
      '2026-01-01', '2026-01-02', '2026-01-03',
      ...range('2026-02-15', 9),
      '2026-04-04', '2026-04-05', '2026-04-06',
      ...range('2026-05-01', 5),
      '2026-06-19', '2026-06-20', '2026-06-21',
      '2026-09-25', '2026-09-26', '2026-09-27',
      ...range('2026-10-01', 7),
    ],
    // Documented for reference only; weekends stay off-peak by official rule.
    makeUpWorkdays: [
      '2026-01-04', '2026-02-14', '2026-02-28',
      '2026-05-09', '2026-09-20', '2026-10-10',
    ],
  },
  2027: {
    source: '国务院办公厅关于2027年部分节假日安排的通知',
    docNo: '国办发明电〔2026〕10号',
    publishedAt: '2026-11-05',
    url: 'https://www.gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html',
    // 元旦 1/1–1/3；春节 2/5–2/13；清明 4/3–4/5；劳动节 5/1–5/5；
    // 端午 6/9；中秋 9/15；国庆 10/1–10/7（共 29 天，国务院公报原文及脚注更正）。
    holidays: [
      ...range('2027-01-01', 3),
      ...range('2027-02-05', 9),
      ...range('2027-04-03', 3),
      ...range('2027-05-01', 5),
      '2027-06-09',
      '2027-09-15',
      ...range('2027-10-01', 7),
    ],
    // 1/31、2/14、5/8、9/26、10/9 上班；仍按周末谷时处理。
    makeUpWorkdays: [
      '2027-01-31', '2027-02-14', '2027-05-08',
      '2027-09-26', '2027-10-09',
    ],
  },
}

const YEARS = Object.keys(HOLIDAY_CALENDAR).map(Number).sort((a, b) => a - b)

/** Explicit coverage metadata — never infer coverage from an empty holiday set. */
export const COVERAGE = Object.freeze({
  years: YEARS,
  firstYear: YEARS[0],
  lastYear: YEARS[YEARS.length - 1],
})

const HOLIDAYS = new Set(Object.values(HOLIDAY_CALENDAR).flatMap(entry => entry.holidays))

export function isYearCovered(year) {
  return Object.prototype.hasOwnProperty.call(HOLIDAY_CALENDAR, String(year))
}

export function isHoliday(dateIso) {
  return HOLIDAYS.has(dateIso)
}

export function coverageLabel() {
  return COVERAGE.years.length > 1
    ? `${COVERAGE.firstYear}–${COVERAGE.lastYear}`
    : String(COVERAGE.firstYear)
}

/** Beijing-time calendar coverage for an instant. */
export function calendarCoverageFor(epochMs) {
  if (!Number.isFinite(epochMs)) {
    return { year: null, covered: false, firstYear: COVERAGE.firstYear, lastYear: COVERAGE.lastYear, source: null }
  }
  const year = new Date(epochMs + BEIJING_OFFSET_MS).getUTCFullYear()
  const entry = HOLIDAY_CALENDAR[year]
  return {
    year,
    covered: Boolean(entry),
    firstYear: COVERAGE.firstYear,
    lastYear: COVERAGE.lastYear,
    source: entry ? [entry.docNo, entry.source, entry.publishedAt].filter(Boolean).join(' · ') : null,
  }
}

/** Peak/off-peak decision plus explicit calendar coverage for that instant. */
export function tariffOf(epochMs) {
  const coverage = calendarCoverageFor(epochMs)
  if (!Number.isFinite(epochMs)) return { peak: false, ...coverage }
  const shifted = new Date(epochMs + BEIJING_OFFSET_MS)
  const date = shifted.toISOString().slice(0, 10)
  const weekday = shifted.getUTCDay()
  const hour = shifted.getUTCHours()
  // Statutory holidays and weekends bill off-peak all day; make-up workdays
  // never turn a Saturday/Sunday into a peak weekday.
  const peak = !HOLIDAYS.has(date)
    && weekday !== 0 && weekday !== 6
    && ((hour >= 9 && hour < 12) || (hour >= 14 && hour < 18))
  return { peak, ...coverage }
}

/** Backward-compatible boolean peak check (billing core). */
export function isPeakTime(epochMs) {
  return tariffOf(epochMs).peak
}
