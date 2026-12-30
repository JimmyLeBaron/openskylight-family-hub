import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'

const require = createRequire(import.meta.url)
const root = resolve(import.meta.dirname, '..')

let esbuild
try {
  esbuild = require('esbuild')
} catch {
  esbuild = require(resolve(root, '../OpenSkyLight/node_modules/esbuild'))
}

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [join(root, relPath)],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    write: false
  })
  const code = res.outputFiles[0].text
  const mod = { exports: {} }
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', code)
  fn(require, mod, mod.exports, relPath, root)
  return mod.exports
}

function makeMockCtx(dataDir, fetchImpl, hostSettingsOverride = { timezone: 'UTC' }) {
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
      getAll: () => hostSettingsOverride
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

test('manifest.json matches extension spec v1.3.1 and declares 5 tiles, 3 kiosk pages, 3 companion pages', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
  assert.equal(manifest.id, 'family-hub')
  assert.equal(manifest.version, '1.3.1')
  assert.equal(manifest.hasSettings, true)
  assert.deepEqual(
    manifest.tiles.map((t) => t.id),
    ['temple-goal', 'scripture-study', 'shared-streaks', 'gratitude-tree', 'bargain-finds']
  )
  assert.deepEqual(
    manifest.pages.map((p) => ({ id: p.id, label: p.label, showInNav: p.showInNav })),
    [
      { id: 'goals', label: 'Discipleship', showInNav: true },
      { id: 'gratitude', label: 'Tree', showInNav: true },
      { id: 'bargains', label: 'Deals', showInNav: true }
    ]
  )
  assert.deepEqual(
    manifest.companionPages.map((p) => ({ id: p.id, label: p.label, showInNav: p.showInNav })),
    [
      { id: 'goals', label: 'Discipleship', showInNav: true },
      { id: 'gratitude', label: 'Tree', showInNav: true },
      { id: 'bargains', label: 'Deals', showInNav: true }
    ]
  )
})

test('computeGratitudeLayout: zero overlaps and strict canopy containment across all 5 seasons and counts', async () => {
  const { GRATITUDE_SEASONS } = await loadTsModule('src/shared/gratitudeSeasons.ts')
  const { SHAPE_EXTENTS, computeGratitudeLayout, ellipticalDist, isInsideCanopy } = await loadTsModule(
    'src/shared/gratitudeLayout.ts'
  )
  const counts = [1, 2, 3, 5, 10, 20, 40, 80, 120]

  for (const season of GRATITUDE_SEASONS) {
    const ext = SHAPE_EXTENTS[season.shape]
    let prevScale = Infinity
    for (const n of counts) {
      const leaves = Array.from({ length: n }, (_, i) => ({
        id: `${season.id}-leaf-${n}-${i}`,
        householdId: 'local',
        year: 2026,
        authorMemberId: null,
        authorName: ['Alex', 'Sam', 'Taylor', 'Jordan'][i % 4],
        authorColor: '#46A758',
        kind: 'text',
        textBody: `Grateful moment ${i + 1}`,
        caption: null,
        mediaMime: null,
        hasMedia: false,
        durationMs: null,
        createdAt: `2026-06-${String((i % 28) + 1).padStart(2, '0')}T12:00:00.000Z`
      }))

      const res = computeGratitudeLayout(leaves, season)
      assert.equal(res.items.length, n, `${season.id} n=${n} item count mismatch`)
      assert.ok(res.nodeScale > 0, `${season.id} n=${n} positive scale`)
      assert.ok(
        res.nodeScale <= prevScale + 1e-6,
        `${season.id} n=${n} scale should be non-increasing (${res.nodeScale} > ${prevScale})`
      )
      prevScale = res.nodeScale

      const padX = res.nodeScale * ext.rx
      const padY = res.nodeScale * ext.ry

      for (let i = 0; i < res.items.length; i++) {
        const a = res.items[i]
        assert.ok(
          isInsideCanopy(a.x, a.y, padX, padY, season.isPine),
          `${season.id} n=${n} item ${i} outside canopy at (${a.x.toFixed(1)}, ${a.y.toFixed(1)}) scale=${res.nodeScale.toFixed(3)}`
        )
        for (let j = i + 1; j < res.items.length; j++) {
          const b = res.items[j]
          const dist = ellipticalDist(a.x, a.y, b.x, b.y, padX, padY)
          assert.ok(
            dist >= 0.999,
            `${season.id} n=${n} overlap between ${i} and ${j}: dist=${dist.toFixed(4)} scale=${res.nodeScale.toFixed(3)}`
          )
        }
      }
    }
  }
})

