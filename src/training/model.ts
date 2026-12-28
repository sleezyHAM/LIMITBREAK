import { shift, type Profile } from '../engine.ts'
import {
  equipment,
  groups,
  hasWeight,
  isDistanceMethod,
  isTimedMethod,
  library,
  methods,
  setKinds,
  starters,
  type Block,
  type Exercise,
  type Equipment,
  type SetLine,
  type Template,
} from './library.ts'
import { validDay } from '../missions.ts'

export type Unit = 'kg' | 'lb'
export type Program = {
  id: string
  name: string
  goal: string
  start: string
  weeks: number
  split: { weekday: number; template: string }[]
  changes?: { key: string; date: string; template: string }[]
  quest?: string
  archived: boolean
}
export type Session = Template & {
  started: number
  pausedAt: number
  pausedMs: number
  restEnd: number
  notes: string
  slot?: string
  version: number
}
export type Workout = Session & {
  date: string
  ended: number
  duration: number
  tx: string
  origin: 'Manual' | 'Apple Health' | 'Health Connect' | 'Imported'
  external?: string
}
export const isHealthOrigin = (origin: Workout['origin']) =>
  origin === 'Apple Health' || origin === 'Health Connect'
export type CheckIn = {
  date: string
  unit: Unit
  mass: number
  waist: number
  sleep: number
  water: number
  recovery: string
  rehab: string
  photo: string
}
export type HealthDay = {
  date: string
  steps?: number
  distanceMeters?: number
  sleepMinutes?: number
}
export type Training = {
  custom: Exercise[]
  templates: Template[]
  programs: Program[]
  live?: Session
  history: Workout[]
  gear: Equipment[]
  suggestions: boolean
  logs: CheckIn[]
  health: HealthDay[]
  ignored: string[]
  revision: number
  exerciseNotes?: Record<string, string>
  keepAwake?: boolean
  healthWrite?: boolean
}
export function newTraining(): Training {
  return {
    custom: [],
    templates: [],
    programs: [],
    history: [],
    gear: [],
    suggestions: false,
    logs: [],
    health: [],
    ignored: [],
    revision: 0,
  }
}
export const unitOf = (p: Profile): Unit => (p.units === 'Metric' ? 'kg' : 'lb')
export const round = (n: number) => Math.round(n * 100) / 100
export const convert = (n: number, from: Unit, to: Unit) =>
  from === to ? n : to === 'lb' ? n / 0.45359237 : n * 0.45359237
export const convertDistance = (n: number, from: Unit, to: Unit) =>
  from === to ? n : to === 'lb' ? n / 1.609344 : n * 1.609344
export const estimate1RM = (weight: number, reps: number) =>
  weight <= 0 || reps <= 0
    ? 0
    : reps === 1
      ? round(weight)
      : round(weight * (1 + Math.min(reps, 15) / 30))
export function movement(t: Training, id: string) {
  const e = library.find((x) => x.id === id) ?? t.custom.find((x) => x.id === id)
  if (!e) throw Error('Exercise not found.')
  return e
}
export function template(t: Training, id: string) {
  const plan = starters.find((x) => x.id === id) ?? t.templates.find((x) => x.id === id)
  if (!plan) throw Error('Template not found.')
  return plan
}
export function asUnit(p: Template, unit: Unit): Template {
  return {
    id: p.id,
    name: p.name,
    goal: p.goal,
    unit,
    blocks: p.blocks.map((b) => ({
      ...b,
      exercise: b.exercise,
      sets: b.sets.map((s) => ({
        ...s,
        weight: round(convert(s.weight, p.unit, unit)),
        ...(s.distance !== undefined
          ? { distance: round(convertDistance(s.distance, p.unit, unit)) }
          : {}),
        done: false,
      })),
    })),
  }
}
export function begin(base: Template, unit: Unit, now: number, slot?: string): Session {
  return {
    ...asUnit(base, unit),
    id: crypto.randomUUID(),
    started: now,
    pausedAt: 0,
    pausedMs: 0,
    restEnd: 0,
    notes: '',
    version: 1,
    slot,
  }
}
export const elapsed = (s: Session, now: number) =>
  Math.max(0, Math.floor(((s.pausedAt || now) - s.started - s.pausedMs) / 1000))
export function pause(s: Session, now: number): Session {
  if (s.pausedAt) {
    const diff = Math.max(0, now - s.pausedAt)
    return {
      ...s,
      pausedAt: 0,
      pausedMs: s.pausedMs + diff,
      restEnd: s.restEnd > s.pausedAt ? s.restEnd + diff : 0,
    }
  }
  return { ...s, pausedAt: now }
}
export const remaining = (s: Session, now: number) =>
  Math.max(0, Math.ceil((s.restEnd - (s.pausedAt || now)) / 1000))
