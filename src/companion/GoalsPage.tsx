import { useEffect, useRef, useState } from 'react'
import { currentMonth, formatMonthTitle, shiftMonth, weekdayOfFirst } from '../shared/dates'
import { formatMonthName, formatRelativeTime } from '../shared/format'
import {
  PERSON_COLORS,
  type FamilyHubStatusDto,
  type ScriptureMonthDto,
  type ScriptureTrackDto,
  type SharedScriptureStreaksDto,
  type TempleLatestPhotoDto,
  type TempleMonthDto
} from '../shared/types'
import { getCompanionSdk, useCompMutation, useCompQuery } from './sdk'
import { Card, CheckCircle, EmptyNote, FamilyHubConnectCard, GhostButton, PrimaryButton, TextInput, textOn } from './ui'

async function compressTempleImage(file: File, maxDim = 1400, quality = 0.82): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed')))
    reader.onerror = () => reject(new Error('Read failed'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Image decode failed'))
    el.src = dataUrl
  })
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * scale))
  c.height = Math.max(1, Math.round(img.height * scale))
  const ctx = c.getContext('2d')
  if (!ctx) return dataUrl
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', quality)
}

function TempleCircleGrid({
  target,
  completed,
  compact = false,
  ariaLabel
}: {
  target: number
  completed: number
  compact?: boolean
  ariaLabel?: string
}) {
  const safeTarget = Math.max(0, target)
  const safeCompleted = Math.max(0, completed)
  const filledRegular = Math.min(safeCompleted, safeTarget)
  const bonusCount = Math.max(0, safeCompleted - safeTarget)
  const total = safeTarget + bonusCount
  const size = compact
    ? total > 20
      ? 'h-4 w-4'
      : 'h-5 w-5'
    : total > 35
      ? 'h-5 w-5'
      : total > 18
        ? 'h-6 w-6'
        : 'h-7 w-7'
  const gap = compact ? 'gap-1.5' : 'gap-2'
  const defaultLabel = `${safeCompleted} of ${safeTarget} temple circles filled${bonusCount > 0 ? `, plus ${bonusCount} bonus` : ''}`

  return (
    <div className={`flex flex-wrap ${gap}`} role="img" aria-label={ariaLabel ?? defaultLabel}>
      {Array.from({ length: safeTarget }).map((_, i) => (
        <span
          key={`g-${i}`}
          className={`${size} rounded-full ${i < filledRegular ? 'bg-ember' : 'border-2 border-line bg-paper-deep/40'}`}
        />
      ))}
      {Array.from({ length: bonusCount }).map((_, i) => (
        <span
          key={`b-${i}`}
          className={`${size} rounded-full border-2 border-amber-500/80 bg-amber-400 dark:border-amber-300/80`}
        />
      ))}
    </div>
  )
}

function Stepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(1, value - 1))}
        className="pressable flex h-10 w-10 items-center justify-center rounded-full border border-line bg-paper text-xl font-bold"
        aria-label="Decrease goal"
      >
        −
      </button>
      <span className="min-w-9 text-center font-display text-2xl font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(200, value + 1))}
        className="pressable flex h-10 w-10 items-center justify-center rounded-full border border-line bg-paper text-xl font-bold"
        aria-label="Increase goal"
      >
        +
      </button>
    </div>
  )
}

