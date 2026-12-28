import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, totals, day } from '../src/engine.ts'
import { parseBackup } from '../src/storage.ts'
import {
  begin,
  checkTraining,
  estimate1RM,
  measures,
  records,
  stats,
  workoutDistance,
  workoutE1RM,
} from '../src/training/model.ts'
import {
  calculatePlates,
  formatPace,
  generateWarmupRamp,
  suggestNextTarget,
} from '../src/training/tools.ts'
import {
  consistencyHeatmap,
  movingAverage,
  muscleGroupVolume,
  recoveryTrends,
} from '../src/training/analytics.ts'
import {
  foodToCsv,
  parseGpxWorkout,
  parseWorkoutCsv,
  recoveryToCsv,
  workoutsToCsv,
} from '../src/training/import-export.ts'
import { lookupOpenFoodFacts, recipePerServing } from '../src/food.ts'
import { weeklyBoss } from '../src/boss.ts'
import {
  androidHealthRequestWrite,
  androidHealthWriteWorkout,
  androidKeepScreenOn,
  androidPlayRestChime,
  androidScheduleRestTimer,
  androidCancelRestTimer,
  androidUpdateWidget,
  resetAndroidBridgeForTests,
} from '../src/android.ts'

const now = new Date('2026-03-15T10:00:00')
const today = day(now)
const train = (s, action, at = now) => apply(s, { type: 'training', action }, at)
const realm = (s, action, at = now) =>
  apply(s, { type: 'realm', revision: s.realm.revision, action }, at)

test('set kinds, RPE, supersets, estimated 1RM and sticky exercise notes round-trip through backup', () => {
  const s = fresh()
  train(s, { op: 'exerciseNote', exercise: 'bench-press', note: 'Pin 4, touch lower chest' })
  assert.equal(s.training.exerciseNotes?.['bench-press'], 'Pin 4, touch lower chest')

  const base = {
    id: 'tpl-1',
    name: 'Upper strength',
    goal: 'Strength',
    unit: 'kg',
    blocks: [
      {
        exercise: 'bench-press',
        superset: 'A',
        sets: [
          { weight: 60, reps: 8, seconds: 0, rest: 60, done: true, kind: 'warmup' },
          { weight: 100, reps: 5, seconds: 0, rest: 120, done: true, rpe: 8.5 },
          { weight: 80, reps: 10, seconds: 0, rest: 90, done: true, kind: 'drop', rpe: 9.5 },
        ],
      },
      {
        exercise: 'barbell-row',
        superset: 'A',
        sets: [{ weight: 80, reps: 8, seconds: 0, rest: 90, done: true, kind: 'failure' }],
      },
    ],
  }
  const live = begin(base, 'kg', +now - 1800000)
  live.blocks = base.blocks
  train(s, { op: 'session', value: live }, new Date(+now - 1800000))
  train(s, { op: 'finish', id: live.id, version: 1 }, now)

  const saved = s.training.history[0]
  const benchStats = stats(saved, 'kg', 'bench-press')
  // Warm-up set (60x8=480) excluded from working volume (100x5 + 80x10 = 1300)
  assert.equal(benchStats.sets, 3)
  assert.equal(benchStats.volume, 1300)
  assert.equal(benchStats.load, 100)
  assert.equal(estimate1RM(100, 5), 116.67)
  assert.equal(workoutE1RM(saved, 'kg', 'bench-press'), 116.67)

  const benchRecords = records(s.training, 'bench-press', 'kg')
  assert.equal(benchRecords.find((r) => r.key === 'e1rm')?.value, 116.67)

  checkTraining(s.training)
  const restored = parseBackup(JSON.stringify({ version: 5, save: s }))
  assert.equal(restored.training.exerciseNotes?.['bench-press'], 'Pin 4, touch lower chest')
  assert.equal(restored.training.history[0].blocks[0].superset, 'A')
  assert.equal(restored.training.history[0].blocks[0].sets[1].rpe, 8.5)
})

