// Privacy and batching tests for the Same Building backend, run against the LOCAL stack.
//
//   aws amplifygen3 local run          # stack up, migrations applied
//   node --test tests/privacy.test.mjs  # or: npm run test:privacy
//
// Test users are created the aws-amplify skill's way (`aws amplifygen3 local backend user
// create --email-verified`, password on stdin), signed in through the client SDK, and
// deleted at the end together with the test building (deleted by its key).
// Every access check goes through the Data API as anon or as a signed-in user;
// only the schema/storage checks at the end use `local db query` (admin, bypasses RLS).

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createClient } from '@aws-amplifygen3/backend-client-js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const localCfg = JSON.parse(readFileSync(path.join(ROOT, 'amplify.local.json'), 'utf8'))
const URL = process.env.AMPLIFY_BACKEND_URL ?? localCfg.local?.endpoint
const KEY = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? 'hpk_v1.local'
if (!URL) throw new Error('No local.endpoint in amplify.local.json: run `aws amplifygen3 local run` first')
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(URL)) throw new Error(`Refusing to run against a non-local backend: ${URL}`)

// ---------------------------------------------------------------- helpers
const cli = (args, input) =>
  execFileSync('aws', ['amplifygen3', 'local', ...args], { cwd: ROOT, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] })
const sql = (q) => JSON.parse(cli(['db', 'query', q, '--output', 'json']))

const RUN = randomBytes(4).toString('hex')
const createdEmails = []
let testBuildingId = null
const extraBuildingIds = []

async function makeUser(label) {
  const email = `sb-test-${RUN}-${label}@example.com`
  const password = randomBytes(18).toString('base64url')
  cli(['backend', 'user', 'create', '--email', email, '--email-verified'], password)
  createdEmails.push(email)
  const client = createClient(URL, KEY)
  const { data, error } = await client.auth.signIn.email({ email, password })
  assert.equal(error, null, `sign-in ${label}: ${error?.message}`)
  return { label, email, id: data.user.id, client }
}

const rpcOk = async (client, fn, args) => {
  const { data, error } = await client.rpc(fn, args)
  assert.equal(error, null, `${fn} failed: ${JSON.stringify(error)}`)
  return data
}
const rpcFails = async (client, fn, args, re) => {
  const { data, error } = await client.rpc(fn, args)
  assert.ok(error, `${fn} should have failed but returned ${JSON.stringify(data)}`)
  if (re) assert.match(error.message ?? '', re)
  return error
}
const selectDenied = async (client, table) => {
  const { data, error } = await client.from(table).select('*')
  assert.ok(error, `select from ${table} should be denied, got ${JSON.stringify(data)}`)
  assert.equal(error.code, '42501', `${table}: ${JSON.stringify(error)}`)
}

const GUIDELINE = 1.9 // Ontario 2027 (guideline_2027 migration)

// Reference implementation of the banding + percentile_disc rules (for expected values).
const rentBand = (r) => Math.floor(r / 100) * 100
const incPct = (c, n) => ((n - c) / c) * 100
const incBand = (c, n) => Math.floor(incPct(c, n) + 1e-9)
const disc = (xs, p) => [...xs].sort((a, b) => a - b)[Math.ceil(p * xs.length) - 1]
function expectedSnapshot(rows) {
  const r = rows.map(([c]) => rentBand(c))
  const i = rows.map(([c, n]) => incBand(c, n))
  return {
    n: rows.length,
    median_rent_band: disc(r, 0.5),
    q1_increase_band: disc(i, 0.25),
    median_increase_band: disc(i, 0.5),
    q3_increase_band: disc(i, 0.75),
    above_guideline: rows.filter(([c, n]) => incPct(c, n) > GUIDELINE + 1e-9).length,
  }
}
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const STAT_KEYS = ['n', 'median_rent_band', 'q1_increase_band', 'median_increase_band', 'q3_increase_band', 'above_guideline']

