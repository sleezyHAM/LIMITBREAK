import { useState } from 'react'
import { triggerHaptic } from './android.ts'
import { ListChecks, Check, ChevronRight, Plus, Pencil, Repeat2, Circle, Medal } from 'lucide-react'
import { Bar, Dialog, Intro, type UI } from './ui.tsx'
import { shift } from './engine.ts'
import {
  boardStats,
  target,
  payout,
  exemption,
  expiresAt,
  shortfall,
  type Duty,
  type DutyAction,
  type DutyTerms,
} from './duties.ts'

const page = 'The Daily Five'
export function DailyLink({ ui }: { ui: UI }) {
  const stats = boardStats(ui.save.realm.board, ui.today)
  return (
    <button className="routine-link" aria-label={page} onClick={() => ui.go(page)}>
      <ListChecks />
      <span className="grow">
        {page}
        <small>
          Level {stats.level} · {ui.save.realm.board?.required ? 'Required · ' : ''}
          {stats.done.size >= target
            ? 'Daily goal met'
            : stats.done.size + ' / ' + target + ' complete'}
        </small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
export function DailyFive(ui: UI) {
  const stats = boardStats(ui.save.realm.board, ui.today)
  const { tasks, done } = stats
  const [draft, edit] = useState<Duty>()
  const [busy, wait] = useState(false)
  const [limit, more] = useState(10)
  const todayXP = stats.awards.get(ui.today) ?? 0
  const reached = done.size >= target
  const terms = ui.save.realm.board?.required
  const protectedToday = terms && exemption(ui.p, terms, ui.today)
  const pending: string[] = []
  if (terms)
    for (let d = terms.next; d < ui.today; d = shift(d, 1)) {
      if (!stats.awards.has(d) && !exemption(ui.p, terms, d)) pending.push(d)
    }
  const days = [...stats.days].sort(([a], [b]) => b.localeCompare(a))
  async function send(c: DutyAction | DutyTerms) {
    if (busy) return
    wait(true)
    try {
      if (await ui.run({ type: 'realm', revision: ui.save.realm.revision, action: c })) {
        edit(undefined)
        if (c.mode === 'check' && done.size === target - 1) {
          const next = stats.within + payout >= stats.need && !stats.max
          ui.notify(
            (next ? 'Level up! Daily Five · Level ' + (stats.level + 1) : 'Daily Five complete') +
              ' · +' +
              payout +
              ' XP',
          )
          if (ui.p.haptics) triggerHaptic('complete')
        } else if (c.mode === 'undo' && done.size === target)
          ui.notify('Daily Five reopened · −' + todayXP + ' XP')
      }
    } finally {
      wait(false)
    }
  }
  function add(title = '') {
    edit({ id: '', daily: false, start: ui.today, title })
  }
  return (
    <div className="rituals stack">
      <button className="textbtn" onClick={() => ui.go('Home')}>
        Home
      </button>
      <Intro title={page}>Chores, errands &amp; upkeep</Intro>
      <section className="panel stack five-hero">
        <span className="eyebrow">
          <Medal size={18} /> {stats.rank} · {stats.wins} qualifying{' '}
          {stats.wins === 1 ? 'day' : 'days'}
        </span>
        <div className="between">
          <h2>Level {stats.level}</h2>
          <b>{stats.max ? 'Master' : stats.within + ' / ' + stats.need + ' XP'}</b>
        </div>
        <Bar label="Daily Five level" value={stats.ratio} />
        <div className="five-marks" aria-label={done.size + ' tasks complete'}>
          {Array.from({ length: target }, (_, i) => (
            <span className={done.size > i ? 'met' : ''} key={i}>
              {done.size > i ? <Check size={19} /> : i + 1}
            </span>
          ))}
        </div>
        <strong>
          {reached
            ? 'Daily goal met · +' + todayXP + ' Daily Five XP'
            : done.size + ' / ' + target + ' complete today'}
        </strong>
        <small>
          Add and finish five different tasks today to earn {payout} XP once. This level is separate
          from character XP. Unchecking below five reverses today’s credit.
        </small>
      </section>
      <section className="panel stack">
        <div className="between">
          <h2>Daily commitment</h2>
          <span className="eyebrow">{terms ? 'Required' : 'Optional'}</span>
        </div>
        {ui.p.mode === 'Casual' ? (
          <small>
            Casual mode has no penalties. Switch to Balanced or Hardcore in Settings to make this
            goal required.
          </small>
        ) : (
          <>
            <small>
              When required, each task short of five costs 1 Daily Five XP, up to 5 per day. Extra
              tasks never count against you. Your balance stops at zero.
            </small>
            {!terms ? (
              <>
                <small>
                  Starts today and repeats every day, even with an empty list. Finish by midnight.
                  You have {ui.p.grace}h afterward to excuse a missed day. Rest days are protected.
                </small>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => send({ op: 'dailyFive', mode: 'require', date: ui.today })}
                >
                  Require The Daily Five
                </button>
              </>
            ) : (
              <>
                {protectedToday ? (
                  <strong>Today is protected · No loss</strong>
                ) : reached ? (
                  <strong>Today’s goal is covered</strong>
                ) : (
                  <>
                    <strong>
                      Today · {shortfall(done.size)} remaining · Up to −{shortfall(done.size)} XP
                    </strong>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => send({ op: 'dailyFive', mode: 'excuse', date: ui.today })}
                    >
                      Excuse today
                    </button>
                  </>
                )}
                <small>
                  Finish by midnight. You have {terms.grace}h afterward to excuse a missed day for
                  illness, recovery or emergencies. Planned rest is protected.
                </small>
                {pending.map((d) => (
                  <div key={d} className="note stack">
                    <strong>
                      {d} · {shortfall(stats.days.get(d)?.length ?? 0)} short of five
                    </strong>
                    <small>Grace ends {new Date(expiresAt(d, terms.grace)).toLocaleString()}</small>
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => send({ op: 'dailyFive', mode: 'excuse', date: d })}
                    >
                      Excuse {d}
                    </button>
                  </div>
                ))}
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => send({ op: 'dailyFive', mode: 'pause', date: ui.today })}
                >
                  Make optional
                </button>
                <small>Making this optional also cancels pending penalties.</small>
              </>
            )}
          </>
        )}
      </section>
      <section className="panel stack">
        <div className="between">
          <h2>Today’s list</h2>
          <small>{tasks.length} tasks</small>
        </div>
        {tasks.map((t) => {
          const checked = done.has(t.id)
          return (
            <div className="duty-row" key={t.id}>
              <button
                aria-label={(checked ? 'Uncheck ' : 'Complete ') + t.title}
                disabled={busy}
                aria-pressed={checked}
                className="ritual-row grow"
                onClick={() =>
                  send({ op: 'duty', mode: checked ? 'undo' : 'check', date: ui.today, id: t.id })
                }
              >
                {checked ? <Check size={20} /> : <Circle size={20} />}
                <span className="grow">
                  {t.title}
                  <small>
                    {t.daily ? (
                      <>
                        <Repeat2 size={13} /> Daily
                      </>
                    ) : (
                      'One time'
                    )}
                  </small>
                </span>
              </button>
              {!checked && (
                <button aria-label={'Edit ' + t.title} className="icon" onClick={() => edit(t)}>
                  <Pencil size={17} />
                </button>
              )}
            </div>
          )
        })}
        {tasks.length < target && (
          <small>Add {target - tasks.length} more to reach today’s minimum.</small>
        )}
        <button className="primary" onClick={() => add()}>
          <Plus size={19} /> Add task
        </button>
        {tasks.length < target && (
          <div className="routine-suggestions">
            {[
              'Take out the trash',
              'Wash the dishes',
              'Change the car oil',
              'Do laundry',
              'Make the bed',
              'Water the plants',
              'Pick up groceries',
            ]
              .filter((x) => !tasks.some((t) => t.title === x))
              .map((x) => (
                <button key={x} onClick={() => add(x)}>
                  + {x}
                </button>
              ))}
          </div>
        )}
        <small>At midnight, daily tasks reset and unfinished errands carry over.</small>
      </section>
      <section className="panel stack">
        <h2>Daily history</h2>
        <small>{stats.gross.toLocaleString()} lifetime Daily Five XP</small>
        {stats.history.size > 0 && (
          <small>
            {stats.lost} XP lost · {stats.xp} net Daily Five XP
          </small>
        )}
        {days.length === 0 && <p>Completed tasks will appear here.</p>}
        {days.slice(0, limit).map(([date, items]) => (
          <details key={date}>
            <summary>
              {date} · {items.length} done ·{' '}
              {stats.awards.has(date)
                ? '+' + stats.awards.get(date)
                : stats.history.get(date)?.loss
                  ? '−' + stats.history.get(date)!.loss
                  : '0'}{' '}
              XP
            </summary>
            {stats.history.has(date) && (
              <small>
                {stats.history.get(date)!.reason} · {shortfall(items.length)} short of five ·
                Settled {new Date(stats.history.get(date)!.at).toLocaleString()}
              </small>
            )}
            {items.map((x) => (
              <p key={x.id}>{x.title}</p>
            ))}
          </details>
        ))}
        {days.length > limit && (
          <button className="secondary" onClick={() => more(limit + 20)}>
            Show more
          </button>
        )}
      </section>
      {draft && (
        <Dialog title={draft.id ? 'Edit task' : 'Add task'} close={() => edit(undefined)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              void send({
                op: 'duty',
                mode: draft.id ? 'edit' : 'add',
                date: ui.today,
                id: draft.id || crypto.randomUUID(),
                daily: draft.daily,
                title: draft.title,
              })
            }}
          >
            <label>
              Task name
              <input
                maxLength={90}
                placeholder="e.g. Take out the trash"
                autoComplete="off"
                value={draft.title}
                onChange={(e) => edit({ ...draft, title: e.target.value })}
              />
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={draft.daily}
                onChange={(e) => edit({ ...draft, daily: e.target.checked })}
              />
              Repeat daily
            </label>
            <button className="primary" disabled={busy || !draft.title.trim()}>
              Save task
            </button>
            {draft.id && (
              <button
                type="button"
                disabled={busy}
                className="danger"
                onClick={() => send({ op: 'duty', date: ui.today, mode: 'remove', id: draft.id })}
              >
                Remove task
              </button>
            )}
          </form>
        </Dialog>
      )}
    </div>
  )
}
