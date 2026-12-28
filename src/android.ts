import type { HealthBatch, HealthBridge, Scope } from './training/health.ts'

type NativeChannel = {
  postMessage: (message: string) => void
  onmessage: ((event: { data: string }) => void) | null
}

declare global {
  interface Window {
    limitbreakNative?: NativeChannel
    __limitbreakAndroidBack?: () => boolean
  }
}

type Pending = {
  resolve: (value: unknown) => void
  reject: (reason: Error) => void
  timer: ReturnType<typeof setTimeout>
}

const pending = new Map<string, Pending>()
let wired = false
let seq = 0

function channel(): NativeChannel | undefined {
  return typeof window !== 'undefined' ? window.limitbreakNative : undefined
}

export function isAndroidHost(): boolean {
  return !!channel()
}

function ensureWired() {
  const ch = channel()
  if (!ch || wired) return
  wired = true
  ch.onmessage = (event) => {
    try {
      const msg = JSON.parse(String(event.data)) as {
        id?: string
        ok?: boolean
        result?: unknown
        error?: string
      }
      if (!msg.id) return
      const entry = pending.get(msg.id)
      if (!entry) return
      pending.delete(msg.id)
      clearTimeout(entry.timer)
      if (msg.ok) entry.resolve(msg.result)
      else entry.reject(new Error(msg.error || 'Android native action failed.'))
    } catch {
      /* Ignore malformed host messages. */
    }
  }
}

export function callAndroid<T = unknown>(
  method: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 30000,
): Promise<T> {
  const ch = channel()
  if (!ch) return Promise.reject(new Error('Dedicated Android host unavailable.'))
  ensureWired()
  const id = 'lb-' + ++seq + '-' + Date.now()
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('Android host request timed out.'))
    }, timeoutMs)
    pending.set(id, {
      resolve: (value) => resolve(value as T),
      reject,
      timer,
    })
    try {
      ch.postMessage(JSON.stringify({ id, method, payload }))
    } catch (err) {
      pending.delete(id)
      clearTimeout(timer)
      reject(err instanceof Error ? err : new Error('Failed to reach Android host.'))
    }
  })
}

export function triggerHaptic(pattern: 'light' | 'levelUp' | 'complete' = 'light') {
  if (isAndroidHost()) {
    void callAndroid('haptic', { pattern }, 3000).catch(() => {})
    return
  }
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate(
      pattern === 'levelUp' ? [35, 40, 55] : pattern === 'complete' ? [25, 35, 45] : 20,
    )
  }
}

export async function androidSaveFile(name: string, content: string, mime = 'application/json') {
  return callAndroid<{ saved: boolean }>('saveFile', { name, content, mime }, 120000)
}

export async function androidShareFile(name: string, content: string, mime = 'application/json') {
  return callAndroid<{ shared: boolean }>('shareFile', { name, content, mime }, 120000)
}

export async function androidShareText(title: string, text: string, url?: string) {
  return callAndroid<{ shared: boolean }>('shareText', { title, text, url: url ?? '' }, 60000)
}

export async function androidBiometricStatus(): Promise<{ available: boolean; enabled: boolean }> {
  return callAndroid<{ available: boolean; enabled: boolean }>('biometric.status', {}, 10000)
}

export async function androidSetBiometricLock(
  enabled: boolean,
): Promise<{ available: boolean; enabled: boolean }> {
  return callAndroid<{ available: boolean; enabled: boolean }>('biometric.set', { enabled }, 120000)
}

export function createAndroidHealthBridge(): HealthBridge {
  return {
    available: async () => (await callAndroid<boolean>('health.available', {}, 10000)) === true,
    requestRead: async (scopes: Scope[]) => {
      await callAndroid('health.requestRead', { scopes }, 120000)
    },
    read: async (scopes: Scope[], from: number, through: number) =>
      callAndroid<HealthBatch>('health.read', { scopes, from, through }, 60000),
  }
}

export function setAndroidBackHandler(handler: (() => boolean) | undefined) {
  if (typeof window === 'undefined') return
  window.__limitbreakAndroidBack = handler
}

export function resetAndroidBridgeForTests() {
  for (const entry of pending.values()) clearTimeout(entry.timer)
  pending.clear()
  wired = false
  seq = 0
}
