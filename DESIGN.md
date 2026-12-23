# Harbor Blackout design notes

## The decision

Two players can split up and fill bars faster, or follow each other to protect a critical system. A waiting saboteur can bluff a repair, spend a scarce cell now, or save the disruption for the moment the crew heads to the ferry. That timing decision is the center of the game.

Puerto Bruma is an invented Mediterranean port. The hill lights, cranes, beacon and choppy water draw on Barcelona's waterfront. The engineering influence is a readable set of dependencies. A paired repair is a commitment another player can observe. The strategic read is whether the next move matches the last radio call.

## What informed the prototype

The requested [GamingBolt video](https://www.youtube.com/watch?v=3x4kUFIr3CU) was identifiable by title. Its audio and transcript were unavailable in the research tools, so the analysis here draws on [Shubhankar Parijat’s written review, February 8, 2021](https://gamingbolt.com/project-winter-review-liar-liar). The [official press kit](https://www.projectwinter.co/presskit/presskit.html) describes the reference game's cooperation and sabotage, and the [Steam page](https://store.steampowered.com/app/774861/Project_Winter/) explains the later streamlined mode.

| Observation from the review | Design response |
| --- | --- |
| Survival pressure makes trust consequential. | One visible 105-second deadline makes every trip a tradeoff. The crew must launch before the storm. |
| Many survival meters overwhelm beginners. | One carried resource, a two-cell limit, a private role with a goal and one context-sensitive primary action. A solo practice room teaches the full loop. |
| Stacking advantages on the hidden side can skew matches. | All players share travel time, load capacity, work delays and radio access. Disruption costs a cell, has a 20-second cooldown and can be blocked with a paired repair. |
| Repeated environments and objectives lose novelty. | One fixed map supports learning timings. Different crews can split, shadow or pair. A second layout should test a different strategic choice after the first is balanced. |
| Clear art and dependable connections matter. | Five distinct silhouettes, numeric bars, touch targets, keyboard shortcuts, refresh recovery and server-side command deduplication make timing readable. |

## Information boundaries

The server draws one saboteur per round. Each seat receives only its own role, cells and timers, alongside public destinations, system status and recent events. Travel commits to a destination immediately and locks work for three seconds. The ferry checks actual readiness. Repairs and radio calls identify the actor. A disruption reports damage and a count of recent visitors without naming the actor. A lone visible visitor may still be a strong tell. The end screen reveals the roster and roles, even when a player leaves after the round.

## Proposed next milestone

Run several human rounds at three and six seats. Record the time of the first paired repair, time left at launch, disruptions blocked and whether anyone could explain the final tell. Test whether a solo visitor is too obvious and whether crews can win by ignoring the hidden player. Tune one timing at a time before adding a second route layout. Later, consider delayed spectator views, post-round replay and private tournament rooms. Those require a separate plan for remote connections and role-safe history.
