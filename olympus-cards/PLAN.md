# Inspirapixel Trading Cards: the full plan

Connor approved this design on 12 Dec 2026. It turns the pack-ripping prototype in `olympus-cards/` into a Trading Cards
menu inside **both** Inspirapixel games, Olympus Hunt (olympushunt.com) and Brick & Coin (brickncoin.com), on the
Inspirapixel accounts both games already share. The numbers below are a starting point: tune them, but keep the rules.

## 1. Where things are

| Path | What |
|---|---|
| `olympus-cards/` | The prototype: rip a pack, flip five cards, a Library of 25 Olympus Hunt cards. `NOTES.md` explains it; `build.py` copies Olympus Hunt's sprite code into it; `test/check.js` is its Playwright test; `tools/pack_sim.js` checks the pack balance. Published privately as a Claude artifact. |
| `game-src/` | Olympus Hunt's source parts. `python3 game-src/build.py <outdir>` writes `site.html`, which becomes `public/index.html`. |
| `game-src/01_body.html` | The title menu (`.title-actions`: Play, Saves, What's new, Community) and the Brick & Coin banner (`a.vote-banner.ad-brick`). The Trading Cards button and banner go here. The version tag (`Version 1.1`) is at the bottom; release notes are in `game-src/94_news.js`. |
| `src/index.js` | Olympus Hunt's Worker: accounts (`users`, `sessions`, `authed()`), `/api/register`, `/api/login`, `/api/me`, `/api/saves/1-3` (saves are checked by `checkSave()`, with a base/_at conflict check), forum, owner dashboard. D1 database `olympus-hunt`. **This becomes the card bank.** |
| `brick-and-coin/` | Brick & Coin. Read `BRICK_AND_COIN_HANDOFF.md` and `NEXT_SESSION.md` first. `src/10_data.js` holds `VERSION` (v0.50) and `WHATS_NEW`. The start menu is `renderTitle`/`TPAGES` in `src/50_ui.js`, and the in-game Menu's tabs are the `tabs = [['help', 'How to Play'], …]` list there, next to the Community tab. |
| `brick-and-coin/server/index.js` | B&C's Worker. It logs players in through Olympus Hunt's Worker over the service binding `OH` (`ohAsk()`), keeps its own `sessions` and `players` (keyed by the Olympus Hunt account name), and stores saves in D1 `brickncoin`. |

**How the sites deploy:** Cloudflare Workers Builds deploys both sites from `main`. Olympus Hunt builds from the repo root;
Brick & Coin builds from `brick-and-coin/` and only redeploys when files there change. **A commit to `main` is a live
release.**

## 2. Rules

- **Ask Connor before anything goes live**, which means before every merge or upload to `main`. Show him screenshots of
  visual changes first. For Olympus Hunt, follow his `olympus-hunt-deploy` skill (upload through GitHub with Claude in
  Chrome), or push to `main` if he says so.
- **`src/index.js` and both `wrangler.jsonc` files:** his standing rule is that nobody edits them without his explicit
  yes. This plan needs both, so ask once, saying exactly what will change: new tables, the `/api/cards/*` routes, and one
  secret. **Never touch the data in either database.** New tables come from `CREATE TABLE IF NOT EXISTS`, the way
  `ensureTables` already works.
- **Saves must keep loading.** Never change B&C's `SAVE_KEY`. New save fields are optional and get filled in on load.
  Olympus Hunt's `checkSave()` must accept the new fields and keep rejecting impossible saves.
- **Style:** pixel art drawn in code, at whole-pixel scales; Jersey 10 for headings and Pixelify Sans for UI; each
  game's own palette. Write UI text in plain words and sentence case, with curly apostrophes like the existing text.
  Every symbol on screen has to mean something a player can tell. Only the foil moves on a card: the art stays still.
  It must run smoothly on a Chromebook (see `LITE` in `olympus-cards/src/40_motion.js`). Test phone sizes upright and
  sideways.
- **Working with Connor:** keep messages short and plain, because he dictates by voice and watches costs. Batch the work
  and report what changed in a few lines.

## 3. Phase 1: polish the cards (do this first)

Already done: the lightning "power" number and the rarity pips are gone, and the foot of each card names its rarity.

**Done in v0.3, 12 Dec** (all four items below; `test/check.js` checks them, and the artifact is republished).

The list as it was:
- **Library:** remove the "Your packs" column, meaning `#bStats`, the prototype note, `#bReset` "Erase this library",
  and `libraryReset()`. Keep the pack odds, because players should always see them; tighten that section.
- **Mythic and full-art cards:** remove the `.spark` glitter layer, which slides with the pointer and looks like snow.
  That means the element in `cardEl()`, its CSS, `sparkTile()` and `--sparkimg`. Keep the holo foil and the glare.
- **Creature size:** `drawSprite()` in `src/20_cards.js` picks the largest whole scale that fits, so tall sprites like
  the Satyr and Triton come out at 1× while the Crab gets 3×. Draw every creature at the same scale (or two fixed
  steps), and let tall ones rise into the top of the art window so sizes look consistent and true to the game.
- Tidy the full-art text panel on Mythics so the words never sit on the busy part of the art.
- Update `test/check.js` for the changes, look at `test/out/sheet.png`, and republish the artifact if you can.

## 4. The economy

### Two currencies
- **Coins** come only from doing things in either game: achievements, daily and weekly bounties, and a welcome gift.
  They're spent on packs.
- **Gems** come only from selling spare cards and from collection and set rewards. They're spent on power-ups in either
  game, and on forging a missing card.
- Coins and gems never convert into each other, so neither can be farmed through the other.

### Where coins come from (nothing pays for time alone)

| Source | Coins |
|---|---|
| Welcome gift, the first time a logged-in player opens Trading Cards | 300 (3 packs) |
| One-time story and mastery achievements (section 5) | About 4,000–5,000 per game |
| Daily bounties: 3 per game per day, from a pool, scaled to the player's progress, with one free reroll a day | 30 each |
| Weekly bounty, 1 per game | 200 |

- A pack costs **100 coins**. Once the achievements run out, a day of play in one game earns about one pack.
- One fixed reset time for everyone. The default is midnight UTC; ask Connor.
- Guests (not logged in) can look but can't earn. Show "Log in to earn coins".

### Why it can't be farmed
- Achievements belong to the **account**, not the save. Another save slot or "Start over" never pays twice.
  `INSERT OR IGNORE` on (user, achievement id) pays only when the row is new.
- Bounties are capped at 3 a day per game, plus 1 a week.
- **The server decides.** Olympus Hunt awards come from comparing a newly synced save with the previous one (in the
  `/api/saves` PUT, after `checkSave()` passes). B&C awards come from B&C's own server, from the saves it already
  stores. The client never says "give me coins".
- Plausibility checks. For example, a hunt counts only if the save's `playtime` rose by at least about 60 seconds for
  each hunt cleared since the last sync.
- **Trades** (Connor asked for them on 12 Dec 2026) are card for card only: no coins or gems change hands, only spares
  (the first copy of every card stays), up to 5 cards a side, and the two sides close in value (`tradeFair`: neither
  worth more than about twice the other, in sell value). Both players need 5 packs opened and 300 coins earned by playing
  (`TRADE` in `shared/cards_data.js`), so a fresh account's welcome gift can't be passed on. 5 trades a day, 10 offers
  waiting at once, and an offer lasts 3 days.
- Every change to coins or gems goes in a ledger, with its reason, so the owner dashboards can show coins issued, packs
  opened and gems spent.

### The notification
- A small toast slides in with a coin chime, saying "+50 coins · Beat Hermes". Tapping it opens Achievements.
- In Olympus Hunt the toasts wait during a hunt and show on the results screen ("Coins earned"), so they never cover a
  fight. In B&C they show right away in a corner.
- The Trading Cards button gets a dot when there's something new: a pack you can afford, an achievement, or new
  bounties.

### Gems, and why players keep collecting
- **Grand packs:** 8 cards for 500 gems (2 a day), the gems' big buy. See NOTES.md for the odds and the gamble.
- **Spares sell freely; a last copy only when you ask for it.** "Sell all spares" and the spare tiles never touch the copy
  the Library keeps. Since 13 Dec 2026 (Connor: "make sure you can sell your cards") a card you have one of can be sold
  too, from its own tile with a warning ("It leaves your Library"); the forge can make it again. Trades stay spares only.
- Selling and forging prices:

  | | Common | Uncommon | Rare | Epic | Mythic |
  |---|---|---|---|---|---|
  | Sell a spare for | 1 | 3 | 10 | 30 | 120 |
  | Forge a missing card for | 10 | 25 | 60 | 150 | 500 |

  Foil spares sell for 3×, gilded ones for 10×. You can only forge cards you don't have, and never a Divine (sells for
  600; see NOTES.md, Rare cards).
