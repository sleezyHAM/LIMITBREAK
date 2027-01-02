import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react'
import {
  House,
  CircleHelp,
  ChartNoAxesColumn,
  Swords,
  Sparkles,
  UserRound,
  Dumbbell,
  Brain,
  BookOpen,
  Shield,
  Wallet,
  BriefcaseBusiness,
  Heart,
  X,
  Settings2,
  Settings,
  ChevronRight,
  Check,
  Plus,
  ArrowUpRight,
} from 'lucide-react'
import {
  names,
  colors,
  earned,
  rates,
  rules,
  tierLoss,
  requirement,
  trackBase,
  progress,
  activity,
  type Branch,
} from './rules.ts'
import {
  type Save,
  type Command,
  totals,
  dailyBase,
  trackUsedToday,
  active,
  pending,
  day,
  track,
  distribution,
} from './engine.ts'
export const nav = {
  Home: House,
  Skills: ChartNoAxesColumn,
  Quests: Swords,
  AI: Sparkles,
  Profile: UserRound,
}
export const icons = {
  physical: Dumbbell,
  mental: Brain,
  knowledge: BookOpen,
  discipline: Shield,
  financial: Wallet,
  career: BriefcaseBusiness,
  family: Heart,
}
export type Page =
  | keyof typeof nav
  | 'Weekly rivals'
  | 'The Daily Five'
  | 'Faith & Religion'
  | 'Hygiene'
  | 'Warrior'
  | 'Food log'
  | 'Training'
  | 'Library'
  | 'Sanctuary'
  | 'Treasury'
  | 'Hearth'
  | 'Rewards'
  | 'Inventory'
  | 'Chronicle'
import type { FamilyTarget } from './realm/model.ts'
export type Sheet =
  | 'cloud'
  | 'protection'
  | 'welcome'
  | 'tutorials'
  | 'familyTime'
  | 'setup'
  | 'attributes'
  | 'log'
  | 'nutrition'
  | 'healthy'
  | 'history'
  | 'settings'
  | 'commit'
  | 'ascent'
  | 'manage'
  | 'skill'
  | 'undo'
  | 'erase'
  | 'restore'
  | 'plan'
  | 'editPlan'
  | 'weeklyTraining'
  | 'compose'
  | 'focusTimer'
