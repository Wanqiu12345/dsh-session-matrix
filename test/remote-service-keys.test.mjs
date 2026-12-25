/**
 * Host remote-service compatibility, exercised by extracting the browser
 * half's real helper sources (no DOM needed):
 *   - Cordis 0.4 key migration: `remote:` beats legacy `remote.` (and the
 *     legacy key stays as fallback).
 *   - 「打开所在文件夹」two generations: `remote:desktopFiles.open` (0.2.3-alpha.3+ /
 *     0.3.x / 0.4.x) beats legacy `remote:session.openWorkspacePath` (≤0.2.3-alpha.2).
 * NOTE: these are unit-level behavioural checks against mock faces. They do NOT
 * replace loading the plugin on a real host (see the 0.4.x audit report).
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
check('lib/client.js parses as a complete script', () => {
  // Compile only (never execute): fragment extraction alone missed a stray
  // token in 0.21.6, so every npm test now parses the whole browser half.
  assert(source.length > 10_000, 'client source unexpectedly short')
  new Function(source)
})

check('getRemote helper exists in client source', () => {
  assert(start >= 0 && end > start, 'expected getRemote(get, colonKey, dotKey) in lib/client.js')
})
const body = start >= 0 && end > start ? source.slice(start, end + 6) : ''
const getRemote = body ? new Function(`${body}; return getRemote`)() : null

// Whole reveal-face helper (REVEAL_FACE + revealFace), extracted verbatim.
const rStart = source.indexOf('let REVEAL_FACE = null')
const rEnd = rStart < 0 ? -1 : source.indexOf('\n\n    /**', rStart)
const rBody = rStart >= 0 && rEnd > rStart ? source.slice(rStart, rEnd) : ''
const makeReveal = HOST_CTX => rBody
  ? new Function('HOST_CTX', `${body}\n${rBody}\nreturn { revealFace, reset: () => { REVEAL_FACE = null } }`)(HOST_CTX)
  : null

check('new colon keys are declared', () => {
  assert(source.includes("'remote:workspaceFiles'"), 'remote:workspaceFiles missing')
  assert(source.includes("'remote:session'"), 'remote:session missing')
  assert(source.includes("'remote:desktopFiles'"), 'remote:desktopFiles missing')
})

check('legacy dotted keys are kept as fallback', () => {
  assert(source.includes("'remote.workspaceFiles'"), 'remote.workspaceFiles fallback missing')
  assert(source.includes("'remote.session'"), 'remote.session fallback missing')
  assert(source.includes("'remote.desktopFiles'"), 'remote.desktopFiles fallback missing')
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

// ── revealFace: desktopFiles first, legacy session fallback ─────────────────
check('revealFace helper exists in client source', () => {
  assert(rStart >= 0 && rEnd > rStart, 'expected REVEAL_FACE/revealFace block in lib/client.js')
  assert(typeof makeReveal === 'function', 'reveal helper could not be compiled')
})

check('revealFace prefers remote:desktopFiles.open and its canOpen', () => {
  const calls = []
  const services = {
    'remote:desktopFiles': {
      open: req => { calls.push(['open', req]); return { ok: true, value: 'desktop' } },
      canOpen: () => { calls.push(['canOpen']); return { ok: true, value: true } },
    },
    'remote:session': {
      openWorkspacePath: req => { calls.push(['legacy', req]); return { ok: true } },
      canOpenWorkspacePath: () => ({ ok: true, value: true }),
    },
  }
  const { revealFace } = makeReveal({ get: k => services[k] ?? null })
  const face = revealFace()
  assert(face && face.legacy === false, 'desktopFiles face must win')
  const res = face.open({ path: 'C:/x/a.txt', action: 'reveal' })
  assert(res.ok === true && res.value === 'desktop', 'open not forwarded')
  assert(typeof face.canOpen === 'function' && face.canOpen().value === true, 'canOpen not wired')
  assert(calls[0][0] === 'open', `unexpected call order: ${JSON.stringify(calls)}`)
})

check('revealFace falls back to legacy remote:session.openWorkspacePath', () => {
  const calls = []
  const services = {
    'remote.session': {
      openWorkspacePath: req => { calls.push(req); return { ok: true, value: 'legacy' } },
      canOpenWorkspacePath: () => ({ ok: true, value: true }),
    },
  }
  const { revealFace } = makeReveal({ get: k => services[k] ?? null })
  const face = revealFace()
  assert(face && face.legacy === true, 'legacy session face must be used when desktopFiles is absent')
  const res = face.open({ path: 'C:/x/a.txt', action: 'reveal' })
  assert(res.value === 'legacy', 'legacy open not forwarded')
  assert(face.canOpen().value === true, 'legacy canOpen not wired')
})

check('revealFace reads desktopFiles from the remote carrier fallback', () => {
  const carrier = {
    desktopFiles: {
      open: req => ({ ok: true, value: req.path }),
      // no canOpen → face.canOpen must be null so UI keeps the optimistic button
    },
  }
  const { revealFace } = makeReveal({ get: k => (k === 'remote' ? carrier : null) })
  const face = revealFace()
  assert(face && face.legacy === false, 'carrier desktopFiles not picked up')
  assert(face.open({ path: 'C:/x', action: 'reveal' }).value === 'C:/x', 'carrier open not forwarded')
  assert(face.canOpen === null, 'missing canOpen must surface as null, not throw')
})

check('revealFace returns null when neither desktopFiles nor session exists', () => {
  const { revealFace } = makeReveal({ get: () => null })
  assert(revealFace() === null, 'expected null on hosts without either service')
})

console.log(`remote-service-keys.test.mjs — ${pass.length} passed, ${fail.length} failed`)
for (const f of fail) console.log('  ✗ ' + f)
process.exit(fail.length ? 1 : 0)
