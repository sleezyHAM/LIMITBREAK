import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { connect } from 'node:net'
import { apply, fresh, totals, day } from '../src/engine.ts'
import { boardStats, emptyBoard, modifyBoard, validateBoard } from '../src/duties.ts'
import { parseBackup } from '../src/storage.ts'
import { blankSubject } from '../src/knowledge/model.ts'
import { plannerMiddleware } from '../server/planner.mjs'

test('Daily Five keeps a previously completed repeating task visible when switched to one-time', () => {
  const board = emptyBoard()
  const day1 = '2026-06-01'
  const day2 = '2026-06-02'
  const day3 = '2026-06-03'

  modifyBoard(
    board,
    { op: 'duty', mode: 'add', id: 'chore-1', date: day1, title: 'Take out trash', daily: true },
    day1,
    Date.parse(day1 + 'T09:00:00Z'),
  )
  modifyBoard(
    board,
    { op: 'duty', mode: 'check', id: 'chore-1', date: day1 },
    day1,
    Date.parse(day1 + 'T10:00:00Z'),
  )
  validateBoard(board)

  // Switch the previously completed daily task to one-time on day 2.
  modifyBoard(
    board,
    { op: 'duty', mode: 'edit', id: 'chore-1', date: day2, title: 'Take out trash', daily: false },
    day2,
    Date.parse(day2 + 'T09:00:00Z'),
  )
  validateBoard(board)

  const statsDay2 = boardStats(board, day2)
  assert.equal(statsDay2.tasks.length, 1)
  assert.equal(statsDay2.tasks[0].id, 'chore-1')
  assert.equal(statsDay2.done.has('chore-1'), false)

  // Complete it on day 2, verify it stays shown on day 2 and retires on day 3.
  modifyBoard(
    board,
    { op: 'duty', mode: 'check', id: 'chore-1', date: day2 },
    day2,
    Date.parse(day2 + 'T11:00:00Z'),
  )
  validateBoard(board)
  assert.equal(boardStats(board, day2).tasks.length, 1)
  assert.equal(boardStats(board, day2).done.has('chore-1'), true)
  assert.equal(boardStats(board, day3).tasks.length, 0)
})

test('totals resolves undo references by entry id on date-filtered ledger slices', () => {
  const s = fresh()
  const sub = { ...blankSubject(), id: 'sub-math', name: 'Algebra' }
  const d1 = new Date('2026-06-01T10:00:00')
  const d2 = new Date('2026-06-08T10:00:00')

  apply(s, { type: 'learning', revision: 0, action: { op: 'subject', subject: sub } }, d1)
  apply(s, { type: 'log', item: 'workout', source: day(d1) + '/workout' }, d1)
  apply(s, { type: 'log', item: 'study', source: day(d2) + '/study', subjectId: sub.id }, d2)
  const studyEntry = s.ledger.at(-1)
  assert.equal(studyEntry.subject, sub.id)
  apply(s, { type: 'undo', id: studyEntry.id }, d2)

  // Slice only week 2 entries (indices no longer match global tx-N numbers).
  const week2 = s.ledger.filter((e) => e.day >= '2026-06-08')
  assert.equal(week2.length, 2)
  const sliceTotals = totals(week2)
  assert.equal(sliceTotals.xp, 0)
  assert.equal(sliceTotals.subjects['subject/' + sub.id], 0)
})

