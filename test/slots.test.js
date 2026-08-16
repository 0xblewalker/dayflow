import test from 'node:test';
import assert from 'node:assert/strict';
import { Dayflow, createMealTimeline } from '../src/index.js';

test('meal slot preserves same-day meal order after projection', async () => {
  const flow = new Dayflow({ now: () => Date.parse('2026-08-15T18:06:00+08:00'), ephemeralSlots: [createMealTimeline()] });
  const result = await flow.project({ conversationId:'meals', messages:[
    { role:'user', content:'早饭给自己点了那个艇仔粥！', createdAt:'2026-08-15T09:18:00+08:00' },
    { role:'assistant', content:'好。' },
    { role:'user', content:'人类中午好像没吃饭', createdAt:'2026-08-15T18:05:00+08:00' },
    { role:'user', content:'就是！晚餐了！', createdAt:'2026-08-15T18:05:30+08:00' },
    { role:'user', content:'嗯？还有艇仔粥！', createdAt:'2026-08-15T18:05:40+08:00' }
  ]});
  const text=result.messages.at(-1).content;
  assert.match(text, /breakfast: 09:18 .*艇仔粥/);
  assert.match(text, /lunch: 18:05/);
  assert.match(text, /dinner: 18:05/);
  assert.equal((text.match(/艇仔粥/g)||[]).length, 2); // current turn + breakfast evidence
});

test('meal slot excludes questions and candidates until confirmed evidence exists', async () => {
  const flow = new Dayflow({ now: () => Date.parse('2026-08-16T09:30:00+08:00'), ephemeralSlots: [createMealTimeline()] });
  const result = await flow.project({ conversationId:'evidence', messages:[
    { role:'user', content:'早饭吃什么？', createdAt:'2026-08-16T08:44:00+08:00' },
    { role:'assistant', content:'肠粉或者包子。' },
    { role:'user', content:'早餐也许吃肠粉。', createdAt:'2026-08-16T09:05:00+08:00' }
  ]});
  assert.deepEqual(result.ephemeralSlots, []);
});

test('confirmed model notes can complete a same-day slot without promoting plans', async () => {
  const flow = new Dayflow({ now: () => Date.parse('2026-08-16T09:30:00+08:00'), ephemeralSlots: [createMealTimeline()] });
  const result = await flow.project({ conversationId:'notes', messages:[
    { role:'user', content:'拿到了，正在泡汤汁。', createdAt:'2026-08-16T09:21:00+08:00' }
  ], evidenceNotes: [
    { slot:'meals', key:'breakfast', status:'candidate', fact:'Rice rolls were considered', sourceAt:'2026-08-16T09:05:00+08:00' },
    { slot:'meals', key:'breakfast', status:'confirmed', fact:'Picked up rice rolls with egg', sourceAt:'2026-08-16T09:21:00+08:00' }
  ]});
  const text = result.messages.at(-1).content;
  assert.match(text, /breakfast: 09:21 Picked up rice rolls with egg/);
  assert.doesNotMatch(text, /were considered/);
});

test('meal slot expires at local midnight', async () => {
  const flow = new Dayflow({ now: () => Date.parse('2026-08-16T00:01:00+08:00'), ephemeralSlots:[createMealTimeline()] });
  const result=await flow.project({conversationId:'next',messages:[{role:'user',content:'breakfast congee',createdAt:'2026-08-15T09:00:00+08:00'}]});
  assert.deepEqual(result.ephemeralSlots, []);
});