// current rent, new rent, bedrooms — one per member, in submission order
const RENTS = [
  [2000, 2038, 1], // +1.90%  (exactly the guideline: NOT above)
  [2150, 2250, 2], // +4.65%
  [1800, 1840, 1], // +2.22%
  [2500, 2545, 2], // +1.80%
  [2300, 2415, 3], // +5.00%
  [1990, 2100, 1], // +5.53%
  [2600, 2650, 2], // +1.92%  (band 1 too, but above)
  [2050, 2200, 0], // +7.32%
]

// ---------------------------------------------------------------- fixtures
const anon = createClient(URL, KEY)
let members = [] // m[0] creates the building, all 8 join and submit
let extras = [] // 4 more, only for the buildings of the high-water-mark tests
let outsider
let inviteCode
const withdrawCodes = []

before(async () => {
  for (let i = 0; i < RENTS.length; i++) members.push(await makeUser(`m${i + 1}`))
  outsider = await makeUser('outsider')
  for (let i = 0; i < 4; i++) extras.push(await makeUser(`x${i + 1}`))
})

after(async () => {
  for (const id of [testBuildingId, ...extraBuildingIds]) {
    if (id != null) sql(`delete from public.buildings where id = ${Number(id)}`) // cascades to its rows
  }
  for (const email of createdEmails) {
    try { cli(['backend', 'user', 'delete', '--email', email, '--yes']) } catch (e) { console.error(`could not delete ${email}: ${e.message}`) }
  }
  console.log(`cleaned up: buildings ${[testBuildingId, ...extraBuildingIds].join(', ')}, users ${createdEmails.join(', ')}`)
})

// ---------------------------------------------------------------- anon
test('anon can call demo_preview; visitor becomes the 5th and the summary unlocks', async () => {
  const p = await rpcOk(anon, 'demo_preview', { current_rent: 2100, new_rent: 2200, bedrooms: 1 })
  assert.equal(p.sample_data, true)
  assert.equal(p.building.name, '88 Cedar Row')
  assert.equal(p.building.is_demo, true)
  assert.equal(p.status, 'unlocked')
  assert.equal(p.n_submitted, 5)
  assert.equal(Number(p.guideline_pct), GUIDELINE)
  assert.deepEqual(p.your_bands, { rent_band: 2100, increase_band: 4, above_guideline: true })
  // demo rows: increase bands 4,1,5,1 ; rent bands 1900,2200,2400,1700 ; 2 above
  assert.deepEqual(pick(p.snapshot, STAT_KEYS), {
    n: 5, median_rent_band: 2100, q1_increase_band: 1, median_increase_band: 4, q3_increase_band: 4, above_guideline: 3,
  })
  for (const k of Object.keys(p.snapshot)) assert.doesNotMatch(k, /min|max/i, `snapshot exposes ${k}`)
})

test('the sample notice (2150 -> 2245) shows 3 of 5 above the guideline', async () => {
  const p = await rpcOk(anon, 'demo_preview', { current_rent: 2150, new_rent: 2245, bedrooms: 1 })
  assert.deepEqual(p.your_bands, { rent_band: 2100, increase_band: 4, above_guideline: true })
  assert.equal(p.snapshot.above_guideline, 3)
})

test('exactly the guideline is not above it; one cent more is', async () => {
  const exact = await rpcOk(anon, 'demo_preview', { current_rent: 2000, new_rent: 2038, bedrooms: 1 })
  assert.deepEqual(exact.your_bands, { rent_band: 2000, increase_band: 1, above_guideline: false })
  const over = await rpcOk(anon, 'demo_preview', { current_rent: 2000, new_rent: 2038.01, bedrooms: 1 })
  assert.deepEqual(over.your_bands, { rent_band: 2000, increase_band: 1, above_guideline: true })
})

test('demo_preview stores nothing (calling it repeatedly is always the 5th)', async () => {
  for (let i = 0; i < 3; i++) {
    const p = await rpcOk(anon, 'demo_preview', { current_rent: 1500 + i * 100, new_rent: 1600 + i * 100, bedrooms: 0 })
    assert.equal(p.n_submitted, 5)
  }
  const [row] = sql(`select count(*) as n from public.submissions s join public.buildings b on b.id = s.building_id where b.is_demo`)
  assert.equal(row.n, '4')
})

