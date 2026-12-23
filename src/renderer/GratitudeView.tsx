import { useMemo, useState } from 'react'
import { currentYear } from '../shared/dates'
import { formatShortDate } from '../shared/format'
import { tagColorForLeaf } from '../shared/gratitudeSeasons'
import type { GratitudeHouseholdDto, GratitudeLeafDto, GratitudePrivacyDto, GratitudeTreeDto } from '../shared/types'
import { getSdk, useHubQuery } from './sdk'
import {
  SeasonalShapeBadge,
  TreeIllustration,
  leafDisplayText,
  useCurrentGratitudeSeason
} from './TreeIllustration'
import { LeafComposerDialog } from './LeafComposerDialog'
import { LeafDetailDialog } from './LeafDetailDialog'

export function GratitudeView() {
  const sdk = getSdk()
  const { BigButton, IconButton, PinDialog, SegmentedControl } = sdk.ui
  const { ChevronLeftIcon, ChevronRightIcon, PlusIcon } = sdk.icons
  const thisYear = currentYear(sdk.format.ZONE)
  const season = useCurrentGratitudeSeason()
  const [year, setYear] = useState(thisYear)
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string>('local')
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree')

  const [composerOpen, setComposerOpen] = useState(false)
  const [selectedLeaf, setSelectedLeaf] = useState<GratitudeLeafDto | null>(null)
  const [pinPrompt, setPinPrompt] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)

  const { data: privacy } = useHubQuery<GratitudePrivacyDto>('gratitude:getPrivacy')
  const { data: auth } = sdk.useAuthStatus()
  const { data: households = [] } = useHubQuery<GratitudeHouseholdDto[]>('gratitude:listHouseholds', { year })
  const { data: tree, isPending } = useHubQuery<GratitudeTreeDto>('gratitude:getTree', {
    householdId: selectedHouseholdId,
    year
  })

  const isOwnTree = tree ? tree.isSelf : selectedHouseholdId === 'local'
  const leaves = tree?.leaves ?? []
  const reversedLeaves = useMemo(() => leaves.slice().reverse(), [leaves])

  const openAdd = (): void => {
    if (privacy?.pinGateAdd && auth?.pinSet && !auth.unlocked) {
      setPinError(null)
      setPinPrompt(true)
      return
    }
    setComposerOpen(true)
  }

  return (
    <div className="flex h-full flex-col gap-3 px-6 pb-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-2xl bg-paper-deep/70 p-1">
            <IconButton label="Previous year" onClick={() => setYear((y) => y - 1)}>
              <ChevronLeftIcon />
            </IconButton>
            <span className="min-w-28 text-center font-display text-lg font-semibold tabular-nums">{year} Tree</span>
            <IconButton label="Next year" onClick={() => setYear((y) => y + 1)}>
              <ChevronRightIcon />
            </IconButton>
          </div>

          {households.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-paper-deep/60 p-1">
              {households.map((hh) => {
                const active = hh.householdId === selectedHouseholdId
                return (
                  <button
                    key={hh.householdId}
                    type="button"
                    onClick={() => setSelectedHouseholdId(hh.householdId)}
                    className={`pressable min-h-11 rounded-xl px-3.5 text-sm font-extrabold transition-colors ${
                      active ? 'bg-card text-ink shadow-card' : 'text-ink-soft'
                    }`}
                  >
                    {hh.isSelf ? 'Our Tree' : hh.displayName}
                    <span className="ml-1.5 text-ink-faint tabular-nums">{hh.leafCount}</span>
                  </button>
                )
              })}
            </div>
          )}

          {!isOwnTree && (
            <span className="rounded-full bg-paper-deep px-3 py-1 text-sm font-extrabold text-ink-soft">
              Read-only
            </span>
          )}
          {tree?.offline && (
            <span className="rounded-full bg-paper-deep px-3 py-1 text-sm font-extrabold text-ink-soft">
              Offline cache
            </span>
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
          {isOwnTree && (
            <BigButton onClick={openAdd}>
              <span className="flex items-center gap-1.5">
                <PlusIcon size={20} /> Add Leaf
              </span>
            </BigButton>
          )}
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
          emptyHint={
            isOwnTree
              ? 'Tap "+ Add Leaf" to share something you are grateful for!'
              : `${tree?.displayName ?? 'This family'} hasn't added notes for ${year} yet.`
          }
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-card bg-card p-5 shadow-card">
          {reversedLeaves.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="text-base font-semibold text-ink-faint">No gratitude notes yet for {year}.</p>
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
                        {formatShortDate(leaf.createdAt, sdk.format.ZONE)}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}

      <LeafComposerDialog open={composerOpen} year={year} onClose={() => setComposerOpen(false)} />
      <LeafDetailDialog leaf={selectedLeaf} canDelete={isOwnTree} onClose={() => setSelectedLeaf(null)} />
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