test('gratitudePeriods: 5-season ordering, wrap-around, clamping, and lossless mode switching', async () => {
  const {
    SEASON_ORDER,
    getCurrentPeriod,
    getPeriodsForYear,
    leafMatchesPeriod,
    resolvePeriod,
    shiftPeriodKey
  } = await loadTsModule('src/shared/gratitudePeriods.ts')

  assert.deepEqual(SEASON_ORDER, ['winter', 'spring', 'summer', 'autumn', 'christmas'])
  const now = '2026-03-15T12:00:00.000Z'

  const cur = getCurrentPeriod('season', 'UTC', now)
  assert.equal(cur.key, '2026-spring')
  assert.equal(cur.isCurrent, true)

  // Wrap-around across year boundary
  assert.equal(shiftPeriodKey('2026-winter', -1, 'season', 'UTC', now), '2025-christmas')
  assert.equal(shiftPeriodKey('2025-christmas', 1, 'season', 'UTC', now), '2026-winter')
  // Cannot step past current period
  assert.equal(shiftPeriodKey('2026-spring', 1, 'season', 'UTC', now), '2026-spring')

  // Periods per year
  assert.equal(getPeriodsForYear(2026, 'season', 'UTC', now).length, 5)
  assert.equal(getPeriodsForYear(2026, 'month', 'UTC', now).length, 12)
  assert.equal(getPeriodsForYear(2026, 'year', 'UTC', now).length, 1)
  assert.equal(getPeriodsForYear(2026, 'never', 'UTC', now).length, 1)

  // Same leaf matches dynamically across reset modes
  const sampleLeaf = { periodDate: '2026-12-20', createdAt: '2026-12-20T12:00:00.000Z', year: 2026 }
  assert.equal(leafMatchesPeriod(sampleLeaf, resolvePeriod('season', '2026-christmas', 'UTC', now), 'UTC'), true)
  assert.equal(leafMatchesPeriod(sampleLeaf, resolvePeriod('season', '2026-winter', 'UTC', now), 'UTC'), false)
  assert.equal(leafMatchesPeriod(sampleLeaf, resolvePeriod('month', '2026-12', 'UTC', now), 'UTC'), true)
  assert.equal(leafMatchesPeriod(sampleLeaf, resolvePeriod('month', '2026-11', 'UTC', now), 'UTC'), false)
  assert.equal(leafMatchesPeriod(sampleLeaf, resolvePeriod('year', '2026', 'UTC', now), 'UTC'), true)
  assert.equal(leafMatchesPeriod(sampleLeaf, resolvePeriod('never', 'all', 'UTC', now), 'UTC'), true)
})