test('profile command rejects NaN caps, invalid rest dates and oversized names before save', () => {
  const s = fresh()
  const now = new Date('2026-06-01T10:00:00')
  assert.throws(() =>
    apply(s, { type: 'profile', profile: { ...s.profile, grace: Number.NaN } }, now),
  )
  assert.throws(() => apply(s, { type: 'profile', profile: { ...s.profile, dayCap: -5 } }, now))
  assert.throws(() => apply(s, { type: 'profile', profile: { ...s.profile, weekCap: 1.5 } }, now))
  assert.throws(() =>
    apply(s, { type: 'profile', profile: { ...s.profile, name: 'x'.repeat(33) } }, now),
  )
  assert.throws(() =>
    apply(
      s,
      {
        type: 'profile',
        profile: { ...s.profile, rests: [{ from: '2026-06-10', to: '2026-06-05' }] },
      },
      now,
    ),
  )
  assert.throws(() =>
    apply(
      s,
      {
        type: 'profile',
        profile: { ...s.profile, rests: [{ from: '2026-02-30', to: '2026-02-30' }] },
      },
      now,
    ),
  )

  // Valid update persists and passes strict backup validation.
  apply(
    s,
    {
      type: 'profile',
      profile: {
        ...s.profile,
        name: 'Ranger',
        grace: 12,
        dayCap: 25,
        weekCap: 200,
        rests: [{ from: '2026-06-05', to: '2026-06-06' }],
      },
    },
    now,
  )
  const parsed = parseBackup(JSON.stringify({ version: 5, save: s }))
  assert.equal(parsed.profile.name, 'Ranger')
  assert.equal(parsed.profile.grace, 12)
})

test('plannerMiddleware handles split multi-byte UTF-8 chunks and client aborts safely', async (t) => {
  let received = ''
  const middleware = plannerMiddleware(
    async (prompt, signal) => {
      received = prompt
      if (prompt.includes('ABORT_ME')) {
        await new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')))
        })
      }
      return {
        title: 'Plan',
        milestones: [
          {
            title: 'One',
            firstAction: 'Do A',
            secondAction: 'Do B',
            priority: 'High',
            hours: 2,
            dependsOn: 0,
          },
        ],
      }
    },
    () => true,
  )
  const server = createServer((req, res) => middleware(req, res, () => res.end()))
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  t.after(() => {
    server.closeAllConnections?.()
    server.close()
  })
  const { port } = server.address()

  // Send a JSON payload split right across a 4-byte UTF-8 emoji sequence.
  const payload = Buffer.from(
    JSON.stringify({
      goal: 'Ship app 🚀 with clean UTF-8',
      answers: '5h',
      previous: '',
      revision: '',
      consent: true,
    }),
    'utf8',
  )
  const splitAt = payload.indexOf(0xf0) + 2
  const rawResponse = await new Promise((resolve, reject) => {
    const sock = connect(port, '127.0.0.1', () => {
      sock.write(
        `POST /api/quest-builder HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${port}\r\n` +
          `Origin: http://127.0.0.1:${port}\r\n` +
          `Content-Type: application/json\r\n` +
          `Content-Length: ${payload.length}\r\n` +
          `Connection: close\r\n\r\n`,
      )
      sock.write(payload.subarray(0, splitAt))
      setTimeout(() => sock.write(payload.subarray(splitAt)), 15)
    })
    let data = ''
    sock.on('data', (d) => (data += d.toString('utf8')))
    sock.on('end', () => resolve(data))
    sock.on('error', reject)
  })
  assert.match(rawResponse, /^HTTP\/1\.1 200 /)
  assert.ok(received.includes('🚀'))

  // Client abort during inference must not crash the server or leave it stuck busy.
  const ctrl = new AbortController()
  const aborted = fetch(`http://127.0.0.1:${port}/api/quest-builder`, {
    method: 'POST',
    headers: {
      origin: `http://127.0.0.1:${port}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      goal: 'ABORT_ME',
      answers: '1h',
      previous: '',
      revision: '',
      consent: true,
    }),
    signal: ctrl.signal,
  })
  setTimeout(() => ctrl.abort(), 30)
  await assert.rejects(aborted)
  await new Promise((r) => setTimeout(r, 40))

  const followUp = await fetch(`http://127.0.0.1:${port}/api/quest-builder`, {
    method: 'POST',
    headers: {
      origin: `http://127.0.0.1:${port}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      goal: 'Follow up',
      answers: '2h',
      previous: '',
      revision: '',
      consent: true,
    }),
  })
  assert.equal(followUp.status, 200)
})