- **Collections:** each set is split into groups of 4–8 cards that belong together.
  - Olympus Hunt groups follow the god chapters, for example "Hermes' Road": Bandit, Slinger, Bull and Hermes.
  - B&C groups follow supply chains, for example "Woodworks": Wood, Planks, Chair, Furniture Set and Grand Piano. Zones
    and the rivals make good groups too.
  - Finishing a group pays gems.
- **Finishing a set** pays 1,000 gems, a gold card back, and a title shown next to your name in both games (online
  rooms, the leaderboard, Community).
- **Bad-luck protection:** if a player opens 39 packs of a set without a Mythic, the 40th has one.
- **Balance check** (`node olympus-cards/tools/pack_sim.js`, which reads the real prices from `shared/cards_data.js`):
  a player has about 70 gems after 10 packs and 450 after 30, and late on a pack of spares gives about 30, which is about
  36 gems a day in each game once the achievements are done. Finishing Olympus takes a median of 125 packs on luck alone
  and 57 with the forge (Millbrook: 110 and 43). So the real choice is between power-ups now and forging the last cards.
  Re-run the script after changing any price.

### Power-ups (gems), each with a limit (built in step 4)
Priced at about 3 gems for each minute of play a power-up saves, so a small one costs about a day's gems and a weekly
one about four days'. (The first draft's prices were uneven: a potion bundle and a purse are each worth about one hunt's
pay, and Titan's Favour at 300 gems for 3 hunts was a poor deal.) The numbers live in `POWERUPS` in `shared/cards_data.js`.