test('gratitudePrint: crisp light-paper SVG escapes XML, shows author signature, and omits person dots', async () => {
  const { escapeXml, renderPrintableTreeSvg } = await loadTsModule('src/shared/gratitudePrint.ts')
  assert.equal(escapeXml('<A & "B">'), '&lt;A &amp; &quot;B&quot;&gt;')

  const tree = {
    period: {
      key: '2026-christmas',
      resetPeriod: 'season',
      label: 'Christmas 2026',
      shortLabel: 'Christmas',
      year: 2026,
      seasonId: 'christmas',
      isCurrent: true
    },
    resetPeriod: 'season',
    householdLabel: 'North Household',
    availableYears: [2026],
    leaves: [
      {
        id: 'l1',
        householdId: 'local',
        year: 2026,
        periodDate: '2026-12-24',
        authorMemberId: 'p1',
        authorName: 'Alex',
        authorColor: '#FF00FF', // distinctive sentinel to ensure no person dot uses authorColor
        kind: 'text',
        textBody: 'Warm cocoa & board games',
        caption: null,
        mediaMime: null,
        hasMedia: false,
        durationMs: null,
        createdAt: '2026-12-24T18:00:00.000Z'
      }
    ]
  }

  const svg = renderPrintableTreeSvg({ tree })
  assert.ok(svg.includes('#FFFDF8'), 'uses light warm paper background')
  assert.ok(svg.includes('Christmas 2026 Gratitude Tree'))
  assert.ok(svg.includes('North Household · 1 Gratitude Note'))
  assert.ok(svg.includes('— Alex'), 'includes author signature')
  assert.ok(svg.includes('&amp;'), 'escapes ampersand safely')
  assert.ok(svg.includes('preserveAspectRatio="xMidYMid meet"'), 'outer SVG scales proportionally inside page')
  assert.ok(!svg.includes('#FF00FF'), 'must not render person color dot on printed leaf')

  const styleCss = readFileSync(join(root, 'src/style.css'), 'utf8')
  const printBlock = styleCss.slice(styleCss.indexOf('@media print'))
  assert.ok(printBlock.includes('size: letter landscape'), 'uses letter landscape page size')
  assert.ok(!printBlock.includes('100vh'), 'must not use 100vh in print CSS')
  assert.ok(!printBlock.includes('100vw'), 'must not use 100vw in print CSS')

  const emptySvg = renderPrintableTreeSvg({ tree: { ...tree, leaves: [] } })
  assert.ok(emptySvg.includes('No notes recorded for this period yet.'))
})

test('computeLongestStreak handles empty, single, gaps, month/year/leap boundaries, and unsorted input', async () => {
  const { computeLongestStreak, latestLoggedDate } = await loadTsModule('src/main/goals.ts')

  assert.equal(computeLongestStreak(new Set()), 0)
  assert.equal(latestLoggedDate(new Set()), null)

  assert.equal(computeLongestStreak(new Set(['2026-05-01'])), 1)
  assert.equal(latestLoggedDate(new Set(['2026-05-01'])), '2026-05-01')

  // Unsorted with gaps and cross-year + leap-year runs
  const dates = new Set([
    '2024-03-01',
    '2024-02-28',
    '2024-02-29',
    '2024-03-02',
    '2023-12-30',
    '2023-12-31',
    '2024-01-01',
    '2025-01-05'
  ])
  assert.equal(computeLongestStreak(dates), 4) // Feb 28 -> Mar 2 (2024 leap year)
  assert.equal(latestLoggedDate(dates), '2025-01-05')

  const withInvalid = new Set(['2026-01-01', 'bad-date', '2026-01-02'])
  assert.equal(computeLongestStreak(withInvalid), 2)
  assert.equal(latestLoggedDate(withInvalid), '2026-01-02')
})

