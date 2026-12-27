# The itch.io page, ready to copy in

itch.io: Dashboard, then **Create new project**. Fill it in from top to bottom.

| Box on the form | What to put |
|---|---|
| Title | Hearthenfell |
| Project URL | hearthenfell |
| Short description | Build a fort, guard your fire, and go put out theirs. |
| Classification | Games |
| Kind of project | **HTML** |
| Release status | In development (itch.io's early access) |
| Pricing | No payments |
| Uploads | `hearthenfell-itch.zip` (beside this file), then tick **This file will be played in the browser** |
| Embed options | Embed in page, 960 wide, 600 high |
| Frame options | Tick **Mobile friendly**, orientation Landscape. Leave the fullscreen button off (the game has its own) |
| Genre | Action |
| Tags | top-down, pixel-art, base-building, team-based, medieval, bots |
| AI disclosure | **Yes**: Graphics, Sound, Text & Dialog, Code |
| Cover image | `cover.png` |
| Screenshots | `shot-1` to `shot-5`, in that order |
| Trailer | A YouTube link, if you put the trailer up there. It can wait |
| Visibility | **Draft** first. Press Save, play it on the page, then switch to Public |

The words on itch.io's form may differ a little from these.

## Description (copy from here)

**Three teams. Three forts. One fire each.**

Chop wood, break rocks and wall in your Hearth. Then grab a weapon, break into somebody else's fort and put their fire out. First team to 100 points wins.

**Free early access.** You can play all of it now, and it gets updated often.

**What you can do**

- Build walls, doors, watchtowers, turrets and a mortar
- Fight with swords, axes, spears, daggers, bows, a charged mace and a scythe
- Throw fireballs and firebombs
- Drive a Golem through the front wall
- Play in teams of 2, 4 or 6, on grass, snow and sand

**Play online with friends**

Here on itch.io you play with and against bots. Online matches with friends are free, with no download, at https://olympushunt.com/hearthenfell/

**Controls**

- Move: WASD or arrows. Shift sprints
- Attack: click (hold to charge the mace or draw a bow)
- Roll: Space
- Build: B, then a number
- Open or take: E
- Heal: H. Swap weapon: Q

On a phone, turn it sideways and use the buttons on the screen.

**How it's made**

Hearthenfell is an InspiraPixel game. AI tools write the code, pixel art, sounds and text; a person directs and tests it, with help from family and friends who play it. It's still being worked on, so tell me in the comments what's fun and what isn't.

## When the game changes

`node tools/itch.mjs` makes a new `dist/hearthenfell-itch.zip` from the built page; copy it here. On itch.io: Edit game, delete the old zip, upload the new one, tick **This file will be played in the browser** again, Save.