| Olympus Hunt | Gems | Limit |
|---|---|---|
| Potion bundle: one of each potion, up to the 3 of each you can carry (`POTION_MAX`); it waits if the bag is full | 25 | 3 a day |
| Purse of drachmae: the pay of the best plain hunt you've cleared on your rank | 30 | 2 a day |
| Material crate: 5 parts from hunts you've cleared on your rank (common ones more often); waits until you've cleared one | 45 | 1 a day |
| Hestia's blessing: get back up once in your next hunt (the game's own `s.blessing`); waits if one is already on you | 25 | 1 a day |
| Titan's Favour: double parts from your next 5 hunts won (`s.favour`) | 150 | 1 a week |

| Brick & Coin | Gems | Limit |
|---|---|---|
| Rush: your buildings run 2× for your next 10 minutes of play (`ROOT.rush`, counts down only while you play) | 30 | 3 a day |
| New orders: every empty slot on the orders board fills now (from Level 2; waits until then) | 20 | 3 a day |
| Overtime: the next time you close the game, it earns for up to 4 hours instead of 2 (`ROOT.overtime`) | 45 | 1 a day |
| Golden Hour: your buildings run 2× for your next hour of play | 150 | 1 a week |

- Not built yet: cosmetics with no limit, for 150–500 gems (titles, name colours, HQ flags).
- B&C power-ups never give cash or shares and never touch the stock market or IPOs, because those are shared with every
  player. The shared world must stay identical for everyone, so boosts only speed up your own buildings.
- **Delivery:** buying creates a *grant* on the server. The game for that grant claims it on load or sync, applies it to
  the save, and records the grant id in the save so a grant can never apply twice. Buying in one game for the other
  leaves it waiting there.

## 5. Achievements (first draft)

Check each one against real save fields. If something isn't saved yet (PvP wins, party clears, no-potion clears), add a
counter to the save in a backward-compatible way, or drop that achievement.

### Olympus Hunt

**Story**
- Clear "Bandits on the Road": 25.
- Beat each Olympian, from `cleared[<god>_hunt]`: Hermes 50, Artemis 60, Dionysus 70, Athena 80, Aphrodite 90,
  Apollo 100, Ares 110, Poseidon 125, Hera 140, Hephaestus 155, Hades 175, Zeus 200.
- Each side god (Pan, Hecate, Nemesis, Eris, Hypnos): 75.
- Reach High Rank: 200. Reach God Rank: 300.
- Each Titan beaten: 100 (see `game-src/15_titans.js`).
- Typhon (`gr_typhon_hunt`): 500.
- The North (`game-src/18b_norse.js`): each Norse god 100, and Fenrir 400.
- Endless Hunt best wave (`save.endless`) of 10, 20 and 30: 100, 200 and 400.

**Mastery**
- Forge a full armour set: 75.
- Refine a weapon to the top: 100.
- Every Normal, High and God Rank hunt cleared: 150, 250 and 400.
- Win a PvP round: 50. Clear a hunt in an online party: 50. (Both need counters.)

**Daily bounty pool**
- Clear 3 hunts.
- Clear 2 hunts on your highest rank.
- Beat any god.
- Reach wave 5 in the Endless Hunt (only if unlocked).
- Forge or refine a piece of gear.

