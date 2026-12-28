import { androidSaveFile, isAndroidHost } from './android.ts'
import { retain, emptyRecovery, type Point, type Recovery } from './checkpoints.ts'
import { openDB, type DBSchema, type IDBPObjectStore } from 'idb'
import {
  fresh,
  nutritionChoices,
  nutritionSkill,
  nutritionRefund,
  apply,
  totals,
  day,
  shift,
  type Save,
  type Profile,
  type Entry,
  type Commitment,
  type Command,
} from './engine.ts'
import {
  activity,
  keys,
  modes,
  branches,
  rules,
  healthyEating,
  nutritionPractice,
  tiers,
  sharesOfLoss,
} from './rules.ts'
import { validatePlan, workoutDays, type Plan } from './missions.ts'
import { checkTraining, newTraining, slots, type Training, type Workout } from './training/model.ts'
import { newLearning, checkLearning, type Learning } from './knowledge/model.ts'
import { awardTrophies, blank, checkRealm, type Realm } from './realm/model.ts'
import { derive, seal, unseal, type Sealed, type Secret } from './realm/vault.ts'
interface GameDB extends DBSchema {
  vault: { key: string; value: Sealed | string }
  realm: { key: string; value: Realm }
  learning: { key: string; value: Learning }
  training: { key: string; value: Omit<Training, 'history'> }
  workouts: { key: string; value: Workout }
  plans: { key: string; value: Plan }
  player: { key: string; value: Profile }
  ledger: { key: string; value: Entry }
  commitments: { key: string; value: Commitment }
}
const connection =
  typeof indexedDB === 'undefined'
    ? (undefined as unknown as ReturnType<typeof openDB<GameDB>>)
    : openDB<GameDB>('limitbreak', 5, {
        upgrade(db, old) {
          if (old < 5) {
            db.createObjectStore('realm')
            db.createObjectStore('vault')
          }
          if (old < 4) db.createObjectStore('learning')
          if (old < 3) {
            db.createObjectStore('training')
            db.createObjectStore('workouts', { keyPath: 'id' })
          }
          if (old < 2) db.createObjectStore('plans', { keyPath: 'id' })
          if (old < 1) {
            db.createObjectStore('player')
            db.createObjectStore('commitments', { keyPath: 'id' })
            db.createObjectStore('ledger', { keyPath: 'id' })
          }
        },
      })
export const channel =
  typeof window !== 'undefined' && typeof BroadcastChannel === 'function'
    ? new BroadcastChannel('limitbreak')
    : null
