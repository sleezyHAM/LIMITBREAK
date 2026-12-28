import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useMemo,
  type ReactNode,
} from 'react'
import {
  Shield,
  Users,
  Trophy,
  Crown,
  Swords,
  Flame,
  Link2,
  Share2,
  Copy,
  Medal,
  Radio,
  Check,
} from 'lucide-react'
import { androidShareText, isAndroidHost } from './android.ts'
import { weeklyBoss } from './boss.ts'
import { keys, names } from './rules.ts'
import { Wire, channelFor } from './relay.ts'
import {
  DAY,
  SEASON,
  WEEK,
  weekAt,
  seasonAt,
  createInvite,
  enroll,
  invitation,
  parseLink,
  playerID,
  isName,
  scorecard,
  ranking,
  matches,
  champions,
  type Metric,
  type Player,
  type Guild,
} from './live.ts'
import { Intro, type UI } from './ui.tsx'
import './live.css'

const date = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const when = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const fmt = (n: number | undefined) => (n === undefined ? '—' : n.toLocaleString())
function useGuild(ui: UI) {
  const g = ui.save.realm.live
  const [view, update] = useState<{ peers: Player[]; status: string }>({
    peers: [],
    status: 'Connecting',
  })
  const [clock, tick] = useState(Date.now)
  const now = useMemo(() => Math.max(Date.now(), g?.start ?? 0), [clock, ui.save, view.peers])
  const [invite, setInvite] = useState('')
  const wire = useRef<Wire | null>(null)
  const id = useMemo(() => (g ? playerID(g) : ''), [g?.privateKey])
  const card = useMemo(
    () => (g ? scorecard(ui.save, g, id, view.peers, now, ui.t) : undefined),
    [ui.save, id, view.peers, now],
  )
  const previous = useRef<number>(0)
  useEffect(() => {
    function incoming() {
      if (location.hash.startsWith('#guild=')) {
        setInvite(location.href)
        history.replaceState(null, '', location.pathname + location.search)
        ui.go('Weekly rivals')
      }
    }
    incoming()
    window.addEventListener('hashchange', incoming)
    return () => window.removeEventListener('hashchange', incoming)
  }, [])
  useEffect(() => {
    if (!g) return
    let alive = true
    previous.current = 0
    update({ peers: [], status: 'Connecting' })
    channelFor(g)
      .then((room) => {
        if (!alive) return
        const w = new Wire(g, room, (v) => {
          if (alive) update(v)
        })
        wire.current = w
        w.start()
      })
      .catch(() => {
        if (alive) update({ peers: [], status: 'Unavailable' })
      })
    const refresh = () => tick(Date.now())
    const timer = setInterval(refresh, 10000)
    window.addEventListener('focus', refresh)
    return () => {
      alive = false
      wire.current?.close()
      wire.current = null
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [id])
  useEffect(() => {
    if (card) wire.current?.publish(card)
  }, [card, view.status])
  const me = card ? { ...card, id, at: now } : undefined
  const players = me ? [me, ...view.peers] : []
  const rank = g ? ranking(players, 'Week', g.start, now).find((x) => x.p.id === id)?.rank : 0
  useEffect(() => {
    if (!rank || view.status !== 'Live') return
    if (previous.current && rank > previous.current && ui.save.realm.alerts)
      ui.notify('Rival passed you · Weekly rank #' + rank)
    previous.current = rank
  }, [rank, view.status])
  return { g, me, players, rank, now, invite, setInvite, wire, ...view }
}
const Live = createContext<ReturnType<typeof useGuild> | null>(null)
export function LiveRoot({ ui, children }: { ui: UI; children: ReactNode }) {
  return <Live.Provider value={useGuild(ui)}>{children}</Live.Provider>
}
const useLive = () => useContext(Live)!
export function LiveLink({ ui }: { ui: UI }) {
  const { g, rank, players, status } = useLive()
  return (
    <button className="rival-link" onClick={() => ui.go('Weekly rivals')}>
      <Swords size={21} />
      <span className="grow">Live Rivals</span>
      <small>
        {g
          ? players.length > 1
            ? '#' + rank + ' of ' + players.length + ' · ' + status
            : 'Invite friends'
          : 'Private guilds'}
      </small>
    </button>
  )
}
function Lobby({ ui }: { ui: UI }) {
  const { invite, setInvite } = useLive()
  const [join, mode] = useState(!!invite)
  const [room, name] = useState('')
  const [alias, rename] = useState(ui.p.created ? ui.p.name.slice(0, 24) : '')
  const [agreed, agree] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = parseLink(invite)
  useEffect(() => {
    if (invite) mode(true)
  }, [invite])
  useEffect(() => {
    if (ui.p.created && !alias) rename(ui.p.name.slice(0, 24))
  }, [ui.p.created])
  async function submit() {
    if (!agreed || busy) return
    const target = join ? pending : createInvite(room.trim())
    if (!target) return
    setBusy(true)
    try {
      const guild = enroll(target, alias.trim())
      if (
        await ui.run({
          type: 'realm',
          revision: ui.save.realm.revision,
          action: { op: 'guild', guild },
        })
      )
        setInvite('')
    } catch {
      ui.notify('Check your guild link and nickname.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="split rivals live">
      <section className="panel stack">
        <div className="versus-tabs">
          {['Create', 'Join'].map((x, i) => (
            <button key={x} aria-pressed={join === !!i} onClick={() => mode(!!i)}>
              {x} guild
            </button>
          ))}
        </div>
        {join ? (
          <>
            <label>
              Guild invite link
              <textarea
                rows={2}
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                placeholder="Paste your friend’s invite link"
                maxLength={650}
              />
            </label>
            {invite &&
              (pending ? (
                <strong className="gold">
                  <Shield size={17} /> {pending.room}
                </strong>
              ) : (
                <small role="alert">Check the full invite link, including #guild=.</small>
              ))}
          </>
        ) : (
          <label>
            Guild name
            <input
              value={room}
              onChange={(e) => name(e.target.value)}
              placeholder="The Vanguard"
              maxLength={24}
            />
          </label>
        )}
        <label>
          Guild nickname
          <input
            value={alias}
            onChange={(e) => rename(e.target.value)}
            maxLength={24}
            placeholder="Choose an alias"
          />
        </label>
        {((alias && !isName(alias.trim())) || (!join && room && !isName(room.trim()))) && (
          <small>
            Start with a letter or number. Use letters, digits, spaces or simple punctuation.
          </small>
        )}
        <label className="consent">
          <input type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} />
          Share my nickname, level, XP totals by period and attribute, and duel results with this
          guild.
        </label>
        {ui.p.created ? (
          <button
            className="primary"
            disabled={
              busy || !agreed || !isName(alias.trim()) || !(join ? pending : isName(room.trim()))
            }
            onClick={submit}
          >
            <Shield size={18} />
            {join ? 'Join private guild' : 'Found guild'}
          </button>
        ) : (
          <button className="primary" onClick={() => ui.open('setup')}>
            Create character
          </button>
        )}
        <small>
          One guild per save. Anyone with the link can join and read updates. Share it privately.
          Paste the full invite link into the installed app’s Join tab.
        </small>
      </section>
      <section className="panel stack live-intro">
        <h2>
          <Crown size={23} /> The championship
        </h2>
        <p>
          Race for weekly and monthly rankings, chase a 90-day season crown or challenge a friend to
          a duel. Your character keeps every level between seasons.
        </p>
        <h3>
          <Radio size={18} /> How sync works
        </h3>
        <p>
          Updates are encrypted on this device. Free public relays at relay.primal.net and nos.lol
          can see your IP, timing and random identifiers. They may retain encrypted messages or drop
          them. Friends can see when you update.
        </p>
        <small>
          Only join people you trust. Results are self-reported. Private logs and photos stay local.
          Leave at any time to stop sharing. Copies already received may remain.
        </small>
      </section>
    </div>
  )
}
function Invite({ g, ui }: { g: Guild; ui: UI }) {
  const url = location.origin + '/#guild=' + invitation(g)
  async function share(copy: boolean) {
    try {
      if (!copy && isAndroidHost()) {
        await androidShareText(
          'Join ' + g.room + ' · LIMITBREAK',
          'Join ' + g.room + ' on LIMITBREAK',
          url,
        )
        return
      }
      if (!copy && navigator.share) {
        await navigator.share({ title: 'Join ' + g.room + ' · LIMITBREAK', url })
        return
      }
      await navigator.clipboard.writeText(url)
      ui.notify('Guild link copied')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') ui.notify('Select the invite link to copy it.')
    }
  }
  return (
    <details className="panel guild-invite">
      <summary>
        <Users size={19} /> Invite friends
      </summary>
      <div className="stack">
        <small>
          Anyone with this link can join and read guild scores. Keep it within your group. Friends
          using the Home Screen app can paste it into Join guild.
        </small>
        <input
          aria-label="Private invite link"
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button className="primary" onClick={() => share(false)}>
          <Share2 size={18} />
          Share invite
        </button>
        <button className="secondary" onClick={() => share(true)}>
          <Copy size={18} />
          Copy invite link
        </button>
      </div>
    </details>
  )
}
function Board({ guild: g, me, ui }: { guild: Guild; me: Player; ui: UI }) {
  const { now, players, status, peers, wire, invite, setInvite } = useLive()
  const [metric, choose] = useState<Metric>('Week')
  const [show, select] = useState('Standings')
  const [opponent, pick] = useState('')
  const [days, duration] = useState(3)
  const [busy, hold] = useState(false)
  const [leaving, confirm] = useState(false)
  const season = seasonAt(g.start, now)
  const rows = ranking(players, metric, g.start, now)
  const duels = matches(me, peers, now)
  const open = duels.filter((d) =>
    ['Sent', 'Active', 'Incoming', 'Awaiting sync'].includes(d.state),
  )
  const rivals = peers.filter((p) => !open.some((d) => d.p.id === p.id))
  const chosen = rivals.find((p) => p.id === opponent) ?? rivals[0]
  const titles = champions(players, g.start, now)
  const save = async (guild?: Guild) =>
    ui.run({ type: 'realm', revision: ui.save.realm.revision, action: { op: 'guild', guild } })
  async function act(fn: () => Promise<unknown>) {
    if (busy) return
    hold(true)
    try {
      await fn()
    } finally {
      hold(false)
    }
  }
  async function leave() {
    const ok = await wire.current?.leave()
    if (await save()) ui.notify(ok ? 'Left the guild' : 'Sharing stopped · old scores may remain')
    else window.location.reload()
  }
  const incoming = duels.filter((d) => d.state === 'Incoming').length
  const tabs = ['Standings', 'Co-op Boss', 'Duels', 'Champions']
  const weekRows = ranking(players, 'Week', g.start, now)
  const boss = weeklyBoss(
    weekAt(now),
    weekRows.map(({ p, score }) => ({ id: p.id, name: title(p), score: score ?? 0 })),
  )
  const end = season + SEASON
  const notice =
    status === 'Live'
      ? ''
      : status === 'Syncing'
        ? 'Sending your latest score…'
        : 'Showing saved scores. Sync resumes when connected.'
  const title = (p: Player) =>
    p.alias +
    (p.id === me.id
      ? ' · You'
      : players.some((x) => x.id !== p.id && x.alias === p.alias)
        ? ' · ' + p.id.slice(0, 5)
        : '')
  return (
    <div className="live stack">
      <section className="arena panel stack">
        <div className="between">
          <span className="eyebrow">
            Season {1 + (season - g.start) / SEASON} · {Math.max(1, Math.ceil((end - now) / DAY))}{' '}
            days left
          </span>
          <small className={status === 'Live' ? 'online' : ''} role="status">
            <Radio size={15} /> {status}
          </small>
        </div>
        <h2>
          <Shield size={28} /> {g.room}
        </h2>
        <div className="between">
          <small>
            {players.length} {players.length === 1 ? 'member' : 'members'} · {date(season)} –{' '}
            {date(end)} UTC
          </small>
          <b className="gold">
            #{rows.find((x) => x.p === me)?.rank} ·{' '}
            {metric in names ? names[metric as keyof typeof names] : metric}
          </b>
        </div>
        <progress aria-label="Season elapsed" value={Math.max(0, now - season)} max={SEASON} />
        {notice && <small>{notice}</small>}
      </section>
      {invite && (
        <div className="note stack">
          You already belong to a guild. Leave before joining another.
          <button onClick={() => setInvite('')} className="secondary">
            Dismiss invite
          </button>
        </div>
      )}
      <div className="versus-tabs">
        {tabs.map((t) => (
          <button key={t} aria-pressed={t === show} onClick={() => select(t)}>
            {t}
            {t === 'Duels' && incoming ? ' (' + incoming + ')' : ''}
          </button>
        ))}
      </div>
      <div className="split rivals">
        <div className="stack">
          {show === 'Standings' && (
            <section className="panel stack rival-standings">
              <div className="between">
                <h2>
                  <Trophy size={20} /> Rankings
                </h2>
                <select
                  aria-label="Rank by"
                  value={metric}
                  onChange={(e) => choose(e.target.value as Metric)}
                >
                  {['Week', 'Month', 'Season', 'All time'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                  <optgroup label="Attribute XP · all time">
                    {keys.map((k) => (
                      <option value={k} key={k}>
                        {names[k]}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <small>
                {metric === 'Week'
                  ? 'Monday ' + date(weekAt(now)) + ' – ' + date(weekAt(now) + WEEK - DAY) + ' UTC'
                  : metric === 'Month'
                    ? 'This calendar month · UTC'
                    : metric === 'Season'
                      ? 'This 90-day season'
                      : 'Lifetime'}{' '}
                · Net XP
              </small>
              <div>
                {rows.map(({ p, score, rank }) => (
                  <div key={p.id} className={'score-row ' + (p === me ? 'my-score' : '')}>
                    <strong>{rank === 1 ? <Crown size={20} /> : '#' + rank}</strong>
                    <div className="grow">
                      {title(p)}
                      <small>
                        Lv {p.level}
                        {p === me ? '' : ' · ' + when(p.at)}
                      </small>
                    </div>
                    <b>{fmt(score)} XP</b>
                  </div>
                ))}
              </div>
              {peers.length === 0 ? (
                <p>
                  Invite a friend to start competing. Their score will appear here automatically.
                </p>
              ) : (
                <small>
                  Scores update while online. Times show the latest report on this device. No
                  activity logs are shared.
                </small>
              )}
            </section>
          )}
          {show === 'Co-op Boss' && (
            <section className="panel stack boss-card">
              <div className="between">
                <span className="eyebrow">
                  <Flame size={15} /> Weekly Co-op Raid · Tier {boss.tier}
                </span>
                {boss.defeatedCount > 0 && (
                  <strong className="gold">{boss.defeatedCount} defeated</strong>
                )}
              </div>
              <h2>{boss.name}</h2>
              <small>{boss.title}</small>
              <div className="boss-hp">
                <div className="between">
                  <strong>
                    {boss.remainingHp.toLocaleString()} / {boss.tierHp.toLocaleString()} HP left
                  </strong>
                  <small>{Math.round(boss.progress * 100)}% dealt</small>
                </div>
                <div className="boss-bar">
                  <span style={{ width: `${Math.max(0, (1 - boss.progress) * 100)}%` }} />
                </div>
              </div>
              <p>
                Every guild member’s weekly XP chips down the shared boss HP together. Defeat Tier{' '}
                {boss.tier} to summon Tier {boss.tier + 1}.
              </p>
              <div>
                {boss.contributors.map((c) => (
                  <div key={c.id} className="score-row">
                    <strong>{boss.mvp?.id === c.id ? <Crown size={18} /> : '·'}</strong>
                    <span className="grow">
                      {c.name}
                      <small>{c.share}% of party damage</small>
                    </span>
                    <b>{c.damage.toLocaleString()} DMG</b>
                  </div>
                ))}
              </div>
              <small>
                Total guild damage this week: {boss.totalDamage.toLocaleString()} XP. Boss resets
                every Monday UTC.
              </small>
            </section>
          )}
          {show === 'Duels' && (
            <>
              <section className="panel stack">
                <h2>
                  <Swords size={22} /> Head to head
                </h2>
                <p>
                  Most net XP after acceptance wins. Both players must sync after the finish.
                  Invitations expire in 7 days.
                </p>
                {chosen ? (
                  <>
                    <label>
                      Opponent
                      <select value={chosen.id} onChange={(e) => pick(e.target.value)}>
                        {rivals.map((p) => (
                          <option key={p.id} value={p.id}>
                            {title(p)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="versus-tabs">
                      {[1, 3, 7].map((d) => (
                        <button key={d} aria-pressed={d === days} onClick={() => duration(d)}>
                          {d} day{d === 1 ? '' : 's'}
                        </button>
                      ))}
                    </div>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        status !== 'Live' ||
                        g.offers.filter((x) => now - x.time < 14 * DAY).length >= 24
                      }
                      onClick={() =>
                        act(() =>
                          save({
                            ...g,
                            offers: [
                              { id: crypto.randomUUID(), to: chosen.id, time: Date.now(), days },
                              ...g.offers.filter((x) => now - x.time < 14 * DAY),
                            ],
                          }),
                        )
                      }
                    >
                      Challenge {chosen.alias}
                    </button>
                  </>
                ) : (
                  <small>
                    {peers.length
                      ? 'You already have a match with every available rival.'
                      : 'Invite a guildmate to unlock duels.'}
                  </small>
                )}
              </section>
              {duels.map((d) => (
                <section className="panel stack match" key={d.o.id}>
                  <div className="between">
                    <strong>{title(d.p)}</strong>
                    <span className="gold">{d.state}</span>
                  </div>
                  <small>
                    {d.o.days}-day duel ·{' '}
                    {['Incoming', 'Sent'].includes(d.state) ? 'Respond by' : 'Finish'} {when(d.end)}
                  </small>
                  {d.state === 'Incoming' ? (
                    <div className="dates">
                      {['Accept', 'Decline'].map((t, i) => (
                        <button
                          className={i ? 'secondary' : 'primary'}
                          key={t}
                          disabled={busy || status !== 'Live'}
                          onClick={() =>
                            act(() =>
                              save({
                                ...g,
                                replies: [
                                  {
                                    id: d.o.id,
                                    from: d.p.id,
                                    accepted: i ? 0 : Math.max(Date.now(), d.o.time),
                                  },
                                  ...g.replies,
                                ].slice(0, 24),
                              }),
                            )
                          }
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  ) : (
                    !['Sent', 'Expired', 'Declined'].includes(d.state) && (
                      <div className="duel-result">
                        <b>{fmt(d.mine)}</b> XP vs <b>{fmt(d.theirs)}</b>
                      </div>
                    )
                  )}
                </section>
              ))}
            </>
          )}
          {show === 'Champions' && (
            <section className="panel stack">
              <h2>
                <Crown size={21} /> Hall of champions
              </h2>
              <p>
                First place with positive XP earns the crown. Ties share it. Two players must
                compete. Winners can keep their trophies in Inventory.
              </p>
              {!titles.length && (
                <div className="note">
                  First results after the next weekly reset on {date(weekAt(now) + WEEK)} UTC.
                  Season closes {when(end)}.
                </div>
              )}
              {titles.map((t) => {
                const trophy = g.room + ' · ' + t.title + ' champion'
                const won = t.winners.some((p) => p.id === me.id)
                const earned = ui.save.realm.trophies.some((x) => x.title === trophy)
                return (
                  <div className="stack note" key={t.title}>
                    <span className="eyebrow">{t.title}</span>
                    <div className="between">
                      <strong>{t.winners.map(title).join(', ')}</strong>
                      <b>{fmt(t.score)} XP</b>
                    </div>
                    {!t.final ? (
                      <small>Waiting for competitors to sync.</small>
                    ) : (
                      won && (
                        <button
                          className="secondary"
                          disabled={busy || earned}
                          onClick={() =>
                            act(() =>
                              ui.run({
                                type: 'realm',
                                revision: ui.save.realm.revision,
                                action: {
                                  op: 'custom',
                                  title: trophy,
                                  icon: t.title.startsWith('Season') ? 'Crown' : 'Medal',
                                },
                              }),
                            )
                          }
                        >
                          {earned ? <Check size={18} /> : <Medal size={18} />}
                          {earned ? 'In Inventory' : 'Claim trophy'}
                        </button>
                      )
                    )}
                  </div>
                )
              })}
            </section>
          )}
        </div>
        <div className="stack">
          <Invite g={g} ui={ui} />
          <section className="panel stack">
            <h3>
              <Shield size={18} /> Guild rules
            </h3>
            <small>
              Invite only · Self-reported XP. Weekly and monthly boards use UTC. Season scores start
              when the guild opens. Late arrivals bring their XP for the same period. Your save and
              levels never reset.
            </small>
            <small>
              Free relays may drop data. Open the app online to refresh your score. Save trophies
              before leaving. Membership stays on this device.
            </small>
            {leaving ? (
              <>
                <p>
                  Stop sharing and clear your guild key? You’ll need an invite to return. Previously
                  shared data may remain on other devices.
                </p>
                <button className="danger" disabled={busy} onClick={() => act(leave)}>
                  Confirm leave
                </button>
                <button className="secondary" disabled={busy} onClick={() => confirm(false)}>
                  Stay
                </button>
              </>
            ) : (
              <button className="textbtn" onClick={() => confirm(true)}>
                Leave guild
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
export function Arena({ ui, manual }: { ui: UI; manual: ReactNode }) {
  const { g, me } = useLive()
  return (
    <>
      <button className="textbtn" onClick={() => ui.go('Home')}>
        Home
      </button>
      <Intro title="Live Rivals">
        {g ? 'Your private guild' : 'Invite your friends. Race for the crown.'}
      </Intro>
      {g && me ? <Board guild={g} me={me} ui={ui} /> : <Lobby ui={ui} />}
      <details className="panel manual">
        <summary>
          <Link2 size={18} /> Weekly rivals · Offline score codes
        </summary>
        {manual}
      </details>
    </>
  )
}