**Weekly:** clear 15 hunts.

### Brick & Coin

**Story**
- First producer 25, first factory 25.
- Levels: Market Row 75, Industrial Park 150, Gold Hill 300, Harbour 400, Railway 500, Bank Street 600, Research Lab 700,
  Grand Exchange 800, Tycoon Row 1,000. The late levels are a long tail on purpose.

**Mastery**
- Orders delivered: first 50, 10 for 100, 50 for 200.
- Go public: 200.
- Buy into a stock: 25.
- First property: 50.
- Second company: 100.
- Each landmark finished (5): 200.
- Top 10 on the players' leaderboard: 300, checked on the server.

**Daily bounty pool**
- Deliver 2 orders.
- Upgrade 2 buildings.
- Make sales worth about 15 minutes of your steady profit (scaled from `PROF_AVG`).
- Sell 500 goods.
- Buy or sell a stock.

**Weekly:** deliver 10 orders.

## 6. The menu and how it flows

**Where you open it**
- **Olympus Hunt:** a "Trading Cards" button on the title menu, plus a banner in the same place and style as the Brick &
  Coin banner. It shows a pack and "2 packs ready", or your coin count.
- **Brick & Coin:** a button on the start menu, plus a "Trading Cards" tab in the in-game Menu next to Community.

**The menu** is the same in both games, in each game's palette. A top bar shows Back, "Trading Cards", coins and gems,
and there are five tabs (as built: Packs, Library, Achievements, Shop with Power-ups / Sell spares / Forge, and Trades):

1. **Packs:** pick a pack (Olympus Hunt series or Brick & Coin series), see its price and odds, and rip it. The ripping is
   the prototype's, with the cards rolled on the server.
2. **Library:** sets as shelves, with progress and collections. Tap a card for the front-only close-up, which shows your
   spares and the collections the card is in.
3. **Achievements:** a switch between Olympus Hunt and Brick & Coin, opening on the game you're in. The other game's page
   shows "N coins waiting for you there" and a Play button that opens that site. Each page shows:
   - today's 3 bounties, with a countdown to the reset
   - the weekly bounty
   - story achievements
   - mastery achievements

   Each row shows what to do, a progress bar, the coins and a done mark.
4. **Power-ups:** a switch for each game. Each item shows what it does, its gem price and how many are left today or this
   week.
5. **Shop:**
   - **Sell spares:** a grid of spares with counts, and "Sell all spares" with a preview ("23 spares → 61 gems") and a
     confirm step. The cards drop into a brazier and gems pop out.
   - **Forge:** pick a missing card and pay its gem price.

**The loop:** play → toast → dot on the button → Packs → rip → Library → Shop (spares become gems) → Power-ups or Forge →
play.

## 7. Card sets

| Game | Set | Cards | Notes |
|---|---|---|---|
| Olympus Hunt | Series I · Olympus | 60 | 22 Common, 16 Uncommon, 10 Rare, 9 Epic, 3 Mythic: 43 monsters, the 5 side gods (Rare), 9 Olympians (Epic), and Zeus, Hades and Poseidon (Mythic). All art already exists in the game. The prototype's 25 cards fold into this set; Cronus moves to Series II. |
| Olympus Hunt | Series II · The Titans | 30 | Titans, Etna's monsters and the Endless Hunt; Cronus and Typhon as Mythics |
| Olympus Hunt | Series III · The North | 40 | Draugr, Einherjar, Frost Giant, Bridge Troll, Garm and others; Freyja, Heimdall, Loki, Thor and Odin; Fenrir as the Mythic |
| Brick & Coin | Series I · Millbrook | 60 | Goods and products, buildings, the 12 rival tycoons (SteelQueen, TycoonTom and the rest: they need small new portraits), the zones and later levels, market events (boom, slump, PixCoin), and the landmarks as Epics, with Tycoon Tower as the Mythic. Draw the art from B&C's own (`ICONS`, `src/20_art.js`, `src/22_landmark_art.js`). B&C packs get their own design. |

- Launch with the two 60-card Series I sets. Release Series II and III later, each as its own update.
- Every series has its own pack at 100 coins, with the same slot odds as the prototype (`SLOTS` and `FOIL` in
  `olympus-cards/src/10_data.js`), and the odds are always shown.

## 8. How it's built