test('plate calculator, warm-up ramp, double progression and pace formatting', () => {
  const metric = calculatePlates(100, 'kg', 20)
  assert.equal(metric.loaded, 100)
  assert.equal(metric.remainder, 0)
  assert.deepEqual(metric.perSide, [
    { plate: 25, count: 1 },
    { plate: 15, count: 1 },
  ])

  const imperial = calculatePlates(225, 'lb', 45)
  assert.equal(imperial.loaded, 225)
  assert.deepEqual(imperial.perSide, [{ plate: 45, count: 2 }])

  const warmups = generateWarmupRamp(100, 'kg', 20)
  assert.equal(warmups.length, 3)
  assert.ok(warmups.every((w) => w.kind === 'warmup' && w.weight < 100))

  const bench = {
    id: 'bench-press',
    name: 'Bench press',
    group: 'Chest',
    equipment: 'Barbell',
    method: 'Weight & reps',
    description: 'Press',
  }
  const bumpLoad = suggestNextTarget(
    bench,
    [{ weight: 80, reps: 10, seconds: 0, rest: 90, done: true }],
    'kg',
  )
  assert.equal(bumpLoad?.sets[0].weight, 82.5)

  const bumpRep = suggestNextTarget(
    bench,
    [{ weight: 80, reps: 7, seconds: 0, rest: 90, done: true, rpe: 9 }],
    'kg',
  )
  assert.equal(bumpRep?.sets[0].weight, 80)
  assert.equal(bumpRep?.sets[0].reps, 8)

  assert.equal(formatPace(5, 1500, 'kg'), '5:00 /km')
  assert.equal(formatPace(3, 1440, 'lb'), '8:00 /mi')
})

test('distance+time, weighted bodyweight and assisted bodyweight exercises validate and compute stats', () => {
  const s = fresh()
  train(s, {
    op: 'exercise',
    value: {
      id: 'outdoor-run',
      name: 'Outdoor run',
      group: 'Cardio',
      equipment: 'Bodyweight',
      method: 'Distance + time',
      description: 'Timed distance run.',
    },
  })
  train(s, {
    op: 'exercise',
    value: {
      id: 'weighted-pullup',
      name: 'Weighted pull-up',
      group: 'Back',
      equipment: 'Pull-up bar',
      method: 'Weighted bodyweight',
      description: 'Pull-up with added load.',
    },
  })
  assert.ok(measures(s.training.custom[0]).includes('distance'))

  const session = begin(
    {
      id: 'hybrid',
      name: 'Hybrid session',
      goal: 'General fitness',
      unit: 'kg',
      blocks: [],
    },
    'kg',
    +now - 1200000,
  )
  session.blocks = [
    {
      exercise: 'outdoor-run',
      sets: [{ weight: 0, reps: 0, seconds: 1500, distance: 5, rest: 0, done: true }],
    },
    {
      exercise: 'weighted-pullup',
      sets: [{ weight: 0, reps: 8, seconds: 0, rest: 90, done: true }],
    },
  ]
  train(s, { op: 'session', value: session }, new Date(+now - 1200000))
  train(s, { op: 'finish', id: session.id, version: 1 }, now)
  assert.equal(workoutDistance(s.training.history[0], 'kg', 'outdoor-run'), 5)
  checkTraining(s.training)
})

test('analytics compute 12-week heatmap, muscle-group sets and recovery 7-day moving average', () => {
  const s = fresh()
  const base = {
    id: 'w1',
    name: 'Push',
    goal: 'Strength',
    unit: 'kg',
    blocks: [
      {
        exercise: 'bench-press',
        sets: [
          { weight: 50, reps: 10, seconds: 0, rest: 60, done: true, kind: 'warmup' },
          { weight: 80, reps: 8, seconds: 0, rest: 90, done: true },
          { weight: 80, reps: 8, seconds: 0, rest: 90, done: true },
        ],
      },
    ],
  }
  const live = begin(base, 'kg', +now - 600000)
  live.blocks = base.blocks
  train(s, { op: 'session', value: live }, new Date(+now - 600000))
  train(s, { op: 'finish', id: live.id, version: 1 }, now)

  const cells = consistencyHeatmap(s.training.history, today, 12)
  assert.equal(cells.length, 84)
  assert.equal(cells.at(-1)?.workouts, 1)

  const balance = muscleGroupVolume(s.training, today, 'kg', 7)
  assert.equal(balance[0].group, 'Chest')
  assert.equal(balance[0].sets, 2)

  train(s, {
    op: 'checkin',
    value: {
      date: '2026-03-14',
      unit: 'kg',
      mass: 80,
      waist: 84,
      sleep: 7.5,
      water: 2500,
      recovery: '',
      rehab: '',
      photo: '',
    },
  })
  train(s, {
    op: 'checkin',
    value: {
      date: '2026-03-15',
      unit: 'kg',
      mass: 79,
      waist: 83.5,
      sleep: 8,
      water: 2800,
      recovery: '',
      rehab: '',
      photo: '',
    },
  })
  const trends = recoveryTrends(s.training, 'kg', today, 30)
  assert.equal(trends.weight.length, 2)
  assert.equal(trends.weightAverage[1].value, 79.5)
  assert.equal(movingAverage(trends.weight, 7)[1].value, 79.5)
})

