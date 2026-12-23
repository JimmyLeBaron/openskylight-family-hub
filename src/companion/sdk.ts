import type { ComponentType } from 'react'

export const EXT_ID = 'family-hub'

export interface OslCompanionSdk {
  React: typeof import('react')
  jsxRuntime: unknown
  invoke: <T = unknown>(extensionId: string, method: string, payload?: unknown) => Promise<T>
  useExtensionQuery: <T = unknown>(
    extensionId: string,
    method: string,
    payload?: unknown,
    opts?: { staleTime?: number; enabled?: boolean }
  ) => { data: T | undefined; isPending: boolean; error: Error | null; refetch: () => Promise<unknown> }
  useExtensionMutation: <TInput = unknown, TOutput = unknown>(
    extensionId: string,
    method: string,
    opts?: { invalidate?: boolean; onSuccess?: (data: TOutput) => void }
  ) => {
    mutate: (input: TInput, callOpts?: { onSuccess?: (data: TOutput) => void; onError?: (err: Error) => void }) => void
    mutateAsync: (input: TInput) => Promise<TOutput>
    isPending: boolean
    error: Error | null
  }
  useInvalidateExtension: (extensionId: string) => () => void
  usePeople: () => { data: { id: string; name: string; color: string }[] | undefined }
  useSettings: () => { data: { weekStartsOn?: 0 | 1; timezone?: string } | undefined }
  register: (
    extensionId: string,
    def: { pages?: Record<string, ComponentType<Record<string, never>>> }
  ) => void
}

declare global {
  interface Window {
    __OSL_COMPANION_SDK__: OslCompanionSdk
  }
}

export function getCompanionSdk(): OslCompanionSdk {
  return window.__OSL_COMPANION_SDK__
}

export function useCompQuery<T = unknown>(
  method: string,
  payload?: unknown,
  opts?: { staleTime?: number; enabled?: boolean }
) {
  return getCompanionSdk().useExtensionQuery<T>(EXT_ID, method, payload, opts)
}

export function useCompMutation<TInput = unknown, TOutput = unknown>(
  method: string,
  opts?: { invalidate?: boolean; onSuccess?: (data: TOutput) => void }
) {
  return getCompanionSdk().useExtensionMutation<TInput, TOutput>(EXT_ID, method, opts)
}
