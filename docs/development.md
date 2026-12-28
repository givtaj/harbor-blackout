# Developing Harbor Blackout

[Play locally](../README.md#play-locally) · [Contributing](../README.md#contributing) · [Game design](../DESIGN.md) · [Project licenses](../NOTICE.md)

## Verification

```sh
npm test
npm ci
npm run test:browser
npm run test:pages
```

`npm test` runs the deterministic engine and loopback HTTP suite with built-in Node tools. Only the browser test needs `npm ci`, which installs the pinned Playwright driver. It uses an existing local Chrome or Chromium. Set `CHROME_PATH` to its executable if discovery fails. On macOS, native Chrome diagnostics go to `chrome.log` beside each test’s screenshots. Page and console errors are still checked by the suite.

The browser test runs isolated Chrome contexts against a temporary loopback server, including touch emulation. It plays through a crew launch, both versions of the bot-assisted rescue and all three paired jobs. It covers interrupted holds, camera movement, stairs and the workshop. Two Night watch clients join, split jobs, reconnect, repair together, vote, pass the lens, reach both endings and replay. The default tests inject a server clock for deadlines. To test against the running Wi-Fi server, use `HARBOR_URL=http://127.0.0.1:4188 npm run test:browser`. This uses the advertised guest address on the same computer and skips injected timeouts. Check a physical guest device separately. Screenshots go to the ignored `output/playwright/` folder.

For [the paired ferry check](../test/ferry.browser.mjs), use `npm run test:ferry`. It starts at the menu, pairs a desktop with an emulated phone, checks role privacy, uses recommended routes, flags a suspect, refreshes the guest, fires a flare, dodges a breaker and launches together. Replays cover a rope rescue, spectator mode, defeat, the reveal and a pocket swap. The [solo test](../test/ferry.solo.mjs) follows conflicting reports, restores a stolen battery and releases both lines. Run it with `node test/ferry.browser.mjs --solo`. With the Wi-Fi server running, `HARBOR_URL=http://127.0.0.1:4188 npm run test:ferry` checks the advertised guest address, joining, movement, refresh and reset in real time on this computer.

[The four-player test](../test/ferry.crew.browser.mjs) exercises private links, a full room, replacing a middle seat, refresh, radio calls, a four-person escape, a rescue, spectator switching and the shared loss. `node test/ferry.crew.browser.mjs` stays local. On macOS, Core Image reads a test QR from the rendered lobby. Add `--lag` to check a real-time run with 140 ms of artificial latency, lost replies to a join and a radio call, and a guest outage long enough for the other players to see the disconnect.

With explicit approval for temporary network access, use `FERRY_HOST=http://127.0.0.1:4199 node test/ferry.crew.browser.mjs` against a running online host to check the real guest link, movement and refresh in a separate room. Replace the port with the actual one printed by the host. For full matches with a test clock over a disposable relay, use `node test/ferry.crew.browser.mjs --tunnel` with `cloudflared` available. Test participants use the same computer. A separate device on cellular or another network still needs a human playtest.

## Browser edition on GitHub Pages

The Pages build runs one solo match per tab in a dedicated Web Worker. It uses the same [ferry rules](../ferry/engine.mjs) as the Node host. The worker owns the clock, draws roles and sends the renderer only the skipper’s view. Reloading starts a new session. The player controls their own browser, so this separation cannot prevent inspection with developer tools. Hosted multiplayer always uses the Node server for authoritative state and private invitations.

Run these commands from the repository root with Node.js 22 or newer and local Chrome.

```sh
npm ci
npm test
npm run build:pages
npm run test:pages
```

[The builder](../scripts/pages.mjs) writes only the allowlisted game modules, assets and credits to `output/pages/`. Its relative URLs work below a project path. [The browser check](../test/pages.browser.mjs) serves those files on loopback under `/harbor-blackout/` without the game API. It checks a desktop and an emulated phone with real time, then runs a solo escape, loss and replay using a test clock and draw. The test fixture stays outside the deployed files.

Publishing requires a separate decision. The [manual Pages workflow](../.github/workflows/pages.yml) runs only on `main`. It tests the selected commit and publishes its static build with a source link to that exact revision. An ordinary push leaves the live game alone. After a deployment, use `npm run test:pages -- --live` for fresh desktop and touch checks against the public site. Verify the README link in a logged-out browser.

## Building the player edition

Use Node.js 22 or newer with `zip` and `unzip`. On an Apple Silicon Mac the default build also uses Swift, AppKit, the Apple command line tools and a standalone Node distribution with its matching LICENSE. The included Node binary keeps its existing signature. The Mac app uses an ad hoc signature and has no Developer ID distribution signature or notarization.

The [v0.2.0 downloads](https://github.com/givtaj/harbor-blackout/releases/tag/v0.2.0) were built from [the tagged source](https://github.com/givtaj/harbor-blackout/tree/v0.2.0) with Node.js 22.24.0 for Apple silicon and cloudflared 2026.12.2. To check a download, compare its SHA-256 digest with the matching filename in [SHA256SUMS](https://github.com/givtaj/harbor-blackout/releases/download/v0.2.0/SHA256SUMS).

For the Mac build, run `npm run prepare:relay` once before packaging. It fetches the pinned official Apple Silicon binary and licence into `output/relay/` and verifies the hashes and Apple signing identity. No global installation is needed. The portable ZIP needs a separate connector only for online hosting.

```sh
npm ci
npm test
npm run test:browser
npm run release
npm run test:release
```

Find the portable folder, ZIPs, manifest, checksums and any Mac app under `output/releases/v0.2.0/`. The builder copies the licenses and source notice into both editions using an explicit file list. It excludes other game clients, development modules, recordings, temporary rooms, local settings and QA evidence. To rehearse without touching an existing release, use `npm run release -- --candidate` and pass the printed folder to `npm run test:release -- PATH`. Use `--portable` to skip the Mac build.

The package check extracts each ZIP to an empty temporary folder, verifies its hashes and checks the shipped assets against the checkout. It opens local Chrome sessions from the player entry point, exercises both the bundled and system runtimes where available, and tests the Mac launcher’s local start and stop controls. The Wi-Fi and four-seat checks route synthetic guest addresses into the real HTTP handlers. The default tests open no LAN or internet access. A physical phone on the host’s network is a separate check in [the playtest plan](../DESIGN.md#proposed-next-milestone).

## Architecture and limits

- [ferry/tunnel.mjs](../ferry/tunnel.mjs) starts only for explicit online hosting. The public route leads to a guest-only server. A valid invitation unlocks browser assets. A separate credential is required to resume each seat. The private link stays out of normal HTTP paths, and host actions remain local. The host checks the public landing page before showing the invite and monitors it while hosting.

- [ferry/engine.mjs](../ferry/engine.mjs) owns the storm, combat, wildlife, crew decisions, sabotage and evidence. [public/ferry/](../public/ferry/) contains the shared chart, 3D scenery, controls and each player’s display. The client sends movement and action requests. The server checks costs, range, line of sight and timing. Rooms and interiors load locally.
- [harbor/night.mjs](../harbor/night.mjs) owns private role draws, panel inspections, delayed outages, repair traces and votes. [server.mjs](../server.mjs) handles invitations, authenticated seats and the opt-in guest listener. The guest interface serves the paired modes and their assets. Only the local host can start or reset a game. Neither seat receives the role before the result.

- [harbor/engine.mjs](../harbor/engine.mjs) owns the 3D run, movement, keeper and mission. [harbor/crew.mjs](../harbor/crew.mjs) runs the three deckhands and their paired jobs. [harbor/navigation.mjs](../harbor/navigation.mjs) routes the player and crew over the same [terrain](../public/harbor/terrain.js) that defines the rendered ground and obstacles. [public/harbor/](../public/harbor/) builds the mesh geometry and renders it with native WebGL 2. Camera, waves, deck motion and visual interpolation run locally. The server uses nominal deck elevations. The 3D session, painted run and multiplayer room have separate credentials and command sequences. Reloading the same tab reopens your run for as long as the server retains it.
- [crossing/engine.mjs](../crossing/engine.mjs) owns the rescue mission, routes, collisions, weather clock and keeper. [public/crossing/](../public/crossing/) renders the articulated runner, storm, lighting, audio and controls. The client sends commands and smooths the returned positions. The server advances a practice session on each request, with a separate sequence and credential from the room game.
- [engine.mjs](../engine.mjs) owns role draws, game rules, deterministic bot choices, timers and the per-seat view. The bots use the same actions as humans. No model or remote service runs during play.
- [server.mjs](../server.mjs) serves an explicit file list and authenticated JSON endpoints. Tabs use independent random bearer credentials in session storage. The server applies each accepted command sequence once. During play, the visible tab polls about every 320 ms. Refreshing the same tab reconnects its seat.
- [public/](../public/) holds original SVG illustrations, the responsive DOM board, canvas rain and Web Audio feedback. The public roster never contains other players' roles, inventory or private cooldowns during a round.
- Rooms live in memory and expire after 30 minutes without requests or a server restart. In the original multiplayer prototype, closing a tab abruptly reserves its seat and can strand the host. There is no account system, voice chat or persistence.

See [design notes](../DESIGN.md) for the reasoning and the proposed playtest. [AGENTS.md](../AGENTS.md) has the development handoff.
