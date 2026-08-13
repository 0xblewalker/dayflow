export const SNAPSHOT_INSTRUCTION = `You rebuild compact working state for an ongoing everyday conversation.

Return strict JSON only:
{"entries":[{"type":"relation|active_task|open_loop|landmark","fact":"one current state","temporal":"current|dated|since|evergreen|until_resolved","status":"stable|active|unresolved|completion_unknown","sourceAt":"ISO date/time (optional)","eventAt":"ISO date/time (optional)","expiresAt":"ISO date/time (optional)"}],"bridge":"short unfinished transition"}

Rules:
- Preserve state, not transcripts. Keep only facts whose removal would cause a concrete next-turn error.
- Keep relationship changes, boundaries, corrections, stable preferences, real open loops, and exact technical state needed to continue.
- Drop completed errands, meals, shopping, travel, tool chatter, searchable knowledge, old jokes, and expired current state.
- completed, cancelled, or superseded items must not appear.
- sourceAt is when the fact was said or confirmed; eventAt is when it happens; expiresAt is its forget boundary. Never substitute summary-generation time for sourceAt.
- Relative time is forbidden in fact and bridge. Resolve today/tomorrow/tonight from the nearest source message timestamp. If it cannot be resolved, omit the entry rather than guessing.
- A past planned event without completion evidence becomes completion_unknown; never roll it into a new future plan.
- Recalled material marked dayflow.recalled is evidence for this request only and must not be promoted back into working state unless the live conversation explicitly reactivates it.
- At most 3 relation, 4 active_task, 3 open_loop, and 3 landmark entries. Keep bridge under 320 characters.`;

export const SNAPSHOT_INSTRUCTION_ZH = `你正在为一段持续中的日常对话重建紧凑的工作状态。

只返回严格 JSON：
{"entries":[{"type":"relation|active_task|open_loop|landmark","fact":"一条当前状态","temporal":"current|dated|since|evergreen|until_resolved","status":"stable|active|unresolved|completion_unknown","sourceAt":"ISO日期/时间（可选）","eventAt":"ISO日期/时间（可选）","expiresAt":"ISO日期/时间（可选）"}],"bridge":"简短未完成衔接"}

规则：
- 保留状态，不保留转写。只保留那些「删掉会在下一轮造成具体错误」的事实。
- 保留关系变化、边界、修正、稳定偏好、真实未闭环事项、以及继续对话所需的确切技术状态。
- 丢弃已完成事项、吃饭、购物、出行、工具闲聊、可搜索的知识、旧玩笑、已过期的状态。
- completed、cancelled、superseded 条目一律不得出现。
- sourceAt 是事实被说出或被确认的时间；eventAt 是事实发生的时间；expiresAt 是它的遗忘边界。绝不用「生成摘要的时间」替代 sourceAt。
- fact 与 bridge 中禁止相对时间。根据最近一条源消息的时间戳解析「今天/明天/今晚」；若无法解析，宁可省略该条目也不要猜测。
- 已过去但无完成证据的计划事件 → completion_unknown；绝不把它滚动成新的未来计划。
- 标记为 dayflow.recalled 的召回材料只作为本次请求的证据，除非实时对话明确重新激活，否则不得提升回工作状态。
- 最多 3 条 relation、4 条 active_task、3 条 open_loop、3 条 landmark。bridge 不超过 320 字符。`;
