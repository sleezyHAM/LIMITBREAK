import { androidApp, androidPhone } from './device.ts'
import { androidShareFile } from './android.ts'
import { boardStats } from './duties.ts'
import { useEffect, useState } from 'react'
import {
  ArchiveRestore,
  ChevronRight,
  CheckCircle2,
  ShieldCheck,
  Share,
  Download,
  FileCheck2,
  Clock3,
  AlertTriangle,
} from 'lucide-react'
import { useLinked, CloudLink } from './cloud-ui.tsx'
import { totals, type Save } from './engine.ts'
import { Dialog, type UI } from './ui.tsx'
import {
  prepareBackup,
  protectedSave,
  recoveryList,
  recoveryFailed,
  readPoint,
  requestRetention,
  saveBackupFile,
  verifyCopy,
  readExport,
} from './storage.ts'
import type { Recovery, Point } from './checkpoints.ts'
import './recovery.css'

const when = (t: number) =>
  new Date(t).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
function useRecovery(dependency?: unknown) {
  const [index, show] = useState<Recovery>()
  const [revision, bump] = useState(0)
  useEffect(() => {
    const refresh = () => bump((n) => n + 1)
    window.addEventListener('lb-file-checked', refresh)
    return () => window.removeEventListener('lb-file-checked', refresh)
  }, [])
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    recoveryList()
      .then((r) => {
        if (active) {
          show(r)
          fail(false)
        }
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [dependency, revision])
  return { index, failed }
}
export function BackupLink({ ui, reminder = false }: { ui: UI; reminder?: boolean }) {
  const { index, failed } = useRecovery(ui.save)
  const linked = useLinked()
  const danger = failed || recoveryFailed()
  const due =
    !index?.checked ||
    (index.checkedMarker !== index.points[0]?.id && Date.now() - index.checked >= 7 * 86400000)
  if (
    reminder &&
    !danger &&
    (linked || !index || !due || (!ui.p.created && !ui.save.ledger.length))
  )
    return null
  return (
    <button className="backup-link" onClick={() => ui.open('protection')}>
      {danger ? <AlertTriangle size={21} /> : <ShieldCheck size={22} />}
      <span className="grow">
        {danger
          ? 'Check save protection'
          : reminder
            ? 'Back up your progress'
            : 'Backup & recovery'}
        <small>
          {danger
            ? 'Recovery point unavailable. Save a file now.'
            : index?.checked
              ? 'File checked ' + when(index.checked)
              : 'Keep a copy outside this app'}
        </small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}
function summary(s: Save) {
  const t = totals(s.ledger)
  return (
    <>
      <b>{s.profile.name}</b>
      <small>
        Level {t.character.level} · {t.xp.toLocaleString()} XP · {t.coins.toLocaleString()} coins
      </small>
      <small>
        {s.ledger.length} transactions · {s.training.history.length} workouts · {s.plans.length}{' '}
        plans
      </small>
      {s.realm.board && (
        <small>
          {boardStats(s.realm.board, '').xp} Daily Five XP · {s.realm.board.checks.length} completed
          tasks
        </small>
      )}
    </>
  )
}
export function Preview({ current, incoming }: { current: Save; incoming: Save }) {
  const older =
    incoming.ledger.length < current.ledger.length ||
    totals(incoming.ledger).xp < totals(current.ledger).xp
  return (
    <div className="backup-preview">
      <div>
        <span className="eyebrow">On this device</span>
        {summary(current)}
      </div>
      <div>
        <span className="eyebrow">Selected copy</span>
        {summary(incoming)}
      </div>
      {older && (
        <p className="loss">
          This copy has less XP or fewer transactions. Progress made after it was saved will be
          missing.
        </p>
      )}
    </div>
  )
}
export function RecoveryList({
  select,
  refresh,
}: {
  select: (s: Save) => void
  refresh?: unknown
}) {
  const { index, failed } = useRecovery(refresh)
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const row = (p: Point, title: string) => (
    <button
      key={p.id}
      disabled={busy}
      className="backup-point"
      onClick={async () => {
        wait(true)
        warn('')
        try {
          select(await readPoint(p))
        } catch {
          warn('Could not open this point. Try a different date or a backup file.')
        } finally {
          wait(false)
        }
      }}
    >
      <Clock3 size={17} />
      <span className="grow">
        {title}
        <small>{when(p.at)}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  )
  return (
    <section className="backup-card">
      <h3>On this device</h3>
      <small>
        Preview a copy before restoring. These points can disappear with the app or its data.
      </small>
      {error && (
        <p role="alert" className="loss">
          {error}
        </p>
      )}
      {(failed || recoveryFailed()) && (
        <p role="alert" className="loss">
          Recovery storage unavailable. Keep a separate backup file.
        </p>
      )}
      {index?.before && row(index.before, 'Before last restore')}
      {index?.points.map((p, i) =>
        row(p, i === 0 ? 'Latest local save' : i === 1 ? 'Previous local save' : 'Earlier save'),
      )}
      {index && !index.before && !index.points.length && (
        <small>Your first saved activity creates a recovery point.</small>
      )}
    </section>
  )
}
function canSend(file: File) {
  if (androidApp()) return true
  try {
    return !!navigator.share && !!navigator.canShare?.({ files: [file] })
  } catch {
    return false
  }
}
function ExportPanel() {
  const [encrypt, choose] = useState(true)
  const [pass, password] = useState('')
  const [confirm, repeat] = useState('')
  const [file, prepared] = useState<File>()
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const locked = protectedSave()
  return (
    <section className="backup-card">
      <h3>1. Save a separate copy</h3>
      <p>
        {androidApp()
          ? 'Save the encrypted file to Google Drive, Downloads or another safe location outside this phone.'
          : androidPhone
            ? 'Save the encrypted file somewhere private outside this phone.'
            : 'On iPhone, choose Save to Files → iCloud Drive. If you see Download backup instead, move the file from Downloads to iCloud Drive.'}{' '}
        Keep your last verified copy.
      </p>
      {locked ? (
        <small>This file uses your save passphrase.</small>
      ) : (
        <>
          <label className="toggle">
            <input
              type="checkbox"
              checked={encrypt}
              onChange={(e) => {
                choose(e.target.checked)
                prepared(undefined)
                password('')
                repeat('')
              }}
            />
            Encrypt this backup file
          </label>
          {encrypt ? (
            <>
              <small>
                Use at least 10 characters. Store this passphrase separately. It cannot be reset.
              </small>
              {!file && (
                <>
                  <label>
                    File passphrase
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={pass}
                      onChange={(e) => password(e.target.value)}
                    />
                  </label>
                  <label>
                    Repeat file passphrase
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(e) => repeat(e.target.value)}
                    />
                  </label>
                </>
              )}
            </>
          ) : (
            <small>
              Unencrypted files include private entries and photos. Only save them somewhere
              private.
            </small>
          )}
        </>
      )}
      {!file ? (
        <button
          className="primary"
          disabled={busy || (encrypt && (pass.length < 10 || pass !== confirm))}
          onClick={async () => {
            wait(true)
            warn('')
            try {
              prepared(await prepareBackup(encrypt ? pass : undefined))
              password('')
              repeat('')
            } catch {
              warn('Could not prepare a validated file. Keep your older backups and retry.')
            } finally {
              wait(false)
            }
          }}
        >
          {busy ? 'Preparing…' : 'Prepare backup'}
        </button>
      ) : (
        <>
          <small>
            {file.name} · {Math.ceil(file.size / 1024)} KB
          </small>
          {canSend(file) && (
            <button
              className="primary"
              onClick={async () => {
                try {
                  if (androidApp()) {
                    await androidShareFile(
                      file.name,
                      await file.text(),
                      file.type || 'application/json',
                    )
                  } else {
                    await navigator.share({ files: [file] })
                  }
                } catch (e) {
                  if (!(e instanceof Error && e.name === 'AbortError'))
                    warn(
                      'Sharing unavailable. Download the file and keep it somewhere safe off this phone.',
                    )
                }
              }}
            >
              <Share size={17} />
              {androidApp() ? 'Share backup' : 'Save to Files'}
            </button>
          )}
          <button
            className={canSend(file) ? 'secondary' : 'primary'}
            onClick={() =>
              void saveBackupFile(file).catch(() =>
                warn('Could not save the backup file. Try Share backup or check storage.'),
              )
            }
          >
            <Download size={17} />
            {androidApp() ? 'Save backup file' : 'Download backup'}
          </button>
          <button className="textbtn" onClick={() => prepared(undefined)}>
            Prepare another copy
          </button>
        </>
      )}
      {error && (
        <p className="loss" role="alert">
          {error}
        </p>
      )}
      <small>
        Backups exclude guild membership, active duels and the AI download. Keep your private guild
        invitation separately.
      </small>
    </section>
  )
}
export function FilePanel({
  select,
  rescue = false,
  checked,
}: {
  select: (s: Save) => void
  rescue?: boolean
  checked?: () => void
}) {
  const [encrypted, load] = useState('')
  const [pass, password] = useState('')
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [result, show] = useState<Awaited<ReturnType<typeof verifyCopy>>>()
  const examine = async (text: string, unlock?: string) => {
    wait(true)
    warn('')
    show(undefined)
    try {
      if (!unlock && JSON.parse(text)?.mode) {
        load(text)
        return
      }
      if (rescue) {
        select(await readExport(text, unlock))
        return
      }
      const verified = await verifyCopy(text, unlock)
      show(verified)
      load('')
      password('')
      if (verified.matches) {
        checked?.()
        window.dispatchEvent(new Event('lb-file-checked'))
      }
    } catch {
      warn('Could not verify this file. Check the file and passphrase. Your save is unchanged.')
    } finally {
      wait(false)
    }
  }
  return (
    <section className="backup-card">
      <h3>{rescue ? 'Recover from a file' : '2. Check the saved file'}</h3>
      <small>
        Choose the file from its saved location. This check leaves your progress unchanged.
      </small>
      <label className="file">
        <FileCheck2 size={18} />
        Check backup file
        <input
          disabled={busy}
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            e.target.value = ''
            load('')
            password('')
            show(undefined)
            warn('')
            try {
              await examine(await file.text())
            } catch {
              warn('Could not read that file.')
            }
          }}
        />
      </label>
      {encrypted && (
        <>
          <label>
            Backup passphrase
            <input
              autoComplete="off"
              type="password"
              value={pass}
              onChange={(e) => password(e.target.value)}
            />
          </label>
          <button
            className="secondary"
            disabled={!pass || busy}
            onClick={() => examine(encrypted, pass)}
          >
            Check encrypted file
          </button>
        </>
      )}
      {error && (
        <p className="loss" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="stack" role="status">
          <strong>
            {result.matches
              ? 'Verified against your current save'
              : 'Readable copy · different or older save'}
          </strong>
          {result.at && <small>Created {when(result.at)}</small>}
          <div>{summary(result.save)}</div>
          {!result.matches && (
            <button className="secondary" onClick={() => select(result.save)}>
              Preview restore
            </button>
          )}
        </div>
      )}
    </section>
  )
}
export function BackupCenter({ ui }: { ui: UI }) {
  const [refresh, bump] = useState(0)
  const { index } = useRecovery(refresh)
  const [status, change] = useState('Checking…')
  useEffect(() => {
    void requestRetention()
      .then((s) =>
        change(
          s === 'granted'
            ? 'Persistent storage granted'
            : s === 'unavailable'
              ? 'Storage protection unavailable'
              : 'Browser manages storage',
        ),
      )
      .catch(() => change('Browser manages storage'))
  }, [])
  return (
    <Dialog title="Backup & recovery" close={ui.close}>
      <div className="stack">
        <div className="backup-hero">
          <span className="eyebrow">
            <ShieldCheck size={18} />
            Device save
          </span>
          <h3>{index?.checked ? 'Last file check' : 'Keep a copy off your phone'}</h3>
          {index?.checked && (
            <div className="flex">
              <CheckCircle2 size={17} />
              {when(index.checked)}
            </div>
          )}
          <p>
            {status}. Local recovery points can help undo mistakes. A lost or wiped phone needs a
            cloud save or a separate file.
          </p>
          <small>After a file check, Home reminds you in a week if progress has changed.</small>
        </div>
        <CloudLink ui={ui} />
        <ExportPanel />
        <FilePanel select={(s) => ui.selectRestore(s)} checked={() => bump((x) => x + 1)} />
        <RecoveryList select={(s) => ui.selectRestore(s, true)} refresh={refresh} />
        <button className="secondary" onClick={() => ui.open('settings')}>
          <ArchiveRestore size={18} />
          Settings &amp; restore
        </button>
      </div>
    </Dialog>
  )
}