let secret: Secret | undefined
export const protectedSave = () => !!secret
const stores = [
  'player',
  'ledger',
  'commitments',
  'plans',
  'training',
  'workouts',
  'learning',
  'realm',
  'vault',
] as const
const announce = () => channel?.postMessage('refresh')
const serialize = (save: Save) => JSON.stringify({ version: 5, save })
export async function readExport(text: string, pass?: string) {
  return (await inspectFile(text, pass)).save
}
export async function unlock(pass: string) {
  const box = (await (await connection).get('vault', 'sealed')) as Sealed
  const next = await derive(pass, box.salt)
  try {
    await unseal(box, next)
    secret = next
    return false
  } catch {
    // Authenticate with an encrypted snapshot if the primary ciphertext is damaged.
    const history = await recoveryList()
    const db = await connection
    const ids = history.points.map((p) => pointKey(p.id))
    if (history.before) ids.push(beforeKey)
    for (const id of ids) {
      const alt = await db.get('vault', id)
      if (!alt || typeof alt === 'string') continue
      try {
        await unseal(alt, next)
      } catch {
        continue
      }
      secret = next
      return true
    }
    throw Error('Unable to unlock.')
  }
}
export async function protect(pass: string) {
  if (pass.length < 10) throw Error('Use at least 10 characters.')
  const current = await transact()
  const key = await derive(pass)
  const box = await seal(serialize(current.save), key)
  const db = await connection
  const history = await recoveryList()
  const oldLink = await db.get('vault', 'cloud')
  const lockedLink = typeof oldLink === 'string' ? await seal(oldLink, key) : undefined
  const copies: Array<[string, Sealed]> = []
  const ids = history.points.map((p) => pointKey(p.id))
  if (history.before) ids.push(beforeKey)
  for (const id of ids) {
    const raw = await db.get('vault', id)
    if (typeof raw === 'string') copies.push([id, await seal(raw, key)])
  }
  const tx = db.transaction([...stores], 'readwrite', { durability: 'strict' })
  if (
    (await tx.objectStore('vault').get('sealed')) ||
    oldLink !== (await tx.objectStore('vault').get('cloud')) ||
    current.marker !== (await tx.objectStore('vault').get('marker'))
  )
    throw Error('Save changed. Try again.')
  for (const name of stores) await tx.objectStore(name).clear()
  if (lockedLink) await tx.objectStore('vault').put(lockedLink, 'cloud')
  for (const [id, copy] of copies) await tx.objectStore('vault').put(copy, id)
  await tx.objectStore('vault').put(
    JSON.stringify({
      ...history,
      points: history.points.map(({ id, at, date }) => ({ id, at, date })),
    }),
    recoveryKey,
  )
  await tx.objectStore('vault').put(box, 'sealed')
  await tx.done
  localStorage.removeItem('lb-focus')
  announce()
}
function firstCharacter(save: Save, command: Command, replace?: Save) {
  return !replace && command.type === 'profile' && !save.profile.created && command.profile.created
}
async function lockedTransaction(
  box: Sealed,
  command: Command,
  replace?: Save,
  erase = false,
  cloud?: CloudAccount,
) {
  if (!secret || secret.salt !== box.salt) throw Error('Locked save')
  const original = replace ? '' : await unseal(box, secret)
  const save: Save = replace ?? JSON.parse(original).save
  const old = save.ledger.length
  const created = firstCharacter(save, command, replace)
  apply(save, command)
  if (replace || command.type !== 'tick' || old !== save.ledger.length)
    awardTrophies(save, new Date())
  const serialized = serialize(save)
  const db = await connection
  if (!replace && command.type === 'tick' && old === save.ledger.length && serialized === original)
    return { save, previousLength: old, created, marker: box.id, box }
  const next = await seal(serialized, secret)
  const linked = cloud ? await seal(JSON.stringify(cloud), secret) : undefined
  const tx = db.transaction('vault', 'readwrite', { durability: 'strict' })
  const prev = (await tx.store.get('sealed')) as Sealed
  if (prev?.id !== box.id) throw Error('Save changed. Reopen and retry.')
  if (replace) await beforeReplace(tx.store, box, erase)
  if (linked) await tx.store.put(linked, 'cloud')
  await tx.store.put(next, 'sealed')
  await tx.done
  if (replace || command.type !== 'tick' || old !== save.ledger.length) announce()
  return { save, previousLength: old, created, marker: next.id, box: next }
}
let queue: Promise<unknown> = Promise.resolve()
export function transact(
  command: Command = { type: 'tick' },
  replace?: Save,
  erase = false,
  cloud?: CloudAccount,
) {
  const run = queue.then(async () => {
    const result = await writeSave(command, replace, erase, cloud)
    if (erase) {
      lastPoint = ''
      pointFailure = false
    } else if (
      result.marker &&
      (result.save.profile.created ||
        result.save.ledger.length ||
        command.type !== 'tick' ||
        replace ||
        result.save.realm.revision ||
        result.save.learning.revision ||
        result.save.training.revision ||
        result.save.plans.length ||
        result.save.commitments.length)
    ) {
      try {
        await checkpoint(result.save, result.marker, result.box)
      } catch {
        pointFailure = true
      }
    }
    return result
  })
  queue = run.catch(() => {})
  return run
}
async function writeSave(command: Command, replace?: Save, erase = false, cloud?: CloudAccount) {
  const db = await connection
  const tx = db.transaction(
    [
      'player',
      'ledger',
      'commitments',
      'plans',
      'training',
      'workouts',
      'learning',
      'realm',
      'vault',
    ],
    'readwrite',
    { durability: 'strict' },
  )
  const vault = tx.objectStore('vault')
  const box = (await vault.get('sealed')) as Sealed | undefined
  if (box) {
    await tx.done
    return lockedTransaction(box, command, replace, erase, cloud)
  }
  let marker = (await vault.get('marker')) as string | undefined
  const player = tx.objectStore('player'),
    ledger = tx.objectStore('ledger'),
    quests = tx.objectStore('commitments')
  const plansStore = tx.objectStore('plans')
  const fitness = tx.objectStore('training'),
    workouts = tx.objectStore('workouts')
  const [profile, entries, commitments, plans, training, history, learning, realm] =
    await Promise.all([
      player.get('local'),
      ledger.getAll(),
      quests.getAll(),
      plansStore.getAll(),
      fitness.get('local'),
      workouts.getAll(),
      tx.objectStore('learning').get('local'),
      tx.objectStore('realm').get('local'),
    ])
  const migrating = !!profile && !profile.separateCaps
  const cursors = new Map(plans.map((x) => [x.id, x.cursor]))
  const revisions = new Map(plans.map((x) => [x.id, x.revision]))
  const realmRevision = realm?.revision
  const revision = training?.revision,
    learningRevision = learning?.revision
  const original = new Map(history.map((x) => [x.id, { v: x.version, external: x.external }]))
  const old = entries.length
  const currentSave: Save = {
    realm: realm ?? blank(),
    learning: learning ?? newLearning(),
    training: training ? { ...training, history } : newTraining(),
    profile: profile ?? fresh().profile,
    commitments,
    plans,
    ledger: entries.sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3))),
  }
  if (!replace) {
    const meta = decodeIndex(await vault.get(recoveryKey))
    const top = meta.points[0]
    if (
      (!profile && (top || meta.before || entries.length || plans.length)) ||
      (top && top.id === marker && top.records && top.records !== recordCounts(currentSave))
    )
      throw Error('Part of your character save is missing. Choose a recovery point.')
  }
  const save = replace ?? currentSave
  const created = firstCharacter(save, command, replace)
  apply(save, command)
  if (replace) await beforeReplace(vault, serialize(publicSave(currentSave)), erase)
  if (cloud) await vault.put(JSON.stringify(cloud), 'cloud')
  if (!realm || replace || command.type !== 'tick' || save.ledger.length !== old)
    awardTrophies(save, new Date())
  if (replace || realmRevision !== save.realm.revision)
    await tx.objectStore('realm').put(save.realm, 'local')
  if (replace) {
    await ledger.clear()
    await quests.clear()
    await plansStore.clear()
    await workouts.clear()
  }
  if (replace || learningRevision !== save.learning.revision)
    await tx.objectStore('learning').put(save.learning, 'local')
  if (replace || save.training.revision !== revision) {
    const { history: sessions, ...state } = save.training
    await fitness.put(state, 'local')
    for (const w of sessions) {
      const prev = original.get(w.id)
      if (replace || !prev || prev.v !== w.version || prev.external !== w.external)
        await workouts.put(w)
      original.delete(w.id)
    }
    if (!replace) for (const id of original.keys()) await workouts.delete(id)
  }
  for (const plan of save.plans)
    if (
      replace ||
      migrating ||
      plan.revision !== revisions.get(plan.id) ||
      plan.cursor !== cursors.get(plan.id)
    )
      await plansStore.put(plan)
  if (!profile || migrating || replace || command.type === 'profile')
    await player.put(save.profile, 'local')
  if (replace || migrating || command.type === 'commit' || command.type === 'reschedule')
    for (const q of save.commitments) await quests.put(q)
  for (const entry of save.ledger.slice(replace ? 0 : old)) await ledger.add(entry)
  const settledBoard = !!realm && realmRevision !== save.realm.revision
  if (
    replace ||
    migrating ||
    command.type !== 'tick' ||
    !marker ||
    old !== save.ledger.length ||
    settledBoard
  ) {
    marker = crypto.randomUUID()
    await vault.put(marker, 'marker')
  }
  await tx.done
  if (replace || command.type !== 'tick' || save.ledger.length !== old || settledBoard)
    channel?.postMessage('refresh')
  return { save, previousLength: old, created, marker, box: undefined }
}
const publicSave = (save: Save) => ({ ...save, realm: { ...save.realm, live: undefined } })
export type CloudAccount = { code: string; head: string; at: number }
export const cloudPayload = (save: Save) => serialize(publicSave(save))
export async function accountState() {
  const tx = (await connection).transaction('vault')
  const stored = await tx.store.get('cloud')
  const locked = (await tx.store.get('sealed')) as Sealed | undefined
  const marker = locked?.id ?? ((await tx.store.get('marker')) as string | undefined)
  if (!stored) return { marker, account: undefined, tag: undefined }
  if (locked && (!secret || secret.salt !== locked.salt)) throw Error('Unlock your save first.')
  const account: CloudAccount = JSON.parse(
    typeof stored === 'string' ? stored : await unseal(stored, secret!),
  )
  return { marker, account, tag: typeof stored === 'string' ? stored : stored.id }
}
// Compare the link as well as the local save when two tabs share this device.
export async function changeAccount(tag: string | undefined, next?: CloudAccount) {
  const json = JSON.stringify(next)
  const value = next && secret ? await seal(json, secret) : json
  const tx = (await connection).transaction('vault', 'readwrite', { durability: 'strict' })
  const prev = await tx.store.get('cloud')
  const box = (await tx.store.get('sealed')) as Sealed | undefined
  if ((typeof prev === 'string' ? prev : prev?.id) !== tag || box?.salt !== secret?.salt)
    throw Error('Account changed. Reopen Cloud saves.')
  if (next) await tx.store.put(value, 'cloud')
  else await tx.store.delete('cloud')
  await tx.done
  announce()
  window.dispatchEvent(new Event('lb-cloud'))
}
const recoveryKey = 'recovery-v1'
const beforeKey = 'checkpoint:restore'
const pointKey = (id: string) => 'checkpoint:' + id
function decodeIndex(value: Sealed | string | undefined): Recovery {
  if (typeof value !== 'string') return emptyRecovery()
  const parsed = JSON.parse(value)
  if (!Array.isArray(parsed.points)) throw Error('Cannot read local recovery list.')
  return parsed
}
export async function recoveryList() {
  const db = await connection
  return decodeIndex(await db.get('vault', recoveryKey))
}
function recordCounts(s: Save) {
  return [
    s.profile.created,
    s.ledger.length,
    s.commitments.length,
    s.plans.length,
    s.training.history.length,
    s.training.revision,
    s.learning.revision,
    s.realm.revision,
  ].join('/')
}
function stamp(id: string): Point {
  return { id, at: Date.now(), date: day(new Date()) }
}
type VaultStore = Pick<
  IDBPObjectStore<GameDB, Array<(typeof stores)[number]>, 'vault', 'readwrite'>,
  'get' | 'put' | 'delete'
