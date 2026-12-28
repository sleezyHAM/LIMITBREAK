import { useState } from 'react'
import { CalendarDays, ScrollText } from 'lucide-react'
import { day, shift, week, totals, active, type Save } from '../engine.ts'
import { activity, keys, names, progress, priorPace } from '../rules.ts'
import { Stat, type UI } from '../ui.tsx'
import { duration, statistics } from '../knowledge/model.ts'
import { unitOf, stats } from '../training/model.ts'
import { isFin, isMind } from './model.ts'
import { DraftIdeas } from './life.tsx'
import { Trend } from './shared.tsx'
export function recap(s: Save, from: string, to: string) {
  const inRange = (d: string) => d >= from && d <= to
  const rows = s.ledger.filter((e) => inRange(e.day)),
    real = active(s).filter((e) => e.kind === 'award' && inRange(e.day))
  const complete = (kind: string) =>
    real.filter((e) => e.planId && s.plans.some((p) => p.id === e.planId && p.kind === kind)).length
  const knowledge = statistics(s.learning, from, to)
  const training = s.training.history.filter((w) => inRange(w.date))
  const unit = unitOf(s.profile)
  const r = s.realm,
    logs = r.logs.filter((x) => inRange(x.date))
  const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)
  const metrics: Record<string, number | string> = {
    'XP earned': sum(real.map((e) => e.xp)),
    'Net change': sum(rows.map((e) => e.xp)),
    'XP lost': -sum(
      active(s)
        .filter((e) => inRange(e.day) && (e.kind === 'penalty' || e.kind === 'nutrition'))
        .map((e) => e.xp),
    ),
    Workouts: real.filter((e) => e.item === 'workout').length,
    Sets: sum(training.map((x) => stats(x, unit).sets)),
    ['Volume · ' + unit]: Math.round(sum(training.map((x) => stats(x, unit).volume))),
    'Books finished': knowledge.books.length,
    'Reading time': duration(knowledge.read),
    'Study time': duration(knowledge.study),
    Projects: complete('Project'),
    Quests: complete('Quest'),
    Habits: complete('Habit'),
    Trophies: r.trophies.filter((t) => inRange(t.date)).length,
    'Coins earned': sum(
      active(s)
        .filter((e) => inRange(e.day) && e.coins > 0)
        .map((e) => e.coins),
    ),
    'Coins spent': -sum(rows.filter((e) => e.kind === 'spend').map((e) => e.coins)),
    Memories: logs.filter((x) => x.kind === 'Memory').length,
    'Wellness logs': logs.filter((x) => isMind(x.kind)).length,
    'Financial entries': logs.filter((x) => isFin(x.kind)).length,
  }
  return { metrics, rows, knowledge }
}
export function Chronicle(ui: UI) {
  const [period, pick] = useState('Year'),
    [date, set] = useState(ui.today),
    [query, search] = useState('')
  const s = ui.save,
    r = s.realm
  const start =
    period === 'Week'
      ? week(date)
      : period === 'Month'
        ? date.slice(0, 7) + '-01'
        : period === 'Year'
          ? date.slice(0, 4) + '-01-01'
          : period === '90 days'
            ? shift(date, -89)
            : ''
  const end =
    period === 'Week'
      ? shift(start, 6)
      : period === 'Month'
        ? day(new Date(+date.slice(0, 4), +date.slice(5, 7), 0, 12))
        : period === 'Year'
          ? date.slice(0, 4) + '-12-31'
          : period === '90 days'
            ? date
            : ui.today
  const { metrics, rows } = recap(s, start, end)
  const inRange = (d: string) => d >= start && d <= end
  const changes = totals(rows)
  const branch = keys.map((k) => ({
    label: names[k],
    n: changes.attrs[k] || 0,
    text: (changes.attrs[k] || 0) + ' XP',
  }))
  const line: { date: string; label: string; value: string }[] = []
  let xp = 0
  let pace = priorPace
  for (const x of s.ledger) {
    if (x.curve === 5) pace = ui.t.characterPace
    const prev = progress(xp, 'character', x.curve ? ui.t.legacyThrough : Infinity, pace).level
    xp += x.xp
    if (!inRange(x.day)) continue
    const level = progress(xp, 'character', x.curve ? ui.t.legacyThrough : Infinity, pace).level
    if (prev !== level)
      line.push({ date: x.day, label: 'Character level ' + prev + ' → ' + level, value: '' })
    line.push({
      date: x.day,
      label: (x.label || activity(x.item).label) + ' · ' + x.kind,
      value: x.xp || x.item === 'nutrition' ? x.xp + ' XP' : x.coins + ' coins',
    })
  }
  for (const t of r.trophies)
    if (inRange(t.date)) line.push({ date: t.date, label: t.title, value: 'Trophy' })
  for (const x of r.logs)
    if (x.kind === 'Memory' && inRange(x.date))
      line.push({ date: x.date, label: x.title, value: x.circle })
  for (const x of s.learning.books)
    if (x.finished && !x.finished.tx && inRange(x.finished.date))
      line.push({ date: x.finished.date, label: x.title, value: 'Book' })
  const matching = line
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((x) => (x.date + x.label + x.value).toLowerCase().includes(query.toLowerCase()))
  return (
    <div className="realm stack">
      <section className="realm-head year">
        <span className="eyebrow">
          <ScrollText size={19} />
          Life timeline · {ui.p.name}
        </span>
        <h1>
          {period === 'Year'
            ? date.slice(0, 4) + ' in review'
            : period === '90 days'
              ? 'Season review'
              : period + ' review'}
        </h1>
        <p>
          {metrics['XP earned']} XP earned · {metrics.Trophies} trophies
        </p>
      </section>
      <div className="booktabs">
        {(['Rewards', 'Inventory', 'Chronicle'] as const).map((x) => (
          <button key={x} aria-pressed={ui.page === x} onClick={() => ui.go(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className="dates">
        <label>
          Review period
          <select value={period} onChange={(e) => pick(e.target.value)}>
            {['Week', 'Month', '90 days', 'Year', 'Lifetime'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Review date
          <input
            type="date"
            max={ui.today}
            min="1900-01-01"
            disabled={period === 'Lifetime'}
            value={date}
            onChange={(e) => {
              if (e.target.value) set(e.target.value)
            }}
          />
        </label>
      </div>
      <small>
        {start || 'First log'} — {end}
      </small>
      <div className="split training-split">
        <div className="stack">
          <section className="panel stack">
            <h2>Milestones</h2>
            <div className="stats">
              {Object.entries(metrics).map(([label, value]) => (
                <Stat key={label} label={label} value={value} />
              ))}
            </div>
          </section>
          <DraftIdeas
            key={period + date}
            mode="review"
            context={
              period +
              ' overview · ' +
              Object.entries(metrics)
                .map(([k, v]) => k + ' ' + v)
                .join(', ')
            }
          />
        </div>
        <div className="stack">
          <section className="panel stack">
            <h2>Attribute change</h2>
            <Trend data={branch} />
            <details>
              <summary>Skill XP changes</summary>
              {Object.entries(changes.skills).map(([k, v]) => (
                <div className="between entry" key={k}>
                  <span>{k.split('/')[1]}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </details>
          </section>
          <section className="panel stack">
            <h2>
              <CalendarDays />
              Timeline
            </h2>
            <input
              aria-label="Search timeline"
              type="search"
              placeholder="Search dates and milestones"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {!matching.length && <p>No matching records for this period.</p>}
            {matching.map((x, i) => (
              <div className="between entry" key={i}>
                <div>
                  {x.label}
                  <small>{x.date}</small>
                </div>
                <small>{x.value}</small>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}
