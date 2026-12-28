import { active, apply, day, pending, record, completeLinked, type Save } from '../engine.ts'
import { createDraft, newTask, planCommand, percentage, validDay } from '../missions.ts'
import { activity } from '../rules.ts'
import {
  equipment,
  library,
  starters,
  type Exercise,
  type Equipment,
  type Template,
} from './library.ts'
import {
  changedSets,
  check,
  checkExercise,
  checkTemplate,
  checkSession,
  checkProgram,
  checkLog,
  elapsed,
  isHealthOrigin,
  slots,
  unitOf,
  template,
  checkHealthDay,
  type CheckIn,
  type Program,
  type Session,
  type Workout,
  type Training,
} from './model.ts'
import { duplicate, healthProvider, matches, validateImport, type HealthBatch } from './health.ts'

export type WorkoutAction =
  | { op: 'exercise'; value: Exercise }
  | { op: 'exerciseNote'; exercise: string; note: string }
  | {
      op: 'preferences'
      gear: Equipment[]
      suggestions: boolean
      keepAwake?: boolean
      healthWrite?: boolean
    }
  | { op: 'template'; value: Template }
  | { op: 'program'; value: Program; major: boolean }
  | { op: 'reschedule'; key: string; date: string; template: string }
  | { op: 'archive'; id: string }
  | { op: 'session'; value: Session }
  | { op: 'discard' | 'finish'; id: string; version: number }
  | { op: 'correct'; value: Workout }
  | { op: 'remove'; id: string }
  | { op: 'checkin'; value: CheckIn }
  | { op: 'clearLog'; date: string }
  | { op: 'import'; value: HealthBatch }
  | { op: 'importExternal'; workouts: Workout[]; custom?: Exercise[] }
  | { op: 'forgetHealth' }
export type TrainingCommand = { type: 'training'; action: WorkoutAction; revision?: number }

