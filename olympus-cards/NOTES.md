# Olympus Hunt Cards: the pack-opening prototype (v0.3)

**What comes next is in `PLAN.md`:** Trading Cards in both games, coins, gems, achievements, the shop and new sets.
v0.3 finished the plan's step 1 (card polish); the next step is the Olympus Hunt release (`PLAN.md` §9, step 2).

A feel test for a card-collecting game set in Olympus Hunt's world. It covers opening packs and a library. There is
no economy, no trading and no server yet. The question it answers: is opening one pack fun on its own?

## Play it

`public/index.html` is the whole game. Open it in a browser. Add `#mythic` or `#epic` to the address to make every
pack's last card that rarity, to see the big reveals without waiting for the odds.

- **Open:** click or tap the pack, press Open pack or Space, or drag across it to tear it yourself. The tear only goes
  forward, the crinkle gets brighter the faster you drag, and light leaks out in the colour of the best card inside: silver-blue for Rare,
  gold for Epic, white for Mythic.
- **Turn:** tap, click, swipe or press Space. Commons come first and the best card is always last. Rare and better
  give a warning before they turn: the card trembles, glows and hums. Epic and Mythic also dim the room, and a
  Mythic freezes time for a moment when it lands.
- **Library** (L): all 25 cards by number, with shadows for the ones you haven't found. Tap a card to tilt it in the
  light. The pack odds are at the bottom, and nothing else. The library is saved in this browser only (clear the site's
  data to start again).
- M mutes the sound. Esc closes the library or a close-up.

## Where things live

| File | What's in it |
|---|---|
| `src/00_style.html` | The CSS: Olympus Hunt's colours and fonts, card faces, foil and glare layers, library. |
| `src/01_body.html` | The page: the room, the stage, the top bar, the library, the close-up. |
| `src/10_data.js` | **The cards, rarities and pull rates** (`CARDS`, `RAR`, `SLOTS`, `FOIL`), `rollPack`, the save. `big: true` marks a creature Olympus Hunt draws at twice the size (its `scale: 2`). |
| `src/20_cards.js` | Drawing: scenes behind the art (`SCENES`), card fronts, the back, empty library slots, the pack and its tear, the room. `sprScale()` sets each creature's size in fixed steps (2x, 3x for giants; on a Mythic 3x for a god, 2x for a Titan), so sizes match the game. `MYTH_PT` is where a Mythic's solid text panel starts. |
| `src/30_audio.js` | All the sound effects, synthesized (`SFX`). |
| `src/40_motion.js` | Springs (`Body`), particles, screen shake, hit-stop, the main loop. `LITE` (Chromebooks, low-power machines) halves the particles and repaints the foil less. |
| `src/50_pack.js` | Tearing the pack. |
| `src/60_reveal.js` | The cards coming out, the build-up before a good card turns, the tray, the summary. |
| `src/70_library.js` | The library and the close-up. |
| `src/90_main.js` | State, layout for each screen size, input, start-up. `window.__cards` is a test hook: keep it. |
| `build.py` | Joins `src/` into `public/index.html`. **The sprites are Olympus Hunt's**: it copies the sprite code out of `game-src/20_art.js` and `25_titan_art.js`, so changing a sprite there changes its card. |
| `test/check.js` | Plays it in a headless browser on a desktop, an upright phone and a sideways phone, and checks every creature's size and every card's words fit. Screenshots go in `test/out/` (`sheet.png` shows every card). |

```bash
python3 olympus-cards/build.py
node olympus-cards/test/check.js      # exits 1 on any failure
```

## What it would take to become the real game

1. **The server opens the packs.** In this prototype the browser decides what's in a pack. That's fine for a feel
   test, but anyone could edit in a Zeus. The real game's Worker should roll every pack, keep each card as a row in
   D1 (with an owner and a serial number), and have the page only animate what it's told. Log in with Olympus Hunt
   accounts, the way Brick & Coin does.
2. **Coins and a reason to use cards:** a daily free pack, packs bought with coins, and a weekly Hunt against an Olympus
   Hunt boss with your 5 best cards. Each boss's weakness makes certain cards worth more that week.
3. **Trading:** listings and buy offers per card, direct trades, and a price chart per card. Trades go through one
   Durable Object so two people can't buy the same card at once. A market fee and turning duplicates into scrap are
   what keep prices from collapsing.
4. **No real money for packs.** Selling random packs of tradeable cards for real money counts as gambling in some
   countries.
