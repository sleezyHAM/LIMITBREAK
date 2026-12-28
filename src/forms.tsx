import { WeeklyLink } from './weekly.tsx'
import { useEffect, useState, type ReactNode } from 'react'
import { androidBiometricStatus, androidSetBiometricLock } from './android.ts'
import { Check, Download, Upload, ChevronRight, Shield, X, CalendarDays } from 'lucide-react'
import {
  catalog,
  activity,
  keys,
  modes,
  rules,
  tierLoss,
  type Tier,
  names,
  type Period,
} from './rules.ts'
import { Importance, LossPreview, TierGuide } from './importance.tsx'
import { day, deadline, shift, risk, resting, priorMisses, type Profile } from './engine.ts'
import { androidApp, androidPhone, pcModel, iphoneLink } from './device.ts'
import { Options } from './realm/preferences.tsx'
import { backup, readExport, protectedSave, protect } from './storage.ts'
import { Dialog, Glyph, Portrait, type UI } from './ui.tsx'
type Prefs = { p: Profile; set: (patch: Partial<Profile>) => void }
function Toggle({
  value,
  change,
  children,
}: {
  value: boolean
  change: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
      {children}
    </label>
  )
}
function Difficulty({ p, set, level }: Prefs & { level: number }) {
  const defaults = rules[p.mode]
  return (
    <div className="stack">
      <div className="field">
        Difficulty
        <div className="options">
          {modes.map((m) => (
            <button
              key={m}
              aria-pressed={p.mode === m}
              onClick={() =>
                p.mode !== m && set({ mode: m, dayCap: rules[m].dayCap, weekCap: rules[m].weekCap })
              }
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <p className="note">
        {p.mode === 'Casual' ? (
          'No XP penalties. Streak tracking is optional. Switching to Casual makes The Daily Five optional and cancels its pending penalties.'
        ) : (
          <>
            Importance and level set the cost of a required miss. A miss resets the streak.
            Character, attribute and skill levels can drop. Optional activities are always safe.
          </>
        )}
      </p>
      {p.mode !== 'Casual' && <TierGuide p={p} level={level} />}
      <div className="numbers">
        {(['grace', 'dayCap', 'weekCap'] as const).map((key, i) => (
          <label key={key}>
            {['Grace (h)', 'Day cap', 'Week cap'][i]}
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max={i ? 10000 : 720}
              disabled={i > 0 && p.mode === 'Casual'}
              value={p[key] || ''}
              placeholder="0"
              onChange={(e) =>
                set({ [key]: Math.max(0, Math.min(i ? 10000 : 720, Math.floor(+e.target.value))) })
              }
            />
          </label>
        ))}
      </div>
      {p.mode !== 'Casual' && (
        <>
          <small>
            Daily quests and voluntary nutrition deductions use the day cap. Weekly and monthly
            goals use a separate week cap that resets Monday. A lower cap can reduce a pending
            penalty.
          </small>
          <small>
            Weekly workout goals have a fixed price. Other required misses scale with level, within
            the terms you accept.
          </small>
          {(p.dayCap !== defaults.dayCap || p.weekCap !== defaults.weekCap) && (
            <button
              className="secondary"
              onClick={() => set({ dayCap: defaults.dayCap, weekCap: defaults.weekCap })}
            >
              Restore {defaults.dayCap} XP/day · {defaults.weekCap} XP/week
            </button>
          )}
        </>
      )}
      <Toggle value={p.streaks} change={(streaks) => set({ streaks })}>
        Show commitment streaks
      </Toggle>
      <Toggle value={p.starters} change={(starters) => set({ starters })}>
        Show optional starter objectives
      </Toggle>
    </div>
  )
}
async function photo(file: File) {
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 360
  const size = Math.min(image.width, image.height)
  canvas
    .getContext('2d')!
    .drawImage(
      image,
      (image.width - size) / 2,
      (image.height - size) / 2,
      size,
      size,
      0,
      0,
      360,
      360,
    )
  image.close()
  return canvas.toDataURL('image/jpeg', 0.87)
}
const goals = [
  'Build strength',
  'Find balance',
  'Learn more',
  'Stay consistent',
  'Plan finances',
  'Create more',
  'Connect with family',
]
export function Setup(ui: UI) {
  const [step, next] = useState(0),
    [p, update] = useState(ui.p),
    [busy, setBusy] = useState(false)
  function set(patch: Partial<Profile>) {
    update((prev) => ({ ...prev, ...patch }))
  }
  const [warning, warn] = useState('')
  return (
    <Dialog
      key={step}
      title={['Character creation', 'Goals & attributes', 'Starting point', 'Game rules'][step]}
      close={ui.close}
    >
      <div className="stack">
        <div className="eyebrow">Step {step + 1} of 4</div>
        {step === 0 && (
          <>
            <label>
              Character name
              <input
                maxLength={32}
                placeholder="Choose a name"
                value={p.name}
                onFocus={(e) => e.target.select()}
                onChange={(e) => set({ name: e.target.value })}
              />
            </label>
            <div className="field">
              Choose a portrait
              <div className="portraits">
                {['0', '1', '2', '3', ...(p.avatar.length > 1 ? [p.avatar] : [])].map(
                  (avatar, i) => (
                    <button
                      aria-label={'Portrait ' + (i + 1)}
                      key={i}
                      aria-pressed={avatar === p.avatar}
                      onClick={() => set({ avatar })}
                    >
                      <Portrait avatar={avatar} />
                    </button>
                  ),
                )}
              </div>
            </div>
            <label className="file">
              <Upload size={17} /> {busy ? 'Processing…' : 'Use a photo'}
              <input
                type="file"
                accept="image/*"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  if (!file) return
                  setBusy(true)
                  warn('')
                  try {
                    set({ avatar: await photo(file) })
                  } catch {
                    warn('Could not read that photo. Try a JPEG or PNG.')
                  } finally {
                    setBusy(false)
                  }
                }}
              />
            </label>
            {warning && <p>{warning}</p>}
            <p>
              Your save lives on this device. You can change your portrait and preferences later.
            </p>
          </>
        )}
        {step === 1 && (
          <>
            <p>
              Pick your primary goals. Choose which attributes to show separately. Hiding a branch
              keeps your XP and pending commitments.
            </p>
            <div className="choices">
              {goals.map((g) => (
                <button
                  key={g}
                  aria-pressed={p.goals.includes(g)}
                  onClick={() =>
                    set({
                      goals: p.goals.includes(g) ? p.goals.filter((x) => x !== g) : [...p.goals, g],
                    })
                  }
                >
                  {g}
                </button>
              ))}
            </div>
            <h3>Tracked attributes</h3>
            <div className="choices">
              {keys.map((b) => (
                <button
                  key={b}
                  aria-pressed={p.enabled.includes(b)}
                  onClick={() =>
                    set({
                      enabled: p.enabled.includes(b)
                        ? p.enabled.filter((x) => x !== b)
                        : keys.filter((x) => x === b || p.enabled.includes(x)),
                    })
                  }
                >
                  <Glyph b={b} size={17} />
                  {names[b]}
                  {p.enabled.includes(b) && <Check size={14} />}
                </button>
              ))}
            </div>
            {!p.enabled.length && <p>Choose at least one attribute.</p>}
          </>
        )}
        {step === 2 && (
          <>
            <label>
              Preferred units
              <select
                value={p.units}
                onChange={(e) => set({ units: e.target.value as Profile['units'] })}
              >
                <option value="Imperial">Imperial (lb, mi)</option>
                <option value="Metric">Metric (kg, km)</option>
              </select>
            </label>
            <label>
              Baseline measurements and abilities (optional)
              <textarea
                rows={5}
                maxLength={1200}
                placeholder="Record your current lifts, running distance, reading pace or other starting measures."
                value={p.baseline}
                onChange={(e) => set({ baseline: e.target.value })}
              />
            </label>
            <p>These notes stay in your profile. Everyone starts at Level 1.</p>
          </>
        )}
        {step === 3 && <Difficulty p={p} set={set} level={ui.level.level} />}
        <div className="flex">
          {step > 0 && (
            <button className="secondary" onClick={() => next(step - 1)}>
              Back
            </button>
          )}
          <button
            className="primary grow"
            disabled={busy || !p.name.trim() || !p.enabled.length}
            onClick={async () => {
              if (step !== 3) return next(step + 1)
              setBusy(true)
              const saved = await ui.run({
                type: 'profile',
                profile: { ...p, name: p.name.trim(), created: true },
              })
              if (!saved) setBusy(false)
            }}
          >
            {step === 3 ? 'Save character' : 'Continue'}
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </Dialog>
  )
}
function LockSettings() {
  const [pass, set] = useState(''),
    [confirm, again] = useState(''),
    [error, warn] = useState(''),
    [busy, working] = useState(false)
  return (
    <details>
      <summary>Protect save with passphrase</summary>
      <div className="stack">
        <p>
          Encrypt this device’s save and future exports. Unlock on restart or use Lock now in
          Settings. There is no password recovery. Keep a separate backup. Earlier copies remain
          unchanged. Use at least 10 characters.
        </p>
        <label>
          New passphrase
          <input
            type="password"
            autoComplete="new-password"
            value={pass}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label>
          Repeat passphrase
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => again(e.target.value)}
          />
        </label>
        {error && <p className="loss">{error}</p>}
        <button
          className="secondary"
          disabled={busy || pass.length < 10 || pass !== confirm}
          onClick={async () => {
            working(true)
            try {
              await protect(pass)
              location.reload()
            } catch {
              warn('Could not lock the save. Check storage and try again.')
              working(false)
            }
          }}
        >
          Encrypt and lock
        </button>
      </div>
    </details>
  )
}
function BiometricSettings() {
  const [state, setState] = useState<{ available: boolean; enabled: boolean }>()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!androidApp()) return
    void androidBiometricStatus()
      .then(setState)
      .catch(() => {})
  }, [])
  if (!state?.available) return null
  return (
    <div className="note stack">
      <Toggle
        value={state.enabled}
        change={async (next) => {
          if (busy) return
          setBusy(true)
          setNote('')
          try {
            setState(await androidSetBiometricLock(next))
          } catch (e) {
            setNote(e instanceof Error ? e.message : 'Biometric authentication cancelled.')
          } finally {
            setBusy(false)
          }
        }}
      >
        Require device biometrics to open
      </Toggle>
      <small>
        Uses Android fingerprint, face or screen lock when returning to LIMITBREAK. Local save
        encryption stays separate.
      </small>
      {note && <small role="alert">{note}</small>}
    </div>
  )
}
export function SettingsForm(ui: UI) {
  const [encrypted, load] = useState(''),
    [backupPass, enter] = useState('')
  const [p, update] = useState(ui.p),
    [from, start] = useState(ui.today),
    [to, end] = useState(ui.today),
    [error, warn] = useState('')
  function set(patch: Partial<Profile>) {
    update((prev) => ({ ...prev, ...patch }))
  }
  return (
    <Dialog title="Settings" close={ui.close}>
      <div className="stack">
        <details>
          <summary>
            {androidApp()
              ? 'Android app & offline access'
              : androidPhone
                ? 'Android & offline access'
                : 'Install on iPhone & offline access'}
          </summary>
          <div className="stack">
            {androidApp() ? (
              <p>
                You are running the dedicated Android app. The game bundle lives on this device and
                starts offline without Chrome. Your save uses dedicated app storage. Enable Cloud
                saves or export a backup file before uninstalling or switching devices.
              </p>
            ) : androidPhone ? (
              <p>
                Launch LIMITBREAK online first. Your Android app uses your browser’s game data. Use
                the same browser profile each time. If you change devices, use Home → Cloud saves →
                Recover account. Keep your guild invitation separate.
              </p>
            ) : (
              <>
                <p>
                  Open the{' '}
                  <a href={iphoneLink} target="_blank" rel="noreferrer">
                    LIMITBREAK link
                  </a>{' '}
                  in Safari. Use Share → Add to Home Screen, turn on Open as Web App and tap Add.
                  Launch the new icon online once before using it offline.
                </p>
              </>
            )}
            {pcModel && (
              <img
                src="/iphone.png"
                width="192"
                height="192"
                style={{ alignSelf: 'center', maxWidth: '100%' }}
                alt="Scan with your iPhone camera to open LIMITBREAK"
              />
            )}
            <p>
              Enable automatic backups in Home → Cloud saves. Keep your recovery code private. Open
              the AI tab to set up on-device drafts.
            </p>
            <small>
              {androidApp()
                ? 'Bundled offline Android assets active on this device.'
                : navigator.serviceWorker?.controller
                  ? 'Offline worker active on this device.'
                  : 'Offline worker has not taken control yet. Reopen online to check again.'}
            </small>
          </div>
        </details>
        <button className="secondary" onClick={() => ui.open('protection')}>
          <Shield size={17} />
          Backup & recovery
        </button>
        <div className="note stack">
          <Toggle value={!!p.faith} change={(faith) => set({ faith })}>
            Faith &amp; Religion
          </Toggle>
          <small>
            Optional prayer, church attendance and other practices. Tap Save settings to apply.
            Turning it off hides your history and keeps your XP.
          </small>
        </div>
        <Difficulty p={p} set={set} level={ui.level.level} />
        <Options {...ui} />
        <h3 className="flex">
          <CalendarDays size={18} />
          Rest & recovery
        </h3>
        <p>
          Protect deadlines and grace expirations on these dates for rest, vacation, illness or
          emergencies. No reason needed.
        </p>
        <div className="dates">
          <label>
            From
            <input
              type="date"
              value={from}
              min={ui.today}
              onChange={(e) => {
                start(e.target.value)
                if (e.target.value > to) end(e.target.value)
              }}
            />
          </label>
          <label>
            Through
            <input type="date" min={from} value={to} onChange={(e) => end(e.target.value)} />
          </label>
        </div>
        <button
          className="secondary"
          disabled={!from || !to || from < ui.today || to < from}
          onClick={() => set({ rests: [...p.rests, { from, to }] })}
        >
          Add rest dates
        </button>
        {p.rests.map((r, i) => (
          <div key={i} className="between">
            {r.from} – {r.to}
            <button
              aria-label="Remove rest dates"
              className="icon"
              onClick={() => set({ rests: p.rests.filter((_, j) => i !== j) })}
            >
              <X size={18} />
            </button>
          </div>
        ))}
        <Toggle value={p.reduce} change={(reduce) => set({ reduce })}>
          Reduce motion
        </Toggle>
        <Toggle value={p.haptics} change={(haptics) => set({ haptics })}>
          Haptics on supported devices
        </Toggle>
        <button className="primary" onClick={() => ui.run({ type: 'profile', profile: p })}>
          Save settings
        </button>
        <hr />
        <h3 className="flex">
          <Shield size={18} />
          Privacy & data
        </h3>
        <p>
          Clearing browser data can erase this local save. Unless protected, exported files include
          your portrait, workout history, health logs, library, notes, study cards, journal,
          financial entries, family memories, rewards, attachments and photos in plain text. Keep
          them private. Live Rivals is opt-in. Guild keys stay on this device and are excluded from
          backups. Leave your guild before replacing a save. Share the invitation only with trusted
          friends. Cloud saves are optional and encrypted with a separate recovery code.
        </p>
        {protectedSave() ? (
          <>
            <p>
              This save and its exports are encrypted. Restore them with your passphrase. Keep a
              copy somewhere safe.
            </p>
            <button className="secondary" onClick={() => location.reload()}>
              Lock now
            </button>
          </>
        ) : (
          <LockSettings />
        )}
        <BiometricSettings />
        <button
          className="secondary"
          onClick={() => backup().catch(() => warn('Could not export save.'))}
        >
          <Download size={17} />
          Export save
        </button>
        <label className="file">
          <Upload size={17} />
          Restore from backup
          <input
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              try {
                const text = await file.text()
                e.target.value = ''
                warn('')
                load('')
                enter('')
                if (JSON.parse(text)?.mode) {
                  load(text)
                  return
                }
                ui.selectRestore(await readExport(text))
              } catch {
                warn('Invalid or incompatible backup. Your save is unchanged.')
              }
            }}
          />
        </label>
        {encrypted && (
          <>
            <label>
              Backup passphrase
              <input type="password" value={backupPass} onChange={(e) => enter(e.target.value)} />
            </label>
            {!protectedSave() && (
              <p>
                This device’s save is currently unencrypted. After restoring, turn on protection
                again on this device.
              </p>
            )}
            <button
              className="secondary"
              onClick={async () => {
                try {
                  ui.selectRestore(await readExport(encrypted, backupPass))
                } catch {
                  warn('Invalid passphrase or backup. Your save is unchanged.')
                }
              }}
            >
              Open backup
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="danger" onClick={() => ui.open('erase')}>
          Delete local data
        </button>
      </div>
    </Dialog>
  )
}
export function CommitmentForm({ ui, id }: { ui: UI; id?: string }) {
  const { p } = ui
  const existing = ui.openQuests.find((q) => q.id === id)
  const available = catalog.filter(
    (a) =>
      !a.id.startsWith('hygiene-') &&
      p.enabled.includes(a.branch) &&
      !ui.openQuests.some((q) => q.item === a.id),
  )
  const [item, choose] = useState(existing?.item ?? available[0]?.id)
  const [period, change] = useState<Period>(existing?.period ?? 'daily'),
    [due, setDue] = useState(existing?.due ?? ui.today)
  const [tier, changeTier] = useState<Tier>(existing?.tier ?? 'Standard')
  const [required, toggle] = useState(existing?.required ?? false)
  if (!item || (id && !existing))
    return (
      <Dialog title="Commitments" close={ui.close}>
        <p>There are no available commitments. Review pending items in Quests.</p>
      </Dialog>
    )
  const a = activity(item)
  const prior = priorMisses(ui.save.ledger, due, { item })
  const raw = tierLoss(p.mode, tier, ui.level.level, prior)
  const q = existing ?? {
    tier,
    id: '',
    item,
    due,
    required,
    period,
    loss: raw,
    grace: p.grace,
    dayCap: p.dayCap,
    weekCap: p.weekCap,
    excused: false,
  }
  const loss = risk(q, p, ui.level.level, prior),
    already = ui.awards.some((e) => e.item === item)
  const expiry = due ? new Date(deadline({ ...q, due })) : null
  return (
    <Dialog title={existing ? 'Manage commitment' : 'New commitment'} close={ui.close}>
      <div className="stack">
        {existing ? (
          <h3>{a.label}</h3>
        ) : (
          <>
            <label>
              Activity
              <select
                value={item}
                onChange={(e) => {
                  choose(e.target.value)
                  toggle(false)
                }}
              >
                {available.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="options">
              {(['daily', 'weekly'] as Period[]).map((m) => (
                <button
                  aria-pressed={m === period}
                  key={m}
                  onClick={() => {
                    change(m)
                    setDue(shift(ui.today, m === 'daily' ? 0 : 6))
                  }}
                >
                  {m === 'daily' ? 'Daily' : 'Weekly'}
                </button>
              ))}
            </div>
            <small>
              One deadline. Logging this activity before expiry fulfills the commitment and earns +
              {ui.reward(a.xp)} XP at today’s rate.
            </small>
          </>
        )}
        <label>
          Due by end of day
          <input type="date" value={due} min={ui.today} onChange={(e) => setDue(e.target.value)} />
        </label>
        {existing ? (
          <small>{q.tier ?? 'Original'} importance</small>
        ) : (
          <Importance tier={tier} change={changeTier} />
        )}
        {!existing && item === 'workout' && <WeeklyLink ui={ui} />}
        {!existing && a.eligible && (
          <Toggle value={required} change={toggle}>
            Make this commitment required
          </Toggle>
        )}
        <div className="note">
          <strong>
            {!a.eligible ? 'Protected · Always optional' : required ? 'Required' : 'Optional'}
          </strong>
          <div>
            {loss ? (
              q.tier ? (
                <LossPreview loss={loss} raw={raw} prior={prior} maximum={loss} />
              ) : (
                <>Up to −{loss} XP under original terms.</>
              )
            ) : (
              <>No XP penalty.</>
            )}
          </div>
          <p>
            {loss > 0 && <>Uses the {period} cap. </>}Grace period of {q.grace}h
            {expiry && ' ends ' + expiry.toLocaleString()}.
          </p>
          {expiry && (resting(p, due) || resting(p, day(expiry))) && (
            <p>Covered by planned rest.</p>
          )}
        </div>
        {already && <small>Already logged today. Choose a later deadline.</small>}
        <button
          className="primary"
          disabled={!due || due < ui.today || (already && due === ui.today)}
          onClick={() =>
            ui.run(
              existing
                ? { type: 'reschedule', id: existing.id, due }
                : { type: 'commit', id: crypto.randomUUID(), item, due, period, required, tier },
            )
          }
        >
          {existing ? 'Reschedule' : 'Accept commitment'}
        </button>
        {existing && (
          <button
            className="secondary"
            onClick={() => ui.run({ type: 'reschedule', id: existing.id })}
          >
            Excuse without penalty
          </button>
        )}
      </div>
    </Dialog>
  )
}