- **The bank is Olympus Hunt's Worker** (`src/index.js`, D1 `olympus-hunt`). Suggested new tables:
  - `card_wallet` (user, coins, gems)
  - `card_own` (user, card, n, foil)
  - `card_ach` (user, game, id, at)
  - `card_bounty` (user, game, day, ids, progress, rerolled)
  - `card_grant` (id, user, game, item, at, claimed)
  - `card_pity` (user, set, since)
  - `card_ledger` (user, at, coins, gems, why)
- **Routes** (Olympus Hunt account token):
  - `GET /api/cards/me`
  - `POST /api/cards/open` with `{set}`: the server rolls with `crypto.getRandomValues`
  - `POST /api/cards/sell`: spares only
  - `POST /api/cards/forge`: missing cards only
  - `POST /api/cards/buy` with `{game, item}`: checks limits, makes a grant
  - `GET /api/cards/grants?game=` and `POST /api/cards/grants/done`
  - `POST /api/cards/reroll`

  Rate-limit them. Olympus Hunt awards are computed in the saves PUT and returned with it as `awards: [...]` for the
  toasts.
- **Brick & Coin** never talks to Olympus Hunt from the browser. Its own server checks its session, then forwards
  `/api/cards/*` to Olympus Hunt over the existing `OH` binding, with the account name and a header carrying the shared
  secret `CARDS_KEY`. It also sends the achievements and bounty progress it computes from the saves it stores.
  - Olympus Hunt accepts those calls only with the right secret, and checks that each id exists.
  - Every award is idempotent: an achievement pays once, and bounty progress only ever goes up.
- **One source for card data:** the card list and odds live in `olympus-cards/`. The build writes a module the Worker
  imports (for example `src/cards_data.js`), so the server and both games always agree.
- **One Trading Cards UI for both games:** turn `olympus-cards/src` into a module that `game-src/build.py` and
  `brick-and-coin/build.py` both include.
  - A small adapter per game handles: how to call the API (base URL and token), the palette, where the button goes, and
    how grants apply to the save.
  - Keep the standalone prototype build working for quick tests.
- **Connor's one setup step:** the same long random secret, named `CARDS_KEY`, added as a *Secret* in both Workers. In the
  Cloudflare dashboard that's Workers & Pages → the Olympus Hunt worker, then `brickncoin` → Settings → Variables and
  Secrets → Add; `npx wrangler secret put CARDS_KEY` does the same. Give him exact steps when it's needed, and never ask
  him to paste the secret into chat.
- **Tests:**
  - Keep `olympus-cards/test/check.js` passing.
  - Add a server economy test against `wrangler dev`. It should check: packs cost coins and are rolled on the server;
    only spares sell and only missing cards forge; limits hold; awards pay once; bounties are capped; a forwarded B&C
    call without the secret is refused.
  - B&C has its own suite (`brick-and-coin/test/*`). Its server tests need `wrangler dev` with `DEV_LOGIN`; see their
    headers.
  - Smoke-test Olympus Hunt the way the deploy skill says.

## 9. Order of work, each step ending with Connor's OK

1. **Card polish** (section 3).
2. **Olympus Hunt release** (built 12 Dec 2026 on branch `cards/trading-cards`, version 1.2; the 300-coin welcome gift
   came forward from step 4, since a new player has nothing to open without it):
   - the bank tables and routes
   - Olympus Hunt achievements, bounties and toasts
   - the Trading Cards menu with Packs, Library and Achievements
   - the title button and banner
   - the 60-card Series I · Olympus set

   Bump the version and add What's new. Deploy with his yes.
3. **Brick & Coin release:**
   - the forwarded routes and secret
   - B&C achievements and bounties
   - the menu button and tab
   - the Series I · Millbrook set and its art

   Bump `VERSION` and add `WHATS_NEW`. Deploy with his yes.
4. **Both games:** the Shop (sell and forge), Power-ups with grants, collections, set rewards and the welcome gift.
   **Steps 2-4 went live on 12 Dec 2026** (Olympus Hunt 1.2 and Brick & Coin v0.52, pushed to `main` with Connor's yes).
   Built on 12 Dec 2026 (cloud session, branch `claude/sweet-hypatia-btjnfz`): the Shop (sell spares, forge), Power-ups
   with grants in both games, and player Trades (added at Connor's request). Still to do: collections and set rewards,
   and cosmetics. The welcome gift came in step 2.
5. **Later updates:** Series II · The Titans and Series III · The North.

## 10. Open questions for Connor
- What time the daily reset happens (default midnight UTC).
- Whether to show the Trading Cards banner in place of the Brick & Coin banner or alongside it.
- The exact titles and cosmetics for set rewards.
