import { androidPlayRestChime, isAndroidHost } from '../android.ts'
import { isDistanceMethod, isTimedMethod, type Exercise, type SetLine } from './library.ts'
import type { Unit } from './model.ts'

export type PlateBreakdown = {
  bar: number
  target: number
  loaded: number
  remainder: number
  perSide: Array<{ plate: number; count: number }>
}

const METRIC_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25]
const IMPERIAL_PLATES = [45, 35, 25, 10, 5, 2.5]

export const defaultBarWeight = (unit: Unit) => (unit === 'kg' ? 20 : 45)
export const smallestStep = (unit: Unit) => (unit === 'kg' ? 2.5 : 5)

export function calculatePlates(
  targetWeight: number,
  unit: Unit,
  barWeight = defaultBarWeight(unit),
): PlateBreakdown {
  const safeBar = Number.isFinite(barWeight) && barWeight >= 0 ? barWeight : defaultBarWeight(unit)
  const safeTarget = Number.isFinite(targetWeight) && targetWeight > 0 ? targetWeight : 0
  const plates = unit === 'kg' ? METRIC_PLATES : IMPERIAL_PLATES
  if (safeTarget <= safeBar) {
    return {
      bar: safeBar,
      target: safeTarget,
      loaded: Math.min(safeBar, safeTarget),
      remainder: 0,
      perSide: [],
    }
  }
  let sideLeft = (safeTarget - safeBar) / 2
  const perSide: Array<{ plate: number; count: number }> = []
  let addedPerSide = 0
  for (const plate of plates) {
    const count = Math.floor((sideLeft + 1e-6) / plate)
    if (count > 0) {
      perSide.push({ plate, count })
      addedPerSide += count * plate
      sideLeft -= count * plate
    }
  }
  const loaded = Math.round((safeBar + addedPerSide * 2) * 100) / 100
  const remainder = Math.round(Math.max(0, safeTarget - loaded) * 100) / 100
  return { bar: safeBar, target: safeTarget, loaded, remainder, perSide }
}

export function generateWarmupRamp(
  workingWeight: number,
  unit: Unit,
  barWeight = defaultBarWeight(unit),
): SetLine[] {
  if (!Number.isFinite(workingWeight) || workingWeight <= 0) return []
  const step = smallestStep(unit)
  const snap = (w: number) => Math.max(barWeight, Math.round(w / step) * step)
  const tiers: Array<[number, number]> = [
    [0.5, 8],
    [0.7, 5],
    [0.85, 2],
  ]
  const seen = new Set<number>()
  const out: SetLine[] = []
  for (const [ratio, reps] of tiers) {
    const load =
      workingWeight <= barWeight
        ? Math.round(workingWeight * ratio * 10) / 10
        : snap(workingWeight * ratio)
    if (load <= 0 || load >= workingWeight || seen.has(load)) continue
    seen.add(load)
    out.push({
      weight: load,
      reps,
      seconds: 0,
      rest: 60,
      done: false,
      kind: 'warmup',
    })
  }
  return out
}

export type ProgressionSuggestion = {
  summary: string
  sets: SetLine[]
}

export function suggestNextTarget(
  exercise: Exercise,
  prevSets: SetLine[],
  unit: Unit,
): ProgressionSuggestion | undefined {
  const working = prevSets.filter((s) => s.kind !== 'warmup')
  if (!working.length) return undefined

  if (isDistanceMethod(exercise.method)) {
    const sets = working.map((s) => ({
      ...s,
      distance: s.distance ? Math.round(s.distance * 1.05 * 100) / 100 : s.distance,
      done: false,
    }))
    return {
      summary: 'Optional progression: +5% distance at a steady pace.',
      sets,
    }
  }

  if (isTimedMethod(exercise.method)) {
    const sets = working.map((s) => ({
      ...s,
      seconds: Math.min(86400, Math.max(s.seconds + 5, Math.round(s.seconds * 1.1))),
      done: false,
    }))
    return {
      summary: 'Optional progression: +10% hold or interval time.',
      sets,
    }
  }

  if (exercise.method === 'Reps') {
    const sets = working.map((s) => ({ ...s, reps: s.reps + 1, done: false }))
    return {
      summary: 'Optional progression: +1 rep per working set.',
      sets,
    }
  }

  // Double progression for weighted lifts
  const minReps = Math.min(...working.map((s) => s.reps))
  const rpes = working.map((s) => s.rpe).filter((x): x is number => x !== undefined)
  const avgRpe = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : undefined
  const step = smallestStep(unit)

  if (exercise.method === 'Assisted bodyweight') {
    const ready = minReps >= 10 || (avgRpe !== undefined && avgRpe <= 7.5)
    if (ready && working.some((s) => s.weight >= step)) {
      const sets = working.map((s) => ({
        ...s,
        weight: Math.max(0, Math.round((s.weight - step) * 100) / 100),
        reps: Math.max(6, s.reps - 2),
        done: false,
      }))
      return {
        summary: `Optional progression: reduce assistance by ${step} ${unit}.`,
        sets,
      }
    }
    return {
      summary: 'Optional progression: +1 rep at the same assistance.',
      sets: working.map((s) => ({ ...s, reps: s.reps + 1, done: false })),
    }
  }

  const readyToAddLoad = minReps >= 10 || (avgRpe !== undefined && avgRpe <= 7.5)
  if (readyToAddLoad) {
    const nextReps = Math.max(5, minReps - 2)
    const sets = working.map((s) => ({
      ...s,
      weight: Math.round((s.weight + step) * 100) / 100,
      reps: Math.min(s.reps, nextReps),
      done: false,
    }))
    return {
      summary: `Optional double progression: +${step} ${unit} for ${nextReps}+ reps.`,
      sets,
    }
  }

  return {
    summary: 'Optional double progression: +1 rep per working set at the same weight.',
    sets: working.map((s) => ({ ...s, reps: s.reps + 1, done: false })),
  }
}

export function formatPace(distance: number | undefined, seconds: number, unit: Unit): string {
  if (!distance || distance <= 0 || seconds <= 0) return ''
  const secPerUnit = seconds / distance
  const mins = Math.floor(secPerUnit / 60)
  const rem = Math.round(secPerUnit % 60)
  const adjMins = rem === 60 ? mins + 1 : mins
  const adjRem = rem === 60 ? 0 : rem
  return `${adjMins}:${String(adjRem).padStart(2, '0')} /${unit === 'kg' ? 'km' : 'mi'}`
}

export function playRestChime() {
  if (isAndroidHost()) {
    void androidPlayRestChime()
    return
  }
  if (typeof window === 'undefined') return
  const Ctx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return
  try {
    const ctx = new Ctx()
    const now = ctx.currentTime
    for (const [offset, freq] of [
      [0, 660],
      [0.16, 880],
    ] as const) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + offset)
      gain.gain.setValueAtTime(0.001, now + offset)
      gain.gain.exponentialRampToValueAtTime(0.16, now + offset + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + offset)
      osc.stop(now + offset + 0.15)
    }
    setTimeout(() => void ctx.close().catch(() => {}), 380)
  } catch {
    /* Ignore browser autoplay restrictions. */
  }
}
