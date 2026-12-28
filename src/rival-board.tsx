import { androidShareText, isAndroidHost } from './android.ts'
import { Arena, LiveLink } from './live-ui.tsx'
import { useState } from 'react'
import { ChevronRight, Trophy, Copy, Share2, Trash2, Swords, ArrowLeft, Flame } from 'lucide-react'
import { week, shift } from './engine.ts'
import { weeklyBoss } from './boss.ts'
import { rankWeek, samePlayer, scoreCode, parseScore, type Rival } from './rivals.ts'
import { iphoneLink } from './device.ts'
import { Intro, type UI } from './ui.tsx'
import './rivals.css'

export const RivalLink = LiveLink
const stamp = (d: string) =>
  new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
export function Rivals(ui: UI) {
  return <Arena ui={ui} manual={<Manual {...ui} />} />
}
function Manual(ui: UI) {
  const { save, today } = ui
  const start = week(today),
    rows = rankWeek(save, today)
  const me = rows.find((x) => x.self)!
  const [alias, rename] = useState(ui.p.created ? ui.p.name.slice(0, 24) : '')
  const [input, edit] = useState('')
  const [drop, setDrop] = useState('')
  const [copyError, hint] = useState('')
  const [busy, saving] = useState(false)
  let code = '',
    aliasError = '',
    error = '',
    friend: Rival | undefined
  try {
    code = scoreCode({ ...me, name: alias.trim() })
  } catch (e) {
    aliasError = (e as Error).message
  }
  if (input.trim()) {
    try {
      const score = parseScore(input, today)
      if (samePlayer(score.name, alias) || samePlayer(score.name, 'You'))
        throw Error('Use a different nickname from your friend.')
      friend = score
    } catch (e) {
      error = (e as Error).message
    }
  }
  const old = friend && rows.find((x) => !x.self && samePlayer(x.name, friend!.name))
  async function update(row: Rival, remove = false) {
    if (busy) return
    saving(true)
    const ok = await ui.run({
      type: 'realm',
      revision: save.realm.revision,
      action: {
        op: 'rival',
        score: { start: row.start, name: row.name, score: row.score },
        remove,
      },
    })
    if (ok) {
      edit('')
      setDrop('')
    }
    saving(false)
  }
  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      hint('')
      ui.notify(message)
    } catch {
      hint('Select and copy the text below.')
    }
  }
  async function send() {
    const invitation =
      'Join my weekly XP challenge on LIMITBREAK. Open Live Rivals, expand Offline score codes and paste this score code.\n' +
      code +
      '\n' +
      iphoneLink +
      '/'
    if (isAndroidHost()) {
      try {
        await androidShareText('LIMITBREAK · Weekly rivals', invitation)
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: 'LIMITBREAK · Weekly rivals', text: invitation })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    await copy(invitation, 'Challenge copied')
  }
  const match = rows.length > 1
  const boss = weeklyBoss(
    start,
    rows.map((r) => ({ id: r.self ? 'self' : r.name, name: r.name, score: r.score })),
  )
  return (
    <>
      <button className="textbtn" onClick={() => ui.go('Home')}>
        <ArrowLeft size={17} />
        Home
      </button>
      <Intro title="Weekly rivals">Most net XP wins. The board resets every Monday.</Intro>
      <div className="split rivals">
        <div className="stack">
          <section className="panel stack rival-standings">
            <div className="between">
              <span className="eyebrow">
                {stamp(start)} – {stamp(shift(start, 6))}
              </span>
              <Trophy className="gold" size={22} />
            </div>
            <div className="between">
              <h2>Standings</h2>
              <small>Weekly XP</small>
            </div>
            <div>
              {rows.map((r) => (
                <div
                  key={r.self ? 'self' : 'rival-' + r.name}
                  className={'score-row' + (r.self ? ' my-score' : '')}
                >
                  <strong>#{r.rank}</strong>
                  <span className="grow">{r.name}</span>
                  <b>{r.score.toLocaleString()}</b>
                  {!r.self ? (
                    <button
                      aria-label={'Remove ' + r.name}
                      className="icon"
                      onClick={() => setDrop(r.name)}
                    >
                      <Trash2 size={16} />
                    </button>
                  ) : (
                    <span className="score-space" />
                  )}
                </div>
              ))}
            </div>
            {drop && (
              <div className="note stack">
                <span>Remove {drop} from this device?</span>
                <div className="dates">
                  <button className="secondary" onClick={() => setDrop('')}>
                    Cancel
                  </button>
                  <button
                    disabled={busy}
                    className="danger"
                    onClick={() =>
                      update(
                        rows.find((r) => r.name === drop)!,
                        true,
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>
            )}
            <p>
              {!match
                ? 'Send a challenge, then paste a friend’s score below.'
                : me.rank === 1
                  ? 'You’re in first place.'
                  : (rows[0].score - me.score).toLocaleString() + ' XP to tie for first.'}
            </p>
            <small>
              Your XP updates as you play. Friends’ scores are self-reported snapshots. Exchange new
              codes to refresh them.
            </small>
          </section>
          <section className="panel stack boss-card">
            <div className="between">
              <span className="eyebrow">
                <Flame size={15} /> Co-op Weekly Boss · Tier {boss.tier}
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
                  {boss.remainingHp.toLocaleString()} / {boss.tierHp.toLocaleString()} HP
                </strong>
                <small>{boss.totalDamage.toLocaleString()} party DMG</small>
              </div>
              <div className="boss-bar">
                <span style={{ width: `${Math.max(0, (1 - boss.progress) * 100)}%` }} />
              </div>
            </div>
            <small>
              Combined weekly XP from everyone on your board damages the shared boss together.
            </small>
          </section>
          <section className="panel stack">
            <h2>Add a friend</h2>
            <label>
              Friend’s score code
              <textarea
                aria-label="Friend’s score code"
                rows={2}
                maxLength={750}
                placeholder="Paste an LB1 code or challenge message"
                value={input}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            {error && (
              <small role="alert" className="loss">
                {error}
              </small>
            )}
            {friend && (
              <strong className="gold">
                {friend.name} · {friend.score.toLocaleString()} XP
              </strong>
            )}
            <button
              className="secondary"
              disabled={!friend || busy}
              onClick={() => friend && update(friend)}
            >
              {old ? 'Update score' : 'Add score'}
            </button>
          </section>
        </div>
        <div className="stack">
          <section className="panel stack">
            <h2>
              <Swords size={22} />
              Your challenge
            </h2>
            <label>
              Nickname
              <input
                value={alias}
                maxLength={24}
                placeholder="Choose a public nickname"
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            {alias.trim() && aliasError && <small className="loss">{aliasError}</small>}
            <label>
              Your score code
              <input
                readOnly
                value={code}
                placeholder="Enter a nickname first"
                onFocus={(e) => e.currentTarget.select()}
              />
            </label>
            <small>
              The code shows only your nickname, week and net XP. Your private logs stay on this
              device. Use the same nickname for updates.
            </small>
            <button className="primary" onClick={send} disabled={!code}>
              <Share2 size={18} />
              Share challenge
            </button>
            <button
              className="secondary"
              onClick={() => copy(code, 'Score copied')}
              disabled={!code}
            >
              <Copy size={17} />
              Copy score code
            </button>
            {copyError && <small role="status">{copyError}</small>}
            <hr />
            <label>
              Game link
              <input readOnly value={iphoneLink + '/'} onFocus={(e) => e.currentTarget.select()} />
            </label>
            <button className="textbtn" onClick={() => copy(iphoneLink + '/', 'Game link copied')}>
              <Copy size={17} />
              Copy game link only
            </button>
          </section>
          <p>
            Scores count this week’s XP awards minus losses. Reversed entries don’t count. The board
            has no effect on character levels or coins.
          </p>
        </div>
      </div>
    </>
  )
}
