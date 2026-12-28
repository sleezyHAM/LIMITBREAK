import {
  androidUpdateWidget,
  isAndroidHost,
  setAndroidBackHandler,
  triggerHaptic,
} from './android.ts'
import { boardStats, target as dailyFiveTarget } from './duties.ts'
import { CloudRoot, CloudDialog } from './cloud-ui.tsx'
import { BackupCenter, RecoveryList, Preview, FilePanel } from './recovery.tsx'
import { requestRetention } from './storage.ts'
import { Journey } from './journey.tsx'
import { FamilyTime } from './realm/life.tsx'
import type { FamilyTarget } from './realm/model.ts'
import { HygieneLink } from './hygiene.tsx'
import { LiveRoot } from './live-ui.tsx'
import { WeeklyGoal } from './weekly.tsx'
import { installHealthBridge } from './training/health.ts'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Check, Flag, ArrowRight } from 'lucide-react'
import {
  activity,
  branches,
  catalog,
  keys,
  practice,
  healthyEating,
  nutritionPractice,
  rates,
  referenceXP,
  names,
  rules,
  type Branch,
} from './rules.ts'
import {
  active,
  day,
  fresh,
  streak,
  track,
  totals,
  nutritionSkill,
  nutritionRefund,
  remainingLoss,
  type Command,
  type Save,
} from './engine.ts'
import { channel, transact, unlock } from './storage.ts'
import { pages } from './pages.tsx'
import { CommitmentForm, Setup, SettingsForm } from './forms.tsx'
import {
  Bar,
  Climb,
  Dialog,
  DialogError,
  Glyph,
  Header,
  Row,
  Stat,
  snapshot,
  tint,
  type Page,
  type Sheet,
  type UI,
} from './ui.tsx'
import { Compose } from './editor.tsx'
import { PlanDetail, FocusTimer } from './journal.tsx'
import { HealthyCheck, NutritionCheck, NutritionLink, NutritionAmounts } from './nutrition.tsx'
import { Companion } from './companion.tsx'
import type { Kind } from './missions.ts'
import './theme.css'
import './layout.css'
import './forms.css'
import './quests.css'
import './realm/realm.css'