export const duration = (sec: number) =>
  [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, Math.floor(sec % 60)]
    .slice(sec >= 3600 ? 0 : 1)
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
export const completed = (blocks: Block[]) => blocks.flatMap((b) => b.sets.filter((s) => s.done))
export const inputValid = (e: Exercise, s: SetLine) => {
  if (isDistanceMethod(e.method)) return (s.distance ?? 0) > 0 || s.seconds > 0
  if (e.method === 'Duration') return s.seconds > 0
  if (e.method === 'Weight & reps') return s.reps > 0 && s.weight > 0
  if (hasWeight(e.method)) return s.reps > 0 && s.weight >= 0
  return s.reps > 0
}
export function stats(w: Template, unit: Unit, id?: string) {
  const lines = completed(w.blocks.filter((b) => !id || b.exercise === id))
  const working = lines.filter((s) => s.kind !== 'warmup')
  return {
    sets: lines.length,
    reps: working.reduce((sum, s) => sum + s.reps, 0),
    seconds: lines.reduce((sum, s) => sum + s.seconds, 0),
    volume: round(working.reduce((sum, s) => sum + s.reps * convert(s.weight, w.unit, unit), 0)),
    load: round(Math.max(0, ...working.map((s) => convert(s.weight, w.unit, unit)))),
    bestReps: Math.max(0, ...working.map((s) => s.reps)),
    bestTime: Math.max(0, ...lines.map((s) => s.seconds)),
  }
}
export function workoutE1RM(w: Template, unit: Unit, id?: string) {
  const working = completed(w.blocks.filter((b) => !id || b.exercise === id)).filter(
    (s) => s.kind !== 'warmup' && s.weight > 0 && s.reps > 0,
  )
  return round(
    Math.max(0, ...working.map((s) => estimate1RM(convert(s.weight, w.unit, unit), s.reps))),
  )
}
export function workoutDistance(w: Template, unit: Unit, id?: string) {
  const lines = completed(w.blocks.filter((b) => !id || b.exercise === id))
  return round(lines.reduce((sum, s) => sum + convertDistance(s.distance ?? 0, w.unit, unit), 0))
}
export const metrics = {
  volume: 'Volume',
  load: 'Heaviest set',
  e1rm: 'Est. 1RM',
  distance: 'Distance',
  bestReps: 'Best set',
  bestTime: 'Longest interval',
  reps: 'Total reps',
  seconds: 'Total time',
  sets: 'Sets',
}
export type Metric = keyof typeof metrics
export const metricLabel = (key: Metric, unit: Unit) =>
  key === 'volume' || key === 'load' || key === 'e1rm'
    ? unit
    : key === 'distance'
      ? unit === 'kg'
        ? 'km'
        : 'mi'
      : key === 'bestTime' || key === 'seconds'
        ? 'sec'
        : key === 'sets'
          ? 'sets'
          : 'reps'
export function measures(e: Exercise): Metric[] {
  if (isDistanceMethod(e.method)) return ['distance', 'seconds', 'bestTime', 'sets']
  if (e.method === 'Duration') return ['seconds', 'bestTime', 'sets']
  if (e.method === 'Reps') return ['bestReps', 'reps', 'sets']
  return ['load', 'volume', 'e1rm', 'bestReps', 'reps', 'sets']
}
export const timeline = (t: Training, id: string, unit: Unit) =>
  t.history
    .map((w) => ({
      w,
      ...stats(w, unit, id),
      e1rm: workoutE1RM(w, unit, id),
      distance: workoutDistance(w, unit, id),
    }))
    .filter((x) => x.sets)
    .sort((a, b) => a.w.ended - b.w.ended)
