# Harbor Blackout

Play **The Last Ferry** solo or with up to three friends. You have ten minutes to get off the island. Five survivors search Puerto Bruma with you, and one of them is secretly trying to sink the ferry. The original **Night watch**, untimed harbor, painted **Crossing** and 3–6 player experiment are still available.

## Private alpha 0.2.0

The player edition opens directly into The Last Ferry. It supports one to four people in the same harbor, five autonomous locals, a hidden traitor, two possible landings and a shared reveal. The host keeps the game in memory. All graphics and sound run locally.

- **Mac, Apple Silicon** — Open **The Last Ferry.app** on macOS 14 or newer. Choose **Play on this Mac**, **Host on Wi-Fi** or **Host online**. Leave the app running. **Stop hosting** or quitting ends every session it hosts. The app includes Node and a verified copy of Cloudflare’s connector for online games.
- **Portable** — Extract the portable ZIP on a computer with Node.js 22 or newer. Run `npm start` in the folder containing `server.mjs`, or `npm run wifi` on a trusted network. Open the printed address. No package install is needed to play.
- **Friends** — Open the private link in a modern browser with WebGL 2. Choose a nickname and press **Join crew**. Each player gets a camera, a coat, three pockets and their own view of the harbor. The host chooses **Start together** when the right names are in the lobby.