>
async function beforeReplace(store: VaultStore, previous: string | Sealed, erase: boolean) {
  await store.delete('cloud')
  const index = decodeIndex(await store.get(recoveryKey))
  if (erase) {
    for (const p of index.points) await store.delete(pointKey(p.id))
    await store.delete(beforeKey)
    await store.delete(recoveryKey)
    return
  }
  const p = stamp(crypto.randomUUID())
  await store.put(previous, beforeKey)
  await store.put(JSON.stringify({ points: index.points, before: p }), recoveryKey)
}
export async function readPoint(point: Point) {
  const db = await connection
  const tx = db.transaction('vault')
  const index = decodeIndex(await tx.store.get(recoveryKey))
  const content = await tx.store.get(index.before?.id === point.id ? beforeKey : pointKey(point.id))
  if (!content) throw Error('This point changed. Reopen recovery.')
  if (typeof content === 'string') return parseBackup(content)
  if (!secret) throw Error('Unlock this save first.')
  return parseBackup(await unseal(content, secret))
}
let lastPoint = ''
let pointFailure = false
export const recoveryFailed = () => pointFailure
// Snapshot errors must never roll back an already saved workout or other activity.
async function checkpoint(save: Save, marker: string, box?: Sealed) {
  if (lastPoint === marker && !pointFailure) return
  const db = await connection
  const tx = db.transaction('vault', 'readwrite')
  const done = tx.done
  void done.catch(() => {})
  try {
    const activeBox = (await tx.store.get('sealed')) as Sealed | undefined
    const current = activeBox?.id ?? (await tx.store.get('marker'))
    if (current !== marker || !!activeBox !== !!box) return
    const index = decodeIndex(await tx.store.get(recoveryKey))
    if (index.points[0]?.id !== marker || !(await tx.store.getKey(pointKey(marker)))) {
      const keep = retain(
        index.points,
        box ? stamp(marker) : { ...stamp(marker), records: recordCounts(save) },
      )
      for (const p of index.points)
        if (!keep.some((x) => x.id === p.id)) await tx.store.delete(pointKey(p.id))
      await tx.store.put(box ?? serialize(publicSave(save)), pointKey(marker))
      await tx.store.put(JSON.stringify({ ...index, points: keep }), recoveryKey)
    }
    await done
    lastPoint = marker
    pointFailure = false
  } catch (e) {
    try {
      tx.abort()
    } catch {}
    throw e
  }
}
export async function requestRetention() {
  if (!navigator.storage?.persisted) return 'unavailable'
  if (await navigator.storage.persisted()) return 'granted'
  return (await navigator.storage.persist?.()) ? 'granted' : 'best effort'
}
async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}
export async function prepareBackup(pass?: string) {
  const { save, marker } = await transact()
  // The export carries no guild keys. Validate a full round trip before offering the file.
  const content = { version: 5, save: publicSave(save), savedAt: Date.now(), marker }
  const data = JSON.stringify(content)
  parseBackup(data)
  const payload = JSON.stringify({ ...content, checksum: await digest(data) })
  const key = secret ?? (pass ? await derive(pass) : undefined)
  const text = key ? JSON.stringify(await seal(payload, key)) : payload
  const filename = 'LIMITBREAK-' + new Date().toISOString().replaceAll(':', '-') + '.json'
  return new File([text], filename, { type: 'application/json' })
}
export function downloadFile(file: File) {
  if (isAndroidHost()) {
    void saveBackupFile(file).catch(() => {})
    return
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export async function saveBackupFile(file: File) {
  if (isAndroidHost()) {
    await androidSaveFile(file.name, await file.text(), file.type || 'application/json')
    return
  }
  downloadFile(file)
}
export async function backup() {
  await saveBackupFile(await prepareBackup())
}
export async function inspectFile(text: string, pass?: string) {
  const box = JSON.parse(text)
  const plain = box.mode ? await unseal(box, await derive(pass ?? '', box.salt)) : text
  const { checksum, ...payload } = JSON.parse(plain)
  if (checksum !== undefined || payload.marker !== undefined || payload.savedAt !== undefined) {
    if (typeof checksum !== 'string' || (await digest(JSON.stringify(payload))) !== checksum)
      throw Error('Backup checksum mismatch.')
  }
  return {
    save: parseBackup(plain),
    marker: payload.marker as string | undefined,
    at: payload.savedAt as number | undefined,
  }
}
export async function verifyCopy(text: string, pass?: string) {
  const result = await inspectFile(text, pass)
  const db = await connection
  const { save, marker } = await transact()
  const matches =
    result.marker === marker && serialize(publicSave(save)) === serialize(publicSave(result.save))
  if (matches) {
    const tx = db.transaction('vault', 'readwrite')
    const index = decodeIndex(await tx.store.get(recoveryKey))
    const box = (await tx.store.get('sealed')) as Sealed | undefined
    if ((box?.id ?? (await tx.store.get('marker'))) !== marker)
      throw Error('Your progress changed. Try a newer copy.')
    await tx.store.put(
      JSON.stringify({ ...index, checked: Date.now(), checkedMarker: marker }),
      recoveryKey,
    )
    await tx.done
  }
  return { ...result, matches }
}

export function parseBackup(text: string): Save {
  const { version, save }: { version: number; save: Save } = JSON.parse(text)
  function check(ok: unknown) {
    if (!ok) throw Error('Invalid backup')
  }
  const validDate = (v: string) =>
    typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && shift(v, 0) === v
  const natural = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1000000
  check([1, 2, 3, 4, 5].includes(version) && save)
  if (version < 5) save.realm = blank()
  if (version < 4) save.learning = newLearning()
  if (version < 3) save.training = newTraining()
  checkTraining(save.training)
  if (version === 1) save.plans = []
  check(
    Array.isArray(save.plans) && new Set(save.plans.map((p) => p.id)).size === save.plans.length,
  )
  for (const plan of save.plans) validatePlan(plan)
  const p = save.profile
  check(p.separateCaps === undefined || p.separateCaps === true)
  for (const k of Object.keys(fresh().profile) as (keyof Profile)[])
    if (k !== 'separateCaps') check(typeof p[k] === typeof fresh().profile[k])
  check(
    p.name.trim() &&
      p.name.length <= 32 &&
      /^([0-3]|data:image\/jpeg;base64,[a-zA-Z0-9+/=]+)$/.test(p.avatar),
  )
  check(
    Array.isArray(p.enabled) &&
      Array.isArray(p.goals) &&
      Array.isArray(p.rests) &&
      Array.isArray(save.commitments) &&
      Array.isArray(save.ledger),
  )
  check(
    ['Metric', 'Imperial'].includes(p.units) &&
      p.enabled.length &&
      new Set(p.enabled).size === p.enabled.length &&
      p.enabled.every((b) => keys.includes(b)) &&
      p.goals.every((g) => typeof g === 'string'),
  )
  check(modes.includes(p.mode) && natural(p.grace) && natural(p.dayCap) && natural(p.weekCap))
  check(p.rests.every((r) => validDate(r.from) && validDate(r.to) && r.from <= r.to))
  const ids = new Map<string, string>()
  for (const q of save.commitments) {
    check(
      typeof q.id === 'string' &&
        !ids.has(q.id) &&
        validDate(q.due) &&
        ['daily', 'weekly'].includes(q.period),
    )
    check(
      typeof q.excused === 'boolean' &&
        typeof q.required === 'boolean' &&
        (activity(q.item).eligible || !q.required),
    )
    check(q.tier === undefined || tiers.includes(q.tier))
    check([q.loss, q.grace, q.dayCap, q.weekCap].every(natural))
    ids.set(q.id, q.item)
  }
  const sources = new Map<string, Entry>(),
    awards = new Map<string, Entry>()
  for (const [i, e] of save.ledger.entries()) {
    check(
      e.id === 'tx-' + (i + 1) &&
        (e.planId
          ? e.item === 'plan' &&
            keys.includes(e.branch) &&
            typeof e.label === 'string' &&
            save.plans.some((p) => p.id === e.planId && p.runs.some((r) => r.key === e.runKey))
          : e.item === 'nutrition'
            ? e.branch === 'physical'
            : e.branch === activity(e.item).branch) &&
        validDate(e.day) &&
        Number.isFinite(new Date(e.at).getTime()),
    )
    check(!e.quest || ids.get(e.quest) === e.item)
    check(
      ['award', 'penalty', 'nutrition', 'undo', 'rest', 'miss', 'credit', 'spend'].includes(
        e.kind,
      ) &&
        typeof e.source === 'string' &&
        !sources.has(e.source),
    )
    check(
      [e.xp, e.coins, e.axp, ...Object.values(e.skills)].every(
        (x) => natural(Math.abs(x)) && typeof x === 'number',
      ),
    )
    check(
      Object.keys(e.skills).every((x) => branches[e.branch].includes(x)) &&
        typeof e.skills === 'object' &&
        !Array.isArray(e.skills),
    )
    check(
      e.penaltyPeriod === undefined ||
        (e.kind === 'penalty' && ['daily', 'weekly'].includes(e.penaltyPeriod)),
    )
    if (e.tier !== undefined) {
      check(
        tiers.includes(e.tier) &&
          e.kind === 'penalty' &&
          validDate(e.due!) &&
          natural(e.missNumber!) &&
          e.missNumber! > 0,
      )
      const split = sharesOfLoss(-e.xp)
      check(
        -e.axp <= split.attribute &&
          Object.values(e.skills).reduce((sum, x) => sum - x, 0) <= split.skill,
      )
    }
    if (e.item === 'nutrition') {
      check(
        (e.curve === 4 || e.curve === 5) &&
          e.branch === 'physical' &&
          !e.coins &&
          Object.keys(e.skills).every((k) => k === nutritionSkill) &&
          !e.quest &&
          !e.planId &&
          !e.subject &&
          !e.personal &&
          !e.learning &&
          e.baseXP === undefined &&
          nutritionChoices.includes(e.nutrition!) &&
          e.label === 'Nutrition check-in · ' + e.nutrition,
      )
      if (e.kind === 'nutrition') {
        check(
          e.axp <= 0 &&
            (e.skills[nutritionSkill] ?? 0) <= 0 &&
            !e.ref &&
            e.source === 'nutrition/' + e.day &&
            e.xp <= 0 &&
            e.xp >= -rules.nutritionLoss,
        )
      } else {
        const orig = save.ledger[Number(e.ref?.slice(3)) - 1]
        check(
          e.kind === 'undo' &&
            orig?.kind === 'nutrition' &&
            sources.get(orig.source) === orig &&
            orig.id === e.ref &&
            orig.nutrition === e.nutrition &&
            e.source === 'undo/' + orig.id,
        )
        const refund = nutritionRefund(save.ledger, orig, i)
        check(
          e.xp === refund.character &&
            e.axp === refund.physical &&
            (e.skills[nutritionSkill] ?? 0) === refund.skill,
        )
        sources.delete(orig.source)
      }
      sources.set(e.source, e)
      continue
    }
    check(e.kind !== 'nutrition' && e.nutrition === undefined)
    const independent = e.curve === 3 || e.curve === 4 || e.curve === 5
    check(e.curve === undefined || e.curve === 2 || independent)
    if (e.curve !== undefined && e.kind === 'award') {
      check(
        natural(e.baseXP!) &&
          e.baseXP! >= e.xp &&
          natural(e.earnRate!) &&
          e.earnRate! > 0 &&
          e.earnRate! <= 100,
      )
    }
    if (e.kind === 'credit' || e.kind === 'spend') {
      check(e.item === 'coins')
      sources.set(e.source, e)
      continue
    }
    check(e.item !== 'coins')
    if (e.item === healthyEating.id) {
      check(
        (e.kind === 'award' || e.kind === 'undo') &&
          (e.curve === 4 || e.curve === 5) &&
          !e.coins &&
          !e.quest &&
          !e.subject &&
          !e.personal &&
          !e.learning &&
          !e.planId,
      )
      if (e.kind === 'award')
        check(e.baseXP === healthyEating.xp && !sources.has(e.day + '/' + nutritionPractice))
    }
    if (e.item === nutritionPractice && e.kind === 'award')
      check(!sources.has(e.day + '/' + healthyEating.id))
    if (e.kind === 'award') {
      check(
        (e.planId ? e.xp >= 0 : e.xp > 0) &&
          (independent
            ? e.axp >= 0 &&
              (e.planId || e.subject
                ? Object.keys(e.skills).length === 1
                : Object.keys(e.skills).join('/') === activity(e.item).skills.join('/'))
            : e.axp === e.xp) &&
          e.coins >= 0 &&
          !e.ref &&
          e.source ===
            (e.planId
              ? 'plan/' + e.planId + '/' + e.runKey
              : (e.item === 'book' && /^book\/[a-zA-Z0-9_-]{1,80}$/.test(e.source)) ||
                  ((e.item === 'read' || e.item === 'study') &&
                    e.learning &&
                    e.source.startsWith('learning/'))
                ? e.source
                : e.item === 'workout' && /^session\/[a-zA-Z0-9_-]{1,100}$/.test(e.source)
                  ? e.source
                  : e.day + '/' + e.item) &&
          (independent || Object.values(e.skills).reduce((sum, n) => sum + n, 0) === e.xp),
      )
      awards.set(e.id, e)
    } else if (e.kind === 'undo') {
      const orig = awards.get(e.ref || '')
      check(
        orig &&
          orig.item === e.item &&
          orig.coins === -e.coins &&
          e.xp <= 0 &&
          e.xp >= -orig.xp &&
          (!independent ||
            (e.axp <= 0 &&
              e.axp >= -orig.axp &&
              Object.keys(e.skills).length === Object.keys(orig.skills).length &&
              Object.entries(e.skills).every(([k, v]) => v <= 0 && v >= -orig.skills[k]))) &&
          e.source === 'undo/' + orig.id,
      )
      if (orig) {
        awards.delete(orig.id)
        sources.delete(orig.source)
      }
    } else
      check(
        e.xp <= 0 &&
          e.coins === 0 &&
          (!independent ||
            (e.axp >= e.xp &&
              e.axp <= 0 &&
              Object.values(e.skills).every((v) => v <= 0 && v >= e.xp))) &&
          !e.ref &&
          (e.quest || e.planId) &&
          e.source === 'deadline/' + (e.planId ? 'plan/' + e.planId + '/' + e.runKey : e.quest),
      )
    sources.set(e.source, e)
  }
  check(save.plans.filter((p) => p.weeklyTraining && p.status !== 'Archived').length <= 1)
  for (const p of save.plans)
    for (const r of p.runs) {
      if (p.weeklyTraining) {
        check(!r.tx && !r.base && r.due === shift(r.key, 6) && p.terms.grace >= 24)
        if (r.result === 'Completed' || r.result === 'Open') {
          const dates = workoutDays([...awards.values()], r)
          check(
            dates.join() === r.checks.join() && (dates.length === 3) === (r.result === 'Completed'),
          )
        }
        continue
      }
      const tx = awards.get(r.tx ?? '')
      check(r.result === 'Completed' ? tx && tx.planId === p.id && tx.runKey === r.key : !r.tx)
      if (r.base) check(awards.has(r.base))
    }
  delete save.realm.live
  checkRealm(save)
  checkLearning(save.learning, awards)
  const sessionTx = new Set(save.training.history.filter((w) => w.tx).map((w) => w.tx))
  for (const tx of awards.values())
    if (tx.source.startsWith('session/')) check(sessionTx.has(tx.id))
  for (const w of save.training.history) {
    if (w.origin === 'Imported') {
      check(!w.tx)
      continue
    }
    const tx = awards.get(w.tx)
    check(
      tx &&
        tx.item === 'workout' &&
        tx.day === w.date &&
        (tx.source === w.date + '/workout' ||
          tx.source === 'session/' + w.id ||
          tx.source.startsWith('session/hk-') ||
          tx.source.startsWith('session/hc-')),
    )
  }
  for (const prog of save.training.programs)
    if (prog.quest) {
      const p = save.plans.find((p) => p.id === prog.quest)
      check(
        p &&
          p.branch === 'physical' &&
          !p.required &&
          p.runs.length === 1 &&
          slots(prog).every(
            (x) =>
              p.tasks.some((t) => t.id === x.key) &&
              p.runs[0].checks.includes(x.key) ===
                save.training.history.some((w) => w.slot === x.key),
          ),
      )
    }
  const t = totals(save.ledger, true)
  check([t.xp, t.coins, ...Object.values(t.attrs), ...Object.values(t.skills)].every((v) => v >= 0))
  return save
}
