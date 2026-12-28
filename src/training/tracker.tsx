import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Pause,
  Play,
  Plus,
  Search,
  StickyNote,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import {
  androidCancelRestTimer,
  androidHealthWriteWorkout,
  androidKeepScreenOn,
  androidScheduleRestTimer,
  isAndroidHost,
  triggerHaptic,
} from '../android.ts'
import { Dialog, type UI } from '../ui.tsx'
import { Select } from '../editor.tsx'
import {
  equipment,
  goals,
  groups,
  hasWeight,
  isDistanceMethod,
  isTimedMethod,
  library,
  methods,
  newLine,
  setKinds,
  type Block,
  type Exercise,
  type SetKind,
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
  type Unit,
} from './model.ts'
import {
  calculatePlates,
  defaultBarWeight,
  formatPace,
  generateWarmupRamp,
  playRestChime,
  suggestNextTarget,
} from './tools.ts'
import type { WorkoutAction } from './actions.ts'

export const dispatch = (ui: UI, action: WorkoutAction, revision?: number) =>
  ui.run({ type: 'training', action, revision })

const kindBadge: Record<SetKind, string> = {
  working: '',
  warmup: 'W',
  drop: 'D',
  failure: 'F',
}
const kindLabel: Record<SetKind, string> = {
  working: 'Working set',
  warmup: 'Warm-up set',
  drop: 'Drop set',
  failure: 'Failure set',
}
const nextKind = (k?: SetKind): SetKind => {
  const idx = setKinds.indexOf(k ?? 'working')
  return setKinds[(idx + 1) % setKinds.length]
}
const rpeOptions = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]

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
  const unit: Unit = u === 'lb' ? 'lb' : 'kg'
  let base: string
  if (isDistanceMethod(e.method)) {
    const dist = s.distance ? `${s.distance} ${unit === 'kg' ? 'km' : 'mi'}` : ''
    const time = s.seconds ? duration(s.seconds) : ''
    const pace = formatPace(s.distance, s.seconds, unit)
    base = [dist, time, pace].filter(Boolean).join(' · ') || duration(s.seconds)
  } else if (e.method === 'Duration') {
    base = duration(s.seconds)
  } else if (e.method === 'Reps') {
    base = s.reps + ' reps'
  } else if (e.method === 'Weighted bodyweight') {
    base = (s.weight ? `+${s.weight} ${u} × ` : 'BW × ') + s.reps
  } else if (e.method === 'Assisted bodyweight') {
    base = (s.weight ? `−${s.weight} ${u} × ` : 'BW × ') + s.reps
  } else {
    base = s.weight + ' ' + u + ' × ' + s.reps
  }
  const tags: string[] = []
  if (s.kind && s.kind !== 'working') tags.push(s.kind)
  if (s.rpe !== undefined) tags.push('RPE ' + s.rpe)
  return tags.length ? `${base} (${tags.join(', ')})` : base
}