Read [the player guide](release/PLAY.txt) for controls, joining and recovery. The [build instructions](#building-the-player-edition) create private files on this machine. The development checkout still has the complete menu.

![The Harbor Blackout menu, with a lighthouse above a stormy port](docs/harbor.png)

## Invite friends over the internet

1. On the Mac, choose **Host online**. Keep the launcher and the host tab open. Wait until **Copy invite link** appears in the lobby. A new [temporary Cloudflare address](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) can take a few minutes to start working.
2. Copy the full link and send it privately to up to three friends. The address starting with `127.0.0.1` belongs to the host. Guests use the **HTTPS** link including its final `#…` part or scan the QR code. No account or installation is required for guests. They need site storage enabled.
3. Check all names before pressing **Start together**. Anyone with the current invite can take an open seat. **New link** replaces outstanding invitations. Removing a guest also changes the link while everyone else keeps their place. There are no new joins during a run. **Back to lobby** keeps the crew for a rematch.
4. To reconnect, refresh the same tab. After eight seconds offline the runner drops supplies. A rescue timer still runs while disconnected. If someone closes the tab and loses their seat, the host can replace them back in the lobby. Rooms expire after 30 minutes without requests.
5. Keep the Mac awake. **Stop hosting** closes all its rooms and the temporary route. A future host session gets a new address. This is a private playtest using a best-effort relay. Use nicknames. Game requests travel through Cloudflare. There is no public list of games.

**Terminal host** — Run `npm run internet` in the portable folder or checkout with Node 22+ and [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) on your PATH, or set `CLOUDFLARED` to its absolute path. Use the printed local lobby, normally [port 4199](http://127.0.0.1:4199/). Stop with **Ctrl+C**. Both listeners bind to loopback. Only the guest listener is connected to Cloudflare. This mode serves The Last Ferry alone.

Once Cloudflare assigns the temporary address, the lobby keeps checking it while you host. **Copy invite link** appears only after the guest page responds twice in a row. If the link goes offline, keep the lobby open while it reconnects. For persistent failures, check that the host network permits [Cloudflare Tunnel’s outbound connection](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/). Keep router port forwarding off. If a link is full, replaced or already in play, the host can issue a fresh link from the next lobby.

## Play locally

Use Node.js 22 or newer and a modern browser. The game has no runtime dependencies, API keys, remote assets or build step.

```sh
npm start
```

Open [The Last Ferry](http://127.0.0.1:4177/ferry) in a browser with WebGL 2 and choose **Start solo**. For extra seats on this computer, click the room code to copy an invite. Open it in a fresh window and join before starting. Keep each window visible. The default server listens on this computer only. If the port is occupied, use `PORT=4181 npm start` and [open the alternate menu](http://127.0.0.1:4181/).

Other entries include [Night watch](http://127.0.0.1:4177/watch), [free exploration in 3D](http://127.0.0.1:4177/harbor), [the painted crossing](http://127.0.0.1:4177/crossing) and [the harbor menu](http://127.0.0.1:4177).

## Play on the same Wi-Fi

On the host computer, use a trusted private network and run the separate Wi-Fi command.

```sh
npm run wifi
```

1. Open [the ferry lobby](http://127.0.0.1:4188/ferry) on that computer. Keep this tab open.
2. On each other phone or computer, scan the QR code. You can also open the guest address ending in `/ferry` shown in the lobby and enter the seven-character code. Choose a name and press **Join crew**.
3. Wait for the other names to appear, then press **Start together** on the host. Gold, violet, blue and ivory are teammates with separate cameras, pockets and lines of sight. Anyone can reload their own tab to reconnect. After the round the host can choose **Back to lobby** for a fresh draw.

For the earlier mode, open [Night watch](http://127.0.0.1:4188/watch) and use its own invite, **Join watch** and **Start watch**. Each mode has separate rooms.

The Wi-Fi command starts a local host and a guest page on one private IPv4 address. It uses plain HTTP, restricts guests to the same subnet and has no public matchmaking. Keep the invite private. If several addresses are available, set `HARBOR_WIFI` to the host’s current Wi-Fi IPv4 address when running the command. If the guest page will not open, check the guest address, the host’s incoming connection permission and whether the network isolates devices. Stop the Wi-Fi server with **Ctrl+C**. Restarting it creates fresh rooms and invites.

## The Last Ferry

**On your first run**, search the turquoise case beside the boathouse. Press **M**, tap the chart or select the current objective for a walking route. Divide the tunnel, salt warehouse, net maker’s house and open docks between your crew. Use the chart’s radio buttons to call a job, regroup or ask the crew to wait. Radio calls and suspect flags share a three-second cooldown. Use **E** to enter a door or search a case. Tap once and stay put until the action finishes. Walking away cancels it. With three full pockets, choose **Swap** and the item to leave in its place. A friend can collect it.

1. **Get the ferry in.** Take a battery to North light and two fuel cans to the shipyard tank. After the first can, use **Padlock fuel** at the tank to spend one tool kit for 75 seconds of protection. Your teammate can keep adding fuel. If the light goes dark or the gauge drops, look for a witness and recover the missing supplies. The crew bring salvage to the boathouse.
2. **Watch the water.** At two minutes the power fails. At four, flooding cuts routes and the pilot announces the landing. At six the boathouse floods. The ferry docks at eight and leaves the area at ten. After the light and tank are ready you can spend a flare at the tank, North light or boathouse to bring it in early. The storm clock runs five times faster until docking. Combat, rescues and the final two minutes keep their normal timing.
3. **Compare stories.** The chart shows recent sightings and radio reports. Question nearby survivors. Supply tips can be bait. Select a name from your sightings to radio a suspicion. Select it again to take it back. There is one set of cuffs. Follow a held person’s marker to undo a mistake.
4. **Take the boat.** Board at the announced landing. A survivor working at the stern may be priming the pump, which buys 12 seconds if the hose is cut. Restrain the culprit or spend tools and a spare battery at the stern to shield the engine. A free traitor aboard an unshielded ferry sinks it.
5. **Leave together.** Get everyone aboard. Two different players take opposite ends and release both lines within nine seconds of each other. Solo players get fifteen seconds to do both. The ramp stays down for another eight seconds. Guard it, or use either line again to stop departure. The result lists who actually escaped.
6. **Compare the evidence.** If your rescue timer runs out, watch a surviving teammate. Use **Watch next player** to change views. After a win or loss, open **Read the ship’s log** to see completed sabotage, false reports, rescues, each player’s call and how the match ended. Review it before the host returns to the lobby.

| What you want to do | Keyboard and mouse |
|---|---|
| Move, sprint, dodge | WASD or arrows, Shift, Space |
| Walk to a point, orbit, zoom, recenter | Right click, right drag, wheel, Z |
| Interact, question or rescue | E. Use L for a second pickup beside a doorway or station. |
| Attack hounds, shove a suspect | Click to aim or J for the closest hound. X shoves. |
| Aim a flare or throw an item | Hold F or T, aim, release |
| Use a pocket, drop or build | 1–3, G, B. Select a pocket under Tab. |
| Recruit or dismiss a survivor, restrain or free | C, Q |
| Call for help, carry or set down an injured person | V, R |
| Chart and radio, actions, field guide | M, Tab, H. The storm keeps moving. |

On touch, drag the stick to its edge to sprint. Tap the ground to walk, drag to orbit and pinch to zoom. Tap a pocket to use it. Drag the flare button to aim. The **Actions** menu includes carrying, calling, restraint, equipment and building.

One tool kit can repair a broken span, craft three flares at the stove, barricade the boathouse door for 30 seconds, lock the tank for 75 seconds or place a snare that can catch innocent crew too. Food restores warmth and stamina. A medkit speeds up reviving someone on land. When someone falls in, choose their **Help** route on the chart. Approach the bank and use **E** for a rope rescue.

## Night watch

The host can start alone. Open the **book** during play to invite a second player. Refreshing the same tab reconnects the seat. After eight seconds without contact the runner leaves their job and drops any lens. A disconnected guest’s seat is reserved until the host chooses **Replace disconnected teammate** or the room expires.

- **Prepare the harbor.** You start with 120 seconds. Finish any two of the three jobs below to unlock the lens. Press **C** or tap a name, then hold **E** or the action button with your deckhand. Players can split up. The third job is optional.
- **Watch the panels.** One randomly chosen deckhand can sabotage a fuse box during an inspection. Stand close to guard it. Each outage costs eight seconds and blocks the beacon. Press **X** or tap the red marker, then hold **E** to reset the fuse. Two people working together take half the time.
- **Compare traces.** After a repair, press **L** or tap the book. Each trace suggests two names. Look for a name in common after two repairs. Matching votes revoke one deckhand’s panel access for the rest of the watch. A lone player decides alone. The log leaves the clock running.
- **Bring the trawler home.** Follow the gold marker. Either player can call Mara with **Space** while the carrier stands still in the light. Tap your teammate’s name to meet them and use **G** or **Pass lens** when close. Fit the lens inside the boathouse before time runs out. The result reveals the traitor. Choose **New watch** for another draw.

## Puerto Bruma in 3D

The camera follows you from above. Roam as long as you like. Walk up the steps to the workshop, follow the high pier past the trawler, visit the north light, or cross the workboat Atalaya between the lobster dock and south pier. The workshop is open. Other houses and the lighthouse have closed doors. The 3D edition needs WebGL 2.

**Try a crew job first.** Leave the gold lens where it is. Press **C** to join Inés at the floodgate. She carries a reel from the supply chest and fits it to the winch. Hold **E** at the other wheel until the gate rises. Release to stop. The ratchet keeps your progress. You can walk away and rejoin at any time before the rescue.

The three deckhands prepare their equipment independently and tend the harbor between jobs. Press **C** for the nearest unfinished job, tap a deckhand’s name to choose their job, or walk to the equipment yourself. A partner who has already moved on will come back. You can skip any or all of these jobs.

After raising the gate, press **C** again to meet Luz on the south pier. Hold **E** to walk the boat along the pier together. Stay on the line until the flag goes up. If you let go, the boat stays where you left it. Press **C** or start walking to leave the job.

| Partner | Work site | Effect on this rescue |
|---|---|---|
| Inés, teal coat | Floodgate on the crossing | Stops breakers from knocking the lens out of your hands |
| Luz, rose coat | Signal boat on the south pier | Towing the boat and raising its flag buys 20 extra seconds |
| Nico, blue coat | North relay beside the lighthouse | Extends Mara’s searchlight call from 6 to 10 seconds |

| Action | Desktop |
|---|---|
| Move, relative to the camera | WASD or arrows, or click the ground |
| Sprint empty-handed | Hold Shift |
| Orbit and tilt | Right-drag, or use Q and R to orbit |
| Zoom | Wheel or + and − |
| Reset the view | F or the compass |
| Join or leave the suggested crew job | C |
| Turn a wheel or tow the boat with a deckhand | Hold E |
| Pick up or fit the lens | E |
| Call Mara, the bot keeper | Space |
| Pause, see controls or restart | Esc |
| Toggle sound | M |

On touchscreens, tap the ground to walk or drag from the lower left to steer. Drag elsewhere to orbit and pinch to zoom. Tap **Join**, a name or the wheel marker, then hold the action button to turn or tow. The gold diamond takes you to the rescue objective.

**Optional rescue.** From the starting view, hold **A + S** toward the brass lens and press **E** to start the 75-second clock (95 seconds with the flag). Stand still and press **Space**. Mara turns the lamp to signal the trawler. After it answers, head for the stairs, walk through the open door and press **E** near the brass stand. Without the gate, brace by standing still when a wave hits, stay in the beam or use the high pier. Inés follows after preparing the winch. If you drop the lens, pick it up yourself or wait beside it for her help. After a successful rescue, keep exploring and finish any remaining jobs. Restart resets the whole 3D run.

Free exploration at `/harbor` is for one local player with four cooperative bots, including Mara. Use **Night watch** at `/watch` for deception and a second seat.

## The Crossing, painted edition

The 75-second clock waits for your first move or action. Click a spot to walk there, or use **WASD** or **arrow keys**. Hold **Shift** to run while empty-handed. On touchscreens tap a destination. Tapping the gold diamond walks to the objective and interacts.

1. Walk down and left to the brass lens and press **E** to lift it.
2. Stand still and press **Space** to call Mara. Her searchlight takes time to turn. Hold the lens in the beam until the trawler answers.
3. Head up the stairs to the boathouse or take the longer raised pier on the left. On the flooded stones, stop to brace before a wave or stay in the beam. A hit makes you drop the lens. Pick it up again once you recover.
4. Enter the open door and fit the lens to the brass stand with **E**. The room is sheltered, but the storm clock keeps running.

**Esc** opens pause, instructions and restart. **M** toggles the optional soundscape. Refreshing the same tab reopens your run while the server still has it. The game uses a 3D character and searchlight effects over two painted scenes with a fixed viewing angle. Mara operates the lamp from the landing. This mission is for one human and one bot.

## Original multiplayer prototype

Players need separate browser sessions on the **same computer**. The crew needs three working systems and two people at the ferry. One player secretly wants the clock to run out.

- **Try it alone.** Choose **Practice with bots** for a full round with two computer players. Roles are drawn normally. You can exit practice during a round.
- **Play together.** Create a room and enter a player name. Open the same URL in fresh tabs or separate browser profiles. Join with the five-character code and different names. Copying the room code is safe. Avoid duplicating an occupied tab because some browsers copy its session. Keep each screen private.
- **Start and rematch.** The host can add bots to fill seats, remove lobby players and start at three. After the reveal, the host selects **Back to lobby** and starts another round with a new role draw. An explicit host departure passes control to another human.

### First round

1. Check your private role. Load two cells at the depot. Travel takes three seconds. Loading, repairing and disrupting each lock your next action for two seconds.
2. Select the beacon, relay or lock. Spend one cell to fill one bar. Each system needs as many bars as there are players. Return to the depot to refill.
3. Two different players repairing the same system within ten seconds grant it a 15-second shield. Coordinate with location pings and check the harbor log for recent activity.
4. With all systems full, get two players to the ferry. Either can launch for a crew win. The saboteur wins if the deadline arrives first, including ties.

The saboteur can also repair, bluff or spend one cell at an unshielded system to erase up to two bars. The 20-second cooldown is private. Disruptions report visitor counts over the last 15 seconds. Watch the map to interpret that evidence.

Tap buttons or use the keyboard. **1–5** select depot, beacon, relay, lock and ferry. **Space** runs the primary action, **X** disrupts when available, and **Tab** and **Enter** work with the controls. Sound is opt-in. The field guide leaves the clock running.

## Building the player edition

Use Node.js 22 or newer with `zip` and `unzip`. On an Apple Silicon Mac the default build also uses Swift, AppKit, the Apple command line tools and a standalone Node distribution with its matching LICENSE. The included Node binary keeps its existing signature. The Mac app is signed locally for a private playtest. It has no Developer ID distribution signature or notarization.

For the Mac build, run `npm run prepare:relay` once before packaging. It fetches the pinned official Apple Silicon binary and licence into `output/relay/` and verifies the hashes and Apple signing identity. No global installation is needed. The portable ZIP needs a separate connector only for online hosting.

```sh
npm ci
npm test
npm run test:browser
npm run release
npm run test:release
```

Find the app, portable folder, ZIPs, manifest and checksums under `output/releases/v0.2.0/`. The builder reads an explicit file list. It excludes other game clients, development modules, recordings, temporary rooms, local settings and QA evidence. To rehearse without touching an existing release, use `npm run release -- --candidate` and pass the printed folder to `npm run test:release -- PATH`. Use `--portable` to skip the Mac build.

The package check extracts each ZIP to an empty temporary folder, verifies its hashes and checks the shipped assets against the checkout. It opens local Chrome sessions from the player entry point, exercises both the bundled and system runtimes where available, and tests the Mac launcher’s local start and stop controls. The Wi-Fi and four-seat checks route synthetic guest addresses into the real HTTP handlers. The default tests open no LAN or internet access. A physical phone on the host’s network is a separate check in [the playtest plan](DESIGN.md#proposed-next-milestone).

## Verification

```sh
npm test
npm ci
npm run test:browser
```

`npm test` runs the deterministic engine and loopback HTTP suite with built-in Node tools. Only the browser test needs `npm ci`, which installs the pinned Playwright driver. It uses an existing local Chrome or Chromium. Set `CHROME_PATH` to its executable if discovery fails. On macOS, native Chrome diagnostics go to `chrome.log` beside each test’s screenshots. Page and console errors are still checked by the suite.

The browser test runs isolated Chrome contexts against a temporary loopback server, including touch emulation. It plays through a crew launch, both versions of the bot-assisted rescue and all three paired jobs. It covers interrupted holds, camera movement, stairs and the workshop. Two Night watch clients join, split jobs, reconnect, repair together, vote, pass the lens, reach both endings and replay. The default tests inject a server clock for deadlines. To test against the running Wi-Fi server, use `HARBOR_URL=http://127.0.0.1:4188 npm run test:browser`. This uses the advertised guest address on the same computer and skips injected timeouts. Check a physical guest device separately. Screenshots go to the ignored `output/playwright/` folder.

For [the paired ferry check](test/ferry.browser.mjs), use `npm run test:ferry`. It starts at the menu, pairs a desktop with an emulated phone, checks role privacy, uses recommended routes, flags a suspect, refreshes the guest, fires a flare, dodges a breaker and launches together. Replays cover a rope rescue, spectator mode, defeat, the reveal and a pocket swap. The [solo test](test/ferry.solo.mjs) follows conflicting reports, restores a stolen battery and releases both lines. Run it with `node test/ferry.browser.mjs --solo`. With the Wi-Fi server running, `HARBOR_URL=http://127.0.0.1:4188 npm run test:ferry` checks the advertised guest address, joining, movement, refresh and reset in real time on this computer.

[The four-player test](test/ferry.crew.browser.mjs) exercises private links, a full room, replacing a middle seat, refresh, radio calls, a four-person escape, a rescue, spectator switching and the shared loss. `node test/ferry.crew.browser.mjs` stays local. On macOS, Core Image reads a test QR from the rendered lobby. Add `--lag` to check a real-time run with 140 ms of artificial latency, lost replies to a join and a radio call, and a guest outage long enough for the other players to see the disconnect.

With explicit approval for temporary network access, use `FERRY_HOST=http://127.0.0.1:4199 node test/ferry.crew.browser.mjs` against a running online host to check the real guest link, movement and refresh in a separate room. Replace the port with the actual one printed by the host. For full matches with a test clock over a disposable relay, use `node test/ferry.crew.browser.mjs --tunnel` with `cloudflared` available. Test participants use the same computer. A separate device on cellular or another network still needs a human playtest.

## Architecture and limits

- [ferry/tunnel.mjs](ferry/tunnel.mjs) starts only for explicit online hosting. The public route leads to a guest-only server. A valid invitation unlocks browser assets. A separate credential is required to resume each seat. The private link stays out of normal HTTP paths, and host actions remain local. The host checks the public landing page before showing the invite and monitors it while hosting.

- [ferry/engine.mjs](ferry/engine.mjs) owns the storm, combat, wildlife, crew decisions, sabotage and evidence. [public/ferry/](public/ferry/) contains the shared chart, 3D scenery, controls and each player’s display. The client sends movement and action requests. The server checks costs, range, line of sight and timing. Rooms and interiors load locally.
- [harbor/night.mjs](harbor/night.mjs) owns private role draws, panel inspections, delayed outages, repair traces and votes. [server.mjs](server.mjs) handles invitations, authenticated seats and the opt-in guest listener. The guest interface serves the paired modes and their assets. Only the local host can start or reset a game. Neither seat receives the role before the result.

- [harbor/engine.mjs](harbor/engine.mjs) owns the 3D run, movement, keeper and mission. [harbor/crew.mjs](harbor/crew.mjs) runs the three deckhands and their paired jobs. [harbor/navigation.mjs](harbor/navigation.mjs) routes the player and crew over the same [terrain](public/harbor/terrain.js) that defines the rendered ground and obstacles. [public/harbor/](public/harbor/) builds the mesh geometry and renders it with native WebGL 2. Camera, waves, deck motion and visual interpolation run locally. The server uses nominal deck elevations. The 3D session, painted run and multiplayer room have separate credentials and command sequences. Reloading the same tab reopens your run for as long as the server retains it.
- [crossing/engine.mjs](crossing/engine.mjs) owns the rescue mission, routes, collisions, weather clock and keeper. [public/crossing/](public/crossing/) renders the articulated runner, storm, lighting, audio and controls. The client sends commands and smooths the returned positions. The server advances a practice session on each request, with a separate sequence and credential from the room game.
- [engine.mjs](engine.mjs) owns role draws, game rules, deterministic bot choices, timers and the per-seat view. The bots use the same actions as humans. No model or remote service runs during play.
- [server.mjs](server.mjs) serves an explicit file list and authenticated JSON endpoints. Tabs use independent random bearer credentials in session storage. The server applies each accepted command sequence once. During play, the visible tab polls about every 320 ms. Refreshing the same tab reconnects its seat.
- [public/](public/) holds original SVG illustrations, the responsive DOM board, canvas rain and Web Audio feedback. The public roster never contains other players' roles, inventory or private cooldowns during a round.
- Rooms live in memory and expire after 30 minutes without requests or a server restart. In the original multiplayer prototype, closing a tab abruptly reserves its seat and can strand the host. There is no account system, voice chat or persistence.

See [design notes](DESIGN.md) for the reasoning and the proposed playtest. [AGENTS.md](AGENTS.md) has the development handoff.