test('CSV and GPX import/export create Imported workouts with zero retroactive XP and pass backup validation', () => {
  const s = fresh()
  const strongCsv = [
    'Date,Workout Name,Exercise Name,Set Order,Weight,Reps,Seconds,RPE,Workout Notes',
    '2026-03-10 08:30:00,Morning Push,Bench press,W,60,8,0,,Warmup felt good',
    '2026-03-10 08:30:00,Morning Push,Bench press,1,100,5,0,8.5,Warmup felt good',
    '2026-03-10 08:30:00,Morning Push,Custom Cable Fly,1,20,12,0,9,Warmup felt good',
  ].join('\n')

  const parsedCsv = parseWorkoutCsv(strongCsv, s.training, 'kg', today)
  assert.equal(parsedCsv.format, 'Strong / Hevy')
  assert.equal(parsedCsv.workouts.length, 1)
  assert.equal(parsedCsv.custom.length, 1)
  train(s, { op: 'importExternal', workouts: parsedCsv.workouts, custom: parsedCsv.custom }, now)

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1"><trk><name>River 5K</name><trkseg>
  <trkpt lat="37.7749" lon="-122.4194"><ele>10</ele><time>2026-03-12T07:00:00Z</time></trkpt>
  <trkpt lat="37.7839" lon="-122.4194"><ele>28</ele><time>2026-03-12T07:05:00Z</time></trkpt>
</trkseg></trk></gpx>`
  const parsedGpx = parseGpxWorkout(gpx, s.training, 'kg', today)
  assert.equal(parsedGpx.format, 'GPX')
  assert.ok((parsedGpx.workouts[0].blocks[0].sets[0].distance ?? 0) > 0.9)
  assert.ok(parsedGpx.workouts[0].notes.includes('Elevation gain'))
  train(s, { op: 'importExternal', workouts: parsedGpx.workouts, custom: parsedGpx.custom }, now)

  // Zero fake XP minted for historical imports
  assert.equal(totals(s.ledger).xp, 0)
  assert.equal(s.training.history.length, 2)
  assert.ok(s.training.history.every((w) => w.origin === 'Imported' && w.tx === ''))

  // Full backup round-trip succeeds
  const roundTrip = parseBackup(JSON.stringify({ version: 5, save: s }))
  assert.equal(roundTrip.training.history.length, 2)

  // CSV exporters produce valid headers and rows
  assert.ok(workoutsToCsv(s.training, 'kg').includes('Morning Push'))
  assert.ok(recoveryToCsv(s.training).startsWith('Date,Weight,Unit'))

  // Deleting an Imported workout succeeds cleanly without touching XP ledger
  train(s, { op: 'remove', id: s.training.history[0].id }, now)
  assert.equal(s.training.history.length, 1)
})

test('recipes, daily nutrition targets, quick water and opt-in Open Food Facts lookup work without touching XP', async () => {
  const s = fresh()
  const perServing = recipePerServing(
    [
      { name: 'Oats', servings: 2, kcal: 150, protein: 5, carbs: 27, fat: 3 },
      { name: 'Whey', servings: 2, kcal: 120, protein: 24, carbs: 3, fat: 1 },
    ],
    2,
  )
  assert.deepEqual(perServing, { kcal: 270, protein: 29, carbs: 30, fat: 4 })

  realm(s, {
    op: 'savedFood',
    value: {
      id: 'rec-oats',
      name: 'Protein oats',
      kind: 'Food',
      portion: '1 bowl',
      yieldServings: 2,
      ingredients: [
        { name: 'Oats', servings: 2, kcal: 150, protein: 5, carbs: 27, fat: 3 },
        { name: 'Whey', servings: 2, kcal: 120, protein: 24, carbs: 3, fat: 1 },
      ],
    },
  })
  assert.equal(s.realm.savedFoods?.[0].kcal, 270)
  assert.equal(s.realm.savedFoods?.[0].protein, 29)

  realm(s, { op: 'nutritionTargets', value: { kcal: 2400, protein: 160, waterMl: 3000 } })
  realm(s, { op: 'water', date: today, totalMl: 1250 })

  assert.equal(s.realm.water?.[today], 1250)
  assert.equal(totals(s.ledger).xp, 0)

  const roundTrip = parseBackup(JSON.stringify({ version: 5, save: s }))
  assert.equal(roundTrip.realm.savedFoods?.length, 1)
  assert.equal(roundTrip.realm.nutritionTargets?.waterMl, 3000)
  assert.equal(roundTrip.realm.water?.[today], 1250)

  assert.ok(foodToCsv([]).startsWith('Date,Time,Meal'))

  await assert.rejects(() => lookupOpenFoodFacts('abc'))
  const product = await lookupOpenFoodFacts('737628064502', async () => ({
    ok: true,
    json: async () => ({
      status: 1,
      product: {
        product_name: 'Thai Rice Noodles',
        serving_size: '57 g',
        nutriments: {
          'energy-kcal_serving': 200,
          proteins_serving: 4,
          carbohydrates_serving: 45,
          fat_serving: 0.5,
        },
      },
    }),
  }))
  assert.equal(product.name, 'Thai Rice Noodles')
  assert.equal(product.kcal, 200)
  assert.equal(product.portion, '57 g')
})

test('co-op weekly boss aggregates guild damage, escalates tiers and picks MVP deterministically', () => {
  const b1 = weeklyBoss('2026-03-09', [
    { id: 'a', name: 'Alex', score: 500 },
    { id: 'b', name: 'Sam', score: 300 },
  ])
  // 2 members -> baseHp = 700, totalDamage = 800 -> Tier 1 defeated, now Tier 2 (1050 HP) with 100 dealt
  assert.equal(b1.defeatedCount, 1)
  assert.equal(b1.tier, 2)
  assert.equal(b1.tierHp, 1050)
  assert.equal(b1.tierDamage, 100)
  assert.equal(b1.remainingHp, 950)
  assert.equal(b1.mvp?.name, 'Alex')
  assert.equal(b1.contributors[0].share, 63)

  // Deterministic boss name for the same week
  const b2 = weeklyBoss('2026-03-09', [{ id: 'a', name: 'Alex', score: 0 }])
  assert.equal(b2.name, b1.name)
})

test('extended Android native fitness bridge routes wake lock, rest timer, widget and Health Connect write', async () => {
  const calls = []
  const prevWin = globalThis.window
  const mockChannel = {
    onmessage: null,
    postMessage(raw) {
      const req = JSON.parse(raw)
      calls.push(req)
      setTimeout(() => {
        const result =
          req.method === 'health.requestWrite'
            ? true
            : req.method === 'health.writeWorkout'
              ? { written: true }
              : true
        mockChannel.onmessage?.({ data: JSON.stringify({ id: req.id, ok: true, result }) })
      }, 0)
    },
  }
  globalThis.window = { limitbreakNative: mockChannel }
  resetAndroidBridgeForTests()
  try {
    await androidKeepScreenOn(true)
    await androidScheduleRestTimer(Date.now() + 60000, 'Push day')
    await androidCancelRestTimer()
    await androidUpdateWidget({
      name: 'Hero',
      level: 12,
      streak: 5,
      dailyFiveDone: 3,
      dailyFiveTotal: 5,
      activeWorkout: '',
    })
    assert.equal(await androidHealthRequestWrite(), true)
    assert.deepEqual(
      await androidHealthWriteWorkout({
        id: 'w1',
        name: 'Push day',
        goal: 'Strength',
        started: 1000,
        ended: 2000,
      }),
      { written: true },
    )
    assert.deepEqual(
      calls.map((c) => c.method),
      [
        'keepScreenOn',
        'restTimer.schedule',
        'restTimer.cancel',
        'widget.update',
        'health.requestWrite',
        'health.writeWorkout',
      ],
    )
  } finally {
    resetAndroidBridgeForTests()
    globalThis.window = prevWin
  }
})

test('PR3 regression guards: CSV non-ASCII/re-import/distance units, self-closing GPX, OFF blank fields, atomic food+library and NaN boss', async () => {
  const s = fresh()
  // 1. Non-ASCII custom exercises + Distance (mi) converted cleanly + LIMITBREAK CSV superset/rest round-trip
  const csv1 = [
    'Date,Workout Name,Origin,Duration (s),Exercise Name,Muscle Group,Superset,Set Order,Set Type,Weight (kg),Reps,Distance (mi),Seconds,Rest (s),RPE,Workout Notes',
    '2026-03-11,Mixed Day,Manual,1800,Жим гантелей,Chest,A,1,working,40,10,,0,90,8,Note',
    '2026-03-11,Mixed Day,Manual,1800,懸垂,Back,A,1,working,20,8,,0,90,8.5,Note',
    '2026-03-11,Mixed Day,Manual,1800,Track Run,Cardio,,1,working,,,3,1440,0,,Note',
  ].join('\n')
  const p1 = parseWorkoutCsv(csv1, s.training, 'kg', today)
  assert.equal(p1.format, 'LIMITBREAK CSV')
  assert.equal(p1.custom.length, 3)
  assert.equal(new Set(p1.custom.map((e) => e.id)).size, 3)
  assert.equal(p1.workouts[0].blocks[0].superset, 'A')
  assert.equal(p1.workouts[0].blocks[0].sets[0].rest, 90)
  // 3 miles converted into kg/km workout bucket -> ~4.83 km
  const runBlock = p1.workouts[0].blocks.find((b) => b.sets[0].distance !== undefined)
  assert.ok((runBlock?.sets[0].distance ?? 0) > 4.8 && (runBlock?.sets[0].distance ?? 0) < 4.9)

  train(s, { op: 'importExternal', workouts: p1.workouts, custom: p1.custom }, now)

  // Re-importing a second CSV referencing the same custom exercise by name with a different generated id remaps cleanly
  const csv2 = [
    'Date,Workout Name,Exercise Name,Set Order,Weight,Reps',
    '2026-03-12,Next Day,Жим гантелей,1,45,8',
  ].join('\n')
  const p2 = parseWorkoutCsv(csv2, fresh().training, 'kg', today)
  train(s, { op: 'importExternal', workouts: p2.workouts, custom: p2.custom }, now)
  assert.equal(s.training.history.length, 2)
  checkTraining(s.training)

  // 2. Self-closing GPX <trkpt .../> without <time> anchors to today and decodes XML entities
  const selfClosingGpx = `<?xml version="1.0"?><gpx><trk><name>Hills &amp; Trails</name><trkseg><trkpt lat="40.0" lon="-105.0"/><trkpt lat="40.01" lon="-105.0"/></trkseg></trk></gpx>`
  const gpxRes = parseGpxWorkout(selfClosingGpx, s.training, 'kg', today)
  assert.equal(gpxRes.workouts[0].name, 'Hills & Trails')
  assert.equal(gpxRes.workouts[0].date, today)
  train(s, { op: 'importExternal', workouts: gpxRes.workouts, custom: gpxRes.custom }, now)

  // 3. Open Food Facts empty string / null serving values fall back to _100g instead of returning 0
  const off = await lookupOpenFoodFacts('12345678', async () => ({
    ok: true,
    json: async () => ({
      status: 1,
      product: {
        product_name: 'Greek Yogurt',
        serving_size: '170 g',
        nutriments: {
          'energy-kcal_serving': '',
          'energy-kcal_100g': 59,
          proteins_serving: null,
          proteins_100g: 10,
          carbohydrates_100g: 3.6,
          fat_100g: 0,
        },
      },
    }),
  }))
  assert.equal(off.kcal, 59)
  assert.equal(off.protein, 10)
  assert.equal(off.fat, 0)
  assert.equal(off.portion, '100 g')

  // 4. Atomic op: 'food' with saveToLibrary commits both entry & library in one revision
  const revBefore = s.realm.revision
  realm(s, {
    op: 'food',
    saveToLibrary: true,
    value: {
      id: 'f-atomic-1',
      name: 'Chicken Bowl',
      kind: 'Food',
      meal: 'Lunch',
      date: today,
      time: '12:30',
      servings: 1,
      portion: '1 bowl',
      kcal: 550,
      protein: 48,
      notes: '',
    },
  })
  assert.equal(s.realm.revision, revBefore + 1)
  assert.equal(s.realm.foods?.length, 1)
  assert.equal(s.realm.savedFoods?.length, 1)
  assert.equal(s.realm.savedFoods?.[0].name, 'Chicken Bowl')

  // 5. Weekly boss safely handles NaN / Infinity scores
  const boss = weeklyBoss('2026-03-09', [
    { id: 'u1', name: 'A', score: Number.NaN },
    { id: 'u2', name: 'B', score: Number.POSITIVE_INFINITY },
    { id: 'u3', name: 'C', score: 200 },
  ])
  assert.equal(boss.totalDamage, 200)
  assert.equal(Number.isFinite(boss.remainingHp), true)
  assert.equal(boss.mvp?.name, 'C')

  // Full backup round-trip succeeds with everything combined
  const rt = parseBackup(JSON.stringify({ version: 5, save: s }))
  assert.equal(rt.training.history.length, 3)
  assert.equal(rt.realm.savedFoods?.length, 1)
})

test('industry-wide fitness app regressions: European CSV (; + comma decimals), local-noon timezone anchoring, CSV formula neutralization, 1RM cap, unsorted moving average and Android restChime', async () => {
  const s = fresh()
  // 1. European Strong/Hevy CSV with semicolons, comma decimal weights/RPE, human duration and date-only timestamp
  const euCsv = [
    'Date;Workout Name;Exercise Name;Set Order;Weight (kg);Reps;Duration;RPE;Workout Notes',
    '2026-03-10;Oberkörper;Bench press;1;82,5;8;;8,5;=SUM(A1:A2)',
    '2026-03-10;Oberkörper;Plank;1;;;1m 30s;;+5s next week',
  ].join('\n')
  const eu = parseWorkoutCsv(euCsv, s.training, 'kg', today)
  assert.equal(eu.workouts.length, 1)
  const w = eu.workouts[0]
  assert.equal(w.date, '2026-03-10')
  // Local-noon anchor prevents UTC-offset off-by-one day shifts in Western timezones
  assert.equal(day(new Date(w.started)), '2026-03-10')
  assert.equal(w.blocks[0].sets[0].weight, 82.5)
  assert.equal(w.blocks[0].sets[0].rpe, 8.5)
  assert.equal(w.blocks[1].sets[0].seconds, 90)
  train(s, { op: 'importExternal', workouts: eu.workouts, custom: eu.custom }, now)

  // 2. CSV export neutralizes leading spreadsheet formula characters (=, +, -, @)
  const exportedWorkouts = workoutsToCsv(s.training, 'kg')
  assert.ok(exportedWorkouts.includes("'=SUM(A1:A2)"))
  const exportedFood = foodToCsv([
    {
      id: 'f1',
      name: '=HYPERLINK("http://evil")',
      kind: 'Food',
      meal: 'Lunch',
      date: today,
      time: '12:00',
      servings: 1,
      portion: '1 bowl',
      notes: '@cmd',
    },
  ])
  assert.ok(exportedFood.includes("'=HYPERLINK"))
  assert.ok(exportedFood.includes("'@cmd"))

  // 3. Epley 1RM caps high-rep pump sets at 15 reps so 30-rep burnout sets never beat heavy lifts
  assert.equal(estimate1RM(40, 30), estimate1RM(40, 15))
  assert.equal(estimate1RM(100, 5), 116.67)

  // 4. movingAverage handles out-of-order input defensively
  const avg = movingAverage(
    [
      { date: '2026-03-15', value: 78, id: 'b' },
      { date: '2026-03-14', value: 80, id: 'a' },
    ],
    7,
  )
  assert.equal(avg[0].date, '2026-03-14')
  assert.equal(avg[1].value, 79)

  // 5. Android transient-duck rest chime routes via native bridge
  const calls = []
  const prevWin = globalThis.window
  const mockChannel = {
    onmessage: null,
    postMessage(raw) {
      const req = JSON.parse(raw)
      calls.push(req.method)
      setTimeout(() => {
        mockChannel.onmessage?.({ data: JSON.stringify({ id: req.id, ok: true, result: true }) })
      }, 0)
    },
  }
  globalThis.window = { limitbreakNative: mockChannel }
  resetAndroidBridgeForTests()
  try {
    await androidPlayRestChime()
    assert.deepEqual(calls, ['restChime'])
  } finally {
    resetAndroidBridgeForTests()
    globalThis.window = prevWin
  }
})
