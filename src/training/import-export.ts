import type { FoodEntry } from '../food.ts'
import { day } from '../engine.ts'
import { validDay } from '../missions.ts'
import {
  groups,
  library,
  type Block,
  type Exercise,
  type SetKind,
  type SetLine,
} from './library.ts'
import {
  convert,
  convertDistance,
  movement,
  round,
  type Training,
  type Unit,
  type Workout,
} from './model.ts'

const FORMULA_LEAD = /^[=+\-@\t\r]/

const csvEscape = (v: unknown): string => {
  const raw = v === undefined || v === null ? '' : String(v)
  // Prevent spreadsheet formula injection in text fields while keeping negative numbers intact.
  const s =
    typeof v === 'string' && FORMULA_LEAD.test(raw) && !/^-?\d+(\.\d+)?$/.test(raw)
      ? "'" + raw
      : raw
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

const csvLine = (cells: unknown[]) => cells.map(csvEscape).join(',')

export function workoutsToCsv(t: Training, unit: Unit): string {
  const rows: string[] = [
    csvLine([
      'Date',
      'Workout Name',
      'Origin',
      'Duration (s)',
      'Exercise Name',
      'Muscle Group',
      'Superset',
      'Set Order',
      'Set Type',
      `Weight (${unit})`,
      'Reps',
      `Distance (${unit === 'kg' ? 'km' : 'mi'})`,
      'Seconds',
      'Rest (s)',
      'RPE',
      'Workout Notes',
    ]),
  ]
  const ordered = t.history.slice().sort((a, b) => a.ended - b.ended)
  for (const w of ordered) {
    if (!w.blocks.length) {
      rows.push(
        csvLine([
          w.date,
          w.name,
          w.origin,
          w.duration,
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          w.notes,
        ]),
      )
      continue
    }
    for (const b of w.blocks) {
      let ex: Exercise | undefined
      try {
        ex = movement(t, b.exercise)
      } catch {
        ex = undefined
      }
      b.sets.forEach((s, idx) => {
        rows.push(
          csvLine([
            w.date,
            w.name,
            w.origin,
            w.duration,
            ex?.name ?? b.exercise,
            ex?.group ?? '',
            b.superset ?? '',
            idx + 1,
            s.kind ?? 'working',
            s.weight > 0 ? round(convert(s.weight, w.unit, unit)) : '',
            s.reps > 0 ? s.reps : '',
            s.distance && s.distance > 0 ? round(convertDistance(s.distance, w.unit, unit)) : '',
            s.seconds > 0 ? s.seconds : '',
            s.rest,
            s.rpe ?? '',
            w.notes,
          ]),
        )
      })
    }
  }
  return rows.join('\n')
}

export function recoveryToCsv(t: Training): string {
  const byDate = new Map<
    string,
    {
      mass?: number
      unit?: string
      waist?: number
      sleep?: number
      water?: number
      recovery?: string
      rehab?: string
      steps?: number
      distanceMeters?: number
      healthSleepMinutes?: number
    }
  >()
  for (const l of t.logs) {
    byDate.set(l.date, {
      mass: l.mass || undefined,
      unit: l.unit,
      waist: l.waist || undefined,
      sleep: l.sleep || undefined,
      water: l.water || undefined,
      recovery: l.recovery,
      rehab: l.rehab,
    })
  }
  for (const h of t.health) {
    const cur = byDate.get(h.date) ?? {}
    cur.steps = h.steps
    cur.distanceMeters = h.distanceMeters
    cur.healthSleepMinutes = h.sleepMinutes
    byDate.set(h.date, cur)
  }
  const rows: string[] = [
    csvLine([
      'Date',
      'Weight',
      'Unit',
      'Waist',
      'Sleep (h)',
      'Water',
      'Health Steps',
      'Health Distance (m)',
      'Health Sleep (min)',
      'Recovery Notes',
      'Rehab Notes',
    ]),
  ]
  for (const d of [...byDate.keys()].sort()) {
    const r = byDate.get(d)!
    rows.push(
      csvLine([
        d,
        r.mass ?? '',
        r.unit ?? '',
        r.waist ?? '',
        r.sleep ?? '',
        r.water ?? '',
        r.steps ?? '',
        r.distanceMeters ?? '',
        r.healthSleepMinutes ?? '',
        r.recovery ?? '',
        r.rehab ?? '',
      ]),
    )
  }
  return rows.join('\n')
}

export function foodToCsv(foods: FoodEntry[]): string {
  const rows: string[] = [
    csvLine([
      'Date',
      'Time',
      'Meal',
      'Kind',
      'Name',
      'Servings',
      'Portion',
      'Calories (kcal)',
      'Protein (g)',
      'Carbs (g)',
      'Fat (g)',
      'Notes',
    ]),
  ]
  const ordered = foods.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  for (const f of ordered) {
    rows.push(
      csvLine([
        f.date,
        f.time,
        f.meal,
        f.kind,
        f.name,
        f.servings,
        f.portion,
        f.kcal ?? '',
        f.protein ?? '',
        f.carbs ?? '',
        f.fat ?? '',
        f.notes,
      ]),
    )
  }
  return rows.join('\n')
}

function detectDelimiter(headerLine: string): string {
  let commas = 0
  let semis = 0
  let tabs = 0
  let inQuotes = false
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i]
    if (ch === '"') inQuotes = !inQuotes
    else if (!inQuotes) {
      if (ch === ',') commas++
      else if (ch === ';') semis++
      else if (ch === '\t') tabs++
    }
  }
  if (semis > commas && semis >= tabs) return ';'
  if (tabs > commas && tabs > semis) return '\t'
  return ','
}

