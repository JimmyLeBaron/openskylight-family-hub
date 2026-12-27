import { useEffect, useState } from 'react'
import { formatDateTimeShort } from '../shared/format'
import type { FamilyHubStatusDto, GratitudeResetPeriod, GratitudeSettingsDto } from '../shared/types'
import { getSdk, useHubMutation, useHubQuery } from './sdk'

export function SettingsPanel() {
  const sdk = getSdk()
  const { BigButton, FieldLabel, OskInput, SegmentedControl, Toggle } = sdk.ui
  const { data: hub } = useHubQuery<FamilyHubStatusDto>('hub:getStatus')
  const { data: gratitudeSettings } = useHubQuery<GratitudeSettingsDto>('gratitude:getSettings')

  const joinMut = useHubMutation<{ serverUrl: string; inviteCode: string; displayName: string }, FamilyHubStatusDto>(
    'hub:join'
  )
  const nameMut = useHubMutation<{ displayName: string }, FamilyHubStatusDto>('hub:updateDisplayName')
  const disconnectMut = useHubMutation<void>('hub:disconnect')
  const syncMut = useHubMutation<void, { status: FamilyHubStatusDto; changed: boolean }>('hub:syncNow')
  const gratitudeSettingsMut = useHubMutation<Partial<GratitudeSettingsDto>, GratitudeSettingsDto>(
    'gratitude:setSettings'
  )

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

  const resetPeriod: GratitudeResetPeriod = gratitudeSettings?.resetPeriod ?? 'season'
  const pinGateAdd = gratitudeSettings?.pinGateAdd ?? false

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
              Connect once to share Temple attendance goals and Bargain Finds with extended family. Scripture Study and
              your Gratitude Tree stay local on this display.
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

      {/* Gratitude Tree (Local-only) */}
      <div className="flex flex-col gap-3 rounded-2xl bg-paper-deep/50 p-4">
        <FieldLabel>Gratitude Tree</FieldLabel>

        <div className="flex flex-col gap-2.5 rounded-xl bg-card p-3.5">
          <div>
            <p className="text-base font-extrabold text-ink">Reset period</p>
            <p className="text-sm font-semibold text-ink-soft">
              Starts a fresh tree automatically each period while keeping past trees saved to browse and print. Default
              is every season (Winter Jan–Feb, Spring Mar–May, Summer Jun–Aug, Autumn Sep–Nov, Christmas Dec).
            </p>
          </div>
          <SegmentedControl
            value={resetPeriod}
            onChange={(val) =>
              gratitudeSettingsMut.mutate({ resetPeriod: val as GratitudeResetPeriod })
            }
            options={[
              { value: 'season', label: 'Every season' },
              { value: 'month', label: 'Every month' },
              { value: 'year', label: 'Every year' },
              { value: 'never', label: 'Never' }
            ]}
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-card p-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-base font-extrabold text-ink">Require parent PIN to add notes</p>
            <p className="text-sm font-semibold text-ink-soft">
              Prompts for your kiosk PIN before adding a new gratitude note on the display.
            </p>
          </div>
          <Toggle
            checked={pinGateAdd}
            label="Require parent PIN to add notes"
            onChange={(next) => gratitudeSettingsMut.mutate({ pinGateAdd: next })}
          />
        </div>
      </div>
    </div>
  )
}
