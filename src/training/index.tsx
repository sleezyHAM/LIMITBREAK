import { WeeklyLink } from '../weekly.tsx'
import { useAI } from '../phone/ai.tsx'
import { DraftIdeas } from '../realm/life.tsx'
import { useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Dumbbell,
  HeartPulse,
  Play,
  Plus,
  Settings2,
  Swords,
  Timer,
  Trophy,
} from 'lucide-react'
import { resting, week } from '../engine.ts'
import { Heading, Stat, type UI } from '../ui.tsx'
import { starters, type Template } from './library.ts'
import { track } from '../engine.ts'
import { movement, asUnit, begin, dueToday, stats, template, unitOf } from './model.ts'
import { Health, Recovery } from './recovery.tsx'
import { Planner, Preferences, type Start } from './planner.tsx'
import { blockFor, dispatch, Library, TemplateEditor, Tracker } from './tracker.tsx'
import { HistoryRows, Progress, Summary } from './progress.tsx'
import './training.css'
const tabs = ['Train', 'Planner', 'Exercises', 'History', 'Progress', 'Recovery'] as const
type Tab = (typeof tabs)[number]
function Coaching({ ui }: { ui: UI }) {
  const [goal, set] = useState(''),
    [limits, state] = useState(''),
    [available, change] = useState('')
  const t = ui.save.training
  return (
    <section className="panel stack">
      <h2>Training review</h2>
      <label>
        Goal
        <input maxLength={160} value={goal} onChange={(e) => set(e.target.value)} />
      </label>
      <label>
        Availability
        <input maxLength={160} value={available} onChange={(e) => change(e.target.value)} />
      </label>
      <label>
        Limitations or injuries
        <input
          value={limits}
          maxLength={300}
          placeholder="Enter none if applicable"
          onChange={(e) => state(e.target.value)}
        />
      </label>
      {limits.trim() &&
        goal.trim() &&
        available.trim() &&
        (['none', 'no', 'n/a'].includes(limits.trim().toLowerCase()) ? (
          <DraftIdeas
            key={goal + limits + available}
            mode="fitness"
            context={
              'Goal: ' +
              goal +
              '. Availability: ' +
              available +
              '. Restrictions: ' +
              limits +
              '. Equipment: ' +
              (t.gear.join(', ') || 'unspecified') +
              '. Recent sessions (newest first): ' +
              t.history
                .slice()
                .sort((a, b) => b.ended - a.ended)
                .slice(0, 4)
                .map(
                  (w) =>
                    w.date +
                    ' / ' +
                    stats(w, w.unit).sets +
                    ' sets / ' +
                    Math.round(w.duration / 60) +
                    ' min',
                )
                .join(', ')
            }
          />
        ) : (
          <p>
            With a limitation or injury, use a plan cleared by a qualified professional. No
            automatic adjustments will be made.
          </p>
        ))}
    </section>
  )
}
export function TrainingLink(ui: UI) {
  const t = ui.save.training,
    today = dueToday(t, ui.today)
  if (!ui.p.enabled.includes('physical') && !t.live && !today.length) return null
  return (
    <button className="training-link" onClick={() => ui.go('Training')}>
      <span className="training-emblem">
        <Dumbbell size={23} />
      </span>
      <span className="grow">
        <b>{t.live ? 'Resume workout' : 'Training hall'}</b>
        <small>
          {t.live
            ? t.live.name
            : today.length
              ? 'Today · ' + today.map((x) => template(t, x.template).name).join(' / ')
              : 'Workouts, programs & records'}
        </small>
      </span>
      <span className="gold flex">{t.live ? <Play size={17} /> : <ChevronRight size={19} />}</span>
    </button>
  )
}
export function Training(ui: UI) {
  const ai = useAI()
  const t = ui.save.training,
    unit = unitOf(ui.p)
  const [tab, select] = useState<Tab>('Train'),
    [panel, show] = useState(t.live ? 'workout' : ''),
    [draft, setDraft] = useState<Template>(),
    [id, choose] = useState(''),
    [exercise, plot] = useState(''),
    [popup, modal] = useState('')
  const today = dueToday(t, ui.today)
  const thisWeek = t.history.filter((w) => w.date >= week(ui.today) && w.date <= ui.today)
  const move = (p: string) => {
    show(p)
    window.scrollTo(0, 0)
  }
  function go(target: Tab) {
    select(target)
    move('')
  }
  const blank = (): Template => ({
    id: crypto.randomUUID(),
    name: '',
    goal: 'General fitness',
    blocks: [],
    unit,
  })
  const start: Start = async (base, slot) => {
    if (!t.live) {
      const s = begin(base, unit, Date.now(), slot)
      if (!(await dispatch(ui, { op: 'session', value: s }))) return
    }
    move('workout')
  }
  const open = (id: string) => {
    choose(id)
    move('summary')
  }
  const graph = (id: string) => {
    plot(id)
    go('Progress')
  }
  const edit = (p?: Template) => {
    const copy = p ? asUnit(p, unit) : blank()
    if (p && starters.includes(p)) copy.id = crypto.randomUUID()
    setDraft(copy)
    move('template')
  }
  const workout = t.history.find((w) => w.id === id)
  if (panel === 'workout' && t.live)
    return (
      <Tracker
        key={t.live.id}
        ui={ui}
        initial={t.live}
        close={(id) => (id ? open(id) : go('Train'))}
      />
    )
  if (panel === 'correct' && workout)
    return (
      <Tracker key={workout.id} ui={ui} initial={workout} editing close={() => move('summary')} />
    )
  if (panel === 'summary' && workout)
    return (
      <Summary
        ui={ui}
        w={workout}
        close={() => go('History')}
        edit={() => move('correct')}
        repeat={() => start(workout)}
        plot={graph}
      />
    )
  if (panel === 'template' && draft)
    return <TemplateEditor ui={ui} initial={draft} close={() => go('Planner')} />
  const featured = today[0]
  return (
    <div className="training stack">
      <section className="training-banner">
        <span className="eyebrow">
          <Dumbbell size={18} />
          Physical · Level {track(ui.t, 'physical').level}
        </span>
        <h1>Training hall</h1>
        <p>
          {thisWeek.length} workouts this week ·{' '}
          {thisWeek.reduce((n, w) => n + stats(w, unit).sets, 0)} sets
        </p>
        <button
          className="primary"
          onClick={() =>
            t.live
              ? move('workout')
              : featured
                ? start(template(t, featured.template), featured.key)
                : start({ ...blank(), name: 'Free workout' })
          }
        >
          <Play size={17} />
          {t.live ? 'Resume workout' : featured ? 'Start scheduled workout' : 'Start workout'}
        </button>
      </section>
      <div className="booktabs">
        {tabs.map((x) => (
          <button key={x} aria-pressed={x === tab} onClick={() => go(x)}>
            {x}
          </button>
        ))}
      </div>
      {tab === 'Train' && (
        <>
          <button className="secondary wide" onClick={() => ui.go('Warrior')}>
            <Swords size={18} />
            Warrior tracker
          </button>
          <WeeklyLink ui={ui} />
          <div className="journal-actions">
            <button onClick={() => go('Planner')}>
              <Swords />
              Plan training
            </button>
            <button onClick={() => go('Progress')}>
              <Trophy />
              Records
            </button>
            <button onClick={() => modal('preferences')}>
              <Settings2 />
              Preferences
            </button>
            <button onClick={() => modal('health')}>
              <HeartPulse />
              Apple Health
            </button>
          </div>
          <div className="split training-split">
            <div className="stack">
              <section className="panel stack">
                <Heading
                  action={
                    <button className="textbtn" onClick={() => go('Planner')}>
                      Calendar <ChevronRight size={15} />
                    </button>
                  }
                >
                  <Timer size={20} />
                  Today
                </Heading>
                {resting(ui.p, ui.today) && (
                  <p className="note">Planned rest. There’s no penalty for skipping a workout.</p>
                )}
                {t.live && (
                  <button className="secondary wide" onClick={() => move('workout')}>
                    Resume {t.live.name}
                  </button>
                )}
                {today.map((x) => (
                  <div key={x.key} className="between">
                    <div>
                      <h3>{template(t, x.template).name}</h3>
                      <small>
                        {x.name} · Week {x.week + 1}
                      </small>
                    </div>
                    <button
                      className="secondary"
                      disabled={!!t.live}
                      onClick={() => start(template(t, x.template), x.key)}
                    >
                      Start
                    </button>
                  </div>
                ))}
                {!today.length && !t.live && (
                  <p>
                    {t.history.some((w) => w.date === ui.today)
                      ? 'Training logged. Open History to review today’s sessions.'
                      : 'No scheduled workouts. Choose a template, build a program or start a free session.'}
                  </p>
                )}
                {!!today.length && !t.live && (
                  <button
                    className="secondary"
                    onClick={() => start({ ...blank(), name: 'Free workout' })}
                  >
                    Start free workout
                  </button>
                )}
              </section>
              <HistoryRows ui={ui} limit={4} open={open} />
              {ai && <Coaching ui={ui} />}
            </div>
            <div className="stack">
              <section className="panel stack">
                <Heading
                  action={
                    <button className="textbtn" onClick={() => edit()}>
                      <Plus size={16} />
                      New template
                    </button>
                  }
                >
                  Quick start
                </Heading>
                <div>
                  {[
                    ...t.templates,
                    ...starters.filter(
                      (x) =>
                        !t.gear.length ||
                        x.blocks.every((b) => t.gear.includes(movement(t, b.exercise).equipment)),
                    ),
                  ]
                    .slice(0, 4)
                    .map((x) => (
                      <button
                        disabled={!!t.live}
                        className="history-entry"
                        key={x.id}
                        onClick={() => start(x)}
                      >
                        <span className="grow">
                          {x.name}
                          <small>
                            {x.blocks.length} exercises · {x.goal}
                          </small>
                        </span>
                        <Play size={16} className="gold" />
                      </button>
                    ))}
                </div>
                <button className="textbtn" onClick={() => go('Planner')}>
                  View all templates <ArrowRight size={17} />
                </button>
              </section>
              <div className="stats">
                <Stat label="Lifetime workouts" value={t.history.length} />
                <Stat
                  label={'Weekly volume · ' + unit}
                  value={Math.round(
                    thisWeek.reduce((sum, w) => sum + stats(w, unit).volume, 0),
                  ).toLocaleString()}
                />
              </div>
            </div>
          </div>
        </>
      )}
      {tab === 'Planner' && <Planner ui={ui} start={start} edit={edit} />}
      {tab === 'Exercises' && (
        <section className="panel stack">
          <h2>Exercise library</h2>
          <p>
            Choose an exercise to {t.live ? 'add it to your active workout' : 'start a workout'}.
            Use total external weight for paired implements.
          </p>
          <Library
            ui={ui}
            exclude={t.live?.blocks.map((b) => b.exercise)}
            choose={async (id) => {
              const block = blockFor(t, id)
              if (t.live) {
                if (
                  await dispatch(ui, {
                    op: 'session',
                    value: {
                      ...t.live,
                      version: t.live.version + 1,
                      blocks: [...t.live.blocks, block],
                    },
                  })
                )
                  move('workout')
              } else start({ ...blank(), name: movement(t, id).name, blocks: [block] })
            }}
            extra={(id) =>
              t.history.some((w) => w.blocks.some((b) => b.exercise === id)) && (
                <button className="textbtn" onClick={() => graph(id)}>
                  View progress
                </button>
              )
            }
          />
        </section>
      )}
      {tab === 'History' && <HistoryRows ui={ui} open={open} />}
      {tab === 'Progress' && <Progress ui={ui} initial={exercise} open={open} />}
      {tab === 'Recovery' && <Recovery {...ui} />}
      {popup === 'health' && <Health ui={ui} close={() => modal('')} />}
      {popup === 'preferences' && <Preferences ui={ui} close={() => modal('')} />}
    </div>
  )
}
