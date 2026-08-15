import { timestampForMessage } from './time.js';

export function createEphemeralSlot({ name, detect, render, maxEvents = 6 } = {}) {
  if (!name || typeof detect !== 'function') throw new TypeError('slot name and detect() are required');
  return { name, detect, render, maxEvents };
}

const MEALS = [
  ['breakfast', /\b(breakfast)\b|(?:早饭|早餐|早上|今早).{0,18}(?:吃|喝|点|没吃|空腹)/iu],
  ['lunch', /\b(lunch)\b|(?:午饭|午餐|中午).{0,18}(?:吃|喝|点|没吃|空腹)/iu],
  ['dinner', /\b(dinner)\b|(?:晚饭|晚餐|晚上|今晚).{0,18}(?:吃|喝|点|没吃|空腹)|(?:就是).{0,18}(?:晚饭|晚餐)/iu]
];

export function createMealTimeline() {
  return createEphemeralSlot({
    name: 'meals', maxEvents: 6,
    detect({ text }) {
      for (const [slot, pattern] of MEALS) if (pattern.test(text)) return { key: slot, text };
      return null;
    },
    render(events, { date }) {
      return [`Daily meal timeline (${date}; user statements only)`, ...events.map(e => `- ${e.key}: ${e.time} ${e.text}`)].join('\n');
    }
  });
}

function localParts(ms, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false }).formatToParts(new Date(ms));
  const get = type => parts.find(p => p.type === type)?.value;
  return { date:`${get('year')}-${get('month')}-${get('day')}`, time:`${get('hour')}:${get('minute')}` };
}

export async function applyEphemeralSlots(messages, { sourceMessages, slots = [], now = Date.now(), timeZone = 'Asia/Shanghai' } = {}) {
  const today = localParts(now, timeZone).date;
  const contexts = [];
  for (const slot of slots) {
    const byKey = new Map();
    for (const message of sourceMessages || []) {
      if (message?.role !== 'user') continue;
      const at = timestampForMessage(message);
      if (!at || localParts(at, timeZone).date !== today) continue;
      const text = typeof message.content === 'string' ? message.content.replace(/^\s*\[(?:Now|Current time)[^\n]*\]\s*/iu, '').trim() : '';
      const event = await slot.detect({ message, text, at, now, timeZone });
      if (event) byKey.set(event.key || 'default', { ...event, time: localParts(at, timeZone).time });
    }
    const events = [...byKey.values()].slice(-slot.maxEvents);
    if (events.length) contexts.push(slot.render ? slot.render(events, { date: today, now, timeZone }) : JSON.stringify(events));
  }
  if (!contexts.length) return { messages, slots: [] };
  const output = messages.map(m => ({ ...m }));
  const index = output.map(m => m.role).lastIndexOf('user');
  if (index >= 0 && typeof output[index].content === 'string') output[index].content += `\n\n<context source="dayflow_slots">\n${contexts.join('\n\n')}\n</context>`;
  return { messages: output, slots: contexts };
}