test('demo_preview rejects nonsense input', async () => {
  await rpcFails(anon, 'demo_preview', { current_rent: 0, new_rent: 2000, bedrooms: 1 })
  await rpcFails(anon, 'demo_preview', { current_rent: 2000, new_rent: 2100, bedrooms: 9 })
})

test('anon cannot read submissions, memberships, buildings or summaries', async () => {
  for (const t of ['submissions', 'memberships', 'buildings', 'summaries']) await selectDenied(anon, t)
})

test('anon cannot call the member functions', async () => {
  await rpcFails(anon, 'create_building', { name: 'x', city: 'y', declared_units: 10 })
  await rpcFails(anon, 'join_building', { invite_code: 'sb-nope' })
  await rpcFails(anon, 'get_summary', { building_id: 1 })
  await rpcFails(anon, 'submit_rent', { building_id: 1, current_rent: 2000, new_rent: 2100, bedrooms: 1 })
  await rpcFails(anon, 'withdraw_submission', { withdraw_code: 'wd-nope' })
})

// ---------------------------------------------------------------- building + memberships
test('create_building returns the invite code once and stores only its hash', async () => {
  const r = await rpcOk(members[0].client, 'create_building', { name: `Test Tower ${RUN}`, city: 'Toronto', declared_units: 6 })
  testBuildingId = r.building_id
  inviteCode = r.invite_code
  assert.match(inviteCode, /^sb-[0-9a-f]{32}$/)

  const { data, error } = await members[0].client.from('buildings').select('id, name, city, declared_units, k, is_demo').eq('id', testBuildingId)
  assert.equal(error, null)
  assert.deepEqual(data, [{ id: testBuildingId, name: `Test Tower ${RUN}`, city: 'Toronto', declared_units: 6, k: 5, is_demo: false }])
  // the hash, the creator id and the high-water mark are not served, even to members
  for (const col of ['invite_code_hash', 'created_by', 'published_n']) {
    const res = await members[0].client.from('buildings').select(col)
    assert.equal(res.error?.code, '42501', `${col} should not be readable`)
  }
  const [row] = sql(`select invite_code_hash from public.buildings where id = ${Number(testBuildingId)}`)
  assert.notEqual(row.invite_code_hash, inviteCode)
  assert.match(row.invite_code_hash, /^[0-9a-f]{64}$/)
})

test('join_building: wrong code fails, right code joins', async () => {
  await rpcFails(outsider.client, 'join_building', { invite_code: 'sb-00000000000000000000000000000000' }, /invalid invite code/)
  for (const m of members.slice(1)) {
    const r = await rpcOk(m.client, 'join_building', { invite_code: inviteCode })
    assert.equal(r.building_id, testBuildingId)
  }
})

test('the demo building cannot be joined or read by signed-in users', async () => {
  const { data } = await outsider.client.from('buildings').select('id').eq('is_demo', true)
  assert.deepEqual(data, [])
})

test("user A cannot read B's membership (own row only)", async () => {
  const [a, b] = members
  const { data, error } = await a.client.from('memberships').select('building_id, user_id, has_submitted')
  assert.equal(error, null)
  assert.deepEqual(data, [{ building_id: testBuildingId, user_id: a.id, has_submitted: false }])
  const other = await a.client.from('memberships').select('*').eq('user_id', b.id)
  assert.equal(other.error, null)
  assert.deepEqual(other.data, [])
})

test('an outsider sees nothing of the building', async () => {
  assert.deepEqual((await outsider.client.from('buildings').select('id').eq('id', testBuildingId)).data, [])
  assert.deepEqual((await outsider.client.from('summaries').select('*')).data, [])
  assert.deepEqual((await outsider.client.from('memberships').select('*')).data, [])
  await rpcFails(outsider.client, 'get_summary', { building_id: testBuildingId }, /not a member/)
  await rpcFails(outsider.client, 'submit_rent', { building_id: testBuildingId, current_rent: 2000, new_rent: 2100, bedrooms: 1 }, /not a member/)
})

