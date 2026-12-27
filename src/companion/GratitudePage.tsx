import { useEffect, useMemo, useRef, useState } from 'react'
import { currentMonthNumber } from '../shared/dates'
import { formatLongDate, formatShortDate } from '../shared/format'
import { computeGratitudeLayout } from '../shared/gratitudeLayout'
import { getCurrentPeriod, shiftPeriodKey } from '../shared/gratitudePeriods'
import { downloadBlob, printSvgPages, renderPrintableTreeSvg, svgToPngBlob } from '../shared/gratitudePrint'
import { getSeasonById, getSeasonForMonth, tagColorForLeaf, type GratitudeSeasonConfig } from '../shared/gratitudeSeasons'
import {
  ReadableSeasonalLeaf,
  SeasonalShapeBadge,
  SeasonalTreeScene,
  leafDisplayText
} from '../shared/GratitudeTreeSvg'
import {
  applyScreenPan,
  clampZoom,
  clientToSvg,
  svgToWorld,
  zoomAroundAnchor,
  type CameraState,
  type SvgSpace
} from '../shared/panZoom'
import {
  PERSON_COLORS,
  type GratitudeCreateInput,
  type GratitudeLeafDto,
  type GratitudePeriodDto,
  type GratitudeResetPeriod,
  type GratitudeSettingsDto,
  type GratitudeTreeDto,
  type GratitudeYearBookletDto
} from '../shared/types'
import { getCompanionSdk, useCompMutation, useCompQuery } from './sdk'
import { Card, EmptyNote, GhostButton, PrimaryButton } from './ui'