export function snapshot(save: Save) {
  const today = day(new Date()),
    t = totals(save.ledger)
  const used = dailyBase(save, today)
  function reward(base: number, prior = 0) {
    const level = prior
      ? progress(
          t.xp + earned(prior, t.character.level, used),
          'character',
          t.legacyThrough,
          t.characterPace,
        )
      : t.character
    return earned(base, level.level, used + prior)
  }
  const awards = [
    ...new Map(
      active(save)
        .filter((e) => !e.planId && e.item !== 'book' && e.kind === 'award' && e.day === today)
        .map((e) => [e.item, e]),
    ).values(),
  ]
  const todayXP = save.ledger.filter((e) => e.day === today).reduce((acc, e) => acc + e.xp, 0)
  return {
    save,
    p: save.profile,
    t,
    today,
    awards,
    todayXP,
    level: t.character,
    used,
    trackUsed: trackUsedToday(save, today),
    reward,
    openQuests: pending(save),
  }
}
export type UI = ReturnType<typeof snapshot> & {
  page: Page
  diaryDate?: string
  setDiaryDate?: (value: string) => void
  go: (page: Page) => void
  open: (sheet: Sheet, id?: string, target?: FamilyTarget) => void
  close: () => void
  run: (c: Command) => Promise<boolean>
  replace: (
    save: Save,
    erase?: boolean,
    cloud?: import('./storage.ts').CloudAccount,
  ) => Promise<boolean>
  selectRestore: (save: Save, local?: boolean) => void
  notify: (message: string) => void
}
export function tint(b: Branch) {
  return { '--tint': colors[b] } as CSSProperties
}
export function Glyph({ b, size = 24 }: { b: Branch; size?: number }) {
  const Icon = icons[b]
  return <Icon size={size} color={colors[b]} strokeWidth={1.9} />
}
export function Coin() {
  return (
    <span className="coin" aria-hidden="true">
      <i />
    </span>
  )
}
export function Portrait({ avatar }: { avatar: string }) {
  const preset = avatar.length === 1
  return (
    <span
      className="portrait"
      style={
        preset
          ? {
              backgroundPosition:
                (+avatar % 2 ? '100%' : '0%') + ' ' + (+avatar > 1 ? '100%' : '0%'),
            }
          : { backgroundImage: 'url(' + avatar + ')', backgroundSize: 'cover' }
      }
    />
  )
}
export function Bar({ value, label = 'Experience' }: { value: number; label?: string }) {
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <span style={{ width: value * 100 + '%' }} />
    </div>
  )
}
export function Heading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="between heading">
      <h2>{children}</h2>
      {action}
    </div>
  )
}
export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="textbtn" onClick={onClick}>
      {children}
      <ChevronRight size={16} />
    </button>
  )
}
export const DialogError = createContext('')
export function Dialog({
  className,
  title,
  children,
  close,
}: {
  title: string
  className?: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const error = useContext(DialogError)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={className}
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="sheet">
        <div className="between sheethead">
          <h2 id="modal-title">{title}</h2>
          <button aria-label="Close" className="icon" onClick={close}>
            <X size={22} />
          </button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {children}
      </div>
    </dialog>
  )
}
export function Header({ page, go, open, t }: UI) {
  return (
    <header>
      <div className="shell header-inner">
        <button className="brand" onClick={() => go('Home')}>
          <img width="38" height="38" alt="" src="/mark.svg" />
          <span>
            LIMIT<b>BREAK</b>
          </span>
        </button>
        <nav aria-label="Main">
          {(Object.keys(nav) as (keyof typeof nav)[]).map((key) => {
            const Icon = nav[key]
            return (
              <button
                key={key}
                onClick={() => go(key)}
                aria-current={
                  page === key ||
                  (key === 'Home' && page === 'Weekly rivals') ||
                  ([
                    'Hygiene',
                    'Warrior',
                    'Food log',
                    'Training',
                    'Library',
                    'Sanctuary',
                    'Treasury',
                    'Hearth',
                  ].includes(page) &&
                    key === 'Skills') ||
                  (['Rewards', 'Inventory', 'Chronicle'].includes(page) && key === 'Profile')
                    ? 'page'
                    : undefined
                }
              >
                <Icon size={20} />
                {key}
              </button>
            )
          })}
        </nav>
        <div className="tools">
          <button
            className="wallet"
            onClick={() => open('history')}
            aria-label={t.coins + ' Limit Coins, open history'}
          >
            <Coin />
            {t.coins.toLocaleString()}
          </button>
          <span className="divider" />
          <button
            className="icon help-link"
            aria-label="Open tutorials"
            title="Tutorials"
            onClick={() => open('tutorials')}
          >
            <CircleHelp size={22} />
          </button>
          <button className="icon" aria-label="Settings" onClick={() => open('settings')}>
            <Settings size={22} />
          </button>
        </div>
      </div>
    </header>
  )
}
export function Tiles({ p, t, open }: UI) {
  return (
    <div className="tiles">
      {p.enabled.map((b) => {
        const info = track(t, b)
        return (
          <button className="tile" style={tint(b)} key={b} onClick={() => open('skill', b)}>
            <Glyph b={b} size={31} />
            <strong>{names[b]}</strong>
            <span>
              LVL <b>{info.level}</b>
            </span>
            <Bar value={info.ratio} label={names[b]} />
          </button>
        )
      })}
      {p.enabled.length % 4 !== 0 && (
        <button className="edit-tile" onClick={() => open('attributes')}>
          <Settings2 size={23} />
          Edit
        </button>
      )}
    </div>
  )
}
export function Climb({ level, t, p, used }: UI) {
  const n = level.level,
    c = rules.climb,
    tier = c.levelsPerTier
  const next = (Math.floor(n / tier) + 1) * tier,
    last = c.tiers * tier
  const risk = (at: number) => Math.min(p.dayCap, tierLoss(p.mode, 'Standard', at))
  return (
    <details className="climb">
      <summary>
        Level {n} · {rates(n).earn}% XP rate
      </summary>
      <div className="stack">
        <div>
          <div className="between">
            <strong>
              {(level.need - level.within).toLocaleString()} XP to level {n + 1}
            </strong>
            <small>{Math.floor(level.ratio * 100)}%</small>
          </div>
          <Bar value={level.ratio} />
        </div>
        <small>
          Today · {used.toLocaleString()} base XP. The first {c.dailyFull} earn your level rate.
          Larger totals give less per activity until tomorrow. Each positive reward earns at least 1
          XP.
        </small>
        <div className="ladder">
          <small>Level</small>
          <small>To advance</small>
          <small>XP rate</small>
          {[n, n + 1, Math.max(n + 2, next), Math.max(n + 2, next) + tier].map((l) => (
            <div key={l}>
              <b>{l}</b>
              <span>
                {requirement(l, 'character', t.legacyThrough, t.characterPace).toLocaleString()} XP
              </span>
              <span>{rates(l).earn}%</span>
            </div>
          ))}
        </div>
        <small>
          Each level takes more XP. Every {tier} levels through level {last}, the earning rate drops
          by {c.rewardDrop} percentage points. Coins use character XP. Attributes and skills each
          have an independent rate shown in Skills.
        </small>
        {p.mode === 'Casual' ? (
          <small>Casual · No XP penalties.</small>
        ) : (
          <small>
            {p.mode} · First Standard daily miss up to {risk(n)} XP at this level.
            {next <= last && (
              <>
                {' '}
                At level {next}, up to {risk(next)} XP.
              </>
            )}{' '}
            Accepted limits, rest days and grace still apply.
          </small>
        )}
      </div>
    </details>
  )
}
export function Row({
  id,
  ui,
  detail,
  manage,
  check = true,
}: {
  id: string
  ui: UI
  detail?: string
  manage?: () => void
  check?: boolean
}) {
  const a = activity(id),
    done = ui.awards.find((e) => e.item === id)
  const local = done ?? distribution(ui.t, a.branch, a.skills, trackBase(id, a.xp), ui.trackUsed)
  const different =
    local.axp !== (done?.xp ?? ui.reward(a.xp)) ||
    Object.values(local.skills).reduce((n, v) => n + v, 0) !== local.axp
  const log = () =>
    done
      ? ui.open('undo', done.id)
      : id === 'family'
        ? ui.open('familyTime')
        : ui.run({ type: 'log', item: id, source: ui.today + '/' + id })
  return (
    <div className={'activity' + (done ? ' done' : '')} style={tint(a.branch)}>
      <button
        className="line"
        onClick={manage ?? (id === 'workout' ? () => ui.go('Training') : log)}
      >
        <span className="glyph">
          <Glyph b={a.branch} size={20} />
        </span>
        <span className="grow">
          {a.label}
          {detail && <small>{detail}</small>}
          {different && (
            <small>
              {names[a.branch]} +{local.axp} ·{' '}
              {Object.entries(local.skills)
                .map(([name, v]) => name + ' +' + v)
                .join(' · ')}
            </small>
          )}
        </span>
        <strong>+{done?.xp ?? ui.reward(a.xp)} XP</strong>
        {manage && <Settings2 size={17} />}
      </button>
      {check && (
        <button
          aria-label={(done ? 'Undo ' : 'Complete ') + a.label}
          className="icon"
          onClick={log}
        >
          <span className="check">{done && <Check size={15} strokeWidth={3} />}</span>
        </button>
      )}
    </div>
  )
}
export function Add({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button className="primary" onClick={onClick}>
      <Plus size={19} />
      {children}
    </button>
  )
}
export function Intro({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="between intro">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </div>
  )
}
export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <b>{value}</b>
    </div>
  )
}
export function HistoryLink({ open }: UI) {
  return (
    <button className="secondary wide" onClick={() => open('history')}>
      XP & coin history <ArrowUpRight size={18} />
    </button>
  )
}
