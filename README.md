# Harbor Blackout

**The Last Ferry** · 1–4 players · 10 minutes · Community alpha 0.2.0

## [▶ Play now](https://givtaj.github.io/harbor-blackout/)

Choose **Start solo** to play in your browser. No download or account needed. [Playing with friends?](#bring-up-to-three-friends)

A storm is closing in on Puerto Bruma. You have ten minutes to light the beacon, fuel the ferry and get everyone aboard. Five locals are helping. One of them is trying to sink the boat.

Press **E** or tap **Search case** beside the boathouse. Press **M** or tap the chart to pick a walking route. Reloading the solo page starts over.

<a href="https://givtaj.github.io/harbor-blackout/" aria-label="Play The Last Ferry solo">
<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/ferry-still.webp">
  <img src="docs/ferry.webp" width="864" alt="Four crew members split up outside the lit boathouse. The player in yellow dodges a hound on the wet stone crossing.">
</picture>
</a>

*The opening seconds of a four-player run in Chrome, played with automated controls.* [Still image](docs/ferry-still.webp)

## Play locally

**[Download the portable ZIP](https://github.com/givtaj/harbor-blackout/releases/download/v0.2.0/The-Last-Ferry-0.2.0-portable.zip)** · [Mac app for Apple silicon](https://github.com/givtaj/harbor-blackout/releases/download/v0.2.0/The-Last-Ferry-0.2.0-mac-arm64.zip) · [v0.2.0 release notes and checksums](https://github.com/givtaj/harbor-blackout/releases/tag/v0.2.0)

**Quick start** — Extract the portable ZIP, open a terminal in **The Last Ferry Portable** and run `npm start` with [Node.js 22 or newer](https://nodejs.org/en/download). Open the address it prints and choose **Start solo**. Only the host needs a download.

**Mac users** — The app requires macOS 14 or newer and includes Node.js. Apple Gatekeeper rejected this locally signed, unnotarized build in our check. We recommend the portable ZIP if macOS blocks the app.

Both downloads open directly into The Last Ferry. Use a browser with WebGL 2 and graphics acceleration. If you also want the earlier game modes, run the source checkout with Node.js 22 or newer. No dependency installation or build step is needed.

```sh
git clone https://github.com/givtaj/harbor-blackout.git
cd harbor-blackout
npm start
```

Open [The Last Ferry](http://127.0.0.1:4177/ferry) and choose **Start solo**. Move with **WASD**, press **E** to search the turquoise case beside the boathouse and use **M** to plan a route. On touchscreens, drag the stick or tap the ground. Press **H** for the field guide. Stop the server with **Ctrl+C**.

The default server listens on this computer only. The [main menu](http://127.0.0.1:4177/) also has free exploration, Night watch, the painted Crossing and the original multiplayer prototype.

## Bring up to three friends

The [browser edition](https://givtaj.github.io/harbor-blackout/) is for solo play. For multiplayer, one person [hosts the game locally](#play-locally) and up to three friends join by invitation in a browser. Choose one command in the portable folder or source checkout. In the Mac app, choose **Play on this Mac**, **Host on Wi-Fi** or **Host online** instead.

| Where you are playing | Host command | How friends join |
| --- | --- | --- |
| One computer | `npm start` | Click the code in the [lobby](http://127.0.0.1:4177/ferry) and open the copied link in a fresh window per player. |
| Same trusted Wi-Fi | `npm run wifi` | Open the [Wi-Fi lobby](http://127.0.0.1:4188/ferry) on the host. Guests scan the QR code or use the guest address and code. |
| Different networks | `npm run internet` | The Mac app includes [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/). Terminal hosts install it first. Open the local lobby and wait for **Copy invite link**. Share the full HTTPS link privately. |

Check the names and choose **Start together**. All human players are teammates. Keep the host awake and the server running. To reconnect, refresh the same tab. Stopping the server ends the room.

Online hosting uses a temporary Cloudflare tunnel. Anyone with the invite can claim an open seat. Keep room codes, QR images and links out of public posts. There is no public lobby or account system. [Connection and recovery guide](docs/field-guide.md#invite-friends-over-the-internet)

## Who do you trust?

- **Split up or stay together.** The warehouse and tunnel hold supplies. Searching separately saves time, but a friend might be the only witness when the fuel disappears.
- **Compare radio calls.** A local can lie about a sighting. You have one set of cuffs. Check the chart before you use it.
- **Guard the stern.** Someone crouched by the engine might be priming the pump or cutting its hose. Protect the engine, cast off both lines and check the ship’s log after the escape.

[Controls and tactics](docs/field-guide.md) · [Design and rules](DESIGN.md) · [How the harbor was made](docs/crossing-art.md)

## Roadmap

The next milestone is a [four-person playtest across different networks](DESIGN.md#proposed-next-milestone), including a physical phone.

- **Joining and reconnecting** — Check that a new crew can join unaided, recover a dropped seat and finish a round.
- **Movement and animation** — Check foot contact on stairs, warning time for a dodge and whether a rescue is readable in rain on a small screen.
- **Traitor balance** — Compare each player’s suspicions with the ship’s log. Look for an obvious giveaway or a strategy that lets everyone ignore the traitor.

## Contributing

[Open an issue](https://github.com/givtaj/harbor-blackout/issues) with your browser, device, player count and the moment something went wrong. For balance feedback, tell us what you thought happened before reading the ship’s log. Remove names and invitations from screenshots.

For code changes, run `npm test`. For browser or multiplayer work, also run `npm ci` and `npm run test:browser` with Chrome installed. Include your checks in the pull request. Document the origin of any new art.

[Developer guide and local builds](docs/development.md) · [Contributor notes](AGENTS.md) · [Player edition guide](release/PLAY.txt)

## Source and licenses

The code and documentation use [GNU AGPL v3 only](LICENSE). The [listed artwork and gameplay captures](NOTICE.md) use [CC BY 4.0](docs/licenses/CC-BY-4.0.txt) to the extent we hold the rights. We reserve the project’s names and logos as brand identifiers. See [credits and branding](NOTICE.md) for attribution and details on hosting a modified version.
