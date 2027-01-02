import {
  ArrowRight,
  BookOpenText,
  ChevronRight,
  Flag,
  History,
  Plus,
  Settings,
  Swords,
  Target,
  TrendingUp,
  UserRoundPen,
} from 'lucide-react'
import { CloudLink } from './cloud-ui.tsx'
import { BackupLink } from './recovery.tsx'
import { DailyFive, DailyLink } from './daily.tsx'
import { Faith, FaithLink } from './faith.tsx'
import { Hygiene, HygieneLink } from './hygiene.tsx'
import { Rivals, RivalLink } from './rival-board.tsx'
import { Journal, HomePlans } from './journal.tsx'
import { Companion } from './companion.tsx'
import { active, priorMisses, risk, streak, track } from './engine.ts'
import { activity, catalog, names, progress } from './rules.ts'
import {
  Add,
  Bar,
  Climb,
  Glyph,
  Heading,
  HistoryLink,
  Intro,
  LinkButton,
  Row,
  Stat,
  Tiles,
  tint,
  type UI,
} from './ui.tsx'

import { Library, LibraryLink } from './knowledge/index.tsx'
import { Training, TrainingLink } from './training/index.tsx'
import { Warrior, WarriorLink } from './warrior-page.tsx'
import { FoodLog } from './food-log.tsx'
import { Life } from './realm/life.tsx'
import { Portal, Player, ProfileLinks, Hall } from './realm/hall.tsx'
import { Chronicle } from './realm/chronicle.tsx'
function Hero(ui: UI) {
  const { p, level, todayXP, open } = ui
  return (
    <section className="hero">
      <button className="frame" aria-label="Customize portrait" onClick={() => open('setup')}>
        <Player ui={ui} />
        <span className="crest">
          <b>{level.level}</b>
        </span>
      </button>
      <div className="hero-info">
        <span className="eyebrow">
          Level {level.level}
          <i />
          {ui.save.realm.loadout.Title || level.rank}
        </span>
        <h1>{p.name}</h1>
        <Bar value={level.ratio} />
        <div className="between xp">
          <span>
            <b>{level.within}</b> / {level.need} XP
          </span>
          <button onClick={() => open('history')}>
            <TrendingUp size={15} />
            {todayXP >= 0 ? '+' : ''}
            {todayXP} XP today
          </button>
        </div>
        <button className="hero-action" onClick={() => open(p.created ? 'log' : 'setup')}>
          {p.created ? (
            <>
              <Plus size={17} /> Log activity
            </>
          ) : (
            <>
              Create character <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>
    </section>
  )
}
function Ascent({ t, open, save }: UI) {
  const goal = progress(0).need
  const honored = save.realm.trophies.some((x) => x.id === 'ascent') && t.gross < goal
  const ratio = honored ? 1 : Math.min(1, t.gross / goal)
  return (
    <button className="ascent" onClick={() => open('ascent')}>
      <div className="between wide">
        <span className="eyebrow">
          <Flag size={18} /> Main quest
        </span>
        <ChevronRight size={20} />
      </div>
      <div className="ascent-info">
        <span className="title">The First Ascent</span>
        <p>{ratio === 1 ? 'Quest complete' : 'Earn your first ' + goal + ' XP'}</p>
        <Bar value={ratio} label="Main quest progress" />
        <div className="between">
          <span>
            {honored ? 'Milestone earned' : Math.min(goal, t.gross) + ' / ' + goal + ' XP'}
          </span>
          <b>{Math.floor(ratio * 100)}%</b>
        </div>
      </div>
    </button>
  )
}
export function objectives(ui: UI) {
  const due = ui.save.commitments
    .filter(
      (q) =>
        q.due <= ui.today && (ui.openQuests.includes(q) || ui.awards.some((e) => e.quest === q.id)),
    )
    .map((q) => q.item)
  const items = catalog.filter((a) => ui.p.enabled.includes(a.branch)).map((a) => a.id)
  return [
    ...new Set([
      ...due,
      ...(ui.p.starters ? items.slice(0, 4) : []),
      ...ui.awards.filter((e) => !e.item.startsWith('hygiene-')).map((e) => e.item),
    ]),
  ]
}
function Objectives(ui: UI) {
  const ids = objectives(ui)
  return (
    <section className="panel objectives">
      <Heading
        action={
          <button className="textbtn" onClick={() => ui.open('log')}>
            <Plus size={17} />
            Log activity
          </button>
        }
      >
        <Target size={22} />
        Today’s objectives
        <span className="count">
          {ui.awards.filter((e) => ids.includes(e.item)).length}/{ids.length}
        </span>
      </Heading>
      {ids.map((id) => {
        const q = ui.openQuests.find((q) => q.item === id)
        return (
          <Row
            id={id}
            key={id}
            ui={ui}
            detail={q ? (q.required ? 'Required' : 'Optional') + ' · Due ' + q.due : undefined}
          />
        )
      })}
      {!ids.length && <p>No objectives due today. Log any activity when you’re ready.</p>}
    </section>
  )
}
function Commitments(ui: UI) {
  return (
    <section className="panel">
      <Heading action={<LinkButton onClick={() => ui.open('commit')}>Add</LinkButton>}>
        <Swords size={22} />
        Commitments
      </Heading>
      {ui.openQuests.map((q) => {
        const loss = risk(
          q,
          ui.p,
          ui.level.level,
          priorMisses(ui.save.ledger, q.due, { item: q.item }),
        )
        return (
          <Row
            id={q.item}
            key={q.id}
            ui={ui}
            manage={() => ui.open('manage', q.id)}
            detail={
              (q.tier ? q.tier + ' · ' : '') +
              (q.required ? 'Required' : 'Optional') +
              ' · ' +
              q.period +
              ' · ' +
              q.due +
              (loss ? ' · −' + loss + ' XP risk' : ' · No loss') +
              (ui.p.streaks ? ' · Streak ' + streak(ui.save, q.item) : '')
            }
          />
        )
      })}
      {!ui.openQuests.length && (
        <p>Choose an activity and a deadline. Only commitments you mark as required can cost XP.</p>
      )}
    </section>
  )
}
export function Home(ui: UI) {
  return (
    <>
      <Hero {...ui} />
      <WarriorLink ui={ui} />
      <RivalLink ui={ui} />
      {!location.hostname.endsWith('.chatgpt.site') && <CloudLink ui={ui} />}
      <BackupLink ui={ui} reminder />
      <div className="attributes">
        <Heading action={<LinkButton onClick={() => ui.go('Skills')}>View skills</LinkButton>}>
          Attributes
        </Heading>
        <Tiles {...ui} />
      </div>
      <div className="hall-links">
        <TrainingLink {...ui} />
        <LibraryLink {...ui} />
      </div>
      {ui.p.enabled.includes('physical') && <HygieneLink ui={ui} />}
      <DailyLink ui={ui} />
      {ui.p.faith && <FaithLink ui={ui} />}
      <Portal {...ui} />
      <div className="split">
        <Objectives {...ui} />
        <Ascent {...ui} />
      </div>
      <HomePlans {...ui} />
      {ui.openQuests.length > 0 && <Commitments {...ui} />}
      <div className="between foot">
        <button onClick={() => ui.open('history')}>
          <History size={17} />
          XP history
        </button>
        <button onClick={() => ui.open('commit')}>
          <Plus size={16} />
          New commitment
        </button>
      </div>
    </>
  )
}
export function Skills(ui: UI) {
  return (
    <>
      <Intro title="Skills" action={<Add onClick={() => ui.open('log')}>Log activity</Add>}>
        Select an attribute to see each skill’s level and XP rate.
      </Intro>
      <Tiles {...ui} />
      <button className="textbtn" onClick={() => ui.open('attributes')}>
        Edit tracked attributes
      </button>
      <div className="branches">
        {ui.p.enabled.map((b) => {
          const info = track(ui.t, b)
          return (
            <button
              key={b}
              className="panel line"
              style={tint(b)}
              onClick={() => ui.open('skill', b)}
            >
              <Glyph b={b} />
              <div className="grow stack">
                <div className="between">
                  <strong>
                    {names[b]} · {info.earn}%
                  </strong>
                  <small>{info.max ? 'Max' : info.within + ' / ' + info.need + ' XP'}</small>
                </div>
                <Bar value={info.ratio} />
              </div>
              <ChevronRight size={18} />
            </button>
          )
        })}
      </div>
      <p>
        Ranks describe game progress only. They don’t measure health, professional ability or
        relationships.
      </p>
    </>
  )
}
export function Quests(ui: UI) {
  const ended = active(ui.save).filter((e) => e.quest)
  return (
    <Journal ui={ui}>
      <div className="between">
        <h2>Quick commitments</h2>
        <button className="textbtn" onClick={() => ui.open('commit')}>
          <Plus size={16} />
          New commitment
        </button>
      </div>
      <div className="split">
        <div className="stack">
          <Commitments {...ui} />
          <Objectives {...ui} />
        </div>
        <div className="stack">
          <Ascent {...ui} />
          <section className="panel stack">
            <h2>
              <History size={21} />
              Commitment history
            </h2>
            {ended.length === 0 && !ui.save.commitments.some((q) => q.excused) && (
              <p>Finished commitments will appear here.</p>
            )}
            {ended
              .slice(-6)
              .reverse()
              .map((e) => (
                <div key={e.id} className="between">
                  <span>
                    {activity(e.item).label}
                    <small>{e.day}</small>
                  </span>
                  <small>
                    {e.kind === 'award' ? 'Completed' : e.kind === 'rest' ? 'Rest' : 'Missed'}
                  </small>
                </div>
              ))}
            {ui.save.commitments
              .filter((q) => q.excused)
              .map((q) => (
                <div className="between" key={q.id}>
                  {activity(q.item).label}
                  <small>Excused · {q.due}</small>
                </div>
              ))}
          </section>
        </div>
      </div>
      <p className="foot">
        Starter objectives are optional. Tap a commitment’s name to reschedule or excuse it. A
        checkmark logs the activity once for the day.
      </p>
    </Journal>
  )
}
export function Profile(ui: UI) {
  const { p, t } = ui
  return (
    <>
      <Intro
        title="Profile"
        action={
          <button className="secondary" onClick={() => ui.open('settings')}>
            <Settings size={18} /> Settings
          </button>
        }
      />
      <div className="split">
        <section className="panel stack">
          <div className="flex bio">
            <Player ui={ui} />
            <div className="grow">
              <h2>{p.name}</h2>
              <p>
                Level {ui.level.level} · {p.mode} · {p.units}
              </p>
            </div>
          </div>
          <p>Become your highest-level self.</p>
          <ProfileLinks {...ui} />
          {!location.hostname.endsWith('.chatgpt.site') && <CloudLink ui={ui} />}
          <BackupLink ui={ui} />
          <button className="secondary guide-profile" onClick={() => ui.open('tutorials')}>
            <BookOpenText size={19} />
            <span className="grow">Tutorials</span>
            <ChevronRight size={17} />
          </button>
          <h3>Life goals</h3>
          <p>{p.goals.join(' · ') || 'Choose the goals that matter to you.'}</p>
          {p.baseline && (
            <>
              <h3>Starting point</h3>
              <p className="pre">{p.baseline}</p>
            </>
          )}
          <button className="primary" onClick={() => ui.open('setup')}>
            <UserRoundPen size={18} />
            {p.created ? 'Edit character' : 'Create character'}
          </button>
        </section>
        <section className="panel stack">
          <h2>
            <TrendingUp />
            Progression
          </h2>
          <Climb {...ui} />
          <div className="stats">
            <Stat label="Lifetime gross XP" value={t.gross} />
            <Stat label="Current net XP" value={t.xp} />
            <Stat label="XP lost" value={t.lost} />
            <Stat label="Limit Coins" value={t.coins} />
          </div>
          <HistoryLink {...ui} />
        </section>
      </div>
    </>
  )
}
export const pages = {
  'The Daily Five': DailyFive,
  'Faith & Religion': Faith,
  Hygiene,
  'Weekly rivals': Rivals,
  Warrior,
  'Food log': FoodLog,
  Home,
  Skills,
  Quests,
  AI: Companion,
  Profile,
  Training,
  Library,
  Sanctuary: Life,
  Treasury: Life,
  Hearth: Life,
  Rewards: Hall,
  Inventory: Hall,
  Chronicle,
}
