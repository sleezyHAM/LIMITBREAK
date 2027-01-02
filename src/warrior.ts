import { nutrients, summary, type FoodEntry, type Nutrient } from './food.ts'
import { validDay } from './missions.ts'
import type { Save } from './engine.ts'

export type Plan = Record<Nutrient, number> & {
  steps: number
  sleep: number
  birthday: string
  age: number
  year: number
  goals: [number, number][]
}
export type DayLog = {
  sleep?: number
  steps?: number
  weight?: number
  waist?: number
  fat?: number
  note?: string
  walk?: boolean
  photo?: boolean
  review?: boolean
  session?: 'Workout' | 'Recovery'
}
export type Warrior = { plan: Plan; days: Record<string, DayLog> }
export const goalFields = [...nutrients, 'steps', 'sleep'] as const
export const labels = {
  kcal: 'Calories',
  protein: 'Protein',
  carbs: 'Carbs',
  fat: 'Fat',
  steps: 'Steps',
  sleep: 'Sleep',
}
export const limits = {
  kcal: 30000,
  protein: 1500,
  carbs: 5000,
  fat: 2500,
  steps: 200000,
  sleep: 24,
}
export const initial = (today: string): Warrior => ({
  plan: {
    year: Number(today.slice(0, 4)),
    birthday: '',
    age: 0,
    goals: [],
    kcal: 2000,
    protein: 100,
    carbs: 250,
    fat: 60,
    steps: 7500,
    sleep: 8,
  },
  days: {},
})
export const monthKey = (p: Plan, i: number) => p.year + '-' + String(i + 1).padStart(2, '0')
export const delta = (a: string, b: string) =>
  Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
