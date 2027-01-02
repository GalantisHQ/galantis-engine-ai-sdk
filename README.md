[![Galantis Engine for the AI SDK](https://raw.githubusercontent.com/GalantisHQ/galantis-engine-ai-sdk/main/.github/cover.png)](https://www.galantis.com/engine/ai-sdk)

# Galantis Engine for the AI SDK

[![npm version](https://img.shields.io/npm/v/@galantis/engine-ai-sdk?label=npm&color=143cff)](https://www.npmjs.com/package/@galantis/engine-ai-sdk) [![License: MIT](https://img.shields.io/badge/license-MIT-143cff)](LICENSE)

[Guide for the AI SDK](https://www.galantis.com/engine/ai-sdk) · [Documentation](https://www.galantis.com/engine/docs) · [Get an API key](https://console.engine.galantis.com/sign-up)

Email tools for the [AI SDK](https://ai-sdk.dev). Your agent sends an email with [Galantis Engine](https://www.galantis.com/engine), finds it again and says whether it arrived.

```sh
npm install @galantis/engine-ai-sdk ai zod
```

Make a sandbox key in the [console](https://console.engine.galantis.com/sign-up) and set it as `GALANTIS_API_KEY`. A model given by its name, as below, goes through Vercel's AI Gateway and needs `AI_GATEWAY_API_KEY` too. With a provider package, such as `@ai-sdk/anthropic`, you need the key of that provider. Then run your first agent:

```ts
import { generateText, isStepCount } from 'ai';
import { galantisTools } from '@galantis/engine-ai-sdk';

const { text } = await generateText({
  model: 'anthropic/claude-sonnet-5.6',
  tools: await galantisTools(),
  stopWhen: isStepCount(5),
  prompt:
    'Send an email to delivered@test.galantisemail.com to say that order 1001 is packed. Did it arrive?',
});

console.log(text);
```

That address belongs to the sandbox and reaches nobody.

## Test it on your own machine

```bash
npx mocksend run -- node agent.mjs
```

That is the agent above, saved as `agent.mjs`. The email lands in [Mocksend by Galantis Engine](https://github.com/GalantisHQ/galantis-engine-mocksend), and nobody gets it, so you need no `GALANTIS_API_KEY`. The question to your model goes out as always, with its own key.

An app in a container, or in Bun or Deno, doesn't take part in this. It sends for real until you [set its address](https://github.com/GalantisHQ/galantis-engine-mocksend/blob/main/docs/connect-your-app.md).

## The tools

| Tool | What it does |
| --- | --- |
| `sendEmail` | Sends one email to one person |
| `findEmail` | Finds the latest emails to one address |
| `readEmailSteps` | Reads each step of one email, and whether it arrived |

A key that can only send gives you `sendEmail` alone. Its description tells the model why the other two are missing.

## A person says yes first

An email to a real person waits for a yes: `generateText` stops with a `tool-approval-request`. The four test addresses of the sandbox need none. Your own `toolApproval` goes first:

```ts
toolApproval: { sendEmail: 'user-approval' } // ask for each email
toolApproval: { sendEmail: 'not-applicable' } // never ask
```

The [documentation of the AI SDK](https://ai-sdk.dev/docs/agents/tool-approvals) shows how to answer a request.

## One email, once

The key of each email is made of its recipient and its words. When the model asks for the same email again within 24 hours, no second one is sent, and the model is told so. Do you want to say yourself what counts as the same? Give a key of your own:

```ts
const tools = await galantisTools({
  from: 'Your Shop <orders@news.yourshop.com>',
  replyTo: 'help@yourshop.com',
  idempotencyKey: () => `order-${order.id}-packed`,
});
```

The model can't choose `from` or `replyTo`.

## What the model is told

- `queued`: the email waits to be sent. It has not arrived yet.
- `waiting_for_approval`: this is the key of an AI app, and an owner or admin of your project reads the email first. The model gets the address where they answer.
- `refused`: it was not sent, with the reason and what to do.
- `unknown`: no clear answer came back. The same call again sends the email once at most.
- `arrived`: `yes`, `no`, `not yet` or `unknown`, from the steps of the email itself.

These tools read no email that people send you. Subjects are marked as data for the model.

## Work on it

`npm test` runs the tools through the AI SDK against a stand-in for the API. `npm run live` runs them against a test environment, with a sandbox key.

## Documentation and help

- [Galantis Engine for the AI SDK](https://www.galantis.com/engine/ai-sdk): how it works, with examples
- [Documentation](https://www.galantis.com/engine/docs) and [every error with its fix](https://www.galantis.com/engine/messaging/errors)
- For AI assistants and coding agents: [llms.txt](https://www.galantis.com/engine/llms.txt). Every page of the documentation is also there as Markdown: add `.md` to its address
- Questions: support@galantis.com, or [an issue on GitHub](https://github.com/GalantisHQ/galantis-engine-ai-sdk/issues)

## License

[MIT](LICENSE). Galantis is a trade name of DigiFist BV, Antwerp, Belgium. The AI SDK is made by Vercel. This package is made by Galantis.
