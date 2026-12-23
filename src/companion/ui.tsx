import { useState, type ReactNode } from 'react'
import { textOnFallback } from '../shared/format'
import type { FamilyHubStatusDto } from '../shared/types'
import { useCompMutation } from './sdk'

export const textOn = textOnFallback

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card bg-card p-4 shadow-card ${className}`}>{children}</div>
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-3 text-center text-sm font-bold text-ink-faint">{children}</p>
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled,
  className = ''
}: {
  children: ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`pressable min-h-11 rounded-xl bg-ember px-4 text-sm font-extrabold text-white shadow-sm disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

export function GhostButton({
  children,
  onClick,
  disabled,
  className = ''
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`pressable min-h-11 rounded-xl bg-paper-deep px-4 text-sm font-extrabold text-ink-soft disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

export function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text'
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="min-h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm font-semibold text-ink outline-none placeholder:text-ink-faint focus:border-ember"
    />
  )
}

export function CheckCircle({
  checked,
  color,
  label,
  onTap
}: {
  checked: boolean
  color: string
  label: string
  onTap: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={checked}
      onClick={onTap}
      className="pressable flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
      style={{
        borderColor: color,
        backgroundColor: checked ? color : 'transparent',
        color: checked ? textOn(color) : 'transparent'
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </button>
  )
}

/** Inline Family Hub connection card shown on mobile pages when disconnected. */
export function FamilyHubConnectCard({ defaultServerUrl = '' }: { defaultServerUrl?: string }) {
  const joinMut = useCompMutation<{ serverUrl: string; inviteCode: string; displayName: string }, FamilyHubStatusDto>(
    'hub:join'
  )
  const [open, setOpen] = useState(false)
  const [serverUrl, setServerUrl] = useState(defaultServerUrl)
  const [inviteCode, setInviteCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<string | null>(null)

  if (!open) {
    return (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-paper-deep/50 p-3">
        <p className="text-sm font-semibold text-ink-soft">
          Connect to Family Hub to sync with extended family.
        </p>
        <PrimaryButton onClick={() => setOpen(true)}>Connect</PrimaryButton>
      </div>
    )
  }

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-xl bg-paper-deep/50 p-3">
      <TextInput value={serverUrl} onChange={setServerUrl} placeholder="Server URL (https://...)" />
      <TextInput value={inviteCode} onChange={setInviteCode} placeholder="Invite code" />
      <TextInput value={displayName} onChange={setDisplayName} placeholder="Household display name" />
      {error && <p className="text-xs font-bold text-ember-deep">{error}</p>}
      <div className="flex gap-2">
        <GhostButton className="flex-1" onClick={() => setOpen(false)}>
          Cancel
        </GhostButton>
        <PrimaryButton
          className="flex-1"
          disabled={joinMut.isPending}
          onClick={() => {
            setError(null)
            joinMut.mutate(
              { serverUrl: serverUrl.trim(), inviteCode: inviteCode.trim(), displayName: displayName.trim() },
              {
                onSuccess: () => {
                  setInviteCode('')
                  setOpen(false)
                },
                onError: (err) => setError(err.message)
              }
            )
          }}
        >
          {joinMut.isPending ? 'Joining…' : 'Join'}
        </PrimaryButton>
      </div>
    </div>
  )
}
