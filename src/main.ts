import type { BargainCreateInput, BargainUpdateInput, GratitudeCreateInput, GratitudeSettingsDto } from './shared/types'
import { createBargainsModule } from './main/bargains'
import { createFamilyHubClient, type ExtensionMainContext } from './main/familyHubClient'
import { createGoalsModule } from './main/goals'
import { createGratitudeModule } from './main/gratitude'
import { createJsonStore } from './main/store'

const SYNC_INTERVAL_MS = 5 * 60_000

export function activate(ctx: ExtensionMainContext): () => void {
  const store = createJsonStore(ctx.dataDir)
  const hub = createFamilyHubClient(ctx, store)
  const getTimezone = () => ctx.hostSettings.getAll()?.timezone

  const goals = createGoalsModule({
    store,
    hub,
    getPeople: () => ctx.people.list(),
    getTimezone,
    onSharedStreakSynced: () => ctx.broadcast(),
    onTemplePhotoSynced: () => ctx.broadcast()
  })
  const gratitude = createGratitudeModule({ ctx, store, getTimezone })
  const bargains = createBargainsModule({ ctx, store, hub })

  async function syncAll(): Promise<{ changed: boolean }> {
    if (!hub.getCredentials()) return { changed: false }
    let changed = false
    try {
      const results = await Promise.allSettled([
        goals.syncCurrentMonth(),
        goals.syncTemplePhoto(),
        goals.syncSharedStreaks(),
        bargains.sync()
      ])
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value) changed = true
      }
      if (changed) ctx.broadcast()
    } catch (err) {
      ctx.log('background sync failed:', err)
    }
    return { changed }
  }

  // Family Hub connection
  ctx.ipc.handle('hub:getStatus', () => hub.getStatus(), { companion: true })
  ctx.ipc.handle(
    'hub:join',
    async (payload) => {
      const p = payload as { serverUrl: string; inviteCode: string; displayName: string }
      const status = await hub.join(p)
      void syncAll()
      ctx.broadcast()
      return status
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'hub:updateDisplayName',
    async (payload) => {
      const p = payload as { displayName: string }
      const status = await hub.updateDisplayName(p.displayName)
      ctx.broadcast()
      return status
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'hub:disconnect',
    () => {
      hub.disconnect()
      goals.clearTemplePhotoLocal()
      goals.clearSharedStreakLocal()
      ctx.broadcast()
      return { ok: true }
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'hub:syncNow',
    async () => {
      const res = await syncAll()
      return { status: hub.getStatus(), ...res }
    },
    { companion: true }
  )

  // Goals (Temple + Scripture)
  ctx.ipc.handle(
    'goals:getTempleMonth',
    (payload) => goals.getTempleMonth((payload as { month: string }).month),
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:setTempleGoal',
    async (payload) => {
      const p = payload as { month: string; targetCount: number }
      const res = await goals.setTempleGoal(p.month, p.targetCount)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:adjustTempleCount',
    async (payload) => {
      const p = payload as { month: string; delta: 1 | -1 }
      const res = await goals.adjustTempleCount(p.month, p.delta)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:getTemplePhoto',
    (payload) => goals.getTemplePhoto((payload as { month?: string } | undefined)?.month),
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:uploadTemplePhoto',
    async (payload) => {
      const p = payload as { month?: string; photoDataUrl: string }
      const res = await goals.uploadTemplePhoto(p)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:deleteTemplePhoto',
    async (payload) => {
      const res = await goals.deleteTemplePhoto((payload as { month?: string } | undefined)?.month)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle('goals:listScriptureTracks', () => goals.listScriptureTracks(), { companion: true })
  ctx.ipc.handle(
    'goals:getScriptureMonth',
    (payload) => goals.getScriptureMonth((payload as { month: string }).month),
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:createScriptureTrack',
    (payload) => {
      const res = goals.createScriptureTrack(payload as { label: string; personId?: string | null; color?: string })
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:updateScriptureTrack',
    (payload) => {
      const res = goals.updateScriptureTrack(
        payload as { id: string; label?: string; color?: string; active?: boolean; sortOrder?: number }
      )
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:deleteScriptureTrack',
    (payload) => {
      goals.deleteScriptureTrack((payload as { id: string }).id)
      ctx.broadcast()
      return { ok: true }
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:toggleScriptureLog',
    (payload) => {
      const p = payload as { trackId: string; date: string }
      const res = goals.toggleScriptureLog(p.trackId, p.date)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:getSharedScriptureStreaks',
    () => goals.getSharedScriptureStreaks(),
    { companion: true }
  )
  ctx.ipc.handle(
    'goals:setSharedScriptureTrack',
    async (payload) => {
      const p = (payload ?? {}) as { trackId?: string | null }
      const res = await goals.setSharedScriptureTrack(p.trackId ?? null)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )

  // Gratitude Tree (100% local-only)
  ctx.ipc.handle('gratitude:getSettings', () => gratitude.getSettings(), { companion: true })
  ctx.ipc.handle(
    'gratitude:setSettings',
    (payload) => {
      const res = gratitude.setSettings((payload ?? {}) as Partial<GratitudeSettingsDto>)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'gratitude:getTree',
    (payload) => gratitude.getTree((payload ?? {}) as { periodKey?: string | null }),
    { companion: true }
  )
  ctx.ipc.handle(
    'gratitude:getYearBooklet',
    (payload) => gratitude.getYearBooklet((payload ?? {}) as { year: number }),
    { companion: true }
  )
  ctx.ipc.handle(
    'gratitude:createLeaf',
    (payload) => {
      const res = gratitude.createLeaf(payload as GratitudeCreateInput)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'gratitude:deleteLeaf',
    (payload) => {
      gratitude.deleteLeaf((payload as { id: string }).id)
      ctx.broadcast()
      return { ok: true }
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'gratitude:getMedia',
    (payload) => gratitude.getMedia((payload as { leafId: string }).leafId),
    { companion: true }
  )
  ctx.ipc.handle(
    'gratitude:getPrintLink',
    (payload) =>
      gratitude.getPrintLink(
        (payload ?? {}) as { periodKey?: string; year?: number; mode?: 'period' | 'year' }
      ),
    { companion: true }
  )

  // Bargain Finds
  ctx.ipc.handle('bargains:list', () => bargains.list(), { companion: true })
  ctx.ipc.handle(
    'bargains:create',
    async (payload) => {
      const res = await bargains.create(payload as BargainCreateInput)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'bargains:update',
    async (payload) => {
      const res = await bargains.update(payload as BargainUpdateInput)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'bargains:markEnded',
    async (payload) => {
      const res = await bargains.markEnded((payload as { id: string }).id)
      ctx.broadcast()
      return res
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'bargains:delete',
    async (payload) => {
      await bargains.deletePost((payload as { id: string }).id)
      ctx.broadcast()
      return { ok: true }
    },
    { companion: true }
  )
  ctx.ipc.handle(
    'bargains:getPhoto',
    (payload) => bargains.getPhoto((payload as { postId: string }).postId),
    { companion: true }
  )

  const timer = setInterval(() => {
    void syncAll()
  }, SYNC_INTERVAL_MS)
  if (typeof (timer as { unref?: () => void }).unref === 'function') {
    ;(timer as { unref: () => void }).unref()
  }

  return () => {
    clearInterval(timer)
  }
}
