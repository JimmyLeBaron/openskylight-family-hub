import { useMemo, useState } from 'react'
import { formatRelativeTime, formatShortDate } from '../shared/format'
import type { BargainFeedDto, BargainPhotoDto, BargainPostDto, FamilyHubStatusDto } from '../shared/types'
import { getSdk, useHubMutation, useHubQuery } from './sdk'
import { BargainComposerDialog } from './BargainComposerDialog'

type StatusFilter = 'active' | 'everyday' | 'expired'

function DealPhotoThumb({
  post,
  onOpen
}: {
  post: BargainPostDto
  onOpen: (url: string, alt: string) => void
}) {
  const { data: photo, isPending } = useHubQuery<BargainPhotoDto>(
    'bargains:getPhoto',
    { postId: post.id },
    { enabled: post.hasPhoto }
  )
  if (!post.hasPhoto) return null
  const label = post.itemName ?? post.store ?? 'Deal photo'
  return (
    <button
      type="button"
      onClick={() => photo && onOpen(photo.dataUrl, label)}
      className="pressable h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-line bg-paper-deep/50"
      aria-label={`View photo for ${label}`}
    >
      {isPending || !photo ? (
        <div className="flex h-full w-full items-center justify-center text-xs font-bold text-ink-faint">Photo…</div>
      ) : (
        <img src={photo.dataUrl} alt={label} className="h-full w-full object-cover" />
      )}
    </button>
  )
}

