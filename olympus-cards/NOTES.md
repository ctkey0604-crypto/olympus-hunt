# Inspirapixel Trading Cards: how it's built (v0.5)

**The plan is `PLAN.md`** (coins, gems, achievements, the shop, new sets, and the order of work). This file says where
things are now.

## What exists

- **Olympus Hunt 1.2** (step 2 of the plan): a Trading Cards button and banner on the title screen open the Trading
  Cards page over the game. Tabs: Packs, Library, Achievements. Coins come from achievements and bounties, paid by the
  server when a save syncs; a pack costs 100. The banner took the Brick & Coin banner's place on olympushunt.com (other
  builds, like itch.io, keep the Brick & Coin banner, since they have no card server).
- **Brick & Coin v0.52** (step 3): the same page over Brick & Coin, in its colours, with Series I · Millbrook.
- **Step 4 (v0.5 of the page):** a **Shop** tab (Power-ups for each game, Sell cards, Forge) and a **Trades** tab, and a
  gem counter next to the coins. Selling, buying and forging ask twice ("tap again"); every action has its own sound
  (`SFX.sell`, `forge`, `buy`, `sent`, `traded`, `declined`, `no`, `arm`, `pick`, `gem` in `src/30_audio.js`) and a
  movement (a sold card flies into the gem counter, a forged card comes up close, a bought power-up glows).
  Power-ups arrive in the games through grants: Olympus Hunt applies them in town (`cardsGrants` in
  `game-src/94_cards.js`; Titan's Favour in `finishQuest`), Brick & Coin while a company runs (`cardsGrants` in
  `brick-and-coin/src/63_cards.js`; Rush in `rushMult`, Overtime in `offlineCap`, New orders in `ordersFillNow`).
- **Rare cards (v0.6 of the page, Connor 12 Dec 2026: "genuinely rare cards"; he picked both):**
  - **Divine**, a sixth rarity above Mythic: two a set, numbered past it (61/60, 62/60), so a set is complete without
    them, and never forged. About 1 pack in 149 (the last slot), each one 1 in 299. A starlight frame (`starlight`,
    `prismRing` in `src/20_cards.js`), a painting over the whole card (`DIVINE_ART`: The Three Brothers and Mount
    Olympus there; The Golden Brick and The Lucky Coin in `src/22_bcart.js`), and their own reveal: the longest tell,
    the room goes dark, a white flash and two waves of stars (`landed` in `src/60_reveal.js`, `SFX.reveal('D')`). A
    Divine counts as a Mythic for bad-luck protection. Sells for 600 gems.
  - **Gilded** copies: about 1 card in 1,000 (any card, any slot, instead of foil; 1 pack in 200). The server numbers
    each card's gilded copies in the order they're pulled (`card_serial`, `card_gilded` in `src/cards.js`): a number is
    never given twice, and it goes with the card in a trade. Gold leaf on the frame and "Gilded No. 3" on the card
    (`gildFrame`), a gold tell and a shower of gold when it turns (`SFX.gild`). Sells for 10 times. A gilded copy is
    extra: it's a spare while a plain or foil copy of the card stays; if it's the only copy, it stays (unless sold as a
    last copy, on purpose). Never in Sell all.
- **Grand packs (13 Dec 2026, Connor: "bigger expensive gem packs", "a chance it can pay back, but not much", "risk to
  reward"):** eight cards for 500 gems, two a day, picked with the switch under the open button (beside it on a short
  screen). The last card is always Epic or better; a Divine comes in about 1 in 20; a foil is 1 card in 4 and a gilded
  one 1 card in 100. As a gamble it loses on the whole (selling all of one brings back about 40% of its price), but
  about 1 in 15 pays for itself, 1 in 60 doubles it, 1 in 2,000 brings back ten times (`node tools/pack_sim.js`, section 5).
  `GRAND` in `shared/cards_data.js`; the server takes the gems and writes its ledger row in one batch, which also counts
  the day's grand packs (`openPack` in `src/cards.js`). Coins still buy only the normal pack.