export function GoalsPage() {
  const sdk = getCompanionSdk()
  const { data: settings } = sdk.useSettings()
  const thisMonth = currentMonth(settings?.timezone)
  const [month, setMonth] = useState(thisMonth)
  const isCurrentMonth = month === thisMonth
  const monthLabel = formatMonthName(month)

  const { data: hub } = useCompQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: temple, isPending: templePending } = useCompQuery<TempleMonthDto>('goals:getTempleMonth', { month })
  const { data: templePhoto } = useCompQuery<TempleLatestPhotoDto>(
    'goals:getTemplePhoto',
    { month },
    { enabled: Boolean(hub?.connected && temple?.optedIn) }
  )
  const setGoalMut = useCompMutation<{ month: string; targetCount: number }>('goals:setTempleGoal')
  const adjustMut = useCompMutation<{ month: string; delta: 1 | -1 }>('goals:adjustTempleCount')
  const uploadPhotoMut = useCompMutation<{ month?: string; photoDataUrl: string }, TempleLatestPhotoDto>(
    'goals:uploadTemplePhoto'
  )
  const deletePhotoMut = useCompMutation<{ month?: string }, TempleLatestPhotoDto>('goals:deleteTemplePhoto')

  const { data: scripture, isPending: scripturePending } = useCompQuery<ScriptureMonthDto>('goals:getScriptureMonth', {
    month
  })
  const { data: allTracks = [] } = useCompQuery<ScriptureTrackDto[]>('goals:listScriptureTracks')
  const { data: shared, isPending: sharedPending } = useCompQuery<SharedScriptureStreaksDto>(
    'goals:getSharedScriptureStreaks'
  )
  const { data: people = [] } = sdk.usePeople()
  const createTrackMut = useCompMutation<{ label: string; personId?: string | null; color?: string }>(
    'goals:createScriptureTrack'
  )
  const updateTrackMut = useCompMutation<{ id: string; active?: boolean }>('goals:updateScriptureTrack')
  const toggleLogMut = useCompMutation<{ trackId: string; date: string }>('goals:toggleScriptureLog')
  const setSharedMut = useCompMutation<{ trackId: string | null }, SharedScriptureStreaksDto>(
    'goals:setSharedScriptureTrack'
  )

  const [optInDraft, setOptInDraft] = useState(2)
  const [editingGoal, setEditingGoal] = useState(false)
  const [editGoalDraft, setEditGoalDraft] = useState(2)
  const [expandedTrackId, setExpandedTrackId] = useState<string | null>(null)
  const [addingTrack, setAddingTrack] = useState(false)
  const [newLabel, setNewLabel] = useState('')
  const [newColor, setNewColor] = useState<string>(PERSON_COLORS[4])
  const [editingShare, setEditingShare] = useState(false)
  const [shareTrackDraft, setShareTrackDraft] = useState<string>('')
  const [photoPromptOpen, setPhotoPromptOpen] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const activeTracks = allTracks.filter((t) => t.active)
  const hasPhoto = Boolean(templePhoto?.hasPhoto && templePhoto.dataUrl)
  const photoTime = templePhoto?.uploadedAt ? formatRelativeTime(templePhoto.uploadedAt) : ''

  const handlePhotoFile = async (file: File | undefined) => {
    if (!file) return
    setPhotoError(null)
    try {
      const compressed = await compressTempleImage(file, 1400, 0.82)
      await uploadPhotoMut.mutateAsync({ month, photoDataUrl: compressed })
      setPhotoPromptOpen(false)
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not upload photo')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  useEffect(() => {
    if (temple && !temple.optedIn) setOptInDraft(temple.lastMonthTarget ?? 2)
  }, [month, temple?.optedIn, temple?.lastMonthTarget])

  useEffect(() => {
    if (shared?.optedIn && shared.sharedTrackId) {
      setShareTrackDraft(shared.sharedTrackId)
    } else if (!shareTrackDraft || !activeTracks.some((t) => t.id === shareTrackDraft)) {
      setShareTrackDraft(activeTracks[0]?.id ?? '')
    }
  }, [shared?.optedIn, shared?.sharedTrackId, activeTracks.map((t) => t.id).join(',')])

  const pooledTarget = temple?.pooledTarget ?? 0
  const pooledCompleted = temple?.pooledCompleted ?? 0
  const bonusCount = Math.max(0, pooledCompleted - pooledTarget)
  const myTarget = temple?.myTarget ?? 0
  const myBonus = Math.max(0, (temple?.myCompleted ?? 0) - myTarget)
  const leadingBlanks = weekdayOfFirst(month)

  return (
    <div className="flex flex-col gap-4 pb-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, -1))}
          className="pressable rounded-xl bg-paper-deep px-3 py-2 text-sm font-extrabold text-ink-soft"
        >
          ← Prev
        </button>
        <span className="font-display text-xl font-semibold">{formatMonthTitle(month)}</span>
        <button
          type="button"
          onClick={() => setMonth((m) => shiftMonth(m, 1))}
          className="pressable rounded-xl bg-paper-deep px-3 py-2 text-sm font-extrabold text-ink-soft"
        >
          Next →
        </button>
      </div>

      {/* Temple Attendance */}
      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-semibold">Temple Attendance</h2>
            <p className="text-sm font-bold text-ink-faint">
              {hub?.groupName ? `${hub.groupName} · ` : ''}Anonymous pooled goal
            </p>
          </div>
          {temple?.optedIn && (
            <div className="shrink-0 text-right whitespace-nowrap">
              <span className="font-display text-2xl font-semibold text-ember tabular-nums">{pooledCompleted}</span>
              <span className="text-sm font-bold text-ink-faint"> / {pooledTarget}</span>
              {bonusCount > 0 && (
                <div className="text-sm font-extrabold text-amber-600 dark:text-amber-300">+{bonusCount} bonus</div>
              )}
            </div>
          )}
        </div>

        {!hub?.connected ? (
          <FamilyHubConnectCard defaultServerUrl={hub?.serverUrl ?? ''} />
        ) : templePending && !temple ? (
          <EmptyNote>Loading…</EmptyNote>
        ) : !temple?.optedIn ? (
          isCurrentMonth ? (
            <div className="mt-3 flex flex-col gap-3 rounded-xl bg-paper-deep/50 p-3">
              <p className="text-sm font-semibold text-ink-soft">
                {temple?.lastMonthTarget !== null
                  ? `Pre-filled with last month's goal (${temple?.lastMonthTarget}). Confirm to reveal the shared grid.`
                  : `Set your household's goal for ${monthLabel} to reveal the shared grid.`}
              </p>
              <div className="flex items-center justify-between gap-3">
                <Stepper value={optInDraft} onChange={setOptInDraft} />
                <PrimaryButton
                  onClick={() => setGoalMut.mutate({ month, targetCount: optInDraft })}
                  disabled={setGoalMut.isPending}
                >
                  Opt In
                </PrimaryButton>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm font-semibold text-ink-faint">Not opted in for {monthLabel}.</p>
          )
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            {temple.offline && <p className="text-sm font-bold text-ink-faint">Showing cached totals (offline).</p>}
            <TempleCircleGrid target={pooledTarget} completed={pooledCompleted} />

            {hasPhoto && templePhoto?.dataUrl && (
              <div className="overflow-hidden rounded-xl border border-line/60 bg-paper-deep/30">
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="pressable block w-full overflow-hidden"
                  aria-label="Open latest temple trip photo"
                >
                  <img
                    src={templePhoto.dataUrl}
                    alt="Latest temple trip"
                    className="aspect-[16/10] max-h-56 w-full object-cover"
                  />
                </button>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="truncate text-xs font-bold text-ink-soft">
                    {photoTime ? `Latest trip · ${photoTime}` : 'Latest trip'}
                  </span>
                  {templePhoto.isMine && (
                    <button
                      type="button"
                      onClick={() => deletePhotoMut.mutate({ month })}
                      disabled={deletePhotoMut.isPending}
                      className="pressable shrink-0 text-xs font-extrabold text-ember-deep disabled:opacity-40"
                    >
                      {deletePhotoMut.isPending ? 'Removing…' : 'Remove'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handlePhotoFile(e.target.files?.[0])}
            />

            <div className="border-t border-line/70 pt-3">
              <div className="flex items-center justify-between gap-2 text-sm font-extrabold">
                <span className="flex flex-wrap items-center gap-1.5 text-ink-soft">
                  <span>
                    Your household:{' '}
                    <span className="text-ink tabular-nums">
                      {temple.myCompleted} / {myTarget}
                    </span>
                  </span>
                  {myBonus > 0 && (
                    <span className="whitespace-nowrap rounded-full bg-amber-400/25 px-2 py-0.5 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                      +{myBonus} bonus
                    </span>
                  )}
                </span>
                {isCurrentMonth && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditGoalDraft(myTarget || 1)
                      setEditingGoal((v) => !v)
                    }}
                    className="pressable shrink-0 text-sm font-extrabold text-ember"
                  >
                    {editingGoal ? 'Cancel' : 'Edit goal'}
                  </button>
                )}
              </div>
              <div className="mt-2 rounded-xl border border-line/60 bg-paper-deep/30 px-3 py-2.5">
                <TempleCircleGrid
                  target={myTarget}
                  completed={temple.myCompleted}
                  compact
                  ariaLabel={`Your household: ${temple.myCompleted} of ${myTarget} temple circles filled${myBonus > 0 ? `, plus ${myBonus} bonus` : ''}`}
                />
              </div>

              {editingGoal && isCurrentMonth && (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-paper-deep/50 p-2.5">
                  <Stepper value={editGoalDraft} onChange={setEditGoalDraft} />
                  <PrimaryButton
                    onClick={() =>
                      setGoalMut.mutate(
                        { month, targetCount: editGoalDraft },
                        { onSuccess: () => setEditingGoal(false) }
                      )
                    }
                  >
                    Save
                  </PrimaryButton>
                </div>
              )}

              {isCurrentMonth && (
                <div className="mt-3 flex flex-col gap-2">
                  <div className="flex gap-2">
                    <GhostButton
                      className="flex-1"
                      onClick={() => adjustMut.mutate({ month, delta: -1 })}
                      disabled={temple.myCompleted <= 0 || adjustMut.isPending}
                    >
                      Undo
                    </GhostButton>
                    <PrimaryButton
                      className="flex-[2]"
                      onClick={() =>
                        adjustMut.mutate(
                          { month, delta: 1 },
                          {
                            onSuccess: () => {
                              setPhotoError(null)
                              setPhotoPromptOpen(true)
                            }
                          }
                        )
                      }
                      disabled={adjustMut.isPending}
                    >
                      +1 Temple Trip
                    </PrimaryButton>
                  </div>

                  {photoPromptOpen && (
                    <div className="flex flex-col gap-2 rounded-xl border border-ember/30 bg-ember-soft/35 p-3">
                      <p className="text-sm font-extrabold text-ink">Share a photo from this trip?</p>
                      <div className="flex gap-2">
                        <PrimaryButton
                          className="flex-1"
                          disabled={uploadPhotoMut.isPending}
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {uploadPhotoMut.isPending ? 'Uploading…' : 'Choose Photo'}
                        </PrimaryButton>
                        <GhostButton className="flex-1" onClick={() => setPhotoPromptOpen(false)}>
                          Not now
                        </GhostButton>
                      </div>
                    </div>
                  )}

                  <GhostButton
                    className="w-full"
                    disabled={uploadPhotoMut.isPending}
                    onClick={() => {
                      setPhotoError(null)
                      fileInputRef.current?.click()
                    }}
                  >
                    {uploadPhotoMut.isPending
                      ? 'Uploading photo…'
                      : hasPhoto
                        ? 'Replace Photo'
                        : 'Share Photo'}
                  </GhostButton>

                  {photoError && <p className="text-xs font-bold text-ember-deep">{photoError}</p>}
                </div>
              )}
            </div>
          </div>
        )}
      </Card>

      {/* Scripture Study */}
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold">Scripture Study</h2>
            <p className="text-sm font-bold text-ink-faint">Household-local daily check-offs</p>
          </div>
          <PrimaryButton onClick={() => setAddingTrack((v) => !v)}>
            {addingTrack ? 'Close' : '+ Track'}
          </PrimaryButton>
        </div>

        {addingTrack && (
          <div className="mb-3 flex flex-col gap-3 rounded-xl bg-paper-deep/50 p-3">
            {people.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {people.map((p) => {
                  const existing = allTracks.find((t) => t.personId === p.id)
                  const enabled = existing?.active ?? false
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        if (existing) updateTrackMut.mutate({ id: existing.id, active: !existing.active })
                        else createTrackMut.mutate({ label: p.name, personId: p.id, color: p.color })
                      }}
                      className={`pressable rounded-full border px-2.5 py-1 text-xs font-extrabold ${
                        enabled ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft'
                      }`}
                    >
                      {p.name} {enabled ? '✓' : '+'}
                    </button>
                  )
                })}
              </div>
            )}
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                if (!newLabel.trim()) return
                createTrackMut.mutate(
                  { label: newLabel.trim(), personId: null, color: newColor },
                  {
                    onSuccess: () => {
                      setNewLabel('')
                      setAddingTrack(false)
                    }
                  }
                )
              }}
            >
              <TextInput value={newLabel} onChange={setNewLabel} placeholder="Custom label (e.g. Couple's Study)" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {PERSON_COLORS.slice(0, 6).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`h-6 w-6 rounded-full ${newColor === c ? 'ring-2 ring-ink ring-offset-1' : ''}`}
                      style={{ backgroundColor: c }}
                      aria-label={`Color ${c}`}
                    />
                  ))}
                </div>
                <PrimaryButton type="submit" disabled={!newLabel.trim()}>
                  Add
                </PrimaryButton>
              </div>
            </form>
          </div>
        )}

        {hub?.connected && (
          <div className="mb-3 rounded-xl border border-line/60 bg-paper-deep/35 p-3">
            {sharedPending && !shared ? (
              <p className="text-sm font-semibold text-ink-faint">Loading family streaks…</p>
            ) : !shared?.optedIn ? (
              <div className="flex flex-col gap-2.5">
                <div>
                  <h3 className="text-base font-extrabold text-ink">Extended Family Streaks</h3>
                  <p className="text-xs font-semibold text-ink-soft">
                    Share one track to view family streaks. Track names stay private.
                  </p>
                </div>
                {activeTracks.length > 0 ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTracks.map((t) => {
                        const selected = shareTrackDraft === t.id
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setShareTrackDraft(t.id)}
                            className={`pressable flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${
                              selected ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft'
                            }`}
                          >
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                            {t.label}
                          </button>
                        )
                      })}
                    </div>
                    <div>
                      <PrimaryButton
                        disabled={!shareTrackDraft || setSharedMut.isPending}
                        onClick={() => setSharedMut.mutate({ trackId: shareTrackDraft })}
                      >
                        {setSharedMut.isPending ? 'Sharing…' : 'Share & Show'}
                      </PrimaryButton>
                    </div>
                  </>
                ) : (
                  <p className="text-xs font-semibold text-ink-faint">Add a study track first to opt in.</p>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-base font-extrabold text-ink">Extended Family Streaks</h3>
                    {shared.offline && (
                      <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[11px] font-extrabold text-ink-soft">
                        Offline
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShareTrackDraft(shared.sharedTrackId ?? activeTracks[0]?.id ?? '')
                      setEditingShare((v) => !v)
                    }}
                    className="pressable shrink-0 text-sm font-extrabold text-ember"
                  >
                    {editingShare ? 'Cancel' : 'Change'}
                  </button>
                </div>

                {editingShare && (
                  <div className="flex flex-col gap-2 rounded-xl bg-card p-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {activeTracks.map((t) => {
                        const selected = shareTrackDraft === t.id
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setShareTrackDraft(t.id)}
                            className={`pressable flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold ${
                              selected ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/40 text-ink-soft'
                            }`}
                          >
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                            {t.label}
                          </button>
                        )
                      })}
                    </div>
                    <div className="flex gap-2">
                      <GhostButton
                        className="flex-1"
                        disabled={setSharedMut.isPending}
                        onClick={() =>
                          setSharedMut.mutate({ trackId: null }, { onSuccess: () => setEditingShare(false) })
                        }
                      >
                        Stop Sharing
                      </GhostButton>
                      <PrimaryButton
                        className="flex-1"
                        disabled={!shareTrackDraft || setSharedMut.isPending}
                        onClick={() =>
                          setSharedMut.mutate({ trackId: shareTrackDraft }, { onSuccess: () => setEditingShare(false) })
                        }
                      >
                        Save
                      </PrimaryButton>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1.5">
                  {shared.entries.map((entry) => (
                    <div
                      key={entry.householdId}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 ${
                        entry.isSelf ? 'border-ember/30 bg-ember-soft/35' : 'border-line/50 bg-card'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span className="truncate text-sm font-extrabold text-ink">{entry.displayName}</span>
                        {entry.isSelf && (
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
                </div>
              </div>
            )}
          </div>
        )}

        {scripturePending && !scripture ? (
          <EmptyNote>Loading…</EmptyNote>
        ) : !scripture || scripture.tracks.length === 0 ? (
          <EmptyNote>No study tracks yet.</EmptyNote>
        ) : (
          <div className="flex flex-col gap-2">
            {scripture.tracks.map((track) => {
              const expanded = expandedTrackId === track.id
              const logged = new Set(track.dates)
              return (
                <div key={track.id} className="rounded-xl bg-paper-deep/35 p-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle
                      checked={track.completedToday}
                      color={track.color}
                      label={`Toggle ${track.label} for today`}
                      onTap={() => toggleLogMut.mutate({ trackId: track.id, date: scripture.today })}
                    />
                    <button
                      type="button"
                      onClick={() => setExpandedTrackId(expanded ? null : track.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-base font-bold text-ink">{track.label}</div>
                      <div className="text-sm font-bold text-ink-faint">
                        {track.monthCount}/{scripture.daysInMonth} days · {track.streak}d streak · Best{' '}
                        {track.longestStreak}d{track.isShared ? ' · Shared' : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedTrackId(expanded ? null : track.id)}
                      className="pressable px-2 py-1 text-sm font-extrabold text-ink-soft"
                    >
                      {expanded ? 'Hide' : 'Month'}
                    </button>
                  </div>

                  {expanded && (
                    <div className="mt-2.5 rounded-xl border border-line/60 bg-card p-2.5">
                      <div className="mb-1.5 grid grid-cols-7 gap-1.5 border-b border-line/50 pb-1.5 text-center">
                        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((lbl, i) => (
                          <span key={`wd-${i}`} className="text-xs font-extrabold tracking-wide text-ink-faint uppercase">
                            {lbl}
                          </span>
                        ))}
                      </div>
                      <div className="grid grid-cols-7 gap-1.5 text-center">
                        {Array.from({ length: leadingBlanks }).map((_, i) => (
                          <span key={`blank-${i}`} />
                        ))}
                        {Array.from({ length: scripture.daysInMonth }).map((_, idx) => {
                          const day = idx + 1
                          const dateIso = `${month}-${String(day).padStart(2, '0')}`
                          const done = logged.has(dateIso)
                          const isFuture = dateIso > scripture.today
                          const isToday = dateIso === scripture.today
                          return (
                            <button
                              key={dateIso}
                              type="button"
                              disabled={isFuture}
                              onClick={() => toggleLogMut.mutate({ trackId: track.id, date: dateIso })}
                              className={`pressable mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm font-extrabold ${
                                isFuture
                                  ? 'border border-line/50 bg-paper-deep/20 text-ink-faint/40'
                                  : done
                                    ? ''
                                    : 'border border-line bg-paper/40 text-ink-soft'
                              } ${isToday ? 'ring-2 ring-ember ring-offset-1' : ''}`}
                              style={
                                !isFuture && done
                                  ? { backgroundColor: track.color, color: textOn(track.color) }
                                  : undefined
                              }
                            >
                              {day}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {lightboxOpen && hasPhoto && templePhoto?.dataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Latest temple trip photo"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-lg flex-col gap-3 rounded-2xl bg-card p-3 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={templePhoto.dataUrl}
              alt="Latest temple trip"
              className="max-h-[65vh] w-full rounded-xl object-contain"
            />
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="truncate text-xs font-bold text-ink-soft">
                {photoTime ? `Latest trip · ${photoTime}` : 'Latest trip'}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {templePhoto.isMine && (
                  <GhostButton
                    disabled={deletePhotoMut.isPending}
                    onClick={() =>
                      deletePhotoMut.mutate({ month }, { onSuccess: () => setLightboxOpen(false) })
                    }
                  >
                    {deletePhotoMut.isPending ? 'Removing…' : 'Remove'}
                  </GhostButton>
                )}
                <PrimaryButton onClick={() => setLightboxOpen(false)}>Close</PrimaryButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
