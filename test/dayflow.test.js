import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTENTION_PROFILES,
  Dayflow,
  MemoryStateStore,
  SNAPSHOT_INSTRUCTION,
  SNAPSHOT_INSTRUCTION_ZH,
  TEMPORAL_DISCIPLINE_RULE,
  autoTune,
  capsuleSourceText,
  calibrate,
  decayImages,
  markRecall,
  parseSnapshot,
  recallFromTidal,
  resolvePolicy,
  createRoundProgressGuard
} from '../src/index.js';

test('ships a zh snapshot instruction and defaults to the English one', () => {
  assert.equal(new Dayflow({ summarize: async () => ({ entries: [], bridge: '' }) }).snapshotInstruction, SNAPSHOT_INSTRUCTION);
  assert.match(SNAPSHOT_INSTRUCTION_ZH, /严格 JSON/);
  assert.match(SNAPSHOT_INSTRUCTION_ZH, /最多 3 条 relation/);
  assert.match(SNAPSHOT_INSTRUCTION_ZH, /completion_unknown/);
});

test('forwards a custom zh snapshot instruction to summarize', async () => {
  const store = new MemoryStateStore();
  let receivedInstruction = '';
  const dayflow = new Dayflow({
    profile: 'focused',
    store,
    snapshotInstruction: SNAPSHOT_INSTRUCTION_ZH,
    tokenEstimator: value => typeof value === 'string' ? value.length : JSON.stringify(value).length,
    now: () => Date.parse('2026-08-10T12:00:00+08:00'),
    summarize: async input => {
      receivedInstruction = input.instruction;
      return { entries: [], bridge: '' };
    }
  });
  const messages = [];
  for (let index = 0; index < 14; index++) {
    messages.push({ role: index % 2 ? 'assistant' : 'user', content: `${index}:${'x'.repeat(700)}` });
  }
  await dayflow.project({
    conversationId: 'zh-chat',
    messages,
    measuredInputTokens: 27_000,
    overheadTokens: 5_000
  });
  assert.equal(receivedInstruction, SNAPSHOT_INSTRUCTION_ZH);
});

test('ships absolute working-set presets and validates custom budgets', () => {
  assert.equal(ATTENTION_PROFILES.focused.activateTokens, 26_000);
  assert.equal(ATTENTION_PROFILES.focused.landingTokens, 10_000);
  assert.equal(ATTENTION_PROFILES.frugal.landingTokens, 8_000);
  assert.equal(ATTENTION_PROFILES.feral.activateTokens, 20_000);
  assert.equal(resolvePolicy({ mode: 'technical' }).budget.landingTokens, 19_000);
  assert.equal(resolvePolicy({ mode: 'story' }).enabled, false);
  assert.equal(resolvePolicy({
    profile: 'custom',
    customProfile: {
      activateTokens: 18_000,
      landingTokens: 7_000,
      minimumTailTokens: 2_000,
      maximumTailTokens: 3_500
    }
  }).budget.activateTokens, 18_000);
  assert.throws(() => resolvePolicy({
    profile: 'custom',
    customProfile: {
      activateTokens: 8_000,
      landingTokens: 9_000,
      minimumTailTokens: 2_000,
      maximumTailTokens: 3_500
    }
  }), /landingTokens/);
});

test('rejects floating time, terminal state, and expired state', () => {
  const now = Date.parse('2026-08-10T12:00:00+08:00');
  const snapshot = parseSnapshot({
    entries: [
      { type: 'active_task', fact: 'Buy the strap tomorrow', temporal: 'dated', status: 'active', eventAt: '2026-08-11' },
      { type: 'active_task', fact: '表带已于2026-08-09戴上', temporal: 'dated', status: 'completed', eventAt: '2026-08-09' },
      { type: 'open_loop', fact: 'Ask about delivery', temporal: 'until_resolved', status: 'active', expiresAt: '2026-08-09' },
      { type: 'relation', fact: 'User prefers concise confirmations', temporal: 'evergreen', status: 'stable', sourceAt: '2026-08-01' }
    ],
    bridge: 'continue tomorrow'
  }, now);
  assert.equal(snapshot.entries.length, 1);
  assert.equal(snapshot.entries[0].type, 'relation');
  assert.equal(snapshot.bridge, '');
});