function parseLocaleNumber(raw: string): number {
  const trimmed = raw.trim().replace(/\s+/g, '')
  if (!trimmed) return NaN
  // Handle European decimals like "82,5" vs thousands separators like "1,250.5" or "1.250,5".
  if (trimmed.includes(',') && trimmed.includes('.')) {
    const normalized =
      trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')
        ? trimmed.replaceAll('.', '').replace(',', '.')
        : trimmed.replaceAll(',', '')
    return Number(normalized)
  }
  if (trimmed.includes(',')) {
    const parts = trimmed.split(',')
    if (parts.length === 2 && parts[1].length <= 3) {
      return Number(parts[0] + '.' + parts[1])
    }
    return Number(trimmed.replaceAll(',', ''))
  }
  return Number(trimmed)
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const firstBreak = clean.search(/[\r\n]/)
  const firstLine = firstBreak === -1 ? clean : clean.slice(0, firstBreak)
  const delim = detectDelimiter(firstLine)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delim) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++
      row.push(cell)
      if (row.some((c) => c.trim().length > 0)) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    if (row.some((c) => c.trim().length > 0)) rows.push(row)
  }
  return rows
}

function parseClockSeconds(raw: string): number {
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) return 0
  const plain = parseLocaleNumber(trimmed)
  if (Number.isFinite(plain) && plain >= 0) return Math.round(plain)
  // Handle Strong / Hevy human durations like "1h 12m 30s" or "45m".
  const hms = trimmed.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s(?:ec)?)?$/)
  if (hms && (hms[1] || hms[2] || hms[3])) {
    return Number(hms[1] ?? 0) * 3600 + Number(hms[2] ?? 0) * 60 + Number(hms[3] ?? 0)
  }
  const parts = trimmed.split(':').map((p) => Number(p))
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2])
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1])
  return 0
}

function parseDatePart(raw: string): { date: string; started: number } | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s](\d{2}:\d{2}(?::\d{2})?))?/)
  if (isoMatch && validDay(isoMatch[1])) {
    // Anchor date-only strings to local noon so UTC offsets never shift the workout into the previous day.
    const localIso = isoMatch[2] ? `${isoMatch[1]}T${isoMatch[2]}` : `${isoMatch[1]}T12:00:00`
    const parsed = Date.parse(localIso)
    const started = Number.isFinite(parsed) ? parsed : +new Date(isoMatch[1] + 'T12:00:00')
    return { date: isoMatch[1], started }
  }
  const parsed = Date.parse(trimmed)
  if (!Number.isFinite(parsed)) return undefined
  const d = day(new Date(parsed))
  if (!validDay(d)) return undefined
  return { date: d, started: parsed }
}

