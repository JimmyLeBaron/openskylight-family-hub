import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '..')

function makeMockCtx(dataDir, fetchImpl) {
  const settings = new Map()
  const secrets = new Map()
  const handlers = new Map()
  let broadcasts = 0

  const ctx = {
    id: 'family-hub',
    dataDir,
    settings: {
      get: (k, fallback) => (settings.has(k) ? settings.get(k) : fallback),
      set: (k, v) => settings.set(k, v),
      getAll: () => Object.fromEntries(settings.entries())
    },
    secrets: {
      get: (k) => (secrets.has(k) ? secrets.get(k) : null),
      set: (k, v) => secrets.set(k, v),
      delete: (k) => secrets.delete(k)
    },
    ipc: {
      handle: (method, handler, opts) => {
        handlers.set(method, { handler, companion: opts?.companion === true })
      }
    },
    people: {
      list: () => [{ id: 'p1', name: 'Alex', color: '#0091FF', avatar: null, role: 'parent', sortOrder: 0 }]
    },
    hostSettings: {
      getAll: () => ({ timezone: 'UTC' })
    },
    fetch: fetchImpl,
    broadcast: () => {
      broadcasts += 1
    },
    log: () => {}
  }

  const call = async (method, payload) => {
    const entry = handlers.get(method)
    assert.ok(entry, `Missing IPC handler: ${method}`)
    assert.equal(entry.companion, true, `Handler ${method} should allow companion`)
    return entry.handler(payload)
  }

  return { ctx, call, getBroadcasts: () => broadcasts, secrets }
}

test('manifest.json matches extension spec and declares 4 tiles, 3 kiosk pages, 3 companion pages', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
  assert.equal(manifest.id, 'family-hub')
  assert.equal(manifest.version, '1.0.1')
  assert.equal(manifest.hasSettings, true)
  assert.deepEqual(
    manifest.tiles.map((t) => t.id),
    ['temple-goal', 'scripture-study', 'gratitude-tree', 'bargain-finds']
  )
  assert.deepEqual(
    manifest.pages.map((p) => ({ id: p.id, showInNav: p.showInNav })),
    [
      { id: 'goals', showInNav: true },
      { id: 'gratitude', showInNav: true },
      { id: 'bargains', showInNav: true }
    ]
  )
  assert.deepEqual(
    manifest.companionPages.map((p) => ({ id: p.id, showInNav: p.showInNav })),
    [
      { id: 'goals', showInNav: true },
      { id: 'gratitude', showInNav: true },
      { id: 'bargains', showInNav: true }
    ]
  )
})

