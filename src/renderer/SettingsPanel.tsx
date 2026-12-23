import { useEffect, useState } from 'react'
import { formatDateTimeShort } from '../shared/format'
import type { FamilyHubStatusDto, GratitudePrivacyDto } from '../shared/types'
import { getSdk, useHubMutation, useHubQuery } from './sdk'

export function SettingsPanel() {
  const sdk = getSdk()
  const { BigButton, FieldLabel, OskInput, Toggle } = sdk.ui
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: privacy } = useHubQuery<GratitudePrivacyDto>('gratitude:getPrivacy')

  const joinMut = useHubMutation<{ serverUrl: string; inviteCode: string; displayName: string }, FamilyHubStatusDto>(
    'hub:join'
  )
  const nameMut = useHubMutation<{ displayName: string }, FamilyHubStatusDto>('hub:updateDisplayName')
  const disconnectMut = useHubMutation<void>('hub:disconnect')
  const syncMut = useHubMutation<void, { status: FamilyHubStatusDto; changed: boolean }>('hub:syncNow')
  const privacyMut = useHubMutation<Partial<GratitudePrivacyDto>, GratitudePrivacyDto>('gratitude:setPrivacy')

  const [serverUrl, setServerUrl] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [editingName, setEditingName] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (hub) {
      if (!serverUrl && hub.serverUrl) setServerUrl(hub.serverUrl)
      if (hub.displayName && !editingName) setEditingName(hub.displayName)
    }
  }, [hub?.serverUrl, hub?.displayName])

  const shareWithFamily = privacy?.shareWithFamily ?? true
  const pinGateAdd = privacy?.pinGateAdd ?? false

  return (
    <div className="flex flex-col gap-5">
      {/* Family Hub Connection */}
      <div className="flex flex-col gap-3 rounded-2xl bg-paper-deep/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FieldLabel>Family Hub Connection</FieldLabel>
          <span className="rounded-full bg-card px-3 py-1 text-sm font-extrabold text-ink-soft">
            {hub?.connected ? `Connected: ${hub.groupName ?? 'Family'}` : 'Not connected'}
          </span>
        </div>

        {hub?.connected ? (
          <div className="flex flex-col gap-3">
            <div className="text-sm font-semibold text-ink-soft">
              Server: <span className="font-bold text-ink">{hub.serverUrl}</span>
              {hub.lastSyncedAt && (
                <span className="ml-3 text-ink-faint">Last synced {formatDateTimeShort(hub.lastSyncedAt)}</span>
              )}
            </div>
            {hub.lastError && <p className="text-sm font-bold text-ember-deep">{hub.lastError}</p>}

            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-48 flex-1">
                <FieldLabel>Household Display Name</FieldLabel>
                <OskInput value={editingName} onChange={setEditingName} placeholder="e.g. Our Family" />
              </div>
              <BigButton
                variant="ghost"
                disabled={!editingName.trim() || nameMut.isPending}
                onClick={() =>
                  nameMut.mutate(
                    { displayName: editingName.trim() },
                    { onSuccess: () => sdk.pushToast('Household name updated') }
                  )
                }
              >
                Save Name
              </BigButton>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <BigButton
                variant="ghost"
                disabled={syncMut.isPending}
                onClick={() => syncMut.mutate(undefined, { onSuccess: () => sdk.pushToast('Synced with Family Hub') })}
              >
                {syncMut.isPending ? 'Syncing…' : 'Sync Now'}
              </BigButton>
              <BigButton
                variant="danger"
                disabled={disconnectMut.isPending}
                onClick={() => disconnectMut.mutate(undefined)}
              >
                Disconnect
              </BigButton>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-ink-soft">
              Connect once to share Temple attendance goals, Gratitude Trees, and Bargain Finds with extended family.
              Scripture Study always works locally.
            </p>
            <div>
              <FieldLabel>Server URL</FieldLabel>
              <OskInput value={serverUrl} onChange={setServerUrl} placeholder="https://family-hub.example.com" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Invite Code</FieldLabel>
                <OskInput value={inviteCode} onChange={setInviteCode} placeholder="Enter group invite code" />
              </div>
              <div>
                <FieldLabel>Household Display Name</FieldLabel>
                <OskInput value={displayName} onChange={setDisplayName} placeholder="e.g. North Household" />
              </div>
            </div>
            {formError && <p className="text-sm font-bold text-ember-deep">{formError}</p>}
            <div>
              <BigButton
                disabled={joinMut.isPending}
                onClick={() => {
                  setFormError(null)
                  joinMut.mutate(
                    { serverUrl: serverUrl.trim(), inviteCode: inviteCode.trim(), displayName: displayName.trim() },
                    {
                      onSuccess: () => {
                        setInviteCode('')
                        sdk.pushToast('Connected to Family Hub')
                      },
                      onError: (err) => setFormError(err.message)
                    }
                  )
                }}
              >
                {joinMut.isPending ? 'Connecting…' : 'Join Family Hub'}
              </BigButton>
            </div>
          </div>
        )}
      </div>

      {/* Gratitude Tree Privacy */}
      <div className="flex flex-col gap-3 rounded-2xl bg-paper-deep/50 p-4">
        <FieldLabel>Gratitude Tree</FieldLabel>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-card p-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold text-ink">Share tree with extended family</p>
            <p className="text-sm font-semibold text-ink-soft">
              Allows other households in your Family Hub group to browse your tree (read-only).
            </p>
          </div>
          <Toggle
            checked={shareWithFamily}
            label="Share tree with extended family"
            onChange={(next) => privacyMut.mutate({ shareWithFamily: next })}
          />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-card p-3">
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold text-ink">Require parent PIN to add notes</p>
            <p className="text-sm font-semibold text-ink-soft">
              Prompts for your kiosk PIN before adding a new gratitude note on the display.
            </p>
          </div>
          <Toggle
            checked={pinGateAdd}
            label="Require parent PIN to add notes"
            onChange={(next) => privacyMut.mutate({ pinGateAdd: next })}
          />
        </div>
      </div>
    </div>
  )
}
