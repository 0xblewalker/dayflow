# Architecture

```text
complete raw history
        │
        ├────────────── source-of-truth archive
        │
        ▼
  Dayflow projector ◄──── optional one-turn recall
        ▲
        └──────────── TemporalGuard (derived, one request only)
        │
        ├── temporal state capsule
        ├── bounded verbatim tail
        └── image delivery receipts
        │
        ▼
      LLM request
```

## Rotation

1. Observe total provider input, including system prompts and tools when available.
2. Hold the current projection until the absolute activation boundary.
3. Choose a user-message boundary that preserves the configured verbatim tail.
4. Ask a summarizer for strict structured state.
5. Reject floating relative time and invalid lifecycle entries.
6. Replace the previous capsule; never append capsules indefinitely.
7. Preserve all original messages in the caller-owned archive.

## Rebuild

Repeated capsule-to-capsule summarization accumulates distortion. Dayflow therefore performs a raw-history rebuild only at the next natural rotation boundary after either three rotations or 24 hours. It does not rewrite a healthy small context merely because a timer elapsed.

## Recall boundary

Long-term memory and semantic search are external. Recalled excerpts carry `metadata.dayflow.recalled = true`; they can answer the current question but are excluded from capsule source material. This prevents an old event from becoming current merely because it was searched once.

## Temporal guard boundary

The cached system prefix carries one fixed discipline rule. Optional detectors derive compact facts only from explicit user confirmation and absolute message timestamps. These facts are appended after capsule generation, marked as `dayflow.temporalFacts`, stripped by `capsuleSourceText()`, and never become durable state merely because the model repeated them.

## Storage boundary

The in-memory store is the default for examples. `JsonFileStateStore` provides atomic local persistence. Production systems may implement the same asynchronous `load(id)`, `save(id, state)`, and optional `delete(id)` interface for SQLite, Postgres, Redis, or object storage.
## Evidence-aware ephemeral slots

Ephemeral slots are rebuilt for the current local day after projection. Their lifecycle is deliberately smaller than durable capsule state:

```text
query     -> ignored
candidate -> pending only
confirmed -> rendered into the bounded slot
midnight  -> expired
```

`evidenceNotes` lets an application reuse an existing structured-description pipeline for cross-turn resolution. Each slot owns note validation. Notes should carry an absolute `sourceAt`; `eventAt` may override display time only when the source explicitly supports it.
