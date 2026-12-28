import { useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Medal,
  Pencil,
  Play,
  Trophy,
  Upload,
} from 'lucide-react'
import { shift } from '../engine.ts'
import { saveBackupFile } from '../storage.ts'
import { Dialog, Stat, type UI } from '../ui.tsx'
import {
  consistencyHeatmap,
  muscleGroupVolume,
  recoveryTrends,
  type TrendPoint,
} from './analytics.ts'
import {
  parseGpxWorkout,
  parseWorkoutCsv,
  recoveryToCsv,
  workoutsToCsv,
  type ParsedImport,
} from './import-export.ts'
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
  workoutE1RM,
  type Metric,
  type Workout,
} from './model.ts'
import { describe, dispatch } from './tracker.tsx'

function ImportDialog({ ui, close }: { ui: UI; close: () => void }) {
  const [parsed, setParsed] = useState<ParsedImport>()
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  const unit = unitOf(ui.p)

  async function onFile(file?: File) {
    if (!file) return
    warn('')
    setParsed(undefined)
    try {
      const text = await file.text()
      const lower = file.name.toLowerCase()
      const res =
        lower.endsWith('.gpx') || text.trimStart().startsWith('<?xml') || text.includes('<gpx')
          ? parseGpxWorkout(text, ui.save.training, unit, ui.today)
          : parseWorkoutCsv(text, ui.save.training, unit, ui.today)
      setParsed(res)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not parse this file.')
    }
  }

  return (
    <Dialog title="Import workouts (CSV / GPX)" close={close}>
      <div className="stack">
        <p>
          Import workout history from <b>Strong</b>, <b>Hevy</b>, <b>FitNotes</b>, LIMITBREAK CSV,
          or outdoor <b>GPX</b> routes. Imported sessions appear in History, PRs and analytics
          without minting retroactive RPG XP.
        </p>
        <label className="upload">
          <Upload size={17} />
          Choose CSV or GPX file
          <input
            type="file"
            accept=".csv,.gpx,text/csv,application/gpx+xml,text/xml"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
        </label>
        {error && (
          <p className="loss" role="alert">
            {error}
          </p>
        )}
        {parsed && (
          <div className="note stack">
            <strong>
              {parsed.format} · {parsed.workouts.length}{' '}
              {parsed.workouts.length === 1 ? 'workout' : 'workouts'} ready
            </strong>
            <small>
              {parsed.custom.length > 0
                ? `${parsed.custom.length} new custom exercises will be created.`
                : 'All exercises match your existing library.'}
              {parsed.skippedRows > 0 ? ` ${parsed.skippedRows} empty/future rows skipped.` : ''}
            </small>
            {parsed.workouts.slice(0, 4).map((w) => (
              <small key={w.id}>
                {w.date} · {w.name} ({w.blocks.length} exercises)
              </small>
            ))}
            {parsed.workouts.length > 4 && (
              <small>+{parsed.workouts.length - 4} more sessions…</small>
            )}
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                const ok = await dispatch(ui, {
                  op: 'importExternal',
                  workouts: parsed.workouts,
                  custom: parsed.custom,
                })
                setBusy(false)
                if (ok) {
                  ui.notify(`Imported ${parsed.workouts.length} workouts`)
                  close()
                } else {
                  warn('Could not import these workouts. Check the file format.')
                }
              }}
            >
              Import {parsed.workouts.length}{' '}
              {parsed.workouts.length === 1 ? 'workout' : 'workouts'}
            </button>
          </div>
        )}
      </div>
    </Dialog>
  )
}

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
  const [importing, setImporting] = useState(false)
  const t = ui.save.training,
    u = unitOf(ui.p)
  const rows = t.history
    .filter((w) =>
      [w.name, w.date, w.notes, w.origin, ...w.blocks.map((b) => movement(t, b.exercise).name)]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
    )
    .sort((a, b) => b.ended - a.ended)
    .slice(0, limit)

  const exportCsv = async (kind: 'workouts' | 'recovery') => {
    const content = kind === 'workouts' ? workoutsToCsv(t, u) : recoveryToCsv(t)
    const file = new File([content], `LIMITBREAK-${kind}-${ui.today}.csv`, { type: 'text/csv' })
    await saveBackupFile(file).catch(() => {})
    ui.notify(`Exported ${kind} CSV`)
  }

  return (
    <section className="panel stack">
      <div className="between">
        <h2>{limit ? 'Recent workouts' : 'Workout history'}</h2>
        {!limit && (
          <div className="choices">
            <button className="textbtn" onClick={() => setImporting(true)}>
              <Upload size={15} />
              Import CSV/GPX
            </button>
            <button
              className="textbtn"
              disabled={!t.history.length}
              onClick={() => void exportCsv('workouts')}
            >
              <Download size={15} />
              Workouts CSV
            </button>
            <button
              className="textbtn"
              disabled={!t.logs.length && !t.health.length}
              onClick={() => void exportCsv('recovery')}
            >
              <Download size={15} />
              Body CSV
            </button>
          </div>
        )}
      </div>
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
                  {w.date} · {duration(w.duration)}
                  {w.blocks.length ? ' · ' + m.sets + ' sets' : ''}
                  {w.origin !== 'Manual' ? ' · ' + w.origin : ''}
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
      {importing && <ImportDialog ui={ui} close={() => setImporting(false)} />}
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
  const best1rm = workoutE1RM(w, u)
  const prs = newRecords(t, w)
  const detailed = w.origin === 'Manual' || w.origin === 'Imported'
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
      {detailed && (
        <>
          <div className="stats">
            <Stat label="Completed sets" value={m.sets} />
            <Stat label="Reps" value={m.reps} />
            <Stat label={'Volume · ' + u} value={m.volume.toLocaleString()} />
            {best1rm > 0 ? (
              <Stat label={'Best est. 1RM · ' + u} value={best1rm.toLocaleString()} />
            ) : (
              <Stat label="Timed work" value={duration(m.seconds)} />
            )}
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
              <section
                className={'panel stack' + (b.superset ? ' superset-block' : '')}
                key={b.exercise}
              >
                <div className="between">
                  <div>
                    {b.superset && <small className="gold">Superset {b.superset}</small>}
                    <h3>{e.name}</h3>
                  </div>
                  <button className="textbtn" onClick={() => plot(e.id)}>
                    Progress <ChevronRight size={16} />
                  </button>
                </div>
                {b.sets.map((s, i) => (
                  <div key={i} className="between">
                    <small>
                      {s.kind === 'warmup'
                        ? 'Warm-up'
                        : s.kind === 'drop'
                          ? 'Drop'
                          : s.kind === 'failure'
                            ? 'Failure'
                            : 'Set ' + (i + 1)}
                    </small>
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
              {w.origin === 'Imported'
                ? 'This removes the imported session and recalculates exercise records.'
                : 'This removes the session, reverses its workout award and linked bonuses, and recalculates records. A shared quick log will also be reversed.'}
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

export function Graph({
  points,
  overlay,
  unit,
  label,
}: {
  points: TrendPoint[]
  overlay?: TrendPoint[]
  unit: string
  label: string
}) {
  const [choice, pick] = useState('')
  if (!points.length) return <p>No results in this range. Log a session to start the graph.</p>
  const index = points.some((p) => p.id === choice)
    ? points.findIndex((p) => p.id === choice)
    : points.length - 1
  const selected = points[index]
  const allValues = [...points.map((x) => x.value), ...(overlay ?? []).map((x) => x.value)]
  const max = Math.max(1, ...allValues) * 1.1
  // Cap SVG width well under mobile GPU max texture limits (4096px) for large imported histories.
  const width = Math.min(3200, Math.max(300, points.length * 45))
  const stepX = points.length > 1 ? (width - 48) / (points.length - 1) : 0
  const labelStride = stepX > 0 ? Math.max(1, Math.ceil(40 / stepX)) : 1
  const x = (i: number) => (points.length === 1 ? width / 2 : 24 + i * stepX)
  const y = (v: number) => 160 - (140 * v) / max
  const path = points.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.value)).join(' ')
  const overlayPath =
    overlay && overlay.length === points.length
      ? overlay.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.value)).join(' ')
      : ''
  const selectedOverlay =
    overlay && overlay.length === points.length ? overlay[index]?.value : undefined

  return (
    <div className="stack">
      <div className="between">
        <span className="gold title">
          {selected.value.toLocaleString()} {unit}
          {selectedOverlay !== undefined ? ` (7d avg ${selectedOverlay.toLocaleString()})` : ''}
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
          aria-label={label + ' in ' + unit + ', oldest first'}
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
          {overlayPath && (
            <path
              d={overlayPath}
              stroke="#e3b968"
              strokeWidth="2"
              strokeDasharray="5 4"
              fill="none"
              strokeLinejoin="round"
            />
          )}
          {points.map((p, i) => (
            <g key={p.id} onClick={() => pick(p.id)}>
              <circle
                cx={x(i)}
                cy={y(p.value)}
                r={index === i ? 6 : 4}
                fill={index === i ? '#e3b968' : '#59d5a1'}
              />
              {(i % labelStride === 0 || i === points.length - 1) && (
                <text x={x(i)} y={181} fill="#bfc7d3" textAnchor="middle" fontSize="10">
                  {p.date.slice(5).replace('-', '/')}
                </text>
              )}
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
        Each point is in chronological order. The baseline is zero. Tap a point or expand the table
        for exact values.
      </small>
      <details>
        <summary>Exact values</summary>
        {points.map((p) => (
          <button key={p.id} className="history-entry" onClick={() => pick(p.id)}>
            {p.date}
            <span className="grow" />
            {p.value.toLocaleString()} {unit}
          </button>
        ))}
      </details>
    </div>
  )
}

function OverviewAnalytics({ ui }: { ui: UI }) {
  const t = ui.save.training
  const u = unitOf(ui.p)
  const [windowDays, setWindowDays] = useState(7)
  const cells = consistencyHeatmap(t.history, ui.today, 12)
  const activeDays = cells.filter((c) => c.workouts > 0).length
  const balance = muscleGroupVolume(t, ui.today, u, windowDays)
  const maxSets = Math.max(1, ...balance.map((b) => b.sets))
  return (
    <div className="split training-split">
      <section className="panel stack">
        <div className="between">
          <h2>12-week consistency</h2>
          <strong className="gold">{activeDays} active days</strong>
        </div>
        <div className="heatmap-grid" role="img" aria-label="12-week workout consistency heatmap">
          {cells.map((c) => (
            <span
              key={c.date}
              className={'heat-cell lvl-' + c.level}
              title={`${c.date}: ${c.workouts} workout${c.workouts === 1 ? '' : 's'} (${c.sets} sets)`}
            />
          ))}
        </div>
        <small>
          Last 84 days ending {ui.today}. Darker mint squares mark higher working-set sessions.
        </small>
      </section>
      <section className="panel stack">
        <div className="between">
          <h2>Muscle-group sets</h2>
          <select
            aria-label="Muscle balance period"
            value={windowDays}
            onChange={(e) => setWindowDays(Number(e.target.value))}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </div>
        {!balance.length ? (
          <p>Log working sets to see weekly volume distribution across muscle groups.</p>
        ) : (
          <div className="stack">
            {balance.map((row) => (
              <div key={row.group} className="muscle-bar-row">
                <div className="between">
                  <strong>{row.group}</strong>
                  <small>
                    {row.sets} sets
                    {row.volume > 0 ? ` · ${row.volume.toLocaleString()} ${u}` : ''}
                  </small>
                </div>
                <div className="muscle-track">
                  <span style={{ width: `${(row.sets / maxSets) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
        <small>Excludes warm-up sets so you can spot push, pull and leg volume imbalances.</small>
      </section>
    </div>
  )
}

function BodyHealthAnalytics({ ui }: { ui: UI }) {
  const t = ui.save.training
  const u = unitOf(ui.p)
  const [range, setRange] = useState(90)
  const [metric, setMetric] = useState<'weight' | 'waist' | 'sleep' | 'steps'>('weight')
  const trends = recoveryTrends(t, u, ui.today, range)
  const [leftDate, setLeftDate] = useState('')
  const [rightDate, setRightDate] = useState('')

  const series =
    metric === 'weight'
      ? {
          points: trends.weight,
          overlay: trends.weightAverage,
          unit: u,
          label: 'Body weight (gold dashed line = 7-day moving average)',
        }
      : metric === 'waist'
        ? {
            points: trends.waist,
            overlay: undefined,
            unit: u === 'kg' ? 'cm' : 'in',
            label: 'Waist',
          }
        : metric === 'sleep'
          ? { points: trends.sleep, overlay: undefined, unit: 'h', label: 'Sleep' }
          : { points: trends.steps, overlay: undefined, unit: 'steps', label: 'Daily steps' }

  const leftPhoto = trends.photos.find((p) => p.date === leftDate) ?? trends.photos[0]
  const rightPhoto =
    trends.photos.find((p) => p.date === rightDate) ?? trends.photos[trends.photos.length - 1]

  return (
    <div className="split training-split">
      <section className="panel stack">
        <h2>Body & health trends</h2>
        <div className="dates">
          <label>
            Metric
            <select value={metric} onChange={(e) => setMetric(e.target.value as typeof metric)}>
              <option value="weight">Body weight + 7d avg</option>
              <option value="waist">Waist</option>
              <option value="sleep">Sleep</option>
              <option value="steps">Steps (Health import)</option>
            </select>
          </label>
          <label>
            Period
            <select value={range} onChange={(e) => setRange(Number(e.target.value))}>
              {[30, 90, 365, 0].map((n) => (
                <option key={n} value={n}>
                  {n ? n + ' days' : 'Lifetime'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Graph
          key={metric + range}
          points={series.points}
          overlay={series.overlay}
          unit={series.unit}
          label={series.label}
        />
        <small>
          Measurements, sleep and steps are purely informational and never change RPG XP or
          penalties.
        </small>
      </section>
      <section className="panel stack">
        <h2>Progress photos</h2>
        {trends.photos.length < 2 ? (
          <p>
            Save at least two recovery check-in photos to compare progress side by side on this
            device.
          </p>
        ) : (
          <div className="stack">
            <div className="dates">
              <label>
                Earlier photo
                <select value={leftPhoto?.date ?? ''} onChange={(e) => setLeftDate(e.target.value)}>
                  {trends.photos.map((p) => (
                    <option key={p.date} value={p.date}>
                      {p.date}
                      {p.mass ? ` · ${p.mass} ${u}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Comparison photo
                <select
                  value={rightPhoto?.date ?? ''}
                  onChange={(e) => setRightDate(e.target.value)}
                >
                  {trends.photos.map((p) => (
                    <option key={p.date} value={p.date}>
                      {p.date}
                      {p.mass ? ` · ${p.mass} ${u}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="photo-compare">
              {leftPhoto && (
                <figure>
                  <img src={leftPhoto.photo} alt={'Check-in ' + leftPhoto.date} />
                  <figcaption>
                    {leftPhoto.date}
                    {leftPhoto.mass ? ` · ${leftPhoto.mass} ${u}` : ''}
                  </figcaption>
                </figure>
              )}
              {rightPhoto && (
                <figure>
                  <img src={rightPhoto.photo} alt={'Check-in ' + rightPhoto.date} />
                  <figcaption>
                    {rightPhoto.date}
                    {rightPhoto.mass ? ` · ${rightPhoto.mass} ${u}` : ''}
                  </figcaption>
                </figure>
              )}
            </div>
          </div>
        )}
      </section>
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
  const [view, setView] = useState<'Exercises' | 'Overview' | 'Body & Health'>(
    initial ? 'Exercises' : ids.length ? 'Exercises' : 'Overview',
  )
  const [id, set] = useState(initial || ids[0]),
    [metric, select] = useState<Metric>(),
    [range, filter] = useState(0)

  const exercisePanel = () => {
    if (!ids.length) {
      return (
        <div className="panel stack">
          <h2>
            <Medal />
            Personal records
          </h2>
          <p>Finish a workout with checked sets to see your first exercise graph and records.</p>
        </div>
      )
    }
    const e = movement(t, ids.includes(id) ? id : ids[0]),
      options = measures(e)
    const key = metric && options.includes(metric) ? metric : options[0]
    const excludeZero = key === 'load' || key === 'volume' || key === 'e1rm'
    const rows = timeline(t, e.id, u).filter(
      (x) => (!range || x.w.date >= shift(ui.today, 1 - range)) && (!excludeZero || x[key] > 0),
    )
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
            Working volume, heaviest set and estimated 1RM (Epley) exclude warm-up sets. Paired
            weights use the combined load.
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

  return (
    <div className="stack">
      <div className="options">
        {(['Exercises', 'Overview', 'Body & Health'] as const).map((tab) => (
          <button key={tab} aria-pressed={view === tab} onClick={() => setView(tab)}>
            {tab}
          </button>
        ))}
      </div>
      {view === 'Exercises' && exercisePanel()}
      {view === 'Overview' && <OverviewAnalytics ui={ui} />}
      {view === 'Body & Health' && <BodyHealthAnalytics ui={ui} />}
    </div>
  )
}