test('old images decay into delivery receipts while the latest user image survives', () => {
  const messages = decayImages([
    { role: 'user', content: [{ type: 'text', text: 'old' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,old' } }] },
    { role: 'assistant', content: 'seen' },
    { role: 'user', content: [{ type: 'text', text: 'new' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,new' } }] }
  ]);
  assert.equal(messages[0].content.some(part => part.type === 'image_url'), false);
  assert.match(messages[0].content.at(-1).text, /delivery receipt/i);
  assert.equal(messages[2].content.some(part => part.type === 'image_url'), true);
});

test('rotates to a capsule plus bounded verbatim tail and excludes recalled transport', async () => {
  const store = new MemoryStateStore();
  let received;
  const dayflow = new Dayflow({
    profile: 'focused',
    store,
    tokenEstimator: value => typeof value === 'string' ? value.length : JSON.stringify(value).length,
    now: () => Date.parse('2026-08-10T12:00:00+08:00'),
    summarize: async input => {
      received = input;
      return {
        entries: [{
          type: 'active_task',
          fact: 'Package is scheduled for 2026-08-10',
          temporal: 'dated',
          status: 'active',
          sourceAt: '2026-08-09',
          eventAt: '2026-08-10',
          expiresAt: '2026-08-12'
        }],
        bridge: 'Waiting for a delivery confirmation dated 2026-08-10.'
      };
    }
  });
  const messages = [];
  for (let index = 0; index < 14; index++) {
    messages.push({ role: index % 2 ? 'assistant' : 'user', content: `${index}:${'x'.repeat(700)}` });
  }
  messages.splice(4, 0, markRecall(`secret-recalled-${'r'.repeat(800)}`, { chatId: 'old' }));

  const result = await dayflow.project({
    conversationId: 'chat-1',
    messages,
    measuredInputTokens: 27_000,
    overheadTokens: 5_000
  });
  assert.equal(result.rotated, true);
  assert.match(result.messages[0].content, /Package is scheduled/);
  assert.equal(result.messages[0].metadata.dayflow.capsule, true);
  assert.doesNotMatch(received.transcript, /secret-recalled/);
  assert.ok(result.status.coveredMessages > 0);
  assert.equal(result.status.projectedInputTokens, 10_000);
});

test('story mode preserves full messages and explicitly bypasses compaction', async () => {
  const messages = [
    { role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,scene' } }] },
    { role: 'assistant', content: 'A long scene' },
    { role: 'user', content: 'Continue' }
  ];
  const result = await new Dayflow({ mode: 'story' }).project({ conversationId: 'story', messages });
  assert.equal(result.bypassed, true);
  assert.deepEqual(result.messages, messages);
  assert.match(result.reason, /fiction|role-play/i);
});

test('calibrator recommends an absolute budget before clarity drops', async () => {
  const result = await calibrate({
    candidates: [12_000, 20_000, 32_000],
    cases: [{ id: 'one' }, { id: 'two' }],
    probe: async ({ tokens }) => tokens <= 20_000,
    minScore: 0.9
  });
  assert.equal(result.clarityCeiling, 20_000);
  assert.equal(result.recommendation.activateTokens, 16_000);
  assert.equal(result.recommendation.landingTokens, 6_000);
});

test('recommends a fresh conversation after the local calendar day changes', async () => {
  const flow = new Dayflow({
    timeZone: 'Asia/Shanghai',
    now: () => Date.parse('2026-08-10T00:05:00+08:00')
  });
  const result = await flow.project({
    conversationId: 'overnight',
    messages: [{ role: 'user', content: 'still here', createdAt: '2026-08-09T23:55:00+08:00' }]
  });
  assert.equal(result.status.recommendFreshConversation, true);
});

test('Tidal Memory recalls are marked as one-request evidence', async () => {
  const messages = await recallFromTidal({
    query: 'watch strap',
    search: async () => [{ id: 'capsule-7', summary: 'The strap was delivered.' }]
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].metadata.dayflow.recalled, true);
  assert.equal(messages[0].metadata.dayflow.anchor, 'capsule-7');
});

test('autoTune samples stability, persists a profile, and reuses it until retest', async () => {
  const store = new MemoryStateStore();
  let calls = 0;
  const options = {
    profileId: 'model-and-prompt-v1',
    store,
    candidates: [12_000, 20_000, 26_000],
    cases: [{ id: 'attention' }],
    samples: 3,
    now: () => Date.parse('2026-08-10T12:00:00+08:00'),
    probe: async ({ tokens }) => { calls++; return tokens <= 20_000; }
  };
  const first = await autoTune(options);
  assert.equal(first.clarityCeiling, 20_000);
  assert.equal(first.profile.activateTokens, 16_000);
  assert.equal(first.cached, false);
  assert.equal(calls, 9);

  const second = await autoTune(options);
  assert.equal(second.cached, true);
  assert.equal(calls, 9);
});

test('Dayflow.autoTune immediately applies the generated custom profile', async () => {
  const flow = await Dayflow.autoTune({
    tuning: {
      candidates: [12_000, 20_000],
      cases: [{ id: 'attention' }],
      samples: 2,
      probe: async ({ tokens }) => tokens <= 20_000
    },
    summarize: async () => ({ entries: [], bridge: '' })
  });
  assert.equal(flow.policy.profile, 'custom');
  assert.equal(flow.policy.budget.activateTokens, 16_000);
  assert.equal(flow.tuningReport.confidence, 'stable');
});

test('TemporalGuard derives elapsed progress without inventing completion', async () => {
  const now = Date.parse('2026-08-10T02:47:30+08:00');
  const messages = [
    { role: 'user', content: '八九分钟一轮，开始挂机。', createdAt: '2026-08-10T02:39:00+08:00' },
    { role: 'assistant', content: 'I will keep count.' },
    { role: 'user', content: '第二轮。', createdAt: '2026-08-10T02:45:00+08:00' },
    { role: 'assistant', content: 'Understood.' },
    { role: 'user', content: '聊聊 README。', createdAt: '2026-08-10T02:47:00+08:00' }
  ];
  const guard = createRoundProgressGuard();
  const result = await guard.apply(messages, { now });
  assert.deepEqual(result.facts[0], {
    key: 'round',
    value: 2,
    confirmedAt: '2026-08-09T18:45:00.000Z',
    elapsedMinutes: 2,
    completion: 'unconfirmed'
  });
  assert.match(result.messages.at(-1).content, /round=2/);
  assert.match(result.messages.at(-1).content, /completion=unconfirmed/);
  assert.doesNotMatch(capsuleSourceText(result.messages.at(-1)), /round=2/);
  assert.ok(TEMPORAL_DISCIPLINE_RULE.length < 180);
});

test('Dayflow injects temporal facts for one request and ignores non-timer rounds', async () => {
  const now = Date.parse('2026-08-10T02:47:30+08:00');
  const flow = new Dayflow({ now: () => now, temporalGuard: createRoundProgressGuard() });
  const result = await flow.project({
    conversationId: 'timer',
    messages: [
      { role: 'user', content: '[Now: 2026-08-10 Mon 02:45 UTC+8]\n挂机第2轮' },
      { role: 'assistant', content: 'Okay.' },
      { role: 'user', content: '[Now: 2026-08-10 Mon 02:47 UTC+8]\n继续聊 README' }
    ]
  });
  assert.equal(result.temporalFacts[0].value, 2);
  assert.match(result.messages.at(-1).content, /elapsed=2m/);

  const ordinary = await flow.project({
    conversationId: 'funding',
    messages: [{ role: 'user', content: 'The company completed its third round of funding.', createdAt: '2026-08-10T02:47:00+08:00' }]
  });
  assert.deepEqual(ordinary.temporalFacts, []);
});
