import { useEffect, useRef, useState } from 'react'
import type { BargainCreateInput, BargainMode, BargainPhotoDto, BargainPostDto, BargainUpdateInput } from '../shared/types'
import { getSdk, useHubMutation, useHubQuery } from './sdk'

type ExpiryChoice = 'default' | 'ongoing' | 'date'

export async function compressImageFile(file: File, maxDim = 1200, quality = 0.82): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read image file'))
    }
    reader.onerror = () => reject(new Error('Could not read image file'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Could not decode image'))
    el.src = dataUrl
  })
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl
  ctx.drawImage(img, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', quality)
}

export function BargainComposerDialog({
  open,
  editing,
  stores,
  onClose
}: {
  open: boolean
  editing: BargainPostDto | null
  stores: string[]
  onClose: () => void
}) {
  const { BigButton, Dialog, FieldLabel, OskInput, OskTextarea, SegmentedControl } = getSdk().ui
  const createMut = useHubMutation<BargainCreateInput>('bargains:create')
  const updateMut = useHubMutation<BargainUpdateInput>('bargains:update')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const { data: existingPhoto } = useHubQuery<BargainPhotoDto>(
    'bargains:getPhoto',
    { postId: editing?.id ?? '' },
    { enabled: Boolean(open && editing?.hasPhoto && editing?.id) }
  )

  const [mode, setMode] = useState<BargainMode>('structured')
  const [itemName, setItemName] = useState('')
  const [store, setStore] = useState('')
  const [price, setPrice] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [notes, setNotes] = useState('')
  const [bodyText, setBodyText] = useState('')
  const [expiryChoice, setExpiryChoice] = useState<ExpiryChoice>('default')
  const [expiryDate, setExpiryDate] = useState('')
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setNewPhotoUrl(null)
    setRemovePhoto(false)
    if (editing) {
      setMode(editing.mode)
      setItemName(editing.itemName ?? '')
      setStore(editing.store ?? '')
      setPrice(editing.price ?? '')
      setCouponCode(editing.couponCode ?? '')
      setNotes(editing.notes ?? '')
      setBodyText(editing.bodyText ?? '')
      if (editing.isOngoing) {
        setExpiryChoice('ongoing')
        setExpiryDate('')
      } else if (editing.expiresAt) {
        setExpiryChoice('date')
        setExpiryDate(editing.expiresAt.slice(0, 10))
      } else {
        setExpiryChoice('default')
        setExpiryDate('')
      }
    } else {
      setMode('structured')
      setItemName('')
      setStore('')
      setPrice('')
      setCouponCode('')
      setNotes('')
      setBodyText('')
      setExpiryChoice('default')
      setExpiryDate('')
    }
  }, [open, editing])

  const previewUrl = newPhotoUrl ?? (!removePhoto && editing?.hasPhoto ? existingPhoto?.dataUrl ?? null : null)

  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setError(null)
      const compressed = await compressImageFile(file)
      setNewPhotoUrl(compressed)
      setRemovePhoto(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach photo')
    }
  }

  const submit = (): void => {
    setError(null)
    if (mode === 'structured') {
      if (!itemName.trim() || !store.trim() || !price.trim()) {
        setError('Enter an item name, store, and price.')
        return
      }
    } else if (!bodyText.trim()) {
      setError('Write a quick note about the deal.')
      return
    }
    if (expiryChoice === 'date' && !expiryDate.trim()) {
      setError('Pick an expiration date or switch to 14 days / Everyday.')
      return
    }

    const isOngoing = expiryChoice === 'ongoing'
    const expiresAt = expiryChoice === 'date' ? expiryDate : null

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
          photoDataUrl: newPhotoUrl ?? undefined,
          removePhoto: removePhoto && !newPhotoUrl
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
        photoDataUrl: newPhotoUrl
      },
      { onSuccess: onClose, onError: (e) => setError(e.message) }
    )
  }

  const saving = createMut.isPending || updateMut.isPending

  return (
    <Dialog open={open} onClose={onClose} title={editing ? 'Edit Bargain Find' : 'Share a Bargain Find'} size="lg">
      <div className="flex w-full flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <SegmentedControl
            value={mode}
            onChange={(m) => {
              setError(null)
              setMode(m as BargainMode)
            }}
            options={[
              { value: 'structured', label: 'Structured' },
              { value: 'note', label: 'Quick Note' }
            ]}
          />
        </div>

        {mode === 'structured' ? (
          <div className="flex flex-col gap-3">
            <div>
              <FieldLabel>Item Name</FieldLabel>
              <OskInput value={itemName} onChange={setItemName} placeholder="e.g. Organic Strawberries (2 lb)" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Store</FieldLabel>
                <OskInput value={store} onChange={setStore} placeholder="e.g. Costco" />
              </div>
              <div>
                <FieldLabel>Price / Cost</FieldLabel>
                <OskInput value={price} onChange={setPrice} placeholder="e.g. $4.99 or 2 for $5" />
              </div>
            </div>
            {stores.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {stores.slice(0, 8).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStore(st)}
                    className={`pressable rounded-full border-2 px-3 py-1 text-sm font-extrabold ${
                      store.toLowerCase() === st.toLowerCase()
                        ? 'border-ink bg-ink text-card'
                        : 'border-line bg-paper-deep/45 text-ink-soft'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
            <div>
              <FieldLabel>Coupon / Promo Code (optional)</FieldLabel>
              <OskInput value={couponCode} onChange={setCouponCode} placeholder="e.g. SAVE2" />
            </div>
            <div>
              <FieldLabel>Notes / Details (optional)</FieldLabel>
              <OskTextarea rows={2} value={notes} onChange={setNotes} placeholder="Limit, aisle, brand, etc." />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div>
              <FieldLabel>Deal Details</FieldLabel>
              <OskTextarea
                rows={4}
                value={bodyText}
                onChange={setBodyText}
                placeholder="Write anything about the deal you spotted…"
              />
            </div>
            <div>
              <FieldLabel>Store (optional)</FieldLabel>
              <OskInput value={store} onChange={setStore} placeholder="e.g. WinCo" />
              {stores.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {stores.slice(0, 8).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStore(st)}
                      className={`pressable rounded-full border-2 px-3 py-1 text-sm font-extrabold ${
                        store.toLowerCase() === st.toLowerCase()
                          ? 'border-ink bg-ink text-card'
                          : 'border-line bg-paper-deep/45 text-ink-soft'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-2xl bg-paper-deep/40 p-3.5">
          <FieldLabel>Expiration</FieldLabel>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: 'default', label: '14 days' },
                { value: 'ongoing', label: 'Everyday Deal' },
                { value: 'date', label: 'Pick date' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setExpiryChoice(opt.value)}
                className={`pressable rounded-full border-2 px-3.5 py-1.5 text-sm font-extrabold ${
                  expiryChoice === opt.value
                    ? 'border-ink bg-ink text-card'
                    : 'border-line bg-card text-ink-soft'
                }`}
              >
                {opt.label}
              </button>
            ))}
            {expiryChoice === 'date' && (
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="min-h-10 rounded-xl border-2 border-line bg-card px-3 text-base font-bold text-ink focus:border-ember focus:outline-none"
              />
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-paper-deep/40 p-3.5">
          <input ref={fileRef} type="file" accept="image/*" onChange={(e) => void pickPhoto(e)} className="hidden" />
          <BigButton variant="ghost" onClick={() => fileRef.current?.click()}>
            {previewUrl ? 'Replace Photo' : 'Attach Photo'}
          </BigButton>
          {previewUrl && (
            <div className="flex items-center gap-3">
              <img src={previewUrl} alt="Deal attachment preview" className="h-16 w-16 rounded-xl object-cover shadow-sm" />
              <button
                type="button"
                onClick={() => {
                  setNewPhotoUrl(null)
                  setRemovePhoto(true)
                }}
                className="pressable rounded-xl border-2 border-line bg-card px-3 py-1.5 text-sm font-extrabold text-ink-soft"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        {error && <p className="text-base font-bold text-ember-deep">{error}</p>}

        <div className="flex gap-2 pt-1">
          <BigButton variant="ghost" className="flex-1" onClick={onClose}>
            Cancel
          </BigButton>
          <BigButton className="flex-1" onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save Changes' : 'Share Deal'}
          </BigButton>
        </div>
      </div>
    </Dialog>
  )
}