function mapSetKind(raw: string): SetKind | undefined {
  const lower = raw.trim().toLowerCase()
  if (!lower) return undefined
  if (lower === 'w' || lower.startsWith('warm')) return 'warmup'
  if (lower === 'd' || lower.startsWith('drop')) return 'drop'
  if (lower === 'f' || lower.startsWith('fail')) return 'failure'
  return 'working'
}

export type ParsedImport = {
  format: 'Strong / Hevy' | 'FitNotes' | 'LIMITBREAK CSV' | 'GPX'
  workouts: Workout[]
  custom: Exercise[]
  skippedRows: number
}

export function parseWorkoutCsv(
  text: string,
  t: Training,
  defaultUnit: Unit,
  today = day(new Date()),
): ParsedImport {
  const grid = parseCsvRows(text)
  if (grid.length < 2) throw Error('CSV file needs a header row and at least one set.')
  const headers = grid[0].map((h) => h.trim().toLowerCase())
  const col = (...names: string[]) => headers.findIndex((h) => names.includes(h))

  const dateIdx = col('date', 'start_time')
  const nameIdx = col('workout name', 'title')
  const exIdx = col('exercise name', 'exercise_title', 'exercise')
  const catIdx = col('category', 'muscle group')
  const supersetIdx = col('superset')
  const restIdx = col('rest (s)', 'rest')
  const setTypeIdx = col('set type', 'set_type', 'set order')
  const weightKgIdx = col('weight (kgs)', 'weight_kg', 'weight (kg)')
  const weightLbIdx = col('weight (lbs)', 'weight_lbs', 'weight (lb)')
  const weightAnyIdx = col('weight')
  const repsIdx = col('reps')
  const distKmIdx = col('distance (km)', 'distance_km')
  const distMiIdx = col('distance (mi)', 'distance_mi', 'distance_miles')
  const distAnyIdx = col('distance')
  const secIdx = col('seconds', 'duration_seconds', 'duration', 'time')
  const rpeIdx = col('rpe')
  const notesIdx = col('workout notes', 'notes')
  const unitIdx = col('weight unit', 'unit')

  if (dateIdx < 0 || exIdx < 0) {
    throw Error('Unsupported CSV headers. Expected Strong, Hevy, FitNotes or LIMITBREAK CSV.')
  }

  const format: ParsedImport['format'] =
    headers.includes('origin') && headers.includes('superset')
      ? 'LIMITBREAK CSV'
      : headers.includes('category') && headers.includes('exercise')
        ? 'FitNotes'
        : 'Strong / Hevy'

  const existingByName = new Map<string, Exercise>()
  const usedIds = new Set<string>()
  for (const ex of [...library, ...t.custom]) {
    existingByName.set(ex.name.toLowerCase(), ex)
    usedIds.add(ex.id)
  }
  const addedCustom: Exercise[] = []

  const getOrCreateExercise = (
    rawName: string,
    rawCategory: string,
    hasWeightVal: boolean,
    hasRepsVal: boolean,
    hasDistVal: boolean,
    hasSecVal: boolean,
  ): Exercise => {
    const clean = rawName.trim().slice(0, 100)
    const key = clean.toLowerCase()
    const found = existingByName.get(key)
    if (found) return found
    const method: Exercise['method'] = hasDistVal
      ? 'Distance + time'
      : hasWeightVal
        ? 'Weight & reps'
        : hasSecVal && !hasRepsVal
          ? 'Duration'
          : 'Reps'
    const matchedGroup =
      groups.find((g) => g.toLowerCase() === rawCategory.trim().toLowerCase()) ??
      (hasDistVal ? 'Cardio' : 'Full body')
    const slug =
      clean
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48) || 'exercise'
    let suffix = addedCustom.length
    let candidateId = `imp-${slug}-${suffix}`
    while (usedIds.has(candidateId)) {
      suffix++
      candidateId = `imp-${slug}-${suffix}`
    }
    usedIds.add(candidateId)
    const created: Exercise = {
      id: candidateId,
      name: clean,
      group: matchedGroup,
      equipment: hasWeightVal ? 'Barbell' : hasDistVal ? 'Cardio equipment' : 'Bodyweight',
      method,
      description: `Imported from ${format}.`,
    }
    existingByName.set(key, created)
    addedCustom.push(created)
    return created
  }

  type Bucket = {
    date: string
    started: number
    name: string
    unit: Unit
    notes: string
    blocks: Map<string, Block>
  }

  const buckets = new Map<string, Bucket>()
  let skippedRows = 0

  for (let i = 1; i < grid.length; i++) {
    const row = grid[i]
    const get = (idx: number) => (idx >= 0 && idx < row.length ? row[idx].trim() : '')
    const dt = parseDatePart(get(dateIdx))
    const exName = get(exIdx)
    if (!dt || dt.date > today || !exName) {
      skippedRows++
      continue
    }

    let unit: Unit = defaultUnit
    let distUnit: Unit = defaultUnit
    let rawWeight = ''
    if (weightKgIdx >= 0 && get(weightKgIdx)) {
      unit = 'kg'
      rawWeight = get(weightKgIdx)
    } else if (weightLbIdx >= 0 && get(weightLbIdx)) {
      unit = 'lb'
      rawWeight = get(weightLbIdx)
    } else if (weightAnyIdx >= 0) {
      rawWeight = get(weightAnyIdx)
      const u = get(unitIdx).toLowerCase()
      if (u === 'kg' || u === 'kgs') unit = 'kg'
      else if (u === 'lb' || u === 'lbs') unit = 'lb'
    }

    const weightVal = rawWeight
      ? Math.min(100000, Math.max(0, parseLocaleNumber(rawWeight) || 0))
      : 0
    const repsVal =
      repsIdx >= 0
        ? Math.min(100000, Math.max(0, Math.floor(parseLocaleNumber(get(repsIdx)) || 0)))
        : 0
    let rawDist = ''
    if (distKmIdx >= 0 && get(distKmIdx)) {
      distUnit = 'kg'
      rawDist = get(distKmIdx)
    } else if (distMiIdx >= 0 && get(distMiIdx)) {
      distUnit = 'lb'
      rawDist = get(distMiIdx)
    } else if (distAnyIdx >= 0) {
      distUnit = unit
      rawDist = get(distAnyIdx)
    }
    const distVal = rawDist ? Math.min(10000, Math.max(0, parseLocaleNumber(rawDist) || 0)) : 0
    const secVal = secIdx >= 0 ? Math.min(86400, parseClockSeconds(get(secIdx))) : 0

    if (weightVal <= 0 && repsVal <= 0 && distVal <= 0 && secVal <= 0) {
      skippedRows++
      continue
    }

    const ex = getOrCreateExercise(
      exName,
      get(catIdx),
      weightVal > 0,
      repsVal > 0,
      distVal > 0,
      secVal > 0,
    )

    const sessionName = (get(nameIdx) || `${format} workout`).slice(0, 100)
    const key = `${dt.date}|${sessionName}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        date: dt.date,
        started: dt.started,
        name: sessionName,
        unit,
        notes: get(notesIdx).slice(0, 4000),
        blocks: new Map(),
      }
      buckets.set(key, bucket)
    }

    const supersetRaw = supersetIdx >= 0 ? get(supersetIdx).toUpperCase() : ''
    const superset = /^[A-Z0-9_-]{1,16}$/.test(supersetRaw) ? supersetRaw : undefined
    let block = bucket.blocks.get(ex.id)
    if (!block) {
      block = { exercise: ex.id, sets: [], ...(superset ? { superset } : {}) }
      bucket.blocks.set(ex.id, block)
    }

    const rpeRaw = rpeIdx >= 0 && get(rpeIdx) ? parseLocaleNumber(get(rpeIdx)) : NaN
    const rpe =
      Number.isFinite(rpeRaw) && rpeRaw >= 6 && rpeRaw <= 10
        ? Math.round(rpeRaw * 2) / 2
        : undefined
    const kind = setTypeIdx >= 0 ? mapSetKind(get(setTypeIdx)) : undefined
    const restRaw = restIdx >= 0 && get(restIdx) ? Math.floor(Number(get(restIdx))) : NaN
    const rest =
      Number.isFinite(restRaw) && restRaw >= 0 && restRaw <= 3600
        ? restRaw
        : ex.method === 'Duration' || ex.method === 'Distance + time'
          ? 0
          : 60

    const convertedDist =
      ex.method === 'Distance + time'
        ? Math.min(10000, round(convertDistance(distVal, distUnit, bucket.unit)))
        : undefined
    const convertedWeight =
      ex.method === 'Weight & reps' ||
      ex.method === 'Weighted bodyweight' ||
      ex.method === 'Assisted bodyweight'
        ? Math.min(100000, round(convert(weightVal, unit, bucket.unit)))
        : 0

    if (
      (ex.method === 'Weight & reps' && (convertedWeight <= 0 || repsVal <= 0)) ||
      (ex.method === 'Reps' && repsVal <= 0) ||
      (ex.method === 'Duration' && secVal <= 0) ||
      (ex.method === 'Distance + time' && (convertedDist ?? 0) <= 0 && secVal <= 0)
    ) {
      skippedRows++
      continue
    }

    const setLine: SetLine = {
      weight: convertedWeight,
      reps: ex.method === 'Duration' || ex.method === 'Distance + time' ? 0 : Math.max(1, repsVal),
      seconds: ex.method === 'Duration' || ex.method === 'Distance + time' ? secVal : 0,
      rest,
      done: true,
      ...(ex.method === 'Distance + time' ? { distance: convertedDist ?? 0 } : {}),
      ...(kind && kind !== 'working' ? { kind } : {}),
      ...(rpe !== undefined ? { rpe } : {}),
    }

    if (block.sets.length < 100) block.sets.push(setLine)
  }

  const workouts: Workout[] = []
  for (const b of buckets.values()) {
    const blocks = [...b.blocks.values()].filter((x) => x.sets.length > 0).slice(0, 80)
    if (!blocks.length) continue
    const totalSetSec = blocks.reduce(
      (n, blk) => n + blk.sets.reduce((s, l) => s + (l.seconds || 60), 0),
      0,
    )
    const durationSec = Math.max(60, Math.min(14400, totalSetSec))
    const started = b.started
    const ended = started + durationSec * 1000
    workouts.push({
      id: 'imp-' + crypto.randomUUID(),
      name: b.name,
      goal: 'General fitness',
      unit: b.unit,
      blocks,
      started,
      ended,
      duration: durationSec,
      date: b.date,
      origin: 'Imported',
      tx: '',
      pausedAt: 0,
      pausedMs: 0,
      restEnd: 0,
      notes: b.notes,
      version: 1,
    })
  }

  if (!workouts.length) throw Error('No valid workouts found in this CSV file.')
  return {
    format,
    workouts: workouts.sort((a, b) => a.started - b.started),
    custom: addedCustom,
    skippedRows,
  }
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function decodeXmlText(raw: string): string {
  return raw
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
}

export function parseGpxWorkout(
  xml: string,
  t: Training,
  unit: Unit,
  today = day(new Date()),
): ParsedImport {
  const trkpts: Array<{ lat: number; lon: number; ele?: number; time?: number }> = []
  const pointRe = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/gi
  let match: RegExpExecArray | null
  while ((match = pointRe.exec(xml)) !== null) {
    const attrs = match[1]
    const body = match[2] ?? ''
    const latM = attrs.match(/\blat\s*=\s*["']([^"']+)["']/i)
    const lonM = attrs.match(/\blon\s*=\s*["']([^"']+)["']/i)
    if (!latM || !lonM) continue
    const lat = Number(latM[1])
    const lon = Number(lonM[1])
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const eleM = body.match(/<ele>\s*([^<]+)\s*<\/ele>/i)
    const timeM = body.match(/<time>\s*([^<]+)\s*<\/time>/i)
    const ele = eleM ? Number(eleM[1]) : undefined
    const time = timeM ? Date.parse(timeM[1].trim()) : undefined
    trkpts.push({
      lat,
      lon,
      ele: ele !== undefined && Number.isFinite(ele) ? ele : undefined,
      time: time !== undefined && Number.isFinite(time) ? time : undefined,
    })
  }

  if (trkpts.length < 2) throw Error('GPX file needs at least two track points.')

  let totalMeters = 0
  let elevGainMeters = 0
  for (let i = 1; i < trkpts.length; i++) {
    totalMeters += haversineMeters(
      trkpts[i - 1].lat,
      trkpts[i - 1].lon,
      trkpts[i].lat,
      trkpts[i].lon,
    )
    const prevEle = trkpts[i - 1].ele
    const curEle = trkpts[i].ele
    if (prevEle !== undefined && curEle !== undefined && curEle > prevEle) {
      elevGainMeters += curEle - prevEle
    }
  }

  const timed = trkpts.filter((p) => p.time !== undefined)
  const fallbackEnd = +new Date(today + 'T12:00:00')
  const estimatedSec = Math.max(60, Math.min(86400, Math.round(totalMeters / 2.5)))
  const started = timed.length ? timed[0].time! : fallbackEnd - estimatedSec * 1000
  const ended =
    timed.length >= 2 && timed.at(-1)!.time! > started
      ? timed.at(-1)!.time!
      : started + estimatedSec * 1000
  const durationSec = Math.max(1, Math.min(86400, Math.round((ended - started) / 1000)))
  const workoutDate = day(new Date(ended))
  if (!validDay(workoutDate) || workoutDate > today) {
    throw Error('GPX timestamp is invalid or in the future.')
  }

  const nameMatch = xml.match(/<trk>[\s\S]*?<name>\s*([^<]+)\s*<\/name>/i)
  const title = (nameMatch?.[1] ? decodeXmlText(nameMatch[1].trim()) : 'Outdoor GPS session').slice(
    0,
    100,
  )
  const distKm = totalMeters / 1000
  const distUnit = Math.min(10000, round(convertDistance(distKm, 'kg', unit)))
  const elevStr =
    elevGainMeters >= 1
      ? `Elevation gain: ${
          unit === 'kg'
            ? `${Math.round(elevGainMeters)} m`
            : `${Math.round(elevGainMeters * 3.28084)} ft`
        }`
      : ''

  const exId = 'gpx-outdoor-cardio'
  const existing = [...library, ...t.custom].find((x) => x.id === exId)
  const custom: Exercise[] = existing
    ? []
    : [
        {
          id: exId,
          name: 'Outdoor GPS session',
          group: 'Cardio',
          equipment: 'Bodyweight',
          method: 'Distance + time',
          description: 'Outdoor distance and duration imported from a GPX route.',
        },
      ]

  const workout: Workout = {
    id: 'gpx-' + crypto.randomUUID(),
    name: title,
    goal: 'Endurance',
    unit,
    blocks: [
      {
        exercise: exId,
        sets: [
          {
            weight: 0,
            reps: 0,
            seconds: durationSec,
            distance: distUnit,
            rest: 0,
            done: true,
          },
        ],
      },
    ],
    started,
    ended,
    duration: durationSec,
    date: workoutDate,
    origin: 'Imported',
    tx: '',
    pausedAt: 0,
    pausedMs: 0,
    restEnd: 0,
    notes: elevStr,
    version: 1,
  }

  return { format: 'GPX', workouts: [workout], custom, skippedRows: 0 }
}