export function records(t: Training, id: string, unit: Unit) {
  const rows = timeline(t, id, unit)
  return measures(movement(t, id)).map((key) => {
    const best = rows.reduce<(typeof rows)[number] | undefined>(
      (prev, row) => (!prev || prev[key] < row[key] ? row : prev),
      undefined,
    )
    return { key, value: best?.[key] ?? 0, date: best?.w.date, id: best?.w.id }
  })
}
export function newRecords(t: Training, w: Workout) {
  return w.blocks.flatMap((b) =>
    records(t, b.exercise, w.unit)
      .slice(0, 2)
      .filter((x) => x.id === w.id && x.value > 0)
      .map((x) => ({ ...x, exercise: b.exercise })),
  )
}
export function previous(t: Training, id: string, unit: Unit) {
  const row = timeline(t, id, unit).at(-1)
  return (
    row?.w.blocks
      .find((b) => b.exercise === id)
      ?.sets.filter((x) => x.done)
      .map((x) => ({
        ...x,
        weight: round(convert(x.weight, row.w.unit, unit)),
        ...(x.distance !== undefined
          ? { distance: round(convertDistance(x.distance, row.w.unit, unit)) }
          : {}),
      })) ?? []
  )
}
export function slots(p: Program) {
  const startDay = new Date(p.start + 'T12:00:00').getDay()
  return Array.from({ length: p.weeks }, (_, week) =>
    p.split.map((s) => {
      const date = shift(p.start, 7 * week + ((s.weekday - startDay + 7) % 7))
      const key = p.id + '_' + date
      const change = p.changes?.find((x) => x.key === key)
      return {
        key,
        program: p.id,
        date: change?.date ?? date,
        week,
        template: change?.template ?? s.template,
      }
    }),
  )
    .flat()
    .sort((a, b) => a.date.localeCompare(b.date))
}
export function schedule(t: Training) {
  return t.programs
    .filter((p) => !p.archived)
    .flatMap((p) =>
      slots(p).map((s) => ({
        ...s,
        name: p.name,
        session: t.history.find((w) => w.slot === s.key),
      })),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}
export const dueToday = (t: Training, date: string) =>
  schedule(t).filter((s) => s.date === date && !s.session)
export function changedSets(w: Session) {
  return w.blocks
    .map((b) => ({ ...b, sets: b.sets.filter((s) => s.done) }))
    .filter((b) => b.sets.length)
}
export function check(ok: unknown, msg = 'Invalid training data.'): asserts ok {
  if (!ok) throw Error(msg)
}
export const textOk = (v: string, max = 100) =>
  typeof v === 'string' && v.length <= max && v.trim().length > 0
const identity = (x: string) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(x)
const int = (n: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(n) && n >= 0 && n <= max
const quantity = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max
const unique = (ids: string[]) => new Set(ids).size === ids.length
export function checkExercise(e: Exercise) {
  check(
    identity(e.id) &&
      textOk(e.name) &&
      textOk(e.description, 1200) &&
      equipment.includes(e.equipment) &&
      groups.includes(e.group) &&
      methods.includes(e.method),
    'Give the exercise a name and description.',
  )
}
export function checkTemplate(t: Training, p: Template, live = false) {
  check(
    identity(p.id) &&
      typeof p.name === 'string' &&
      p.name.length <= 100 &&
      (live || p.name.trim()) &&
      textOk(p.goal) &&
      ['kg', 'lb'].includes(p.unit),
    'Check your workout name, goal and units.',
  )
  check(
    Array.isArray(p.blocks) &&
      (live || p.blocks.length) &&
      p.blocks.length <= 80 &&
      unique(p.blocks.map((b) => b.exercise)),
    'Include between 1 and 80 distinct exercises.',
  )
  for (const b of p.blocks) {
    const e = movement(t, b.exercise)
    check(
      b.superset === undefined ||
        (typeof b.superset === 'string' && /^[A-Z0-9_-]{1,16}$/.test(b.superset)),
      'Invalid superset label.',
    )
    check(
      Array.isArray(b.sets) && b.sets.length && b.sets.length <= 100,
      'Use 1–100 sets per exercise.',
    )
    for (const s of b.sets) {
      check(
        typeof s.done === 'boolean' &&
          int(s.reps, 100000) &&
          int(s.seconds, 86400) &&
          int(s.rest, 3600) &&
          quantity(s.weight, 100000) &&
          (s.distance === undefined || quantity(s.distance, 10000)) &&
          (s.kind === undefined || setKinds.includes(s.kind)) &&
          (s.rpe === undefined ||
            (Number.isFinite(s.rpe) &&
              s.rpe >= 6 &&
              s.rpe <= 10 &&
              Math.round(s.rpe * 2) === s.rpe * 2)),
        'Check your set values. Rest must be between 0 and 3,600 seconds.',
      )
      check(
        (hasWeight(e.method) || s.weight === 0) &&
          (isTimedMethod(e.method) ? s.reps === 0 : s.seconds === 0) &&
          (isDistanceMethod(e.method) || !s.distance),
        'Use the correct fields for this exercise.',
      )
      check(!s.done || inputValid(e, s), 'Enter the result before checking a set.')
    }
  }
}
export function checkProgram(t: Training, p: Program) {
  check(
    identity(p.id) &&
      textOk(p.name) &&
      textOk(p.goal) &&
      validDay(p.start) &&
      int(p.weeks, 36) &&
      p.weeks > 0 &&
      typeof p.archived === 'boolean',
    'Choose a program name, start date and 1–36 weeks.',
  )
  check(
    Array.isArray(p.split) &&
      p.split.length &&
      p.split.length <= 7 &&
      unique(p.split.map((s) => String(s.weekday))) &&
      p.split.every((s) => int(s.weekday, 6) && template(t, s.template)),
    'Add a template to at least one day.',
  )
  if (p.changes !== undefined) {
    check(
      Array.isArray(p.changes) &&
        p.changes.length <= p.weeks * p.split.length &&
        unique(p.changes.map((x) => x.key)),
    )
    const keys = new Set(slots({ ...p, changes: undefined }).map((x) => x.key))
    check(p.changes.every((x) => keys.has(x.key) && validDay(x.date) && template(t, x.template)))
  }
}
export function checkSession(t: Training, w: Session) {
  checkTemplate(t, w, true)
  check(
    int(w.started) &&
      Number.isFinite(new Date(w.started).getTime()) &&
      int(w.pausedAt) &&
      int(w.pausedMs) &&
      int(w.restEnd) &&
      int(w.version) &&
      typeof w.notes === 'string' &&
      w.notes.length <= 4000,
  )
  if (w.slot)
    check(
      t.programs.some((p) => slots(p).some((x) => x.key === w.slot)),
      'This session is no longer on the program.',
    )
}
export function checkLog(x: CheckIn) {
  check(
    validDay(x.date) &&
      ['lb', 'kg'].includes(x.unit) &&
      quantity(x.mass, 10000) &&
      quantity(x.waist, 1000) &&
      quantity(x.sleep, 24) &&
      quantity(x.water, 100000) &&
      typeof x.rehab === 'string' &&
      x.rehab.length <= 2000 &&
      typeof x.recovery === 'string' &&
      x.recovery.length <= 2000 &&
      typeof x.photo === 'string' &&
      x.photo.length < 2000000 &&
      (!x.photo || /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(x.photo)),
    'Check the date, measurements and photo size.',
  )
}
export function checkHealthDay(x: HealthDay) {
  check(
    validDay(x.date) &&
      (x.steps === undefined || int(x.steps)) &&
      (x.distanceMeters === undefined || quantity(x.distanceMeters, 1e8)) &&
      (x.sleepMinutes === undefined || quantity(x.sleepMinutes, 1560)),
  )
}
export function checkTraining(t: Training) {
  check(
    int(t.revision) &&
      typeof t.suggestions === 'boolean' &&
      (t.keepAwake === undefined || typeof t.keepAwake === 'boolean') &&
      (t.healthWrite === undefined || typeof t.healthWrite === 'boolean'),
  )
  if (t.exerciseNotes !== undefined) {
    check(
      t.exerciseNotes &&
        typeof t.exerciseNotes === 'object' &&
        !Array.isArray(t.exerciseNotes) &&
        Object.entries(t.exerciseNotes).every(
          ([k, v]) => identity(k) && typeof v === 'string' && v.length <= 1000,
        ),
    )
  }
  for (const list of [
    t.custom,
    t.templates,
    t.history,
    t.gear,
    t.ignored,
    t.health,
    t.programs,
    t.logs,
  ])
    check(Array.isArray(list))
  check(
    unique([...library, ...t.custom].map((x) => x.id)) &&
      unique([...starters, ...t.templates].map((x) => x.id)) &&
      unique(t.programs.map((x) => x.id)) &&
      unique(t.history.map((x) => x.id)),
  )
  check(
    unique(t.history.filter((x) => x.tx).map((x) => x.tx)) &&
      unique(t.history.flatMap((x) => (x.slot ? [x.slot] : []))) &&
      unique(t.history.flatMap((x) => (x.external ? [x.external] : []))),
  )
  check(
    unique(t.health.map((x) => x.date)) &&
      unique(t.logs.map((x) => x.date)) &&
      unique(t.programs.flatMap((p) => (p.quest ? [p.quest] : []))),
  )
  check(t.gear.every((e) => equipment.includes(e)) && t.ignored.every(identity))
  t.custom.forEach(checkExercise)
  t.templates.forEach((p) => checkTemplate(t, p))
  t.programs.forEach((p) => checkProgram(t, p))
  t.logs.forEach(checkLog)
  t.health.forEach(checkHealthDay)
  if (t.live) {
    checkSession(t, t.live)
    check(!t.history.some((w) => w.id === t.live!.id || (!!w.slot && w.slot === t.live!.slot)))
  }
  for (const w of t.history) {
    checkSession(t, w)
    check(
      validDay(w.date) &&
        textOk(w.name) &&
        int(w.ended) &&
        w.ended >= w.started &&
        int(w.duration) &&
        (w.origin === 'Imported' ? w.tx === '' : textOk(w.tx)) &&
        (!w.external || identity(w.external)),
    )
    check(w.duration <= Math.ceil((w.ended - w.started) / 1000))
    check(
      isHealthOrigin(w.origin)
        ? !!w.external &&
            (w.origin === 'Health Connect' ? w.id.startsWith('hc-') : w.id.startsWith('hk-')) &&
            !w.blocks.length &&
            w.duration > 0
        : (w.origin === 'Manual' || w.origin === 'Imported') &&
            w.blocks.length > 0 &&
            w.blocks.every((b) => b.sets.every((s) => s.done)),
    )
  }
}