test('nobody can select from (or write to) submissions via the Data API', async () => {
  await selectDenied(anon, 'submissions')
  await selectDenied(members[0].client, 'submissions')
  await selectDenied(outsider.client, 'submissions')
  const ins = await members[0].client.from('submissions').insert({ building_id: testBuildingId, rent_band: 0, increase_band: 0, above_guideline: false, bedrooms: 0 })
  assert.ok(ins.error, 'insert into submissions must fail')
  const upd = await members[0].client.from('memberships').update({ has_submitted: false }).eq('user_id', members[0].id).select()
  assert.ok(upd.error, 'members must not be able to reset has_submitted')
})

// ---------------------------------------------------------------- submissions + batching
const submit = (m, [c, n, b]) => rpcOk(m.client, 'submit_rent', { building_id: testBuildingId, current_rent: c, new_rent: n, bedrooms: b })
const summary = (m = members[0]) => rpcOk(m.client, 'get_summary', { building_id: testBuildingId })

test('summary is locked with 4 submissions', async () => {
  for (let i = 0; i < 4; i++) {
    const r = await submit(members[i], RENTS[i])
    assert.match(r.withdraw_code, /^wd-[0-9a-f]{32}$/)
    withdrawCodes.push(r.withdraw_code)
  }
  const s = await summary()
  assert.equal(s.status, 'locked')
  assert.equal(s.n_submitted, 4)
  assert.equal(s.k, 5)
  assert.equal(s.next_update_at, 5)
  assert.equal(s.snapshot, undefined)
  assert.deepEqual((await members[0].client.from('summaries').select('*')).data, [])
  // own membership now says has_submitted, and only that
  const { data } = await members[0].client.from('memberships').select('has_submitted')
  assert.deepEqual(data, [{ has_submitted: true }])
})

let snapAt5
test('summary unlocks at 5', async () => {
  withdrawCodes.push((await submit(members[4], RENTS[4])).withdraw_code)
  const s = await summary(members[3])
  assert.equal(s.status, 'unlocked')
  assert.equal(s.n_submitted, 5)
  assert.equal(s.next_update_at, 8)
  assert.equal(s.exceeds_declared_units, false)
  assert.deepEqual(pick(s.snapshot, STAT_KEYS), expectedSnapshot(RENTS.slice(0, 5)))
  for (const k of Object.keys(s.snapshot)) assert.doesNotMatch(k, /min|max/i, `snapshot exposes ${k}`)
  snapAt5 = s.snapshot
  const { data } = await members[1].client.from('summaries').select('n')
  assert.deepEqual(data, [{ n: 5 }])
})

test('a 6th and 7th submission do not change the snapshot', async () => {
  withdrawCodes.push((await submit(members[5], RENTS[5])).withdraw_code)
  const frozen = (snap) => ({ ...pick(snap, STAT_KEYS), published_at: snap.published_at })
  assert.deepEqual(frozen((await summary()).snapshot), frozen(snapAt5))
  withdrawCodes.push((await submit(members[6], RENTS[6])).withdraw_code)
  const s = await summary()
  assert.equal(s.n_submitted, 7)
  // statistics and publish time stay frozen; only the live over-count flag may change
  assert.deepEqual(frozen(s.snapshot), frozen(snapAt5), 'statistics must not change before the 8th')
  // 7 submissions > 6 declared units: flag is shown even between thresholds
  assert.equal(s.exceeds_declared_units, true)
})

test('the snapshot is recomputed at 8', async () => {
  withdrawCodes.push((await submit(members[7], RENTS[7])).withdraw_code)
  const s = await summary()
  assert.equal(s.n_submitted, 8)
  assert.equal(s.next_update_at, 12)
  assert.deepEqual(pick(s.snapshot, STAT_KEYS), expectedSnapshot(RENTS))
  assert.notEqual(s.snapshot.published_at, snapAt5.published_at)
  assert.equal(s.snapshot.exceeds_declared_units, true)
})

