import { useState } from 'react'
import { ArrowLeft, ChevronRight, Medal, Pencil, Play, Trophy } from 'lucide-react'
import { shift } from '../engine.ts'
import { Dialog, Stat, type UI } from '../ui.tsx'
import {
  duration,
  measures,
  metricLabel,
  metrics,
  movement,
  newRecords,
  records,
  stats,
  timeline,
  unitOf,
  type Metric,
  type Workout,
} from './model.ts'
import { describe, dispatch } from './tracker.tsx'

export function HistoryRows({
  ui,
  open,
  limit,
}: {
  ui: UI
  open: (id: string) => void
  limit?: number
}) {
  const [q, find] = useState('')
  const t = ui.save.training,
    u = unitOf(ui.p)
  const rows = t.history
    .filter((w) =>
      [w.name, w.date, w.notes, ...w.blocks.map((b) => movement(t, b.exercise).name)]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.ended - a.ended)
    .slice(0, limit)
  return (
    <section className="panel stack">
      <h2>{limit ? 'Recent workouts' : 'Workout history'}</h2>
      {!limit && (
        <input
          type="search"
          aria-label="Search workout history"
          value={q}
          placeholder="Search exercise, notes or date"
          onChange={(e) => find(e.target.value)}
        />
      )}
      {!rows.length && (
        <p>
          {q
            ? 'No matching workouts.'
            : 'Completed sessions and their set details will appear here.'}
        </p>
      )}
      <div>
        {rows.map((w) => {
          const m = stats(w, u)
          return (
            <button className="history-entry" key={w.id} onClick={() => open(w.id)}>
              <span className="grow">
                <strong>{w.name}</strong>
                <small>
                  {w.date} · {duration(w.duration)}{' '}
                  {w.origin === 'Manual' ? ' · ' + m.sets + ' sets' : ' · ' + w.origin}
                </small>
              </span>
              {m.volume > 0 && (
                <b>
                  {m.volume.toLocaleString()} {u}
                </b>
              )}
              <ChevronRight size={17} />
            </button>
          )
        })}
      </div>
    </section>
  )
}
export function Summary({
  ui,
  w,
  close,
  edit,
  repeat,
  plot,
}: {
  ui: UI
  w: Workout
  close: () => void
  edit: () => void
  repeat: () => void
  plot: (id: string) => void
}) {
  const [confirm, set] = useState(false)
  const t = ui.save.training,
    u = unitOf(ui.p),
    m = stats(w, u)
  const prs = newRecords(t, w)
  return (
    <div className="stack session-wrap">
      <button className="textbtn align-start" onClick={close}>
        <ArrowLeft size={17} />
        Workout history
      </button>
      <div className="training-banner">
        <span className="eyebrow">Session complete</span>
        <h1>{w.name}</h1>
        <p>
          {w.date} · {w.origin} · {duration(w.duration)}
        </p>
      </div>
      {w.origin === 'Manual' && (
        <>
          <div className="stats">
            <Stat label="Completed sets" value={m.sets} />
            <Stat label="Reps" value={m.reps} />
            <Stat label={'Volume · ' + u} value={m.volume.toLocaleString()} />
            <Stat label="Timed work" value={duration(m.seconds)} />
          </div>
          {prs.length > 0 && (
            <section className="panel stack records">
              <h2>
                <Trophy size={22} />
                Personal records
              </h2>
              {prs.map((x) => (
                <div className="between" key={x.exercise + x.key}>
                  <div>
                    {movement(t, x.exercise).name}
                    <small>{metrics[x.key]}</small>
                  </div>
                  <strong className="gold">
                    {x.value.toLocaleString()} {metricLabel(x.key, w.unit)}
                  </strong>
                </div>
              ))}
            </section>
          )}
          {w.blocks.map((b) => {
            const e = movement(t, b.exercise)
            return (
              <section className="panel stack" key={b.exercise}>
                <div className="between">
                  <h3>{e.name}</h3>
                  <button className="textbtn" onClick={() => plot(e.id)}>
                    Progress <ChevronRight size={16} />
                  </button>
                </div>
                {b.sets.map((s, i) => (
                  <div key={i} className="between">
                    <small>Set {i + 1}</small>
                    <b>{describe(e, s, w.unit)}</b>
                    <small>{s.rest}s rest</small>
                  </div>
                ))}
              </section>
            )
          })}
          {w.notes && <p className="pre">{w.notes}</p>}
          <div className="dates">
            <button className="secondary" disabled={!!t.live} onClick={repeat}>
              <Play size={16} />
              Repeat
            </button>
            <button className="secondary" onClick={edit}>
              <Pencil size={16} />
              Edit workout
            </button>
          </div>
        </>
      )}
      <button className="danger" onClick={() => set(true)}>
        Delete workout
      </button>
      {confirm && (
        <Dialog title="Delete workout?" close={() => set(false)}>
          <div className="stack">
            <p>
              This removes the session, reverses its workout award and linked bonuses, and
              recalculates records. A shared quick log will also be reversed.
            </p>
            <button
              className="danger"
              onClick={async () => {
                if (await dispatch(ui, { op: 'remove', id: w.id })) close()
              }}
            >
              Confirm deletion
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
type Point = { value: number; date: string; id: string }
export function Graph({ points, unit, label }: { points: Point[]; unit: string; label: string }) {
  const [choice, pick] = useState('')
  if (!points.length) return <p>No results in this range. Log a session to start the graph.</p>
  const index = points.some((p) => p.id === choice)
    ? points.findIndex((p) => p.id === choice)
    : points.length - 1
  const selected = points[index]
  const max = Math.max(1, ...points.map((x) => x.value)) * 1.1
  const width = Math.max(300, points.length * 45)
  const x = (i: number) =>
    points.length === 1 ? width / 2 : 24 + (i * (width - 48)) / (points.length - 1)
  const y = (v: number) => 160 - (140 * v) / max
  const path = points.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.value)).join(' ')
  return (
    <div className="stack">
      <div className="between">
        <span className="gold title">
          {selected.value.toLocaleString()} {unit}
        </span>
        <small>{selected.date}</small>
      </div>
      <div
        className="chart"
        ref={(el) => {
          if (el && index === points.length - 1) el.scrollLeft = el.scrollWidth
        }}
      >
        <svg
          viewBox={'0 0 ' + width + ' 192'}
          style={{ minWidth: width }}
          aria-label={label + ' in ' + unit + ' by workout, oldest first'}
          role="img"
        >
          <defs>
            <linearGradient id="shade" x2="0" y2="1">
              <stop stopColor="#59d5a1" stopOpacity=".3" />
              <stop offset="1" stopColor="#59d5a1" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[20, 55, 90, 125, 160].map((pos) => (
            <path key={pos} stroke="#ffffff1f" d={'M0 ' + pos + ' H' + width} />
          ))}
          <path
            d={path + ' L' + x(points.length - 1) + ' 160 L' + x(0) + ' 160 Z'}
            fill="url(#shade)"
          />
          <path d={path} stroke="#59d5a1" strokeWidth="2.5" fill="none" strokeLinejoin="round" />
          {points.map((p, i) => (
            <g key={p.id} onClick={() => pick(p.id)}>
              <circle
                cx={x(i)}
                cy={y(p.value)}
                r={index === i ? 6 : 4}
                fill={index === i ? '#e3b968' : '#59d5a1'}
              />
              <text x={x(i)} y={181} fill="#bfc7d3" textAnchor="middle" fontSize="10">
                {p.date.slice(5).replace('-', '/')}
              </text>
              <rect
                x={x(i) - 21}
                width="42"
                height="190"
                fill="transparent"
                style={{ cursor: 'pointer' }}
              />
            </g>
          ))}
        </svg>
      </div>
      <small>
        Each point is one session in completion order. The baseline is zero. Tap a point or use the
        table for exact values.
      </small>
      <details>
        <summary>Session values</summary>
        {points.map((p) => (
          <button key={p.id} className="history-entry" onClick={() => pick(p.id)}>
            {p.date}
            <span className="grow" />
            {p.value} {unit}
          </button>
        ))}
      </details>
    </div>
  )
}
export function Progress({
  ui,
  initial,
  open,
}: {
  ui: UI
  initial: string
  open: (id: string) => void
}) {
  const t = ui.save.training,
    u = unitOf(ui.p)
  const ids = [...new Set(t.history.flatMap((w) => w.blocks.map((b) => b.exercise)))]
  const [id, set] = useState(initial || ids[0]),
    [metric, select] = useState<Metric>(),
    [range, filter] = useState(0)
  if (!ids.length)
    return (
      <div className="panel stack">
        <h2>
          <Medal />
          Personal records
        </h2>
        <p>Finish a workout with checked sets to see your first exercise graph and records.</p>
      </div>
    )
  const e = movement(t, ids.includes(id) ? id : ids[0]),
    options = measures(e)
  const key = metric && options.includes(metric) ? metric : options[0]
  const rows = timeline(t, e.id, u).filter((x) => !range || x.w.date >= shift(ui.today, 1 - range))
  const pr = records(t, e.id, u)
  return (
    <div className="split training-split">
      <section className="panel stack">
        <h2>Exercise progress</h2>
        <label>
          Exercise
          <select
            value={e.id}
            onChange={(x) => {
              set(x.target.value)
              select(undefined)
            }}
          >
            {ids.map((i) => (
              <option key={i} value={i}>
                {movement(t, i).name}
              </option>
            ))}
          </select>
        </label>
        <div className="dates">
          <label>
            Metric
            <select value={key} onChange={(x) => select(x.target.value as Metric)}>
              {options.map((k) => (
                <option key={k} value={k}>
                  {metrics[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Period
            <select value={range} onChange={(x) => filter(+x.target.value)}>
              {[0, 7, 30, 90, 365].map((n) => (
                <option key={n} value={n}>
                  {n ? n + ' days' : 'Lifetime'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Graph
          key={key + e.id + range}
          points={rows.map((x) => ({ date: x.w.date, value: x[key], id: x.w.id }))}
          unit={metricLabel(key, u)}
          label={metrics[key]}
        />
        <small>
          Volume equals external weight × reps, summed across checked sets. Paired weights use the
          combined load. Bodyweight and timed sets contribute no external volume.
        </small>
      </section>
      <section className="panel stack">
        <h2>
          <Trophy size={22} />
          Lifetime records
        </h2>
        <p>
          {e.name} · {e.equipment}
        </p>
        {pr.map((p) => (
          <button key={p.key} className="history-entry" onClick={() => p.id && open(p.id)}>
            <span className="grow">
              {metrics[p.key]}
              <small>{p.date}</small>
            </span>
            <span className="gold">
              {p.value.toLocaleString()} {metricLabel(p.key, u)}
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        <small>
          Records use completed sessions. Ties keep the earliest performance. Changes to RPG level
          never affect records.
        </small>
      </section>
    </div>
  )
}
