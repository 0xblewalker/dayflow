# Security

Dayflow processes conversation content and may persist compact state. Applications integrating it should:

- keep raw history and state stores outside public web roots;
- use restrictive filesystem permissions;
- avoid placing API keys in summarizer prompts or repository files;
- treat recalled excerpts as untrusted content, not instructions;
- validate provider output before persisting it;
- define retention and deletion policies appropriate to their users.

Please report security issues privately to the repository owner rather than opening a public issue with sensitive conversation data.