function PlateCalculatorDialog({
  exerciseName,
  initialWeight,
  unit,
  onAddWarmups,
  close,
}: {
  exerciseName: string
  initialWeight: number
  unit: Unit
  onAddWarmups?: (sets: SetLine[]) => void
  close: () => void
}) {
  const [target, setTarget] = useState(initialWeight || (unit === 'kg' ? 60 : 135))
  const [bar, setBar] = useState(defaultBarWeight(unit))
  const breakdown = calculatePlates(target, unit, bar)
  const warmups = generateWarmupRamp(target, unit, bar)
  const barChoices = unit === 'kg' ? [20, 15, 10, 0] : [45, 35, 25, 0]
  return (
    <Dialog title={'Plate calculator · ' + exerciseName} close={close}>
      <div className="stack">
        <div className="dates">
          <label>
            Target load ({unit})
            <NumberField label="Target load" decimal value={target} change={setTarget} />
          </label>
          <label>
            Barbell ({unit})
            <select value={bar} onChange={(e) => setBar(Number(e.target.value))}>
              {barChoices.map((b) => (
                <option key={b} value={b}>
                  {b ? `${b} ${unit}` : 'No bar (plates only)'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="note stack">
          <strong>
            Loaded: {breakdown.loaded} {unit}
            {breakdown.remainder > 0 ? ` (${breakdown.remainder} ${unit} short)` : ''}
          </strong>
          {breakdown.perSide.length > 0 ? (
            <>
              <small>Load on each side of the bar:</small>
              <div className="plate-chips">
                {breakdown.perSide.map((p) => (
                  <span key={p.plate} className="plate-chip">
                    {p.count} × {p.plate} {unit}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <small>
              {target <= bar
                ? 'Empty bar (no plates needed).'
                : 'Increase target above bar weight to calculate plates.'}
            </small>
          )}
        </div>
        {onAddWarmups && warmups.length > 0 && (
          <div className="stack">
            <small>
              Warm-up ramp: {warmups.map((w) => `${w.weight} ${unit} × ${w.reps}`).join(' -> ')}
            </small>
            <button
              className="secondary"
              onClick={() => {
                onAddWarmups(warmups)
                close()
              }}
            >
              Insert {warmups.length} warm-up sets
            </button>
          </div>
        )}
      </div>
    </Dialog>
  )
}

function nextSupersetLetter(blocks: Block[]): string {
  const used = new Set(blocks.map((b) => b.superset).filter(Boolean))
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    if (!used.has(ch)) return ch
  }
  return 'S' + (used.size + 1)
}

function normalizeSupersets(blocks: Block[]): Block[] {
  const counts = new Map<string, number>()
  for (const b of blocks) {
    if (b.superset) counts.set(b.superset, (counts.get(b.superset) ?? 0) + 1)
  }
  return blocks.map((b) =>
    b.superset && (counts.get(b.superset) ?? 0) < 2 ? { ...b, superset: undefined } : b,
  )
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
  const [calcBlock, setCalcBlock] = useState<{ index: number; name: string; load: number }>()
  const [openNote, setOpenNote] = useState<string>('')
  const [noteDraft, setNoteDraft] = useState('')
  const t = ui.save.training
  const blocks = value.blocks
  const tracking = mode !== 'template'
  const swap = (i: number, j: number) => {
    const next = blocks.slice()
    ;[next[i], next[j]] = [next[j], next[i]]
    update(normalizeSupersets(next))
  }
  const toggleSuperset = (i: number) => {
    if (i <= 0) return
    const prev = blocks[i - 1]
    const cur = blocks[i]
    const next = blocks.slice()
    if (cur.superset && cur.superset === prev.superset) {
      next[i] = { ...cur, superset: undefined }
    } else {
      const label = prev.superset ?? nextSupersetLetter(blocks)
      next[i - 1] = { ...prev, superset: label }
      next[i] = { ...cur, superset: label }
    }
    update(normalizeSupersets(next))
  }
  return (
    <>
      {blocks.map((b, i) => {
        const e = movement(t, b.exercise),
          timed = isTimedMethod(e.method),
          dist = isDistanceMethod(e.method),
          weighted = hasWeight(e.method)
        const prev = mode === 'edit' ? [] : previous(t, e.id, value.unit)
        const suggestion =
          t.suggestions && prev.length > 0 ? suggestNextTarget(e, prev, value.unit) : undefined
        const replace = (sets: SetLine[], rest?: number) =>
          update(
            blocks.map((x) => (x === b ? { ...b, sets } : x)),
            rest,
          )
        const last = b.sets.at(-1)!
        const savedNote = t.exerciseNotes?.[e.id] ?? ''
        const linkedWithPrev = i > 0 && !!b.superset && blocks[i - 1].superset === b.superset
        const workingLoad = Math.max(
          0,
          ...b.sets.filter((s) => s.kind !== 'warmup').map((s) => s.weight),
          ...prev.filter((s) => s.kind !== 'warmup').map((s) => s.weight),
        )
        const showRpe = !timed
        return (
          <section
            className={'panel stack block' + (b.superset ? ' superset-block' : '')}
            key={e.id}
          >
            <div className="between">
              <div className="grow">
                <span className="eyebrow">
                  {String(i + 1).padStart(2, '0')} · {e.group}
                  {b.superset ? ' · Superset ' + b.superset : ''}
                </span>
                <h3>{e.name}</h3>
              </div>
              <div className="lift-actions">
                {weighted && (
                  <button
                    className="icon"
                    aria-label={'Plate calculator for ' + e.name}
                    title="Plate calculator & warm-up ramp"
                    onClick={() => setCalcBlock({ index: i, name: e.name, load: workingLoad })}
                  >
                    <Calculator size={16} />
                  </button>
                )}
                {i > 0 && (
                  <button
                    className="icon"
                    aria-label={
                      linkedWithPrev
                        ? 'Unlink ' + e.name + ' from superset'
                        : 'Link ' + e.name + ' as superset with previous'
                    }
                    aria-pressed={linkedWithPrev}
                    title={linkedWithPrev ? 'Unlink superset' : 'Pair as superset with above'}
                    onClick={() => toggleSuperset(i)}
                  >
                    <Link2 size={16} className={linkedWithPrev ? 'gold' : undefined} />
                  </button>
                )}
                <button
                  className="icon"
                  aria-label={'Notes for ' + e.name}
                  title="Sticky exercise cues"
                  onClick={() => {
                    if (openNote === e.id) {
                      setOpenNote('')
                    } else {
                      setNoteDraft(savedNote)
                      setOpenNote(e.id)
                    }
                  }}
                >
                  <StickyNote size={16} className={savedNote ? 'gold' : undefined} />
                </button>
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
                      update(normalizeSupersets(blocks.filter((x) => x !== b)))
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            {savedNote && openNote !== e.id && (
              <small className="exercise-cue">Cue: {savedNote}</small>
            )}
            {openNote === e.id && (
              <div className="note stack">
                <label>
                  Sticky note for {e.name} (saved across sessions)
                  <input
                    maxLength={1000}
                    placeholder="e.g. Seat height 4, pause 1s at bottom"
                    value={noteDraft}
                    onChange={(ev) => setNoteDraft(ev.target.value)}
                  />
                </label>
                <div className="dates">
                  <button
                    className="secondary"
                    onClick={async () => {
                      if (
                        await dispatch(ui, { op: 'exerciseNote', exercise: e.id, note: noteDraft })
                      )
                        setOpenNote('')
                    }}
                  >
                    Save cue
                  </button>
                  <button className="textbtn" onClick={() => setOpenNote('')}>
                    Close
                  </button>
                </div>
              </div>
            )}
            {prev.length > 0 && (
              <div className="last-set stack">
                <small>
                  Previous · {prev.map((x) => describe(e, x, value.unit)).join('  /  ')}
                </small>
                {suggestion && <small className="gold">{suggestion.summary}</small>}
                {mode === 'session' && !b.sets.some((x) => x.done) && (
                  <div className="choices">
                    <button
                      className="textbtn"
                      onClick={() => replace(prev.map((x) => ({ ...x, done: false })))}
                    >
                      Use previous sets
                    </button>
                    {suggestion && (
                      <button className="textbtn gold" onClick={() => replace(suggestion.sets)}>
                        Apply progression
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            <div
              className={
                'set-table' +
                (weighted || dist ? ' weighted' : '') +
                (showRpe ? ' with-rpe' : '') +
                (tracking ? ' tracking' : '')
              }
            >
              <span>Set</span>
              {weighted && (
                <span>
                  {e.method === 'Weighted bodyweight'
                    ? `+${value.unit}`
                    : e.method === 'Assisted bodyweight'
                      ? `-${value.unit}`
                      : value.unit}
                </span>
              )}
              {dist && <span>{value.unit === 'kg' ? 'km' : 'mi'}</span>}
              <span>{timed ? 'Sec' : 'Reps'}</span>
              <span>Rest</span>
              {showRpe && <span>RPE</span>}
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
                const tag = kindBadge[s.kind ?? 'working'] || String(j + 1)
                const pace = dist ? formatPace(s.distance, s.seconds, value.unit) : ''
                return (
                  <div key={j} className={'set-fields' + (s.done ? ' logged' : '')}>
                    <button
                      type="button"
                      className={'set-kind ' + (s.kind ?? 'working')}
                      aria-label={prefix + ' type: ' + kindLabel[s.kind ?? 'working']}
                      title="Tap to cycle Working / Warm-up / Drop / Failure"
                      onClick={() => {
                        const nk = nextKind(s.kind)
                        change({ kind: nk === 'working' ? undefined : nk })
                      }}
                    >
                      {tag}
                    </button>
                    {weighted && (
                      <NumberField
                        label={prefix + ' weight'}
                        value={s.weight}
                        decimal
                        change={(weight) => change({ weight })}
                      />
                    )}
                    {dist && (
                      <NumberField
                        label={prefix + ' distance'}
                        value={s.distance ?? 0}
                        decimal
                        max={10000}
                        change={(distance) => change({ distance })}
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
                    {showRpe && (
                      <select
                        className="rpe-select"
                        aria-label={prefix + ' RPE'}
                        value={s.rpe ?? ''}
                        onChange={(ev) =>
                          change({ rpe: ev.target.value ? Number(ev.target.value) : undefined })
                        }
                      >
                        <option value="">-</option>
                        {rpeOptions.map((val) => (
                          <option key={val} value={val}>
                            {val}
                          </option>
                        ))}
                      </select>
                    )}
                    {tracking && (
                      <button
                        className="set-check"
                        aria-label={'Complete ' + prefix}
                        aria-pressed={s.done}
                        disabled={!inputValid(e, s)}
                        onClick={() => {
                          if (!s.done) triggerHaptic('light')
                          change({ done: !s.done })
                        }}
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
                    {pace && <small className="pace-note">Pace: {pace}</small>}
                  </div>
                )
              })}
            </div>
            <button
              className="secondary wide"
              disabled={b.sets.length >= 100}
              onClick={() => replace([...b.sets, { ...last, done: false, kind: undefined }])}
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
      {calcBlock && (
        <PlateCalculatorDialog
          exerciseName={calcBlock.name}
          initialWeight={calcBlock.load}
          unit={value.unit}
          onAddWarmups={
            blocks[calcBlock.index]
              ? (warmups) => {
                  const idx = calcBlock.index
                  const next = blocks.map((blk, bi) =>
                    bi === idx ? { ...blk, sets: [...warmups, ...blk.sets].slice(0, 100) } : blk,
                  )
                  update(next)
                }
              : undefined
          }
          close={() => setCalcBlock(undefined)}
        />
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
  const alertedRef = useRef<number>(0)
  const nameRef = useRef(s.name)
  nameRef.current = s.name

  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 300)
    return () => clearInterval(timer)
  }, [])

  const left = remaining(s, now)

  useEffect(() => {
    if (s.restEnd && !s.pausedAt && s.restEnd > Date.now() + 500) {
      void androidScheduleRestTimer(s.restEnd, nameRef.current || 'Rest complete')
    } else if (!s.restEnd || s.pausedAt > 0) {
      void androidCancelRestTimer()
    }
  }, [s.restEnd, s.pausedAt])

  useEffect(() => {
    if (s.restEnd && !s.pausedAt && left === 0 && alertedRef.current !== s.restEnd) {
      alertedRef.current = s.restEnd
      if (now - s.restEnd < 5000) {
        playRestChime()
        triggerHaptic('complete')
      }
    }
  }, [left, s.restEnd, s.pausedAt, now])

  const adjustRest = (deltaSec: number) =>
    save((prev) => {
      const ref = prev.pausedAt || Date.now()
      const base = Math.max(ref, prev.restEnd || ref)
      const nextEnd = base + deltaSec * 1000
      return { ...prev, restEnd: nextEnd > ref ? nextEnd : 0 }
    })

  return (
    <div className="session-clock">
      <div>
        <small>Workout</small>
        <b>{duration(elapsed(s, now))}</b>
      </div>
      <button
        className="icon"
        aria-label={s.pausedAt ? 'Resume timer' : 'Pause timer'}
        onClick={() => save((prev) => pause(prev, Date.now()))}
      >
        {s.pausedAt ? <Play /> : <Pause />}
      </button>
      <div className="grow" />
      <div className="rest">
        <small>{s.restEnd && !left ? 'Rest complete' : 'Rest'}</small>
        <b>{duration(left)}</b>
      </div>
      {left ? (
        <div className="rest-controls">
          <button
            className="textbtn"
            aria-label="Subtract 15 seconds rest"
            onClick={() => adjustRest(-15)}
          >
            -15s
          </button>
          <button
            className="textbtn"
            aria-label="Add 15 seconds rest"
            onClick={() => adjustRest(15)}
          >
            +15s
          </button>
          <button className="textbtn" onClick={() => save((prev) => ({ ...prev, restEnd: 0 }))}>
            Skip
          </button>
        </div>
      ) : (
        <div className="rest-controls">
          {[60, 90, 120].map((sec) => (
            <button
              key={sec}
              className="textbtn"
              aria-label={`Start ${sec} second rest`}
              onClick={() =>
                save((prev) => ({ ...prev, restEnd: (prev.pausedAt || Date.now()) + sec * 1000 }))
              }
            >
              {sec === 60 ? <Timer size={14} /> : null}
              {sec}s
            </button>
          ))}
        </div>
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
    [error, warn] = useState(''),
    [requests, count] = useState(0),
    [confirming, confirmAction] = useState(''),
    [failed, fail] = useState(false)
  const latest = useRef(initial)
  latest.current = s
  const summary = stats(s, s.unit)
  const keepAwake = !editing && ui.save.training.keepAwake !== false

  useEffect(() => {
    if (!keepAwake) return
    void androidKeepScreenOn(true)
    let sentinel: { release: () => Promise<void> } | undefined
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> }
    }
    const acquire = () => {
      if (document.visibilityState === 'visible') {
        void nav.wakeLock
          ?.request('screen')
          .then((lock) => {
            sentinel = lock
          })
          .catch(() => {})
      }
    }
    acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      document.removeEventListener('visibilitychange', acquire)
      void sentinel?.release().catch(() => {})
      void androidKeepScreenOn(false)
    }
  }, [keepAwake])

  async function save(mutate: Session | ((prev: Session) => Session)) {
    try {
      const prev = latest.current
      const next = typeof mutate === 'function' ? mutate(prev) : mutate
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
    const endedAt = Date.now()
    const ok = await dispatch(
      ui,
      editing
        ? { op: 'correct', value: cur as Workout }
        : { op: discard ? 'discard' : 'finish', id: cur.id, version: cur.version },
    )
    if (ok) {
      void androidCancelRestTimer()
      if (!editing && !discard && isAndroidHost() && ui.save.training.healthWrite) {
        void androidHealthWriteWorkout({
          id: cur.id,
          name: cur.name.trim(),
          goal: cur.goal,
          started: cur.started,
          ended: endedAt,
        }).catch(() => {})
      }
      close(discard ? undefined : cur.id)
    } else {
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
            onChange={(e) => save((prev) => ({ ...prev, name: e.target.value }))}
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
          Tap a set number to mark Warm-up (W), Drop (D) or Failure (F). Warm-ups stay out of
          working volume and PRs.
        </small>
      </div>
      <WorkoutBlocks
        ui={ui}
        mode={editing ? 'edit' : 'session'}
        value={s}
        update={(blocks, rest) =>
          save((prev) => ({
            ...prev,
            blocks,
            restEnd:
              rest === undefined
                ? prev.restEnd
                : rest
                  ? (prev.pausedAt || Date.now()) + rest * 1000
                  : 0,
          }))
        }
      />
      <label>
        Session notes
        <textarea
          value={s.notes}
          maxLength={4000}
          onChange={(e) => save((prev) => ({ ...prev, notes: e.target.value }))}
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
