// The example of the registry as it stands, in a process of its own: its model string leads to the
// model of the test, and its call to the API to the stand-in.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test } from 'node:test'

import { api, FULL, KEY, key, queued, sent, step } from './world.ts'

test('the example of the registry runs unchanged', async (t) => {
  const to = 'delivered@test.galantisemail.com'
  const { calls, baseUrl } = await api(t, {
    getCurrentCredential: key(FULL, 'sandbox'),
    sendMessage: () => queued(),
    showMessageTimeline: () => ({ body: { message: sent({ to }), timeline: [step('queued'), step('delivered')] } }),
  })
  const path = (file: string) => fileURLToPath(new URL(file, import.meta.url))
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['--import', path('example-world.ts'), path('../examples/registry.ts')],
    { env: { PATH: process.env.PATH, GALANTIS_API_KEY: KEY, STAND_IN: baseUrl } },
  )
  assert.match(stdout, /^Yes: It arrived/)
  assert.equal(calls.find(({ name }) => name === 'sendMessage')?.body.to, to)
})