export const round = (n: number) => Math.round(n * 100) / 100
export const bounds = { weight: 2000, waist: 200, fat: 100, steps: 200000, sleep: 24 }
export const bodyFields = ['weight', 'fat', 'waist', 'steps', 'sleep'] as const
const numeric = (v: unknown, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max
function ensure(ok: unknown, message = 'Check the Warrior data.'): asserts ok {
  if (!ok) throw new Error(message)
}
export function checkWarrior(w: Warrior) {
  const p = w.plan
  ensure(p && Number.isInteger(p.year) && p.year >= 1900 && p.year <= 2200)
  ensure(
    (p.birthday === '' || (validDay(p.birthday) && Number(p.birthday.slice(0, 4)) === p.year)) &&
      Number.isInteger(p.age) &&
      numeric(p.age, 120),
    'Check the checkpoint date and age.',
  )
  ensure(
    goalFields.every((k) => numeric(p[k], limits[k]) && p[k] > 0),
    'Enter positive daily targets.',
  )
  ensure(
    Array.isArray(p.goals) &&
      (p.goals.length === 0 || p.goals.length === 12) &&
      p.goals.every(
        (g) => Array.isArray(g) && g.length === 2 && numeric(g[0], 2000) && numeric(g[1], 100),
      ),
    'Check monthly goals.',
  )
  ensure(w.days && typeof w.days === 'object' && !Array.isArray(w.days))
  for (const [date, row] of Object.entries(w.days)) {
    ensure(validDay(date) && !!row && typeof row === 'object' && !Array.isArray(row))
    for (const key of bodyFields) ensure(row[key] === undefined || numeric(row[key], bounds[key]))
    ensure(row.note === undefined || (typeof row.note === 'string' && row.note.length <= 2000))
    ensure(row.session === undefined || row.session === 'Workout' || row.session === 'Recovery')
    ensure(
      [row.review, row.photo, row.walk].every((x) => x === undefined || typeof x === 'boolean'),
    )
  }
}

// The diary owns nutrients. Training history and Health fill gaps in manually entered check-ins.
export type RecordDay = DayLog & { kcal?: number; protein?: number }
export function collect(s: Save) {
  const out: Record<string, RecordDay> = {}
  const at = (d: string): RecordDay => (out[d] ??= {})
  for (const x of s.training.health ?? []) {
    const r = at(x.date)
    if (x.steps !== undefined) r.steps = x.steps
    if (x.sleepMinutes !== undefined) r.sleep = round(x.sleepMinutes / 60)
  }
  for (const x of s.training.logs) {
    const r = at(x.date)
    if (x.mass) r.weight = round(x.mass * (x.unit === 'kg' ? 1 / 0.45359237 : 1))
    if (x.waist) r.waist = round(x.waist / (x.unit === 'kg' ? 2.54 : 1))
    if (x.sleep) r.sleep = x.sleep
    if (x.photo) r.photo = true
  }
  for (const [d, x] of Object.entries(s.realm.warrior?.days ?? {})) Object.assign(at(d), x)
  for (const w of s.training.history) at(w.date).session = 'Workout'
  const groups = new Map<string, FoodEntry[]>()
  for (const x of s.realm.foods ?? []) {
    if (!groups.has(x.date)) groups.set(x.date, [])
    groups.get(x.date)!.push(x)
  }
  for (const [d, list] of groups) {
    const [cal, protein] = summary(list)
    at(d).kcal = cal.value
    at(d).protein = protein.value
  }
  return out
}
export function missions(r: RecordDay) {
  return [
    r.kcal !== undefined,
    r.protein !== undefined,
    r.steps !== undefined,
    r.sleep !== undefined,
    !!r.session,
    !!r.review,
  ]
}
export const awards = [10, 10, 10, 10, 15, 20]
export const score = (r: RecordDay) => missions(r).reduce((n, b, i) => n + (b ? awards[i] : 0), 0)
export function season(rows: Record<string, RecordDay>, p: Plan, today: string) {
  const logged = Object.keys(rows)
    .filter((d) => d <= today)
    .sort()
  const dates = logged.filter((d) => d.startsWith(p.year + '-'))
  let xp = 0,
    streak = 0,
    best = 0,
    previous = '',
    full = 0,
    days = 0,
    lifts = 0,
    rest = 0
  for (const d of logged) {
    const value = score(rows[d])
    if (!value) continue
    xp += value
    days++
    if (value === 75) full++
    if (rows[d].session === 'Workout') lifts++
    if (rows[d].session === 'Recovery') rest++
    streak = previous && delta(d, previous) === 1 ? streak + 1 : 1
    best = Math.max(best, streak)
    previous = d
  }
  if (!previous || delta(today, previous) > 1) streak = 0
  return { dates, xp, level: 1 + Math.floor(xp / 500), streak, best, full, days, lifts, rest }
}

// Read only known fields from the original standalone backup. Keep dates that already have food intact.
export function transfer(text: string, s: Save, today: string) {
  const raw = JSON.parse(text)
  ensure(
    raw?.format === 'warrior-1' &&
      raw.plan &&
      raw.logs &&
      typeof raw.logs === 'object' &&
      !Array.isArray(raw.logs),
    'Select an exported Warrior JSON file.',
  )
  const a = raw.plan
  ensure(
    validDay(a.start) &&
      a.start.endsWith('-01-01') &&
      Array.isArray(a.goals) &&
      a.goals.length === 12,
    'Check the Warrior plan.',
  )
  const plan: Plan = {
    year: Number(a.start.slice(0, 4)),
    age: a.age,
    birthday: a.birthday,
    steps: a.steps,
    sleep: a.sleep,
    kcal: a.kcal,
    protein: a.protein,
    carbs: a.carbs ?? 230,
    fat: a.dietFat ?? 60,
    goals: a.goals,
  }
  const days = { ...s.realm.warrior?.days }
  const entries: FoodEntry[] = []
  const existing = new Set((s.realm.foods ?? []).map((f) => f.date))
  let skipped = 0
  for (const [d, rawRow] of Object.entries(raw.logs)) {
    ensure(
      validDay(d) && d <= today && rawRow && typeof rawRow === 'object' && !Array.isArray(rawRow),
      'Invalid or future log date.',
    )
    const row = rawRow as Record<string, any>
    const addition = Object.fromEntries(
      [...bodyFields, 'note', 'session', 'photo', 'review', 'walk']
        .filter((k) => row[k] !== undefined)
        .map((k) => [k, row[k]]),
    )
    if (Object.keys(addition).length) days[d] = { ...addition, ...days[d] }
    const list =
      row.foods ??
      ([row.kcal, row.protein, row.carbs, row.dietFat].some((v) => v !== undefined)
        ? [{ ...row, name: 'Manual totals', meal: 'Other', servings: 1 }]
        : [])
    ensure(Array.isArray(list))
    if (existing.has(d)) {
      skipped += list.length
      continue
    }
    for (const f of list) {
      ensure(
        f &&
          typeof f.name === 'string' &&
          f.name.trim() &&
          f.name.length <= 100 &&
          numeric(f.servings, 10000) &&
          f.servings >= 0.01,
      )
      const entry: FoodEntry = {
        id: crypto.randomUUID(),
        date: d,
        name: f.name,
        meal: ['Dinner', 'Lunch', 'Breakfast'].includes(f.meal) ? f.meal : 'Snack',
        kind: f.meal === 'Drink' ? 'Drink' : 'Food',
        servings: f.servings,
        time: '12:00',
        portion: '',
        notes: 'Imported from Warrior',
      }
      for (const k of nutrients) {
        const v = k === 'fat' ? f.dietFat : f[k]
        if (v !== undefined) {
          ensure(numeric(v, 1000000))
          entry[k] = v
        }
      }
      entries.push(entry)
    }
  }
  const value = { plan, days }
  checkWarrior(value)
  return { value, entries, skipped }
}