- **The build-up before a card turns gives little away (13 Dec 2026, Connor: "don't spoil the rarity too much"):** only the
  last card of a pack builds up, every pack, in the same warm light whatever it is; its size (1-3) is rolled, leaning on
  the card's rarity (`TELL_LV`, `TELL_ODDS` in `src/60_reveal.js`), and the light from the torn pack follows that roll,
  not the card's colour. Earlier cards turn without warning. All that says what a card is comes once it has turned.
- **A turned page types on its own keyboard:** a game shows the page upright on a sideways phone, so the phone's keyboard
  would come up sideways; there the trade name field is read-only and a small upright keyboard (a-z, 0-9, _, Del) types
  into it (`kbHtml` in `src/78_trade.js`).
- **The standalone test page** (`public/index.html`): the same page with a pretend bank in the browser, 100,000 test
  coins and 2,000 test gems. Trades there go to a pretend player, **Pythia**, who takes any fair offer. Add `#divine`,
  `#mythic` or `#epic` to the address to see the big reveals, or `#gilded` for a gilded third card. Also published
  privately as a Claude artifact.

## Where things live

| File | What's in it |
|---|---|
| `shared/cards_data.js` | **The cards, rarities, odds and price** (`SETS`, `RAR`, `SLOTS`, `FOIL`, `PACK_PRICE`, `PITY`), `rollPack`. The one source: the page, the server and later Brick & Coin all use it. |
| `src/00_style.html`, `src/01_body.html` | The page: the room, the stage, the top bar (Back, tabs, coins), the Library and Achievements sheets, the close-up. |
| `src/10_data.js` | **The bank**: `ServerBank` (the game's server, `/api/cards/*`, with the game's own sign-in) or `LocalBank` (the test page). `TC_CFG`, written by build.py, says which game. |
| `src/20_cards.js` | Drawing: scenes (`SCENES`), card fronts (one creature scale: `SPR_K`, `big` cards one step more, Mythics `FULL_K`), the back, empty slots, the pack and its tear, the room. |
| `src/30_audio.js`, `src/40_motion.js` | Sound (`SFX`); springs, particles, the main loop. `LITE` (Chromebooks) halves the particles and repaints the foil less. |
| `src/50_pack.js` | Tearing the pack. A press buys it first (`G.buy`: the server rolls it), then it tears. |
| `src/60_reveal.js`, `src/70_library.js`, `src/75_ach.js` | The reveal and summary; the Library and close-up; Achievements (bounties with a daily swap, story, mastery). |
| `src/77_shop.js` | The Shop: power-ups (pictures in `PU_ART`), selling cards (spares, and last copies when asked), the forge, "tap again" (`armed`), the little movements. |
| `src/78_trade.js` | Trades: offers for you and yours, the composer (find a player, pick spares, the fairness meter), recent trades. |
| `src/90_main.js` | State, layout, tabs, input, start-up, messages to the game (`postMessage`: `close`, `coins`). `window.__cards` is a test hook: keep it. |
| `build.py` | Writes `public/index.html` (test page), `../public/cards.html` (Olympus Hunt, served as `/cards`) and `../src/cards_data.js` (for the server). Copies Olympus Hunt's sprite code out of `game-src/`. |
| `../src/cards.js` | **The bank** on Olympus Hunt's Worker: tables `card_*`, routes, achievements (`OH_ACH`), bounties (`OH_BOUNTY`, `OH_WEEKLY`), payouts with a ledger. `src/index.js` only imports it, adds its tables, routes `/api/cards/*`, and calls `cardsOnSave` from the saves PUT. |
| `../game-src/94_cards.js` | In the game: the button, banner, the frame the page opens in, coin toasts (held during a hunt, shown on the results screen). `Store.push` (30_core.js) passes `res.awards` to it. |
| `test/check.js` | The test page in a headless browser: desktop, Chromebook, phone upright and sideways, an old v0.2 library. |
| `test/server_check.js` | The bank against `wrangler dev`: welcome gift, packs, rate limit, achievements once, bounties capped and plausible, swap once a day, bad-luck protection; step 4: selling only spares (and the last spare sold twice at once sells once), the forge, power-up limits and grants, trades (eligibility, fairness, spares only, accepted twice at once happens once, called off if the spares are gone); rare cards (gilded numbering, trading and selling them, a Divine last and never forged: the local server needs the var `CARDS_TEST = "1"` so a request can force them with `X-Cards-Test: gild` or `divine`). |
| `test/bc_check.js` | Brick & Coin with Trading Cards against two `wrangler dev`s; power-ups (Rush, Overtime) arriving in a company. |
| `test/game_check.js` | Olympus Hunt with Trading Cards against `wrangler dev`: title button and banner, the page over the game, a pack, coin toasts, a new game, short window, Chromebook, phones. |