function HistoryView(ui: UI) {
  const [filter, search] = useState('')
  const [limit, show] = useState(40)
  const reversible = new Set(
    active(ui.save)
      .filter((e) => e.kind === 'award' || e.kind === 'nutrition')
      .map((e) => e.id),
  )
  const list = ui.save.ledger
    .slice()
    .reverse()
    .filter((e) =>
      [
        e.label ?? activity(e.item).label,
        names[e.branch],
        e.source,
        e.kind,
        e.day,
        ...Object.keys(e.skills),
      ]
        .join(' ')
        .toLowerCase()
        .includes(filter.toLowerCase()),
    )
  return (
    <Dialog title="XP & coin history" close={ui.close}>
      <div className="stack">
        <div className="stats">
          <Stat label="Lifetime gross XP" value={ui.t.gross} />
          <Stat label="Net XP" value={ui.t.xp} />
          <Stat label="XP lost" value={ui.t.lost} />
          <Stat label="Limit Coins" value={ui.t.coins} />
        </div>
        {ui.p.mode !== 'Casual' && (
          <div className="note">
            <strong>Remaining penalty limits</strong>
            <div className="between">
              <small>Daily · Today</small>
              <b>
                {remainingLoss(ui.save, ui.today, ui.p, 'daily')} / {ui.p.dayCap} XP
              </b>
            </div>
            <div className="between">
              <small>Weekly · Resets Monday</small>
              <b>
                {remainingLoss(ui.save, ui.today, ui.p, 'weekly')} / {ui.p.weekCap} XP
              </b>
            </div>
          </div>
        )}
        <Climb {...ui} />
        {!!ui.t.adjustment && (
          <p>
            Reversed coins already spent · {ui.t.adjustment}. Future earnings cover this adjustment
            first.
          </p>
        )}
        <p>
          Each award earns 1 Limit Coin per full {rules.perCoin} XP. Quests may add a coin bonus.
          Missed commitments never cost coins. Reversed awards are excluded from gross XP.
        </p>
        <input
          aria-label="Search history"
          type="search"
          placeholder="Search activities, skills or dates"
          value={filter}
          onChange={(e) => {
            search(e.target.value)
            show(40)
          }}
        />
        {!list.length && (
          <p>{filter ? 'No matching entries.' : 'Your first activity will appear here.'}</p>
        )}
        {list.slice(0, limit).map((e) => (
          <div key={e.id} className="entry">
            <div className="between">
              <strong>{e.label ?? activity(e.item).label}</strong>
              <b className={e.xp < 0 ? 'loss' : 'gold'}>
                {e.xp > 0 ? '+' : ''}
                {e.xp} XP
              </b>
            </div>
            <small>
              {
                {
                  award: 'Award',
                  spend: 'Redemption',
                  credit: 'Trophy bonus',
                  penalty: 'Required miss',
                  nutrition: 'Voluntary check-in',
                  miss: 'Missed',
                  rest: 'Rest day',
                  undo: 'Reversal',
                }[e.kind]
              }{' '}
              · {new Date(e.at).toLocaleString()}
            </small>
            {e.penaltyPeriod && (
              <small>{e.penaltyPeriod === 'weekly' ? 'Weekly' : 'Daily'} cap</small>
            )}
            {e.tier && (
              <small>
                {e.tier} · Due {e.due} · Monthly miss #{e.missNumber}
              </small>
            )}
            {e.baseXP !== undefined && e.baseXP !== e.xp && (
              <small>
                {e.baseXP} base XP · {e.earnRate}% level rate
                {e.xp < Math.round((e.baseXP * (e.earnRate ?? 100)) / 100)
                  ? ' · Daily reduction'
                  : ''}
              </small>
            )}
            {e.item === 'nutrition' ? (
              <small>
                Physical {e.axp} XP · Nutrition habits {e.skills[nutritionSkill] ?? 0} XP · Coins 0
              </small>
            ) : (
              <small>
                {names[e.branch]} {e.axp} XP ·{' '}
                {Object.entries(e.skills)
                  .map(([k, n]) => k + ' ' + n + ' XP')
                  .join(' · ')}{' '}
                {e.subjectXP !== undefined && <>· Subject {e.subjectXP} XP </>}· Coins {e.coins}
              </small>
            )}
            <small>
              {e.id} · {e.source}
            </small>
            {reversible.has(e.id) && (
              <button className="textbtn" onClick={() => ui.open('undo', e.id)}>
                {e.kind === 'nutrition' ? 'Undo check-in' : 'Undo award'}
              </button>
            )}
          </div>
        ))}
        {list.length > limit && (
          <button className="secondary" onClick={() => show(limit + 40)}>
            Show more · {list.length - limit} remaining
          </button>
        )}
      </div>
    </Dialog>
  )
}
function AttributePicker(ui: UI) {
  const [chosen, set] = useState(ui.p.enabled)
  return (
    <Dialog title="Tracked attributes" close={ui.close}>
      <div className="stack">
        <p>Hiding an attribute keeps its XP and existing commitments.</p>
        {keys.map((b) => (
          <label className="toggle" key={b}>
            <input
              type="checkbox"
              checked={chosen.includes(b)}
              onChange={() => set(keys.filter((x) => chosen.includes(x) !== (x === b)))}
            />
            <Glyph b={b} size={20} />
            {names[b]}
          </label>
        ))}
        <button
          className="primary"
          disabled={!chosen.length}
          onClick={() => ui.run({ type: 'profile', profile: { ...ui.p, enabled: chosen } })}
        >
          Save attributes
        </button>
      </div>
    </Dialog>
  )
}
function Practice({ b, ui }: { b: Branch; ui: UI }) {
  const choices = practice.filter((a) => a.branch === b)
  const [item, choose] = useState(choices[0]?.id)
  if (!item) return null
  const prep = item === nutritionPractice
  const claimed = prep && ui.awards.some((e) => e.item === healthyEating.id)
  const done = ui.awards.find((e) => e.item.startsWith('practice-') && e.branch === b)
  if (done) return <Row id={done.item} ui={ui} />
  return (
    <>
      <label>
        Other skill practice
        <select value={item} onChange={(e) => choose(e.target.value)}>
          {choices.map((a) => (
            <option key={a.id} value={a.id}>
              {a.skills[0]}
            </option>
          ))}
        </select>
      </label>
      <small>
        {prep
          ? claimed
            ? 'Healthy eating already earned today’s nutrition reward.'
            : 'For a separate meal planning or prep session. Shares one daily reward with Healthy eating in the food log.'
          : 'Log one separate practice session per attribute each day. Only count activities you haven’t already logged.'}
      </small>
      <button
        className="secondary"
        disabled={claimed}
        onClick={() => ui.run({ type: 'log', item, source: ui.today + '/' + item })}
      >
        {prep ? 'Log meal prep' : 'Log practice'} · +{ui.reward(activity(item).xp)} XP
      </button>
    </>
  )
}
type ModalState = { which: Sheet; id: string; target?: FamilyTarget }
function Modal({ which, id, ui, restore, target }: ModalState & { ui: UI; restore?: Save }) {
  const [eraseWord, typeWord] = useState('')
  const [replacing, working] = useState(false)
  if (which === 'cloud') return <CloudDialog ui={ui} />
  if (which === 'protection') return <BackupCenter ui={ui} />
  if (which === 'welcome' || which === 'tutorials')
    return <Journey ui={ui} welcome={which === 'welcome'} />
  if (which === 'familyTime') return <FamilyTime ui={ui} target={target} />
  if (which === 'weeklyTraining') return <WeeklyGoal ui={ui} />
  if (which === 'focusTimer') return <FocusTimer {...ui} />
  if (which === 'compose') {
    const [kind, start] = id.split('/')
    return <Compose ui={ui} kind={kind as Kind} start={start} />
  }
  if (which === 'editPlan' || which === 'plan') {
    const p = ui.save.plans.find((x) => x.id === id)
    if (!p)
      return (
        <Dialog title="Quest unavailable" close={ui.close}>
          <p>This quest is no longer in the current save.</p>
        </Dialog>
      )
    return which === 'editPlan' ? (
      <Compose ui={ui} kind={p.kind} existing={p} />
    ) : (
      <PlanDetail ui={ui} p={p} />
    )
  }
  if (which === 'attributes') return <AttributePicker {...ui} />
  if (which === 'setup') return <Setup {...ui} />
  if (which === 'settings') return <SettingsForm {...ui} />
  if (which === 'history') return <HistoryView {...ui} />
  if (which === 'manage' || which === 'commit') return <CommitmentForm ui={ui} id={id} />
  if (which === 'healthy') return <HealthyCheck ui={ui} />
  if (which === 'nutrition') return <NutritionCheck ui={ui} />
  if (which === 'log')
    return (
      <Dialog title="Log activity" close={ui.close}>
        <p>
          Choose an activity you completed today. Each can earn XP once per day, including any
          matching commitment.
        </p>
        {ui.p.enabled.includes('physical') && (
          <>
            <NutritionLink ui={ui} />
            <HygieneLink ui={ui} />
          </>
        )}
        {catalog
          .filter(
            (a) =>
              (!a.id.startsWith('hygiene-') && ui.p.enabled.includes(a.branch)) ||
              ui.openQuests.some((q) => q.item === a.id),
          )
          .map((a) => (
            <Row ui={ui} key={a.id} id={a.id} detail={a.skills.join(' · ')} />
          ))}
      </Dialog>
    )
  if (which === 'skill') {
    const b = id as Branch,
      info = track(ui.t, b)
    return (
      <Dialog
        title={
          b === 'career'
            ? 'Career & creativity'
            : b === 'family'
              ? 'Family & relationships'
              : names[b]
        }
        close={ui.close}
      >
        <div className="stack" style={tint(b)}>
          <div className="between">
            <Glyph b={b} size={30} />
            <h3 className="grow">Level {info.level}</h3>
            {info.max ? 'Max' : info.within + ' / ' + info.need + ' XP'}
          </div>
          <Bar value={info.ratio} />
          <div className="between">
            <span className="eyebrow">
              {names[b]} · {info.earn}% XP
            </span>
            <small>Character · {rates(ui.level.level).earn}% XP</small>
          </div>
          <small>
            Each bar earns XP at its own rate. Activities that train several skills split the base
            XP between them.
          </small>
          {b === 'physical' && (
            <button className="primary" onClick={() => ui.go('Training')}>
              Training hall <ArrowRight size={17} />
            </button>
          )}
          {b === 'knowledge' && (
            <button className="primary" onClick={() => ui.go('Library')}>
              Royal library <ArrowRight size={17} />
            </button>
          )}
          {(b === 'mental' || b === 'financial' || b === 'family') && (
            <button
              className="primary"
              onClick={() =>
                ui.go(b === 'mental' ? 'Sanctuary' : b === 'financial' ? 'Treasury' : 'Hearth')
              }
            >
              {b === 'mental' ? 'Sanctuary' : b === 'financial' ? 'Treasury' : 'Hearth'}
              <ArrowRight size={17} />
            </button>
          )}
          {b === 'physical' && (
            <>
              <NutritionLink ui={ui} />
              <HygieneLink ui={ui} />
            </>
          )}
          <div className="tree">
            {branches[b].map((name) => {
              const level = track(ui.t, b, name)
              return (
                <div key={name} className="node">
                  <div className="between">
                    <strong>{name}</strong>
                    <small>Lv. {level.level}</small>
                  </div>
                  <div className="between">
                    <small>
                      {level.rank}
                      {!level.max && ' · ' + level.earn + '%'}
                    </small>
                    <small>{level.max ? 'Max' : level.within + ' / ' + level.need + ' XP'}</small>
                  </div>
                  <Bar value={level.ratio} label={name} />
                </div>
              )
            })}
          </div>
          <small>
            Every 10 levels through 90, attribute rates drop by {rules.attribute.rewardDrop} points
            and skill rates by {rules.skill.rewardDrop}. Both reach their final rank at level 100.
            Ranks reflect game progress.
          </small>
          <details className="climb">
            <summary>Level 100 pacing</summary>
            <div className="stack">
              <small>
                Three sessions a week is a pacing example. There’s no weekly minimum.
                {b === 'physical' &&
                  ' Optional workouts have no cost. Only required goals can incur a penalty.'}
              </small>
              <small>
                From level 1, this pace takes about 8–10 years for {names[b]} and 5–7 years for any
                one skill at its listed base XP per session. Bonuses, breaks and other awards can
                change the timing.
              </small>
              <div className="between">
                <strong>{names[b]}</strong>
                <b>{referenceXP(b)} XP</b>
              </div>
              {branches[b].map((name) => (
                <div key={name} className="between">
                  <span>{name}</span>
                  <small>{referenceXP(b, name)} XP</small>
                </div>
              ))}
              {b === 'physical' && (
                <small>
                  One workout provides 15 base character XP, 60 for Physical and 30 each for
                  Strength and Endurance. Hygiene awards 1 XP per task. Its benchmark assumes 30
                  check-ins a week.
                </small>
              )}
            </div>
          </details>
          <Practice b={b} ui={ui} />
          <button className="primary" onClick={() => ui.open('log')}>
            Log activity <ArrowRight size={17} />
          </button>
        </div>
      </Dialog>
    )
  }
  if (which === 'ascent')
    return (
      <Dialog title="The First Ascent" close={ui.close}>
        <div className="stack">
          <div className="mountain" />
          <span className="eyebrow">
            <Flag size={16} />
            Main quest
          </span>
          <h3>
            {ui.save.realm.trophies.some((x) => x.id === 'ascent')
              ? 'First Ascent earned'
              : 'Earn your first ' + rules.character.base + ' XP'}
          </h3>
          <p>
            Build up lifetime XP through real activities. Penalties won’t erase this milestone.
            Activities count once with no extra quest bonus.
          </p>
          {!ui.save.realm.trophies.some((x) => x.id === 'ascent') &&
            [100, 250, rules.character.base].map((n) => (
              <div className="between" key={n}>
                {n} lifetime XP{' '}
                {ui.t.gross >= n ? (
                  <Check className="gold" />
                ) : (
                  <small>{n - ui.t.gross} XP left</small>
                )}
              </div>
            ))}
          <button className="primary" onClick={() => ui.open('log')}>
            Log activity
          </button>
        </div>
      </Dialog>
    )
  if (which === 'undo') {
    const e = ui.save.ledger.find((e) => e.id === id)
    if (e?.kind === 'nutrition')
      return (
        <Dialog title="Undo check-in?" close={ui.close}>
          <div className="stack">
            <p>
              {e.day} · {e.nutrition}
            </p>
            <div className="note">
              <NutritionAmounts {...nutritionRefund(ui.save.ledger, e)} />
            </div>
            <p>The correction stays in XP history.</p>
            <button className="primary" onClick={() => ui.run({ type: 'undo', id })}>
              Confirm undo
            </button>
            <button className="secondary" onClick={ui.close}>
              Cancel
            </button>
          </div>
        </Dialog>
      )
    return (
      <Dialog title="Undo activity?" close={ui.close}>
        <div className="stack">
          <p>
            {e && (e.label ?? activity(e.item).label)} will be reversed, removing up to {e?.xp} XP
            and {e?.coins} coins. If a linked commitment has expired, its missed penalty may apply.{' '}
            {e?.learning &&
              'The time log will remain. To remove time too, delete the session in Library history.'}
            {e?.item === 'book' && 'This also clears the completion date and reopens the book.'}
            {ui.save.training.history.some((w) => w.tx === e?.id) &&
              'This will also remove the detailed workout and reverse any dependent bonuses.'}
          </p>
          <button className="danger" onClick={() => ui.run({ type: 'undo', id })}>
            Confirm undo
          </button>
          <button className="secondary" onClick={ui.close}>
            Cancel
          </button>
        </div>
      </Dialog>
    )
  }
  const erase = which === 'erase'
  return (
    <Dialog title={erase ? 'Delete local save?' : 'Replace local save?'} close={ui.close}>
      <div className="stack">
        {erase ? (
          <p>
            Deleting your character permanently clears all progress and local recovery points. Keep
            a verified backup file somewhere else first.
          </p>
        ) : (
          restore && (
            <>
              <Preview current={ui.save} incoming={restore} />
              <p>
                Restoring replaces this device’s progress. A copy of your current save stays in
                Backup &amp; recovery until the next restore. Overdue commitments are checked on
                opening.
              </p>
            </>
          )
        )}
        <p>
          This disconnects any cloud account on this device. Keep your recovery code. Cloud copies
          remain available.
        </p>
        {ui.save.realm.live && !restore?.realm.live && (
          <p>This removes your private guild key. Leave your guild first to withdraw your score.</p>
        )}
        {erase && (
          <>
            <button className="secondary" onClick={() => ui.open('protection')}>
              Back up first
            </button>
            <label>
              Type DELETE to confirm
              <input
                autoComplete="off"
                value={eraseWord}
                onChange={(e) => typeWord(e.target.value)}
              />
            </label>
          </>
        )}
        <button
          className="danger"
          disabled={replacing || (erase && eraseWord.trim() !== 'DELETE')}
          onClick={async () => {
            working(true)
            if (!(await ui.replace(erase ? fresh() : restore!, erase))) working(false)
          }}
        >
          {erase ? 'Delete everything' : 'Restore save'}
        </button>
        <button className="secondary" onClick={ui.close}>
          Cancel
        </button>
      </div>
    </Dialog>
  )
}
function App() {
  const [locked, lock] = useState(false),
    [password, enter] = useState(''),
    [problem, issue] = useState('')
  const [epoch, reset] = useState(0)
  const [save, update] = useState<Save>()
  const [page, setPage] = useState<Page>('Home')
  const [modal, setModal] = useState<ModalState>()
  const [restore, setRestore] = useState<Save>()
  const [toast, message] = useState(''),
    [error, fail] = useState('')
  const timeout = useRef<number>(0)
  const current = useRef<Save | undefined>(undefined)
  function notify(msg: string) {
    clearTimeout(timeout.current)
    message(msg)
    timeout.current = window.setTimeout(() => message(''), 3200)
  }
  async function run(
    c: Command,
    replace?: Save,
    erase = false,
    cloud?: import('./storage.ts').CloudAccount,
  ) {
    try {
      const { save: next, previousLength, created } = await transact(c, replace, erase, cloud)
      const before = current.current,
        old = before?.ledger.length ?? previousLength
      const rows = next.ledger.slice(old)
      const previous = totals(before?.ledger ?? next.ledger.slice(0, old))
      const updated = totals(next.ledger)
      const delta = updated.xp - previous.xp
      const level = updated.character.level,
        was = previous.character.level
      if ((c.type !== 'tick' && c.type !== 'check') || replace) {
        setModal(undefined)
        setRestore(undefined)
      }
      if (created) {
        message('')
        open('welcome')
        void requestRetention().catch(() => {})
      } else if (replace) {
        reset((x) => x + 1)
        localStorage.removeItem('lb-focus')
        go('Home')
        notify('Local save replaced')
      } else if (rows.length) {
        const phrase =
          c.type === 'nutrition'
            ? 'Check-in saved'
            : rows.some((e) => e.item === 'nutrition' && e.kind === 'undo')
              ? 'Check-in reversed'
              : level > was
                ? 'Level up! Level ' + level
                : level < was
                  ? 'Level down · Level ' + level
                  : rows.some((e) => e.kind === 'penalty')
                    ? 'Missed commitment'
                    : c.type === 'undo'
                      ? 'Activity reversed'
                      : rows.some((e) => e.kind === 'award')
                        ? 'Activity complete'
                        : 'Commitment resolved'
        const text = rows.some((e) => e.kind === 'spend')
          ? 'Redeemed · −' + -rows[0].coins + ' coins'
          : (rows.some((e) => e.kind === 'award' && e.planId) && level === was
              ? 'Quest complete'
              : phrase) +
            '  ·  ' +
            (delta > 0 ? '+' : '') +
            delta +
            ' XP'
        notify(text)
        if (next.profile.haptics) triggerHaptic(level > was ? 'levelUp' : 'light')
      } else if (c.type === 'realm') {
        notify(
          c.action.op === 'equip'
            ? 'Inventory updated'
            : c.action.op === 'remove' ||
                c.action.op === 'removeFood' ||
                c.action.op === 'removeSavedFood'
              ? 'Entry removed'
              : c.action.op === 'water'
                ? 'Hydration updated'
                : c.action.op === 'nutritionTargets'
                  ? 'Daily targets updated'
                  : 'Saved locally',
        )
      } else if (c.type === 'publish') notify(c.revision ? 'Changes saved' : 'Quest accepted')
      else if (c.type === 'learning') {
        const msg = {
          book: 'Book saved',
          deleteBook: 'Book deleted',
          subject: 'Subject saved',
          finish: 'Book completed',
          challenge: 'Challenge updated',
          log: 'Session saved',
          archive: 'Library updated',
          cards: 'Flashcards saved',
          note: 'Entry saved',
          removeNote: 'Entry removed',
          removeCard: 'Card removed',
          removeSession: 'Session removed',
          discard: 'Timer discarded',
          review: '',
          start: '',
          pause: '',
          resume: '',
        }[c.action.op]
        if (msg) notify(msg)
      } else if (c.type === 'training') {
        if (c.action.op !== 'session')
          notify(
            {
              exercise: 'Exercise saved',
              exerciseNote: 'Exercise cue saved',
              preferences: 'Training preferences saved',
              template: 'Template saved',
              program: 'Program saved',
              archive: 'Program updated',
              reschedule: 'Training calendar updated',
              finish: 'Workout saved',
              discard: 'Workout discarded',
              correct: 'Workout updated',
              remove: 'Workout removed',
              checkin: 'Check-in saved',
              clearLog: 'Check-in removed',
              import: 'Health data updated',
              importExternal: 'Workouts imported',
              forgetHealth: 'Imported data removed',
            }[c.action.op],
          )
      } else if (c.type !== 'tick' && c.type !== 'check')
        notify(
          c.type === 'profile'
            ? 'Preferences saved'
            : c.type === 'commit'
              ? 'Commitment accepted'
              : 'Commitment updated',
        )
      fail('')
      const gained = !!before && next.realm.trophies.length > before.realm.trophies.length
      if (before && !replace && c.type !== 'tick') {
        if (gained && next.realm.alerts)
          notify(
            (level > was ? 'Level up! ' + level + ' · ' : '') +
              'Trophy · ' +
              next.realm.trophies.at(-1)!.title +
              (delta ? ' · +' + delta + ' XP' : ''),
          )
        if ((gained || level > was) && next.realm.sound && next.realm.cue)
          void new Audio(next.realm.cue).play().catch(() => {})
      }
      current.current = next
      update(next)
      if (isAndroidHost() && next.profile.created) {
        const d5 = boardStats(next.realm.board, day(new Date()))
        void androidUpdateWidget({
          name: next.profile.name,
          level: totals(next.ledger).character.level,
          streak: streak(next, 'workout'),
          dailyFiveDone: d5.done.size,
          dailyFiveTotal: dailyFiveTarget,
          activeWorkout: next.training.live?.name ?? '',
        })
      }
      return true
    } catch (e) {
      if (e instanceof Error && e.message === 'Locked save') {
        lock(true)
        update(undefined)
        current.current = undefined
        setModal(undefined)
        setRestore(undefined)
      } else fail(e instanceof Error ? e.message : 'Could not save on this device.')
      return false
    }
  }
  const modalRef = useRef<ModalState | undefined>(undefined)
  const pageRef = useRef<Page>('Home')
  modalRef.current = modal
  pageRef.current = page
  useEffect(() => {
    setAndroidBackHandler(() => {
      if (modalRef.current) {
        close()
        return true
      }
      const openDialog = Array.from(
        document.querySelectorAll<HTMLDialogElement>('dialog[open]'),
      ).at(-1)
      if (openDialog) {
        openDialog.dispatchEvent(new Event('cancel', { cancelable: true }))
        return true
      }
      if (pageRef.current !== 'Home') {
        go('Home')
        return true
      }
      return false
    })
    return () => setAndroidBackHandler(undefined)
  }, [])
  useEffect(() => {
    const refresh = () => {
      void run({ type: 'tick' })
    }
    refresh()
    window.addEventListener('focus', refresh)
    channel?.addEventListener('message', refresh)
    const timer = setInterval(refresh, 30000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      channel?.removeEventListener('message', refresh)
    }
  }, [])
  function close() {
    setModal(undefined)
    setRestore(undefined)
    fail('')
  }
  function go(p: Page) {
    close()
    setPage(p)
    window.scrollTo(0, 0)
  }
  function open(which: Sheet, id = '', target?: FamilyTarget) {
    fail('')
    setModal({ which, id, target })
  }
  if (locked)
    return (
      <main className="smallpage panel stack">
        <h1>LIMITBREAK</h1>
        <p>This device’s save is locked.</p>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              const damaged = await unlock(password)
              if (damaged) {
                enter('')
                lock(false)
                issue('')
                fail('Your encrypted save could not be opened. Select a recovery point.')
              } else if (await run({ type: 'tick' })) {
                enter('')
                lock(false)
                issue('')
                go('Home')
              } else {
                lock(false)
                enter('')
              }
            } catch {
              issue('Unable to unlock. Check your passphrase.')
            }
          }}
        >
          <label>
            Save passphrase
            <input
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(e) => enter(e.target.value)}
            />
          </label>
          <button className="primary">Unlock save</button>
          {problem && <p role="alert">{problem}</p>}
        </form>
      </main>
    )
  if (!save && error)
    return (
      <main className="smallpage stack">
        <h2>Save recovery</h2>
        <p role="alert">{error}</p>
        <button className="secondary" onClick={() => location.reload()}>
          Retry
        </button>
        {restore ? (
          <section className="panel stack">
            <h3>Restore {restore.profile.name}?</h3>
            <p>
              {totals(restore.ledger).xp} XP · {restore.ledger.length} transactions. This replaces
              the current device save.
            </p>
            <button className="primary" onClick={() => run({ type: 'tick' }, restore)}>
              Restore save
            </button>
            <button className="secondary" onClick={() => setRestore(undefined)}>
              Cancel
            </button>
          </section>
        ) : (
          <>
            <RecoveryList select={setRestore} />
            <FilePanel select={setRestore} rescue />
          </>
        )}
      </main>
    )
  if (!save)
    return (
      <div className="smallpage panel">
        {error || 'Opening local save…'}
        {error && (
          <button className="secondary" onClick={() => location.reload()}>
            Retry
          </button>
        )}
      </div>
    )
  const ui: UI = {
    ...snapshot(save),
    page,
    go,
    open,
    close,
    run,
    replace: (s, erase, cloud) => run({ type: 'tick' }, s, erase, cloud),
    selectRestore: (s, local) => {
      if (local && save.realm.live) s.realm.live = save.realm.live
      setRestore(s)
      open('restore')
    },
    notify,
  }
  const View = pages[page]
  return (
    <div className={(ui.p.reduce ? 'reduce ' : '') + (ui.save.realm.loadout.Theme ?? '')}>
      <CloudRoot save={save}>
        <LiveRoot ui={ui}>
          <Header {...ui} />
          {page !== 'AI' && (
            <main className="shell" key={page}>
              <DialogError.Provider value={error}>
                <View {...ui} />
              </DialogError.Provider>
            </main>
          )}
          <main className="shell" hidden={page !== 'AI'}>
            <Companion key={epoch} {...ui} />
          </main>
          <DialogError.Provider value={error}>
            {modal && <Modal {...modal} key={modal.which} ui={ui} restore={restore} />}
          </DialogError.Provider>
        </LiveRoot>
      </CloudRoot>
      {toast && (
        <div
          key={toast}
          className={
            'toast' +
            (toast.includes('Trophy ·') ? ' trophy-up' : '') +
            (toast.startsWith('Level up')
              ? ' level-up'
              : toast.includes('−') || toast.includes('·  -')
                ? ' loss'
                : '')
          }
          role="status"
        >
          <img src="/mark.svg" alt="" width="22" />
          {toast}
        </div>
      )}
      {error && !modal && (
        <button role="alert" className="toast loss" onClick={() => fail('')}>
          {error}
        </button>
      )}
    </div>
  )
}
installHealthBridge()
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && !isAndroidHost() && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(console.error)
