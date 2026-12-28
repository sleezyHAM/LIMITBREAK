import { settleDuties } from './duties.ts'
import { blank, change, type Realm, type RealmCommand } from './realm/model.ts'
import {
  activity,
  nutritionReward,
  type Tier,
  tiers,
  tierLoss,
  penaltyCap,
  type Limits,
  workoutLoss,
  sharesOfLoss,
  keys,
  rules,
  earned,
  progress,
  missed,
  rates,
  priorPace,
  referenceXP,
  trackBase,
  subjectReference,
  type Branch,
  type Mode,
  type Period,
} from './rules.ts'
import {
  advance,
  expires,
  closeRun,
  period,
  planRisk,
  syncWorkoutGoal,
  recoveryWeek,
  planCommand,
  reverseRun,
  percentage,
  type Plan,
  type Run,
  type PlanAction,
} from './missions.ts'
import { newLearning, type Learning } from './knowledge/model.ts'
import { learn, reverseLearning, type LearningCommand } from './knowledge/actions.ts'
import { type Training, newTraining } from './training/model.ts'
import { train, programPlan, removeWorkout, type TrainingCommand } from './training/actions.ts'
export type Profile = {
  faith?: boolean
  separateCaps?: true
  name: string
  avatar: string
  goals: string[]
  units: 'Metric' | 'Imperial'
  baseline: string
  enabled: Branch[]
  created: boolean
  mode: Mode
  grace: number
  dayCap: number
  weekCap: number
  streaks: boolean
  haptics: boolean
  reduce: boolean
  starters: boolean
  rests: { from: string; to: string }[]
}
export type Commitment = {
  tier?: Tier
  id: string
  item: string
  period: Period
  due: string
  required: boolean
  grace: number
  loss: number
  dayCap: number
  weekCap: number
  excused: boolean
}
export const nutritionSkill = 'Nutrition habits'
export const nutritionChoices = ['Food', 'Drink', 'Both'] as const
export type NutritionChoice = (typeof nutritionChoices)[number]
export type Entry = {
  penaltyPeriod?: Period
  tier?: Tier
  missNumber?: number
  due?: string
  nutrition?: NutritionChoice
  id: string
  source: string
  at: number
  day: string
  kind: 'award' | 'penalty' | 'nutrition' | 'undo' | 'miss' | 'rest' | 'spend' | 'credit'
  item: string
  quest?: string
  xp: number
  curve?: 2 | 3 | 4 | 5
  subjectXP?: number
  baseXP?: number
  earnRate?: number
  coins: number
  branch: Branch
  axp: number
  skills: Record<string, number>
  planId?: string
  runKey?: string
  label?: string
  ref?: string
  personal?: string
  learning?: boolean
  subject?: string
}
export type Save = {
  realm: Realm
  learning: Learning
  training: Training
  plans: Plan[]
  profile: Profile
  commitments: Commitment[]
  ledger: Entry[]
}
export function fresh(): Save {
  return {
    realm: blank(),
    learning: newLearning(),
    training: newTraining(),
    profile: {
      created: false,
      name: 'Adventurer',
      avatar: '0',
      goals: [],
      units: 'Imperial',
      baseline: '',
      enabled: keys.slice(),
      mode: 'Balanced',
      grace: rules.grace,
      separateCaps: true,
      dayCap: rules.Balanced.dayCap,
      weekCap: rules.Balanced.weekCap,
      streaks: true,
      haptics: true,
      reduce: false,
      starters: true,
      rests: [],
    },
    plans: [],
    commitments: [],
    ledger: [],
  }
}
export function day(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function shift(date: string, days: number) {
  const d = new Date(date + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return day(d)
}
export function week(date: string) {
  return shift(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7))
}
export function deadline(q: Commitment) {
  return new Date(shift(q.due, 1) + 'T00:00:00').getTime() + q.grace * 3600000
}
export function resting(p: Profile, date: string) {
  return p.rests.some((r) => r.from <= date && date <= r.to)
}
export const skillKey = (b: Branch, s: string) => b + '/' + s
type Tracks = {
  attrs: Record<string, number>
  skills: Record<string, number>
  subjects: Record<string, number>
}
type Balances = Tracks & { previous: Tracks; beforePace?: Tracks }
export function totals(entries: Entry[], verify = false) {
  let xp = 0,
    coins = 0,
    gross = 0,
    lost = 0
  const attrs: Record<string, number> = {},
    skills: Record<string, number> = {}
  // The prefix before the first v2 event keeps its original level and partially filled bar.
  const subjects: Record<string, number> = {}
  let previous: Tracks | undefined
  let beforePace: Tracks | undefined
  const snapshot = () => ({ attrs: { ...attrs }, skills: { ...skills }, subjects: { ...subjects } })
  const daily = verify ? new Map<string, number>() : undefined
  const trackDays = new Map<string, number>()
  let legacyThrough: number | undefined
  let characterPace: typeof priorPace | undefined
  function upgrade() {
    // Retain prior level thresholds for established characters. Level 1 keeps all XP toward 500.
    const reached = progress(xp, 'character', legacyThrough ?? Infinity, priorPace).level
    return { standard: 0, oldThrough: reached > 1 ? reached : 0 }
  }
  const byId = new Map<string, Entry>()
  for (const e of entries) {
    byId.set(e.id, e)
    if (e.curve === 5) characterPace ??= upgrade()
    if (verify && characterPace && e.item !== 'coins' && e.curve !== 5)
      throw Error('Out-of-order XP versions')
    if ((e.curve ?? 0) >= 3) previous ??= snapshot()
    if ((e.curve ?? 0) >= 4) beforePace ??= snapshot()
    if (e.curve !== undefined && legacyThrough === undefined)
      legacyThrough = progress(xp, 'character', Infinity, priorPace).level
    const original = e.kind === 'undo' && e.ref ? byId.get(e.ref) : e
    if (verify && e.kind === 'nutrition') {
      const balances = { attrs, skills, subjects, previous: previous!, beforePace }
      const { physicalCost, skillCost } = nutritionTracks(balances, -e.xp)
      if (
        -e.xp > progress(xp, 'character', legacyThrough, characterPace ?? priorPace).within ||
        -e.axp > physicalCost ||
        -(e.skills[nutritionSkill] ?? 0) > skillCost
      )
        throw Error('Invalid check-in cost')
    }
    if (daily && e.kind === 'award') {
      const used = daily.get(e.day) ?? 0
      const base = e.baseXP ?? e.xp
      const trackUsed = trackDays.get(e.day) ?? 0
      const pool = e.curve === 5 ? trackBase(e.item, base) : base
      if ((e.curve ?? 0) >= 3 && previous) {
        const t = {
          attrs,
          skills,
          subjects,
          previous,
          beforePace: (e.curve ?? 0) >= 4 ? beforePace : undefined,
        }
        const names = Object.keys(e.skills)
        const value = distribution(t, e.branch, names, pool, trackUsed)
        const level = progress(xp, 'character', legacyThrough, characterPace ?? priorPace).level
        if (
          !names.length ||
          (e.curve === 5 &&
            (e.item === 'workout' || e.item.startsWith('hygiene-')) &&
            base !== activity(e.item).xp) ||
          e.xp !== earned(base, level, used, 'character', e.curve !== 5) ||
          e.earnRate !== rates(level).earn ||
          e.axp !== value.axp ||
          names.some((k) => value.skills[k] !== e.skills[k]) ||
          e.subjectXP !==
            (e.subject
              ? earned(base, subjectTrack(t, e.subject).level, trackUsed, 'skill')
              : undefined)
        )
          throw Error('Inconsistent XP award')
      }
      daily.set(e.day, used + base)
      trackDays.set(e.day, trackUsed + pool)
    } else if (daily && e.kind === 'undo' && original?.kind === 'award') {
      const oldBase = original.baseXP ?? original.xp
      trackDays.set(
        original.day,
        (trackDays.get(original.day) ?? 0) -
          (original.curve === 5 ? trackBase(original.item, oldBase) : oldBase),
      )
      daily.set(original.day, (daily.get(original.day) ?? 0) - (original.baseXP ?? original.xp))
    }
    xp += e.xp
    coins += e.coins
    if (e.kind === 'penalty') lost -= e.xp
    if (e.kind === 'award') gross += e.xp
    if (original?.subject && (e.kind === 'award' || e.kind === 'undo')) {
      const key = 'subject/' + original.subject
      subjects[key] =
        (subjects[key] ?? 0) + (e.kind === 'undo' ? -1 : 1) * (original.subjectXP ?? original.xp)
    }
    if (e.item === 'nutrition' && !e.axp && !Object.keys(e.skills).length) continue
    attrs[e.branch] = (attrs[e.branch] || 0) + e.axp
    for (const [name, value] of Object.entries(e.skills)) {
      const k = skillKey(e.branch, name)
      skills[k] = (skills[k] || 0) + value
    }
  }
  const undone = new Set(entries.filter((e) => e.kind === 'undo').map((e) => e.ref))
  for (const e of entries) {
    if (e.kind === 'award' && undone.has(e.id)) gross -= e.xp
    if (e.kind === 'nutrition' && !undone.has(e.id)) lost -= e.xp
  }
  legacyThrough ??= progress(xp, 'character', Infinity, priorPace).level
  characterPace ??= upgrade()
  return {
    xp,
    subjects,
    previous: previous ?? { attrs, skills, subjects },
    beforePace: beforePace ?? { attrs, skills, subjects },
    legacyThrough,
    characterPace,
    character: progress(xp, 'character', legacyThrough, characterPace),
    coins: Math.max(0, coins),
    adjustment: Math.max(0, -coins),
    gross,
    lost,
    attrs,
    skills,
  }
}
export function track(t: Balances, branch: Branch, name?: string) {
  const key = name ? skillKey(branch, name) : branch
  const type = name ? 'skill' : 'attribute'
  const field = name ? 'skills' : 'attrs'
  return trackLevel(t, field, key, type, referenceXP(branch, name))
}
export function subjectTrack(t: Balances, id: string) {
  const key = 'subject/' + id
  return trackLevel(t, 'subjects', key, 'skill', subjectReference)
}
function trackLevel(
  t: Balances,
  field: keyof Tracks,
  key: string,
  type: 'attribute' | 'skill',
  standard: number,
) {
  const before = t.previous[field][key] ?? 0
  const through = before ? progress(before, type, Infinity, priorPace).level : 1
  const atChange = t.beforePace?.[field][key] ?? 0
  // Keep an existing level and its partially filled bar unchanged. Untouched
  // tracks start at the current price, even on a save from an earlier release.
  const oldThrough = atChange > 0 ? progress(atChange, type, through, priorPace).level : 0
  const state = progress(
    t[field][key] ?? 0,
    type,
    through,
    t.beforePace ? { standard, oldThrough } : priorPace,
  )
  return { ...state, ...rates(state.level, type) }
}
// Split the shared activity budget before applying each skill's own rate.
export function distribution(
  t: Balances,
  branch: Branch,
  names: string[],
  base: number,
  used: number,
) {
  const axp = earned(base, track(t, branch).level, used, 'attribute')
  const skills: Record<string, number> = {}
  const pool = earned(base, 1, used, 'skill')
  names.forEach((name, i) => {
    const info = track(t, branch, name)
    const share = Math.floor(pool / names.length) + (i < pool % names.length ? 1 : 0)
    skills[name] =
      names.length === 1
        ? earned(base, info.level, used, 'skill')
        : share
          ? Math.max(1, Math.round((share * info.earn) / 100))
          : 0
  })
  return { axp, skills }
}
export function active(s: Save) {
  const undone = new Set(s.ledger.filter((e) => e.kind === 'undo').map((e) => e.ref))
  return s.ledger.filter((e) => e.kind !== 'undo' && !undone.has(e.id))
}
export function pending(s: Save) {
  const resolved = new Set(active(s).map((e) => e.quest))
  return s.commitments
    .filter((q) => !q.excused && !resolved.has(q.id))
    .sort((a, b) => deadline(a) - deadline(b))
}
export function streak(s: Save, item: string) {
  let n = 0
  for (const e of active(s))
    if (e.quest && e.item === item) {
      if (e.kind === 'award') n++
      if (e.kind === 'penalty') n = 0
    }
  return n
}
export function trackUsedToday(s: Save, date: string) {
  return active(s).reduce(
    (n, e) =>
      e.day === date && e.kind === 'award'
        ? n + (e.curve === 5 ? trackBase(e.item, e.baseXP ?? e.xp) : (e.baseXP ?? e.xp))
        : n,
    0,
  )
}
export function dailyBase(s: Save, date: string) {
  return active(s).reduce(
    (n, e) => (e.day === date && e.kind === 'award' ? n + (e.baseXP ?? e.xp) : n),
    0,
  )
}
export function priorMisses(
  entries: Entry[],
  due: string,
  ref: { planId?: string; item?: string },
) {
  if (!due) return 0
  const month = due.slice(0, 7)
  return entries.filter(
    (e) =>
      e.kind === 'penalty' &&
      e.tier &&
      e.xp < 0 &&
      e.due?.startsWith(month) &&
      (ref.planId ? e.planId === ref.planId : !e.planId && e.item === ref.item),
  ).length
}
export function risk(q: Commitment, p: Profile, level = 1, prior = 0) {
  return q.required && activity(q.item).eligible
    ? Math.min(
        q.loss,
        q.tier ? tierLoss(p.mode, q.tier, level, prior) : missed(p.mode, q.period, level),
        penaltyCap(q.period, p, q),
      )
    : 0
}
export function record(
  s: Save,
  now: Date,
  item: string,
  source: string,
  kind: Entry['kind'],
  amount: number,
  quest?: string,
  ref?: Entry,
  plan?: Plan,
  runKey?: string,
  studyId?: string,
  penalty?: { tier: Tier; due: string; missNumber: number },
) {
  const a = ref
      ? { branch: ref.branch, skills: Object.keys(ref.skills) }
      : plan
        ? { branch: plan.branch, skills: [plan.skill] }
        : activity(item),
    t = totals(s.ledger)
  const level = t.character.level
  const baseXP = kind === 'award' ? (item === 'workout' ? activity(item).xp : amount) : undefined
  const subject =
    studyId && item === 'study' ? s.learning.subjects.find((x) => x.id === studyId) : undefined
  const list = subject ? [subject.skill] : a.skills
  const used = baseXP === undefined ? 0 : dailyBase(s, day(now))
  const trackUsed = baseXP === undefined ? 0 : trackUsedToday(s, day(now))
  const award =
    baseXP === undefined
      ? undefined
      : distribution(t, a.branch, list, trackBase(item, baseXP), trackUsed)
  if (baseXP !== undefined) amount = earned(baseXP, level, used)
  const xp = Math.max(-t.xp, amount)
  const interval =
    kind === 'penalty'
      ? plan
        ? period(plan)
        : s.commitments.find((q) => q.id === quest)?.period
      : undefined
  // Character loss is the upper bound disclosed at acceptance, after caps and grace.
  const localLoss = (name?: string) =>
    penalty
      ? name
        ? sharesOfLoss(-xp).skill
        : sharesOfLoss(-xp).attribute
      : interval
        ? missed(
            s.profile.mode,
            interval,
            track(t, a.branch, name).level,
            name ? 'skill' : 'attribute',
          )
        : 0
  const axp =
    award?.axp ??
    Math.max(-(t.attrs[a.branch] || 0), ref ? -ref.axp : Math.max(amount, -localLoss()))
  const coins = ref
    ? -ref.coins
    : Math.max(0, Math.floor(xp / rules.perCoin)) + (plan && kind === 'award' ? plan.coins : 0)
  const skills: Record<string, number> = award?.skills ?? {}
  if (!award)
    list.forEach((name, i) => {
      const share =
        Math.floor(Math.abs(amount) / list.length) + (i < Math.abs(amount) % list.length ? 1 : 0)
      skills[name] = Math.max(
        -(t.skills[skillKey(a.branch, name)] || 0),
        ref ? -ref.skills[name] : -Math.min(share, localLoss(name)),
      )
    })
  s.ledger.push({
    id: 'tx-' + (s.ledger.length + 1),
    source,
    at: now.getTime(),
    day: day(now),
    item,
    branch: a.branch,
    kind,
    ...penalty,
    ...(interval ? { penaltyPeriod: interval } : {}),
    curve: 5,
    ...(subject
      ? {
          subject: subject.id,
          subjectXP: earned(baseXP ?? 0, subjectTrack(t, subject.id).level, trackUsed, 'skill'),
        }
      : {}),
    ...(baseXP === undefined ? {} : { baseXP, earnRate: rates(level).earn }),
    xp,
    axp,
    skills,
    coins,
    quest,
    ref: ref?.id,
    planId: plan?.id ?? ref?.planId,
    runKey: runKey ?? ref?.runKey,
    label: plan?.title ?? ref?.label,
  })
}
// Existing entries predate the cadence snapshot. Never rewrite a historical deduction.
function penaltyPeriod(s: Save, e: Entry): Period {
  if (e.penaltyPeriod) return e.penaltyPeriod
  if (e.planId) {
    const plan = s.plans.find((p) => p.id === e.planId)
    if (plan) return period(plan)
  }
  return s.commitments.find((q) => q.id === e.quest)?.period ?? 'daily'
}
export function remainingLoss(s: Save, date: string, terms: Limits, interval: Period) {
  let room = penaltyCap(interval, s.profile, terms)
  const start = interval === 'weekly' ? week(date) : date
  const end = interval === 'weekly' ? shift(start, 6) : date
  for (const e of active(s)) {
    if (e.day < start || e.day > end) continue
    if (e.kind !== 'nutrition' && e.kind !== 'penalty') continue
    if ((e.kind === 'nutrition' ? 'daily' : penaltyPeriod(s, e)) === interval) room += e.xp
  }
  return Math.max(0, room)
}
// The release before split caps stored both settings and accepted terms on-device.
function migrateLimits(s: Save) {
  if (s.profile.separateCaps) return
  const update = (limits: Limits) => {
    if (
      (limits.dayCap === 30 && limits.weekCap === 120) ||
      (limits.dayCap === 60 && limits.weekCap === 240)
    )
      limits.weekCap = rules.Balanced.weekCap
  }
  update(s.profile)
  for (const q of s.commitments) update(q)
  for (const p of s.plans) {
    update(p.terms)
    if (p.weeklyTraining) {
      // The old recurring ceiling was four times the base (levels and monthly repeats).
      if (p.terms.loss === tierLoss('Balanced', 'Critical', Infinity, 4))
        p.terms.loss = workoutLoss('Balanced')
      if (p.terms.loss === tierLoss('Hardcore', 'Critical', Infinity, 4))
        p.terms.loss = workoutLoss('Hardcore')
    }
  }
  s.profile.separateCaps = true
}
function nutritionTracks(t: Balances, cost: number) {
  const limit = Math.min(cost, rules.nutritionTrackLoss)
  return {
    physicalCost: Math.min(limit, track(t, 'physical').aboveFloor),
    skillCost: Math.min(limit, track(t, 'physical', nutritionSkill).aboveFloor),
  }
}
export function nutritionStatus(s: Save, date: string) {
  const current = active(s).find((e) => e.kind === 'nutrition' && e.day === date)
  const room = remainingLoss(s, date, s.profile, 'daily')
  const t = totals(s.ledger)
  const within = t.character.within
  const reason =
    s.profile.mode === 'Casual'
      ? 'Casual mode'
      : resting(s.profile, date)
        ? 'Planned rest'
        : !room
          ? 'Loss limit reached'
          : !within
            ? 'Level protected'
            : ''
  const cost = reason ? 0 : Math.min(rules.nutritionLoss, room, within)
  return { current, reason, cost, ...nutritionTracks(t, cost) }
}
// A reversal of an earlier award can already have absorbed part of a check-in at zero XP.
export function nutritionRefund(entries: Entry[], entry: Entry, end = entries.length) {
  return {
    character: refundable(entries, entry, end, (e) => e.xp),
    physical: refundable(entries, entry, end, (e) => (e.branch === 'physical' ? e.axp : 0)),
    skill: refundable(entries, entry, end, (e) =>
      e.branch === 'physical' ? (e.skills[nutritionSkill] ?? 0) : 0,
    ),
  }
}
function refundable(entries: Entry[], entry: Entry, end: number, value: (e: Entry) => number) {
  if (!value(entry)) return 0
  // Consume each shortfall once, starting with the most recent live check-in.
  const pending = new Map<string, number>()
  for (let i = Number(entry.id.slice(3)) - 1; i < end; i++) {
    const e = entries[i]
    if (e.kind === 'nutrition') pending.set(e.id, -value(e))
    if (e.kind !== 'undo' || !e.ref) continue
    if (e.item === 'nutrition') {
      pending.delete(e.ref)
      continue
    }
    const award = entries[Number(e.ref.slice(3)) - 1]
    let shortfall = (award ? value(award) : 0) + value(e)
    if (shortfall <= 0) continue
    for (const [key, cost] of Array.from(pending).reverse()) {
      const used = Math.min(shortfall, cost)
      pending.set(key, cost - used)
      shortfall -= used
      if (!shortfall) break
    }
  }
  return pending.get(entry.id) ?? 0
}
function nutritionEntry(
  s: Save,
  now: Date,
  choice: NutritionChoice,
  delta: ReturnType<typeof nutritionRefund>,
  ref?: Entry,
) {
  const date = day(now)
  s.ledger.push({
    id: 'tx-' + (s.ledger.length + 1),
    day: date,
    at: +now,
    curve: 5,
    item: 'nutrition',
    kind: ref ? 'undo' : 'nutrition',
    nutrition: choice,
    ref: ref?.id,
    label: 'Nutrition check-in · ' + choice,
    source: ref ? 'undo/' + ref.id : 'nutrition/' + date,
    branch: 'physical',
    xp: delta.character || 0,
    axp: delta.physical || 0,
    skills: delta.skill ? { [nutritionSkill]: delta.skill } : {},
    coins: 0,
  })
}
export function reconcile(s: Save, now: Date) {
  migrateLimits(s)
  if (s.realm.board?.required && settleDuties(s.realm.board, s.profile, now)) s.realm.revision++
  const p = s.profile
  const queue: { at: number; q?: Commitment; plan?: Plan; r?: Run }[] = pending(s).map((q) => ({
    at: deadline(q),
    q,
  }))
  for (const plan of s.plans) {
    if (plan.status !== 'Active') continue
    advance(plan, day(now))
    syncWorkoutGoal(s, plan, now)
    for (const r of plan.runs)
      if (r.result === 'Open' && expires(plan, r) <= +now)
        queue.push({ at: expires(plan, r), plan, r })
  }
  for (const { at, q, plan, r } of queue.sort((a, b) => a.at - b.at)) {
    if (at > +now) break
    const date = day(new Date(at))
    const isRest =
      (!!plan?.weeklyTraining && !!r && recoveryWeek(p, r)) ||
      resting(p, q?.due ?? r!.due) ||
      resting(p, date) ||
      (!!r && resting(p, r.key))
    const terms = q ?? plan!.terms
    const t = totals(s.ledger)
    const level = t.character.level
    const tier = q ? q.tier : plan!.tier
    const due = q?.due ?? r!.due
    const prior = tier ? priorMisses(s.ledger, due, q ? { item: q.item } : { planId: plan!.id }) : 0
    const possible = q ? risk(q, p, level, prior) : planRisk(plan!, p, level, prior)
    const eligible = q
      ? q.required && activity(q.item).eligible && q.loss > 0 && p.mode !== 'Casual'
      : possible > 0
    const cost =
      isRest || !possible
        ? 0
        : Math.max(
            0,
            Math.min(possible, remainingLoss(s, date, terms, q?.period ?? period(plan!)), t.xp),
          )
    const source = 'deadline/' + (q ? q.id : 'plan/' + plan!.id + '/' + r!.key)
    record(
      s,
      new Date(at),
      q?.item ?? 'plan',
      source,
      isRest ? 'rest' : eligible ? 'penalty' : 'miss',
      cost ? -cost : 0,
      q?.id,
      undefined,
      plan,
      r?.key,
      undefined,
      tier && !isRest && eligible ? { tier, due, missNumber: prior + 1 } : undefined,
    )
    if (plan && r) closeRun(plan, r, new Date(at), isRest ? 'Rest' : 'Missed')
  }
}
export type Command =
  | TrainingCommand
  | LearningCommand
  | RealmCommand
  | PlanAction
  | { type: 'profile'; profile: Profile }
  | {
      type: 'commit'
      id: string
      item: string
      due: string
      period: Period
      required: boolean
      tier?: Tier
    }
  | {
      type: 'log'
      item: string
      source: string
      subjectId?: string
      target?: { id: string; key: string; revision: number }
    }
  | {
      type: 'nutrition'
      day: string
      choice: NutritionChoice
      cost: number
      physicalCost: number
      skillCost: number
    }
  | { type: 'undo'; id: string }
  | { type: 'reschedule'; id: string; due?: string }
  | { type: 'tick' }

export function completeLinked(
  s: Save,
  now: Date,
  item: string,
  target?: { id: string; key: string },
) {
  for (const plan of s.plans.filter((p) => p.status === 'Active' && p.link === item)) {
    const r = plan.runs.find(
      (r) =>
        r.result === 'Open' &&
        (target?.id !== plan.id || target.key === r.key) &&
        (!item.startsWith('hygiene-') ||
          plan.rhythm !== 'Daily' ||
          target?.id === plan.id ||
          r.key === day(now)) &&
        (!plan.tasks.length || percentage(plan, r) === 100),
    )
    if (r) planCommand(s, { type: 'finish', id: plan.id, key: r.key, revision: plan.revision }, now)
  }
}
export function apply(s: Save, c: Command, now = new Date()) {
  const revision = s.realm.revision
  reconcile(s, now)
  if (c.type === 'realm' && c.revision === revision && revision !== s.realm.revision)
    c = { ...c, revision: s.realm.revision }
  if (c.type === 'nutrition') {
    const status = nutritionStatus(s, day(now))
    if (status.current) throw Error('Already checked in today.')
    if (
      c.day !== day(now) ||
      !nutritionChoices.includes(c.choice) ||
      status.cost !== c.cost ||
      status.physicalCost !== c.physicalCost ||
      status.skillCost !== c.skillCost
    )
      throw Error('The day or XP amount changed. Reopen the check-in to review it.')
    nutritionEntry(s, now, c.choice, {
      character: -status.cost,
      physical: -status.physicalCost,
      skill: -status.skillCost,
    })
    return
  }
  if (c.type === 'realm') return change(s, c, now)
  if ((c.type === 'log' || c.type === 'commit') && c.item === 'coins')
    throw Error('Use the reward shop.')
  if (c.type === 'learning') return learn(s, c, now)
  if ((c.type === 'log' || c.type === 'commit') && c.item === 'book')
    throw Error('Finish a book from your library.')
  if (c.type === 'training') {
    train(s, c, now)
    for (const plan of s.plans) syncWorkoutGoal(s, plan, now)
    return
  }
  if (
    ((c.type === 'check' || c.type === 'defer') && programPlan(s, c.id)) ||
    (c.type === 'publish' && programPlan(s, c.draft.id))
  )
    throw Error('Update this quest from Training.')
  if (
    c.type === 'publish' ||
    c.type === 'finish' ||
    c.type === 'check' ||
    c.type === 'status' ||
    c.type === 'defer'
  )
    return planCommand(s, c, now)
  const date = day(now),
    p = s.profile
  const validDue = (due: string) => due >= date && shift(due, 0) === due
  if (c.type === 'profile') {
    const next = c.profile
    const natural = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1000000
    const validDate = (v: string) =>
      typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && shift(v, 0) === v
    if (!next.name.trim() || next.name.length > 32 || !next.enabled.length)
      throw Error('Choose a name and at least one attribute.')
    if (
      !natural(next.grace) ||
      !natural(next.dayCap) ||
      !natural(next.weekCap) ||
      !next.rests.every((r) => validDate(r.from) && validDate(r.to) && r.from <= r.to)
    )
      throw Error('Check your game rules and rest dates.')
    if (next.mode === 'Casual' && s.realm.board?.required) {
      delete s.realm.board.required
      s.realm.revision++
    }
    s.profile = next
  }
  if (c.type === 'commit') {
    if (c.item.startsWith('hygiene-')) throw Error('Set daily commitments in Hygiene.')
    if (c.item === 'healthy') throw Error('Healthy eating is an optional daily check-in.')
    const a = activity(c.item)
    if (c.tier !== undefined && !tiers.includes(c.tier))
      throw Error('Choose a valid importance tier.')
    if (!validDue(c.due) || s.commitments.some((q) => q.id === c.id))
      throw Error('Check the deadline and try again.')
    if (c.required && !a.eligible) throw Error('This activity is always optional.')
    if (pending(s).some((q) => q.item === c.item))
      throw Error('This activity already has a commitment.')
    if (c.due === date && active(s).some((e) => e.source === date + '/' + c.item))
      throw Error('Already logged today. Pick a later deadline.')
    s.commitments.push({
      ...c,
      required: c.required && a.eligible,
      excused: false,
      loss: c.required
        ? c.tier
          ? tierLoss(
              p.mode,
              c.tier,
              totals(s.ledger).character.level,
              priorMisses(s.ledger, c.due, { item: c.item }),
            )
          : missed(p.mode, c.period, totals(s.ledger).character.level)
        : 0,
      dayCap: p.dayCap,
      weekCap: p.weekCap,
      grace: p.grace,
    })
  }
  if (c.type === 'reschedule') {
    const q = pending(s).find((q) => q.id === c.id)
    if (!q) throw Error('This commitment has already ended.')
    if (!c.due) q.excused = true
    else if (validDue(c.due)) q.due = c.due
    else throw Error('Choose today or a future date.')
  }
  if (c.type === 'log') {
    const a = activity(c.item)
    if (c.source !== date + '/' + a.id) throw Error('The day changed. Try again.')
    if (
      active(s).some(
        (e) =>
          e.source === c.source ||
          (c.item === 'workout' && e.item === 'workout' && e.kind === 'award' && e.day === date),
      )
    )
      throw Error('Already logged today.')
    if (
      nutritionReward(a.id) &&
      active(s).some((e) => e.day === date && e.kind === 'award' && nutritionReward(e.item))
    )
      throw Error('Nutrition XP already logged today. Review your entry in XP history.')
    if (
      a.id.startsWith('practice-') &&
      active(s).some(
        (e) => e.day === date && e.branch === a.branch && e.item.startsWith('practice-'),
      )
    )
      throw Error('Practice already logged for this attribute today.')
    const q = pending(s).find((q) => q.item === c.item)
    if (
      c.target &&
      !s.plans.some(
        (p) =>
          p.id === c.target!.id &&
          p.status === 'Active' &&
          p.revision === c.target!.revision &&
          p.link === c.item &&
          p.runs.some((r) => r.key === c.target!.key && r.result === 'Open'),
      )
    )
      throw Error('This occurrence changed. Reopen the quest.')
    record(
      s,
      now,
      c.item,
      c.source,
      'award',
      a.xp,
      q?.id,
      undefined,
      undefined,
      undefined,
      c.subjectId,
    )
    completeLinked(s, now, c.item, c.target)
    if (c.item === 'workout') for (const plan of s.plans) syncWorkoutGoal(s, plan, now)
  }
  if (c.type === 'undo') {
    const e = active(s).find((e) => e.id === c.id && (e.kind === 'award' || e.kind === 'nutrition'))
    if (e?.kind === 'nutrition')
      return nutritionEntry(s, now, e.nutrition!, nutritionRefund(s.ledger, e), e)
    if (!e) throw Error('This entry has already been reversed.')
    for (const p of s.plans) {
      const r = p.runs.find((x) => x.base === e.id)
      const bonus = r && active(s).find((x) => x.id === r.tx)
      if (bonus) {
        record(s, now, bonus.item, 'undo/' + bonus.id, 'undo', -bonus.xp, undefined, bonus)
        reverseRun(s, bonus)
      }
    }
    if (e.item === 'book') reverseLearning(s, e)
    if (e.item === 'workout') removeWorkout(s, e.id, now)
    record(s, now, e.item, 'undo/' + e.id, 'undo', -e.xp, e.quest, e)
    if (e.planId) reverseRun(s, e)
    if (e.item === 'workout') for (const plan of s.plans) syncWorkoutGoal(s, plan, now)
    reconcile(s, now)
  }
}
