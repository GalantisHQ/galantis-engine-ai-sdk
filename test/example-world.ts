import { lastAnswer, model } from './world.ts'

const real = globalThis.fetch
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.origin !== 'https://api.engine.galantis.com') throw new Error(`Out: ${url.origin}`)
  return real(new URL(url.pathname + url.search, process.env.STAND_IN), init)
}
const agent = model(
  { tool: 'sendEmail', input: { to: 'delivered@test.galantisemail.com', subject: 'Order 1001 is packed', text: 'It leaves today.', category: 'transactional' } },
  (prompt) => ({ tool: 'readEmailSteps', input: { id: lastAnswer(prompt).id } }),
  (prompt) => `Yes: ${lastAnswer(prompt).say}`,
)
globalThis.AI_SDK_DEFAULT_PROVIDER = { specificationVersion: 'v4', languageModel: () => agent } as any