```bash
python3 olympus-cards/build.py                       # (on Connor's PC: py)
python3 game-src/build.py <outdir>                   # then copy <outdir>/site.html to public/index.html
node olympus-cards/test/check.js
# a local server: a wrangler config outside the repo like wrangler.jsonc, with absolute paths and any D1 id
npx wrangler dev -c <config> --persist-to <fresh dir> --port 8788
node olympus-cards/test/server_check.js http://127.0.0.1:8788 <config> <persist dir>
node olympus-cards/test/game_check.js http://127.0.0.1:8788
```

## Rules that keep it fair (see PLAN.md section 4)

- The server decides everything: it rolls packs (`crypto.getRandomValues`), and pays achievements and bounties only from
  saves it has checked (`checkSave`). The page never says "give me coins".
- An achievement pays once per account (one row per account, game and id). A bounty's payment is a row too, keyed by the
  day or week. A hunt counts toward a bounty only with 60 seconds of new play time behind it.
- Daily bounties reset at midnight UTC, weeks on Monday.
- Brick & Coin's levels and firsts (producer, factory, going public, a stock, a property) count company by company (13 Dec
  2026): its server sends each company on its own (`cl` in the summary), and a company pays for getting past where it
  stood when the bank first saw it (`bcPerCo` in `src/cards.js`). Before, the bank used the best level of all your
  companies, so a second company reaching Market Row paid nothing if the first was past it before the reset. A level-up
  since the reset that's still in a company's news (its last 12 items) counts for companies the bank only sees later.
- Achievements can be done again (13 Dec 2026, Connor: "can't redo old ones", "did it, nothing paid", "wrong progress
  shown"). Gods, side gods and the Bandits count on any rank. An Endless run, another full armor set, another weapon refined
  to the top, every hunt of a rank once more and another Brick & Coin company pay even if an older game did them first
  (`base`/`prog` in `src/cards.js`). Saves the bank saw before this are measured again from where they stood (`ACH_V`), so
  nothing done before pays twice. A rank or landmark reached before the reset says so on the page and pays again in a new
  game. The bounty key for "Typhon has fallen" was `typhon`, which is also Slay Typhon's id, so any save with Typhon slain
  paid it, even one from before the reset. It's `slew` now.
- New tables only; no existing table changes. Step 4 added `card_trade` and `card_guard`: a batch that must happen whole
  (a sale, a forge, a purchase, a trade's swap) writes a guard row after each step that has to change exactly one row
  (`ok = changes()`, CHECK ok = 1), so if anything changed meanwhile the whole batch rolls back.
- Gems are never turned into coins or back. A power-up is a grant the game applies once (its id is kept in the save:
  Olympus Hunt's `cardGrants`, Brick & Coin's `ROOT.cardGrants`). New save fields are optional and filled in on load.
- Brick & Coin's power-ups never give cash or shares and never touch the shared world: they only speed up your own company.
