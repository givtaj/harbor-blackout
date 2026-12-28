# Harbor Blackout · Source and credits

Copyright © 2026 givtaj and Harbor Blackout contributors.

[Get the source for Harbor Blackout and The Last Ferry](https://github.com/givtaj/harbor-blackout).

## Code and documentation

The program, build tools, tests and original written documentation are licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`). This includes the code that generates the 3D models, shaders, animation and sound. You may run, study, modify and share the program under that license. It comes without warranty.

If you run a modified version for others over a network, give those users a prominent way to obtain the corresponding source of your version at no charge. Update the source links in your build to point to that source. See section 13 of the license. Keep private credentials, room links and player data out of source archives.

## Artwork and gameplay capture

To the extent we hold rights in the following visual works, we offer them under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). The [full legal text](docs/licenses/CC-BY-4.0.txt) is included. This grant covers the visual works, including the visual design of the marks. It does not grant trademark rights.

| Files in the source repository | Origin |
| --- | --- |
| `public/chart.svg`, `public/harbor.svg`, `public/mark.svg`, `public/title.svg` | Original map, harbor illustration, lighthouse emblem and lettering |
| `public/crossing/quay.png`, `public/crossing/workshop.png`, `public/harbor/materials.png` | OpenAI image generation for this project, using the original Puerto Bruma concept. The prompts and process are in [the art notes](https://github.com/givtaj/harbor-blackout/blob/main/docs/crossing-art.md). |
| `docs/harbor.png`, `release/mac/Harbor.jpg` | Captures of the menu and 3D harbor |
| `docs/ferry.webp`, `docs/ferry-still.webp` | A four-player session in The Last Ferry with automated inputs and fictional names |

For example, credit the art as “Harbor Blackout, © 2026 givtaj and contributors, https://github.com/givtaj/harbor-blackout, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/”. Describe any changes you made and retain the applicable notices.

## Names and logos

The project reserves its rights in the **Harbor Blackout** and **The Last Ferry** names, lighthouse emblem and wordmark as identifiers of the official game. You can identify the original project and credit it. The licenses grant no right to present a fork as an official release or imply endorsement. Please give independent releases a distinct identity.

## Other software

The repository includes no third-party runtime binaries. The optional Mac builder packages Node.js and the Cloudflare `cloudflared` connector with their own license files in `Contents/Resources`. Browser tests use `playwright-core` under Apache-2.0. It is a development dependency. Third-party software, reference links and the license texts themselves retain their own terms.
