import { useEffect, useMemo, useState } from 'react'
import { formatShortDate } from '../shared/format'
import { getCurrentPeriod, shiftPeriodKey } from '../shared/gratitudePeriods'
import { getSeasonById, tagColorForLeaf } from '../shared/gratitudeSeasons'
import { SeasonalShapeBadge, leafDisplayText } from '../shared/GratitudeTreeSvg'
import type {
  GratitudeLeafDto,
  GratitudePrintLinkDto,
  GratitudeResetPeriod,
  GratitudeSettingsDto,
  GratitudeTreeDto
} from '../shared/types'
import { getSdk, useHubQuery } from './sdk'
import { TreeIllustration } from './TreeIllustration'
import { LeafComposerDialog } from './LeafComposerDialog'
import { LeafDetailDialog } from './LeafDetailDialog'

export function GratitudeView() {
  const sdk = getSdk()
  const { BigButton, Dialog, IconButton, PinDialog, SegmentedControl } = sdk.ui
  const { ChevronLeftIcon, ChevronRightIcon, PlusIcon } = sdk.icons
  const tz = sdk.format.ZONE

  const { data: settings } = useHubQuery<GratitudeSettingsDto>('gratitude:getSettings')
  const resetPeriod: GratitudeResetPeriod = settings?.resetPeriod ?? 'season'
  const currentPeriod = useMemo(() => getCurrentPeriod(resetPeriod, tz), [resetPeriod, tz])

  const [periodKey, setPeriodKey] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree')
  const [composerOpen, setComposerOpen] = useState(false)
  const [selectedLeaf, setSelectedLeaf] = useState<GratitudeLeafDto | null>(null)
  const [pinPrompt, setPinPrompt] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printMode, setPrintMode] = useState<'period' | 'year'>('period')

  // Reset viewed period key cleanly whenever the reset period setting changes
  useEffect(() => {
    setPeriodKey(null)
  }, [resetPeriod])

  const queryPayload = periodKey ? { periodKey } : {}
  const { data: tree, isPending } = useHubQuery<GratitudeTreeDto>('gratitude:getTree', queryPayload)

  const activePeriod = tree?.period ?? currentPeriod
  const season = useMemo(() => getSeasonById(activePeriod.seasonId), [activePeriod.seasonId])
  const leaves = tree?.leaves ?? []
  const reversedLeaves = useMemo(() => leaves.slice().reverse(), [leaves])

  const { data: auth } = sdk.useAuthStatus()
  const { data: printLink, isPending: printLoading } = useHubQuery<GratitudePrintLinkDto>(
    'gratitude:getPrintLink',
    { periodKey: activePeriod.key, year: activePeriod.year, mode: printMode },
    { enabled: printOpen, staleTime: 10_000 }
  )

  const openAdd = (): void => {
    if (settings?.pinGateAdd && auth?.pinSet && !auth.unlocked) {
      setPinError(null)
      setPinPrompt(true)
      return
    }
    setComposerOpen(true)
  }

  const stepPeriod = (delta: -1 | 1): void => {
    const next = shiftPeriodKey(activePeriod.key, delta, resetPeriod, tz)
    setPeriodKey(next === currentPeriod.key ? null : next)
  }

  return (
    <div className="flex h-full flex-col gap-3 px-6 pb-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {resetPeriod === 'never' ? (
            <div className="flex items-center rounded-2xl bg-paper-deep/70 px-4 py-2">
              <span className="font-display text-lg font-semibold text-ink">{activePeriod.label}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 rounded-2xl bg-paper-deep/70 p-1">
              <IconButton label="Previous period" onClick={() => stepPeriod(-1)}>
                <ChevronLeftIcon />
              </IconButton>
              <span className="min-w-40 px-2 text-center font-display text-lg font-semibold tabular-nums">
                {activePeriod.label}
              </span>
              <button
                type="button"
                aria-label="Next period"
                disabled={activePeriod.isCurrent}
                onClick={() => stepPeriod(1)}
                className="pressable flex h-11 w-11 items-center justify-center rounded-xl text-ink disabled:opacity-30"
              >
                <ChevronRightIcon />
              </button>
            </div>
          )}

          {resetPeriod !== 'never' && !activePeriod.isCurrent && (
            <button
              type="button"
              onClick={() => setPeriodKey(null)}
              className="pressable min-h-11 rounded-full bg-paper-deep/70 px-3.5 text-sm font-extrabold text-ink-soft"
            >
              Current
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <SegmentedControl
            value={viewMode}
            onChange={(v) => setViewMode(v as 'tree' | 'list')}
            options={[
              { value: 'tree', label: 'Tree' },
              { value: 'list', label: 'List' }
            ]}
          />
          <BigButton
            variant="ghost"
            onClick={() => {
              setPrintMode('period')
              setPrintOpen(true)
            }}
          >
            Print / Export
          </BigButton>
          <BigButton onClick={openAdd}>
            <span className="flex items-center gap-1.5">
              <PlusIcon size={20} /> Add Leaf
            </span>
          </BigButton>
        </div>
      </div>

      {isPending && !tree ? (
        <div className="flex flex-1 items-center justify-center rounded-card bg-card shadow-card">
          <p className="text-lg font-bold text-ink-faint">Loading Gratitude Tree…</p>
        </div>
      ) : viewMode === 'tree' ? (
        <TreeIllustration
          leaves={leaves}
          season={season}
          onSelectLeaf={setSelectedLeaf}
          emptyHint={`Tap "+ Add Leaf" to share something you are grateful for in ${activePeriod.label}!`}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-card bg-card p-5 shadow-card">
          {reversedLeaves.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="text-base font-semibold text-ink-faint">
                No gratitude notes yet for {activePeriod.label}.
              </p>
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 content-start grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {reversedLeaves.map((leaf, idx) => {
                const pal = tagColorForLeaf(season, leaf.id, idx)
                return (
                  <button
                    key={leaf.id}
                    type="button"
                    onClick={() => setSelectedLeaf(leaf)}
                    className="pressable flex items-start gap-3 rounded-2xl bg-paper-deep/40 p-4 text-left"
                  >
                    <SeasonalShapeBadge
                      season={season}
                      fill={pal.fill}
                      border={pal.border}
                      className="mt-0.5 h-10 w-10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-3 text-lg font-bold leading-snug text-ink">{leafDisplayText(leaf)}</p>
                      <div className="mt-1.5 text-xs font-bold text-ink-faint">
                        {leaf.authorName} · {formatShortDate(leaf.createdAt, tz)}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      <LeafComposerDialog open={composerOpen} period={activePeriod} onClose={() => setComposerOpen(false)} />
      <LeafDetailDialog
        leaf={selectedLeaf}
        season={season}
        canDelete
        onClose={() => setSelectedLeaf(null)}
      />

      <Dialog open={printOpen} onClose={() => setPrintOpen(false)} title="Print / Export Gratitude Tree" size="md">
        <div className="flex w-full flex-col items-center gap-4">
          <SegmentedControl
            value={printMode}
            onChange={(v) => setPrintMode(v as 'period' | 'year')}
            options={[
              { value: 'period', label: `This Tree (${activePeriod.shortLabel})` },
              { value: 'year', label: `Full Year (${activePeriod.year})` }
            ]}
          />

          {printLoading ? (
            <p className="py-6 text-base font-bold text-ink-faint">Generating QR code…</p>
          ) : !printLink?.enabled ? (
            <div className="w-full rounded-2xl bg-paper-deep/50 p-4 text-center">
              <p className="text-base font-extrabold text-ink">Phone Companion is turned off</p>
              <p className="mt-1 text-sm font-semibold text-ink-soft">
                Enable it under Settings → General → Companion app to scan a QR code and print or save PDF/PNG from
                your phone or computer.
              </p>
            </div>
          ) : !printLink.url || !printLink.qrSvg ? (
            <div className="w-full rounded-2xl bg-paper-deep/50 p-4 text-center">
              <p className="text-base font-extrabold text-ink">No local Wi-Fi address found</p>
              <p className="mt-1 text-sm font-semibold text-ink-soft">
                Connect this kiosk to your home network and try again.
              </p>
            </div>
          ) : (
            <>
              <div
                className="h-60 w-60 overflow-hidden rounded-2xl border border-line bg-white p-2 osl-qr-box"
                dangerouslySetInnerHTML={{ __html: printLink.qrSvg }}
              />
              <p className="max-w-sm text-center text-sm font-semibold text-ink-soft">
                Scan with your phone or tablet on the same Wi-Fi to open{' '}
                <span className="font-extrabold text-ink">
                  {printMode === 'year' ? `the ${activePeriod.year} booklet` : activePeriod.label}
                </span>{' '}
                ready to print, save as PDF, or download as a crisp PNG.
              </p>
              <p className="max-w-sm break-all text-center text-xs font-semibold text-ink-faint">{printLink.url}</p>
            </>
          )}

          <BigButton className="w-full" onClick={() => setPrintOpen(false)}>
            Done
          </BigButton>
        </div>
      </Dialog>

      <PinDialog
        open={pinPrompt}
        title="Enter parent PIN to add a note"
        error={pinError}
        onClose={() => {
          setPinPrompt(false)
          setPinError(null)
        }}
        onUnlocked={() => {
          setPinPrompt(false)
          setComposerOpen(true)
        }}
        onSubmit={(pin) => {
          void sdk.verifyPin(pin).then((res) => {
            if (res.valid) {
              setPinError(null)
              setPinPrompt(false)
              setComposerOpen(true)
            } else {
              setPinError('Wrong PIN — try again')
            }
          })
        }}
      />
    </div>
  )
}
