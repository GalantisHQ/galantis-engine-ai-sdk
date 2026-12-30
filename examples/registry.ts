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
