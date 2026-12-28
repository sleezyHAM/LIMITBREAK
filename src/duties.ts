import { day, shift, resting, type Profile } from './engine.ts'
import { progress } from './rules.ts'
import { validDay } from './missions.ts'

export type Duty = { id: string; title: string; daily: boolean; start: string }
export type Completion = { id: string; title: string; date: string; at: number }
type Settlement = { date: string; at: number; loss: number; reason: 'Missed' | 'Excused' | 'Rest' }
type Terms = { next: string; grace: number; excused: string[] }
export type Board = {
  tasks: Duty[]
  checks: Completion[]
  legacyDays?: string[]
  required?: Terms
  history?: Settlement[]
}
export type DutyTerms = { op: 'dailyFive'; mode: 'require' | 'pause' | 'excuse'; date: string }
export type DutyAction = { op: 'duty'; date: string; id: string } & (
  { mode: 'add' | 'edit'; title: string; daily: boolean } | { mode: 'check' | 'undo' | 'remove' }
)
export const target = 5
export const payout = 5
const legacyPayout = 10
export const emptyBoard = (): Board => ({ tasks: [], checks: [], legacyDays: [] })
const clean = (s: string) => s.trim().replace(/\s+/g, ' ')
const key = (s: string) => clean(s).normalize('NFKC').toLowerCase()
const validTitle = (s: string) => typeof s === 'string' && s.length <= 90 && s === clean(s) && !!s
const validId = (s: string) => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(s)
export function boardStats(board: Board = emptyBoard(), today: string) {
  const days = new Map<string, Completion[]>()
  const latestDone = new Map<string, string>()
  for (const x of board.checks) {
    const list = days.get(x.date) ?? []
    list.push(x)
    days.set(x.date, list)
    const prev = latestDone.get(x.id)
    if (!prev || x.date > prev) latestDone.set(x.id, x.date)
  }
  // Older saves predate the rate change. Preserve only days that already earned credit.
  const legacy = board.legacyDays && new Set(board.legacyDays)
  const awards = new Map<string, number>()
  let xp = 0
  for (const [date, list] of days) {
    if (list.length < target) continue
    const amount = !legacy || legacy.has(date) ? legacyPayout : payout
    awards.set(date, amount)
    xp += amount
  }
  const history = new Map((board.history ?? []).map((x) => [x.date, x]))
  let lost = 0
  for (const row of history.values()) {
    lost += row.loss
    if (!days.has(row.date)) days.set(row.date, [])
  }
  const gross = xp
  xp = Math.max(0, xp - lost)
  const done = new Set(days.get(today)?.map((x) => x.id))
  const tasks = board.tasks.filter((x) => {
    if (x.start > today) return false
    if (x.daily || done.has(x.id)) return true
    const last = latestDone.get(x.id)
    return !last || last < x.start
  })
  return {
    tasks,
    days,
    done,
    awards,
    history,
    gross,
    lost,
    wins: awards.size,
    xp,
    ...progress(xp, 'skill'),
  }
}
export function validateBoard(board: Board) {
  const fail = () => {
    throw Error('Invalid Daily Five history.')
  }
  if (!board || !Array.isArray(board.tasks) || !Array.isArray(board.checks)) fail()
  if (board.legacyDays !== undefined) {
    const dates = board.legacyDays
    if (!Array.isArray(dates) || new Set(dates).size !== dates.length) fail()
    const counts = new Map<string, number>()
    for (const c of board.checks) counts.set(c.date, (counts.get(c.date) ?? 0) + 1)
    if (dates.some((d) => (counts.get(d) ?? 0) < target)) fail()
  }
  const ids = new Set<string>(),
    titles = new Set<string>()
  for (const t of board.tasks) {
    if (
      !validId(t.id) ||
      !validTitle(t.title) ||
      typeof t.daily !== 'boolean' ||
      !validDay(t.start) ||
      ids.has(t.id) ||
      titles.has(key(t.title))
    )
      fail()
    ids.add(t.id)
    titles.add(key(t.title))
  }
  const counts = new Map<string, number>()
  const pairs = new Set<string>(),
    labels = new Set<string>()
  for (const c of board.checks) {
    if (
      !validId(c.id) ||
      !validTitle(c.title) ||
      !validDay(c.date) ||
      !Number.isSafeInteger(c.at) ||
      c.at < 0
    )
      fail()
    const pair = c.date + '/' + c.id,
      label = c.date + '/' + key(c.title)
    if (pairs.has(pair) || labels.has(label)) fail()
    counts.set(c.date, (counts.get(c.date) ?? 0) + 1)
    pairs.add(pair)
    labels.add(label)
  }
  const terms = board.required
  if (
    terms !== undefined &&
    (!terms ||
      !validDay(terms.next) ||
      !Number.isSafeInteger(terms.grace) ||
      terms.grace < 0 ||
      terms.grace > 720 ||
      !Array.isArray(terms.excused) ||
      !terms.excused.every((d) => validDay(d) && d >= terms.next))
  )
    fail()
  if (board.history !== undefined) {
    if (!Array.isArray(board.history)) fail()
    let last = ''
    const { awards } = boardStats(board, '')
    const wins = [...awards.keys()].sort()
    let balance = 0,
      index = 0
    for (const row of board.history) {
      if (
        !validDay(row.date) ||
        row.date <= last ||
        (terms && row.date >= terms.next) ||
        !Number.isSafeInteger(row.at) ||
        !['Rest', 'Excused', 'Missed'].includes(row.reason)
      )
        fail()
      const short = shortfall(counts.get(row.date) ?? 0)
      while (index < wins.length && wins[index] < row.date) balance += awards.get(wins[index++])!
      if (!short || row.loss !== (row.reason === 'Missed' ? Math.min(short, balance) : 0)) fail()
      balance -= row.loss
      last = row.date
    }
  }
}

