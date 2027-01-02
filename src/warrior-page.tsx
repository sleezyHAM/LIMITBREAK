import { useState } from 'react'
import {
  Swords,
  Flame,
  Trophy,
  ChevronLeft,
  ChevronRight,
  Check,
  Settings2,
  Dumbbell,
  Utensils,
  CalendarDays,
  Upload,
  Shield,
} from 'lucide-react'
import { Dialog, type UI } from './ui.tsx'
import { foodDay, summary, type FoodEntry } from './food.ts'
import { shift } from './engine.ts'
import { validDay } from './missions.ts'
import {
  awards,
  bounds,
  bodyFields,
  checkWarrior,
  collect,
  delta,
  goalFields,
  initial,
  labels,
  limits,
  missions,
  monthKey,
  round,
  score,
  season,
  transfer,
  type DayLog,
  type Plan,
  type Warrior as Model,
  type RecordDay,
} from './warrior.ts'
import './warrior.css'

const monthNames = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
const format = (d: string) =>
  new Date(d + 'T12:00:00').toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
const num = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 })
const fmt = (v: number | undefined, unit: string) => (v === undefined ? '—' : num(v) + ' ' + unit)
const ratio = (v: number, goal: number) => Math.max(0, Math.min(1, v / goal))
function Meter({ label, value, goal }: { label: string; value: number; goal: number }) {
  return (
    <div
      className="wr-track"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={goal}
      aria-valuenow={Math.min(goal, value)}
      aria-valuetext={num(value) + ' of ' + num(goal)}
    >
      <i style={{ width: ratio(value, goal) * 100 + '%' }} />
    </div>
  )
}
export function MacroBars({
  ui,
  entries,
  compact = false,
}: {
  ui: UI
  entries: FoodEntry[]
  compact?: boolean
}) {
  const plan = ui.save.realm.warrior?.plan ?? initial(ui.today).plan
  return (
    <div className={'wr-macros' + (compact ? ' wr-compact' : '')}>
      {summary(entries)
        .slice(0, compact ? 2 : 4)
        .map(({ key, value, count }) => {
          const goal = plan[key],
            n = value ?? 0,
            left = round(goal - n),
            unit = key === 'kcal' ? 'kcal' : 'g'
          const percent = Math.min(n < goal ? 99 : 100, Math.round((100 * n) / goal))
          return (
            <div key={key} className={'wr-macro wr-' + key}>
              <div className="between">
                <strong>{labels[key]}</strong>
                <small>{percent}%</small>
              </div>
              <div>
                <strong className="wr-number">{num(n)}</strong>{' '}
                <small>
                  / {num(goal)} {unit}
                </small>
              </div>
              <Meter label={labels[key]} value={n} goal={goal} />
              <small>
                {count < entries.length
                  ? count
                    ? 'Partial total'
                    : 'Not entered'
                  : left === 0
                    ? 'Goal reached'
                    : num(Math.abs(left)) + ' ' + unit + (left > 0 ? ' left' : ' over')}
              </small>
            </div>
          )
        })}
    </div>
  )
}
export function WarriorLink({ ui }: { ui: UI }) {
  const w = ui.save.realm.warrior
  const p = w?.plan
  const countdown = p?.birthday ? delta(p.birthday, ui.today) : undefined
  const amount = summary(foodDay(ui.save.realm.foods ?? [], ui.today))[1].value
  return (
    <button className="wr-launch" onClick={() => ui.go('Warrior')}>
      <Swords size={26} />
      <span className="grow">
        <strong>Warrior</strong>
        <small>
          {p
            ? num(amount ?? 0) + ' / ' + num(p.protein) + ' g protein'
            : 'Daily missions, meals & monthly goals'}
        </small>
      </span>
      {countdown !== undefined && countdown >= 0 && (
        <span>{countdown ? countdown + 'd left' : 'Birthday!'}</span>
      )}
    </button>
  )
}
type Commit = (data: Model, revision: number, entries?: FoodEntry[]) => Promise<boolean>
type Modal = 'plan' | 'check' | 'import' | 'months' | 'clear'
const units = { kcal: 'kcal', protein: 'g', fat: 'g', carbs: 'g', steps: 'steps', sleep: 'hr' }
const checkLabels = {
  weight: 'Weight (lb)',
  waist: 'Waist (in)',
  fat: 'Body fat (%)',
  steps: 'Steps',
  sleep: 'Sleep (hr)',
}
function Setup({
  ui,
  w,
  commit,
  mode,
  close,
  date,
  row,
}: {
  ui: UI
  w: Model
  commit: Commit
  mode: Modal
  close: () => void
  date: string
  row: RecordDay
}) {
  const [revision] = useState(ui.save.realm.revision)
  const [snapshot] = useState(w)
  const [error, fail] = useState('')
  const [busy, working] = useState(false)
  const [incoming, accept] = useState<ReturnType<typeof transfer>>()
  const p = snapshot.plan,
    manual = snapshot.days[date] ?? {}
  async function save(next: Model, entries?: FoodEntry[]) {
    if (busy) return
    working(true)
    try {
      checkWarrior(next)
      if (await commit(next, revision, entries)) close()
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      working(false)
    }
  }
  const head = {
    plan: 'Daily goals',
    months: 'Monthly checkpoints',
    check: 'Daily check-in',
    import: 'Bring in Warrior',
    clear: 'Clear check-in',
  }
  return (
    <Dialog title={head[mode]} close={close}>
      <form
        className="stack wr-setup"
        onSubmit={(e) => {
          e.preventDefault()
          const fields = new FormData(e.currentTarget)
          const get = (k: string) => String(fields.get(k) ?? '').trim()
          if (mode === 'import') {
            if (incoming) void save(incoming.value, incoming.entries)
            return
          }
          if (mode === 'clear') {
            const days = { ...snapshot.days }
            delete days[date]
            void save({ ...snapshot, days })
            return
          }
          if (mode === 'check') {
            const log: DayLog = {}
            for (const k of bodyFields) if (get(k) !== '') log[k] = Number(get(k))
            const session = get('session')
            if (session === 'Workout' || session === 'Recovery') log.session = session
            if (get('note')) log.note = get('note')
            if (fields.has('review')) log.review = true
            if (fields.has('photo')) log.photo = true
            if (manual.walk) log.walk = true
            const days = { ...snapshot.days }
            if (Object.keys(log).length) days[date] = log
            else delete days[date]
            void save({ ...snapshot, days })
            return
          }
          const plan = { ...p }
          if (mode === 'plan') {
            for (const k of goalFields) plan[k] = Number(get(k))
            plan.age = Number(get('age'))
            plan.birthday = get('birthday')
            if (plan.birthday) plan.year = Number(plan.birthday.slice(0, 4))
          } else {
            plan.goals = monthNames.map((_, i): [number, number] => [
              Number(get('lb' + i)),
              Number(get('bf' + i)),
            ])
          }
          void save({ ...snapshot, plan })
        }}
      >
        {mode === 'plan' && (
          <>
            <p>
              Enter your own targets or import your tracker from the Warrior screen. The birthday
              sets the year for your checkpoints.
            </p>
            <div className="wr-grid">
              {goalFields.map((k) => (
                <label key={k}>
                  {labels[k]} {k === 'steps' ? '' : '(' + units[k] + ')'}
                  <input
                    name={k}
                    type="number"
                    min="0.01"
                    max={limits[k]}
                    step="any"
                    required
                    defaultValue={p[k]}
                    inputMode="decimal"
                  />
                </label>
              ))}
              <label>
                Birthday checkpoint
                <input
                  name="birthday"
                  type="date"
                  min="1900-01-01"
                  max="2200-12-31"
                  defaultValue={p.birthday}
                />
              </label>
              <label>
                Turning
                <input
                  name="age"
                  type="number"
                  min="1"
                  max="120"
                  defaultValue={p.age || ''}
                  inputMode="numeric"
                />
              </label>
            </div>
          </>
        )}
        {mode === 'months' && (
          <>
            <p>{p.year} · First-of-month estimates. Leave unused targets blank.</p>
            <div className="wr-month">
              <small>Month</small>
              <small>Weight (lb)</small>
              <small>Body fat (%)</small>
            </div>
            {monthNames.map((m, i) => (
              <div className="wr-month" key={m}>
                <strong>{m}</strong>
                <input
                  aria-label={m + ' weight'}
                  name={'lb' + i}
                  type="number"
                  min="0.1"
                  max="2000"
                  step="any"
                  inputMode="decimal"
                  defaultValue={p.goals[i]?.[0] || ''}
                />
                <input
                  aria-label={m + ' body fat'}
                  name={'bf' + i}
                  type="number"
                  min="0.1"
                  max="100"
                  step="any"
                  inputMode="decimal"
                  defaultValue={p.goals[i]?.[1] || ''}
                />
              </div>
            ))}
          </>
        )}
        {mode === 'check' && (
          <>
            <p>
              {format(date)} · Leave fields blank to use available training or Health records.
              Completed training sessions count automatically.
            </p>
            <div className="wr-grid">
              {bodyFields.map((k) => (
                <label key={k}>
                  {checkLabels[k]}
                  <input
                    type="number"
                    min={k === 'sleep' || k === 'steps' ? 0 : 0.1}
                    step={k === 'steps' ? 1 : 'any'}
                    name={k}
                    inputMode={k === 'steps' ? 'numeric' : 'decimal'}
                    max={bounds[k]}
                    defaultValue={manual[k]}
                    placeholder={String(row[k] ?? '—')}
                  />
                </label>
              ))}
              <label>
                Session
                <select name="session" defaultValue={manual.session ?? ''}>
                  <option value="">Auto</option>
                  <option>Workout</option>
                  <option>Recovery</option>
                </select>
              </label>
            </div>
            <label>
              Training notes
              <textarea
                rows={3}
                name="note"
                defaultValue={manual.note}
                maxLength={2000}
                placeholder="Exercises, reps, recovery or a win from today"
              />
            </label>
            <label className="wr-checkbox">
              <input type="checkbox" name="photo" defaultChecked={!!manual.photo} />
              Progress photo taken
            </label>
            <label className="wr-checkbox">
              <input type="checkbox" name="review" defaultChecked={!!manual.review} />
              Check in for the day
            </label>
          </>
        )}
        {mode === 'clear' && (
          <p>
            Remove manual Warrior measurements, notes and missions for {format(date)}? Food entries
            and training history will stay in place.
          </p>
        )}
        {mode === 'import' && (
          <>
            <p>
              In the original tracker, choose Export backup. Select the JSON file here to bring your
              targets and history into this character.
            </p>
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Warrior backup"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                accept(undefined)
                fail('')
                if (!file) return
                try {
                  if (file.size > 5000000) throw Error()
                  accept(transfer(await file.text(), ui.save, ui.today))
                } catch {
                  fail('Choose a valid Warrior JSON backup with no future entries.')
                }
              }}
            />
            {incoming && (
              <div className="stack note">
                <strong>Replace Warrior goals and merge entries?</strong>
                <span>
                  {incoming.value.plan.kcal} kcal · {incoming.value.plan.protein} g protein ·{' '}
                  {incoming.value.plan.year}
                </span>
                <span>
                  {Object.keys(incoming.value.days).length} check-in dates after merging.{' '}
                  {incoming.entries.length} foods to add.
                </span>
                <span>
                  Existing measurements take priority. {incoming.skipped} foods skipped on dates
                  already in Food log to prevent double counting.
                </span>
              </div>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy || (mode === 'import' && !incoming)}>
          {mode === 'import'
            ? 'Import into this character'
            : mode === 'clear'
              ? 'Clear check-in'
              : 'Save changes'}
        </button>
        <button type="button" className="secondary" onClick={close}>
          Cancel
        </button>
      </form>
    </Dialog>
  )
}

function Trend({
  dates,
  rows,
  plan,
}: {
  dates: string[]
  rows: Record<string, RecordDay>
  plan: Plan
}) {
  const weights = dates.filter((d) => rows[d].weight).map((d) => ({ d, v: rows[d].weight! }))
  const goals = plan.goals.map(([v], i) => ({ d: monthKey(plan, i) + '-01', v })).filter((x) => x.v)
  const both = [...weights, ...goals].map((x) => x.v)
  if (!both.length) return <small>Log a weigh-in or set monthly targets to start the chart.</small>
  const lo = Math.min(...both) - 2,
    hi = Math.max(...both) + 2
  const x = (d: string) => 44 + (342 * delta(d, plan.year + '-01-01')) / 365
  const y = (v: number) => 14 + ((hi - v) * 132) / (hi - lo)
  return (
    <svg
      className="wr-trend"
      viewBox="0 0 400 182"
      role="img"
      aria-label="Logged weight in gold and monthly targets in gray, pounds"
    >
      {[lo, (hi + lo) / 2, hi].map((v) => (
        <g key={v}>
          <text x={0} y={y(v) + 5}>
            {Math.round(v)}
          </text>
          <path d={'M42 ' + y(v) + 'H390'} stroke="var(--line)" />
        </g>
      ))}
      {[goals, weights].map((series, i) => (
        <g key={i} style={{ color: i ? 'var(--gold)' : 'var(--muted)' }}>
          <polyline
            points={series.map((a) => x(a.d) + ',' + y(a.v)).join(' ')}
            stroke="currentColor"
            fill="none"
            strokeDasharray={i ? 'none' : '4 5'}
            strokeWidth="2"
          />
          {series.map((a) => (
            <circle key={a.d} cx={x(a.d)} cy={y(a.v)} r={i ? 3.5 : 2} fill="currentColor">
              <title>
                {format(a.d)} · {a.v} lb
              </title>
            </circle>
          ))}
        </g>
      ))}
      {[0, 3, 6, 9].map((i) => (
        <text key={i} x={x(monthKey(plan, i) + '-01')} y={174}>
          {monthNames[i]}
        </text>
      ))}
    </svg>
  )
}

export function Warrior(ui: UI) {
  const { save, today } = ui
  const w = save.realm.warrior ?? initial(today),
    p = w.plan,
    rows = collect(save)
  const [tab, setTab] = useState('Daily')
  const [mode, open] = useState<Modal>()
  const [pending, busy] = useState(false)
  const date = ui.diaryDate || today,
    row: RecordDay = rows[date] ?? {},
    manual = w.days[date] ?? {}
  const current = season(rows, p, today),
    left = p.birthday ? delta(p.birthday, today) : undefined
  const checks = missions(row),
    xp = score(row)
  const { dates } = current
  const last = dates.filter((d) => rows[d].weight !== undefined),
    week = last.filter((d) => delta(today, d) < 7)
  const commit: Commit = async (value, revision, entries) => {
    if (pending) return false
    busy(true)
    try {
      return await ui.run({ type: 'realm', action: { op: 'warrior', value, entries }, revision })
    } finally {
      busy(false)
    }
  }
  function toggle(patch: DayLog) {
    const next = { ...manual, ...patch }
    if (next.session === undefined) delete next.session
    void commit({ ...w, days: { ...w.days, [date]: next } }, save.realm.revision)
  }
  function select(d: string) {
    if (validDay(d) && d <= today) {
      ui.setDiaryDate?.(d === today ? '' : d)
      setTab('Daily')
    }
  }
  const names = [
    'Log calories',
    'Log protein',
    'Log steps',
    'Log sleep',
    row.session ?? 'Train or recover',
    'Check in for the day',
  ]
  const ranks = ['Rookie', 'Contender', 'Fighter', 'Challenger', 'Champion', 'Legend']
  const medalList: [string, string, number, number][] = [
    ['First bell', 'Day logged', current.days, 1],
    ['Hat trick', 'Consecutive days', current.best, 3],
    ['Unbroken', 'Consecutive days', current.best, 7],
    ['Main event', 'All six missions', current.full, 10],
    ['Corner crew', 'Recovery days', current.rest, 5],
    ['Round ten', 'Workouts', current.lifts, 10],
    ['The long game', 'Days logged', current.days, 30],
    ['Century club', 'Days logged', current.days, 100],
    [
      'Birthday bell',
      'Check in on your birthday',
      p.birthday && score(rows[p.birthday] ?? {}) ? 1 : 0,
      1,
    ],
  ]
  const mon = shift(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7))
  const birthdayMonth = Number(p.birthday.slice(5, 7)) - 1
  const goal = p.goals[birthdayMonth],
    next = p.goals[birthdayMonth + 1]
  const fraction =
    goal && next
      ? delta(p.birthday, monthKey(p, birthdayMonth) + '-01') /
        delta(monthKey(p, birthdayMonth + 1) + '-01', monthKey(p, birthdayMonth) + '-01')
      : 0
  return (
    <div className="wr stack">
      <section className="wr-hero stack">
        <div className="between">
          <span className="eyebrow">
            <Shield size={17} /> {p.age ? 'Road to ' + p.age : 'Training season'} · {p.year}
          </span>
          <button className="icon" aria-label="Warrior settings" onClick={() => open('plan')}>
            <Settings2 size={21} />
          </button>
        </div>
        <h1>Warrior</h1>
        {left === undefined ? (
          <button className="textbtn" onClick={() => open('plan')}>
            <CalendarDays size={17} />
            Set birthday checkpoint
          </button>
        ) : (
          <strong>
            {left === 0
              ? 'Happy birthday!'
              : left > 0
                ? left + (left === 1 ? ' day left' : ' days left')
                : 'Checkpoint reached'}{' '}
            · {format(p.birthday)}
          </strong>
        )}
        <div className="wr-level stack">
          <div className="between">
            <strong>
              LVL {current.level} · {ranks[Math.min(5, Math.floor((current.level - 1) / 3))]}
            </strong>
            <small>{current.xp % 500} / 500 XP</small>
          </div>
          <Meter label="Warrior level" value={current.xp % 500} goal={500} />
          <small>
            <Flame size={15} /> {current.streak}-day streak · {num(current.xp)} Warrior XP
          </small>
        </div>
      </section>
      <div className="options">
        {['Daily', 'Progress', 'Badges'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {!save.realm.warrior && (
        <section className="panel stack">
          <h2>Make it yours</h2>
          <p>
            Daily targets are examples. Import your Warrior backup for your existing goals, meals
            and check-ins, or set up a new season.
          </p>
          <div className="wr-grid">
            <button className="primary" onClick={() => open('import')}>
              <Upload size={17} />
              Import
            </button>
            <button className="secondary" onClick={() => open('plan')}>
              Set goals
            </button>
          </div>
        </section>
      )}
      {tab === 'Daily' && (
        <>
          <div className="wr-date">
            <button
              className="icon"
              aria-label="Previous day"
              disabled={date <= '1900-01-01'}
              onClick={() => select(shift(date, -1))}
            >
              <ChevronLeft />
            </button>
            <input
              aria-label="Warrior date"
              type="date"
              min="1900-01-01"
              max={today}
              value={date}
              onChange={(e) => select(e.target.value)}
            />
            <button
              className="icon"
              aria-label="Next day"
              disabled={date >= today}
              onClick={() => select(shift(date, 1))}
            >
              <ChevronRight />
            </button>
          </div>
          {date !== today && (
            <button className="textbtn" onClick={() => select(today)}>
              Back to today
            </button>
          )}
          <div className="wr-columns">
            <section className="panel stack">
              <div className="between">
                <h2>Daily targets</h2>
                <button className="textbtn" onClick={() => open('plan')}>
                  Edit goals
                </button>
              </div>
              <MacroBars ui={ui} entries={foodDay(save.realm.foods ?? [], date)} />
              <button className="primary" onClick={() => ui.go('Food log')}>
                <Utensils size={17} />
                Open food log
              </button>
              {(['steps', 'sleep'] as const).map((k) => (
                <div key={k}>
                  <div className="between">
                    <strong>{labels[k]}</strong>
                    <small>
                      {row[k] === undefined ? '—' : num(row[k]!)} / {num(p[k])} {units[k]}
                    </small>
                  </div>
                  <Meter label={labels[k]} value={row[k] ?? 0} goal={p[k]} />
                </div>
              ))}
              <button className="secondary" onClick={() => open('check')}>
                Log steps, sleep & body stats
              </button>
            </section>
            <section className="panel stack">
              <div className="between">
                <h2>Daily missions</h2>
                <small>{xp} / 75 XP</small>
              </div>
              <div>
                {names.map((name, i) => (
                  <button
                    key={i}
                    className="wr-task"
                    disabled={pending}
                    aria-pressed={checks[i]}
                    onClick={() => {
                      if (i < 2) ui.go('Food log')
                      else if (i === 5) toggle({ review: !manual.review })
                      else open('check')
                    }}
                  >
                    <span>{checks[i] && <Check size={16} />}</span>
                    {name}
                    <small>+{awards[i]} XP</small>
                  </button>
                ))}
              </div>
              <small>
                Logging counts even if you miss a goal. Rest days earn the same credit as workouts.
              </small>
              <div className="wr-grid">
                <button className="secondary" onClick={() => ui.go('Training')}>
                  <Dumbbell size={16} />
                  Training
                </button>
                <button
                  className="secondary"
                  disabled={pending || save.training.history.some((x) => x.date === date)}
                  aria-pressed={row.session === 'Recovery'}
                  onClick={() =>
                    toggle({ session: row.session === 'Recovery' ? undefined : 'Recovery' })
                  }
                >
                  Recovery
                </button>
              </div>
            </section>
          </div>
          <section className="panel stack">
            <h2>Week at a glance</h2>
            <div className="wr-week">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((name, i) => {
                const d = shift(mon, i),
                  points = score(rows[d] ?? {})
                return (
                  <button
                    key={d}
                    disabled={d > today || !validDay(d)}
                    aria-label={format(d) + ' · ' + points + ' XP'}
                    aria-pressed={date === d}
                    onClick={() => select(d)}
                  >
                    <small>{name}</small>
                    {Number(d.slice(-2))}
                    <i data-earned={points > 0} data-full={points === 75} />
                  </button>
                )
              })}
            </div>
            <div className="between">
              <h2>Check-in</h2>
              <button className="textbtn" onClick={() => open('check')}>
                Edit
              </button>
            </div>
            <div className="wr-month">
              <span>Weight</span>
              <span>Waist</span>
              <span>Body fat</span>
              <strong>{fmt(row.weight, 'lb')}</strong>
              <strong>{fmt(row.waist, 'in')}</strong>
              <strong>{fmt(row.fat, '%')}</strong>
            </div>
            {row.note && <p className="wr-note">{row.note}</p>}
            {row.photo && <small>Progress photo taken</small>}
            {row.walk && <small>Walk recorded</small>}
            {Object.keys(manual).length > 0 && (
              <button className="textbtn" onClick={() => open('clear')}>
                Clear manual check-in
              </button>
            )}
          </section>
        </>
      )}
      {tab === 'Progress' && (
        <>
          <section className="panel stack">
            <div className="between">
              <h2>Weight trend</h2>
              <small>{p.year} · lb</small>
            </div>
            <div className="wr-month">
              <small>Latest</small>
              <small>7-day average</small>
              <small>Workouts</small>
              <strong>{last.length ? fmt(rows[last[last.length - 1]].weight, 'lb') : '—'}</strong>
              <strong>
                {week.length
                  ? fmt(week.reduce((n, d) => n + rows[d].weight!, 0) / week.length, 'lb')
                  : '—'}
              </strong>
              <strong>{dates.filter((d) => rows[d].session === 'Workout').length}</strong>
            </div>
            <Trend dates={dates} rows={rows} plan={p} />
            <small>Gold dots show weigh-ins. The dashed line shows monthly targets.</small>
            {goal && goal.every(Boolean) && (
              <p>
                Birthday estimate ·{' '}
                {goal
                  .map(
                    (v, i) => num(round(v + fraction * ((next?.[i] || v) - v))) + (i ? '%' : ' lb'),
                  )
                  .join(' · ')}
                . This is a planning estimate, not a measurement.
              </p>
            )}
          </section>
          <section className="panel stack">
            <div className="between">
              <h2>Monthly goals</h2>
              <button className="textbtn" onClick={() => open('months')}>
                Edit targets
              </button>
            </div>
            <small>
              First-of-month targets and the latest measurements logged in each month. Select a
              month for history.
            </small>
            <div className="wr-month">
              <small>Month</small>
              <small>Goal</small>
              <small>Latest</small>
            </div>
            {monthNames.map((month, i) => {
              const m = monthKey(p, i),
                ds = dates.filter((d) => d.startsWith(m + '-')).reverse()
              const find = (key: 'weight' | 'fat') =>
                rows[ds.find((d) => rows[d][key] !== undefined) ?? '']?.[key]
              return (
                <details key={month}>
                  <summary>
                    <span className="wr-month">
                      <strong>{month}</strong>
                      <span>
                        {fmt(p.goals[i]?.[0] || undefined, 'lb')}
                        <small>{fmt(p.goals[i]?.[1] || undefined, '%')}</small>
                      </span>
                      <span>
                        {fmt(find('weight'), 'lb')}
                        <small>{fmt(find('fat'), '%')}</small>
                      </span>
                    </span>
                  </summary>
                  <div className="stack">
                    <small>
                      {ds.length} logged dates ·{' '}
                      {ds.filter((d) => rows[d].session === 'Workout').length} workouts ·{' '}
                      {ds.some((d) => rows[d].photo) ? 'Photo taken' : 'No photo check-in'}
                    </small>
                    {ds.map((d) => (
                      <button className="secondary" key={d} onClick={() => select(d)}>
                        {format(d)} · {fmt(rows[d].kcal, 'kcal')} · {score(rows[d])} XP
                      </button>
                    ))}
                  </div>
                </details>
              )
            })}
          </section>
        </>
      )}
      {tab === 'Badges' && (
        <section className="stack">
          <h2>Personal best · {current.best} days in a row</h2>
          <p>
            Each 500 Warrior XP earns a level. This all-time score is separate from your character
            XP and coins. Food edits and repeat check-ins never stack extra rewards.
          </p>
          <div className="wr-badges">
            {medalList.map(([title, desc, value, goal]) => (
              <section key={title} className="panel stack">
                <div className="between">
                  <Trophy size={25} color={value >= goal ? 'var(--gold)' : 'var(--muted)'} />
                  <small>{value >= goal ? 'Earned' : value + ' / ' + goal}</small>
                </div>
                <h2>{title}</h2>
                <small>{desc}</small>
                <Meter label={title} value={value} goal={goal} />
              </section>
            ))}
          </div>
        </section>
      )}
      {location.hostname.endsWith('.chatgpt.site') && (
        <small className="wr-local">
          Saved on this device. Use Profile → Backup & recovery to move your character.
        </small>
      )}
      <div className="between">
        <button className="textbtn" onClick={() => open('import')}>
          Import Warrior backup
        </button>
        <button className="textbtn" onClick={() => ui.go('Home')}>
          Home
        </button>
      </div>
      {mode && (
        <Setup
          key={mode}
          mode={mode}
          ui={ui}
          row={row}
          w={w}
          date={date}
          commit={commit}
          close={() => open(undefined)}
        />
      )}
    </div>
  )
}
