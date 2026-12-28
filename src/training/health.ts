import { createAndroidHealthBridge, isAndroidHost } from '../android.ts'
import { day } from '../engine.ts'
import { check, checkHealthDay, type HealthDay, type Training } from './model.ts'
export const scopes = ['workouts', 'steps', 'distance', 'sleep'] as const
export type Scope = (typeof scopes)[number]
export type HealthProvider = 'Apple Health' | 'Health Connect'
export const healthProvider = (): HealthProvider =>
  isAndroidHost() ? 'Health Connect' : 'Apple Health'
export type HealthWorkout = { uuid: string; started: number; ended: number; seconds: number }
export type HealthBatch = { workouts: HealthWorkout[]; days: HealthDay[] }
export interface HealthBridge {
  available(): Promise<boolean>
  requestRead(scopes: Scope[]): Promise<void>
  read(scopes: Scope[], from: number, through: number): Promise<HealthBatch>
}
declare global {
  interface Window {
    limitbreakHealth?: HealthBridge
  }
}
export function validateImport(x: HealthWorkout, now: number) {
  check(
    typeof x.uuid === 'string' &&
      /^[a-zA-Z0-9_-]{1,90}$/.test(x.uuid) &&
      Number.isSafeInteger(x.started) &&
      x.started > 0 &&
      Number.isSafeInteger(x.ended) &&
      x.ended <= now &&
      x.started < x.ended &&
      Number.isInteger(x.seconds) &&
      x.seconds > 0 &&
      x.seconds <= Math.ceil((x.ended - x.started) / 1000),
    `${healthProvider()} returned invalid workout details.`,
  )
}
export async function reviewHealth(
  bridge: HealthBridge | undefined,
  selected: Scope[],
  consent: boolean,
  now = Date.now(),
): Promise<HealthBatch> {
  check(
    consent && selected.length && selected.every((s) => scopes.includes(s)),
    'Choose data types and allow read access first.',
  )
  check(
    bridge && (await bridge.available()),
    isAndroidHost()
      ? 'Health Connect is unavailable on this device.'
      : 'Apple Health requires the iOS app.',
  )
  await bridge.requestRead([...selected])
  const from = now - 30 * 86400000
  const raw = await bridge.read([...selected], from, now)
  const workouts = selected.includes('workouts')
    ? raw.workouts.map(({ uuid, started, ended, seconds }) => {
        const row = { uuid, started, ended, seconds }
        validateImport(row, now)
        check(started >= from)
        return row
      })
    : []
  const days = raw.days
    .map((x) => {
      check(
        x.date >= day(new Date(from)) && x.date <= day(new Date(now)),
        'Summary outside requested dates.',
      )
      const row: HealthDay = { date: x.date }
      if (selected.includes('steps') && x.steps !== undefined) row.steps = x.steps
      if (selected.includes('distance') && x.distanceMeters !== undefined)
        row.distanceMeters = x.distanceMeters
      if (selected.includes('sleep') && x.sleepMinutes !== undefined)
        row.sleepMinutes = x.sleepMinutes
      checkHealthDay(row)
      return row
    })
    .filter((d) => Object.keys(d).length > 1)
  const seen = new Set<string>()
  const distinct = workouts
    .sort((a, b) => b.seconds - a.seconds)
    .filter((x, i, rows) => {
      if (seen.has(x.uuid)) return false
      seen.add(x.uuid)
      return !rows.slice(0, i).some((y) => matches(y, x))
    })
  return { workouts: distinct.sort((a, b) => a.ended - b.ended), days }
}
export function duplicate(t: Training, x: HealthWorkout) {
  if (t.ignored.includes(x.uuid)) return true
  return t.history.some((w) => w.external === x.uuid || matches(w, x))
}
export function matches(
  a: { started: number; ended: number },
  b: { started: number; ended: number },
) {
  const overlap = Math.min(a.ended, b.ended) - Math.max(a.started, b.started)
  const shorter = Math.min(a.ended - a.started, b.ended - b.started)
  return (overlap > 0 && overlap >= shorter * 0.5) || Math.abs(a.started - b.started) <= 120000
}

// The web build exposes no Health bridge. Native iOS (HealthKit) and dedicated Android
// (Health Connect) hosts register a read-only bridge on the trusted origin.
export function installHealthBridge() {
  if (isAndroidHost()) {
    window.limitbreakHealth = createAndroidHealthBridge()
    return
  }
  if (location.protocol !== 'capacitor:' || location.hostname !== 'localhost') return
  const handler = (
    window as Window & {
      webkit?: {
        messageHandlers?: { limitbreakHealth?: { postMessage: (m: unknown) => Promise<unknown> } }
      }
    }
  ).webkit?.messageHandlers?.limitbreakHealth
  if (!handler) return
  window.limitbreakHealth = {
    available: async () => (await handler.postMessage({ method: 'available' })) === true,
    requestRead: async (scopes) => {
      await handler.postMessage({ method: 'requestRead', scopes })
    },
    read: async (scopes, from, through) =>
      (await handler.postMessage({ method: 'read', scopes, from, through })) as HealthBatch,
  }
}