test('main bundle: Family Hub auth, temple goals, scripture tracks, gratitude, and bargains lifecycle', async () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'osl-fh-ext-'))
  try {
    const mainPath = join(root, 'dist/bundle/main.js')
    const mainCode = readFileSync(mainPath, 'utf8')
    const mod = { exports: {} }
    const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', mainCode)
    fn(require, mod, mod.exports, mainPath, join(root, 'dist/bundle'))
    const mainMod = mod.exports
    const calls = []
    let templeMyTarget = null
    let templeMyCompleted = 0
    const remoteDeals = []

    const mockFetch = async (url, init = {}) => {
      const u = String(url)
      const method = (init.method || 'GET').toUpperCase()
      const body = init.body ? JSON.parse(init.body) : null
      calls.push({ url: u, method, body })

      if (u.endsWith('/api/v1/auth/join') && method === 'POST') {
        return new Response(
          JSON.stringify({
            household_id: 'hh-1',
            group_id: 'grp-1',
            group_name: 'Extended Family',
            display_name: body.display_name,
            token: 'tok-abc'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (u.includes('/api/v1/temple/months/') && u.endsWith('/goal') && method === 'PUT') {
        templeMyTarget = body.target_count
        return new Response(
          JSON.stringify({
            month: '2026-12',
            opted_in: true,
            my_target: templeMyTarget,
            my_completed: templeMyCompleted,
            last_month_target: 4,
            pooled_target: 10 + templeMyTarget,
            pooled_completed: 5 + templeMyCompleted
          }),
          { status: 200 }
        )
      }
      if (u.includes('/api/v1/temple/months/') && u.endsWith('/adjust') && method === 'POST') {
        templeMyCompleted = Math.max(0, templeMyCompleted + body.delta)
        return new Response(
          JSON.stringify({
            month: '2026-12',
            opted_in: true,
            my_target: templeMyTarget,
            my_completed: templeMyCompleted,
            last_month_target: 4,
            pooled_target: 10 + (templeMyTarget ?? 0),
            pooled_completed: 5 + templeMyCompleted
          }),
          { status: 200 }
        )
      }
      if (u.includes('/api/v1/temple/months/')) {
        return new Response(
          JSON.stringify({
            month: '2026-12',
            opted_in: templeMyTarget !== null,
            my_target: templeMyTarget,
            my_completed: templeMyCompleted,
            last_month_target: 4,
            pooled_target: templeMyTarget !== null ? 10 + templeMyTarget : null,
            pooled_completed: templeMyTarget !== null ? 5 + templeMyCompleted : null
          }),
          { status: 200 }
        )
      }
      if (u.endsWith('/api/v1/gratitude/privacy') && method === 'PUT') {
        return new Response(JSON.stringify({ public: body.public }), { status: 200 })
      }
      if (u.includes('/api/v1/gratitude/households')) {
        return new Response(JSON.stringify({ households: [] }), { status: 200 })
      }
      if (u.endsWith('/api/v1/gratitude/leaves') && method === 'POST') {
        return new Response(JSON.stringify({ ok: true }), { status: 200 })
      }
      if (u.includes('/api/v1/gratitude/leaves/') && method === 'DELETE') {
        return new Response(null, { status: 204 })
      }
      if (u.endsWith('/api/v1/bargains/posts') && method === 'POST') {
        const saved = {
          id: body.id,
          household_id: 'hh-1',
          household_name: 'North House',
          is_mine: true,
          mode: body.mode,
          item_name: body.item_name,
          store: body.store,
          price: body.price,
          coupon_code: body.coupon_code,
          notes: body.notes,
          body_text: body.body_text,
          photo_mime: null,
          has_photo: false,
          is_ongoing: body.is_ongoing,
          expires_at: body.expires_at,
          ended_at: null,
          ended_by_name: null,
          created_at: body.created_at,
          updated_at: body.created_at
        }
        remoteDeals.push(saved)
        return new Response(JSON.stringify(saved), { status: 200 })
      }
      if (u.endsWith('/api/v1/bargains/posts') && method === 'GET') {
        return new Response(JSON.stringify({ posts: remoteDeals, stores: ['Costco'] }), { status: 200 })
      }
      if (u.endsWith('/end') && method === 'POST') {
        const d = remoteDeals[0]
        d.ended_at = new Date().toISOString()
        d.ended_by_name = 'North House'
        d.updated_at = d.ended_at
        return new Response(JSON.stringify(d), { status: 200 })
      }
      return new Response('Not found', { status: 404 })
    }

    const { ctx, call, getBroadcasts, secrets } = makeMockCtx(dataDir, mockFetch)
    const dispose = mainMod.activate(ctx)
    try {
      // Initially disconnected
      const initial = await call('hub:getStatus')
      assert.equal(initial.connected, false)

      // Join Family Hub
      const joined = await call('hub:join', {
        serverUrl: 'https://hub.example.org/',
        inviteCode: 'TEST-CODE',
        displayName: 'North House'
      })
      assert.equal(joined.connected, true)
      assert.equal(joined.groupName, 'Extended Family')
      assert.equal(secrets.get('token'), 'tok-abc')

      // Temple goal opt-in + adjust
      const t1 = await call('goals:setTempleGoal', { month: '2026-12', targetCount: 4 })
      assert.equal(t1.optedIn, true)
      assert.equal(t1.pooledTarget, 14)
      const t2 = await call('goals:adjustTempleCount', { month: '2026-12', delta: 1 })
      assert.equal(t2.myCompleted, 1)
      assert.equal(t2.pooledCompleted, 6)

      // Scripture track CRUD + toggle log
      const sm = await call('goals:getScriptureMonth', { month: '2026-12' })
      assert.equal(sm.tracks.length, 1)
      const custom = await call('goals:createScriptureTrack', { label: 'Alex Study', personId: 'p1' })
      assert.equal(custom.color, '#0091FF')
      const logged = await call('goals:toggleScriptureLog', { trackId: custom.id, date: sm.today })
      assert.equal(logged.completed, true)
      const smAfter = await call('goals:getScriptureMonth', { month: '2026-12' })
      assert.equal(smAfter.tracks.find((t) => t.id === custom.id).streak, 1)
      await call('goals:deleteScriptureTrack', { id: custom.id })

      // Gratitude tree create / list / privacy / delete
      const priv = await call('gratitude:setPrivacy', { shareWithFamily: true, pinGateAdd: true })
      assert.deepEqual(priv, { shareWithFamily: true, pinGateAdd: true })
      const leaf = await call('gratitude:createLeaf', {
        year: 2026,
        authorName: 'Family',
        authorColor: '#46A758',
        kind: 'text',
        textBody: 'Warm sunshine'
      })
      const tree = await call('gratitude:getTree', { householdId: 'local', year: 2026 })
      assert.equal(tree.leaves.length, 1)
      assert.equal(tree.leaves[0].textBody, 'Warm sunshine')
      await call('gratitude:deleteLeaf', { id: leaf.id })
      const treeAfter = await call('gratitude:getTree', { householdId: 'local', year: 2026 })
      assert.equal(treeAfter.leaves.length, 0)

      // Bargains create / list / markEnded
      const deal = await call('bargains:create', {
        mode: 'structured',
        itemName: 'Apples',
        store: 'Costco',
        price: '$4.99'
      })
      const feed = await call('bargains:list')
      assert.equal(feed.posts.length, 1)
      assert.equal(feed.posts[0].itemName, 'Apples')
      const ended = await call('bargains:markEnded', { id: deal.id })
      assert.equal(ended.isExpired, true)

      // Disconnect clears secret & cache
      await call('hub:disconnect')
      assert.equal((await call('hub:getStatus')).connected, false)
      assert.equal(secrets.has('token'), false)
      assert.ok(getBroadcasts() >= 6)
    } finally {
      dispose()
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
