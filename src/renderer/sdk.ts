import type { ComponentType, ReactNode, SVGProps } from 'react'

export const EXT_ID = 'family-hub'

type IconComp = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>

export interface OslRendererSdk {
  React: typeof import('react')
  jsxRuntime: unknown
  invoke: <T = unknown>(extensionId: string, method: string, payload?: unknown) => Promise<T>
  useExtensionQuery: <T = unknown>(
    extensionId: string,
    method: string,
    payload?: unknown,
    opts?: { staleTime?: number; refetchInterval?: number | false; enabled?: boolean }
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
  useExtensionSettings: (extensionId: string) => {
    settings: Record<string, unknown>
    isPending: boolean
    isSaving: boolean
    save: (patch: Record<string, unknown>) => void
    saveAsync: (patch: Record<string, unknown>) => Promise<unknown>
  }
  usePeople: () => { data: { id: string; name: string; color: string; role: string }[] | undefined }
  useSettings: () => { data: { weekStartsOn?: 0 | 1; timezone?: string } | undefined }
  useAuthStatus: () => { data: { pinSet: boolean; unlocked: boolean } | undefined }
  verifyPin: (pin: string) => Promise<{ valid: boolean }>
  pushToast: (msg: string) => void
  navigate: (view: string) => void
  register: (
    extensionId: string,
    def: {
      tiles?: Record<string, ComponentType<{ tile: unknown; compact: boolean }>>
      pages?: Record<string, ComponentType<Record<string, never>>>
      settings?: ComponentType<{ extensionId: string }>
    }
  ) => void
  ui: {
    TileTitle: ComponentType<{ children: ReactNode }>
    Placeholder: ComponentType<{ children: ReactNode }>
    BigButton: ComponentType<{
      children: ReactNode
      onClick?: () => void
      variant?: 'primary' | 'ghost' | 'danger'
      disabled?: boolean
      className?: string
    }>
    FieldLabel: ComponentType<{ children: ReactNode }>
    Toggle: ComponentType<{ checked: boolean; onChange: (v: boolean) => void; label?: string }>
    Dialog: ComponentType<{
      open: boolean
      onClose: () => void
      children: ReactNode
      title?: string
      size?: 'md' | 'lg' | 'xl'
    }>
    Sheet: ComponentType<{
      open: boolean
      onClose: () => void
      children: ReactNode
      title?: string
      wide?: boolean
      tall?: boolean
    }>
    IconButton: ComponentType<{
      children: ReactNode
      onClick?: () => void
      label: string
      className?: string
    }>
    SegmentedControl: ComponentType<{
      options: { value: string; label: string }[]
      value: string
      onChange: (value: string) => void
    }>
    OskInput: ComponentType<{
      value: string
      onChange: (value: string) => void
      placeholder?: string
      autoFocus?: boolean
      className?: string
    }>
    OskTextarea: ComponentType<{
      value: string
      onChange: (value: string) => void
      placeholder?: string
      rows?: number
      className?: string
    }>
    PinDialog: ComponentType<{
      open: boolean
      title: string
      error?: string | null
      onClose: () => void
      onSubmit: (pin: string) => void
      onUnlocked?: () => void
    }>
  }
  icons: {
    ChevronLeftIcon: IconComp
    ChevronRightIcon: IconComp
    PlusIcon: IconComp
    XIcon: IconComp
    CheckIcon: IconComp
    TrashIcon: IconComp
    PencilIcon: IconComp
    LockIcon: IconComp
  }
  format: {
    textOn: (hex: string) => string
    ZONE: string
  }
}

declare global {
  interface Window {
    __OSL_SDK__: OslRendererSdk
  }
}

export function getSdk(): OslRendererSdk {
  return window.__OSL_SDK__
}

export function useHubQuery<T = unknown>(
  method: string,
  payload?: unknown,
  opts?: { staleTime?: number; refetchInterval?: number | false; enabled?: boolean }
) {
  return getSdk().useExtensionQuery<T>(EXT_ID, method, payload, opts)
}

export function useHubMutation<TInput = unknown, TOutput = unknown>(
  method: string,
  opts?: { invalidate?: boolean; onSuccess?: (data: TOutput) => void }
) {
  return getSdk().useExtensionMutation<TInput, TOutput>(EXT_ID, method, opts)
}
