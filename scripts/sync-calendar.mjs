/**
 * Mirror the single-source holiday calendar into the browser half.
 *
 * client.js is loaded by DSH's ModuleLoader factory (no local ES imports), so
 * it cannot `import '../lib/holiday-calendar.js'`. This script writes an exact
 * JSON snapshot of HOLIDAY_CALENDAR / COVERAGE between generated markers;
 * test/holiday-calendar.test.mjs fails if the two ever drift.
 *
 * Usage: node scripts/sync-calendar.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { HOLIDAY_CALENDAR, COVERAGE, BEIJING_OFFSET_MS } from '../lib/holiday-calendar.js'

const FILE = new URL('../lib/client.js', import.meta.url)
const BEGIN = '    // BEGIN GENERATED HOLIDAY CALENDAR (scripts/sync-calendar.mjs) — DO NOT EDIT BY HAND'
const END = '    // END GENERATED HOLIDAY CALENDAR'

const source = readFileSync(FILE, 'utf8')
const eol = source.includes('\r\n') ? '\r\n' : '\n'
const start = source.indexOf(BEGIN)
const end = start < 0 ? -1 : source.indexOf(END, start)
if (start < 0 || end < 0) throw new Error('generated calendar markers not found in lib/client.js')

const json = JSON.stringify(HOLIDAY_CALENDAR, null, 2)
  .split('\n').map((line, i) => (i === 0 ? line : '    ' + line)).join(eol)
const coverage = JSON.stringify(COVERAGE)
const block = [
  BEGIN,
  '    const BEIJING_OFFSET_MS = ' + BEIJING_OFFSET_MS,
  '    const HOLIDAY_CALENDAR_DATA = ' + json,
  '    const CALENDAR_COVERAGE = ' + coverage,
  '    const CN_HOLIDAYS = new Set(Object.values(HOLIDAY_CALENDAR_DATA).flatMap(entry => entry.holidays))',
  END,
].join(eol)

const next = source.slice(0, start) + block + source.slice(end + END.length)
writeFileSync(FILE, next)
console.log(`synced calendar ${COVERAGE.firstYear}–${COVERAGE.lastYear} (${Object.values(HOLIDAY_CALENDAR).reduce((n, y) => n + y.holidays.length, 0)} holiday days) into lib/client.js`)
