# Harbor Blackout contributor notes

- The private GitHub repository and its main branch are the source of truth. Check the working tree and remote before making changes. Preserve unrelated work. Keep testing artifacts, secrets and personal details out of commits.
- Start with [README.md](README.md) and [DESIGN.md](DESIGN.md). The first milestone is a small local game. Keep new systems legible, with explicit costs and counterplay. Use original assets and fictional mechanics.
- Use Node.js 22+. Run `npm start` on loopback. Keep the game free of external runtime dependencies and API secrets. Publishing the game or opening network access requires a separate decision.
- Put rules in `engine.mjs`, session and HTTP behavior in `server.mjs`, and presentation in `public/`. Keep timing authoritative on the server. Use injected time and a deterministic role draw for rule tests. Keep bot decisions within the information and costs available to their seat.
- Serialize only the per-player view. Never expose a raw room, token, hidden role draw or another seat’s private options. Do not trust a caller-supplied identity, time, score or outcome. Render names and log text through DOM text nodes.
- Run `npm test` for rule and transport changes. Use `npm ci` and `npm run test:browser` with local Chrome for UI or multiplayer changes. Inspect desktop and phone layouts in `output/playwright/`. Check both win paths, role redaction, refresh, replay and any changed controls.
- Explain the exact verification performed, what remains untested and how to resume. Keep [the playtest plan](DESIGN.md#proposed-next-milestone) current when design decisions change.
