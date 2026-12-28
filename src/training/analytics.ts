import { shift } from '../engine.ts'
import { groups } from './library.ts'
import { convert, movement, round, type Training, type Unit, type Workout } from './model.ts'

export type HeatCell = {
  date: string
  workouts: number
  sets: number
  level: 0 | 1 | 2 | 3 | 4
}

export function consistencyHeatmap(history: Workout[], today: string, weeks = 12): HeatCell[] {
  const totalDays = weeks * 7
  const byDate = new Map<string, { workouts: number; sets: number }>()
  for (const w of history) {
    const cur = byDate.get(w.date) ?? { workouts: 0, sets: 0 }
    cur.workouts += 1
    const workingSets = w.blocks.reduce(
      (n, b) => n + b.sets.filter((s) => s.done && s.kind !== 'warmup').length,
      0,
    )
    cur.sets += workingSets || (w.blocks.length ? 0 : 1)
    byDate.set(w.date, cur)
  }
  const cells: HeatCell[] = []
  for (let i = totalDays - 1; i >= 0; i--) {
    const d = shift(today, -i)
    const hit = byDate.get(d)
    const workouts = hit?.workouts ?? 0
    const sets = hit?.sets ?? 0
    const level: HeatCell['level'] =
      workouts === 0 ? 0 : sets >= 16 || workouts >= 2 ? 4 : sets >= 10 ? 3 : sets >= 5 ? 2 : 1
    cells.push({ date: d, workouts, sets, level })
  }
  return cells
}

export type MuscleBalance = {
  group: (typeof groups)[number]
  sets: number
  volume: number
}

export function muscleGroupVolume(
  t: Training,
  today: string,
  unit: Unit,
  days = 7,
): MuscleBalance[] {
  const since = shift(today, 1 - days)
  const map = new Map<(typeof groups)[number], { sets: number; volume: number }>()
  for (const w of t.history) {
    if (w.date < since || w.date > today) continue
    for (const b of w.blocks) {
      let group: (typeof groups)[number]
      try {
        group = movement(t, b.exercise).group
      } catch {
        continue
      }
      const working = b.sets.filter((s) => s.done && s.kind !== 'warmup')
      if (!working.length) continue
      const entry = map.get(group) ?? { sets: 0, volume: 0 }
      entry.sets += working.length
      entry.volume = round(
        entry.volume +
          working.reduce((sum, s) => sum + s.reps * convert(s.weight, w.unit, unit), 0),
      )
      map.set(group, entry)
    }
  }
  return groups
    .map((group) => ({ group, ...(map.get(group) ?? { sets: 0, volume: 0 }) }))
    .filter((row) => row.sets > 0)
    .sort((a, b) => b.sets - a.sets)
}

export type TrendPoint = { date: string; value: number; id: string }

export function movingAverage(points: TrendPoint[], windowDays = 7): TrendPoint[] {
  if (!points.length) return []
  const ordered = points.slice().sort((a, b) => a.date.localeCompare(b.date))
  return ordered.map((p, i) => {
    const start = shift(p.date, 1 - windowDays)
    let sum = 0
    let count = 0
    for (let j = i; j >= 0; j--) {
      if (ordered[j].date < start) break
      sum += ordered[j].value
      count++
    }
    return { date: p.date, value: round(sum / count), id: p.id + '-ma' }
  })
}

export function recoveryTrends(t: Training, unit: Unit, today: string, rangeDays = 0) {
  const since = rangeDays ? shift(today, 1 - rangeDays) : ''
  const inRange = (d: string) => (!since || d >= since) && d <= today

  const logs = t.logs
    .filter((x) => inRange(x.date))
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))

  const weight: TrendPoint[] = logs
    .filter((x) => x.mass > 0)
    .map((x) => ({
      date: x.date,
      value: round(convert(x.mass, x.unit, unit)),
      id: 'mass-' + x.date,
    }))

  const weightAverage = movingAverage(weight, 7)

  const waist: TrendPoint[] = logs
    .filter((x) => x.waist > 0)
    .map((x) => ({
      date: x.date,
      value: round(x.unit === unit ? x.waist : unit === 'kg' ? x.waist * 2.54 : x.waist / 2.54),
      id: 'waist-' + x.date,
    }))

  const sleepByDate = new Map<string, number>()
  for (const h of t.health) {
    if (inRange(h.date) && h.sleepMinutes && h.sleepMinutes > 0) {
      sleepByDate.set(h.date, round(h.sleepMinutes / 60))
    }
  }
  for (const x of logs) {
    if (x.sleep > 0) sleepByDate.set(x.date, x.sleep)
  }
  const sleep: TrendPoint[] = [...sleepByDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value, id: 'sleep-' + date }))

  const steps: TrendPoint[] = t.health
    .filter((h) => inRange(h.date) && h.steps !== undefined && h.steps > 0)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((h) => ({ date: h.date, value: h.steps!, id: 'steps-' + h.date }))

  const photos = logs
    .filter((x) => !!x.photo)
    .map((x) => ({
      date: x.date,
      photo: x.photo,
      mass: x.mass > 0 ? round(convert(x.mass, x.unit, unit)) : 0,
    }))

  return { weight, weightAverage, waist, sleep, steps, photos }
}
