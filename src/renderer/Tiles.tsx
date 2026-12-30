import { useEffect, useState } from 'react'
import { currentMonth } from '../shared/dates'
import { formatMonthName, formatRelativeTime } from '../shared/format'
import { getSeasonById, tagColorForLeaf } from '../shared/gratitudeSeasons'
import { ReadableSeasonalLeaf, SeasonalTreeScene, leafDisplayText } from '../shared/GratitudeTreeSvg'
import type {
  BargainFeedDto,
  FamilyHubStatusDto,
  GratitudeTreeDto,
  ScriptureMonthDto,
  SharedScriptureStreaksDto,
  TempleLatestPhotoDto,
  TempleMonthDto
} from '../shared/types'
import { getSdk, useHubMutation, useHubQuery } from './sdk'
import { TempleCircleGrid } from './TempleCircleGrid'
import { useCurrentGratitudeSeason } from './TreeIllustration'

interface TileProps {
  tile: unknown
  compact: boolean
}

export function TempleGoalTile({ compact }: TileProps) {
  const sdk = getSdk()
  const month = currentMonth(sdk.format.ZONE)
  const monthLabel = formatMonthName(month)
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: temple, isPending } = useHubQuery<TempleMonthDto>('goals:getTempleMonth', { month })
  const { data: templePhoto } = useHubQuery<TempleLatestPhotoDto>(
    'goals:getTemplePhoto',
    { month },
    { enabled: Boolean(hub?.connected && temple?.optedIn) }
  )
  const setGoalMut = useHubMutation<{ month: string; targetCount: number }>('goals:setTempleGoal')
  const adjustMut = useHubMutation<{ month: string; delta: 1 | -1 }>('goals:adjustTempleCount')
  const [goalDraft, setGoalDraft] = useState(2)
  const showPhoto = Boolean(temple?.optedIn && !compact && templePhoto?.hasPhoto && templePhoto.dataUrl)

  useEffect(() => {
    if (temple && !temple.optedIn) setGoalDraft(temple.lastMonthTarget ?? 2)
  }, [temple?.optedIn, temple?.lastMonthTarget])

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => sdk.navigate('ext:family-hub:goals')}
        className="pressable mb-2 flex shrink-0 items-center justify-between gap-2 text-left"
      >
        <span
          className={`truncate font-display font-bold leading-tight tracking-tight ${compact ? 'text-base' : 'text-xl'}`}
          style={{ color: 'var(--tile-title-color, var(--color-ink))' }}
        >
          Temple Goal · {monthLabel}
        </span>
        {temple?.optedIn && (
          <span className="shrink-0 text-sm font-extrabold tabular-nums text-ember">
            {temple.pooledCompleted ?? 0}/{temple.pooledTarget ?? 0}
          </span>
        )}
      </button>

      {!hub?.connected ? (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:goals')}
          className="flex flex-1 items-center justify-center rounded-xl bg-paper-deep/40 p-2 text-center text-sm font-bold text-ink-faint"
        >
          Connect Family Hub in Settings
        </button>
      ) : isPending && !temple ? (
        <div className="flex flex-1 items-center justify-center text-sm font-bold text-ink-faint">Loading…</div>
      ) : !temple?.optedIn ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl bg-paper-deep/40 p-2">
          <p className="text-center text-sm font-extrabold text-ink-soft">Join {monthLabel}&apos;s goal</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGoalDraft((v) => Math.max(1, v - 1))}
              className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-lg font-bold"
              aria-label="Decrease goal"
            >
              −
            </button>
            <span className="min-w-7 text-center font-display text-2xl font-semibold tabular-nums">{goalDraft}</span>
            <button
              type="button"
              onClick={() => setGoalDraft((v) => Math.min(200, v + 1))}
              className="pressable flex h-8 w-8 items-center justify-center rounded-full border border-line bg-card text-lg font-bold"
              aria-label="Increase goal"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={() => setGoalMut.mutate({ month, targetCount: goalDraft })}
            disabled={setGoalMut.isPending}
            className="pressable rounded-full bg-ember px-4 py-1.5 text-sm font-extrabold text-white disabled:opacity-40"
          >
            {setGoalMut.isPending ? 'Joining…' : 'Opt In'}
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={() => sdk.navigate('ext:family-hub:goals')}
            className={`flex min-h-0 w-full flex-1 items-center overflow-hidden py-1 ${
              showPhoto ? 'gap-3 justify-between' : 'justify-center'
            }`}
          >
            <div className={`flex min-h-0 h-full items-center justify-center overflow-hidden ${showPhoto ? 'min-w-0 flex-1' : 'w-full'}`}>
              <TempleCircleGrid
                target={temple.pooledTarget ?? 0}
                completed={temple.pooledCompleted ?? 0}
                compact={compact}
                tile
                centered
              />
            </div>
            {showPhoto && templePhoto?.dataUrl && (
              <div className="relative h-full w-[42%] max-w-44 shrink-0 overflow-hidden rounded-xl border border-line/60 bg-paper-deep/40">
                <img
                  src={templePhoto.dataUrl}
                  alt="Latest temple trip"
                  className="h-full w-full object-cover"
                />
                {templePhoto.uploadedAt && (
                  <div
                    className="absolute bottom-0 left-0 right-0 px-2 py-1 text-left"
                    style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.72), rgba(0,0,0,0))' }}
                  >
                    <span className="block truncate text-[11px] font-bold text-white">
                      {formatRelativeTime(templePhoto.uploadedAt)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </button>
          <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-line/70 pt-2">
            <span className="text-base font-extrabold text-ink-soft tabular-nums">
              You: <span className="text-ink">{temple.myCompleted}/{temple.myTarget ?? 0}</span>
            </span>
            <button
              type="button"
              onClick={() => adjustMut.mutate({ month, delta: 1 })}
              disabled={adjustMut.isPending}
              className="pressable min-h-10 rounded-full bg-ember px-5 text-base font-extrabold text-white shadow-sm disabled:opacity-40"
            >
              +1
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function ScriptureStudyTile({ compact }: TileProps) {
  const sdk = getSdk()
  const { CheckIcon } = sdk.icons
  const month = currentMonth(sdk.format.ZONE)
  const { data: scripture, isPending } = useHubQuery<ScriptureMonthDto>('goals:getScriptureMonth', { month })
  const toggleMut = useHubMutation<{ trackId: string; date: string }>('goals:toggleScriptureLog')

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => sdk.navigate('ext:family-hub:goals')}
        className="pressable mb-2 flex shrink-0 items-center justify-between gap-2 text-left"
      >
        <span
          className={`truncate font-display font-bold leading-tight tracking-tight ${compact ? 'text-base' : 'text-xl'}`}
          style={{ color: 'var(--tile-title-color, var(--color-ink))' }}
        >
          Scripture Study
        </span>
        <span className="shrink-0 text-xs font-bold text-ink-faint">Today</span>
      </button>

      {isPending && !scripture ? (
        <div className="flex flex-1 items-center justify-center text-sm font-bold text-ink-faint">Loading…</div>
      ) : !scripture || scripture.tracks.length === 0 ? (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:goals')}
          className="flex flex-1 items-center justify-center text-center text-sm font-bold text-ink-faint"
        >
          Tap to add study tracks
        </button>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          {scripture.tracks.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => toggleMut.mutate({ trackId: track.id, date: scripture.today })}
              className="pressable flex shrink-0 items-center gap-2.5 rounded-xl bg-paper-deep/45 px-2.5 py-1.5 text-left"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
                style={{
                  borderColor: track.color,
                  backgroundColor: track.completedToday ? track.color : 'transparent'
                }}
              >
                {track.completedToday && <CheckIcon size={14} style={{ color: sdk.format.textOn(track.color) }} />}
              </span>
              <span
                className={`min-w-0 flex-1 truncate ${compact ? 'text-base' : 'text-lg'} font-bold ${
                  track.completedToday ? 'text-ink-soft' : 'text-ink'
                }`}
              >
                {track.label}
              </span>
              {track.streak > 0 && (
                <span className="shrink-0 text-sm font-extrabold tabular-nums text-ink-faint">{track.streak}d</span>
              )}
              {!compact && track.longestStreak > 0 && (
                <span className="shrink-0 whitespace-nowrap text-xs font-bold tabular-nums text-ink-faint">
                  Best {track.longestStreak}d
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function SharedStreaksTile({ compact }: TileProps) {
  const sdk = getSdk()
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: shared, isPending } = useHubQuery<SharedScriptureStreaksDto>('goals:getSharedScriptureStreaks')
  const entries = shared?.entries ?? []

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => sdk.navigate('ext:family-hub:goals')}
        className="pressable mb-2 flex shrink-0 items-center justify-between gap-2 text-left"
      >
        <span
          className={`truncate font-display font-bold leading-tight tracking-tight ${compact ? 'text-base' : 'text-xl'}`}
          style={{ color: 'var(--tile-title-color, var(--color-ink))' }}
        >
          Family Streaks
        </span>
        {shared?.optedIn && (
          <span className="shrink-0 whitespace-nowrap text-xs font-bold tabular-nums text-ink-faint">
            {entries.length} {entries.length === 1 ? 'family' : 'families'}
          </span>
        )}
      </button>

      {!hub?.connected ? (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:goals')}
          className="flex flex-1 items-center justify-center rounded-xl bg-paper-deep/40 p-2 text-center text-sm font-bold text-ink-faint"
        >
          Connect Family Hub in Settings
        </button>
      ) : isPending && !shared ? (
        <div className="flex flex-1 items-center justify-center text-sm font-bold text-ink-faint">Loading…</div>
      ) : !shared?.optedIn ? (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:goals')}
          className="pressable flex flex-1 flex-col items-center justify-center gap-2 rounded-xl bg-paper-deep/40 p-3 text-center"
        >
          <p className="text-sm font-extrabold text-ink-soft">
            Share a study track to see family streaks
          </p>
          <span className="rounded-full bg-ember px-4 py-1.5 text-sm font-extrabold text-white">
            Opt In
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:goals')}
          className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto text-left"
        >
          {entries.map((entry) => (
            <div
              key={entry.householdId}
              className={`flex shrink-0 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
                entry.isSelf ? 'border border-ember/30 bg-ember-soft/35' : 'bg-paper-deep/45'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className={`truncate font-extrabold text-ink ${compact ? 'text-sm' : 'text-base'}`}>
                  {entry.displayName}
                </span>
                {entry.isSelf && !compact && (
                  <span className="shrink-0 rounded-full bg-card px-1.5 py-0.5 text-[11px] font-extrabold text-ember">
                    You
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                    entry.currentStreak > 0 ? 'bg-ember text-white' : 'bg-paper-deep text-ink-soft'
                  }`}
                >
                  {entry.currentStreak}d
                </span>
                <span className="whitespace-nowrap text-xs font-bold tabular-nums text-ink-faint">
                  Best {entry.longestStreak}d
                </span>
              </div>
            </div>
          ))}
        </button>
      )}
    </div>
  )
}

export function GratitudeTreeTile({ compact }: TileProps) {
  const sdk = getSdk()
  const fallbackSeason = useCurrentGratitudeSeason()
  const { data: tree, isPending } = useHubQuery<GratitudeTreeDto>('gratitude:getTree', {})
  const season = tree ? getSeasonById(tree.period.seasonId) : fallbackSeason
  const allLeaves = tree?.leaves ?? []
  const recent = allLeaves.slice(compact ? -1 : -2).reverse()

  const tileSlots =
    recent.length <= 1
      ? [{ x: 500, y: season.isPine ? 305 : 235, rot: -3, scale: 2.35 }]
      : season.isPine
        ? [
            { x: 435, y: 245, rot: 0, scale: 1.85 },
            { x: 565, y: 398, rot: 0, scale: 1.85 }
          ]
        : [
            { x: 375, y: 188, rot: -7, scale: 1.85 },
            { x: 615, y: 315, rot: 6, scale: 1.85 }
          ]

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => sdk.navigate('ext:family-hub:gratitude')}
        className="pressable mb-2 flex shrink-0 items-center justify-between gap-2 text-left"
      >
        <span
          className={`truncate font-display font-bold leading-tight tracking-tight ${compact ? 'text-base' : 'text-xl'}`}
          style={{ color: 'var(--tile-title-color, var(--color-ink))' }}
        >
          Gratitude Tree
        </span>
        <span className="shrink-0 text-xs font-bold tabular-nums text-ink-faint">
          {allLeaves.length} {allLeaves.length === 1 ? 'note' : 'notes'}
        </span>
      </button>

      {isPending && !tree ? (
        <div className="flex flex-1 items-center justify-center text-sm font-bold text-ink-faint">Loading…</div>
      ) : (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:gratitude')}
          className="pressable relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl"
          aria-label="Open Gratitude Tree"
        >
          <svg
            viewBox={season.isPine ? '155 24 690 520' : '90 30 820 460'}
            preserveAspectRatio="xMidYMid meet"
            className="h-full w-full select-none"
          >
            <SeasonalTreeScene season={season} uid="home-tile" />
            {recent.map((leaf, i) => {
              const slot = tileSlots[i]!
              const pal = tagColorForLeaf(season, leaf.id, i)
              return (
                <ReadableSeasonalLeaf
                  key={leaf.id}
                  text={leafDisplayText(leaf)}
                  authorName={leaf.authorName}
                  x={slot.x}
                  y={slot.y}
                  rot={slot.rot}
                  nodeScale={slot.scale}
                  season={season}
                  fill={pal.fill}
                  border={pal.border}
                />
              )
            })}
          </svg>
          {recent.length === 0 && (
            <span className="pointer-events-none absolute rounded-xl bg-card/90 px-3 py-1.5 text-sm font-bold text-ink-soft shadow-xs">
              Tap to add the first note
            </span>
          )}
        </button>
      )}

      <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-line/70 pt-2">
        <span className="truncate text-xs font-bold text-ink-faint">{tree?.period.label ?? season.label}</span>
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:gratitude')}
          className="pressable min-h-10 shrink-0 rounded-full bg-ember px-4 text-sm font-extrabold text-white shadow-sm"
        >
          + Add Leaf
        </button>
      </div>
    </div>
  )
}

export function BargainFindsTile({ compact }: TileProps) {
  const sdk = getSdk()
  const { data: feed, isPending } = useHubQuery<BargainFeedDto>('bargains:list')
  const active = (feed?.posts ?? []).filter((p) => p.isActive)
  const shown = active.slice(0, compact ? 4 : 6)

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <button
        type="button"
        onClick={() => sdk.navigate('ext:family-hub:bargains')}
        className="pressable mb-2 flex shrink-0 items-center justify-between gap-2 text-left"
      >
        <span
          className={`truncate font-display font-bold leading-tight tracking-tight ${compact ? 'text-base' : 'text-xl'}`}
          style={{ color: 'var(--tile-title-color, var(--color-ink))' }}
        >
          Bargain Finds
        </span>
        <span className="shrink-0 text-xs font-bold tabular-nums text-ink-faint">
          {active.length} {active.length === 1 ? 'deal' : 'deals'}
        </span>
      </button>

      {isPending && !feed ? (
        <div className="flex flex-1 items-center justify-center text-sm font-bold text-ink-faint">Loading…</div>
      ) : shown.length === 0 ? (
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:bargains')}
          className="flex flex-1 items-center justify-center rounded-xl bg-paper-deep/40 p-2 text-center text-sm font-bold text-ink-faint"
        >
          No active deals yet
        </button>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto">
          {shown.map((deal) => (
            <button
              key={deal.id}
              type="button"
              onClick={() => sdk.navigate('ext:family-hub:bargains')}
              className="pressable flex shrink-0 items-center justify-between gap-2 rounded-xl bg-paper-deep/45 px-2.5 py-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-extrabold text-ink ${compact ? 'text-xs' : 'text-sm'}`}>
                  {deal.mode === 'structured' ? deal.itemName : deal.bodyText}
                </span>
                <span className={`block truncate font-semibold text-ink-faint ${compact ? 'text-[11px]' : 'text-xs'}`}>
                  {[deal.store, deal.isOngoing ? 'Everyday' : null, deal.householdName].filter(Boolean).join(' · ')}
                </span>
              </span>
              {deal.mode === 'structured' && deal.price && (
                <span className="shrink-0 rounded-full bg-ember px-2.5 py-1 text-xs font-extrabold text-white tabular-nums">
                  {deal.price}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2 flex shrink-0 justify-end border-t border-line/70 pt-2">
        <button
          type="button"
          onClick={() => sdk.navigate('ext:family-hub:bargains')}
          className="pressable min-h-10 rounded-full bg-ember px-4 text-sm font-extrabold text-white shadow-sm"
        >
          + Share
        </button>
      </div>
    </div>
  )
}
