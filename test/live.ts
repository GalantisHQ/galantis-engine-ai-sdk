// The tools against the real API, on a test environment, with a sandbox key. Not part of `npm test`.
//   GALANTIS_TEST_KEY=... GALANTIS_TEST_API=https://<host of a test environment> npm run live
// It stops before the first email when the key is not a sandbox key, refuses the address of
// production, writes only to the sandbox's own recipients and never prints the key.
import { Galantis } from 'galantis'

import { galantisTools } from '../dist/index.js'

const { GALANTIS_TEST_KEY: apiKey, GALANTIS_TEST_API: api } = process.env
const stop = (words: string): never => {
  console.error(words)
  process.exit(1)
}
if (!apiKey || !api) stop('Set GALANTIS_TEST_KEY to a sandbox key, and GALANTIS_TEST_API to the address of a test environment.')
const baseUrl = new URL(api!).origin
const { hostname } = new URL(baseUrl)
if (/(^|\.)galantis\.com$/.test(hostname) && !/(^|-|\.)(dev|staging)\./.test(hostname)) stop('This is the address of production. Name a test environment.')

const client = new Galantis({ apiKey, baseUrl })
const { environment } = await client.apiKeys.getCurrent()
if (environment !== 'sandbox') stop(`The key is a ${environment} key. This check sends with a sandbox key alone.`)

const tools = await galantisTools({ client })
const call = async (name: string, input: object): Promise<any> => {
  const given = (tools as any)[name] ?? stop(`This key has no ${name}. Use a sandbox key with full access.`)
  return given.execute(input, { toolCallId: name, messages: [] })
}
let red = 0
const hold = (what: string, yes: boolean, seen: unknown) => {
  if (!yes) red += 1
  console.log(`${yes ? 'green' : 'RED  '}  ${what}: ${JSON.stringify(seen).replaceAll(apiKey!, '(key)').slice(0, 300)}`)
}
const email = (to: string) => ({ to, subject: `Live check ${stamp}`, text: 'A check of the tools for the AI SDK.', category: 'transactional' })
const stamp = Date.now()
/** A test environment can take minutes for its answer, longer than the tool waits. So the question is asked again, and the time is told. */
const settled = async (id: string) => {
  const since = Date.now()
  for (;;) {
    const seen = await call('readEmailSteps', { id })
    const seconds = Math.round((Date.now() - since) / 1000)
    if (seen.arrived !== 'not yet' || seconds > 240) return { arrived: seen.arrived, after_seconds: seconds, ...seen }
    await new Promise((done) => setTimeout(done, 5000))
  }
}

const first = await call('sendEmail', email('delivered@test.galantisemail.com'))
hold('an email is queued', first.outcome === 'queued', first)
const again = await call('sendEmail', email('delivered@test.galantisemail.com'))
hold('the same email again is the same one', again.id === first.id, again)
const found = await call('findEmail', { to: 'delivered@test.galantisemail.com' })
hold('it is found', found.emails?.some(({ id }: { id: string }) => id === first.id), found)
const bounced = await call('sendEmail', email('bounced@test.galantisemail.com'))
const [read, why] = await Promise.all([settled(first.id), settled(bounced.id)])
hold('it arrived', read.arrived === 'yes', read)
hold('a bounced email did not arrive', why.arrived === 'no' && Boolean(why.reason), why)
const refusal = await call('sendEmail', email('suppressed@test.galantisemail.com'))
hold('a suppressed address is refused, with what to do', refusal.outcome === 'refused' && Boolean(refusal.what_to_do), refusal)
process.exitCode = red ? 1 : 0
