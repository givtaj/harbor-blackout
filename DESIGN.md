# Harbor Blackout design notes

## The Last Ferry

**[Community alpha 0.2.0](https://github.com/givtaj/harbor-blackout/releases/tag/v0.2.0)** supports one to four human teammates and a ten-minute storm. Every guest plays in a browser. The source checkout, Mac app and portable edition start locally by default. Wi-Fi and private internet hosting are separate, explicit choices. The host owns the clock and the game. Rooms disappear when hosting stops. There is no public matchmaking or persistent server.

The new playtest starts at [the ferry lobby](http://127.0.0.1:4177/ferry). Up to four people share the harbor with five autonomous survivors. One of those five is working against them. The original modes keep their rules and rooms. The ferry uses the same follow camera, terrain and runner rigs and adds a house, salt warehouse, a tunnel between shores and a boarding ramp to a separate playable deck.

The first decision is whether to split up. Splitting up makes an indoor search faster and leaves a lone runner vulnerable to an ambush. Staying together gives the group several views of a disputed event. NPCs can search the exposed docks and bring finds home. At the start only one fuel can is outside. A team looking for a quick escape needs to risk an indoor search. Three pockets force a choice between taking care of an injury, repairing a route and saving parts for the engine.

### Pressure and counterplay

| What the player sees | Decision and cost |
|---|---|
| An orange attack lane, a raised hook or a breaker crossing the quay | Evade with a 22-stamina dodge, leave the lane, or risk a counterattack. A flare can stop a chase and light up fog. The same ammunition pays for an early pickup. |
| Shutters jam, a crossing breaks or a friend falls into the water | Pry the exit open slowly, spend tools to clear it faster, or use the tunnel. A rope works from the bank. Revival on land takes longer without a medkit. Call for help to share your position. |
| Fog at two minutes, flood at four, shelter lost at six | The storm changes sight lines, routes, warmth and the landing. Once the beacon and tank are ready, one flare advances storm time at five times normal speed until the ferry docks at eight minutes. The tide closes the run at ten minutes. |
| A tip about supplies or an accusation over the radio | Compare your own sightings with your partner’s account. A survivor can tell the truth, miss an event or be trying to draw you away. Accurate reports and lies use the same markers. A public detention marker lets either player undo an arrest. |
| A name in the chart’s sightings | Flag one suspect at a time. Your call goes over the radio and has a three-second cooldown. Choose the same name to retract it. A flag gives no hidden location, verdict or restraint. |
| The pack is full beside an opened supply | Choose which pocket to leave behind or keep all three. An exchange requires the same visible item to still be in reach. A player arriving second cannot take an already claimed item. |
| Fuel is disappearing | The tank offers a 75-second padlock for one tool kit. All players see the countdown and can still add fuel. Simultaneous requests consume only one kit. The same tools could protect the engine later. |
| The rescue timer runs out | The eliminated teammate can switch between surviving players’ views. They cannot act or inspect that player’s pockets, notes or options. |
| A survivor working at the stern | A pump check and a cut both take 3.2 seconds. A running pump extends a 28-second leak deadline by 12 seconds. The traitor can help under observation. A shove interrupts either job. Shielding the engine costs a battery and tools. |
| The ramp is lifting | Two different crew members release opposite lines within 9.2 seconds or a lone active runner has 15.5 seconds for both. Once both are loose there are 8.2 seconds to defend the deck or stop departure. A free saboteur aboard without a shield can sink the ferry. The reveal names everyone who escaped or was left behind. |

Simulation time, costs, collision, role draw, weather and outcomes belong to [the ferry engine](ferry/engine.mjs). Each seat gets its own observed world, recent sightings and messages. NPCs use local observations and public radio calls. A suspect’s hidden task, intended route, private memories and unopened cargo are excluded from every player view. The server tells a player whether a visible character is working. It withholds the purpose of that work. The players are always teammates.

The chart suggests the tunnel, salt warehouse, house and open docks as separate opening searches. A radio button announces a job or asks the crew to wait. It shares the three-second cooldown with suspect calls and gives no proof of an item or task. It remembers which rooms that runner has entered and highlights useful supplies in sight. It cannot say which distant rooms have been looted. Walking a route never opens a case, spends resources or picks a suspect.

The ship’s log records completed acts, rescues, losses, radio lies and major launch events. Only a verdict releases the latest 80 entries and final suspect calls to every seat. The log shows elapsed time from the start, even if the storm clock was accelerated. A player who missed the boat sees a personal result alongside the crew’s outcome. Back to lobby clears both the log and the calls.

## Puerto Bruma in 3D

The first 3D playtest asks whether the harbor feels good to cross on foot. It opens on the same quay as the painted edition. The stone road, wooden piers, market, workshop, fishing boats, steps and lighthouse now share one coordinate system. Holding a diagonal from the default view lines up the approach to the workshop. The elevated camera follows the runner with a short damped delay. It keeps its bearing through character turns. A player can orbit, tilt, zoom and reset it. Obstructing walls lower and the roof comes off as the runner walks through the door.

In free exploration, roaming is untimed. Picking up the lens starts the rescue clock. This gives the player a chance to learn the ground and the camera first. Mara stays at her lamp. She can track the exposed road and raised pier, and cannot follow the runner behind the boathouse or across the port. Bracing, moving under her light and taking the sheltered route all protect the lens. After installation, the player can keep exploring.

The outer route leads from the fish market to the south pier. Two gangplanks link the lobster dock and pier across Atalaya’s deck. The slipway and workshop lane lead to the north light and back to the trawler wharf. The other boats, lighthouse interior and houses beyond the quay are scenery. Night watch shares this map, camera and movement with free exploration.

### The harbor watch

The player can see three deckhands leave the crossing on different errands. Inés brings cable to the floodgate, Nico carries a battery to the north relay and Luz takes signal flags from the market to a skiff on the south pier. They walk the same ground as the player, slow down to 2.45 metres per second with a load, spend time collecting and fitting it, and brace for a breaker. After setting up their equipment they check the docks, piers and stores. Calling for help brings a deckhand back on foot. They never complete a paired job alone.

Pressing C calls the nearest unfinished job’s partner and routes the player to their own position. Tapping a deckhand’s name selects that person directly. At the gate and relay the player takes the left wheel and their partner takes the right. One uninterrupted turn takes 2.8 seconds. On the south pier the player takes the bow line and Luz takes the stern. They walk 11.2 metres toward the shipyard and raise a signal flag. The tow and hoist take 7.2 seconds in all.

The server advances the job only while the gear is fitted, both people are in position and the player holds E or the touch control. Releasing the control stops work and preserves progress. Manual movement or C leaves the job. Both people return to the boat’s new position when they rejoin the tow. A lost input expires within 380 milliseconds. Pausing freezes travel and releases the grip.

Free exploration allows skipping every preparation. Raising the gate prevents knockdowns. Hoisting the flag buys 20 extra seconds. Charging the relay adds four seconds to each six-second searchlight call. Picking up the lens commits the crew to the rescue. Inés helps recover a dropped lens if the player stays beside it. The player can pick it up sooner by hand. Unfinished work is available again after a win. Restart clears every preparation.

### Night watch

The host starts a shared 120-second clock. One or two players have to finish any two jobs, recover the single lens, signal the trawler and install the lens. Each deckhand can pair with one runner at a time. Both runners can call Mara for the carrier. They can hand the lens over within 1.95 metres on the same level and side of the workshop door. A lost connection drops the lens and releases the job after eight seconds. Only the host can restart. Starting a new watch draws roles again.

One of Inés, Nico and Luz secretly works against the rescue. All three still bring equipment, work with the players and inspect the same two fuse boxes on foot. Each inspection takes 1.9 seconds. A runner guarding within 1.85 metres at the end of the visit prevents tampering. An unguarded traitor can leave a fuse that trips 3.2 seconds later, giving them time to move away. There can be only one pending or tripped fuse. A reset gives ten seconds of protection from another attempt.

A cut costs eight seconds, extinguishes Mara’s lamp and blocks pickup, signaling and installation. Players can keep doing jobs. Resetting the affected box takes 2.4 seconds of work, or 1.2 with both players. Each repair leaves a trace shared by two tool kits. The second trace rules out the other suspect. The log shows elapsed time and both players’ votes. Agreeing revokes one person’s access for the entire watch. A wrong vote leaves the traitor free to act. A correct one cancels pending sabotage, but players must still reset any tripped fuse and complete the rescue.

Only the server holds the role, pending fuse and inspection plans. Players see the same public actions before a cut. The result names the traitor after the beacon is lit or time expires. The two human seats always belong to the rescue crew. Mara remains the keeper.

## The Crossing, painted edition

The first playable area tests whether guiding a person through a storm feels good. Players can walk freely across the quay, along a raised pier and into a boathouse. The camera follows at an elevated angle, then moves closer indoors. A procedural 3D runner and lens share the frame with painted scenery, a fixed keeper, moving light, rain and breaking waves.

The runner carries the lens with both hands and loses the ability to sprint. A whistle draws Mara's searchlight for six seconds. Standing still in the beam for 1.4 seconds signals the trawler. Every nine seconds a breaker crosses the low road. Moving outside the beam at the crest causes a stumble and drops the lens. Standing still, staying in the light or using the high pier avoids the hit. The player has 75 seconds to signal and install the lens in the boathouse.

The [review footage around the blizzard and cabin](https://www.youtube.com/watch?v=3x4kUFIr3CU&t=126s) showed the shift from gathering together to losing sight of distant landmarks, then moving into a warm interior. This informed the contrast between the exposed causeway and the workshop. The footage was sampled with playback muted.

## Original multiplayer experiment

Two players can split up and fill bars faster, or follow each other to protect a critical system. A waiting saboteur can bluff a repair, spend a scarce cell now, or save the disruption for the moment the crew heads to the ferry. That timing decision is the center of the game.

Puerto Bruma is an invented Mediterranean port. The hill lights, cranes, beacon and choppy water draw on Barcelona's waterfront. The engineering influence is a readable set of dependencies. A paired repair is a commitment another player can observe. The strategic read is whether the next move matches the last radio call.

## What informed the prototype

The first prototype drew on [Shubhankar Parijat’s written review, February 8, 2021](https://gamingbolt.com/project-winter-review-liar-liar). The [official press kit](https://www.projectwinter.co/presskit/presskit.html) describes the reference game's cooperation and sabotage, and the [Steam page](https://store.steampowered.com/app/774861/Project_Winter/) explains the later streamlined mode.

| Observation from the review | Design response |
| --- | --- |
| Survival pressure makes trust consequential. | One visible 105-second deadline makes every trip a tradeoff. The crew must launch before the storm. |
| Many survival meters overwhelm beginners. | One carried resource, a two-cell limit, a private role with a goal and one context-sensitive primary action. A solo practice room teaches the full loop. |
| Stacking advantages on the hidden side can skew matches. | All players share travel time, load capacity, work delays and radio access. Disruption costs a cell, has a 20-second cooldown and can be blocked with a paired repair. |
| Repeated environments and objectives lose novelty. | One fixed map supports learning timings. Different crews can split, shadow or pair. A second layout should test a different strategic choice after the first is balanced. |
| Clear art and dependable connections matter. | Five distinct silhouettes, numeric bars, touch targets, keyboard shortcuts, refresh recovery and server-side command deduplication make timing readable. |

## Information boundaries in the original prototype

The server draws one saboteur per round. Each seat receives only its own role, cells and timers, alongside public destinations, system status and recent events. Travel commits to a destination immediately and locks work for three seconds. The ferry checks actual readiness. Repairs and radio calls identify the actor. A disruption reports damage and a count of recent visitors without naming the actor. A lone visible visitor may still be a strong tell. The end screen reveals the roster and roles, even when a player leaves after the round.

## Proposed next milestone

### Solo from the README

Open **Play now** in a fresh browser on a laptop and a phone. Choose **Start solo**. Check whether a new player can search the first case, use the chart and identify which two supplies they need without help. Try to explain a suspicious radio report before reading the ship’s log. Play again after an escape or loss. Reloading should return to a fresh solo menu. The **Multiplayer** link should lead to the private hosting instructions.

The [static browser check](test/pages.browser.mjs) covers controls, the first pickup, movement, both endings and replay. A physical phone and a first-time human player remain separate playtests.

### The Last Ferry with four players over the internet

The host runs `npm run internet` with `cloudflared` installed or chooses **Host online** in a local Mac build. The temporary HTTPS link opens up to three guest places while the host stays on loopback. Keep the link private. Starting, changing the link or removing a guest invalidates outstanding invitations. A returning player resumes their own seat in the original tab. Removing a middle guest never changes the other players’ identities or coats.

1. Invite a laptop and at least one phone on a different network. Use both the QR and the copied link. Confirm that nicknames, coat colors and open places make sense without coaching. Reject a fifth player. Replace one guest and check that the old link no longer works.
2. Start with four and split the opening search. Ask players to call jobs using the radio. Check if following the suggested route helps, if the third and fourth search feel worthwhile, and whether a late guest can move, turn and dodge comfortably under real network delay.
3. Drop a connection for at least eight seconds and recover the same coat. Try a refresh in the original tab too. While running past a doorway, question a local. If the prompt changes in transit, the crew member should stay on the same side of the door. Try a rope rescue between guests and switch another player’s spectator view. Check that the view never shows someone else’s pockets or private sightings.
4. Get the whole crew aboard and use the third and fourth players to release the two lines. Try a second round with the traitor free. Compare what each player noticed with the ship’s log before replay. Check whether four players can win without having to investigate anyone.
5. Stop hosting and confirm that the old link cannot admit anyone. Keep a note of time to join, missed inputs, unexplained disconnects, who made it aboard and the crew’s explanation of the ending. Keep invite strings and names out of test reports.

[Rules](test/ferry.crew.test.mjs), [guest access](test/internet.test.mjs) and [four Chrome players](test/ferry.crew.browser.mjs) are repeatable checks. The acceptance step is a real group across networks, including a physical phone.

### The Last Ferry with two people

For the first private playtest, open **The Last Ferry.app**, select **Host on Wi-Fi** and keep the app open. The alternative is `npm run wifi` in the portable folder. Use the actual guest address on the screen. The first question is whether two new players can find supplies, make a reasoned accusation and explain the ending without coaching. Treat their answer as the release feedback.

1. Use [the Wi-Fi lobby](http://127.0.0.1:4188/ferry) with one physical phone and one desktop. Join by QR and by manual code on separate runs. Without coaching, ask both players to identify their coat, search a case, explain the first supply decision and find each other after entering different rooms. Check how long it takes to discover the chart and how easily a player can move while under attack.
2. Walk the low road during a storm. Time a dodge, miss the next one and try a rope rescue. Repeat the rescue with an NPC helper. Have one player carry an injured survivor. Check for blocked doors, dropped supplies at entrances, dead time, accidental throws and visual warnings that arrive too late. Reload the guest tab during a run.
3. Give each player a chance to explain a conflicting report before opening the chart. Make an incorrect arrest and find that survivor again. Check whether a crew member operating the pump looks convincingly similar to one cutting the hose. Try a deliberate interruption, an engine shield and an unguarded departure. Record what the players knew when they chose, alongside the actual role at reveal.
4. Compare a normal crossing with one early call. Try both landings and stop a launch to wait for a straggler. Replay solo and finish both lines. Look for periods with no decision, a repeatable opening that skips danger, or a single tell that gives the traitor away. Count who actually escaped. A completed network test cannot establish whether a round was enjoyable.
5. Spend at least 16 seconds in the lobby before starting. Check that the view stays sharp when moving and that each player can recognize the others by their coats and headwear in the rain. Watch foot contact on steps, the roll, a hound’s lunge and a rescue. At the stern, check that the hose splits only when the leak starts. Confirm the gangway stays down for late arrivals until the launch succeeds. Try the ending with reduced motion on one device.

6. Try a pocket swap, radio a suspect and compare both guesses with the ship’s log before returning to the lobby. If someone dies, check whether following the other person makes the remainder worth watching. Ask which decision they would change on a second run.

Repeatable checks live in [the rule tests](test/ferry.test.mjs), [the animation and resolution tests](test/ferry-art.test.mjs), [the paired run](test/ferry.browser.mjs), [the solo escape](test/ferry.solo.mjs) and [the extracted package tests](test/release.browser.mjs). The physical two-device playtest and player feedback remain open.

### Night watch on two devices

1. Run `npm run wifi`, open the [host lobby](http://127.0.0.1:4188/watch) and join on a physical phone using the QR code. Repeat by entering the address and code. Check both players can identify their own coat, move independently and understand the teammate arrow.
2. Split the gate and tow. Compare the views when the light goes out. Repair once alone and once together. Ask what evidence each player noticed before opening the log. Try a split vote, then a matching one. Check that the reveal comes only at the end.
3. Pass the lens, have the other runner call Mara and carry it up the steps. Disconnect the carrier and recover the dropped lens. Reconnect in the same tab, finish a rescue and replay to a timeout. Record input lag, missed holds, unfair clues and whether an early sprint can consistently skip the threat.
4. Compare a guarded box with an unguarded one. Tune the first opportunity for sabotage if players can reliably finish before seeing a cut. Browser emulation on one computer covers shared state and controls. The physical Wi-Fi test remains a separate acceptance check.

### Free exploration and crew behavior

1. Start [in 3D](http://127.0.0.1:4177/harbor) and leave the lens on the road. Follow the three deckhands with the camera. Try C at the floodgate. Can you tell what Inés brings, which wheel is yours and when to hold E? Release halfway, walk away, then rejoin.
2. Visit Luz on the south pier and Nico beside the lighthouse. Try one job by tapping a name and another by walking there. Stop the tow halfway, let Luz head back to work, then rejoin. Can you tell where the lines lead, when your partner is ready and what changes when the flag goes up? Check controls on touch as well as keyboard.
3. Pick up the lens and call Mara. Repeat after a restart without preparing the harbor. Try the low road and high pier, let a wave dislodge the lens, then wait beside it for Inés. Record whether the gate, signal flag and longer beam materially changed a decision.
4. Sprint, reverse and turn on the wooden pier, circle the workshop and board Atalaya. Watch for snagging, clipping through a partner and jitter on stairs. Check doorway visibility and the stand against the [painted edition](http://127.0.0.1:4177/crossing). Rotate while walking, then reset with F.

The next decision is whether the crew feels responsive when you change your mind mid-job or leave to deal with an outage.

### Separate multiplayer balance test

Run several human rounds at three and six seats. Record the time of the first paired repair, time left at launch, disruptions blocked and whether anyone could explain the final tell. Test whether a solo visitor is too obvious and whether crews can win by ignoring the hidden player. Tune one timing at a time before adding a second route layout. Later, consider delayed spectator views, post-round replay and private tournament rooms. Those require a separate plan for remote connections and role-safe history.
