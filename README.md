# Harbor Blackout

A local multiplayer game for 3–6 players in the fictional Mediterranean port of Puerto Bruma. A storm will close the harbor in 105 seconds. The crew needs three working systems and two people at the ferry. One player secretly wants the clock to run out.

![The Harbor Blackout menu, with a lighthouse above a stormy port](docs/harbor.png)

## Play locally

Use Node.js 22 or newer and a modern browser. The game has no runtime dependencies, API keys, remote assets or build step.

```sh
npm start
```

Open [the harbor](http://127.0.0.1:4177). For another port, use `PORT=4180 npm start`. This server listens on IPv4 loopback only. Players need separate browser sessions on the **same computer**. There is no public deployment, LAN play or online matchmaking.

- **Try it alone.** Choose **Practice with bots** for a full round with two computer players. Roles are drawn normally. You can exit practice during a round.
- **Play together.** Create a room and enter a player name. Open the same URL in fresh tabs or separate browser profiles. Join with the five-character code and different names. Copying the room code is safe. Avoid duplicating an occupied tab because some browsers copy its session. Keep each screen private.
- **Start and rematch.** The host can add bots to fill seats, remove lobby players and start at three. After the reveal, the host selects **Back to lobby** and starts another round with a new role draw. An explicit host departure passes control to another human.

## First round

1. Check your private role. Load two cells at the depot. Travel takes three seconds. Loading, repairing and disrupting each lock your next action for two seconds.
2. Select the beacon, relay or lock. Spend one cell to fill one bar. Each system needs as many bars as there are players. Return to the depot to refill.
3. Two different players repairing the same system within ten seconds grant it a 15-second shield. Coordinate with location pings and check the harbor log for recent activity.
4. With all systems full, get two players to the ferry. Either can launch for a crew win. The saboteur wins if the deadline arrives first, including ties.

The saboteur can also repair, bluff or spend one cell at an unshielded system to erase up to two bars. The 20-second cooldown is private. Disruptions report visitor counts over the last 15 seconds. Watch the map to interpret that evidence.

Tap buttons or use the keyboard. **1–5** select depot, beacon, relay, lock and ferry. **Space** runs the primary action, **X** disrupts when available, and **Tab** and **Enter** work with the controls. Sound is opt-in. The field guide leaves the clock running.

## Verification

```sh
npm test
npm ci
npm run test:browser
```

`npm test` runs the deterministic engine and loopback HTTP suite with built-in Node tools. Only the browser test needs `npm ci`, which installs the pinned Playwright driver. It uses an existing local Chrome or Chromium. Set `CHROME_PATH` to its executable if discovery fails.

The browser test runs three isolated contexts against a temporary loopback server, including touch emulation. It plays through a real crew launch and advances an injected server clock for the second round. To exercise the wall clock, run `npm start` in another terminal, then use `HARBOR_URL=http://127.0.0.1:4177 npm run test:browser`. Screenshots go to the ignored `output/playwright/` folder.

## Architecture and limits

- [engine.mjs](engine.mjs) owns role draws, game rules, deterministic bot choices, timers and the per-seat view. The bots use the same actions as humans. No model or remote service runs during play.
- [server.mjs](server.mjs) serves an explicit file list and authenticated JSON endpoints. Tabs use independent random bearer credentials in session storage. The server applies each accepted command sequence once. During play, the visible tab polls about every 320 ms. Refreshing the same tab reconnects its seat.
- [public/](public/) holds original SVG illustrations, the responsive DOM board, canvas rain and Web Audio feedback. The public roster never contains other players' roles, inventory or private cooldowns during a round.
- Rooms live in memory and disappear after 30 minutes without requests or a server restart. Closing a tab abruptly reserves its seat and can strand the host. A remaining player can start a new room. There is no mid-round substitution, account system, voice chat or persistence.

See [design notes](DESIGN.md) for the reasoning and the proposed playtest. [AGENTS.md](AGENTS.md) has the development handoff.
