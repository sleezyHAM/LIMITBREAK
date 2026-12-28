import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('test-results/browsers')
const { chromium, webkit, devices } = await import('playwright-core')
const server = process.env.PUBLIC_URL
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4479, strictPort: true } })
const url = process.env.PUBLIC_URL || server.resolvedUrls.local[0]
const pass = 'testing backup 2026'
const opts = { ...devices['iPhone 13'], deviceScaleFactor: 1, reducedMotion: 'reduce' }
let plain, encrypted
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch(engine === webkit ? {} : { channel: 'chrome' })
    let p = await b.newPage(opts)
    const errors = []
    const watch = () => {
      p.on('response', (r) => {
        if (r.status() >= 400 || r.url().includes('/assets/index-'))
          console.log(r.status(), r.url().split('/').at(-1), r.headers()['content-type'])
      })
      p.on('requestfailed', (r) =>
        console.log('request problem', r.url().split('/').at(-1), r.failure()?.errorText),
      )
      p.on('pageerror', (e) => errors.push(e.message))
      p.setDefaultTimeout(9000)
    }
    watch()
    const tap = (name) => p.getByRole('button', { name, exact: true }).first().click()
    const xp = (n) =>
      p
        .locator('.hero .xp b')
        .filter({ hasText: new RegExp('^' + n + '$') })
        .waitFor()
    const text = (t) => p.getByText(t, { exact: true }).first().waitFor()
    const restore = async (n) => {
      await tap('Restore save')
      await xp(n)
      await p.locator('dialog').waitFor({ state: 'hidden' })
    }
    const open = async () => {
      await tap('Settings')
      await tap('Backup & recovery')
      await p.locator('.backup-point').filter({ hasText: 'Latest local save' }).waitFor()
    }
    const point = async (t) => {
      await p.locator('.backup-point').filter({ hasText: t }).first().click()
      await text('Selected copy')
    }
    const field = (name) => p.getByLabel(name, { exact: true })
    const choose = (buffer) =>
      p
        .locator('input[accept*="json"]')
        .setInputFiles({ name: 'copy.json', mimeType: 'application/json', buffer })
    const file = async () => {
      await tap('Prepare backup')
      const ready = p.waitForEvent('download')
      await tap('Download backup')
      return readFileSync(await (await ready).path())
    }
    const inspect = async () =>
      p.evaluate(async () => {
        const req = indexedDB.open('limitbreak')
        const db = await new Promise((ok, no) => {
          req.onsuccess = () => ok(req.result)
          req.onerror = no
        })
        const store = db.transaction('vault').objectStore('vault')
        const all = store.getAll(),
          keys = store.getAllKeys()
        await new Promise((ok) => (keys.onsuccess = ok))
        db.close()
        return Object.fromEntries(keys.result.map((key, i) => [key, all.result[i]]))
      })
    try {
      await p.goto(url)
      await tap('Create character')
      await field('Character name').fill('Steadfast')
      for (const label of [
        'Continue',
        'Build strength',
        'Continue',
        'Continue',
        'Save character',
        'Begin journey',
        'Complete Complete a workout',
      ])
        await tap(label)
      await xp(15)
      await open()
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 })
        assert(
          await p.evaluate(() =>
            [document.documentElement, document.querySelector('dialog')].every(
              (e) => e.scrollWidth <= e.clientWidth + 1,
            ),
          ),
        )
      }
      await p.screenshot({ path: 'test-results/recovery-' + engine.name() + '.png' })
      if (engine === chromium) {
        assert.ok(await field('Encrypt this backup file').isChecked())
        await field('Encrypt this backup file').uncheck()
        plain = await file()
        assert.ok(JSON.parse(plain).checksum)
        const damaged = JSON.parse(plain)
        damaged.save.profile.name = 'Different'
        await choose(Buffer.from(JSON.stringify(damaged)))
        await p.getByText(/Could not verify this file/).waitFor()
        await choose(plain)
        await text('Verified against your current save')
        await tap('Prepare another copy')
        await field('Encrypt this backup file').check()
        await field('File passphrase').fill(pass)
        await field('Repeat file passphrase').fill(pass)
        encrypted = await file()
        assert(!encrypted.toString().includes('Steadfast'))
        await choose(encrypted)
        await field('Backup passphrase').fill('bad')
        await tap('Check encrypted file')
        await p.getByText(/Could not verify this file/).waitFor()
        await field('Backup passphrase').fill(pass)
        await tap('Check encrypted file')
        await text('Verified against your current save')
      }
      await tap('Close')
      if (engine === chromium) await p.locator('main .backup-link').waitFor({ state: 'hidden' })
      await tap('Complete Read for 20 minutes')
      await xp(40)
      if (engine === chromium) {
        await p.clock.setFixedTime(new Date(Date.now() + 8 * 86400000))
        await p.reload()
        await p.locator('main .backup-link').waitFor()
        console.log('PASS weekly in-app reminder after save changed')
      }
      await open()
      await choose(plain)
      await text('Readable copy · different or older save')
      await point('Previous local save')
      await p.getByText(/less XP or fewer/).waitFor()
      await restore(15)
      await open()
      await point('Before last restore')
      await restore(40)
      await p.reload()
      await xp(40)
      console.log(
        'PASS',
        engine.name(),
        'restore points, undo a rollback, stale file preview, persistence',
      )
      if (!process.env.PUBLIC_URL) {
        await p.evaluate(async () => {
          const r = indexedDB.open('limitbreak')
          const db = await new Promise((ok, no) => {
            r.onsuccess = () => ok(r.result)
            r.onerror = no
          })
          const t = db.transaction('player', 'readwrite')
          t.objectStore('player').clear()
          await new Promise((ok) => (t.oncomplete = ok))
          db.close()
        })
        await p.reload()
        await text('Save recovery')
        await p.locator('.backup-point').filter({ hasText: 'Latest local save' }).click()
        await restore(40)
        await text('Steadfast')
        console.log('PASS primary profile missing, recovered from local history')
      }
      await tap('Settings')
      await p.getByText('Protect save with passphrase').click()
      await field('New passphrase').fill(pass)
      await field('Repeat passphrase').fill(pass)
      await tap('Encrypt and lock')
      await field('Save passphrase').fill(pass)
      await tap('Unlock save')
      await xp(40)
      if (engine === chromium) {
        await open()
        const lockedCopy = await file()
        assert(!lockedCopy.toString().includes('Steadfast'))
        await choose(lockedCopy)
        await field('Backup passphrase').fill(pass)
        await tap('Check encrypted file')
        await text('Verified against your current save')
        await tap('Close')
      }
      let stored = await inspect()
      assert(!JSON.stringify(stored).includes('Steadfast'))
      assert(
        Object.entries(stored)
          .filter(([k]) => k.startsWith('checkpoint:'))
          .every(([, v]) => v.mode === 'LIMITBREAK-AES-GCM-1'),
      )
      if (!process.env.PUBLIC_URL) {
        await p.evaluate(async () => {
          const r = indexedDB.open('limitbreak')
          const db = await new Promise((ok, no) => {
            r.onsuccess = () => ok(r.result)
            r.onerror = no
          })
          const t = db.transaction('vault', 'readwrite')
          const v = t.objectStore('vault')
          const read = v.get('sealed')
          read.onsuccess = () => v.put({ ...read.result, data: 'corrupt' }, 'sealed')
          await new Promise((ok) => (t.oncomplete = ok))
          db.close()
        })
        await p.reload()
        await field('Save passphrase').fill(pass)
        await tap('Unlock save')
        await text('Save recovery')
        await p.locator('.backup-point').filter({ hasText: 'Latest local save' }).click()
        await restore(40)
        console.log('PASS damaged encrypted primary recovered after passphrase verification')
      }
      await tap('Complete Finish a focus session')
      await xp(engine === chromium ? 70 : 69)
      await open()
      await point('Previous local save')
      await restore(40)
      await tap('Settings')
      await tap('Delete local data')
      assert.equal(await p.getByRole('button', { name: 'Delete everything' }).isDisabled(), true)
      await field('Type DELETE to confirm').fill('DELETE')
      await tap('Delete everything')
      await xp(0)
      stored = await inspect()
      assert(!Object.keys(stored).some((k) => k.startsWith('checkpoint:')))
      await p.context().close()
      p = await b.newPage(opts)
      watch()
      await p.goto(url)
      await xp(0)
      await tap('Settings')
      await choose(encrypted)
      await field('Backup passphrase').fill(pass)
      await tap('Open backup')
      await restore(15)
      await text('Steadfast')
      await tap('3 Limit Coins, open history')
      await p
        .getByText(/Complete a workout/)
        .first()
        .waitFor()
      await tap('Close')
      await p.evaluate(async () => {
        await navigator.serviceWorker.ready
      })
      await p.waitForFunction(async () => !!(await caches.match('/', { ignoreVary: true })))
      await p.context().setOffline(true)
      await p.reload()
      await xp(15)
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        url,
        engine.name(),
        'encrypted history, deletion, clean-device external restore, XP and coins, offline restart',
      )
    } catch (e) {
      console.log((await p.locator('body').innerText()).slice(-820), errors)
      await p.screenshot({ path: 'test-results/backup-fail-' + engine.name() + '.png' })
      throw e
    } finally {
      await b.close()
    }
  }
} finally {
  await server?.close()
}