test('a second submit by the same member fails', async () => {
  await rpcFails(members[0].client, 'submit_rent', { building_id: testBuildingId, current_rent: 2000, new_rent: 2500, bedrooms: 1 }, /already submitted/)
  assert.equal((await summary()).n_submitted, 8)
})

test('withdraw works with the code (and only for members, only once)', async () => {
  const code = withdrawCodes[7]
  await rpcFails(outsider.client, 'withdraw_submission', { withdraw_code: code }, /invalid withdraw code/)
  await rpcFails(members[7].client, 'withdraw_submission', { withdraw_code: 'wd-00000000000000000000000000000000' }, /invalid withdraw code/)
  assert.equal((await summary()).n_submitted, 8)

  const r = await rpcOk(members[7].client, 'withdraw_submission', { withdraw_code: code })
  assert.deepEqual(r, { withdrawn: true, building_id: testBuildingId })
  const s = await summary()
  assert.equal(s.n_submitted, 7)
  assert.equal(s.snapshot.n, 8, '7 is not a threshold: the snapshot is not recomputed')

  await rpcFails(members[7].client, 'withdraw_submission', { withdraw_code: code }, /invalid withdraw code/)
  // withdrawing does not re-open submitting (the code is not linked to an account)
  await rpcFails(members[7].client, 'submit_rent', { building_id: testBuildingId, current_rent: 2050, new_rent: 2100, bedrooms: 0 }, /already submitted/)
})

test('falling below k locks the building again', async () => {
  // withdraw down to 4 (7 -> 4): the snapshot is removed
  for (const code of withdrawCodes.slice(4, 7)) await rpcOk(members[0].client, 'withdraw_submission', { withdraw_code: code })
  const s = await summary()
  assert.equal(s.status, 'locked')
  assert.equal(s.n_submitted, 4)
  assert.equal(s.next_update_at, 12, 'it already published at 8, so it unlocks again only at 12')
})

// ---------------------------------------------------------------- high-water mark (swap attack)
// Each test has its own building; members[0] creates it, the others join and submit in order.
async function newBuilding(label, people) {
  const r = await rpcOk(people[0].client, 'create_building', { name: `${label} ${RUN}`, city: 'Toronto', declared_units: 30 })
  extraBuildingIds.push(r.building_id)
  for (const p of people.slice(1)) await rpcOk(p.client, 'join_building', { invite_code: r.invite_code })
  return {
    share: (p, [c, n, b]) => rpcOk(p.client, 'submit_rent', { building_id: r.building_id, current_rent: c, new_rent: n, bedrooms: b }),
    summary: () => rpcOk(people[0].client, 'get_summary', { building_id: r.building_id }),
    storedRow: async () => {
      const { data, error } = await people[0].client.from('summaries').select('*').eq('building_id', r.building_id)
      assert.equal(error, null)
      return data
    },
  }
}
// The newcomer in the swap tests: far from everyone else, so a recomputed snapshot would differ.
const NEWCOMER = [3000, 3600, 3] // +20%

test('normal path: 5 -> 8 -> 12 each publish, nothing in between does', async () => {
  const people = [...members, ...extras]
  const b = await newBuilding('Normal Path', people)
  const rents = people.map((_, i) => RENTS[i % RENTS.length])
  let shown = null
  for (let i = 0; i < people.length; i++) {
    await b.share(people[i], rents[i])
    const n = i + 1
    if ([5, 8, 12].includes(n)) shown = expectedSnapshot(rents.slice(0, n))
    const s = await b.summary()
    assert.equal(s.status, shown ? 'unlocked' : 'locked', `at ${n}`)
    assert.equal(s.next_update_at, n < 5 ? 5 : n < 8 ? 8 : n < 12 ? 12 : 16, `at ${n}`)
    if (shown) assert.deepEqual(pick(s.snapshot, STAT_KEYS), shown, `at ${n}`)
  }
})