const put = <T extends { id: string }>(list: T[], v: T) => {
  const i = list.findIndex((x) => x.id === v.id)
  if (i === -1) list.push(v)
  else list[i] = v
}
function createQuest(s: Save, p: Program, now: Date) {
  const draft = createDraft('Quest', day(now), 'physical')
  draft.category = 'Main'
  draft.title = p.name
  draft.xp = 500
  draft.description =
    'Complete the scheduled sessions in this ' +
    p.weeks +
    '-week training program. Each workout updates this checklist. No missed-workout penalties.'
  const scheduled = slots(p)
  for (let i = 0; i < p.weeks; i++) {
    const root = newTask('Week ' + (i + 1))
    root.milestone = true
    draft.tasks.push(root)
    for (const x of scheduled.filter((x) => x.week === i)) {
      const task = newTask(template(s.training, x.template).name, root.id)
      task.id = x.key
      task.due = x.date
      draft.tasks.push(task)
    }
  }
  planCommand(s, { type: 'publish', draft }, now)
  p.quest = draft.id
}
export function programPlan(s: Save, id: string) {
  return s.training.programs.find((x) => x.quest === id)
}
function mirror(s: Save, slot: string | undefined, done: boolean, now: Date) {
  if (!slot) return
  const program = s.training.programs.find((p) => slots(p).some((x) => x.key === slot))
  const plan = s.plans.find((p) => p.id === program?.quest)
  if (!plan) return
  const r = plan.runs[0]
  if (!done && r.tx) apply(s, { type: 'undo', id: r.tx }, now)
  r.checks = done ? [...new Set([...r.checks, slot])] : r.checks.filter((k) => k !== slot)
  plan.revision++
  plan.events.push({
    at: +now,
    message:
      (done ? 'Logged ' : 'Reversed ') +
      (plan.tasks.find((x) => x.id === slot)?.title ?? 'training') +
      ' · ' +
      percentage(plan, r) +
      '%',
  })
}
export function removeWorkout(s: Save, tx: string, now: Date) {
  const t = s.training,
    w = t.history.find((x) => x.tx === tx)
  if (!w) return
  mirror(s, w.slot, false, now)
  if (w.external) t.ignored.push(w.external)
  t.history = t.history.filter((x) => x.tx !== tx)
  t.revision++
}
function commit(s: Save, w: Workout, now: Date) {
  const t = s.training
  check(!t.history.some((x) => x.id === w.id), 'Workout already saved.')
  if (w.slot)
    check(!t.history.some((x) => x.slot === w.slot), 'That scheduled workout is already complete.')
  // A previously approved import may later receive full manual set details.
  const imported =
    w.origin === 'Manual' && t.history.find((x) => isHealthOrigin(x.origin) && matches(w, x))
  if (imported) {
    w.date = imported.date
    w.external = imported.external
    w.tx = imported.tx
    t.history = t.history.filter((x) => x.id !== imported.id)
  } else {
    const quick = active(s).find(
      (e) =>
        e.kind === 'award' &&
        e.item === 'workout' &&
        e.source === w.date + '/workout' &&
        !t.history.some((h) => h.tx === e.id),
    )
    if (quick) w.tx = quick.id
    else {
      const at = new Date(w.ended)
      const today = w.date === day(now)
      const q = today ? pending(s).find((q) => q.item === 'workout') : undefined
      record(s, at, 'workout', 'session/' + w.id, 'award', activity('workout').xp, q?.id)
      const e = s.ledger.at(-1)!
      w.tx = e.id
      e.label = w.name
      if (today) completeLinked(s, now, 'workout')
    }
  }
  t.history.push(w)
  mirror(s, w.slot, true, now)
}
function importHealth(s: Save, batch: HealthBatch, now: Date) {
  const t = s.training
  for (const d of batch.days) {
    checkHealthDay(d)
    check(d.date >= day(new Date(+now - 31 * 86400000)) && d.date <= day(now))
    const previous = t.health.find((x) => x.date === d.date)
    if (previous) Object.assign(previous, d)
    else t.health.push(d)
  }
  for (const x of batch.workouts) {
    validateImport(x, +now)
    check(x.started >= +now - 31 * 86400000)
    if (duplicate(t, x)) {
      if (!t.ignored.includes(x.uuid) && !t.history.some((w) => w.external === x.uuid))
        t.ignored.push(x.uuid)
      continue
    }
    const date = day(new Date(x.ended))
    check(validDay(date))
    const provider = healthProvider()
    const w: Workout = {
      // Keep external health identifiers out of the permanent XP transaction history.
      id: (provider === 'Health Connect' ? 'hc-' : 'hk-') + crypto.randomUUID(),
      name: provider + ' workout',
      goal: 'General fitness',
      unit: unitOf(s.profile),
      blocks: [],
      started: x.started,
      ended: x.ended,
      duration: x.seconds,
      external: x.uuid,
      date,
      origin: provider,
      tx: '',
      pausedAt: 0,
      pausedMs: 0,
      restEnd: 0,
      version: 1,
      notes: '',
    }
    commit(s, w, now)
  }
}
export function train(s: Save, cmd: TrainingCommand, now: Date) {
  const t = s.training,
    c = cmd.action
  if (cmd.revision !== undefined)
    check(cmd.revision === t.revision, 'Training data changed. Reopen the editor and try again.')
  switch (c.op) {
    case 'exercise': {
      const e = c.value
      checkExercise(e)
      check(
        ![...library, ...t.custom].some(
          (x) => x.id === e.id || x.name.toLowerCase() === e.name.trim().toLowerCase(),
        ),
        'Exercise already exists.',
      )
      t.custom.push({ ...e, name: e.name.trim() })
      break
    }
    case 'exerciseNote': {
      check(
        typeof c.exercise === 'string' &&
          /^[a-zA-Z0-9_-]{1,100}$/.test(c.exercise) &&
          typeof c.note === 'string' &&
          c.note.length <= 1000,
        'Keep exercise notes under 1,000 characters.',
      )
      const trimmed = c.note.trim()
      const notes = { ...(t.exerciseNotes ?? {}) }
      if (trimmed) notes[c.exercise] = trimmed
      else delete notes[c.exercise]
      t.exerciseNotes = Object.keys(notes).length ? notes : undefined
      break
    }
    case 'preferences':
      check(
        c.gear.every((e) => equipment.includes(e)) &&
          typeof c.suggestions === 'boolean' &&
          (c.keepAwake === undefined || typeof c.keepAwake === 'boolean') &&
          (c.healthWrite === undefined || typeof c.healthWrite === 'boolean'),
      )
      t.gear = c.gear
      t.suggestions = c.suggestions
      if (c.keepAwake !== undefined) t.keepAwake = c.keepAwake
      if (c.healthWrite !== undefined) t.healthWrite = c.healthWrite
      break
    case 'template':
      checkTemplate(t, c.value)
      check(!starters.some((x) => x.id === c.value.id))
      put(t.templates, { ...c.value, name: c.value.name.trim() })
      break
    case 'program': {
      const p = { ...c.value, quest: undefined }
      checkProgram(t, p)
      check(p.start >= day(now), 'Choose today or a future date.')
      check(!t.programs.some((x) => x.id === p.id), 'That program has already started.')
      if (c.major) createQuest(s, p, now)
      t.programs.push(p)
      break
    }
    case 'reschedule': {
      const slot = slotsFor(t, c.key)
      check(validDay(c.date) && c.date >= day(now), 'Choose today or a future training date.')
      check(
        !t.history.some((w) => w.slot === slot.key) && t.live?.slot !== slot.key,
        'Only unstarted sessions can be moved.',
      )
      const program = t.programs.find((p) => p.id === slot.program)!
      const chosen = template(t, c.template)
      program.changes = [
        ...(program.changes ?? []).filter((x) => x.key !== slot.key),
        { key: slot.key, date: c.date, template: chosen.id },
      ]
      const plan = s.plans.find((p) => p.id === program.quest)
      if (plan) {
        const task = plan.tasks.find((x) => x.id === slot.key)!
        task.due = c.date
        task.title = chosen.name
        plan.events.push({ at: +now, message: 'Scheduled ' + chosen.name + ' · ' + c.date })
        plan.revision++
      }
      break
    }
    case 'archive': {
      const program = t.programs.find((p) => p.id === c.id)
      check(program)
      check(!t.live?.slot?.startsWith(c.id + '_'), 'Finish or discard the active session first.')
      program.archived = !program.archived
      const p = s.plans.find((p) => p.id === program.quest)
      if (p) {
        p.status = program.archived ? 'Paused' : 'Active'
        p.revision++
      }
      break
    }
    case 'session': {
      const w = c.value
      checkSession(t, w)
      check(
        !t.history.some((h) => h.id === w.id || (!!w.slot && h.slot === w.slot)),
        'Workout already finished.',
      )
      check(
        t.live
          ? t.live.id === w.id &&
              t.live.version + 1 === w.version &&
              t.live.started === w.started &&
              t.live.slot === w.slot
          : w.version === 1,
        'This session changed in another tab. Reopen Training.',
      )
      if (w.slot) check(slotsFor(t, w.slot).date <= day(now), 'Training date has not arrived.')
      t.live = w
      break
    }
    case 'discard':
    case 'finish': {
      const a = t.live
      check(a && a.id === c.id && c.version === a.version, 'This session changed. Reopen Training.')
      if (c.op === 'finish') {
        const blocks = changedSets(a)
        check(blocks.length && a.name.trim(), 'Name the workout and complete at least one set.')
        check(+now >= a.started, 'Check the device clock.')
        commit(
          s,
          {
            ...a,
            name: a.name.trim(),
            date: day(now),
            duration: elapsed(a, +now),
            ended: +now,
            tx: '',
            blocks,
            origin: 'Manual',
            pausedAt: 0,
            restEnd: 0,
          },
          now,
        )
      }
      delete t.live
      break
    }
    case 'correct': {
      const v = c.value
      const w = t.history.find((x) => x.id === v.id)
      check(
        w && (w.origin === 'Manual' || w.origin === 'Imported') && w.version === v.version,
        'This session cannot be edited.',
      )
      const revised = {
        ...w,
        name: v.name.trim(),
        notes: v.notes,
        blocks: changedSets(v),
        version: w.version + 1,
      }
      checkSession(t, revised)
      check(
        revised.name && revised.blocks.length,
        'Keep at least one completed set or delete this session.',
      )
      put(t.history, revised)
      break
    }
    case 'remove': {
      const w = t.history.find((x) => x.id === c.id)
      check(w, 'Session no longer exists.')
      if (w.origin === 'Imported' && !w.tx) {
        t.history = t.history.filter((x) => x.id !== w.id)
      } else {
        apply(s, { type: 'undo', id: w.tx }, now)
      }
      break
    }
    case 'checkin':
      checkLog(c.value)
      check(c.value.date <= day(now), 'Choose today or a past day.')
      t.logs = [...t.logs.filter((x) => x.date !== c.value.date), c.value]
      break
    case 'clearLog':
      t.logs = t.logs.filter((x) => x.date !== c.date)
      break
    case 'import':
      importHealth(s, c.value, now)
      break
    case 'importExternal': {
      check(Array.isArray(c.workouts) && c.workouts.length > 0 && c.workouts.length <= 2000)
      const idMap = new Map<string, string>()
      for (const ex of c.custom ?? []) {
        checkExercise(ex)
        const existing = [...library, ...t.custom].find(
          (x) => x.id === ex.id || x.name.toLowerCase() === ex.name.trim().toLowerCase(),
        )
        if (existing) {
          idMap.set(ex.id, existing.id)
        } else {
          t.custom.push({ ...ex, name: ex.name.trim() })
        }
      }
      for (const raw of c.workouts) {
        const blocks = raw.blocks.map((b) => ({
          ...b,
          exercise: idMap.get(b.exercise) ?? b.exercise,
        }))
        const w: Workout = {
          ...raw,
          blocks,
          name: raw.name.trim(),
          origin: 'Imported',
          tx: '',
          pausedAt: 0,
          pausedMs: 0,
          restEnd: 0,
          version: 1,
        }
        checkSession(t, w)
        check(
          validDay(w.date) &&
            w.date <= day(now) &&
            w.ended >= w.started &&
            w.duration <= Math.ceil((w.ended - w.started) / 1000) &&
            w.blocks.length > 0 &&
            w.blocks.every((b) => b.sets.every((x) => x.done)),
          'Invalid imported workout.',
        )
        const dup = t.history.some(
          (x) =>
            x.id === w.id ||
            (x.date === w.date && x.name === w.name && Math.abs(x.started - w.started) < 60000),
        )
        if (!dup) t.history.push(w)
      }
      break
    }
    case 'forgetHealth':
      for (const w of [...t.history])
        if (isHealthOrigin(w.origin)) apply(s, { type: 'undo', id: w.tx }, now)
      for (const w of t.history) delete w.external
      t.ignored = []
      t.health = []
      break
  }
  t.revision++
}
function slotsFor(t: Training, key: string) {
  const x = t.programs
    .filter((p) => !p.archived)
    .flatMap(slots)
    .find((s) => s.key === key)
  check(x, 'Choose an active program.')
  return x
}
