import { useState } from 'react'
import type { GratitudeCreateInput } from '../shared/types'
import { getSdk, useHubMutation } from './sdk'

export function LeafComposerDialog({
  open,
  year,
  onClose
}: {
  open: boolean
  year: number
  onClose: () => void
}) {
  const { BigButton, Dialog, FieldLabel, OskTextarea } = getSdk().ui
  const createMut = useHubMutation<GratitudeCreateInput>('gratitude:createLeaf')
  const [textBody, setTextBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  const resetAndClose = (): void => {
    setTextBody('')
    setError(null)
    onClose()
  }

  const submit = (): void => {
    setError(null)
    const trimmed = textBody.trim()
    if (!trimmed) {
      setError('Write something you are grateful for.')
      return
    }
    createMut.mutate(
      {
        year,
        authorMemberId: null,
        authorName: 'Family',
        authorColor: '#46A758',
        kind: 'text',
        textBody: trimmed
      },
      { onSuccess: resetAndClose, onError: (e) => setError(e.message) }
    )
  }

  return (
    <Dialog open={open} onClose={resetAndClose} title={`Add to the ${year} Gratitude Tree`} size="lg">
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-col gap-2">
          <FieldLabel>What are you grateful for?</FieldLabel>
          <OskTextarea
            rows={5}
            value={textBody}
            onChange={setTextBody}
            placeholder="Write something you're thankful for…"
          />
        </div>

        {error && <p className="text-base font-bold text-ember-deep">{error}</p>}

        <div className="flex gap-2 pt-1">
          <BigButton variant="ghost" className="flex-1" onClick={resetAndClose}>
            Cancel
          </BigButton>
          <BigButton className="flex-1" onClick={submit} disabled={createMut.isPending}>
            {createMut.isPending ? 'Saving…' : 'Add to Tree'}
          </BigButton>
        </div>
      </div>
    </Dialog>
  )
}
