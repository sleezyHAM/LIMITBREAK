import { useEffect, useState } from 'react'
import { BookOpen, Headphones, Pause, Play, Timer as Watch } from 'lucide-react'
import { Dialog, type UI } from '../ui.tsx'
import {
  clock,
  daily,
  elapsed,
  isAudio,
  isReading,
  rules,
  targetName,
  uid,
  type Book,
  type Timer,
} from './model.ts'
import type { LearnAction } from './actions.ts'
export const send = (ui: UI, action: LearnAction, revision = ui.save.learning.revision) =>
  ui.run({ type: 'learning', revision, action })
export type SheetProps = { ui: UI; close: () => void }
export function Cover({ book: b }: { book: Book }) {
  if (b.cover) return <img className="folio" src={b.cover} alt="" />
  return (
    <span aria-hidden className={'folio bound tone' + ((b.title.trim().charCodeAt(0) || 0) % 4)}>
      {isAudio(b) ? <Headphones size={20} /> : <BookOpen size={20} />}
      <b>{b.title.trim().charAt(0).toUpperCase()}</b>
    </span>
  )
}
export const positionLabel = (b: Book) =>
  (isAudio(b) ? 'Minute ' : 'Page ') +
  b.position +
  (b.total ? ' of ' + b.total : '') +
  (b.chapter ? ' · ' + b.chapter : '')
export function Minutes({
  label,
  value,
  set,
  max = 1000000,
}: {
  label: string
  value: number
  set: (x: number) => void
  max?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={0}
        max={max}
        inputMode="numeric"
        placeholder="0"
        value={value || ''}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isSafeInteger(n) && n >= 0 && n <= max) set(n)
        }}
      />
    </label>
  )
}
export function WatchFace({ timer }: { timer: Timer }) {
  const [now, tick] = useState(Date.now())
  useEffect(() => {
    tick(Date.now())
    if (timer.paused) return
    const t = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(t)
  }, [timer.paused, timer.start])
  return <b className="reading-clock">{clock(elapsed(timer, now))}</b>
}
export function Running({ ui, finish }: { ui: UI; finish: () => void }) {
  const l = ui.save.learning,
    t = l.timer
  const [waiting, lock] = useState(false),
    [ending, request] = useState(false)
  useEffect(() => {
    if (ending && t?.paused) {
      request(false)
      finish()
    }
  }, [ending, t?.paused, finish])
  const toggle = async (end: boolean) => {
    if (!t || waiting) return
    lock(true)
    if (end) {
      if (t.paused || (await send(ui, { op: 'pause' }))) request(true)
    } else await send(ui, { op: t.paused ? 'resume' : 'pause' })
    lock(false)
  }
  if (!t) return null
  return (
    <div className="panel running stack">
      <div className="between">
        <div className="grow">
          <small>{t.paused ? 'Paused' : isReading(l, t.target) ? 'Reading' : 'Studying'}</small>
          <strong>{targetName(l, t.target)}</strong>
        </div>
        <WatchFace timer={t} />
      </div>
      <div className="between">
        <button
          className="textbtn"
          disabled={waiting}
          onClick={() => {
            if (confirm('Discard this timer without logging time?')) send(ui, { op: 'discard' })
          }}
        >
          Discard
        </button>
        <button className="secondary" disabled={waiting} onClick={() => toggle(false)}>
          {t.paused ? <Play size={15} /> : <Pause size={15} />}
          {t.paused ? 'Resume' : 'Pause'}
        </button>
        <button className="primary" disabled={waiting} onClick={() => toggle(true)}>
          End session
        </button>
      </div>
    </div>
  )
}
export function Log({ ui, close, id, timed }: { id: string; timed: boolean } & SheetProps) {
  const l = ui.save.learning,
    b = l.books.find((x) => x.id === id),
    item = b ? 'read' : 'study'
  const [version] = useState(l.revision),
    [key] = useState(uid),
    [position, set] = useState(b?.position ?? 0),
    [chapter, update] = useState(b?.chapter ?? ''),
    [mins, time] = useState(0),
    [note, write] = useState(''),
    [busy, lock] = useState(false)
  const seconds = timed && l.timer ? elapsed(l.timer, Date.now()) : mins * 60
  const save = async () => {
    lock(true)
    if (
      await send(
        ui,
        { op: 'log', id: key, target: id, timed, position, chapter, note, seconds },
        version,
      )
    )
      close()
    lock(false)
  }
  return (
    <Dialog title={b ? 'Reading session' : 'Study session'} close={close}>
      <div className="stack">
        <h3>{targetName(l, id)}</h3>
        {timed && l.timer ? (
          <>
            <WatchFace timer={l.timer} />
            {!seconds && <p>Resume the timer for at least a second to log this session.</p>}
          </>
        ) : (
          <Minutes label="Minutes spent" value={mins} set={time} max={1440} />
        )}
        {b && (
          <>
            <Minutes
              label={isAudio(b) ? 'Ending minute' : 'Ending page'}
              value={position}
              set={set}
            />
            <label>
              Chapter
              <input value={chapter} maxLength={120} onChange={(e) => update(e.target.value)} />
            </label>
          </>
        )}
        <label>
          Session notes
          <textarea maxLength={3000} value={note} onChange={(e) => write(e.target.value)} />
        </label>
        <small>
          {Math.floor(daily(l, ui.today, item) / 60)} min logged today. Each {rules[item] / 60}{' '}
          minutes of {b ? 'reading or listening' : 'study'} is worth {b ? 25 : 20} base XP. Next
          award · +{ui.reward(b ? 25 : 20)} XP. The first award is shared with quick log.
        </small>
        <button className="primary" disabled={!seconds || busy} onClick={save}>
          Save session
        </button>
      </div>
    </Dialog>
  )
}
export function LogControls({ ui, id, log }: { ui: UI; id: string; log: () => void }) {
  return ui.save.learning.timer ? (
    <p className="note">Finish the active timer above before starting another session.</p>
  ) : (
    <div className="dates">
      <button
        className="primary"
        onClick={async () => {
          if (await send(ui, { op: 'start', target: id })) window.scrollTo(0, 0)
        }}
      >
        <Watch size={17} />
        Start timer
      </button>
      <button className="secondary" onClick={log}>
        Log session
      </button>
    </div>
  )
}
