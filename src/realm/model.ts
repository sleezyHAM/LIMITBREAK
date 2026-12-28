import {
  setDutyTerms,
  type DutyTerms,
  emptyBoard,
  validateBoard,
  modifyBoard,
  type Board,
  type DutyAction,
} from '../duties.ts'
import { rules } from '../rules.ts'
import { type Rival, validRival, samePlayer } from '../rivals.ts'
import { day, week, active, apply, totals, type Entry, type Save } from '../engine.ts'

import {
  meals,
  nutrients,
  recipePerServing,
  type FoodEntry,
  type NutritionTargets,
  type SavedFood,
} from '../food.ts'
import { validDay } from '../missions.ts'

export const circles = ['Marriage', 'Fatherhood', 'Family'] as const
export const mindKinds = [
  'Check-in',
  'Journal',
  'Meditation',
  'Breathing',
  'Reflection',
  'Wellness goal',
] as const
export const financeKinds = [
  'Budget',
  'Savings',
  'Debt',
  'Net worth',
  'Business',
  'Education',
  'Financial milestone',
] as const
export const familyKinds = [
  'Plan',
  'Bucket list',
  'Important date',
  'Milestone',
  'Memory',
  'Profile',
] as const
export type Kind =
  (typeof mindKinds)[number] | (typeof financeKinds)[number] | (typeof familyKinds)[number]
export type FamilyTarget = { id: string; key: string; revision: number }
export type Log = {
  participants?: string[]
  id: string
  kind: Kind
  title: string
  date: string
  notes: string
  photo: string
  circle: (typeof circles)[number]
  mood: number
  energy: number
  stress: number
  minutes: number
  amount: number
  target: number
  done: boolean
}
export type Reward = {
  id: string
  name: string
  notes: string
  category: string
  cost: number
  budget: number
  photo: string
  available: boolean
}
export type Trophy = { id: string; title: string; icon: string; date: string }
export type Purchase = { tx: string; name: string; cost: number; date: string; reward: string }
export const practices = [
  'Daily prayer',
  'Church attendance',
  'Worship gathering',
  'Sacred reading',
  'Gratitude',
  'Community service',
  'Other practice',
] as const
export type Practice = (typeof practices)[number]
export type Devotion = { date: string; practice: Practice; notes: string; tx?: string }
export type Realm = {
  board?: Board
  devotions?: Devotion[]
  live?: import('../live.ts').Guild
  foods?: FoodEntry[]
  savedFoods?: SavedFood[]
  nutritionTargets?: NutritionTargets
  water?: Record<string, number>
  rivals?: Rival[]
  revision: number
  logs: Log[]
  rewards: Reward[]
  purchases: Purchase[]
  trophies: Trophy[]
  loadout: Record<string, string>
  currency: string
  sound: boolean
  alerts: boolean
  bonus: number
  cue?: string
}
export const blank = (): Realm => ({
  revision: 0,
  logs: [],
  rewards: [],
  purchases: [],
  trophies: [],
  loadout: {},
  currency: 'USD',
  sound: false,
  alerts: true,
  bonus: 0,
})
export const uid = () => crypto.randomUUID()
export const newLog = (kind: Kind, date: string): Log => ({
  id: uid(),
  kind,
  title: '',
  notes: '',
  date,
  photo: '',
  circle: 'Family',
  mood: 3,
  energy: 3,
  stress: 3,
  minutes: 0,
  amount: 0,
  target: 0,
  done: false,
})
export const newReward = (): Reward => ({
  id: uid(),
  name: '',
  notes: '',
  category: 'Leisure',
  cost: 50,
  budget: 0,
  photo: '',
  available: true,
})
export const currency = [
  'USD',
  'CAD',
  'GBP',
  'EUR',
  'AUD',
  'JPY',
  'INR',
  'MXN',
  'PHP',
  'BRL',
  'NZD',
  'ZAR',
]
export const icons = [
  'Crown',
  'Flame',
  'Gem',
  'Star',
  'Shield',
  'Heart',
  'Medal',
  'Sword',
  'Book',
  'Hammer',
]
export const trophies = [
  ['ascent', 'First Ascent', 'Crown', 'Earn ' + rules.character.base + ' lifetime XP'],
  ['iron', 'Iron Will', 'Hammer', 'Complete 100 workouts'],
  ['reader', 'Bookworm', 'Book', 'Finish 25 books'],
  ['steady', 'Unbreakable', 'Shield', 'Complete 100 planned routines'],
  ['learn', 'Scholar', 'Star', 'Study for 60 minutes'],
  ['create', 'The Creator', 'Sword', 'Complete your first project'],
  ['wealth', 'Generational Wealth', 'Gem', 'Record a personal financial milestone'],
  ['challenge', 'Trial by Fire', 'Flame', 'Complete a custom or boss challenge'],
  ['train', 'First Forge', 'Hammer', 'Complete a workout'],
  ['secret', 'Renaissance', 'Medal', 'Log activity in all seven attributes'],
  ['read', 'First Volume', 'Book', 'Finish a book'],
  ['path', 'Pathfinder', 'Star', 'Complete seven habits'],
] as const
export const gear = [
  ['Title', 'Vanguard', 'ascent'],
  ['Frame', 'Laurel', 'ascent'],
  ['Theme', 'Sapphire', 'read'],
  ['Outfit', 'Ranger', 'train'],
  ['Outfit', 'Arcanist', 'learn'],
  ['Outfit', 'Warlord', 'challenge'],
  ['Outfit', 'Paladin', 'secret'],
  ['Frame', 'Crimson', 'create'],
  ['Theme', 'Jade', 'path'],
  ['Title', 'Iron Will', 'iron'],
  ['Title', 'Loremaster', 'reader'],
  ['Emblem', 'Crown', 'ascent'],
  ['Emblem', 'Star', 'learn'],
  ['Emblem', 'Shield', 'steady'],
  ['Emblem', 'Gem', 'wealth'],
] as const
export type Action =
  | DutyAction
  | DutyTerms
  | {
      op: 'devotion'
      date: string
      practice: Practice
      notes: string
      mode: 'create' | 'edit' | 'remove'
    }
  | { op: 'guild'; guild?: import('../live.ts').Guild }
  | { op: 'rival'; score: Rival; remove?: boolean }
  | { op: 'food'; value: FoodEntry; saveToLibrary?: boolean }
  | { op: 'removeFood'; id: string }
  | { op: 'savedFood'; value: SavedFood }
  | { op: 'removeSavedFood'; id: string }
  | { op: 'nutritionTargets'; value: NutritionTargets }
  | { op: 'water'; date: string; totalMl: number }
  | { op: 'entry'; value: Log; credit: boolean; target?: FamilyTarget; newMembers?: Log[] }
  | { op: 'remove'; id: string }
  | { op: 'reward'; value: Reward }
  | { op: 'drop' | 'redeem'; id: string }
  | { op: 'custom'; title: string; icon: string }
  | { op: 'equip'; slot: string; name: string }
  | { op: 'prefs'; cue?: string; alerts: boolean; sound: boolean; bonus: number; currency: string }
