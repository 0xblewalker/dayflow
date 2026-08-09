import { Dayflow } from 'dayflow-context';

const dayflow = new Dayflow({
  profile: 'focused',
  // Connect this callback to any small/cheap structured-output model.
  summarize: async ({ messages }) => ({
    entries: [{
      type: 'open_loop',
      fact: `There are ${messages.length} older messages whose live state was condensed.`,
      temporal: 'until_resolved',
      status: 'unresolved'
    }],
    bridge: ''
  })
});

const history = Array.from({ length: 30 }, (_, index) => ({
  role: index % 2 ? 'assistant' : 'user',
  content: `Turn ${index}: ${'everyday chat '.repeat(80)}`
}));

const projected = await dayflow.project({
  conversationId: 'demo',
  messages: history,
  measuredInputTokens: 27_000,
  overheadTokens: 4_000
});

console.log(projected.status);
console.log(projected.messages.slice(0, 3));
