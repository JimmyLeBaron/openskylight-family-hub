import { useMemo, useRef, useState } from 'react'
import { formatRelativeTime, formatShortDate } from '../shared/format'
import type {
  BargainCreateInput,
  BargainFeedDto,
  BargainMode,
  BargainPhotoDto,
  BargainPostDto,
  BargainUpdateInput,
  FamilyHubStatusDto
} from '../shared/types'
import { useCompMutation, useCompQuery } from './sdk'
import { Card, EmptyNote, FamilyHubConnectCard, GhostButton, PrimaryButton, TextInput } from './ui'

type StatusFilter = 'active' | 'everyday' | 'expired'
type ExpiryChoice = 'default' | 'ongoing' | 'date'

async function compressMobileImage(file: File, maxDim = 1200, quality = 0.82): Promise<string> {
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

function MobileDealThumb({ post, onOpen }: { post: BargainPostDto; onOpen: (url: string, alt: string) => void }) {
  const { data: photo } = useCompQuery<BargainPhotoDto>(
    'bargains:getPhoto',
    { postId: post.id },
    { enabled: post.hasPhoto }
  )
  if (!post.hasPhoto) return null
  return (
    <button
      type="button"
      onClick={() => photo && onOpen(photo.dataUrl, post.itemName ?? 'Deal photo')}
      className="pressable h-18 w-18 shrink-0 overflow-hidden rounded-xl border border-line bg-paper-deep/50"
    >
      {photo ? (
        <img src={photo.dataUrl} alt={post.itemName ?? 'Deal'} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[11px] font-bold text-ink-faint">…</span>
      )}
    </button>
  )
}

export function BargainsPage() {
  const { data: hub } = useCompQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: feed, isPending } = useCompQuery<BargainFeedDto>('bargains:list')
  const markEndedMut = useCompMutation<{ id: string }>('bargains:markEnded')
  const deleteMut = useCompMutation<{ id: string }>('bargains:delete')

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [storeFilter, setStoreFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<BargainPostDto | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)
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

  return (
    <div className="flex flex-col gap-3 pb-4">
      {!hub?.connected && (
        <Card>
          <p className="text-sm font-bold text-ink">Share deals across households</p>
          <FamilyHubConnectCard defaultServerUrl={hub?.serverUrl ?? ''} />
        </Card>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'active', label: 'All' },
              { id: 'everyday', label: 'Everyday' },
              { id: 'expired', label: 'Expired' }
            ] as const
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setStatusFilter(c.id)}
              className={`pressable shrink-0 rounded-full border px-3 py-1.5 text-xs font-extrabold ${
                statusFilter === c.id ? 'border-ink bg-ink text-card' : 'border-line bg-card text-ink-soft'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <PrimaryButton
          onClick={() => {
            setEditing(null)
            setComposerOpen(true)
          }}
        >
          + Deal
        </PrimaryButton>
      </div>

      <TextInput value={search} onChange={setSearch} placeholder="Search items, stores, or coupons…" />

      {stores.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setStoreFilter('all')}
            className={`pressable shrink-0 rounded-full border px-3 py-1 text-xs font-extrabold ${
              storeFilter === 'all' ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/50 text-ink-soft'
            }`}
          >
            All Stores
          </button>
          {stores.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStoreFilter(storeFilter === st ? 'all' : st)}
              className={`pressable shrink-0 rounded-full border px-3 py-1 text-xs font-extrabold ${
                storeFilter.toLowerCase() === st.toLowerCase()
                  ? 'border-ink bg-ink text-card'
                  : 'border-line bg-paper-deep/50 text-ink-soft'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      )}

      {isPending && !feed ? (
        <Card>
          <EmptyNote>Loading deals…</EmptyNote>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyNote>No deals match your filters yet.</EmptyNote>
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filtered.map((post) => (
            <Card key={post.id} className={post.isExpired ? 'opacity-75' : ''}>
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  {post.mode === 'structured' ? (
                    <>
                      <h3 className="font-display text-lg leading-tight font-semibold text-ink">{post.itemName}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {post.price && (
                          <span className="rounded-full bg-ember px-2.5 py-0.5 text-xs font-extrabold text-white tabular-nums">
                            {post.price}
                          </span>
                        )}
                        {post.store && (
                          <span className="rounded-full bg-paper-deep px-2 py-0.5 text-xs font-extrabold text-ink-soft">
                            {post.store}
                          </span>
                        )}
                        {post.couponCode && (
                          <span className="rounded-full border border-dashed border-ember px-2 py-0.5 text-xs font-extrabold text-ember-deep">
                            {post.couponCode}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      {post.store && (
                        <span className="mb-1 inline-block rounded-full bg-paper-deep px-2 py-0.5 text-xs font-extrabold text-ink-soft">
                          {post.store}
                        </span>
                      )}
                      <p className="whitespace-pre-wrap text-sm font-semibold text-ink">{post.bodyText}</p>
                    </>
                  )}
                  {post.mode === 'structured' && post.notes && (
                    <p className="mt-1.5 whitespace-pre-wrap text-xs font-semibold text-ink-soft">{post.notes}</p>
                  )}
                </div>
                <MobileDealThumb post={post} onOpen={(url, alt) => setLightbox({ url, alt })} />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs font-bold text-ink-faint">
                <span>
                  {post.householdName} · {formatRelativeTime(post.createdAt)}
                </span>
                {post.endedAt ? (
                  <span className="rounded-full bg-paper-deep px-2 py-0.5 text-ink-soft">Ended</span>
                ) : post.isOngoing ? (
                  <span className="rounded-full bg-[#46A758]/15 px-2 py-0.5 font-extrabold text-[#2f7a3d] dark:text-[#7ed38d]">
                    Everyday
                  </span>
                ) : post.expiresAt ? (
                  <span>
                    {post.isExpired ? 'Expired ' : 'Ends '}
                    {formatShortDate(post.expiresAt)}
                  </span>
                ) : null}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-2">
                {post.isActive ? (
                  <button
                    type="button"
                    onClick={() => markEndedMut.mutate({ id: post.id })}
                    className="pressable rounded-lg border border-line px-2.5 py-1 text-xs font-extrabold text-ink-soft"
                  >
                    Deal Ended
                  </button>
                ) : (
                  <span />
                )}
                {post.isMine && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(post)
                        setComposerOpen(true)
                      }}
                      className="pressable rounded-lg border border-line px-2.5 py-1 text-xs font-extrabold text-ink-soft"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMut.mutate({ id: post.id })}
                      className="pressable rounded-lg border border-ember-soft px-2.5 py-1 text-xs font-extrabold text-ember-deep"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {composerOpen && (
        <MobileBargainComposer
          editing={editing}
          stores={stores}
          onClose={() => {
            setComposerOpen(false)
            setEditing(null)
          }}
        />
      )}

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setLightbox(null)}
        >
          <img
            src={lightbox.url}
            alt={lightbox.alt}
            className="max-h-[82vh] max-w-full rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  )
}

function MobileBargainComposer({
  editing,
  stores,
  onClose
}: {
  editing: BargainPostDto | null
  stores: string[]
  onClose: () => void
}) {
  const createMut = useCompMutation<BargainCreateInput>('bargains:create')
  const updateMut = useCompMutation<BargainUpdateInput>('bargains:update')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [mode, setMode] = useState<BargainMode>(editing?.mode ?? 'structured')
  const [itemName, setItemName] = useState(editing?.itemName ?? '')
  const [store, setStore] = useState(editing?.store ?? '')
  const [price, setPrice] = useState(editing?.price ?? '')
  const [couponCode, setCouponCode] = useState(editing?.couponCode ?? '')
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [bodyText, setBodyText] = useState(editing?.bodyText ?? '')
  const [expiryChoice, setExpiryChoice] = useState<ExpiryChoice>(
    editing?.isOngoing ? 'ongoing' : editing?.expiresAt ? 'date' : 'default'
  )
  const [expiryDate, setExpiryDate] = useState(editing?.expiresAt ? editing.expiresAt.slice(0, 10) : '')
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = (): void => {
    setError(null)
    if (mode === 'structured' && (!itemName.trim() || !store.trim() || !price.trim())) {
      setError('Enter item name, store, and price')
      return
    }
    if (mode === 'note' && !bodyText.trim()) {
      setError('Write a deal note')
      return
    }
    const isOngoing = expiryChoice === 'ongoing'
    const expiresAt = expiryChoice === 'date' ? expiryDate || null : null
    if (editing) {
      updateMut.mutate(
        {
          id: editing.id,
          mode,
          itemName: mode === 'structured' ? itemName.trim() : null,
          store: store.trim() || null,
          price: mode === 'structured' ? price.trim() : null,
          couponCode: mode === 'structured' ? couponCode.trim() || null : null,
          notes: mode === 'structured' ? notes.trim() || null : null,
          bodyText: mode === 'note' ? bodyText.trim() : null,
          isOngoing,
          expiresAt,
          photoDataUrl: photoDataUrl ?? undefined,
          removePhoto: removePhoto && !photoDataUrl
        },
        { onSuccess: onClose, onError: (e) => setError(e.message) }
      )
      return
    }
    createMut.mutate(
      {
        mode,
        itemName: mode === 'structured' ? itemName.trim() : null,
        store: store.trim() || null,
        price: mode === 'structured' ? price.trim() : null,
        couponCode: mode === 'structured' ? couponCode.trim() || null : null,
        notes: mode === 'structured' ? notes.trim() || null : null,
        bodyText: mode === 'note' ? bodyText.trim() : null,
        isOngoing,
        expiresAt,
        photoDataUrl
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) }
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-3 backdrop-blur-[3px] sm:items-center"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-card bg-card p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-display text-xl font-semibold">{editing ? 'Edit Deal' : 'Share a Deal'}</h3>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-paper-deep p-1">
          {(
            [
              { id: 'structured', label: 'Structured' },
              { id: 'note', label: 'Quick Note' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`pressable rounded-lg py-2 text-xs font-extrabold ${
                mode === t.id ? 'bg-card text-ink shadow-sm' : 'text-ink-soft'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {mode === 'structured' ? (
          <>
            <TextInput value={itemName} onChange={setItemName} placeholder="Item name" />
            <div className="grid grid-cols-2 gap-2">
              <TextInput value={store} onChange={setStore} placeholder="Store" />
              <TextInput value={price} onChange={setPrice} placeholder="Price ($2.99)" />
            </div>
            <TextInput value={couponCode} onChange={setCouponCode} placeholder="Coupon code (optional)" />
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes / details (optional)"
              className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold outline-none placeholder:text-ink-faint focus:border-ember"
            />
          </>
        ) : (
          <>
            <textarea
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Write about the deal…"
              className="w-full resize-none rounded-xl border border-line bg-paper px-3 py-2 text-sm font-semibold outline-none placeholder:text-ink-faint focus:border-ember"
            />
            <TextInput value={store} onChange={setStore} placeholder="Store tag (optional)" />
          </>
        )}

        {stores.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {stores.slice(0, 6).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStore(st)}
                className={`rounded-full border px-2.5 py-1 text-xs font-extrabold ${
                  store.toLowerCase() === st.toLowerCase()
                    ? 'border-ink bg-ink text-card'
                    : 'border-line bg-paper-deep/40 text-ink-soft'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'default', label: '14 days' },
              { id: 'ongoing', label: 'Everyday' },
              { id: 'date', label: 'Pick date' }
            ] as const
          ).map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setExpiryChoice(o.id)}
              className={`rounded-full border px-3 py-1 text-xs font-extrabold ${
                expiryChoice === o.id ? 'border-ink bg-ink text-card' : 'border-line bg-paper text-ink-soft'
              }`}
            >
              {o.label}
            </button>
          ))}
          {expiryChoice === 'date' && (
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="rounded-xl border border-line bg-paper px-2.5 py-1 text-xs font-bold"
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const compressed = await compressMobileImage(f)
                setPhotoDataUrl(compressed)
                setRemovePhoto(false)
              } catch {
                setError('Could not read photo')
              }
            }}
          />
          <GhostButton onClick={() => fileRef.current?.click()}>
            {photoDataUrl ? 'Replace Photo' : 'Add Photo'}
          </GhostButton>
          {(photoDataUrl || (editing?.hasPhoto && !removePhoto)) && (
            <button
              type="button"
              onClick={() => {
                setPhotoDataUrl(null)
                setRemovePhoto(true)
              }}
              className="text-xs font-extrabold text-ember-deep"
            >
              Remove photo
            </button>
          )}
        </div>

        {error && <p className="text-sm font-bold text-ember-deep">{error}</p>}

        <div className="flex gap-2">
          <GhostButton className="flex-1" onClick={onClose}>
            Cancel
          </GhostButton>
          <PrimaryButton className="flex-1" onClick={save} disabled={createMut.isPending || updateMut.isPending}>
            {editing ? 'Save' : 'Post Deal'}
          </PrimaryButton>
        </div>
      </div>
    </div>
  )
}