export type RealmCommand = { type: 'realm'; action: Action; revision: number }
function check(x: unknown, msg = 'Invalid personal data.'): asserts x {
  if (!x) throw Error(msg)
}
const str = (x: string, max = 160) => typeof x === 'string' && x.length <= max
const id = (x: string) => str(x, 100) && /^[a-zA-Z0-9_-]+$/.test(x)
const photo = (x: string) =>
  str(x, 1800000) && (!x || /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(x))
const int = (n: number, max = 1000000) => Number.isSafeInteger(n) && n >= 0 && n <= max
const money = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1e12
const unique = (a: string[]) => a.length === new Set(a).size
export const isMind = (k: Kind) => mindKinds.some((x) => x === k)
export const isFin = (k: Kind) => financeKinds.some((x) => x === k)
function checkFood(x: FoodEntry) {
  check(
    id(x.id) && validDay(x.date) && str(x.time, 5) && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time),
    'Check the entry date and time.',
  )
  check(
    (x.kind === 'Food' || x.kind === 'Drink') &&
      meals.includes(x.meal) &&
      str(x.name, 100) &&
      x.name.trim() &&
      str(x.portion, 60) &&
      str(x.notes, 500),
    'Check the meal and item details.',
  )
  check(
    Number.isFinite(x.servings) && x.servings >= 0.01 && x.servings <= 10000,
    'Enter a serving count between 0.01 and 10,000.',
  )
  for (const k of nutrients) {
    const n = x[k]
    check(
      n === undefined || (Number.isFinite(n) && n >= 0 && n <= 1000000),
      'Check the nutrition values.',
    )
  }
}
function checkSavedFood(x: SavedFood) {
  check(
    id(x.id) &&
      (x.kind === 'Food' || x.kind === 'Drink') &&
      str(x.name, 100) &&
      x.name.trim() &&
      str(x.portion, 60) &&
      (x.notes === undefined || str(x.notes, 500)) &&
      (x.yieldServings === undefined ||
        (Number.isFinite(x.yieldServings) && x.yieldServings >= 0.01 && x.yieldServings <= 1000)),
    'Check the saved food or recipe details.',
  )
  for (const k of nutrients) {
    const n = x[k]
    check(
      n === undefined || (Number.isFinite(n) && n >= 0 && n <= 1000000),
      'Check the nutrition values.',
    )
  }
  if (x.ingredients !== undefined) {
    check(Array.isArray(x.ingredients) && x.ingredients.length <= 50)
    for (const ing of x.ingredients) {
      check(
        str(ing.name, 100) &&
          ing.name.trim() &&
          Number.isFinite(ing.servings) &&
          ing.servings >= 0.01 &&
          ing.servings <= 1000 &&
          (ing.portion === undefined || str(ing.portion, 60)),
        'Check each recipe ingredient.',
      )
      for (const k of nutrients) {
        const n = ing[k]
        check(
          n === undefined || (Number.isFinite(n) && n >= 0 && n <= 1000000),
          'Check ingredient nutrition values.',
        )
      }
    }
  }
}
function checkTargets(t: NutritionTargets) {
  check(t && typeof t === 'object' && !Array.isArray(t), 'Invalid nutrition targets.')
  for (const k of nutrients) {
    const n = t[k]
    check(
      n === undefined || (Number.isFinite(n) && n >= 0 && n <= 100000),
      'Check your macro targets.',
    )
  }
  check(
    t.waterMl === undefined || (Number.isFinite(t.waterMl) && t.waterMl >= 0 && t.waterMl <= 50000),
    'Check your daily water target.',
  )
}
export const canTag = (k: Kind) => k === 'Memory' || k === 'Plan' || k === 'Bucket list'
export function memoriesFor(logs: Log[], profileId: string) {
  return logs
    .filter((x) => x.kind === 'Memory' && x.participants?.includes(profileId))
    .sort((a, b) => b.date.localeCompare(a.date))
}
function checkParticipants(x: Log, profiles: Set<string>) {
  if (x.participants === undefined) return
  check(
    canTag(x.kind) &&
      Array.isArray(x.participants) &&
      unique(x.participants) &&
      x.participants.every((key) => profiles.has(key)),
    'Choose each person once from your family profiles.',
  )
}
export function checkLog(x: Log) {
  check(
    id(x.id) &&
      validDay(x.date) &&
      str(x.title) &&
      x.title.trim() &&
      str(x.notes, 16000) &&
      photo(x.photo) &&
      circles.includes(x.circle) &&
      typeof x.done === 'boolean' &&
      (isMind(x.kind) || isFin(x.kind) || familyKinds.some((k) => k === x.kind)),
    'Add a title and valid date.',
  )
  check(
    [x.energy, x.stress, x.mood].every((n) => int(n, 5) && n > 0) &&
      int(x.minutes, 1440) &&
      money(x.amount) &&
      money(x.target),
    'Check the ratings, time and amounts.',
  )
  if (x.kind === 'Journal' || x.kind === 'Reflection')
    check(x.notes.trim(), 'Write an entry before saving.')
  if (['Meditation', 'Breathing'].includes(x.kind)) check(x.minutes > 0, 'Enter the time spent.')
}
function checkReward(x: Reward) {
  check(
    id(x.id) &&
      str(x.name) &&
      x.name.trim() &&
      str(x.notes, 2000) &&
      str(x.category, 80) &&
      x.category.trim() &&
      int(x.cost) &&
      x.cost > 0 &&
      money(x.budget) &&
      photo(x.photo) &&
      typeof x.available === 'boolean',
    'Enter a name, category and a positive whole coin cost.',
  )
}
function checkPrefs(r: Pick<Realm, 'alerts' | 'bonus' | 'sound' | 'currency' | 'cue'>) {
  if (r.cue !== undefined)
    check(
      str(r.cue, 700000) && /^data:audio\/(wav|x-wav|mpeg|mp4);base64,[a-zA-Z0-9+/=]+$/.test(r.cue),
    )
  check(
    typeof r.alerts === 'boolean' &&
      typeof r.sound === 'boolean' &&
      int(r.bonus, 100) &&
      currency.includes(r.currency),
  )
}
export function checkRealm(s: Save) {
  const r = s.realm
  checkPrefs(r)
  if (r.board !== undefined) validateBoard(r.board)
  check(s.profile.faith === undefined || typeof s.profile.faith === 'boolean')
  if (r.devotions !== undefined) {
    check(Array.isArray(r.devotions))
    const dates = new Set<string>()
    for (const x of r.devotions) {
      check(validDay(x.date) && practices.includes(x.practice) && str(x.notes, 1200))
      if (x.tx !== undefined) {
        const row = s.ledger[Number(x.tx.slice(3)) - 1]
        check(
          !dates.has(x.date) &&
            row &&
            row.id === x.tx &&
            row.item === 'reflect' &&
            row.kind === 'award' &&
            !row.personal &&
            row.day === x.date,
        )
        dates.add(x.date)
      }
    }
    check(unique(r.devotions.map((x) => x.date + '/' + x.practice)))
  }
  check(
    int(r.revision, Number.MAX_SAFE_INTEGER) &&
      [r.logs, r.rewards, r.trophies, r.purchases].every(Array.isArray),
  )
  if (r.rivals !== undefined) {
    check(Array.isArray(r.rivals) && r.rivals.length <= 50 && r.rivals.every(validRival))
    check(
      r.rivals.every((row, i) => r.rivals!.findIndex((o) => samePlayer(row.name, o.name)) === i),
    )
  }
  if (r.foods !== undefined) {
    check(Array.isArray(r.foods))
    r.foods.forEach(checkFood)
    check(unique(r.foods.map((x) => x.id)))
  }
  if (r.savedFoods !== undefined) {
    check(Array.isArray(r.savedFoods) && r.savedFoods.length <= 500)
    r.savedFoods.forEach(checkSavedFood)
    check(unique(r.savedFoods.map((x) => x.id)))
  }
  if (r.nutritionTargets !== undefined) checkTargets(r.nutritionTargets)
  if (r.water !== undefined) {
    check(r.water && typeof r.water === 'object' && !Array.isArray(r.water))
    for (const [k, v] of Object.entries(r.water)) {
      check(validDay(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 50000)
    }
  }
  r.logs.forEach(checkLog)
  const profiles = new Set(r.logs.filter((x) => x.kind === 'Profile').map((x) => x.id))
  r.logs.forEach((x) => checkParticipants(x, profiles))
  r.rewards.forEach(checkReward)
  for (const list of [r.logs, r.trophies, r.rewards]) check(unique(list.map((x) => x.id)))
  for (const x of r.trophies)
    check(validDay(x.date) && id(x.id) && icons.includes(x.icon) && str(x.title) && x.title.trim())
  check(r.loadout && typeof r.loadout === 'object' && !Array.isArray(r.loadout))
  for (const [slot, name] of Object.entries(r.loadout))
    check(gear.some(([k, n, t]) => k === slot && n === name && r.trophies.some((x) => x.id === t)))
  check(unique(r.purchases.map((x) => x.tx)))
  for (const e of active(s))
    if (e.personal)
      check(r.logs.some((x) => x.id === e.personal && creditFor(x) === e.item && x.date === e.day))
  let spent = 0,
    credits = 0
  for (const e of s.ledger) {
    if (e.kind === 'spend' || e.kind === 'credit') {
      check(
        e.item === 'coins' &&
          !e.xp &&
          !e.axp &&
          !e.ref &&
          !e.planId &&
          !Object.keys(e.skills).length &&
          str(e.label ?? '', 220),
      )
      if (e.kind === 'spend') {
        const p = r.purchases.find((x) => x.tx === e.id)
        check(
          p &&
            id(p.reward) &&
            e.source === 'redeem/' + e.id &&
            str(p.name) &&
            p.date === e.day &&
            e.coins === -p.cost &&
            p.cost > 0 &&
            credits >= p.cost,
        )
        spent++
      } else
        check(
          e.coins > 0 &&
            e.coins <= 100 &&
            r.trophies.some((x) => x.date === e.day && e.source === 'trophy/' + x.id),
        )
    }
    credits += e.coins
  }
  check(spent === r.purchases.length)
}
function currencyEvent(s: Save, now: Date, label: string, coins: number, trophy?: string) {
  const id = 'tx-' + (s.ledger.length + 1)
  const row: Entry = {
    id,
    kind: trophy ? 'credit' : 'spend',
    source: trophy ? 'trophy/' + trophy : 'redeem/' + id,
    item: 'coins',
    at: +now,
    day: day(now),
    label,
    coins,
    skills: {},
    branch: 'discipline',
    xp: 0,
    axp: 0,
  }
  s.ledger.push(row)
  return id
}
export function awardTrophies(s: Save, now: Date) {
  const r = s.realm,
    a = active(s).filter((e) => e.kind === 'award'),
    habits = s.plans
      .filter((p) => p.kind === 'Habit')
      .flatMap((p) => p.runs)
      .filter((x) => x.result === 'Completed').length
  const has = (f: (p: Save['plans'][number]) => boolean) =>
    s.plans.some((p) => f(p) && p.runs.some((x) => x.result === 'Completed'))
  const n = a.filter((x) => x.item === 'workout').length,
    books = a.filter((x) => x.item === 'book').length
  const met: Record<string, boolean> = {
    ascent: totals(s.ledger).gross >= rules.character.base,
    train: n >= 1,
    iron: n >= 100,
    reader: books >= 25,
    read: books >= 1,
    steady: habits + a.filter((x) => x.item === 'routine').length >= 100,
    path: habits >= 7,
    learn:
      s.learning.sessions
        .filter((x) => s.learning.subjects.some((y) => y.id === x.target))
        .reduce((n, x) => n + x.seconds, 0) >= 3600,
    create: has((p) => p.kind === 'Project'),
    wealth: r.logs.some((x) => x.kind === 'Financial milestone' && x.done),
    challenge: has((p) => p.category === 'Boss' || p.category === 'Custom challenge'),
    secret: new Set(a.filter((e) => e.xp > 0).map((e) => e.branch)).size === 7,
  }
  for (const [id, title, icon] of trophies)
    if (met[id] && !r.trophies.some((x) => x.id === id)) {
      r.trophies.push({ id, title, icon, date: day(now) })
      if (r.bonus && id !== 'wealth') currencyEvent(s, now, 'Trophy · ' + title, r.bonus, id)
      r.revision++
    }
}
export function creditFor(x: Log) {
  if (x.kind === 'Journal') return 'journal'
  if (['Check-in', 'Meditation', 'Breathing', 'Reflection'].includes(x.kind)) return 'reflect'
  if (x.kind === 'Budget' || x.kind === 'Education') return 'budget'
  if (x.kind === 'Memory') return 'family'
  return ''
}
function put<T extends { id: string }>(a: T[], x: T) {
  const i = a.findIndex((y) => y.id === x.id)
  if (i < 0) a.push(x)
  else a[i] = x
}
export function change(s: Save, cmd: RealmCommand, now: Date) {
  const r = s.realm,
    c = cmd.action,
    d = day(now)
  check(cmd.revision === r.revision, 'The save changed. Reopen this screen.')
  switch (c.op) {
    case 'dailyFive': {
      const board = r.board ?? emptyBoard()
      setDutyTerms(board, c, s.profile, d)
      r.board = board
      break
    }
    case 'duty': {
      const board = r.board ?? emptyBoard()
      modifyBoard(board, c, d, +now)
      r.board = board
      break
    }
    case 'devotion': {
      check(s.profile.faith, 'Enable Faith & Religion in Settings first.')
      check(
        validDay(c.date) && c.date <= d && practices.includes(c.practice) && str(c.notes, 1200),
        'Check the practice, date and notes.',
      )
      const rows = r.devotions ?? []
      const existing = rows.find((x) => x.practice === c.practice && x.date === c.date)
      if (c.mode === 'create') {
        check(!existing, 'This practice is already logged for this date.')
        const entry: Devotion = { date: c.date, practice: c.practice, notes: c.notes.trim() }
        const source = d + '/reflect'
        // Use the same daily participation event as Sanctuary. Never create a commitment.
        if (
          c.date === d &&
          s.profile.enabled.includes('mental') &&
          !rows.some((x) => x.date === d) &&
          !active(s).some((e) => e.source === source)
        ) {
          apply(s, { type: 'log', item: 'reflect', source }, now)
          entry.tx = active(s).find((e) => e.source === source)?.id
        }
        r.devotions = [entry, ...rows]
      } else {
        check(existing, 'This entry has already changed.')
        if (c.mode === 'edit') existing.notes = c.notes.trim()
        else {
          check(c.mode === 'remove')
          r.devotions = rows.filter((x) => x !== existing)
          const other = r.devotions.find((x) => x.date === c.date)
          if (existing.tx && active(s).some((e) => e.id === existing.tx)) {
            if (other) other.tx = existing.tx
            else apply(s, { type: 'undo', id: existing.tx }, now)
          }
        }
      }
      break
    }
    case 'guild': {
      if (c.guild) r.live = structuredClone(c.guild)
      else delete r.live
      break
    }
    case 'rival': {
      const row = c.score
      check(validRival(row) && row.start === week(d), 'Only current-week scores are accepted.')
      const kept = (r.rivals ?? []).filter(
        (x) => x.start === row.start && !samePlayer(row.name, x.name),
      )
      check(
        c.remove || kept.length < 50,
        'Your board holds 50 friends. Remove a score to make room.',
      )
      r.rivals = c.remove ? kept : [...kept, row]
      break
    }
    case 'food': {
      const x = c.value
      checkFood(x)
      check(x.date <= d, 'Select today or a past date.')
      r.foods = [x, ...(r.foods ?? []).filter((y) => y.id !== x.id)]
      if (c.saveToLibrary) {
        const libItem: SavedFood = {
          id: uid(),
          name: x.name.trim(),
          kind: x.kind,
          portion: x.portion.trim(),
          notes: x.notes,
          ...(x.kcal !== undefined ? { kcal: x.kcal } : {}),
          ...(x.protein !== undefined ? { protein: x.protein } : {}),
          ...(x.carbs !== undefined ? { carbs: x.carbs } : {}),
          ...(x.fat !== undefined ? { fat: x.fat } : {}),
        }
        checkSavedFood(libItem)
        const existing = (r.savedFoods ?? []).filter(
          (y) => y.name.toLowerCase() !== libItem.name.toLowerCase(),
        )
        check(existing.length < 500, 'Saved food library limit reached.')
        r.savedFoods = [libItem, ...existing]
      }
      break
    }
    case 'removeFood':
      check(r.foods && r.foods.some((x) => x.id === c.id), 'Entry already removed.')
      r.foods = r.foods.filter((x) => x.id !== c.id)
      break
    case 'savedFood': {
      const x = { ...c.value, name: c.value.name.trim(), portion: c.value.portion.trim() }
      if (x.ingredients && x.ingredients.length > 0) {
        const computed = recipePerServing(x.ingredients, x.yieldServings ?? 1)
        for (const key of nutrients) {
          if (computed[key] !== undefined) x[key] = computed[key]
          else delete x[key]
        }
      }
      checkSavedFood(x)
      const list = (r.savedFoods ?? []).filter((y) => y.id !== x.id)
      check(list.length < 500, 'Saved food library limit reached.')
      r.savedFoods = [x, ...list]
      break
    }
    case 'removeSavedFood':
      check(r.savedFoods && r.savedFoods.some((x) => x.id === c.id), 'Saved food already removed.')
      r.savedFoods = r.savedFoods.filter((x) => x.id !== c.id)
      break
    case 'nutritionTargets': {
      checkTargets(c.value)
      const cleaned: NutritionTargets = {}
      for (const k of [...nutrients, 'waterMl'] as const) {
        const val = c.value[k]
        if (val !== undefined && val > 0) cleaned[k] = val
      }
      r.nutritionTargets = Object.keys(cleaned).length ? cleaned : undefined
      break
    }
    case 'water': {
      check(
        validDay(c.date) &&
          c.date <= d &&
          typeof c.totalMl === 'number' &&
          Number.isFinite(c.totalMl) &&
          c.totalMl >= 0 &&
          c.totalMl <= 50000,
        'Enter a valid daily water total.',
      )
      const next = { ...(r.water ?? {}) }
      const rounded = Math.round(c.totalMl)
      if (rounded > 0) next[c.date] = rounded
      else delete next[c.date]
      r.water = Object.keys(next).length ? next : undefined
      break
    }
    case 'entry': {
      const x = c.value
      checkLog(x)
      const added = c.newMembers ?? []
      const profiles = new Set(r.logs.filter((p) => p.kind === 'Profile').map((p) => p.id))
      for (const person of added) {
        checkLog(person)
        check(
          person.kind === 'Profile' &&
            person.participants === undefined &&
            x.participants?.includes(person.id) &&
            person.id !== x.id &&
            !profiles.has(person.id) &&
            !r.logs.some((y) => y.id === person.id),
          'Check the new family profile.',
        )
        profiles.add(person.id)
      }
      checkParticipants(x, profiles)
      const prev = r.logs.find((y) => y.id === x.id)
      if (prev && prev.date !== x.date)
        check(
          !active(s).some((e) => e.personal === x.id),
          'Undo the linked activity before changing its date.',
        )
      if (prev)
        check(
          prev.kind === x.kind ||
            (['Plan', 'Bucket list'].includes(prev.kind) && x.kind === 'Memory'),
        )
      if (x.kind === 'Check-in')
        check(
          !r.logs.some((y) => y.id !== x.id && y.date === x.date && y.kind === x.kind),
          'Edit the existing check-in for this date.',
        )
      if ((isMind(x.kind) && x.kind !== 'Wellness goal') || x.kind === 'Memory')
        check(x.date <= d, 'Choose today or a past day.')
      if (x.kind === 'Budget')
        check(
          !r.logs.some(
            (y) =>
              y.id !== x.id &&
              y.kind === 'Budget' &&
              y.date.slice(0, 7) === x.date.slice(0, 7) &&
              y.title.toLowerCase() === x.title.toLowerCase(),
          ),
          'Edit the existing budget category for this month.',
        )
      const item = creditFor(x)
      if (c.target)
        check(
          c.credit && item === 'family' && !active(s).some((e) => e.source === d + '/family'),
          'Family time already logged. Reopen the quest.',
        )
      if (c.credit) {
        check(
          item && x.date === d && (!prev || prev.kind !== x.kind),
          'Only new activities today can be credited.',
        )
        if (!active(s).some((e) => e.source === d + '/' + item)) {
          apply(s, { type: 'log', item, source: d + '/' + item, target: c.target }, now)
          const e = s.ledger.find(
            (e) =>
              e.source === d + '/' + item &&
              e.kind === 'award' &&
              !s.ledger.some((y) => y.ref === e.id),
          )!
          e.personal = x.id
        }
      }
      r.logs.push(...added)
      put(r.logs, x)
      break
    }
    case 'remove': {
      const e = active(s).find((x) => x.personal === c.id)
      if (e) apply(s, { type: 'undo', id: e.id }, now)
      r.logs = r.logs
        .filter((x) => x.id !== c.id)
        .map((x) =>
          x.participants?.includes(c.id)
            ? { ...x, participants: x.participants.filter((id) => id !== c.id) }
            : x,
        )
      break
    }
    case 'reward':
      checkReward(c.value)
      put(r.rewards, c.value)
      break
    case 'drop':
      r.rewards = r.rewards.filter((x) => x.id !== c.id)
      break
    case 'redeem': {
      const x = r.rewards.find((x) => x.id === c.id)
      check(
        x?.available && totals(s.ledger).coins >= x.cost,
        'Unavailable reward or insufficient coins.',
      )
      const tx = currencyEvent(s, now, 'Redeemed · ' + x.name, -x.cost)
      r.purchases.push({ tx, name: x.name, cost: x.cost, date: d, reward: x.id })
      break
    }
    case 'custom': {
      const title = c.title.trim()
      check(
        str(title) &&
          title &&
          icons.includes(c.icon) &&
          !r.trophies.some((x) => x.title.toLowerCase() === title.toLowerCase()),
        'Choose a unique achievement name.',
      )
      r.trophies.push({ id: uid(), title, icon: c.icon, date: d })
      break
    }
    case 'equip': {
      check(
        gear.some(
          ([slot, name, t]) =>
            slot === c.slot && (!c.name || (name === c.name && r.trophies.some((x) => x.id === t))),
        ),
      )
      if (c.name) r.loadout[c.slot] = c.name
      else delete r.loadout[c.slot]
      break
    }
    case 'prefs':
      checkPrefs(c)
      r.cue = c.cue
      r.currency = c.currency
      r.alerts = c.alerts
      r.bonus = c.bonus
      r.sound = c.sound
      break
  }
  r.revision++
}
