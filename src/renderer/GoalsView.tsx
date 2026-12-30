import { useEffect, useState } from 'react'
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
import { getSdk, useHubMutation, useHubQuery } from './sdk'
import { TempleCircleGrid } from './TempleCircleGrid'

function Stepper({
  value,
  min = 1,
  max = 200,
  onChange
}: {
  value: number
  min?: number
  max?: number
  onChange: (next: number) => void
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="pressable flex h-12 w-12 items-center justify-center rounded-full border-2 border-line bg-card text-2xl font-bold text-ink disabled:opacity-30"
        aria-label="Decrease goal"
      >
        −
      </button>
      <span className="min-w-12 text-center font-display text-3xl font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="pressable flex h-12 w-12 items-center justify-center rounded-full border-2 border-line bg-card text-2xl font-bold text-ink disabled:opacity-30"
        aria-label="Increase goal"
      >
        +
      </button>
    </div>
  )
}

function TempleSection({ month, isCurrentMonth }: { month: string; isCurrentMonth: boolean }) {
  const { BigButton, Dialog } = getSdk().ui
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: temple, isPending, error } = useHubQuery<TempleMonthDto>('goals:getTempleMonth', { month })
  const { data: templePhoto } = useHubQuery<TempleLatestPhotoDto>(
    'goals:getTemplePhoto',
    { month },
    { enabled: Boolean(hub?.connected && temple?.optedIn) }
  )
  const setGoalMut = useHubMutation<{ month: string; targetCount: number }, TempleMonthDto>('goals:setTempleGoal')
  const adjustMut = useHubMutation<{ month: string; delta: 1 | -1 }, TempleMonthDto>('goals:adjustTempleCount')
  const deletePhotoMut = useHubMutation<{ month?: string }, TempleLatestPhotoDto>('goals:deleteTemplePhoto')
  const monthLabel = formatMonthName(month)

  const [optInDraft, setOptInDraft] = useState(2)
  const [goalDialogOpen, setGoalDialogOpen] = useState(false)
  const [editGoalDraft, setEditGoalDraft] = useState(2)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  useEffect(() => {
    if (temple && !temple.optedIn) {
      setOptInDraft(temple.lastMonthTarget ?? 2)
    }
  }, [month, temple?.optedIn, temple?.lastMonthTarget])

  if (hub && !hub.connected) {
    return (
      <section className="rounded-card bg-card p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold">Shared Temple Attendance</h2>
            <p className="mt-1 text-base font-semibold text-ink-soft">
              Connect to your Family Hub in Settings → Extensions → Family Hub to join your extended family&apos;s monthly goal.
            </p>
          </div>
        </div>
      </section>
    )
  }

  if (isPending && !temple) {
    return (
      <section className="rounded-card bg-card p-6 shadow-card">
        <h2 className="font-display text-2xl font-semibold">Shared Temple Attendance</h2>
        <p className="mt-2 text-base font-semibold text-ink-faint">Loading shared goal…</p>
      </section>
    )
  }

  if (error && !temple) {
    return (
      <section className="rounded-card bg-card p-6 shadow-card">
        <h2 className="font-display text-2xl font-semibold">Shared Temple Attendance</h2>
        <p className="mt-2 text-base font-semibold text-ember-deep">
          {error instanceof Error ? error.message : 'Unable to reach Family Hub'}
        </p>
      </section>
    )
  }

  if (!temple) return null

  const pooledTarget = temple.pooledTarget ?? 0
  const pooledCompleted = temple.pooledCompleted ?? 0
  const bonusCount = Math.max(0, pooledCompleted - pooledTarget)
  const myTarget = temple.myTarget ?? 0
  const myBonus = Math.max(0, temple.myCompleted - myTarget)
  const hasPhoto = Boolean(templePhoto?.hasPhoto && templePhoto.dataUrl)
  const photoTime = templePhoto?.uploadedAt ? formatRelativeTime(templePhoto.uploadedAt) : ''

  return (
    <section className="rounded-card bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-2xl font-semibold">Shared Temple Attendance</h2>
            {temple.offline && (
              <span className="rounded-full bg-paper-deep px-2.5 py-0.5 text-sm font-extrabold text-ink-soft">
                Offline cache
              </span>
            )}
          </div>
          <p className="mt-0.5 text-base font-bold text-ink-faint">
            {hub?.groupName ? `${hub.groupName} · ` : ''}Anonymous pooled monthly goal
          </p>
        </div>

        {temple.optedIn && (
          <div className="flex items-baseline gap-2">
            <span className="font-display text-3xl font-semibold tabular-nums text-ember">{pooledCompleted}</span>
            <span className="text-lg font-bold text-ink-faint">/ {pooledTarget}</span>
            {bonusCount > 0 && (
              <span className="ml-1 rounded-full bg-amber-400/25 px-3 py-0.5 text-sm font-extrabold text-amber-700 dark:text-amber-300">
                +{bonusCount} bonus
              </span>
            )}
          </div>
        )}
      </div>

      {!temple.optedIn ? (
        isCurrentMonth ? (
          <div className="mt-5 flex flex-col items-start gap-4 rounded-2xl border border-line/60 bg-paper-deep/40 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-ink">Join {monthLabel}&apos;s Temple Goal</h3>
              <p className="mt-1 text-base font-semibold text-ink-soft">
                {temple.lastMonthTarget !== null
                  ? `Pre-filled with last month's household goal (${temple.lastMonthTarget}). Confirm to reveal the shared grid.`
                  : 'Set how many total individual attendances your household aims for this month to reveal the shared grid.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Stepper value={optInDraft} onChange={setOptInDraft} />
              <BigButton
                onClick={() => setGoalMut.mutate({ month, targetCount: optInDraft })}
                disabled={setGoalMut.isPending}
              >
                {setGoalMut.isPending ? 'Joining…' : 'Opt In & Show Grid'}
              </BigButton>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl bg-paper-deep/40 p-4 text-base font-semibold text-ink-faint">
            Your household did not opt in for {monthLabel}.
          </div>
        )
      ) : (
        <div
          className={`mt-5 grid grid-cols-1 gap-4 ${
            hasPhoto
              ? 'lg:grid-cols-[minmax(0,1.25fr)_minmax(14rem,0.75fr)_minmax(21rem,0.9fr)]'
              : 'lg:grid-cols-[minmax(0,1.45fr)_minmax(23rem,0.95fr)]'
          }`}
        >
          <div className="flex flex-col justify-center rounded-2xl border border-line/60 bg-paper-deep/30 p-5">
            <div className="flex flex-1 items-center justify-center rounded-2xl border border-line/60 bg-card/85 px-6 py-5">
              <TempleCircleGrid target={pooledTarget} completed={pooledCompleted} centered />
            </div>
          </div>

          {hasPhoto && templePhoto?.dataUrl && (
            <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-line/60 bg-paper-deep/30 p-4">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="pressable relative aspect-[4/3] w-full flex-1 overflow-hidden rounded-xl border border-line/60 bg-card/85"
                aria-label="Open latest temple trip photo"
              >
                <img
                  src={templePhoto.dataUrl}
                  alt="Latest temple trip"
                  className="h-full w-full object-cover"
                />
              </button>
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="truncate text-sm font-bold text-ink-soft">
                  {photoTime ? `Latest trip · ${photoTime}` : 'Latest trip'}
                </span>
                {templePhoto.isMine && (
                  <button
                    type="button"
                    onClick={() => deletePhotoMut.mutate({ month })}
                    disabled={deletePhotoMut.isPending}
                    className="pressable shrink-0 rounded-lg px-2 py-1 text-sm font-extrabold text-ember-deep hover:bg-paper-deep disabled:opacity-40"
                  >
                    {deletePhotoMut.isPending ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-line/60 bg-paper-deep/30 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-base font-extrabold">
                <span className="text-ink-soft">
                  Your household:{' '}
                  <span className="text-ink tabular-nums">
                    {temple.myCompleted} / {myTarget}
                  </span>
                </span>
                {myBonus > 0 && (
                  <span className="ml-1.5 rounded-full bg-amber-400/25 px-2.5 py-0.5 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                    +{myBonus} bonus
                  </span>
                )}
              </div>
              {isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => {
                    setEditGoalDraft(myTarget || 1)
                    setGoalDialogOpen(true)
                  }}
                  className="pressable rounded-lg px-2.5 py-1 text-sm font-extrabold text-ember hover:bg-ember-soft/40"
                >
                  Edit goal
                </button>
              )}
            </div>

            <div className="rounded-xl border border-line/60 bg-card/85 px-4 py-3.5">
              <TempleCircleGrid
                target={myTarget}
                completed={temple.myCompleted}
                household
                ariaLabel={`Your household: ${temple.myCompleted} of ${myTarget} temple circles filled${myBonus > 0 ? `, plus ${myBonus} bonus` : ''}`}
              />
            </div>

            {isCurrentMonth ? (
              <div className="flex items-center gap-2.5">
                <BigButton
                  variant="ghost"
                  className="flex-1"
                  onClick={() => adjustMut.mutate({ month, delta: -1 })}
                  disabled={temple.myCompleted <= 0 || adjustMut.isPending}
                >
                  Undo
                </BigButton>
                <BigButton
                  className="flex-[2]"
                  onClick={() => adjustMut.mutate({ month, delta: 1 })}
                  disabled={adjustMut.isPending}
                >
                  +1 Temple Trip
                </BigButton>
              </div>
            ) : (
              <span className="self-start rounded-full bg-paper-deep px-3 py-1.5 text-sm font-extrabold text-ink-faint">
                Past month (read-only)
              </span>
            )}
          </div>
        </div>
      )}

      <Dialog
        open={goalDialogOpen}
        onClose={() => setGoalDialogOpen(false)}
        title={`Edit ${monthLabel} household goal`}
      >
        <div className="flex flex-col items-center gap-5 py-2">
          <p className="text-center text-base font-semibold text-ink-soft">
            Total individual temple attendances for your household this month. Updates the shared pool immediately.
          </p>
          <Stepper value={editGoalDraft} onChange={setEditGoalDraft} />
          <div className="flex w-full gap-2">
            <BigButton variant="ghost" className="flex-1" onClick={() => setGoalDialogOpen(false)}>
              Cancel
            </BigButton>
            <BigButton
              className="flex-1"
              onClick={() =>
                setGoalMut.mutate(
                  { month, targetCount: editGoalDraft },
                  { onSuccess: () => setGoalDialogOpen(false) }
                )
              }
              disabled={setGoalMut.isPending}
            >
              Save goal
            </BigButton>
          </div>
        </div>
      </Dialog>

      {lightboxOpen && hasPhoto && templePhoto?.dataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Latest temple trip photo"
        >
          <div
            className="relative flex max-h-[90vh] max-w-4xl flex-col items-center gap-3 rounded-2xl bg-card p-3 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={templePhoto.dataUrl}
              alt="Latest temple trip"
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
            <div className="flex w-full items-center justify-between gap-3 px-1">
              <span className="text-base font-bold text-ink-soft">
                {photoTime ? `Latest trip · ${photoTime}` : 'Latest trip'}
              </span>
              <div className="flex items-center gap-2">
                {templePhoto.isMine && (
                  <BigButton
                    variant="danger"
                    disabled={deletePhotoMut.isPending}
                    onClick={() =>
                      deletePhotoMut.mutate({ month }, { onSuccess: () => setLightboxOpen(false) })
                    }
                  >
                    {deletePhotoMut.isPending ? 'Removing…' : 'Remove'}
                  </BigButton>
                )}
                <BigButton variant="ghost" onClick={() => setLightboxOpen(false)}>
                  Close
                </BigButton>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

function ManageTracksDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sdk = getSdk()
  const { BigButton, Dialog, FieldLabel, OskInput } = sdk.ui
  const { PlusIcon, XIcon } = sdk.icons
  const { data: tracks = [] } = useHubQuery<ScriptureTrackDto[]>('goals:listScriptureTracks')
  const { data: people = [] } = sdk.usePeople()
  const createMut = useHubMutation<{ label: string; personId?: string | null; color?: string }>('goals:createScriptureTrack')
  const updateMut = useHubMutation<{ id: string; label?: string; color?: string; active?: boolean; sortOrder?: number }>('goals:updateScriptureTrack')
  const deleteMut = useHubMutation<{ id: string }>('goals:deleteScriptureTrack')

  const [newLabel, setNewLabel] = useState('')
  const [newColor, setNewColor] = useState<string>(PERSON_COLORS[4])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingLabel, setEditingLabel] = useState('')

  const togglePersonTrack = (person: { id: string; name: string; color: string }): void => {
    const existing = tracks.find((t) => t.personId === person.id)
    if (existing) updateMut.mutate({ id: existing.id, active: !existing.active })
    else createMut.mutate({ label: person.name, personId: person.id, color: person.color })
  }

  const move = (index: number, delta: -1 | 1): void => {
    const target = index + delta
    if (target < 0 || target >= tracks.length) return
    const a = tracks[index]!
    const b = tracks[target]!
    updateMut.mutate({ id: a.id, sortOrder: b.sortOrder })
    updateMut.mutate({ id: b.id, sortOrder: a.sortOrder === b.sortOrder ? a.sortOrder + delta : a.sortOrder })
  }

  return (
    <Dialog open={open} onClose={onClose} title="Manage Scripture Study Tracks">
      <div className="flex max-h-[70vh] flex-col gap-5 overflow-y-auto pr-1">
        {people.length > 0 && (
          <div>
            <FieldLabel>Family members</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {people.map((person) => {
                const track = tracks.find((t) => t.personId === person.id)
                const enabled = track?.active ?? false
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => togglePersonTrack(person)}
                    className={`pressable flex items-center gap-2 rounded-full border-2 px-3.5 py-2 text-sm font-extrabold ${
                      enabled ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/40 text-ink-soft'
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: person.color }} />
                    {person.name}
                    {enabled ? ' ✓' : ' +'}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <FieldLabel>Add custom track</FieldLabel>
          <div className="flex flex-col gap-2.5 rounded-2xl bg-paper-deep/40 p-3">
            <OskInput
              value={newLabel}
              onChange={setNewLabel}
              placeholder="e.g. Couple's Study, Come Follow Me, Book of Mormon"
            />
            <div className="flex flex-wrap items-center gap-2">
              {PERSON_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColor(c)}
                  className={`pressable h-8 w-8 rounded-full ${newColor === c ? 'ring-3 ring-ink ring-offset-2 ring-offset-card' : ''}`}
                  style={{ backgroundColor: c }}
                  aria-label={`Color ${c}`}
                />
              ))}
              <div className="flex-1" />
              <BigButton
                onClick={() => {
                  const trimmed = newLabel.trim()
                  if (!trimmed) return
                  createMut.mutate(
                    { label: trimmed, personId: null, color: newColor },
                    { onSuccess: () => setNewLabel('') }
                  )
                }}
                disabled={!newLabel.trim() || createMut.isPending}
              >
                <span className="flex items-center gap-1.5">
                  <PlusIcon size={18} /> Add
                </span>
              </BigButton>
            </div>
          </div>
        </div>

        <div>
          <FieldLabel>All tracks</FieldLabel>
          <div className="flex flex-col gap-2">
            {tracks.map((track, idx) => (
              <div key={track.id} className="flex items-center gap-2 rounded-2xl bg-paper-deep/40 p-2.5">
                <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: track.color }} />
                {editingId === track.id ? (
                  <div className="flex flex-1 items-center gap-2">
                    <OskInput value={editingLabel} onChange={setEditingLabel} className="min-h-10 text-base" />
                    <button
                      type="button"
                      onClick={() => {
                        if (editingLabel.trim()) updateMut.mutate({ id: track.id, label: editingLabel.trim() })
                        setEditingId(null)
                      }}
                      className="pressable rounded-xl bg-ember px-3 py-2 text-sm font-extrabold text-white"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(track.id)
                      setEditingLabel(track.label)
                    }}
                    className={`min-w-0 flex-1 truncate text-left text-base font-bold ${
                      track.active ? 'text-ink' : 'text-ink-faint line-through'
                    }`}
                  >
                    {track.label}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => move(idx, -1)}
                  disabled={idx === 0}
                  className="pressable rounded-lg px-2 py-1 text-sm font-extrabold text-ink-soft disabled:opacity-25"
                  aria-label="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => move(idx, 1)}
                  disabled={idx === tracks.length - 1}
                  className="pressable rounded-lg px-2 py-1 text-sm font-extrabold text-ink-soft disabled:opacity-25"
                  aria-label="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => updateMut.mutate({ id: track.id, active: !track.active })}
                  className="pressable rounded-lg border border-line px-2.5 py-1 text-sm font-extrabold text-ink-soft"
                >
                  {track.active ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  onClick={() => deleteMut.mutate({ id: track.id })}
                  className="pressable flex h-8 w-8 items-center justify-center rounded-full text-ink-faint hover:bg-paper-deep hover:text-ember-deep"
                  aria-label={`Delete ${track.label}`}
                >
                  <XIcon size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function ShareStreakDialog({
  open,
  onClose,
  tracks,
  currentTrackId
}: {
  open: boolean
  onClose: () => void
  tracks: ScriptureTrackDto[]
  currentTrackId: string | null
}) {
  const { BigButton, Dialog, FieldLabel } = getSdk().ui
  const setSharedMut = useHubMutation<{ trackId: string | null }, SharedScriptureStreaksDto>(
    'goals:setSharedScriptureTrack'
  )
  const activeTracks = tracks.filter((t) => t.active)
  const [selectedId, setSelectedId] = useState<string>(currentTrackId ?? activeTracks[0]?.id ?? '')

  useEffect(() => {
    if (open) {
      setSelectedId(currentTrackId ?? activeTracks[0]?.id ?? '')
    }
  }, [open, currentTrackId])

  return (
    <Dialog open={open} onClose={onClose} title="Shared Scripture Streak">
      <div className="flex flex-col gap-4 py-1">
        <p className="text-base font-semibold text-ink-soft">
          Choose one active track to share with extended family. Only your family name, current streak, and best
          streak are shared — track names stay private.
        </p>

        <div>
          <FieldLabel>Track to share</FieldLabel>
          <div className="mt-2 flex flex-wrap gap-2">
            {activeTracks.map((track) => {
              const selected = selectedId === track.id
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => setSelectedId(track.id)}
                  className={`pressable flex items-center gap-2 rounded-full border-2 px-3.5 py-2 text-sm font-extrabold ${
                    selected ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/40 text-ink-soft'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: track.color }} />
                  {track.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          {currentTrackId ? (
            <BigButton
              variant="danger"
              disabled={setSharedMut.isPending}
              onClick={() => setSharedMut.mutate({ trackId: null }, { onSuccess: onClose })}
            >
              Stop Sharing
            </BigButton>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2">
            <BigButton variant="ghost" onClick={onClose}>
              Cancel
            </BigButton>
            <BigButton
              disabled={!selectedId || setSharedMut.isPending}
              onClick={() => setSharedMut.mutate({ trackId: selectedId }, { onSuccess: onClose })}
            >
              {setSharedMut.isPending ? 'Saving…' : 'Save'}
            </BigButton>
          </div>
        </div>
      </div>
    </Dialog>
  )
}

function ScriptureSection({ month }: { month: string }) {
  const sdk = getSdk()
  const { BigButton } = sdk.ui
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: scripture, isPending } = useHubQuery<ScriptureMonthDto>('goals:getScriptureMonth', { month })
  const { data: allTracks = [] } = useHubQuery<ScriptureTrackDto[]>('goals:listScriptureTracks')
  const { data: shared, isPending: sharedPending } = useHubQuery<SharedScriptureStreaksDto>(
    'goals:getSharedScriptureStreaks'
  )
  const { data: settings } = sdk.useSettings()
  const toggleMut = useHubMutation<{ trackId: string; date: string }>('goals:toggleScriptureLog')
  const setSharedMut = useHubMutation<{ trackId: string | null }, SharedScriptureStreaksDto>(
    'goals:setSharedScriptureTrack'
  )
  const [manageOpen, setManageOpen] = useState(false)
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const activeTracks = allTracks.filter((t) => t.active)
  const [optInTrackId, setOptInTrackId] = useState<string>('')

  useEffect(() => {
    if (!optInTrackId || !activeTracks.some((t) => t.id === optInTrackId)) {
      setOptInTrackId(activeTracks[0]?.id ?? '')
    }
  }, [activeTracks.map((t) => t.id).join(','), optInTrackId])

  const weekStartsOn = settings?.weekStartsOn ?? 0
  const weekdayLabels =
    weekStartsOn === 1 ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
  const leadingBlanks = (weekdayOfFirst(month) - weekStartsOn + 7) % 7

  const trackGridClass = !scripture
    ? ''
    : scripture.tracks.length === 1
      ? 'grid grid-cols-1 max-w-md'
      : scripture.tracks.length === 2
        ? 'grid grid-cols-1 gap-5 md:grid-cols-2 max-w-4xl'
        : 'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3'

  return (
    <section className="rounded-card bg-card p-6 shadow-card">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Scripture Study</h2>
          <p className="mt-0.5 text-base font-bold text-ink-faint">
            Household-local daily check-offs · Tap any day through today to toggle
          </p>
        </div>
        <BigButton onClick={() => setManageOpen(true)}>Manage Tracks</BigButton>
      </div>

      {/* Extended Family Streaks */}
      {!hub?.connected ? (
        <div className="mb-5 rounded-2xl border border-line/60 bg-paper-deep/30 px-4 py-3 text-sm font-semibold text-ink-soft">
          Connect to Family Hub in Settings → Extensions → Family Hub to opt in to extended family scripture streaks.
        </div>
      ) : sharedPending && !shared ? (
        <div className="mb-5 rounded-2xl border border-line/60 bg-paper-deep/35 p-4 text-sm font-semibold text-ink-faint">
          Loading extended family streaks…
        </div>
      ) : !shared?.optedIn ? (
        <div className="mb-5 rounded-2xl border border-line/60 bg-paper-deep/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-ink">Extended Family Streaks</h3>
              <p className="mt-0.5 text-sm font-semibold text-ink-soft">
                Pick one active track to share. Only your family name, current streak, and best streak are shared — track
                names stay private.
              </p>
            </div>
            {activeTracks.length > 0 && (
              <BigButton
                disabled={!optInTrackId || setSharedMut.isPending}
                onClick={() => setSharedMut.mutate({ trackId: optInTrackId })}
              >
                {setSharedMut.isPending ? 'Sharing…' : 'Share & Show Streaks'}
              </BigButton>
            )}
          </div>
          {activeTracks.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {activeTracks.map((track) => {
                const selected = optInTrackId === track.id
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => setOptInTrackId(track.id)}
                    className={`pressable flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-sm font-extrabold ${
                      selected ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft'
                    }`}
                  >
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: track.color }} />
                    {track.label}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="mt-2 text-sm font-semibold text-ink-faint">
              Enable a study track first to share your streak.
            </p>
          )}
        </div>
      ) : (
        <div className="mb-5 rounded-2xl border border-line/60 bg-paper-deep/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-ink">Extended Family Streaks</h3>
              {shared.offline && (
                <span className="rounded-full bg-paper-deep px-2.5 py-0.5 text-xs font-extrabold text-ink-soft">
                  Offline cache
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-ink-soft">
                Sharing: <span className="text-ink">{shared.sharedTrackLabel ?? 'Active track'}</span>
              </span>
              <button
                type="button"
                onClick={() => setShareDialogOpen(true)}
                className="pressable rounded-lg px-2.5 py-1 text-sm font-extrabold text-ember hover:bg-ember-soft/40"
              >
                Change
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {shared.entries.map((entry) => (
              <div
                key={entry.householdId}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                  entry.isSelf ? 'border-ember/30 bg-ember-soft/35' : 'border-line/60 bg-card/90'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <span className="truncate text-base font-extrabold text-ink">{entry.displayName}</span>
                  {entry.isSelf && (
                    <span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-xs font-extrabold text-ember">
                      You
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold tabular-nums ${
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

      {isPending && !scripture ? (
        <p className="text-base font-semibold text-ink-faint">Loading scripture tracks…</p>
      ) : !scripture || scripture.tracks.length === 0 ? (
        <p className="text-base font-semibold text-ink-faint">
          No active study tracks — tap &ldquo;Manage Tracks&rdquo; to enable one.
        </p>
      ) : (
        <div className={trackGridClass}>
          {scripture.tracks.map((track) => {
            const loggedSet = new Set(track.dates)
            const inkOnTrack = sdk.format.textOn(track.color)
            return (
              <div key={track.id} className="flex flex-col rounded-2xl border border-line/70 bg-paper-deep/35 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: track.color }} />
                    <span className="text-lg font-extrabold text-ink">{track.label}</span>
                    {track.isShared && (
                      <span className="rounded-full bg-ember-soft/40 px-2 py-0.5 text-xs font-extrabold text-ember">
                        Shared
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold">
                    <span className="rounded-full bg-card px-3 py-1 tabular-nums text-ink-soft">
                      {track.monthCount}/{scripture.daysInMonth}
                    </span>
                    <span
                      className="rounded-full px-3 py-1 tabular-nums"
                      style={{
                        backgroundColor: track.streak > 0 ? track.color : '#a89f8d',
                        color: track.streak > 0 ? inkOnTrack : '#ffffff'
                      }}
                    >
                      {track.streak}-day streak
                    </span>
                    <span className="rounded-full bg-card px-3 py-1 tabular-nums text-ink-soft">
                      Best {track.longestStreak}d
                    </span>
                  </div>
                </div>

                <div className="mt-3 rounded-2xl border border-line/60 bg-card/90 p-3.5 shadow-xs">
                  <div className="mb-2.5 grid grid-cols-7 gap-1.5 border-b border-line/60 pb-2 text-center">
                    {weekdayLabels.map((lbl, i) => (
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
                      const done = loggedSet.has(dateIso)
                      const isToday = dateIso === scripture.today
                      const isFuture = dateIso > scripture.today
                      return (
                        <button
                          key={dateIso}
                          type="button"
                          disabled={isFuture}
                          onClick={() => toggleMut.mutate({ trackId: track.id, date: dateIso })}
                          aria-label={`${track.label} ${dateIso}${done ? ' completed' : ''}`}
                          aria-pressed={done}
                          className={`pressable mx-auto flex h-10 w-10 items-center justify-center rounded-full text-sm font-extrabold transition-colors ${
                            isFuture
                              ? 'cursor-not-allowed border border-line/60 bg-paper-deep/20 text-ink-faint/40'
                              : done
                                ? 'shadow-sm'
                                : 'border-2 border-line bg-paper/40 text-ink-soft'
                          } ${isToday ? 'ring-2 ring-ember ring-offset-2 ring-offset-card' : ''}`}
                          style={!isFuture && done ? { backgroundColor: track.color, color: inkOnTrack } : undefined}
                        >
                          {day}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ManageTracksDialog open={manageOpen} onClose={() => setManageOpen(false)} />
      <ShareStreakDialog
        open={shareDialogOpen}
        onClose={() => setShareDialogOpen(false)}
        tracks={allTracks}
        currentTrackId={shared?.sharedTrackId ?? null}
      />
    </section>
  )
}

export function GoalsView() {
  const sdk = getSdk()
  const { BigButton, IconButton } = sdk.ui
  const { ChevronLeftIcon, ChevronRightIcon } = sdk.icons
  const thisMonth = currentMonth(sdk.format.ZONE)
  const [month, setMonth] = useState(thisMonth)
  const isCurrentMonth = month === thisMonth

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto px-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-2xl bg-paper-deep/70 p-1">
          <IconButton label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
            <ChevronLeftIcon />
          </IconButton>
          <span className="min-w-40 text-center font-display text-lg font-semibold">{formatMonthTitle(month)}</span>
          <IconButton label="Next month" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
            <ChevronRightIcon />
          </IconButton>
        </div>

        {!isCurrentMonth && (
          <BigButton variant="ghost" onClick={() => setMonth(thisMonth)}>
            This Month
          </BigButton>
        )}
      </div>

      <TempleSection month={month} isCurrentMonth={isCurrentMonth} />
      <ScriptureSection month={month} />
    </div>
  )
}
