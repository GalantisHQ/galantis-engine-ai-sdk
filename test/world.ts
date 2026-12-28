// A stand-in for the API that holds each request, and each answer it gives, against `contract.json`,
// and a model that says what the test tells it to. The tools run through the real package `ai`.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { buffer } from 'node:stream/consumers'
import type { TestContext } from 'node:test'

import { MockLanguageModelV4 } from 'ai/test'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { Galantis } from 'galantis'

type Json = Record<string, any>
export type Call = { name: string; id: string | undefined; query: Json; body: any; key: string | undefined }
export type Answer = { status?: number; body: Json; headers?: Record<string, string> }
export type Answers = Record<string, (call: Call, times: number) => Answer>

const contract: Json = JSON.parse(readFileSync(new URL('contract.json', import.meta.url), 'utf8'))
const ajv = new Ajv2020({ strict: false, validateFormats: false })

const fits = (what: string, schema: Json, value: unknown) => {
  const check = ajv.compile({ ...schema, $defs: contract.$defs })
  if (!check(value)) throw new Error(`${what}: ${ajv.errorsText(check.errors)}`)
}

/** Has the form of a key and opens nothing. */
export const KEY = 'gk_eu1_0199a1b2-3c4d-7e5f-8a9b-0c1d2e3f4a5b.not-a-key'
export const ID = '0199a1b2-3c4d-7e5f-8a9b-0c1d2e3f4a90'
export const OTHER = '0199a1b2-3c4d-7e5f-8a9b-0c1d2e3f4a91'

/** `answers` says per operation what the API answers, and `calls` keeps what it was asked. */
export async function api(t: Pick<TestContext, 'after'>, answers: Answers) {
  const calls: Call[] = []
  const faults: string[] = []
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? '', 'http://api')
      if (!url.pathname.startsWith('/api/v1/')) throw new Error(`Not the API: ${url.pathname}`)
      const path = url.pathname.slice('/api/v1'.length)
      const [name, one, match] = Object.entries<Json>(contract.operations)
        .filter(([, each]) => each.method === request.method)
        .map(([key, each]) => [key, each, path.match(new RegExp(`^${each.path.replace(/\{\w+\}/g, '([^/]+)')}$`))] as const)
        .find(([, , found]) => found) ?? [undefined, {} as Json, null]
      if (!name) throw new Error(`No operation ${request.method} ${path}`)
      if (request.headers.authorization !== `Bearer ${KEY}`) throw new Error('No key')
      for (const [header, required] of Object.entries(one.headers)) {
        if (required && !request.headers[header.toLowerCase()]) throw new Error(`${name} without ${header}`)
      }
      const key = request.headers['idempotency-key'] as string | undefined
      if (key !== undefined && !/^[\x21-\x7e]{8,128}$/.test(key)) throw new Error(`Key: ${key}`)
      const query = Object.fromEntries(url.searchParams)
      for (const [parameter, value] of Object.entries(query)) {
        if (!one.query[parameter]) throw new Error(`${name} has no ${parameter}`)
        fits(`${name}?${parameter}`, one.query[parameter], one.query[parameter].type === 'integer' ? Number(value) : value)
      }
      const text = (await buffer(request)).toString()
      const body = text === '' ? undefined : JSON.parse(text)
      if (one.body) fits(name, one.body, body)
      const call = { name, id: match?.[1], query, body, key }
      calls.push(call)
      const answer = answers[name]?.(call, calls.filter((each) => each.name === name).length)
      if (!answer) throw new Error(`The test gives no answer to ${name}`)
      const status = answer.status ?? 200
      const schema = status >= 400 ? contract.$defs[contract.error] : one.responses[status]
      if (!schema) throw new Error(`${name} never answers ${status}`)
      fits(`${name} ${status}`, schema, answer.body)
      response.writeHead(status, { 'Content-Type': 'application/json', ...answer.headers })
      response.end(JSON.stringify(answer.body))
    } catch (error) {
      faults.push((error as Error).message)
      response.writeHead(500, { 'Content-Type': 'application/json' }).end('{}')
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
    server.closeAllConnections()
    if (faults.length > 0) throw new Error(faults.join('\n'))
  })
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return { calls, baseUrl, client: new Galantis({ apiKey: KEY, baseUrl, maxRetries: 0 }) }
}

export const key = (scopes: string[], environment = 'production') => (): Answer => ({ body: { scopes, environment } })
export const FULL = ['messages:send', 'messages:read']

const inOneDay = (since = 0) => new Date(Date.now() - since + 24 * 60 * 60 * 1000).toISOString()

/** `since` is how long ago, in milliseconds, the first call with this key was. */
export const queued = (more: Json = {}, since = 0): Answer => ({
  status: 202,
  body: {
    id: ID,
    status: 'queued',
    channel: 'email',
    channel_account_id: null,
    channel_choice: { picked: 'email', reason: 'named', skipped: [] },
    decision: { admitted: true, gate: null, reason: null, fix: null, docs_url: null, plan_url: null, country: null },
    idempotency: { applied: true, honoured_until: inOneDay(since), fix: null },
    magic_recipient: null,
    content_item_version: null,
    ...more,
  },
})

export const refused = (id: string, reason: string, fix: string, since = 0) =>
  queued({
    id,
    status: 'refused',
    decision: { admitted: false, gate: 'consent', reason, fix, docs_url: 'https://www.galantis.com/engine/messaging/errors', plan_url: null, country: null },
  }, since)

export const failure = (status: number, code: string, message: string, fix: string): Answer => ({
  status,
  body: { error: { code, message, retryable: false, documentation_key: `errors.${code}`, fix, docs_url: 'https://www.galantis.com/engine/messaging/errors', plan_url: null, details: [] } },
})

export const sent = (more: Json = {}): Json => ({
  id: ID, channel: 'email', to: 'ada@example.com', contact_id: null, status: 'delivered', category: 'transactional',
  template: null, subject: 'Your order 1001 is packed', reason: null, sender: null, credential_id: null, request_id: null,
  correlation_id: null, channel_account_id: null, created_at: '2026-12-25T10:00:00Z', scheduled_at: null, batch: null, tags: [],
  recipient_role: null, sent_with: null, copies: null, ...more,
})
export const step = (event: string, reason: Json | null = null) => ({ event, at: '2026-12-25T10:00:04Z', gate: null, reason })

/** What the model does in each step: a tool call, a sentence, or something made of what it was given. */
export type Turn = { tool: string; input: Json } | string | ((prompt: any[]) => Turn)

export function model(...turns: Turn[]) {
  let at = 0
  return new MockLanguageModelV4({
    doGenerate: async ({ prompt }) => {
      let turn = turns[at++] ?? 'Done.'
      while (typeof turn === 'function') turn = turn(prompt)
      return {
        content: [
          typeof turn === 'string'
            ? { type: 'text', text: turn }
            : { type: 'tool-call', toolCallId: `call-${at}-${Math.random()}`, toolName: turn.tool, input: JSON.stringify(turn.input) },
        ],
        finishReason: { unified: typeof turn === 'string' ? 'stop' : 'tool-calls', raw: undefined },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      }
    },
  })
}

/** The last answer of a tool, as the model is given it. */
export const lastAnswer = (prompt: any[]): any =>
  prompt.filter(({ role }) => role === 'tool').at(-1)?.content.at(-1)?.output?.value