test('swap attack at 8: withdraw, then a new member submits: the snapshot does not change', async () => {
  const b = await newBuilding('Swap At Eight', [...members, ...extras.slice(0, 1)])
  const codes = []
  for (let i = 0; i < 8; i++) codes.push((await b.share(members[i], RENTS[i])).withdraw_code)
  const before = await b.storedRow()
  assert.equal(before.length, 1)
  assert.equal(before[0].n, 8)

  await rpcOk(members[2].client, 'withdraw_submission', { withdraw_code: codes[2] }) // 8 -> 7
  assert.deepEqual(await b.storedRow(), before)
  await b.share(extras[0], NEWCOMER) // 7 -> 8
  const s = await b.summary()
  assert.equal(s.n_submitted, 8)
  assert.equal(s.next_update_at, 12)
  // the whole row, published_at included: not even republished with the same numbers
  assert.deepEqual(await b.storedRow(), before, 'the snapshot must not be recomputed at 8 again')
  // and the swap would have been visible, so this test can fail
  const swapped = RENTS.filter((_, i) => i !== 2).concat([NEWCOMER])
  assert.notDeepEqual(expectedSnapshot(swapped), expectedSnapshot(RENTS))
})

test('swap attack at k: below 5 and back to 5 stays locked, until 8', async () => {
  const people = [...members, ...extras.slice(0, 1)] // 9 people: one withdraws, so the count can reach 8
  const b = await newBuilding('Swap At Five', people)
  const codes = []
  for (let i = 0; i < 5; i++) codes.push((await b.share(people[i], RENTS[i])).withdraw_code)
  assert.equal((await b.summary()).status, 'unlocked')

  await rpcOk(people[1].client, 'withdraw_submission', { withdraw_code: codes[1] }) // 5 -> 4
  assert.equal((await b.summary()).status, 'locked')

  const later = [NEWCOMER, RENTS[5], RENTS[6], RENTS[7]]
  for (const [i, n] of [5, 6, 7].entries()) {
    await b.share(people[5 + i], later[i])
    const s = await b.summary()
    assert.equal(s.n_submitted, n)
    assert.equal(s.status, 'locked', `still locked at ${n}`)
    assert.equal(s.snapshot, undefined)
    assert.equal(s.next_update_at, 8)
    assert.deepEqual(await b.storedRow(), [])
  }
  await b.share(people[8], later[3]) // 8
  const s = await b.summary()
  assert.equal(s.status, 'unlocked')
  assert.equal(s.next_update_at, 12)
  assert.deepEqual(pick(s.snapshot, STAT_KEYS), expectedSnapshot([RENTS[0], RENTS[2], RENTS[3], RENTS[4], ...later]))
})

// ---------------------------------------------------------------- storage (admin view)
test('submissions has no user id or timestamp column; only bands and hashes are stored', () => {
  const cols = sql(`select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'submissions' order by ordinal_position`)
  assert.deepEqual(cols.map((c) => c.column_name), ['id', 'building_id', 'rent_band', 'increase_band', 'above_guideline', 'bedrooms', 'withdraw_hash'])
  assert.ok(!cols.some((c) => /timestamp|date|time/.test(c.data_type)))
  const rows = sql(`select rent_band, increase_band, withdraw_hash from public.submissions where building_id = ${Number(testBuildingId)}`)
  assert.equal(rows.length, 4)
  for (const r of rows) {
    assert.equal(Number(r.rent_band) % 100, 0)
    assert.ok(Number.isInteger(Number(r.increase_band)))
    assert.match(r.withdraw_hash, /^[0-9a-f]{64}$/)
    assert.ok(!withdrawCodes.includes(r.withdraw_hash))
  }
})

test('row level security is on for every public table', () => {
  const rows = sql(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`)
  assert.deepEqual(rows.map((r) => r.relname), ['buildings', 'memberships', 'settings', 'submissions', 'summaries'])
  for (const r of rows) assert.ok(['t', 'true', true].includes(r.relrowsecurity), `${r.relname} has RLS off`)
})
