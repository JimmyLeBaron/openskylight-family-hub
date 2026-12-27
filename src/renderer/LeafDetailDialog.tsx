import { useState } from 'react'
import { formatLongDate } from '../shared/format'
import { tagColorForLeaf, type GratitudeSeasonConfig } from '../shared/gratitudeSeasons'
import { SeasonalShapeBadge } from '../shared/GratitudeTreeSvg'
import type { GratitudeLeafDto } from '../shared/types'
import { getSdk, useHubMutation, useHubQuery } from './sdk'

export function LeafDetailDialog({
  leaf,
  season,
  canDelete,
  onClose
}: {
  leaf: GratitudeLeafDto | null
  season: GratitudeSeasonConfig
  canDelete: boolean
  onClose: () => void
}) {
  const sdk = getSdk()
  const { BigButton, Dialog, PinDialog } = sdk.ui
  const deleteMut = useHubMutation<{ id: string }>('gratitude:deleteLeaf')
  const { data: auth } = sdk.useAuthStatus()
  const [pinPrompt, setPinPrompt] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)

  const needsMedia = leaf !== null && leaf.kind !== 'text'
  const { data: media, isPending: mediaLoading, error: mediaErr } = useHubQuery<{ mimeType: string; dataUrl: string }>(
    'gratitude:getMedia',
    { leafId: leaf?.id ?? '' },
    { enabled: needsMedia && Boolean(leaf?.id) }
  )

  const performDelete = (): void => {
    if (!leaf) return
    deleteMut.mutate(
      { id: leaf.id },
      {
        onSuccess: () => {
          setPinPrompt(false)
          onClose()
        }
      }
    )
  }

  const requestDelete = (): void => {
    if (auth?.pinSet && !auth.unlocked) {
      setPinError(null)
      setPinPrompt(true)
      return
    }
    performDelete()
  }

  if (!leaf) return null

  const formattedDate = formatLongDate(leaf.createdAt, sdk.format.ZONE)
  const pal = tagColorForLeaf(season, leaf.id, 0)
  const authorLabel = leaf.authorName?.trim() || 'Family'

  return (
    <>
      <Dialog open onClose={onClose} size="lg">
        <div className="flex w-full flex-col gap-4">
          <div className="flex items-center gap-3">
            <SeasonalShapeBadge season={season} fill={pal.fill} border={pal.border} className="h-12 w-12 shrink-0" />
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-display text-2xl font-semibold text-ink">From {authorLabel}</h3>
              <p className="text-sm font-bold text-ink-faint">{formattedDate}</p>
            </div>
          </div>

          {leaf.kind === 'text' && (
            <div className="rounded-2xl bg-paper-deep/45 p-6">
              <p className="whitespace-pre-wrap font-display text-3xl leading-relaxed text-ink">{leaf.textBody}</p>
            </div>
          )}

          {leaf.kind === 'drawing' && (
            <div className="flex flex-col gap-3">
              <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-2xl border-2 border-line bg-[#FFFDF8]">
                {mediaLoading ? (
                  <p className="text-base font-bold text-ink-faint">Loading drawing…</p>
                ) : mediaErr || !media ? (
                  <p className="text-base font-bold text-ember-deep">Could not load drawing.</p>
                ) : (
                  <img
                    src={media.dataUrl}
                    alt={leaf.caption ?? 'Drawing'}
                    className="max-h-[420px] w-full object-contain"
                  />
                )}
              </div>
              {leaf.caption && (
                <p className="whitespace-pre-wrap text-center font-display text-xl font-semibold text-ink">
                  {leaf.caption}
                </p>
              )}
            </div>
          )}

          {leaf.kind === 'voice' && (
            <div className="flex flex-col gap-3 rounded-2xl bg-paper-deep/45 p-5">
              {mediaLoading ? (
                <p className="text-base font-bold text-ink-faint">Loading voice message…</p>
              ) : mediaErr || !media ? (
                <p className="text-base font-bold text-ember-deep">Could not load voice message.</p>
              ) : (
                <audio controls src={media.dataUrl} className="w-full" />
              )}
              {leaf.caption && (
                <p className="whitespace-pre-wrap font-display text-xl font-semibold text-ink">{leaf.caption}</p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {canDelete ? (
              <BigButton variant="danger" onClick={requestDelete} disabled={deleteMut.isPending}>
                Delete Note
              </BigButton>
            ) : (
              <span />
            )}
            <BigButton onClick={onClose}>Close</BigButton>
          </div>
        </div>
      </Dialog>

      <PinDialog
        open={pinPrompt}
        title="Enter parent PIN to delete"
        error={pinError}
        onClose={() => {
          setPinPrompt(false)
          setPinError(null)
        }}
        onUnlocked={performDelete}
        onSubmit={(pin) => {
          void sdk.verifyPin(pin).then((res) => {
            if (res.valid) {
              setPinError(null)
              performDelete()
            } else {
              setPinError('Wrong PIN — try again')
            }
          })
        }}
      />
    </>
  )
}
