# Contributing

Use Node.js 24. Run `npm ci` and `npm test` before opening a pull request. Add a focused regression test for behavior changes, especially authentication, permissions, queue persistence and request races.

Keep changes small and use the existing modules. Public display settings belong in `src/site-config.mjs`; secrets stay in server environment variables. Never commit `.env`, `data/`, OAuth downloads, bot tokens or real personal account data. Use fictional IDs and `example.com` in tests and examples.

Describe what changes for the user and how it was checked. For provider issues, include a redacted error and relevant version details, not cookies, tokens or OAuth callback URLs containing codes. Report vulnerabilities according to SECURITY.md.