test('main bundle: local-only gratitude lifecycle, zero hub gratitude calls, reset periods, booklet, and QR print link', async () => {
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
    let templePhoto = null
    let failTemplePhoto = false
    let templePhotoSeq = 0
    const remoteDeals = []
    let sharedOptedIn = false
    let sharedMyCurrent = 0
    let sharedMyLongest = 0
    let failStreaks = false

    const makeStreaksPayload = () => {
      if (!sharedOptedIn) {
        return { opted_in: false, my_current_streak: null, my_longest_streak: null, entries: [] }
      }
      return {
        opted_in: true,
        my_current_streak: sharedMyCurrent,
        my_longest_streak: sharedMyLongest,
        entries: [
          {
            household_id: 'hh-1',
            display_name: 'North House',
            is_self: true,
            current_streak: sharedMyCurrent,
            longest_streak: sharedMyLongest,
            updated_at: '2026-12-27T12:00:00Z'
          },
          {
            household_id: 'hh-2',
            display_name: 'Baker Family',
            is_self: false,
            current_streak: 0,
            longest_streak: 18,
            updated_at: '2026-12-27T12:00:00Z'
          },
          {
            household_id: 'hh-3',
            display_name: 'Miller Family',
            is_self: false,
            current_streak: 9,
            longest_streak: 14,
            updated_at: '2026-12-27T12:00:00Z'
          }
        ]
      }
    }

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
      if (u.includes('/api/v1/temple/photo/media') && method === 'GET') {
        if (failTemplePhoto) throw new Error('offline')
        if (templeMyTarget === null) return new Response('Forbidden', { status: 403 })
        if (!templePhoto) return new Response('Not found', { status: 404 })
        return new Response(templePhoto.buffer, {
          status: 200,
          headers: { 'Content-Type': templePhoto.mimeType }
        })
      }
      if (u.includes('/api/v1/temple/photo') && method === 'GET') {
        if (failTemplePhoto) throw new Error('offline')
        if (templeMyTarget === null) {
          return new Response(JSON.stringify({ opted_in: false, has_photo: false }), { status: 200 })
        }
        if (!templePhoto) {
          return new Response(JSON.stringify({ opted_in: true, has_photo: false }), { status: 200 })
        }
        return new Response(
          JSON.stringify({
            opted_in: true,
            has_photo: true,
            photo_id: templePhoto.photoId,
            mime_type: templePhoto.mimeType,
            uploaded_at: templePhoto.uploadedAt,
            is_mine: templePhoto.isMine
          }),
          { status: 200 }
        )
      }
      if (u.endsWith('/api/v1/temple/photo') && method === 'PUT') {
        if (templeMyTarget === null) return new Response('Opt in first', { status: 409 })
        const [hdr, b64] = body.photo_data_url.split(',')
        const mimeType = hdr.slice(5).split(';')[0]
        templePhotoSeq += 1
        templePhoto = {
          photoId: `photo-${templePhotoSeq}`,
          mimeType,
          buffer: Buffer.from(b64, 'base64'),
          uploadedAt: '2026-12-28T12:00:00Z',
          isMine: true
        }
        return new Response(
          JSON.stringify({
            opted_in: true,
            has_photo: true,
            photo_id: templePhoto.photoId,
            mime_type: templePhoto.mimeType,
            uploaded_at: templePhoto.uploadedAt,
            is_mine: true
          }),
          { status: 200 }
        )
      }
      if (u.includes('/api/v1/temple/photo') && method === 'DELETE') {
        if (templeMyTarget === null) return new Response('Opt in first', { status: 409 })
        templePhoto = null
        return new Response(JSON.stringify({ opted_in: true, has_photo: false }), { status: 200 })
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
      if (u.endsWith('/api/v1/scripture/streaks/me') && method === 'PUT') {
        if (failStreaks) throw new Error('offline')
        sharedOptedIn = true
        sharedMyCurrent = body.current_streak
        sharedMyLongest = Math.max(body.longest_streak, body.current_streak)
        return new Response(JSON.stringify(makeStreaksPayload()), { status: 200 })
      }
      if (u.endsWith('/api/v1/scripture/streaks/me') && method === 'DELETE') {
        if (failStreaks) throw new Error('offline')
        sharedOptedIn = false
        sharedMyCurrent = 0
        sharedMyLongest = 0
        return new Response(JSON.stringify(makeStreaksPayload()), { status: 200 })
      }
      if (u.endsWith('/api/v1/scripture/streaks') && method === 'GET') {
        if (failStreaks) throw new Error('offline')
        return new Response(JSON.stringify(makeStreaksPayload()), { status: 200 })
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

    const hostSettings = { timezone: 'UTC', companion: { enabled: false, port: 8420 } }
    const { ctx, call, getBroadcasts, secrets } = makeMockCtx(dataDir, mockFetch, hostSettings)
    const dispose = mainMod.activate(ctx)
    try {
      const initial = await call('hub:getStatus')
      assert.equal(initial.connected, false)

      // Join Family Hub
      const joined = await call('hub:join', {
        serverUrl: 'https://hub.example.org/',
        inviteCode: 'TEST-CODE',
        displayName: 'North House'
      })
      assert.equal(joined.connected, true)
      assert.equal(secrets.get('token'), 'tok-abc')

      // Temple photo gated before opt-in
      const gatedPhoto = await call('goals:getTemplePhoto', { month: '2026-12' })
      assert.equal(gatedPhoto.connected, true)
      assert.equal(gatedPhoto.optedIn, false)
      assert.equal(gatedPhoto.hasPhoto, false)

      // Temple goal + Scripture
      const t1 = await call('goals:setTempleGoal', { month: '2026-12', targetCount: 4 })
      assert.equal(t1.pooledTarget, 14)
      const t2 = await call('goals:adjustTempleCount', { month: '2026-12', delta: 1 })
      assert.equal(t2.pooledCompleted, 6)

      // Temple latest photo: upload, cache, replace (unlink old file), offline fallback, delete
      const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
      const tinyJpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
      const up1 = await call('goals:uploadTemplePhoto', { month: '2026-12', photoDataUrl: tinyPng })
      assert.equal(up1.hasPhoto, true)
      assert.equal(up1.isMine, true)
      assert.equal(up1.photoId, 'photo-1')
      assert.ok(up1.dataUrl.startsWith('data:image/png;base64,'))
      const mediaDir = join(dataDir, 'media')
      const files1 = readdirSync(mediaDir).filter((f) => f.startsWith('temple-latest-'))
      assert.deepEqual(files1, ['temple-latest-photo-1.png'])

      // Replace photo -> old file unlinked, only new file remains
      const up2 = await call('goals:uploadTemplePhoto', { month: '2026-12', photoDataUrl: tinyJpg })
      assert.equal(up2.photoId, 'photo-2')
      assert.ok(up2.dataUrl.startsWith('data:image/jpeg;base64,'))
      const files2 = readdirSync(mediaDir).filter((f) => f.startsWith('temple-latest-'))
      assert.deepEqual(files2, ['temple-latest-photo-2.jpg'])

      // Offline fallback serves cached photo
      failTemplePhoto = true
      const offPhoto = await call('goals:getTemplePhoto', { month: '2026-12' })
      assert.equal(offPhoto.offline, true)
      assert.equal(offPhoto.hasPhoto, true)
      assert.equal(offPhoto.photoId, 'photo-2')
      failTemplePhoto = false

      // Delete removes remote + local file
      const delPhoto = await call('goals:deleteTemplePhoto', { month: '2026-12' })
      assert.equal(delPhoto.optedIn, true)
      assert.equal(delPhoto.hasPhoto, false)
      assert.deepEqual(readdirSync(mediaDir).filter((f) => f.startsWith('temple-latest-')), [])

      // Re-upload before disconnect test so disconnect cleanup is verified
      await call('goals:uploadTemplePhoto', { month: '2026-12', photoDataUrl: tinyPng })
      assert.equal(readdirSync(mediaDir).filter((f) => f.startsWith('temple-latest-')).length, 1)

      const sm = await call('goals:getScriptureMonth', { month: '2026-12' })
      assert.equal(sm.tracks.length, 1)
      assert.equal(sm.tracks[0].longestStreak, 0)
      assert.equal(sm.sharedTrackId, null)

      // Shared streaks gated before opt-in
      const gatedStreaks = await call('goals:getSharedScriptureStreaks')
      assert.equal(gatedStreaks.connected, true)
      assert.equal(gatedStreaks.optedIn, false)
      assert.deepEqual(gatedStreaks.entries, [])

      // Create two tracks, log dates, and opt in with one track (no track label sent to server)
      const trackA = await call('goals:createScriptureTrack', { label: 'Alex Secret Study', personId: 'p1' })
      const trackB = await call('goals:createScriptureTrack', { label: 'Couple Study', personId: null })
      const todayDate = sm.today
      const ymdMinus = (iso, days) => {
        const [y, m, d] = iso.split('-').map(Number)
        return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10)
      }
      await call('goals:toggleScriptureLog', { trackId: trackA.id, date: ymdMinus(todayDate, 10) })
      await call('goals:toggleScriptureLog', { trackId: trackA.id, date: ymdMinus(todayDate, 9) })
      await call('goals:toggleScriptureLog', { trackId: trackA.id, date: ymdMinus(todayDate, 8) })
      await call('goals:toggleScriptureLog', { trackId: trackA.id, date: todayDate })
      await call('goals:toggleScriptureLog', { trackId: trackB.id, date: ymdMinus(todayDate, 1) })
      await call('goals:toggleScriptureLog', { trackId: trackB.id, date: todayDate })

      const smAfterLogs = await call('goals:getScriptureMonth', { month: todayDate.slice(0, 7) })
      const dtoA = smAfterLogs.tracks.find((t) => t.id === trackA.id)
      assert.equal(dtoA.streak, 1)
      assert.equal(dtoA.longestStreak, 3)

      const sharedRes = await call('goals:setSharedScriptureTrack', { trackId: trackA.id })
      assert.equal(sharedRes.optedIn, true)
      assert.equal(sharedRes.sharedTrackId, trackA.id)
      assert.equal(sharedRes.sharedTrackLabel, 'Alex Secret Study')
      assert.equal(sharedRes.myCurrentStreak, 1)
      assert.equal(sharedRes.myLongestStreak, 3)
      assert.deepEqual(
        sharedRes.entries.map((e) => e.displayName),
        ['North House', 'Baker Family', 'Miller Family']
      )
      // Verify private track label never sent to server
      const putCall = calls.filter((c) => c.url.endsWith('/api/v1/scripture/streaks/me') && c.method === 'PUT').at(-1)
      assert.ok(putCall)
      assert.ok(!JSON.stringify(putCall.body).includes('Alex Secret Study'))
      assert.equal('label' in putCall.body, false)

      // Toggling a day on the shared track updates cache immediately & syncs
      await call('goals:toggleScriptureLog', { trackId: trackA.id, date: ymdMinus(todayDate, 1) })
      await new Promise((r) => setTimeout(r, 20))
      assert.equal(sharedMyCurrent, 2)
      assert.equal(sharedMyLongest, 3)

      // Switching shared track replaces stats with trackB
      const switched = await call('goals:setSharedScriptureTrack', { trackId: trackB.id })
      assert.equal(switched.sharedTrackId, trackB.id)
      assert.equal(switched.myCurrentStreak, 2)
      assert.equal(switched.myLongestStreak, 2)

      // Offline fallback returns cached entries patched with fresh local counts
      failStreaks = true
      await call('goals:toggleScriptureLog', { trackId: trackB.id, date: ymdMinus(todayDate, 2) })
      const offlineDto = await call('goals:getSharedScriptureStreaks')
      assert.equal(offlineDto.offline, true)
      assert.equal(offlineDto.myCurrentStreak, 3)
      assert.equal(offlineDto.myLongestStreak, 3)
      assert.equal(offlineDto.entries[0].currentStreak, 3)
      failStreaks = false

      // Hiding the currently shared track auto opts out
      await call('goals:updateScriptureTrack', { id: trackB.id, active: false })
      await new Promise((r) => setTimeout(r, 20))
      assert.equal(sharedOptedIn, false)
      const afterHide = await call('goals:getSharedScriptureStreaks')
      assert.equal(afterHide.optedIn, false)
      assert.equal(afterHide.sharedTrackId, null)

      // Re-share trackA, then delete it -> auto opts out
      await call('goals:setSharedScriptureTrack', { trackId: trackA.id })
      assert.equal(sharedOptedIn, true)
      await call('goals:deleteScriptureTrack', { id: trackA.id })
      await new Promise((r) => setTimeout(r, 20))
      assert.equal(sharedOptedIn, false)
      await call('goals:deleteScriptureTrack', { id: trackB.id })

      // Gratitude Tree settings (defaults to season)
      const gs0 = await call('gratitude:getSettings')
      assert.deepEqual(gs0, { resetPeriod: 'season', pinGateAdd: false })
      const gs1 = await call('gratitude:setSettings', { resetPeriod: 'month', pinGateAdd: true })
      assert.deepEqual(gs1, { resetPeriod: 'month', pinGateAdd: true })
      await assert.rejects(() => call('gratitude:setSettings', { resetPeriod: 'weekly' }))
      await call('gratitude:setSettings', { resetPeriod: 'season' })

      // Local create/get/booklet/delete with author name
      const todayUtc = new Date().toISOString().slice(0, 10)
      const leaf = await call('gratitude:createLeaf', {
        periodKey: '2026-christmas',
        authorMemberId: 'p1',
        authorName: 'Alex',
        authorColor: '#0091FF',
        kind: 'text',
        textBody: 'Warm sunshine'
      })
      assert.equal(leaf.authorName, 'Alex')
      assert.equal(leaf.periodDate, todayUtc)

      const archivedLeaf = await call('gratitude:createLeaf', {
        periodKey: '2026-autumn',
        authorMemberId: 'p1',
        authorName: 'Sam',
        authorColor: '#46A758',
        kind: 'text',
        textBody: 'Crisp leaves'
      })
      assert.equal(archivedLeaf.periodDate, '2026-11-15')
      await call('gratitude:deleteLeaf', { id: archivedLeaf.id })

      const tree = await call('gratitude:getTree', { periodKey: '2026-christmas' })
      assert.equal(tree.leaves.length, 1)
      assert.equal(tree.leaves[0].textBody, 'Warm sunshine')
      assert.equal(tree.householdLabel, 'North House')

      const booklet = await call('gratitude:getYearBooklet', { year: 2026 })
      assert.equal(booklet.periods.length, 5)
      assert.equal(booklet.periods.find((p) => p.period.key === '2026-christmas').leaves.length, 1)

      // Switching resetPeriod to month keeps the note visible in December
      await call('gratitude:setSettings', { resetPeriod: 'month' })
      const decTree = await call('gratitude:getTree', { periodKey: '2026-12' })
      assert.equal(decTree.leaves.length, 1)
      const monthBooklet = await call('gratitude:getYearBooklet', { year: 2026 })
      assert.equal(monthBooklet.periods.length, 12)

      // Print link disabled vs enabled
      const disabledLink = await call('gratitude:getPrintLink', { periodKey: '2026-12', mode: 'year' })
      assert.equal(disabledLink.enabled, false)
      assert.equal(disabledLink.qrSvg, null)

      hostSettings.companion = { enabled: true, port: 8420 }
      const enabledLink = await call('gratitude:getPrintLink', { periodKey: '2026-12', mode: 'year', year: 2026 })
      assert.equal(enabledLink.enabled, true)
      if (enabledLink.url) {
        assert.ok(enabledLink.url.includes('tab=ext%3Afamily-hub%3Agratitude'))
        assert.ok(enabledLink.url.includes('print=1'))
        assert.ok(enabledLink.url.includes('printMode=year'))
        assert.ok(enabledLink.qrSvg.includes('<svg'))
      }

      // Sync now should NOT hit any /api/v1/gratitude/* endpoints
      await call('hub:syncNow')
      await call('gratitude:deleteLeaf', { id: leaf.id })
      assert.equal((await call('gratitude:getTree', { periodKey: '2026-12' })).leaves.length, 0)
      assert.equal(
        calls.filter((c) => c.url.includes('/api/v1/gratitude')).length,
        0,
        'Gratitude Tree must never call Family Hub server endpoints'
      )

      // Bargains still work over Family Hub
      const deal = await call('bargains:create', {
        mode: 'structured',
        itemName: 'Apples',
        store: 'Costco',
        price: '$4.99'
      })
      const feed = await call('bargains:list')
      assert.equal(feed.posts.length, 1)
      const ended = await call('bargains:markEnded', { id: deal.id })
      assert.equal(ended.isExpired, true)

      // Share again briefly, then disconnect -> clears local shared streak state
      await call('goals:setSharedScriptureTrack', { trackId: 'family-study' })
      await call('hub:disconnect')
      assert.equal((await call('hub:getStatus')).connected, false)
      assert.equal(
        existsSync(join(dataDir, 'media'))
          ? readdirSync(join(dataDir, 'media')).filter((f) => f.startsWith('temple-latest-')).length
          : 0,
        0
      )
      const afterDisc = await call('goals:getSharedScriptureStreaks')
      assert.equal(afterDisc.connected, false)
      assert.equal(afterDisc.optedIn, false)
      assert.equal(afterDisc.sharedTrackId, null)
      assert.ok(getBroadcasts() >= 6)
    } finally {
      dispose()
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
  }
})