export function BargainsView() {
  const sdk = getSdk()
  const { BigButton, Dialog, OskInput } = sdk.ui
  const { PlusIcon } = sdk.icons
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: feed, isPending } = useHubQuery<BargainFeedDto>('bargains:list')
  const markEndedMut = useHubMutation<{ id: string }>('bargains:markEnded')
  const deleteMut = useHubMutation<{ id: string }>('bargains:delete')

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [storeFilter, setStoreFilter] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [composerOpen, setComposerOpen] = useState(false)
  const [editingPost, setEditingPost] = useState<BargainPostDto | null>(null)
  const [lightbox, setLightbox] = useState<{ url: string; alt: string } | null>(null)

  const posts = feed?.posts ?? []
  const stores = feed?.stores ?? []

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return posts.filter((p) => {
      if (statusFilter === 'active' && !p.isActive) return false
      if (statusFilter === 'everyday' && !(p.isActive && p.isOngoing)) return false
      if (statusFilter === 'expired' && !p.isExpired) return false
      if (storeFilter !== 'all' && (p.store ?? '').toLowerCase() !== storeFilter.toLowerCase()) return false
      if (q) {
        const hay = [p.itemName, p.store, p.price, p.couponCode, p.notes, p.bodyText, p.householdName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [posts, statusFilter, storeFilter, search])

  const activeCount = posts.filter((p) => p.isActive).length
  const everydayCount = posts.filter((p) => p.isActive && p.isOngoing).length
  const expiredCount = posts.filter((p) => p.isExpired).length

  return (
    <div className="flex h-full flex-col gap-3 px-6 pb-5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'active', label: 'All', count: activeCount },
              { id: 'everyday', label: 'Everyday Deals', count: everydayCount },
              { id: 'expired', label: 'Expired', count: expiredCount }
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setStatusFilter(chip.id)}
              className={`pressable min-h-11 rounded-full border-2 px-4 text-sm font-extrabold ${
                statusFilter === chip.id
                  ? 'border-ink bg-ink text-card'
                  : 'border-line bg-card text-ink-soft'
              }`}
            >
              {chip.label}
              <span className="ml-1.5 opacity-70 tabular-nums">{chip.count}</span>
            </button>
          ))}
          {feed?.offline && (
            <span className="rounded-full bg-paper-deep px-3 py-1 text-sm font-extrabold text-ink-soft">
              Offline cache
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <BigButton
            onClick={() => {
              setEditingPost(null)
              setComposerOpen(true)
            }}
          >
            <span className="flex items-center gap-1.5">
              <PlusIcon size={20} /> Share a Deal
            </span>
          </BigButton>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-card bg-card p-5 shadow-card">
        {!hub?.connected && posts.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <h2 className="font-display text-3xl font-semibold text-ink">Share Grocery Bargains Together</h2>
            <p className="max-w-lg text-base font-semibold text-ink-soft">
              Connect to your Family Hub in Settings → Extensions → Family Hub to share deals across households, or start adding local deals right away.
            </p>
            <BigButton
              onClick={() => {
                setEditingPost(null)
                setComposerOpen(true)
              }}
            >
              + Share a Deal
            </BigButton>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="min-w-56 flex-1">
                <OskInput value={search} onChange={setSearch} placeholder="Search items, stores, or coupons…" />
              </div>
              {stores.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStoreFilter('all')}
                    className={`pressable rounded-full border-2 px-3 py-1.5 text-sm font-extrabold ${
                      storeFilter === 'all'
                        ? 'border-ink bg-ink text-card'
                        : 'border-line bg-paper-deep/40 text-ink-soft'
                    }`}
                  >
                    All Stores
                  </button>
                  {stores.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStoreFilter(storeFilter === st ? 'all' : st)}
                      className={`pressable rounded-full border-2 px-3 py-1.5 text-sm font-extrabold ${
                        storeFilter.toLowerCase() === st.toLowerCase()
                          ? 'border-ink bg-ink text-card'
                          : 'border-line bg-paper-deep/40 text-ink-soft'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {isPending && !feed ? (
              <div className="flex flex-1 items-center justify-center">
                <p className="text-lg font-bold text-ink-faint">Loading deals…</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
                <p className="text-lg font-bold text-ink-faint">
                  {statusFilter === 'expired' ? 'No expired deals yet.' : 'No matching deals right now.'}
                </p>
              </div>
            ) : (
              <div className="grid min-h-0 flex-1 content-start grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((post) => (
                  <article
                    key={post.id}
                    className={`flex flex-col gap-2.5 rounded-2xl bg-paper-deep/45 p-4 ${
                      post.isExpired ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        {post.mode === 'structured' ? (
                          <>
                            <h3 className="font-display text-xl leading-tight font-semibold text-ink">
                              {post.itemName}
                            </h3>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              {post.price && (
                                <span className="rounded-full bg-ember px-3 py-0.5 text-base font-extrabold text-white tabular-nums">
                                  {post.price}
                                </span>
                              )}
                              {post.store && (
                                <span className="rounded-full bg-card px-2.5 py-0.5 text-sm font-extrabold text-ink-soft">
                                  {post.store}
                                </span>
                              )}
                              {post.couponCode && (
                                <span className="rounded-full border border-dashed border-ember px-2.5 py-0.5 text-sm font-extrabold text-ember-deep">
                                  Code: {post.couponCode}
                                </span>
                              )}
                            </div>
                          </>
                        ) : (
                          <>
                            {post.store && (
                              <span className="mb-1.5 inline-block rounded-full bg-card px-2.5 py-0.5 text-sm font-extrabold text-ink-soft">
                                {post.store}
                              </span>
                            )}
                            <p className="whitespace-pre-wrap text-base font-semibold leading-snug text-ink">
                              {post.bodyText}
                            </p>
                          </>
                        )}
                      </div>
                      <DealPhotoThumb post={post} onOpen={(url, alt) => setLightbox({ url, alt })} />
                    </div>

                    {post.mode === 'structured' && post.notes && (
                      <p className="whitespace-pre-wrap text-sm font-semibold text-ink-soft">{post.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-ink-faint">
                      <span>
                        {post.householdName} · {formatRelativeTime(post.createdAt)}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {post.endedAt ? (
                          <span className="rounded-full bg-paper-deep px-2.5 py-0.5 font-extrabold text-ink-soft">
                            Ended{post.endedByName ? ` · ${post.endedByName}` : ''}
                          </span>
                        ) : post.isOngoing ? (
                          <span className="rounded-full bg-[#46A758]/15 px-2.5 py-0.5 font-extrabold text-[#2f7a3d] dark:text-[#7ed38d]">
                            Everyday
                          </span>
                        ) : post.expiresAt ? (
                          <span className="rounded-full bg-card px-2.5 py-0.5">
                            {post.isExpired ? 'Expired ' : 'Ends '}
                            {formatShortDate(post.expiresAt, sdk.format.ZONE)}
                          </span>
                        ) : null}
                      </span>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5">
                      <div>
                        {post.isActive && (
                          <button
                            type="button"
                            onClick={() => markEndedMut.mutate({ id: post.id })}
                            disabled={markEndedMut.isPending}
                            className="pressable rounded-xl border-2 border-line bg-card px-3 py-1.5 text-sm font-extrabold text-ink-soft disabled:opacity-40"
                          >
                            Deal Ended
                          </button>
                        )}
                      </div>
                      {post.isMine && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPost(post)
                              setComposerOpen(true)
                            }}
                            className="pressable rounded-xl border-2 border-line bg-card px-3 py-1.5 text-sm font-extrabold text-ink-soft"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMut.mutate({ id: post.id })}
                            disabled={deleteMut.isPending}
                            className="pressable rounded-xl border-2 border-ember-soft bg-transparent px-3 py-1.5 text-sm font-extrabold text-ember-deep disabled:opacity-40"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <BargainComposerDialog
        open={composerOpen}
        editing={editingPost}
        stores={stores}
        onClose={() => {
          setComposerOpen(false)
          setEditingPost(null)
        }}
      />

      <Dialog open={lightbox !== null} onClose={() => setLightbox(null)} title={lightbox?.alt} size="lg">
        {lightbox && (
          <div className="flex flex-col gap-3">
            <img src={lightbox.url} alt={lightbox.alt} className="max-h-[70vh] w-full rounded-2xl object-contain" />
            <div className="flex justify-end">
              <BigButton onClick={() => setLightbox(null)}>Close</BigButton>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
