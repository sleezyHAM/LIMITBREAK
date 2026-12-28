import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, fresh, totals } from '../src/engine.ts'
import { parseBackup } from '../src/storage.ts'
import { checkTraining } from '../src/training/model.ts'
import { healthProvider, reviewHealth } from '../src/training/health.ts'
import {
  androidBiometricStatus,
  androidSaveFile,
  androidSetBiometricLock,
  androidShareFile,
  androidShareText,
  createAndroidHealthBridge,
  isAndroidHost,
  resetAndroidBridgeForTests,
  setAndroidBackHandler,
  triggerHaptic,
} from '../src/android.ts'

function withMockAndroidHost(handler, fn) {
  const prevWindow = globalThis.window
  const sent = []
  const nativeChannel = {
    onmessage: null,
    postMessage(raw) {
      const msg = JSON.parse(raw)
      sent.push(msg)
      queueMicrotask(async () => {
        try {
          const result = await handler(msg.method, msg.payload)
          nativeChannel.onmessage?.({
            data: JSON.stringify({ id: msg.id, ok: true, result }),
          })
        } catch (err) {
          nativeChannel.onmessage?.({
            data: JSON.stringify({ id: msg.id, ok: false, error: err.message }),
          })
        }
      })
    },
  }
  globalThis.window = { limitbreakNative: nativeChannel }
  resetAndroidBridgeForTests()
  return Promise.resolve()
    .then(() => fn(sent))
    .finally(() => {
      resetAndroidBridgeForTests()
      if (prevWindow === undefined) delete globalThis.window
      else globalThis.window = prevWindow
    })
}

test('Android host bridge routes haptics, biometrics, file save/share, text share and back handler', async () => {
  assert.equal(isAndroidHost(), false)
  assert.equal(healthProvider(), 'Apple Health')

  await withMockAndroidHost(
    (method, payload) => {
      if (method === 'haptic') return { ok: true, pattern: payload.pattern }
      if (method === 'saveFile') return { saved: true }
      if (method === 'shareFile') return { shared: true }
      if (method === 'shareText') return { shared: true }
      if (method === 'biometric.status') return { available: true, enabled: false }
      if (method === 'biometric.set') return { available: true, enabled: !!payload.enabled }
      throw new Error('Unexpected method ' + method)
    },
    async (sent) => {
      assert.equal(isAndroidHost(), true)
      assert.equal(healthProvider(), 'Health Connect')

      triggerHaptic('levelUp')
      assert.deepEqual(await androidSaveFile('backup.json', '{}'), { saved: true })
      assert.deepEqual(await androidShareFile('backup.json', '{}'), { shared: true })
      assert.deepEqual(
        await androidShareText('Invite', 'Join', 'https://limitbreak-ascent.pages.dev/#guild=abc'),
        {
          shared: true,
        },
      )
      assert.deepEqual(await androidBiometricStatus(), { available: true, enabled: false })
      assert.deepEqual(await androidSetBiometricLock(true), { available: true, enabled: true })

      assert.equal(
        sent.some((m) => m.method === 'haptic' && m.payload.pattern === 'levelUp'),
        true,
      )
      assert.equal(
        sent.some((m) => m.method === 'saveFile' && m.payload.name === 'backup.json'),
        true,
      )
      assert.equal(
        sent.some((m) => m.method === 'shareFile' && m.payload.name === 'backup.json'),
        true,
      )

      let handled = false
      setAndroidBackHandler(() => {
        handled = true
        return true
      })
      assert.equal(globalThis.window.__limitbreakAndroidBack(), true)
      assert.equal(handled, true)
    },
  )
})

test('Health Connect bridge imports workouts and summaries, passes backup validation and forgets cleanly', async () => {
  const now = new Date('2026-06-15T14:00:00')
  const started = +new Date('2026-06-14T08:00:00')
  const ended = +new Date('2026-06-14T08:45:00')

  await withMockAndroidHost(
    (method, payload) => {
      if (method === 'health.available') return true
      if (method === 'health.requestRead') return true
      if (method === 'health.read') {
        assert.deepEqual(payload.scopes, ['workouts', 'steps', 'sleep'])
        return {
          workouts: [{ uuid: 'hc-session-01', started, ended, seconds: 2700 }],
          days: [{ date: '2026-06-14', steps: 9240, sleepMinutes: 455 }],
        }
      }
      throw new Error('Unexpected method ' + method)
    },
    async () => {
      const bridge = createAndroidHealthBridge()
      const batch = await reviewHealth(bridge, ['workouts', 'steps', 'sleep'], true, +now)
      assert.equal(batch.workouts.length, 1)
      assert.equal(batch.days.length, 1)

      const s = fresh()
      apply(s, { type: 'training', action: { op: 'import', value: batch } }, now)
      assert.equal(s.training.history.length, 1)
      assert.equal(s.training.history[0].origin, 'Health Connect')
      assert.ok(s.training.history[0].id.startsWith('hc-'))
      assert.equal(totals(s.ledger).xp, 15)
      checkTraining(s.training)

      // Backup validation round-trip must accept Health Connect workouts and summaries.
      const roundTrip = parseBackup(JSON.stringify({ version: 5, save: s }))
      assert.equal(roundTrip.training.history[0].origin, 'Health Connect')
      assert.equal(roundTrip.training.health[0].steps, 9240)

      // Re-importing the same workout deduplicates cleanly.
      apply(s, { type: 'training', action: { op: 'import', value: batch } }, now)
      assert.equal(s.training.history.length, 1)
      assert.equal(totals(s.ledger).xp, 15)

      // Removing imported Health Connect data reverses XP and clears summaries.
      apply(s, { type: 'training', action: { op: 'forgetHealth' } }, now)
      assert.equal(s.training.history.length, 0)
      assert.equal(s.training.health.length, 0)
      assert.equal(totals(s.ledger).xp, 0)
    },
  )
})
