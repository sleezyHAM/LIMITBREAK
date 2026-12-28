import { useState } from 'react'
import { HeartPulse, ImagePlus, ShieldCheck } from 'lucide-react'
import { Dialog, type UI } from '../ui.tsx'
import { unitOf, checkLog, type CheckIn } from './model.ts'
import {
  healthProvider,
  scopes,
  duplicate,
  reviewHealth,
  type HealthBatch,
  type Scope,
} from './health.ts'
import { dispatch, NumberField } from './tracker.tsx'
import { day } from '../engine.ts'
import type { HealthDay } from './model.ts'
const summary = (x: HealthDay) =>
  [
    x.steps !== undefined && x.steps + ' steps',
    x.distanceMeters !== undefined && Math.round(x.distanceMeters) + ' m',
    x.sleepMinutes !== undefined && Math.round(x.sleepMinutes) + ' min asleep',
  ]
    .filter(Boolean)
    .join(' · ')

async function localPhoto(file: File) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1024 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(scale * img.width))
  canvas.height = Math.max(1, Math.round(scale * img.height))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  for (const quality of [0.8, 0.65, 0.5]) {
    const out = canvas.toDataURL('image/jpeg', quality)
    if (out.length < 1_500_000) return out
  }
  return canvas.toDataURL('image/jpeg', 0.4)
}
export function Recovery(ui: UI) {
  const t = ui.save.training
  function read(date: string): CheckIn {
    return (
      t.logs.find((x) => x.date === date) ?? {
        date,
        unit: unitOf(ui.p),
        mass: 0,
        waist: 0,
        sleep: 0,
        water: 0,
        recovery: '',
        rehab: '',
        photo: '',
      }
    )
  }
  const [log, set] = useState(() => read(ui.today)),
    [busy, working] = useState(false),
    [error, warn] = useState('')
  function patch(changes: Partial<CheckIn>) {
    set((prev) => ({ ...prev, ...changes }))
  }
  async function upload(file?: File) {
    if (!file) return
    working(true)
    warn('')
    try {
      patch({ photo: await localPhoto(file) })
    } catch {
      warn('Could not read the image. Try a JPEG or PNG.')
    } finally {
      working(false)
    }
  }
  async function save() {
    try {
      const clamped = log.date > ui.today ? { ...log, date: ui.today } : log
      checkLog(clamped)
      if (await dispatch(ui, { op: 'checkin', value: clamped })) {
        if (clamped !== log) set(clamped)
        warn('')
      }
    } catch (e) {
      warn((e as Error).message)
    }
  }
  return (
    <div className="split training-split">
      <section className="panel stack">
        <h2>
          <HeartPulse size={21} />
          Recovery log
        </h2>
        <p>
          Optional private notes. Measurements and health outcomes never affect XP. One entry per
          date.
        </p>
        <label>
          Date
          <input
            type="date"
            value={log.date}
            max={ui.today}
            disabled={busy}
            onChange={(e) => set(read(e.target.value))}
          />
        </label>
        <div className="dates">
          <label>
            Weight ({log.unit})
            <NumberField
              label="Body weight"
              decimal
              value={log.mass}
              change={(mass) => patch({ mass })}
            />
          </label>
          <label>
            Waist ({log.unit === 'kg' ? 'cm' : 'in'})
            <NumberField
              label="Waist"
              decimal
              value={log.waist}
              change={(waist) => patch({ waist })}
            />
          </label>
          <label>
            Sleep (hours)
            <NumberField
              label="Sleep hours"
              decimal
              value={log.sleep}
              change={(sleep) => patch({ sleep })}
            />
          </label>
          <label>
            Water (mL)
            <NumberField
              label="Water intake"
              value={log.water}
              change={(water) => patch({ water })}
            />
          </label>
        </div>
        <label>
          Recovery notes
          <textarea
            maxLength={2000}
            value={log.recovery}
            onChange={(e) => patch({ recovery: e.target.value })}
          />
        </label>
        <label>
          Rehabilitation activity
          <textarea
            maxLength={2000}
            value={log.rehab}
            onChange={(e) => patch({ rehab: e.target.value })}
          />
        </label>
        <div className="note">
          Photos and notes stay in this browser and are included in unencrypted backups. They are
          never sent to Quest Builder.
        </div>
        {log.photo ? (
          <>
            <img className="training-photo" src={log.photo} alt="Private progress" />
            <button className="secondary" onClick={() => patch({ photo: '' })}>
              Remove photo
            </button>
          </>
        ) : (
          <label className="file">
            <ImagePlus size={18} />
            Add progress photo
            <input
              type="file"
              disabled={busy}
              accept="image/*"
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="loss">
            {error}
          </p>
        )}
        <button
          className="primary"
          disabled={
            busy ||
            !log.date ||
            !(
              log.photo ||
              log.recovery.trim() ||
              log.rehab.trim() ||
              log.mass ||
              log.waist ||
              log.sleep ||
              log.water
            )
          }
          onClick={save}
        >
          Save check-in
        </button>
        {t.logs.some((x) => x.date === log.date) && (
          <button
            className="danger"
            onClick={async () => {
              if (
                confirm('Delete this entire entry and photo?') &&
                (await dispatch(ui, { op: 'clearLog', date: log.date }))
              )
                set({
                  ...log,
                  mass: 0,
                  waist: 0,
                  sleep: 0,
                  water: 0,
                  recovery: '',
                  rehab: '',
                  photo: '',
                })
            }}
          >
            Delete check-in
          </button>
        )}
      </section>
      <section className="panel stack">
        <h2>Previous check-ins</h2>
        {t.logs
          .slice()
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((x) => (
            <button
              className="history-entry"
              key={x.date}
              onClick={() => {
                set(x)
                window.scrollTo(0, 0)
              }}
            >
              <span>
                {x.date}
                <small>
                  {[
                    x.mass && x.mass + ' ' + x.unit,
                    x.sleep && x.sleep + ' h sleep',
                    x.water && x.water + ' mL',
                    x.photo && 'Photo',
                    x.rehab && 'Rehab',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
            </button>
          ))}
        {!t.logs.length && <p>Save a check-in to revisit it here.</p>}
      </section>
    </div>
  )
}
export function Health({ ui, close }: { ui: UI; close: () => void }) {
  const t = ui.save.training
  const [selected, choose] = useState<Scope[]>([]),
    [preview, set] = useState<HealthBatch>(),
    [busy, working] = useState(false),
    [error, warn] = useState('')
  const [skip, exclude] = useState<string[]>([])
  const bridge = window.limitbreakHealth
  const provider = healthProvider()
  const labels = {
    workouts: 'Workouts',
    steps: 'Steps',
    distance: 'Walking and running distance',
    sleep: 'Sleep',
  }
  async function request() {
    working(true)
    warn('')
    exclude([])
    try {
      set(await reviewHealth(bridge, selected, true))
    } catch {
      warn(
        provider === 'Health Connect'
          ? 'Health Connect data could not be read. Check your Android permissions and Health Connect availability.'
          : 'Health data could not be read. Check your iOS permissions and device availability.',
      )
    } finally {
      working(false)
    }
  }
  const fresh = preview?.workouts.filter((x) => !duplicate(t, x)) ?? []
  const accepted = preview?.workouts.filter((x) => !skip.includes(x.uuid)) ?? []
  const saved = t.history.some((w) => w.external) || t.health.length || t.ignored.length
  return (
    <Dialog title={provider} close={close}>
      <div className="stack">
        <span className="eyebrow">
          <ShieldCheck size={17} />
          Read only
        </span>
        <p>
          Optional imports cover workouts, step counts, walking and running distance, and sleep. No
          XP is awarded for steps, sleep or distance.
        </p>
        {!bridge ? (
          <div className="note">
            {provider} is unavailable in the web app. A dedicated native mobile app is required. You
            can still log training and recovery manually.
          </div>
        ) : !preview ? (
          <>
            <p>
              Select what to read for the past 30 days. You’ll review the results before saving.
            </p>
            {scopes.map((scope) => (
              <label className="toggle" key={scope}>
                <input
                  type="checkbox"
                  checked={selected.includes(scope)}
                  onChange={(e) =>
                    choose(
                      e.target.checked ? [...selected, scope] : selected.filter((x) => x !== scope),
                    )
                  }
                />
                {labels[scope]}
              </label>
            ))}
            <button className="primary" disabled={busy || !selected.length} onClick={request}>
              Request read access & preview
            </button>
          </>
        ) : (
          <>
            <p>
              {fresh.length} new {fresh.length === 1 ? 'workout' : 'workouts'} ·{' '}
              {preview.workouts.length - fresh.length} already matched · {preview.days.length} daily
              summaries.
            </p>
            {fresh.length > 0 && <p>Uncheck workouts already logged at another time.</p>}
            {fresh.map((x) => (
              <label key={x.uuid} className="toggle">
                <input
                  type="checkbox"
                  checked={!skip.includes(x.uuid)}
                  onChange={(e) =>
                    exclude(
                      e.target.checked ? skip.filter((id) => id !== x.uuid) : [...skip, x.uuid],
                    )
                  }
                />
                {day(new Date(x.started))} ·{' '}
                {new Date(x.started).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                · {Math.round(x.seconds / 60)} min
              </label>
            ))}
            {preview.days.length > 0 && (
              <details>
                <summary>Review daily summaries</summary>
                {preview.days.map((x) => (
                  <p key={x.date}>
                    {x.date} · {summary(x)}
                  </p>
                ))}
              </details>
            )}
            {!preview.days.length && !preview.workouts.length && (
              <p>No readable entries in this period. You can check access in Health.</p>
            )}
            <small>
              Accepted workouts earn 15 base character XP and 60 base Physical XP each. Overlapping
              sessions and existing awards are checked again before saving. Imported data is
              included in local backups.
            </small>
            {fresh.length - skip.length + preview.days.length > 0 && (
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  working(true)
                  if (
                    await dispatch(ui, { op: 'import', value: { ...preview, workouts: accepted } })
                  )
                    close()
                  else warn('Import failed. Review the data and try again.')
                  working(false)
                }}
              >
                Confirm import
              </button>
            )}
            <button className="secondary" onClick={() => set(undefined)}>
              Cancel preview
            </button>
          </>
        )}
        {error && (
          <p className="loss" role="alert">
            {error}
          </p>
        )}
        {t.health
          .slice()
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((x) => (
            <p key={x.date}>
              {x.date} · {summary(x)}
            </p>
          ))}
        {!!saved && (
          <button
            className="danger"
            onClick={async () => {
              if (
                confirm(
                  'Remove imported summaries and workouts, reverse their awards, and clear local matches? Manual sessions are kept. ' +
                    provider +
                    ' is unchanged.',
                ) &&
                (await dispatch(ui, { op: 'forgetHealth' }))
              )
                close()
            }}
          >
            Remove imported data
          </button>
        )}
      </div>
    </Dialog>
  )
}
