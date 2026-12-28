import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Flag, Plus, Settings2 } from 'lucide-react'
import { androidHealthRequestWrite, isAndroidHost } from '../android.ts'
import { resting, shift, week } from '../engine.ts'
import { Bar, Dialog, type UI } from '../ui.tsx'
import { Select } from '../editor.tsx'
import { equipment, goals, starters, type Template } from './library.ts'
import { checkProgram, movement, schedule, slots, template, type Program } from './model.ts'
import { dispatch } from './tracker.tsx'
const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const order = [1, 2, 3, 4, 5, 6, 0]
export type Start = (base: Template, slot?: string) => void
export function Preferences({ ui, close }: { ui: UI; close: () => void }) {
  const [gear, set] = useState(ui.save.training.gear),
    [tips, suggest] = useState(ui.save.training.suggestions),
    [keepAwake, setKeepAwake] = useState(ui.save.training.keepAwake !== false),
    [healthWrite, setHealthWrite] = useState(!!ui.save.training.healthWrite),
    [note, setNote] = useState('')
  return (
    <Dialog title="Training preferences" close={close}>
      <div className="stack">
        <p>Choose the equipment you have. Leave everything clear to see the full library.</p>
        <div className="choices">
          {equipment.map((g) => (
            <button
              key={g}
              aria-pressed={gear.includes(g)}
              onClick={() => set(gear.includes(g) ? gear.filter((x) => x !== g) : [...gear, g])}
            >
              {g}
            </button>
          ))}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={tips} onChange={(e) => suggest(e.target.checked)} />
          Suggest progressive targets from your previous session
        </label>
        <p>
          Optional double-progression targets come from your last logged sets. LIMITBREAK never
          changes your plan automatically.
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={keepAwake}
            onChange={(e) => setKeepAwake(e.target.checked)}
          />
          Keep screen awake during active workouts
        </label>
        {isAndroidHost() && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={healthWrite}
              onChange={async (e) => {
                const want = e.target.checked
                setNote('')
                if (!want) {
                  setHealthWrite(false)
                  return
                }
                const ok = await androidHealthRequestWrite().catch(() => false)
                if (ok) setHealthWrite(true)
                else setNote('Health Connect write permission was not granted.')
              }}
            />
            Also save finished manual workouts to Health Connect (opt-in)
          </label>
        )}
        {note && <small role="alert">{note}</small>}
        <button
          className="primary"
          onClick={async () => {
            if (
              await dispatch(ui, {
                op: 'preferences',
                gear,
                suggestions: tips,
                keepAwake,
                healthWrite: isAndroidHost() ? healthWrite : ui.save.training.healthWrite,
              })
            )
              close()
          }}
        >
          Save preferences
        </button>
      </div>
    </Dialog>
  )
}
function ProgramBuilder({ ui, initial, close }: { ui: UI; initial?: Program; close: () => void }) {
  const t = ui.save.training
  const [d, set] = useState<Program>({
    id: crypto.randomUUID(),
    name: initial ? initial.name + ' II' : '',
    start: ui.today,
    weeks: initial?.weeks ?? 4,
    goal: initial?.goal ?? 'Strength',
    split: initial?.split ?? [],
    archived: false,
  })
  const [major, link] = useState(false),
    [error, warn] = useState(''),
    [busy, disable] = useState(false)
  const templates = [...t.templates, ...starters]
  const preferred = (p: Template) =>
    !t.gear.length || p.blocks.every((b) => t.gear.includes(movement(t, b.exercise).equipment))
  const sorted = templates
    .slice()
    .sort(
      (a, b) =>
        Number(preferred(b)) - Number(preferred(a)) ||
        Number(b.goal === d.goal) - Number(a.goal === d.goal),
    )
  const suggested = sorted.filter((x) => preferred(x) && x.goal === d.goal)
  function split(n: number, id: string) {
    const rest = d.split.filter((x) => x.weekday !== n)
    set({ ...d, split: id ? [...rest, { weekday: n, template: id }] : rest })
  }
  const save = async () => {
    try {
      checkProgram(t, d)
    } catch (e) {
      warn((e as Error).message)
      return
    }
    disable(true)
    if (await dispatch(ui, { op: 'program', value: d, major })) close()
    else warn('Check your start date and choose a unique quest name.')
    disable(false)
  }
  return (
    <Dialog title="New program" close={close}>
      <div className="stack">
        <label>
          Program name
          <input
            maxLength={100}
            value={d.name}
            placeholder="Your training arc"
            onChange={(e) => set({ ...d, name: e.target.value })}
          />
        </label>
        <Select
          label="Primary goal"
          value={d.goal}
          options={goals}
          change={(goal) => set({ ...d, goal })}
        />
        <div className="dates">
          <label>
            Start date
            <input
              type="date"
              min={ui.today}
              value={d.start}
              onChange={(e) => set({ ...d, start: e.target.value })}
            />
          </label>
          <label>
            Weeks
            <input
              type="number"
              min={1}
              max={36}
              value={d.weeks || ''}
              onChange={(e) => set({ ...d, weeks: +e.target.value })}
            />
          </label>
        </div>
        <h3>Weekly split</h3>
        <p>
          Pick training days and assign one template to each. Rest days carry no penalty. Each
          training week begins on the program start date.
        </p>
        <div className="dayselect">
          {order.map((n) => (
            <button
              key={n}
              aria-label={weekday[n]}
              aria-pressed={d.split.some((x) => x.weekday === n)}
              onClick={() => split(n, d.split.some((x) => x.weekday === n) ? '' : sorted[0].id)}
            >
              {weekday[n].slice(0, 2)}
            </button>
          ))}
        </div>
        {suggested.length > 0 && d.split.length > 0 && (
          <button
            className="secondary"
            onClick={() =>
              set({
                ...d,
                split: d.split
                  .slice()
                  .sort((a, b) => order.indexOf(a.weekday) - order.indexOf(b.weekday))
                  .map((x, i) => ({ ...x, template: suggested[i % suggested.length].id })),
              })
            }
          >
            Match days to goal
          </button>
        )}
        {d.split.length > 0 && !suggested.length && (
          <small>No exact match for this goal and equipment. Assign your own split below.</small>
        )}
        {order.map((n) => {
          const slot = d.split.find((x) => x.weekday === n)
          return (
            slot && (
              <label key={n}>
                {weekday[n]} template
                <select value={slot.template} onChange={(e) => split(n, e.target.value)}>
                  {sorted.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {preferred(x) ? '' : ' · other gear'}
                    </option>
                  ))}
                </select>
              </label>
            )
          )
        })}
        <label className="toggle">
          <input type="checkbox" checked={major} onChange={(e) => link(e.target.checked)} />
          Make this a Main quest
        </label>
        {major && (
          <p className="note">
            Each saved program session checks one objective. Claim a separate 500 base XP bonus in
            Quests when you finish. No deadline or penalties.
          </p>
        )}
        <small>
          {d.weeks * d.split.length} sessions · 1–36 weeks. Change individual dates and templates on
          the calendar. You can pause, make up past sessions, or copy the split to a new program.
        </small>
        {error && (
          <p role="alert" className="loss">
            {error}
          </p>
        )}
        <button
          className="primary"
          disabled={busy || !d.name.trim() || !d.split.length}
          onClick={save}
        >
          Save program
        </button>
      </div>
    </Dialog>
  )
}
export function Planner({
  ui,
  start,
  edit,
}: {
  ui: UI
  start: Start
  edit: (base?: Template) => void
}) {
  const [newOne, create] = useState(false),
    [copy, duplicate] = useState<Program>(),
    [date, select] = useState(ui.today),
    [prefs, options] = useState(false)
  const [change, adjust] = useState<{
    key: string
    date: string
    template: string
    revision: number
  }>()
  const [goal, filter] = useState('All goals')
  const t = ui.save.training
  const dates = Array.from({ length: 7 }, (_, i) => shift(week(date), i))
  const planned = schedule(t)
  const display = (d: string) =>
    new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const rows = planned.filter((s) => s.date === date)
  const history = t.history.filter(
    (w) => w.date === date && !rows.some((x) => x.session?.id === w.id),
  )
  const all = [...t.templates, ...starters].filter((x) => goal === 'All goals' || x.goal === goal)
  return (
    <div className="split training-split">
      <div className="stack">
        <section className="panel stack week">
          <div className="between">
            <h2>
              <CalendarDays size={20} />
              Training calendar
            </h2>
            <button className="textbtn" onClick={() => select(ui.today)}>
              Today
            </button>
          </div>
          <div className="between">
            <button
              className="icon"
              aria-label="Previous training week"
              onClick={() => select(shift(date, -7))}
            >
              <ChevronLeft />
            </button>
            <strong>
              {display(dates[0])} – {display(dates[6])}
            </strong>
            <button
              className="icon"
              aria-label="Next training week"
              onClick={() => select(shift(date, 7))}
            >
              <ChevronRight />
            </button>
          </div>
          <div className="dayselect">
            {dates.map((d, i) => (
              <button key={d} aria-label={d} aria-pressed={date === d} onClick={() => select(d)}>
                <small>{weekday[order[i]][0]}</small>
                {Number(d.slice(-2))}
                <i
                  className={
                    planned.some((s) => s.date === d) || t.history.some((w) => w.date === d)
                      ? 'marked'
                      : ''
                  }
                />
              </button>
            ))}
          </div>
          <small>
            {date}
            {resting(ui.p, date) ? ' · Planned rest' : ''}
          </small>
          {rows.map((s) => (
            <div className="between" key={s.key}>
              <div>
                <strong>{template(t, s.template).name}</strong>
                <small>
                  {s.name} · Week {s.week + 1}
                </small>
                {!s.session && t.live?.slot !== s.key && (
                  <button
                    className="textbtn"
                    onClick={() =>
                      adjust({
                        key: s.key,
                        date: s.date < ui.today ? ui.today : s.date,
                        template: s.template,
                        revision: t.revision,
                      })
                    }
                  >
                    Reschedule
                  </button>
                )}
              </div>
              {s.session ? (
                <span className="gold">Complete</span>
              ) : s.date <= ui.today ? (
                <button
                  className="secondary"
                  disabled={!!t.live}
                  onClick={() => start(template(t, s.template), s.key)}
                >
                  {s.date === ui.today ? 'Start' : 'Make up'}
                </button>
              ) : (
                <small>Scheduled</small>
              )}
            </div>
          ))}
          {history.map((w) => (
            <div key={w.id} className="between">
              {w.name}
              <small>Logged</small>
            </div>
          ))}
          {!rows.length && !history.length && <p>No training on the calendar for this date.</p>}
        </section>
        <section className="panel stack">
          <div className="between">
            <h2>
              <Flag size={18} />
              Programs
            </h2>
            <button className="textbtn" onClick={() => create(true)}>
              <Plus size={16} />
              New program
            </button>
          </div>
          {!t.programs.length && (
            <p>Build a custom split and turn several weeks of training into a Main quest.</p>
          )}
          {t.programs.map((p) => {
            const all = slots(p),
              done = all.filter((x) => t.history.some((w) => w.slot === x.key)).length
            return (
              <div className="entry stack" key={p.id}>
                <div className="between">
                  <h3>{p.name}</h3>
                  <strong className="gold">
                    {done}/{all.length}
                  </strong>
                </div>
                <Bar value={done / all.length} />
                <small>
                  {p.goal} · {p.weeks} weeks · {p.start}
                  {p.archived ? ' · Paused' : ''}
                </small>
                {p.split.map((s) => (
                  <small key={s.weekday}>
                    {weekday[s.weekday]} · {template(t, s.template).name}
                  </small>
                ))}
                <div className="choices">
                  <button
                    onClick={() => {
                      duplicate(p)
                      create(true)
                    }}
                  >
                    Copy split
                  </button>
                  <button onClick={() => dispatch(ui, { op: 'archive', id: p.id })}>
                    {p.archived ? 'Resume program' : 'Pause program'}
                  </button>
                  {p.quest && <button onClick={() => ui.open('plan', p.quest)}>Open quest</button>}
                </div>
              </div>
            )
          })}
        </section>
      </div>
      <section className="panel stack">
        <div className="between">
          <h2>Templates</h2>
          <button className="textbtn" onClick={() => edit()}>
            <Plus size={16} />
            New template
          </button>
        </div>
        <div className="between">
          <select aria-label="Filter goal" value={goal} onChange={(e) => filter(e.target.value)}>
            {['All goals', ...goals].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <button className="icon" aria-label="Equipment preferences" onClick={() => options(true)}>
            <Settings2 />
          </button>
        </div>
        {all.map((x) => (
          <div className="entry" key={x.id}>
            <span className="eyebrow">{x.goal}</span>
            <h3>{x.name}</h3>
            <p>{x.blocks.map((b) => movement(t, b.exercise).name).join(' · ')}</p>
            <small>
              {[...new Set(x.blocks.map((b) => movement(t, b.exercise).equipment))].join(', ')}
            </small>
            <div className="between">
              <button className="textbtn" onClick={() => edit(x)}>
                {starters.includes(x) ? 'Customize' : 'Edit template'}
              </button>
              <button
                className="textbtn"
                aria-label={'Start ' + x.name}
                disabled={!!t.live}
                onClick={() => start(x)}
              >
                Start <ChevronRight size={16} />
              </button>
            </div>
          </div>
        ))}
        {!all.length && <p>Create a template to add this goal.</p>}
      </section>
      {newOne && (
        <ProgramBuilder
          ui={ui}
          initial={copy}
          close={() => {
            create(false)
            duplicate(undefined)
          }}
        />
      )}
      {change && (
        <Dialog title="Reschedule workout" close={() => adjust(undefined)}>
          <div className="stack">
            <p>
              Only this session will change. Your other training days and previous results stay the
              same.
            </p>
            <label>
              Training date
              <input
                type="date"
                value={change.date}
                min={ui.today}
                onChange={(e) => adjust({ ...change, date: e.target.value })}
              />
            </label>
            <label>
              Workout template
              <select
                value={change.template}
                onChange={(e) => adjust({ ...change, template: e.target.value })}
              >
                {[...t.templates, ...starters].map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            {change.revision !== t.revision && (
              <p className="loss">Calendar changed. Reopen this session to reschedule it.</p>
            )}
            <button
              className="primary"
              disabled={change.revision !== t.revision || change.date < ui.today}
              onClick={async () => {
                if (
                  await dispatch(
                    ui,
                    {
                      op: 'reschedule',
                      key: change.key,
                      date: change.date,
                      template: change.template,
                    },
                    change.revision,
                  )
                ) {
                  select(change.date)
                  adjust(undefined)
                }
              }}
            >
              Update calendar
            </button>
          </div>
        </Dialog>
      )}
      {prefs && <Preferences ui={ui} close={() => options(false)} />}
    </div>
  )
}
