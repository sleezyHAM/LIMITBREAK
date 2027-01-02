import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, apply } from '../src/engine.ts'
import { checkRealm } from '../src/realm/model.ts'
import { initial, transfer, collect, season, score, checkWarrior } from '../src/warrior.ts'

const date = '2026-07-04',
  now = new Date(date + 'T14:00:00')
const plan = {
  ...initial(date).plan,
  start: '2026-01-01',
  birthday: '2026-09-14',
  age: 35,
  dietFat: 65,
  goals: Array.from({ length: 12 }, () => [180, 21]),
}
const from = (s, row) =>
  transfer(JSON.stringify({ format: 'warrior-1', plan, logs: { [date]: row } }), s, date)
const run = (s, action, revision = s.realm.revision) =>
  apply(s, { type: 'realm', revision, action }, now)
const shake = { name: 'Shake', meal: 'Drink', servings: 2, kcal: 180, protein: 40, dietFat: 2 }
test('Warrior import scales foods, keeps body and dietary fat distinct, and skips a second import', () => {
  const s = fresh()
  const before = structuredClone(s.ledger)
  const row = { foods: [shake], fat: 20, steps: 8500, sleep: 8, review: true, session: 'Recovery' }
  const imported = from(s, row)
  run(s, { op: 'warrior', ...imported })
  checkRealm(s)
  assert.equal(s.realm.warrior.plan.fat, 65)
  assert.equal(s.realm.foods[0].fat, 2)
  assert.equal(s.realm.foods[0].kind, 'Drink')
  const day = collect(s)[date]
  assert.equal(day.fat, 20)
  assert.equal(day.kcal, 360)
  assert.equal(day.protein, 80)
  assert.equal(score(day), 75)
  const repeated = from(s, { ...row, steps: 300 })
  assert.equal(repeated.skipped, 1)
  run(s, { op: 'warrior', ...repeated })
  assert.equal(collect(s)[date].steps, 8500)
  assert.equal(s.realm.foods.length, 1)
  run(s, { op: 'food', value: { ...s.realm.foods[0], servings: 1 } })
  assert.equal(collect(s)[date].protein, 40)
  assert.equal(collect(s)[date].kcal, 180)
  assert.equal(season(collect(s), plan, date).xp, 75)
  assert.deepEqual(s.ledger, before)
})
test('Manual calorie totals preserve unknown protein and reject stale imports', () => {
  const s = fresh()
  const revision = s.realm.revision
  const action = { op: 'warrior', ...from(s, { kcal: 450, dietFat: 12 }) }
  run(s, action)
  assert.equal(collect(s)[date].protein, undefined)
  assert.equal(score(collect(s)[date]), 10)
  assert.throws(() => run(s, action, revision))
  assert.equal(s.realm.foods.length, 1)
})
test('Training and Health fill gaps without stacking credits or overriding manual steps', () => {
  const s = fresh()
  s.realm.warrior = initial(date)
  s.realm.warrior.days[date] = { steps: 100, session: 'Recovery' }
  s.training.health = [{ date, steps: 200, sleepMinutes: 450 }]
  s.training.logs = [{ date, mass: 70, waist: 76.2, unit: 'kg' }]
  s.training.history = [{ date }, { date }]
  const row = collect(s)[date]
  assert.deepEqual(row, { weight: 154.32, waist: 30, steps: 100, sleep: 7.5, session: 'Workout' })
  assert.equal(score(row), 35)
})
test('Streaks skip future days, respect gaps and expire after a missed day', () => {
  const rows = {
    '2026-07-01': { steps: 200 },
    '2026-07-02': { steps: 300 },
    '2026-07-05': { review: true },
  }
  assert.equal(season(rows, plan, '2026-07-03').streak, 2)
  const current = season(rows, plan, date)
  assert.equal(current.streak, 0)
  assert.equal(current.best, 2)
  assert.equal(current.xp, 20)
})
test('Malformed data is rejected before import', () => {
  const s = fresh()
  assert.throws(() => from(s, { foods: [{ ...shake, kcal: -1 }] }))
  assert.throws(() => from(s, { sleep: 25 }))
  assert.throws(() => checkWarrior({ plan: { ...plan, protein: 0 }, days: {} }))
  assert.throws(() =>
    transfer(JSON.stringify({ format: 'warrior-1', plan, logs: { '2026-07-05': {} } }), s, date),
  )
  assert.equal(s.realm.warrior, undefined)
})