export const shortfall = (done: number) => Math.max(0, target - done)
export const expiresAt = (date: string, grace: number) =>
  +new Date(shift(date, 1) + 'T00:00:00') + grace * 3600000
export function exemption(p: Profile, terms: Terms, date: string) {
  if (terms.excused.includes(date)) return 'Excused'
  if (resting(p, date) || resting(p, day(new Date(expiresAt(date, terms.grace))))) return 'Rest'
}
export function setDutyTerms(board: Board, action: DutyTerms, p: Profile, today: string) {
  const { mode, date } = action
  if (mode === 'pause' && board.required) {
    delete board.required
    return
  }
  if (p.mode === 'Casual') throw Error('Casual mode has no penalties.')
  if (
    mode === 'require' &&
    !board.required &&
    today === date &&
    validDay(date) &&
    date > (board.history?.at(-1)?.date ?? '')
  ) {
    board.required = { next: date, grace: Math.min(p.grace, 720), excused: [] }
    return
  }
  const terms = board.required
  if (
    mode === 'excuse' &&
    terms &&
    validDay(date) &&
    date >= terms.next &&
    date <= today &&
    !terms.excused.includes(date)
  ) {
    terms.excused.push(date)
    return
  }
  throw Error('This day or commitment changed. Reopen The Daily Five.')
}

// The cursor and each deduction are committed together, including offline catch-up.
// Loss cannot spend XP from days after the missed date, even during a long grace period.
export function settleDuties(board: Board, p: Profile, now: Date) {
  const terms = board.required
  if (!terms) return false
  if (p.mode === 'Casual') {
    delete board.required
    return true
  }
  if (expiresAt(terms.next, terms.grace) > +now) return false
  const { days, awards, lost } = boardStats(board, day(now))
  let balance = -lost
  for (const [date, xp] of awards) if (date < terms.next) balance += xp
  while (expiresAt(terms.next, terms.grace) <= +now) {
    const date = terms.next
    const amount = awards.get(date)
    if (amount) balance += amount
    else {
      const reason = exemption(p, terms, date) ?? 'Missed'
      const loss =
        reason === 'Missed'
          ? Math.min(Math.max(0, balance), shortfall(days.get(date)?.length ?? 0))
          : 0
      const history = (board.history ??= [])
      history.push({ date, at: expiresAt(date, terms.grace), loss, reason })
      balance -= loss
    }
    terms.next = shift(date, 1)
  }
  terms.excused = terms.excused.filter((d) => d >= terms.next)
  return true
}
export function modifyBoard(board: Board, c: DutyAction, date: string, now: number) {
  if (c.date !== date) throw Error('The day changed. Reopen The Daily Five.')
  if ((board.history?.at(-1)?.date ?? '') >= date || (board.required && board.required.next > date))
    throw Error('This day has already closed. Check the device date.')
  const { tasks, done, days, awards } = boardStats(board, date)
  board.legacyDays ??= [...awards.keys()]
  const task = tasks.find((t) => t.id === c.id)
  if (c.mode !== 'add' && !task) throw Error('Task changed. Reopen The Daily Five.')
  if (c.mode === 'undo') {
    if (!done.has(c.id)) throw Error('Task is already open.')
    if (done.size === target) board.legacyDays = board.legacyDays.filter((d) => d !== date)
    board.checks = board.checks.filter((x) => x.id !== c.id || x.date !== date)
    return
  }
  if (done.has(c.id)) throw Error('Uncheck this task before changing it.')
  if (c.mode === 'check') {
    if (days.get(date)?.some((x) => key(x.title) === key(task!.title)))
      throw Error('Already counted today.')
    board.checks.unshift({ date, id: c.id, title: task!.title, at: now })
  } else if (c.mode === 'remove') {
    board.tasks = board.tasks.filter((t) => t.id !== c.id)
  } else if (c.mode === 'add' || c.mode === 'edit') {
    const title = clean(c.title)
    if (!validTitle(title) || typeof c.daily !== 'boolean' || !validId(c.id))
      throw Error('Enter a task of up to 90 characters.')
    if (tasks.some((t) => t.id !== c.id && key(t.title) === key(title)))
      throw Error('Add a different task. That one is already on your list.')
    if (
      c.mode === 'add' &&
      (board.tasks.some((t) => t.id === c.id) || board.checks.some((x) => x.id === c.id))
    )
      throw Error('Task already added.')
    // Retire older completed one-offs. Their dated completion records carry their original titles.
    board.tasks = tasks.filter((t) => t.id !== c.id)
    board.tasks.push({ id: c.id, start: date, title, daily: c.daily })
  } else throw Error('Unknown task change.')
}
