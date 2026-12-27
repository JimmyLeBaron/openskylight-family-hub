import { useEffect, useState } from 'react'
import { PERSON_COLORS, type GratitudeCreateInput, type GratitudePeriodDto } from '../shared/types'
import { getSdk, useHubMutation } from './sdk'

export function LeafComposerDialog({
  open,
  period,
  onClose
}: {
  open: boolean
  period: GratitudePeriodDto
  onClose: () => void
}) {
  const sdk = getSdk()
  const { BigButton, Dialog, FieldLabel, OskInput, OskTextarea } = sdk.ui
  const { data: people = [] } = sdk.usePeople()
  const createMut = useHubMutation<GratitudeCreateInput>('gratitude:createLeaf')

  const [authorChoice, setAuthorChoice] = useState<string | null>(null)
  const [guestName, setGuestName] = useState('')
  const [textBody, setTextBody] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    if (authorChoice === null) {
      setAuthorChoice(people.length > 0 ? people[0]!.id : 'family')
    }
  }, [open, people, authorChoice])

  const resetAndClose = (): void => {
    setTextBody('')
    setGuestName('')
    setAuthorChoice(null)
    setError(null)
    onClose()
  }

  const resolveAuthor = (): { memberId: string | null; name: string; color: string } | null => {
    if (authorChoice === 'family') {
      return { memberId: null, name: 'Family', color: '#46A758' }
    }
    if (authorChoice === 'guest') {
      const name = guestName.trim()
      if (!name) return null
      return { memberId: null, name, color: PERSON_COLORS[2] }
    }
    const person = people.find((p) => p.id === authorChoice)
    if (person) {
      return { memberId: person.id, name: person.name, color: person.color }
    }
    if (people.length === 0) return { memberId: null, name: 'Family', color: '#46A758' }
    return null
  }

  const submit = (): void => {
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
      { onSuccess: resetAndClose, onError: (e) => setError(e.message) }
    )
  }

  return (
    <Dialog open={open} onClose={resetAndClose} title={`Add to ${period.label}`} size="lg">
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-col gap-2">
          <FieldLabel>Who is sharing?</FieldLabel>
          <div className="flex flex-wrap gap-2">
            {people.map((person) => {
              const active = authorChoice === person.id
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() => setAuthorChoice(person.id)}
                  className={`pressable min-h-11 rounded-full border-2 px-4 py-2 text-base font-extrabold transition-colors ${
                    active ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/40 text-ink-soft'
                  }`}
                >
                  {person.name}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => setAuthorChoice('family')}
              className={`pressable min-h-11 rounded-full border-2 px-4 py-2 text-base font-extrabold transition-colors ${
                authorChoice === 'family' ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/40 text-ink-soft'
              }`}
            >
              Family
            </button>
            <button
              type="button"
              onClick={() => setAuthorChoice('guest')}
              className={`pressable min-h-11 rounded-full border-2 px-4 py-2 text-base font-extrabold transition-colors ${
                authorChoice === 'guest' ? 'border-ink bg-ink text-card' : 'border-line bg-paper-deep/40 text-ink-soft'
              }`}
            >
              Guest
            </button>
          </div>
          {authorChoice === 'guest' && (
            <div className="mt-1">
              <OskInput value={guestName} onChange={setGuestName} placeholder="Guest name…" />
            </div>
          )}
        </div>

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