export function GratitudePage() {
  const sdk = getCompanionSdk()
  const { data: hostSettings } = sdk.useSettings()
  const tz = hostSettings?.timezone

  const { data: settings } = useCompQuery<GratitudeSettingsDto>('gratitude:getSettings')
  const resetPeriod: GratitudeResetPeriod = settings?.resetPeriod ?? 'season'
  const currentPeriod = useMemo(() => getCurrentPeriod(resetPeriod, tz), [resetPeriod, tz])

  const initialLink = useMemo(() => {
    const params = new URLSearchParams(window.location.search)
    return {
      openPrint: params.get('print') === '1',
      printMode: (params.get('printMode') === 'year' ? 'year' : 'period') as 'period' | 'year',
      period: params.get('period')?.trim() || null,
      year: Number(params.get('year')) || null
    }
  }, [])

  const [periodKey, setPeriodKey] = useState<string | null>(initialLink.period)
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree')
  const [selectedLeaf, setSelectedLeaf] = useState<GratitudeLeafDto | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(initialLink.openPrint)
  const [printInitMode, setPrintInitMode] = useState<'period' | 'year'>(initialLink.printMode)
  const [printInitYear, setPrintInitYear] = useState<number | null>(initialLink.year)

  useEffect(() => {
    if (!initialLink.openPrint) return
    const url = new URL(window.location.href)
    url.searchParams.delete('print')
    url.searchParams.delete('printMode')
    url.searchParams.delete('period')
    url.searchParams.delete('year')
    history.replaceState(null, '', `${url.pathname}${url.search}`)
  }, [initialLink.openPrint])

  const queryPayload = periodKey ? { periodKey } : {}
  const { data: tree, isPending } = useCompQuery<GratitudeTreeDto>('gratitude:getTree', queryPayload)
  const activePeriod = tree?.period ?? currentPeriod
  const fallbackSeason = useMemo(() => getSeasonForMonth(currentMonthNumber(tz)), [tz])
  const season = tree ? getSeasonById(activePeriod.seasonId) : fallbackSeason
  const leaves = tree?.leaves ?? []

  const layout = useMemo(() => computeGratitudeLayout(leaves, season), [leaves, season])
  const svgSpace = useMemo<SvgSpace>(
    () => ({
      viewW: 1000,
      viewH: 540,
      worldCx: 500,
      worldCy: 295,
      minZoom: 0.75,
      maxZoom: Math.min(6, Math.max(2.8, 2.2 / Math.max(0.2, layout.nodeScale)))
    }),
    [layout.nodeScale]
  )

  const defaultCam: CameraState = useMemo(
    () => (season.isPine ? { zoom: 0.94, panX: 0, panY: 8 } : { zoom: 1.15, panX: 0, panY: 42 }),
    [season.isPine]
  )
  const [cam, setCam] = useState<CameraState>(defaultCam)

  useEffect(() => {
    setCam(defaultCam)
  }, [defaultCam])

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null)
  const pinchRef = useRef<{ dist: number; zoom: number; anchorWorld: { x: number; y: number } } | null>(null)
  const suppressRef = useRef(false)

  const stepPeriod = (delta: -1 | 1): void => {
    const next = shiftPeriodKey(activePeriod.key, delta, resetPeriod, tz)
    setPeriodKey(next === currentPeriod.key ? null : next)
  }

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {resetPeriod === 'never' ? (
          <div className="rounded-xl bg-paper-deep px-3 py-2">
            <span className="font-display text-base font-semibold">{activePeriod.label}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 rounded-xl bg-paper-deep p-1">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => stepPeriod(-1)}
              className="pressable rounded-lg px-2.5 py-1.5 text-sm font-extrabold text-ink-soft"
            >
              ←
            </button>
            <span className="min-w-28 px-1 text-center font-display text-base font-semibold tabular-nums">
              {activePeriod.label}
            </span>
            <button
              type="button"
              aria-label="Next period"
              disabled={activePeriod.isCurrent}
              onClick={() => stepPeriod(1)}
              className="pressable rounded-lg px-2.5 py-1.5 text-sm font-extrabold text-ink-soft disabled:opacity-30"
            >
              →
            </button>
          </div>
        )}

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-paper-deep p-1">
            {(['tree', 'list'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`pressable rounded-lg px-3 py-1.5 text-xs font-extrabold capitalize ${
                  viewMode === m ? 'bg-card text-ink shadow-sm' : 'text-ink-soft'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <GhostButton
            onClick={() => {
              setPrintInitMode('period')
              setPrintInitYear(activePeriod.year)
              setPrintOpen(true)
            }}
          >
            Print
          </GhostButton>
          <PrimaryButton onClick={() => setComposerOpen(true)}>+ Leaf</PrimaryButton>
        </div>
      </div>

      {isPending && !tree ? (
        <Card>
          <EmptyNote>Loading…</EmptyNote>
        </Card>
      ) : viewMode === 'tree' ? (
        <Card className="p-2.5">
          <div
            className="relative aspect-[4/3.6] w-full overflow-hidden rounded-xl"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
              if (pointersRef.current.size === 1) {
                dragRef.current = { x: e.clientX, y: e.clientY, panX: cam.panX, panY: cam.panY, moved: false }
                pinchRef.current = null
              } else if (pointersRef.current.size === 2) {
                const [a, b] = Array.from(pointersRef.current.values())
                const rect = e.currentTarget.getBoundingClientRect()
                const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, svgSpace)
                pinchRef.current = {
                  dist: Math.hypot(a!.x - b!.x, a!.y - b!.y),
                  zoom: cam.zoom,
                  anchorWorld: svgToWorld(midSvg.x, midSvg.y, cam, svgSpace)
                }
                dragRef.current = null
                suppressRef.current = true
              }
            }}
            onPointerMove={(e) => {
              if (!pointersRef.current.has(e.pointerId)) return
              pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
              const rect = e.currentTarget.getBoundingClientRect()

              if (pointersRef.current.size >= 2 && pinchRef.current) {
                const [a, b] = Array.from(pointersRef.current.values())
                const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
                if (pinchRef.current.dist > 10) {
                  const midSvg = clientToSvg((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, rect, svgSpace)
                  const nextZoom = pinchRef.current.zoom * (dist / pinchRef.current.dist)
                  setCam(zoomAroundAnchor(pinchRef.current.anchorWorld, midSvg, nextZoom, svgSpace))
                }
                suppressRef.current = true
                return
              }

              if (!dragRef.current) return
              const dx = e.clientX - dragRef.current.x
              const dy = e.clientY - dragRef.current.y
              if (Math.hypot(dx, dy) > 6) {
                dragRef.current.moved = true
                suppressRef.current = true
              }
              if (dragRef.current.moved) {
                const { panX, panY } = applyScreenPan(dragRef.current, dx, dy, cam.zoom, rect, svgSpace)
                setCam((prev) => ({ ...prev, panX, panY }))
              }
            }}
            onPointerUp={(e) => {
              pointersRef.current.delete(e.pointerId)
              if (pointersRef.current.size < 2) {
                pinchRef.current = null
                if (pointersRef.current.size === 1) {
                  const [rem] = Array.from(pointersRef.current.values())
                  dragRef.current = { x: rem!.x, y: rem!.y, panX: cam.panX, panY: cam.panY, moved: true }
                }
              }
              if (pointersRef.current.size === 0) {
                dragRef.current = null
                window.setTimeout(() => {
                  suppressRef.current = false
                }, 40)
              }
            }}
            onPointerCancel={(e) => {
              pointersRef.current.delete(e.pointerId)
              if (pointersRef.current.size < 2) pinchRef.current = null
              if (pointersRef.current.size === 0) dragRef.current = null
            }}
          >
            <svg viewBox="0 0 1000 540" preserveAspectRatio="xMidYMid meet" className="h-full w-full select-none">
              <g transform={`translate(${500 + cam.panX}, ${270 + cam.panY}) scale(${cam.zoom}) translate(-500, -295)`}>
                <SeasonalTreeScene season={season} uid="comp" />
                {layout.items.map((item) => (
                  <ReadableSeasonalLeaf
                    key={item.leaf.id}
                    text={leafDisplayText(item.leaf)}
                    authorName={item.leaf.authorName}
                    x={item.x}
                    y={item.y}
                    rot={item.rot}
                    nodeScale={layout.nodeScale}
                    season={season}
                    fill={item.fill}
                    border={item.border}
                    onClick={() => {
                      if (suppressRef.current) return
                      setSelectedLeaf(item.leaf)
                    }}
                  />
                ))}
              </g>
            </svg>

            {leaves.length === 0 && (
              <div className="pointer-events-none absolute inset-x-0 top-[36%] text-center">
                <span className="rounded-xl bg-card/90 px-4 py-2 text-sm font-bold text-ink-soft shadow-sm">
                  No notes yet for {activePeriod.label}
                </span>
              </div>
            )}

            <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-full border border-line bg-card/95 px-1.5 py-1 shadow-sm">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() =>
                  setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom - 0.25).toFixed(2), svgSpace) }))
                }
                className="pressable flex h-7 w-7 items-center justify-center rounded-full bg-paper-deep text-sm font-extrabold"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() =>
                  setCam((prev) => ({ ...prev, zoom: clampZoom(+(prev.zoom + 0.25).toFixed(2), svgSpace) }))
                }
                className="pressable flex h-7 w-7 items-center justify-center rounded-full bg-paper-deep text-sm font-extrabold"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => setCam(defaultCam)}
                className="pressable rounded-full bg-paper-deep px-2 py-1 text-[11px] font-extrabold text-ink-soft"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-xs font-bold text-ink-faint">
            <span>
              {season.label} · {season.shapeLabel}
            </span>
            <span className="tabular-nums">
              {leaves.length} {leaves.length === 1 ? 'note' : 'notes'}
            </span>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {leaves.length === 0 ? (
            <Card>
              <EmptyNote>No notes yet for {activePeriod.label}.</EmptyNote>
            </Card>
          ) : (
            leaves
              .slice()
              .reverse()
              .map((leaf, idx) => {
                const pal = tagColorForLeaf(season, leaf.id, idx)
                return (
                  <button
                    key={leaf.id}
                    type="button"
                    onClick={() => setSelectedLeaf(leaf)}
                    className="pressable flex items-center gap-3 rounded-card bg-card p-3.5 text-left shadow-card"
                  >
                    <SeasonalShapeBadge season={season} fill={pal.fill} border={pal.border} className="h-9 w-9 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-base font-bold text-ink">{leafDisplayText(leaf)}</p>
                      <span className="text-xs font-bold text-ink-faint">
                        {leaf.authorName} · {formatShortDate(leaf.createdAt, tz)}
                      </span>
                    </div>
                  </button>
                )
              })
          )}
        </div>
      )}

      {selectedLeaf && (
        <MobileLeafModal
          leaf={selectedLeaf}
          season={season}
          tz={tz}
          onClose={() => setSelectedLeaf(null)}
        />
      )}

      {composerOpen && (
        <MobileComposerModal period={activePeriod} onClose={() => setComposerOpen(false)} />
      )}

      {printOpen && (
        <CompanionPrintModal
          currentTree={tree}
          initialMode={printInitMode}
          initialYear={printInitYear ?? activePeriod.year}
          onClose={() => setPrintOpen(false)}
        />
      )}
    </div>
  )
}

function MobileLeafModal({
  leaf,
  season,
  tz,
  onClose
}: {
  leaf: GratitudeLeafDto
  season: GratitudeSeasonConfig
  tz?: string
  onClose: () => void
}) {
  const deleteMut = useCompMutation<{ id: string }>('gratitude:deleteLeaf')
  const { data: media, isPending } = useCompQuery<{ mimeType: string; dataUrl: string }>(
    'gratitude:getMedia',
    { leafId: leaf.id },
    { enabled: leaf.kind !== 'text' }
  )
  const pal = tagColorForLeaf(season, leaf.id, 0)

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onClose}>
      <div
        className="flex w-full max-w-md flex-col gap-3 rounded-card bg-card p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <SeasonalShapeBadge season={season} fill={pal.fill} border={pal.border} className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-xl font-semibold">From {leaf.authorName || 'Family'}</h3>
            <p className="text-xs font-bold text-ink-faint">{formatLongDate(leaf.createdAt, tz)}</p>
          </div>
        </div>

        {leaf.kind === 'text' && (
          <p className="whitespace-pre-wrap rounded-xl bg-paper-deep/50 p-4 font-display text-xl text-ink">
            {leaf.textBody}
          </p>
        )}

        {leaf.kind === 'drawing' && (
          <div className="flex flex-col gap-2">
            <div className="flex min-h-40 items-center justify-center overflow-hidden rounded-xl border border-line bg-[#FFFDF8]">
              {isPending || !media ? (
                <p className="text-sm font-bold text-ink-faint">Loading drawing…</p>
              ) : (
                <img src={media.dataUrl} alt={leaf.caption ?? 'Drawing'} className="max-h-64 w-full object-contain" />
              )}
            </div>
            {leaf.caption && (
              <p className="whitespace-pre-wrap text-center font-display text-base font-semibold">{leaf.caption}</p>
            )}
          </div>
        )}

        {leaf.kind === 'voice' && (
          <div className="flex flex-col gap-2 rounded-xl bg-paper-deep/50 p-4">
            {isPending || !media ? (
              <p className="text-sm font-bold text-ink-faint">Loading voice message…</p>
            ) : (
              <audio controls src={media.dataUrl} className="w-full" />
            )}
            {leaf.caption && <p className="whitespace-pre-wrap font-display text-base font-semibold">{leaf.caption}</p>}
          </div>
        )}

        <div className="flex justify-between gap-2 pt-1">
          <GhostButton onClick={() => deleteMut.mutate({ id: leaf.id }, { onSuccess: onClose })}>Delete</GhostButton>
          <PrimaryButton onClick={onClose}>Close</PrimaryButton>
        </div>
      </div>
    </div>
  )
}

function MobileComposerModal({ period, onClose }: { period: GratitudePeriodDto; onClose: () => void }) {
  const { data: people = [] } = getCompanionSdk().usePeople()
  const createMut = useCompMutation<GratitudeCreateInput>('gratitude:createLeaf')
  const [authorChoice, setAuthorChoice] = useState<string | null>(null)
  const [guestName, setGuestName] = useState('')
  const [textBody, setTextBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (authorChoice === null) {
      setAuthorChoice(people.length > 0 ? people[0]!.id : 'family')
    }
  }, [people, authorChoice])

  const resolveAuthor = (): { memberId: string | null; name: string; color: string } | null => {
    if (authorChoice === 'family') return { memberId: null, name: 'Family', color: '#46A758' }
    if (authorChoice === 'guest') {
      const name = guestName.trim()
      return name ? { memberId: null, name, color: PERSON_COLORS[2] } : null
    }
    const person = people.find((p) => p.id === authorChoice)
    if (person) return { memberId: person.id, name: person.name, color: person.color }
    if (people.length === 0) return { memberId: null, name: 'Family', color: '#46A758' }
    return null
  }

  const save = (): void => {
    setError(null)
    const author = resolveAuthor()
    if (!author) {
      setError('Pick a family member or enter a guest name.')
      return
    }
    const trimmed = textBody.trim()
    if (!trimmed) {
      setError('Write something you are grateful for.')
      return
    }
    createMut.mutate(
      {
        periodKey: period.key,
        authorMemberId: author.memberId,
        authorName: author.name,
        authorColor: author.color,
        kind: 'text',
        textBody: trimmed
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) }
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-card bg-card p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-xl font-semibold">Add to {period.label}</h3>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-extrabold uppercase tracking-wide text-ink-faint">Who is sharing?</span>
          <div className="flex flex-wrap gap-1.5">
            {people.map((person) => {
              const active = authorChoice === person.id
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => setAuthorChoice(person.id)}
                  className={`pressable min-h-9 rounded-full border-2 px-3 py-1 text-xs font-extrabold ${
                    active ? 'border-ink bg-ink text-card' : 'border-line bg-paper text-ink-soft'
                  }`}
                >
                  {person.name}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setAuthorChoice('family')}
              className={`pressable min-h-9 rounded-full border-2 px-3 py-1 text-xs font-extrabold ${
                authorChoice === 'family' ? 'border-ink bg-ink text-card' : 'border-line bg-paper text-ink-soft'
              }`}
            >
              Family
            </button>
            <button
              type="button"
              onClick={() => setAuthorChoice('guest')}
              className={`pressable min-h-9 rounded-full border-2 px-3 py-1 text-xs font-extrabold ${
                authorChoice === 'guest' ? 'border-ink bg-ink text-card' : 'border-line bg-paper text-ink-soft'
              }`}
            >
              Guest
            </button>
          </div>
          {authorChoice === 'guest' && (
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Guest name…"
              className="mt-1 min-h-10 w-full rounded-xl border border-line bg-paper px-3 text-sm font-semibold outline-none placeholder:text-ink-faint focus:border-ember"
            />
          )}
        </div>

        <textarea
          rows={4}
          value={textBody}
          onChange={(e) => setTextBody(e.target.value)}
          placeholder="What are you grateful for?"
          autoFocus
          className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2.5 text-base font-semibold outline-none placeholder:text-ink-faint focus:border-ember"
        />
        {error && <p className="text-sm font-bold text-ember-deep">{error}</p>}
        <div className="flex gap-2">
          <GhostButton className="flex-1" onClick={onClose}>
            Cancel
          </GhostButton>
          <PrimaryButton className="flex-1" onClick={save} disabled={createMut.isPending}>
            {createMut.isPending ? 'Saving…' : 'Add to Tree'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  )
}

function CompanionPrintModal({
  currentTree,
  initialMode,
  initialYear,
  onClose
}: {
  currentTree: GratitudeTreeDto | undefined
  initialMode: 'period' | 'year'
  initialYear: number
  onClose: () => void
}) {
  const [mode, setMode] = useState<'period' | 'year'>(initialMode)
  const [year, setYear] = useState(initialYear)
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: booklet, isPending: bookletPending } = useCompQuery<GratitudeYearBookletDto>(
    'gratitude:getYearBooklet',
    { year },
    { enabled: mode === 'year' }
  )

  useEffect(() => {
    if (!booklet) return
    const nonEmpty = booklet.periods.filter((p) => p.leaves.length > 0).map((p) => p.period.key)
    setSelectedKeys(new Set(nonEmpty))
  }, [booklet?.year, booklet?.resetPeriod, booklet?.periods.length])

  const singleSvg = useMemo(
    () => (currentTree ? renderPrintableTreeSvg({ tree: currentTree }) : null),
    [currentTree]
  )

  const bookletSvgs = useMemo(() => {
    if (!booklet) return []
    return booklet.periods.map((t) => ({
      key: t.period.key,
      label: t.period.label,
      count: t.leaves.length,
      svg: renderPrintableTreeSvg({ tree: t })
    }))
  }, [booklet])

  const toggleKey = (key: string): void => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleDownloadPng = async (svg: string, fileSlug: string): Promise<void> => {
    setError(null)
    setBusy(true)
    try {
      const blob = await svgToPngBlob(svg, 2400, 1855)
      downloadBlob(blob, `gratitude-tree-${fileSlug}.png`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export PNG')
    } finally {
      setBusy(false)
    }
  }

  const handlePrint = (): void => {
    setError(null)
    if (mode === 'period') {
      if (!singleSvg) return
      printSvgPages([singleSvg])
      return
    }
    const pages = bookletSvgs.filter((p) => selectedKeys.has(p.key)).map((p) => p.svg)
    if (pages.length === 0) {
      setError('Select at least one tree page to print.')
      return
    }
    printSvgPages(pages)
  }

  const selectedCount = mode === 'period' ? (singleSvg ? 1 : 0) : bookletSvgs.filter((p) => selectedKeys.has(p.key)).length

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={onClose}>
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col gap-3.5 overflow-hidden rounded-card bg-card p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xl font-semibold">Print / Export Tree</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="pressable flex h-9 w-9 items-center justify-center rounded-full bg-paper-deep text-sm font-extrabold text-ink-soft"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-xl bg-paper-deep p-1">
            <button
              type="button"
              onClick={() => setMode('period')}
              className={`pressable rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                mode === 'period' ? 'bg-card text-ink shadow-sm' : 'text-ink-soft'
              }`}
            >
              This Tree
            </button>
            <button
              type="button"
              onClick={() => setMode('year')}
              className={`pressable rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                mode === 'year' ? 'bg-card text-ink shadow-sm' : 'text-ink-soft'
              }`}
            >
              Full Year Booklet
            </button>
          </div>

          {mode === 'year' && (
            <div className="flex items-center gap-1 rounded-xl bg-paper-deep p-1">
              <button
                type="button"
                aria-label="Previous year"
                onClick={() => setYear((y) => y - 1)}
                className="pressable rounded-lg px-2 py-1 text-xs font-extrabold text-ink-soft"
              >
                ←
              </button>
              <span className="min-w-12 text-center text-sm font-extrabold tabular-nums">{year}</span>
              <button
                type="button"
                aria-label="Next year"
                onClick={() => setYear((y) => y + 1)}
                className="pressable rounded-lg px-2 py-1 text-xs font-extrabold text-ink-soft"
              >
                →
              </button>
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
          {mode === 'period' ? (
            singleSvg && currentTree ? (
              <div className="flex flex-col gap-3">
                <div
                  className="aspect-[11/8.5] w-full overflow-hidden rounded-xl border border-line bg-[#FFFDF8] shadow-sm osl-print-preview"
                  dangerouslySetInnerHTML={{ __html: singleSvg }}
                />
                <GhostButton
                  disabled={busy}
                  onClick={() => void handleDownloadPng(singleSvg, currentTree.period.key)}
                >
                  {busy ? 'Rendering PNG…' : 'Download High-Res PNG'}
                </GhostButton>
              </div>
            ) : (
              <EmptyNote>Loading tree preview…</EmptyNote>
            )
          ) : bookletPending ? (
            <EmptyNote>Loading {year} booklet…</EmptyNote>
          ) : bookletSvgs.length === 0 ? (
            <EmptyNote>No periods found for {year}.</EmptyNote>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                {bookletSvgs.map((p) => {
                  const checked = selectedKeys.has(p.key)
                  return (
                    <button
                      key={p.key}
                      type="button"
                      onClick={() => toggleKey(p.key)}
                      className={`pressable rounded-full border-2 px-3 py-1 text-xs font-extrabold ${
                        checked ? 'border-ink bg-ink text-card' : 'border-line bg-paper text-ink-soft'
                      }`}
                    >
                      {p.label} · {p.count}
                    </button>
                  )
                })}
              </div>

              {bookletSvgs.filter((p) => selectedKeys.has(p.key)).length === 0 ? (
                <EmptyNote>Select one or more periods above to include in your booklet.</EmptyNote>
              ) : (
                <div className="flex flex-col gap-3">
                  {bookletSvgs
                    .filter((p) => selectedKeys.has(p.key))
                    .map((p) => (
                      <div key={p.key} className="flex flex-col gap-1.5 rounded-xl bg-paper-deep/45 p-2.5">
                        <div className="flex items-center justify-between gap-2 px-1">
                          <span className="text-xs font-extrabold text-ink">
                            {p.label} · {p.count} {p.count === 1 ? 'note' : 'notes'}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDownloadPng(p.svg, p.key)}
                            className="pressable rounded-lg bg-card px-2.5 py-1 text-[11px] font-extrabold text-ink-soft shadow-xs disabled:opacity-40"
                          >
                            Save PNG
                          </button>
                        </div>
                        <div
                          className="aspect-[11/8.5] w-full overflow-hidden rounded-lg border border-line bg-[#FFFDF8] osl-print-preview"
                          dangerouslySetInnerHTML={{ __html: p.svg }}
                        />
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {error && <p className="text-sm font-bold text-ember-deep">{error}</p>}

        <div className="flex gap-2 border-t border-line/70 pt-2">
          <GhostButton className="flex-1" onClick={onClose}>
            Close
          </GhostButton>
          <PrimaryButton className="flex-1" disabled={selectedCount === 0 || busy} onClick={handlePrint}>
            {mode === 'year'
              ? `Print / Save PDF (${selectedCount} ${selectedCount === 1 ? 'page' : 'pages'})`
              : 'Print / Save PDF'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  )
}
