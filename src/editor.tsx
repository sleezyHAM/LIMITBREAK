import { WeeklyLink } from './weekly.tsx'
import { useState, type ReactNode } from 'react'
import {
  ChevronDown,
  Flag,
  GitBranch,
  ImagePlus,
  Paperclip,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import {
  branches,
  catalog,
  keys,
  names,
  rules,
  tierLoss,
  penaltyCap,
  type Branch,
} from './rules.ts'
import {
  canRequire,
  categories,
  createDraft,
  defaults,
  descendants,
  difficulties,
  kinds,
  newTask,
  priorities,
  period,
  rhythms,
  routines,
  validateDraft,
  type Draft,
  type Kind,
  type Plan,
  type Task,
} from './missions.ts'
import { Importance, LossPreview } from './importance.tsx'
import { priorMisses } from './engine.ts'
import { Dialog, type UI } from './ui.tsx'

export function Select<T extends string>({
  label,
  value,
  options,
  change,
  disabled = false,
}: {
  label: string
  value: T
  options: readonly T[]
  change: (value: T) => void
  disabled?: boolean
}) {
  return (
    <label>
      {label}
      <select value={value} disabled={disabled} onChange={(e) => change(e.target.value as T)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
export function Fold({
  title,
  children,
  expanded = false,
}: {
  title: string
  children: ReactNode
  expanded?: boolean
}) {
  const [open, set] = useState(expanded)
  return (
    <section className="fold">
      <button className="between wide" aria-expanded={open} onClick={() => set(!open)}>
        {title}
        <ChevronDown size={17} />
      </button>
      {open && <div className="stack">{children}</div>}
    </section>
  )
}
function Checklist({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const [expanded, select] = useState('')
  const tasks = draft.tasks
  function fields(parent = '', depth = 0): ReactNode {
    return tasks
      .filter((t) => t.parent === parent)
      .map((t) => {
        const update = (patch: Partial<Task>) =>
          set({ tasks: tasks.map((x) => (x.id === t.id ? { ...x, ...patch } : x)) })
        const below = descendants(draft, t.id)
        const candidates = tasks.filter(
          (x) => x.id !== t.id && !below.includes(x) && !descendants(draft, x.id).includes(t),
        )
        return (
          <div className={'task-edit' + (depth > 0 && depth < 4 ? ' indent' : '')} key={t.id}>
            <div className="flex">
              {t.milestone && <Flag size={15} className="gold" />}
              <input
                aria-label={depth ? 'Subtask title' : 'Objective title'}
                placeholder={depth ? 'Subtask' : 'Objective'}
                value={t.title}
                maxLength={200}
                onChange={(e) => update({ title: e.target.value })}
              />
              <button
                className="icon"
                aria-label={'Task options ' + t.title}
                aria-expanded={expanded === t.id}
                onClick={() => select(expanded === t.id ? '' : t.id)}
              >
                <Settings2 size={18} />
              </button>
            </div>
            {expanded === t.id && (
              <div className="stack subform">
                <div className="dates">
                  <Select
                    label="Task priority"
                    value={t.priority}
                    options={priorities}
                    change={(priority) => update({ priority })}
                  />
                  <label>
                    Minutes
                    <input
                      type="number"
                      min={0}
                      value={t.minutes || ''}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        update({ minutes: Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0 })
                      }}
                    />
                  </label>
                </div>
                <label>
                  Task due date
                  <input
                    type="date"
                    value={t.due}
                    onChange={(e) => update({ due: e.target.value })}
                  />
                </label>
                <label>
                  Task notes
                  <textarea
                    value={t.notes}
                    maxLength={3000}
                    onChange={(e) => update({ notes: e.target.value })}
                  />
                </label>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={t.milestone}
                    onChange={(e) => update({ milestone: e.target.checked })}
                  />
                  Milestone
                </label>
                {candidates.length > 0 && (
                  <div>
                    <strong>Depends on</strong>
                    {candidates.map((x) => (
                      <label key={x.id} className="toggle">
                        <input
                          type="checkbox"
                          checked={t.needs.includes(x.id)}
                          onChange={(e) =>
                            update({
                              needs: e.target.checked
                                ? [...t.needs, x.id]
                                : t.needs.filter((id) => id !== x.id),
                            })
                          }
                        />
                        {x.title || 'Untitled'}
                      </label>
                    ))}
                  </div>
                )}
                <button
                  className="danger"
                  onClick={() => {
                    const ids = [t, ...below].map((x) => x.id)
                    if (below.length && !confirm('Remove this objective and its subtasks?')) return
                    set({
                      tasks: tasks
                        .filter((x) => !ids.includes(x.id))
                        .map((x) => ({ ...x, needs: x.needs.filter((n) => !ids.includes(n)) })),
                    })
                  }}
                >
                  <Trash2 size={16} />
                  Remove task
                </button>
              </div>
            )}
            <button
              className="textbtn subadd"
              aria-label={'Add subtask to ' + t.title}
              onClick={() => set({ tasks: [...tasks, newTask('', t.id)] })}
            >
              <GitBranch size={14} />
              Add subtask
            </button>
            {fields(t.id, depth + 1)}
          </div>
        )
      })
  }
  return (
    <div className="task-editor">
      <div className="between">
        <h3>Objectives</h3>
        <button className="textbtn" onClick={() => set({ tasks: [...tasks, newTask()] })}>
          <Plus size={16} />
          Add objective
        </button>
      </div>
      {fields()}
      {tasks.length > 0 && (
        <small>
          Task options include dependencies, notes, dates, effort and milestones. Only the last
          level of each branch counts toward progress.
        </small>
      )}
    </div>
  )
}
async function imageData(file: File) {
  const img = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1200 / Math.max(img.width, img.height))
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  return canvas.toDataURL('image/jpeg', 0.8)
}
async function fileData(file: File) {
  if (file.size > 2 * 1024 * 1024 || !file.size)
    throw Error('Choose a non-empty attachment up to 2 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return { name: file.name, data: 'data:application/octet-stream;base64,' + btoa(text) }
}
export function Editor({
  ui,
  draft,
  update,
  revision,
  ai = false,
  onSaved,
}: {
  ui: UI
  draft: Draft
  update: (draft: Draft) => void
  revision?: number
  ai?: boolean
  onSaved?: () => void
}) {
  const d = draft
  const [error, warn] = useState(''),
    [busy, working] = useState(false)
  const set = (patch: Partial<Draft>) => {
    const next = { ...d, ...patch }
    if (!canRequire(next)) next.required = false
    warn('')
    update(next)
  }
  const tier = d.tier ?? 'Standard'
  const recurring = d.rhythm !== 'Once'
  const firstDue = ui.save.plans
    .find((p) => p.id === d.id)
    ?.runs.find((r) => r.result === 'Open')?.due
  const prior = recurring ? priorMisses(ui.save.ledger, firstDue || d.start, { planId: d.id }) : 0
  const raw = tierLoss(ui.p.mode, tier, ui.level.level, prior)
  const cap = penaltyCap(period(d), ui.p)
  const loss = Math.min(raw, cap)
  const maximum = recurring ? Math.min(tierLoss(ui.p.mode, tier, Infinity, 4), cap) : loss
  const estimate = ui.reward(d.xp, catalog.find((a) => a.id === d.link)?.xp ?? 0)
  async function upload(file: File | undefined, cover = false) {
    if (!file) return
    working(true)
    try {
      if (cover) set({ image: await imageData(file) })
      else set({ files: [...d.files, await fileData(file)] })
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to read file.')
    } finally {
      working(false)
    }
  }
  async function publish() {
    try {
      validateDraft(d)
    } catch (e) {
      warn((e as Error).message)
      return
    }
    working(true)
    if (await ui.run({ type: 'publish', draft: { ...d, tier }, revision })) onSaved?.()
    working(false)
  }
  return (
    <div className="stack editor">
      <div className="dates">
        <Select
          label="Type"
          value={d.kind}
          options={kinds}
          disabled={!!revision}
          change={(kind) =>
            set({
              kind,
              category: kind === 'Project' ? 'Main' : kind === 'Habit' ? 'Daily' : 'Side',
              rhythm: kind === 'Habit' ? 'Daily' : 'Once',
              avoid: false,
              xp: kind === 'Habit' ? 10 : kind === 'Project' ? 500 : 50,
            })
          }
        />
        <Select
          label="Category"
          value={d.category}
          options={categories}
          change={(category) =>
            set({
              category,
              xp: defaults[category],
              ...(!revision && ['Daily', 'Weekly'].includes(category)
                ? { rhythm: category as 'Daily' | 'Weekly' }
                : {}),
            })
          }
        />
      </div>
      <label>
        Title
        <input
          value={d.title}
          placeholder={d.kind === 'Habit' ? 'Plan the day' : 'Give your quest a name'}
          maxLength={120}
          onChange={(e) => set({ title: e.target.value })}
        />
      </label>
      <label>
        Description
        <textarea
          rows={2}
          placeholder="What will success look like?"
          value={d.description}
          maxLength={10000}
          onChange={(e) => set({ description: e.target.value })}
        />
      </label>
      <div className="dates">
        <label>
          Attribute
          <select
            value={d.branch}
            onChange={(e) => {
              const branch = e.target.value as Branch
              set({ branch, skill: branches[branch][0], link: '', required: false })
            }}
          >
            {keys.map((b) => (
              <option value={b} key={b}>
                {names[b]}
              </option>
            ))}
          </select>
        </label>
        <Select
          label="Skill"
          options={branches[d.branch]}
          value={d.skill}
          change={(skill) => set({ skill })}
        />
        <Select
          label="Priority"
          options={priorities}
          value={d.priority}
          change={(priority) => set({ priority })}
        />
        <Select
          label="Difficulty"
          options={difficulties}
          value={d.difficulty}
          change={(difficulty) => set({ difficulty })}
        />
      </div>
      {d.kind === 'Habit' && (
        <>
          <Select
            label="Routine"
            options={routines}
            value={d.routine}
            change={(routine) => set({ routine })}
          />
          <label className="toggle">
            <input
              type="checkbox"
              checked={d.avoid}
              onChange={(e) => set({ avoid: e.target.checked })}
            />
            Habit I want to stop
          </label>
          {d.avoid && (
            <p>
              Record a check-in, including setbacks. The outcome never affects XP or your
              commitments.
            </p>
          )}
        </>
      )}
      <div className="dates">
        <Select
          label="Repeat"
          options={rhythms}
          value={d.rhythm}
          change={(rhythm) => set({ rhythm, due: '', end: '' })}
        />
        <label>
          Starts
          <input
            type="date"
            disabled={!!revision}
            min={ui.today}
            value={d.start}
            onChange={(e) => set({ start: e.target.value })}
          />
        </label>
      </div>
      {d.rhythm === 'Selected days' && (
        <div className="dayselect">
          {[1, 2, 3, 4, 5, 6, 0].map((i) => (
            <button
              key={i}
              aria-pressed={d.days.includes(i)}
              onClick={() =>
                set({ days: d.days.includes(i) ? d.days.filter((n) => n !== i) : [...d.days, i] })
              }
            >
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][i]}
            </button>
          ))}
        </div>
      )}
      {d.rhythm === 'Once' ? (
        <label>
          Deadline (optional)
          <input
            type="date"
            min={d.start}
            value={d.due}
            onChange={(e) => set({ due: e.target.value })}
          />
        </label>
      ) : (
        <>
          <label>
            Last start date (optional)
            <input
              type="date"
              min={d.start}
              value={d.end}
              onChange={(e) => set({ end: e.target.value })}
            />
          </label>
          <small>
            {d.rhythm === 'Monthly'
              ? 'The first checklist starts on your chosen date. Each month ends on its last day or your end date.'
              : d.rhythm === 'Weekly'
                ? 'Each occurrence lasts seven days.'
                : 'Each scheduled date has its own checklist.'}{' '}
            Completion and rewards reset for each new occurrence.
          </small>
        </>
      )}
      <Checklist draft={d} set={set} />
      <Fold title="Notes, cover & attachments">
        <label>
          Notes
          <textarea
            value={d.notes}
            maxLength={10000}
            onChange={(e) => set({ notes: e.target.value })}
          />
        </label>
        {d.image && (
          <>
            <img className="cover" src={d.image} alt="Cover" />
            <button className="secondary" onClick={() => set({ image: '' })}>
              Remove cover
            </button>
          </>
        )}
        <label className="file">
          <ImagePlus size={18} />
          Upload cover
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => upload(e.target.files?.[0], true)}
          />
        </label>
        {d.files.map((f, i) => (
          <div key={i} className="between">
            <span>{f.name}</span>
            <button
              className="icon"
              aria-label={'Remove ' + f.name}
              onClick={() => set({ files: d.files.filter((_, j) => i !== j) })}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {d.files.length < 5 && (
          <label className="file">
            <Paperclip size={17} />
            Attach file (2 MB max)
            <input type="file" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
          </label>
        )}
        <small>
          Stored locally and included in exported saves. Files and private notes are excluded from
          AI requests.
        </small>
      </Fold>
      <label>
        Linked activity
        <select
          value={d.link}
          onChange={(e) => {
            const a = catalog.find((x) => x.id === e.target.value)
            set({
              link: e.target.value,
              ...(a ? { branch: a.branch, skill: a.skills[0] } : {}),
              required: false,
              xp: a ? 0 : defaults[d.category],
            })
          }}
        >
          <option value="">None · independent objective</option>
          {catalog.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      <small>
        {d.link
          ? 'Logging this activity can finish the quest. Its base XP is counted once. Set only an additional bonus here.'
          : 'Link an activity when this is the same action as a Home objective.'}
      </small>
      <div className="dates">
        <label>
          {d.link ? 'Bonus XP' : 'XP reward'}
          <input
            type="number"
            min={0}
            max={2500}
            value={d.xp || ''}
            placeholder="0"
            onChange={(e) => {
              const n = Number(e.target.value)
              set({ xp: Number.isFinite(n) ? Math.max(0, Math.min(2500, Math.floor(n))) : 0 })
            }}
          />
        </label>
        <label>
          Extra coins
          <input
            type="number"
            min={0}
            max={500}
            value={d.coins || ''}
            placeholder="0"
            onChange={(e) => {
              const n = Number(e.target.value)
              set({ coins: Number.isFinite(n) ? Math.max(0, Math.min(500, Math.floor(n))) : 0 })
            }}
          />
        </label>
      </div>
      <small>
        {d.xp} base XP · Estimated now +{estimate} XP and{' '}
        {Math.floor(estimate / rules.perCoin) + d.coins} Limit Coins. Your level and today’s
        activity affect the final award.
      </small>
      {d.branch === 'physical' && revision === undefined && (
        <>
          <small>
            For a required weekly workout target, use this preset instead of the draft above.
          </small>
          <WeeklyLink ui={ui} />
        </>
      )}
      <Importance tier={tier} change={(tier) => set({ tier })} />
      {canRequire(d) ? (
        <>
          <label className="toggle">
            <input
              type="checkbox"
              checked={d.required}
              onChange={(e) => set({ required: e.target.checked })}
            />
            {d.link.startsWith('hygiene-')
              ? 'Required hygiene commitment'
              : 'Required work, planning or study commitment'}
          </label>
          <small>
            Only select for actions you control. Never select for health, rest, exercise,
            relationships, finances, abstinence or other outcomes.
          </small>
        </>
      ) : (
        <small>Always optional. For a required hygiene routine, use the Hygiene page.</small>
      )}
      <div className="note">
        {d.required && loss ? (
          <>
            <LossPreview
              loss={loss}
              maximum={maximum}
              raw={raw}
              prior={prior}
              recurring={recurring}
            />
            <p>
              Grace period of {ui.p.grace}h. Rest and the {cap} XP {period(d)} cap apply.
            </p>
          </>
        ) : (
          <>No XP penalty. Grace period of {ui.p.grace}h.</>
        )}
        {revision !== undefined && (
          <small>
            Saving accepts these terms for open and future occurrences. Completed rewards stay
            fixed.
          </small>
        )}
      </div>
      {error && (
        <p role="alert" className="loss">
          {error}
        </p>
      )}
      <button className="primary wide" disabled={busy} onClick={publish}>
        {ai ? 'Approve & activate' : revision ? 'Save changes' : 'Accept ' + d.kind.toLowerCase()}
      </button>
    </div>
  )
}
export function Compose({
  ui,
  kind,
  existing,
  start,
}: {
  ui: UI
  kind: Kind
  existing?: Plan
  start?: string
}) {
  const [revision] = useState(existing?.revision)
  const [d, update] = useState<Draft>(
    () =>
      existing ??
      createDraft(kind, start || ui.today, kind === 'Project' ? 'career' : 'discipline'),
  )
  return (
    <Dialog title={(existing ? 'Edit ' : 'New ') + d.kind.toLowerCase()} close={ui.close}>
      <Editor ui={ui} draft={d} update={update} revision={revision} />
    </Dialog>
  )
}
