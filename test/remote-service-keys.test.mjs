/**
 * Cordis 0.4 associated service key migration: `remote:workspaceFiles` /
 * `remote:session` take precedence, legacy dotted keys stay as a fallback.
 * The helper lives inside the browser half's IIFE, so we extract and execute
 * its exact source here — a real behavioural check without a DOM.
 */
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const pass = []
const fail = []
const check = (label, fn) => {
  try { fn(); pass.push(label) } catch (error) { fail.push(`${label}: ${error.message}`) }
}
const assert = (cond, message) => { if (!cond) throw new Error(message) }

const start = source.indexOf('function getRemote(get, colonKey, dotKey)')
const end = start < 0 ? -1 : source.indexOf('\n    }\n', start)
check('getRemote helper exists in client source', () => {
  assert(start >= 0 && end > start, 'expected getRemote(get, colonKey, dotKey) in lib/client.js')
})
const body = start >= 0 && end > start ? source.slice(start, end + 6) : ''
const getRemote = body ? new Function(`${body}; return getRemote`)() : null

check('new colon keys are declared', () => {
  assert(source.includes("'remote:workspaceFiles'"), 'remote:workspaceFiles missing')
  assert(source.includes("'remote:session'"), 'remote:session missing')
})

check('legacy dotted keys are kept as fallback', () => {
  assert(source.includes("'remote.workspaceFiles'"), 'remote.workspaceFiles fallback missing')
  assert(source.includes("'remote.session'"), 'remote.session fallback missing')
})

check('no bare HOST_CTX.get(remote.*) bypasses the helper', () => {
  assert(!/HOST_CTX\.get\(\s*['"]remote\./.test(source), 'found a direct dotted HOST_CTX.get call')
})

check('prefers the colon key when the host provides it', () => {
  const calls = []
  const get = k => { calls.push(k); return k === 'remote:workspaceFiles' ? { read: 'new' } : { read: 'old' } }
  assert(getRemote(get, 'remote:workspaceFiles', 'remote.workspaceFiles').read === 'new', 'wrong face')
  assert(calls.length === 1 && calls[0] === 'remote:workspaceFiles', `expected only new key, got ${calls}`)
})

check('falls back to the dotted key on older hosts', () => {
  const calls = []
  const get = k => { calls.push(k); return k === 'remote.session' ? { openWorkspacePath: 'old' } : null }
  assert(getRemote(get, 'remote:session', 'remote.session').openWorkspacePath === 'old', 'fallback failed')
  assert(calls.join(',') === 'remote:session,remote.session', `expected new then old, got ${calls}`)
})

check('throws on the new key do not break the fallback', () => {
  const get = k => {
    if (k === 'remote:session') throw new Error('unknown service')
    return { openWorkspacePath: 'old' }
  }
  assert(getRemote(get, 'remote:session', 'remote.session').openWorkspacePath === 'old', 'error not swallowed')
})

check('returns null when neither key resolves', () => {
  assert(getRemote(() => { throw new Error('no service') }, 'remote:session', 'remote.session') === null, 'expected null')
})

console.log(`remote-service-keys.test.mjs — ${pass.length} passed, ${fail.length} failed`)
for (const f of fail) console.log('  ✗ ' + f)
process.exit(fail.length ? 1 : 0)
