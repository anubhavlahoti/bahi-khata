# Contributing to बही-खाता (Bahi-Khata)

Thanks for helping improve बही-खाता!

## Local Development

1. Fork and clone the repository.
2. Run:
   ```bash
   npm install
   npm run setup
   npm run dev
   ```
3. Make sure your changes build cleanly before opening a PR:
   ```bash
   npm run build
   ```

## Guidelines

- Keep personal data out of commits (`.env`, `prisma/*.db`, and `public/uploads/*` are already ignored).
- Reuse `processIncomingMessage` in `src/lib/expense-service.ts` for any new chat channels (Telegram, WhatsApp, Slack, etc.) so parsing and follow-up behavior stay consistent.
- Keep local-first compatibility: every feature should work without paid cloud API keys.
- Open an issue first for larger architectural changes.
