import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Plus,
  Search,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import { Dialog, type UI } from '../ui.tsx'
import { Select } from '../editor.tsx'
import {
  equipment,
  goals,
  groups,
  library,
  methods,
  newLine,
  type Block,
  type Exercise,
  type SetLine,
  type Template,
} from './library.ts'
import {
  asUnit,
  duration,
  elapsed,
  inputValid,
  movement,
  previous,
  remaining,
  stats,
  pause,
  checkSession,
  checkTemplate,
  type Session,
  type Workout,
  type Training,
} from './model.ts'
import type { WorkoutAction } from './actions.ts'

export const dispatch = (ui: UI, action: WorkoutAction, revision?: number) =>
  ui.run({ type: 'training', action, revision })
export function NumberField({
  label,
  value,
  change,
  decimal = false,
  max = 100000,
  disabled = false,
}: {
  label: string
  value: number
  change: (n: number) => void
  decimal?: boolean
  max?: number
  disabled?: boolean
}) {
  const [raw, set] = useState<string>()
  return (
    <input
      aria-label={label}
      disabled={disabled}
      inputMode={decimal ? 'decimal' : 'numeric'}
      placeholder="0"
      value={raw ?? (value || '')}
      onFocus={(e) => e.target.select()}
      onBlur={() => set(undefined)}
      onChange={(e) => {
        const text = e.target.value.replace(',', '.')
        if (!(decimal ? /^\d{0,6}(\.\d{0,3})?$/ : /^\d{0,6}$/).test(text) || +text > max) return
        set(text)
        change(Number(text) || 0)
      }}
    />
  )
}
export function Custom({ ui, close }: { ui: UI; close: () => void }) {
  const [e, set] = useState<Exercise>({
    id: crypto.randomUUID(),
    name: '',
    description: '',
    group: 'Full body',
    method: 'Weight & reps',
    equipment: 'Other',
  })
  const [error, warn] = useState('')
  return (
    <Dialog title="Custom exercise" close={close}>
      <div className="stack">
        <label>
          Exercise name
          <input
            maxLength={100}
            value={e.name}
            onChange={(x) => set({ ...e, name: x.target.value })}
          />
        </label>
        <Select
          label="Muscle group or type"
          value={e.group}
          options={groups}
          change={(group) => set({ ...e, group })}
        />
        <Select
          label="Equipment"
          value={e.equipment}
          options={equipment}
          change={(equipment) => set({ ...e, equipment })}
        />
        <Select
          label="Tracking"
          value={e.method}
          options={methods}
          change={(method) => set({ ...e, method })}
        />
        <label>
          Description
          <textarea
            maxLength={1200}
            value={e.description}
            onChange={(x) => set({ ...e, description: x.target.value })}
          />
        </label>
        {error && (
          <p role="alert" className="loss">
            {error}
          </p>
        )}
        <button
          className="primary"
          disabled={!e.name.trim() || !e.description.trim()}
          onClick={async () => {
            if (await dispatch(ui, { op: 'exercise', value: e })) close()
            else warn('Check that the name is unique and try again.')
          }}
        >
          Save exercise
        </button>
      </div>
    </Dialog>
  )
}
export function Library({
  ui,
  choose,
  exclude = [],
  extra,
}: {
  ui: UI
  choose: (id: string) => void
  exclude?: string[]
  extra?: (id: string) => ReactNode
}) {
  const t = ui.save.training
  const [search, find] = useState(''),
    [group, filter] = useState(''),
    [gear, pick] = useState(t.gear.length ? 'preferred' : ''),
    [add, create] = useState(false)
  const list = [...t.custom, ...library].filter(
    (e) =>
      !exclude.includes(e.id) &&
      (!group || e.group === group) &&
      (!gear || (gear === 'preferred' ? t.gear.includes(e.equipment) : gear === e.equipment)) &&
      [e.name, e.description, e.equipment, e.group]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  return (
    <div className="stack vault">
      <label className="finder">
        <Search size={18} />
        <input
          type="search"
          aria-label="Search exercises"
          placeholder="Search exercises"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      </label>
      <div className="dates">
        <select aria-label="Filter group" value={group} onChange={(e) => filter(e.target.value)}>
          <option value="">All groups</option>
          {groups.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select aria-label="Filter equipment" value={gear} onChange={(e) => pick(e.target.value)}>
          <option value="">All equipment</option>
          {t.gear.length > 0 && <option value="preferred">My equipment</option>}
          {equipment.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="between">
        <small>{list.length} exercises</small>
        <button className="textbtn" onClick={() => create(true)}>
          <Plus size={16} />
          Custom exercise
        </button>
      </div>
      {!list.length && <p>No matching exercises. Try another filter or add your own.</p>}
      <div className="library-grid">
        {list.map((e) => (
          <div className="lift-row" key={e.id}>
            <button className="wide" aria-label={'Add ' + e.name} onClick={() => choose(e.id)}>
              <span className="grow">
                <strong>{e.name}</strong>
                <small>
                  {e.group} · {e.equipment} · {e.method}
                </small>
              </span>
              <Plus size={19} className="gold" />
            </button>
            <p>{e.description}</p>
            {extra?.(e.id)}
          </div>
        ))}
      </div>
      {add && (
        <Custom
          ui={ui}
          close={() => {
            create(false)
            find('')
            filter('')
            pick('')
          }}
        />
      )}
    </div>
  )
}
export function blockFor(t: Training, id: string): Block {
  return { exercise: id, sets: [newLine(movement(t, id).method)] }
}
export function describe(e: Exercise, s: SetLine, u: string) {
  return e.method === 'Duration'
    ? duration(s.seconds)
    : e.method === 'Reps'
      ? s.reps + ' reps'
      : s.weight + ' ' + u + ' × ' + s.reps
}
function WorkoutBlocks({
  ui,
  value,
  update,
  mode,
}: {
  ui: UI
  value: Template
  update: (blocks: Block[], rest?: number) => void
  mode: 'template' | 'session' | 'edit'
}) {
  const [picker, show] = useState(false)
  const t = ui.save.training
  const blocks = value.blocks
  const tracking = mode !== 'template'
  const swap = (i: number, j: number) => {
    const next = blocks.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    update(next)
  }
  return (
    <>
      {blocks.map((b, i) => {
        const e = movement(t, b.exercise),
          timed = e.method === 'Duration',
          weighted = e.method === 'Weight & reps'
        const prev = mode === 'edit' ? [] : previous(t, e.id, value.unit)
        const replace = (sets: SetLine[], rest?: number) =>
          update(
            blocks.map((x) => (x === b ? { ...b, sets } : x)),
            rest,
          )
        const last = b.sets.at(-1)!
        return (
          <section className="panel stack block" key={e.id}>
            <div className="between">
              <div className="grow">
                <span className="eyebrow">
                  {String(i + 1).padStart(2, '0')} · {e.group}
                </span>
                <h3>{e.name}</h3>
              </div>
              <div className="lift-actions">
                {i > 0 && (
                  <button
                    className="icon"
                    aria-label={'Move ' + e.name + ' up'}
                    onClick={() => swap(i, i - 1)}
                  >
                    <ChevronUp size={18} />
                  </button>
                )}
                {i + 1 < blocks.length && (
                  <button
                    className="icon"
                    aria-label={'Move ' + e.name + ' down'}
                    onClick={() => swap(i, i + 1)}
                  >
                    <ChevronDown size={18} />
                  </button>
                )}
                <button
                  className="icon"
                  aria-label={'Remove ' + e.name}
                  onClick={() => {
                    if (
                      !b.sets.some((x) => x.done) ||
                      confirm('Remove this exercise and its checked sets?')
                    )
                      update(blocks.filter((x) => x !== b))
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            {prev.length > 0 && (
              <div className="last-set">
                <small>
                  Previous · {prev.map((x) => describe(e, x, value.unit)).join('  /  ')}
                </small>
                {t.suggestions && (
                  <small>
                    Optional target · Repeat your last completed sets if they still suit your plan.
                  </small>
                )}
                {mode === 'session' && !b.sets.some((x) => x.done) && (
                  <button
                    className="textbtn"
                    onClick={() => replace(prev.map((x) => ({ ...x, done: false })))}
                  >
                    Use previous sets
                  </button>
                )}
              </div>
            )}
            <div
              className={
                'set-table' + (weighted ? ' weighted' : '') + (tracking ? ' tracking' : '')
              }
            >
              <span>#</span>
              {weighted && <span>{value.unit}</span>}
              <span>{timed ? 'Seconds' : 'Reps'}</span>
              <span>Rest (s)</span>
              {tracking && <Check size={16} />}
              <span />
              {b.sets.map((s, j) => {
                const change = (patch: Partial<SetLine>) => {
                  const next = { ...s, ...patch }
                  if (!inputValid(e, next)) next.done = false
                  replace(
                    b.sets.map((x, k) => (j === k ? next : x)),
                    patch.done ? s.rest : undefined,
                  )
                }
                const prefix = e.name + ' set ' + (j + 1)
                return (
                  <div key={j} className={'set-fields' + (s.done ? ' logged' : '')}>
                    <b>{j + 1}</b>
                    {weighted && (
                      <NumberField
                        label={prefix + ' weight'}
                        value={s.weight}
                        decimal
                        change={(weight) => change({ weight })}
                      />
                    )}
                    {timed ? (
                      <NumberField
                        label={prefix + ' seconds'}
                        max={86400}
                        value={s.seconds}
                        change={(seconds) => change({ seconds })}
                      />
                    ) : (
                      <NumberField
                        label={prefix + ' reps'}
                        value={s.reps}
                        change={(reps) => change({ reps })}
                      />
                    )}
                    <NumberField
                      label={prefix + ' rest'}
                      value={s.rest}
                      max={3600}
                      change={(rest) => change({ rest })}
                    />
                    {tracking && (
                      <button
                        className="set-check"
                        aria-label={'Complete ' + prefix}
                        aria-pressed={s.done}
                        disabled={!inputValid(e, s)}
                        onClick={() => change({ done: !s.done })}
                      >
                        <Check size={19} strokeWidth={2.5} />
                      </button>
                    )}
                    <button
                      className="remove-set"
                      aria-label={'Remove ' + prefix}
                      disabled={b.sets.length === 1}
                      onClick={() => replace(b.sets.filter((_, k) => j !== k))}
                    >
                      <X size={16} />
                    </button>
                  </div>
                )
              })}
            </div>
            <button
              className="secondary wide"
              disabled={b.sets.length >= 100}
              onClick={() => replace([...b.sets, { ...last, done: false }])}
            >
              <Plus size={17} />
              Add set
            </button>
          </section>
        )
      })}
      <button className="secondary wide" onClick={() => show(true)}>
        <Plus size={18} />
        Add exercise
      </button>
      {picker && (
        <Dialog title="Add exercise" close={() => show(false)}>
          <Library
            ui={ui}
            exclude={blocks.map((b) => b.exercise)}
            choose={(id) => {
              update([...blocks, blockFor(t, id)])
              show(false)
            }}
          />
        </Dialog>
      )}
    </>
  )
}
export function TemplateEditor({
  ui,
  initial,
  close,
}: {
  ui: UI
  initial: Template
  close: () => void
}) {
  const [d, set] = useState(initial),
    [err, warn] = useState('')
  const save = async () => {
    try {
      checkTemplate(ui.save.training, d)
      if (await dispatch(ui, { op: 'template', value: d })) close()
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <div className="stack session-wrap">
      <div className="between">
        <h1>Workout template</h1>
        <button className="textbtn" onClick={close}>
          Cancel
        </button>
      </div>
      <div className="panel stack">
        <label>
          Template name
          <input
            value={d.name}
            maxLength={100}
            onChange={(e) => set({ ...d, name: e.target.value })}
          />
        </label>
        <Select
          label="Training goal"
          options={goals}
          value={d.goal}
          change={(goal) => set({ ...d, goal })}
        />
        <p>
          Enter targets for each set. Blank targets can be filled in during a session. Use the total
          external load across both hands.
        </p>
      </div>
      <WorkoutBlocks mode="template" value={d} ui={ui} update={(blocks) => set({ ...d, blocks })} />
      {err && (
        <p role="alert" className="loss">
          {err}
        </p>
      )}
      <button className="primary wide" onClick={save}>
        Save template
      </button>
    </div>
  )
}
function Clocks({ s, save }: { s: Session; save: (mutate: (prev: Session) => Session) => void }) {
  const [now, tick] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 300)
    return () => clearInterval(timer)
  }, [])
  const left = remaining(s, now)
  return (
    <div className="session-clock">
      <div>
        <small>Workout</small>
        <b>{duration(elapsed(s, now))}</b>
      </div>
      <button
        className="icon"
        aria-label={s.pausedAt ? 'Resume timer' : 'Pause timer'}
        onClick={() => save((cur) => pause(cur, Date.now()))}
      >
        {s.pausedAt ? <Play /> : <Pause />}
      </button>
      <div className="grow" />
      <div className="rest">
        <small>{s.restEnd && !left ? 'Rest complete' : 'Rest'}</small>
        <b>{duration(left)}</b>
      </div>
      {left ? (
        <button className="textbtn" onClick={() => save((cur) => ({ ...cur, restEnd: 0 }))}>
          Skip rest
        </button>
      ) : (
        <button
          className="icon"
          aria-label="Start 60 second rest"
          onClick={() => save((cur) => ({ ...cur, restEnd: (cur.pausedAt || Date.now()) + 60000 }))}
        >
          <Timer />
        </button>
      )}
    </div>
  )
}
export function Tracker({
  ui,
  initial,
  editing = false,
  close,
}: {
  ui: UI
  initial: Session
  editing?: boolean
  close: (id?: string) => void
}) {
  const [s, set] = useState(initial),
    latest = useRef(initial),
    [error, warn] = useState(''),
    [requests, count] = useState(0),
    [confirming, confirmAction] = useState(''),
    [failed, fail] = useState(false)
  const summary = stats(s, s.unit)
  async function save(mutate: (prev: Session) => Session) {
    try {
      const prev = latest.current
      const next = mutate(prev)
      const v = { ...next, version: editing ? prev.version : prev.version + 1 }
      checkSession(ui.save.training, v)
      latest.current = v
      set(v)
      warn('')
      if (!editing) {
        count((n) => n + 1)
        const ok = await dispatch(ui, { op: 'session', value: v })
        count((n) => n - 1)
        if (!ok) fail(true)
      }
    } catch (e) {
      warn((e as Error).message)
    }
  }
  const finish = async (discard = false) => {
    const cur = latest.current
    const ok = await dispatch(
      ui,
      editing
        ? { op: 'correct', value: cur as Workout }
        : { op: discard ? 'discard' : 'finish', id: cur.id, version: cur.version },
    )
    if (ok) close(discard ? undefined : cur.id)
    else {
      confirmAction('')
      warn('Could not save. Reopen Training to check the latest session.')
    }
  }
  const templateCopy = async () => {
    const d = asUnit(latest.current, latest.current.unit)
    d.id = crypto.randomUUID()
    if (await dispatch(ui, { op: 'template', value: d })) ui.notify('Template saved')
  }
  return (
    <div className="stack session-wrap">
      <div className="between">
        <h1>{editing ? 'Edit workout' : 'Active workout'}</h1>
        <button className="textbtn" onClick={() => close()}>
          {editing ? 'Cancel' : 'Minimize'}
        </button>
      </div>
      {!editing && <Clocks s={s} save={save} />}
      {failed && (
        <p className="loss note" role="alert">
          Your save changed or storage is unavailable. Reopen Training before making more changes.
        </p>
      )}
      <div className="panel stack">
        <label>
          Workout name
          <input
            maxLength={100}
            value={s.name}
            onChange={(e) => {
              const name = e.target.value
              void save((cur) => ({ ...cur, name }))
            }}
          />
        </label>
        <div className="between">
          <strong>
            {summary.sets} sets · {summary.volume.toLocaleString()} {s.unit}
          </strong>
          <small>
            {editing
              ? 'Correct checked sets'
              : requests
                ? 'Saving…'
                : failed
                  ? 'Save failed'
                  : 'Saved locally'}
          </small>
        </div>
        <small>
          Enter total weight for all implements. Check a set to count it. Only checked sets go into
          history.
        </small>
      </div>
      <WorkoutBlocks
        ui={ui}
        mode={editing ? 'edit' : 'session'}
        value={s}
        update={(blocks, rest) =>
          void save((cur) => ({
            ...cur,
            blocks,
            restEnd:
              rest === undefined
                ? cur.restEnd
                : rest
                  ? (cur.pausedAt || Date.now()) + rest * 1000
                  : 0,
          }))
        }
      />
      <label>
        Session notes
        <textarea
          value={s.notes}
          maxLength={4000}
          onChange={(e) => {
            const notes = e.target.value
            void save((cur) => ({ ...cur, notes }))
          }}
        />
      </label>
      {error && (
        <p className="loss" role="alert">
          {error}
        </p>
      )}
      <button
        className="primary wide"
        disabled={!!requests || failed || !s.name.trim() || !summary.sets}
        onClick={() => (editing ? finish() : confirmAction('Finish workout'))}
      >
        {editing ? 'Save corrections' : 'Finish workout'}
      </button>
      {!editing && (
        <div className="between">
          <button
            className="textbtn"
            disabled={!s.name.trim() || !s.blocks.length}
            onClick={templateCopy}
          >
            Save as template
          </button>
          <button className="textbtn loss" onClick={() => confirmAction('Discard workout')}>
            Discard workout
          </button>
        </div>
      )}
      {confirming && (
        <Dialog title={confirming} close={() => confirmAction('')}>
          <div className="stack">
            <p>
              {confirming.startsWith('Discard')
                ? 'Remove this unfinished workout and its sets? No XP will change.'
                : s.name +
                  ' · ' +
                  summary.sets +
                  ' completed sets · ' +
                  summary.reps +
                  ' reps · ' +
                  summary.volume.toLocaleString() +
                  ' ' +
                  s.unit +
                  ' volume. Any unchecked sets will be left out.'}
            </p>
            {!confirming.startsWith('Discard') && (
              <p>
                Earn workout XP once. An existing quick log or matching import shares its award.
              </p>
            )}
            <button
              className={confirming.startsWith('Discard') ? 'danger' : 'primary'}
              disabled={!!requests}
              onClick={() => finish(confirming.startsWith('Discard'))}
            >
              {confirming.startsWith('Discard') ? 'Confirm discard' : 'Save workout'}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
