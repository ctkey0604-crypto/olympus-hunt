# Brick & Coin: notes for the next session

Updated 23 Dec 2026, for **v0.54**. The rule in §1 (ask before every push to `main`) still holds for the next one. Read §0 and §1 before changing
anything. `BRICK_AND_COIN_HANDOFF.md` (same folder) is the deeper reference for how the game works (written up to v0.24;
§3 below maps what came after). `BRICKNCOIN_SETUP_HANDOUT.md` is how the site was first set up.

## 0. Start here

- **21 Dec 2026: v0.53, "A big tidy-up", went live** with Olympus Hunt 1.2.1 (Connor: "Yes, push it live to both sites"). He
  had asked to "remove the cards from both games for now and put the brickncoin add back on the banner of Olympus hunt" and to
  "look for bugs and clean up UI and game flow". Details in §5.
- **v0.54, "Sideways again, and a better upright view" (23 Dec), went live** (Connor: "yes, push v0.54 live to
  brickncoin.com"; that yes was for this release only). On 21 Dec
  Connor asked for "brickncoin 1.0", but what was built under that number was v0.53 with a new label. Connor tried the game on a phone
  and said it's "stuck in that format right side up", "really buggy and crammed" and "nowhere near finished": phones should
  play sideways again, and the upright view needed fixing too. So the 1.0 number was taken back, and its few fixes are in
  v0.54. **Don't call anything 1.0 until Connor has played it on a phone and says it's ready.** Check `VERSION` on
  `origin/main` to see what's live. The version is only ever compared for being the newest (the NEW badge), so any text works.
- **How it got stuck upright:** v0.52 first played upright phones turned over in a frame, then dropped that an hour later for
  "follow the phone". A phone with its rotation locked could then only show the upright view, and that had only been tested
  at 390x844, a screen without the browser's own bars. A real phone leaves about 390x664 upright and 750x342 sideways.
- **Trading Cards are switched off, not taken out:** `CARDS_OPEN = false` in `src/10_data.js` (and in Olympus Hunt's
  `game-src/94_cards.js`). Set both to `true`, bump both versions and rebuild to bring them back. The servers and the card
  bank weren't touched, so coins still add up behind the scenes. He says the achievements "aren't working properly with the
  trading cards": find out what he saw before switching them back on.

- **12 Dec 2026, later: v0.52 went live** (Connor: "Put it live"), together with Olympus Hunt 1.2: **Trading Cards** in
  both games. Brick & Coin's side: a Trading Cards button on the start menu and a tab in the Menu (`src/63_cards.js`), the
  card calls passed on to Olympus Hunt's server (`cardsPass`/`cardsSync` in `server/index.js`), Series I · Millbrook, and
  power-ups bought with gems (Rush and Golden Hour in `rushMult`, Overtime in `offlineCap`, New orders in
  `ordersFillNow`; they only speed up your own company). The plan and how it's built: `olympus-cards/PLAN.md` and
  `NOTES.md`. **Brick & Coin's cards need the `CARDS_KEY` secret** on both Workers (PLAN.md section 8); until it's set,
  its Trading Cards page says they aren't switched on.

- **No job is waiting.** On 11 Dec the owner (Connor) asked to finish Brick & Coin's gameplay, UI and flow "because I'm
  wanting to move on to more game ideas". v0.50 did everything he listed, and v0.51 (12 Dec) lets you hire a Director in
  every company. The next session may be about a new game; if it's about Brick & Coin, ask him what he wants. §2 is a
  menu to offer him, not a brief.
- **v0.51 in short:** no more one Director at a time. Each Director's salary is 20% of its company's profit plus 5% for
  every Director you already have, kept from when it's hired (`c.mgr.pay`). Details and the numbers in §5.
- **v0.50 in short:** Community (Discussion and voting with comments), the owner's dashboard (`theowner` only), a
  redesigned What's New, taller buildings for Levels 5–10, and made-up companies you can buy (Invest → For sale) that
  price themselves and can't be lowballed. New ones open every 4 hours, so they don't run out. Details in §5.
- **The upload rule is back to normal.** "Push live when tested" was for v0.50 only. From now on, ask before every push
  to `main` (§1).
- **The live database wasn't touched by hand.** v0.50's server only added tables, which `schema()` creates on first use:
  `forum_t`, `forum_r`, `ideas`, `idea_votes`, `idea_com`, `comm_gap`, `daily`, `sim_buys`.
- He's cost-conscious and likes short messages: lead with what changed and what he should do.

## 1. Rules from the owner (still in force)

- **Ask before every upload to `main`.** A push to `main` goes live on brickncoin.com within about two minutes
  (Cloudflare Workers Builds, Worker `brickncoin`, root directory `brick-and-coin`, rebuilds when `brick-and-coin/*` changes).
  Pushing to any other branch also needs a yes, unless the session's own instructions name a branch to work on. Show what
  you'll upload and wait. (He has lifted this for single releases before: "push it without my permission" for v0.36,
  "Push live when tested" for v0.50. Each time it was for that release only.)
- **Anything visual: screenshot first, then his OK.** Keep the existing pixel style (`Painter.box` buildings, dark outlines,
  shadows down-right). Gold Hill stays as drawn.
- **Update the tutorial, How to Play and What's New with every change** (he asked for this).
- Never touch Olympus Hunt (repo root `public/`, `src/`, `wrangler.jsonc`, `game-src/`), its database, or the server and
  database unless he says yes. Never edit data in the live D1 database without his yes in the chat. Never ask him for
  passwords or tokens.
- Old saves must keep loading: new fields get defaults in `adopt()` / `adoptCo()` (`30_sim.js`); never change `SAVE_KEY`.
- He plays on a phone a lot: test one with the browser's bars taken off (sideways 750x342, upright 390x664, small 360x560),
  not just the bare 844x390, and look at the screenshots. `test/phone_check.js` does the touching.
- Commits: use Claude's identity (`git config user.email noreply@anthropic.com`, `user.name Claude`) so GitHub shows them as
  Verified. One commit for `src/` (+ tests, notes), one for the built `public/index.html`.

**Balance rules that must hold** (there are tests for most):
- Money moved between your own companies never counts as profit, raises a share price or opens a level
  (`takeMoney`/`putMoney`/`moveMoney`, `c.put`, `putBuilt()`). Buying a made-up company is the same: the price moves as
  `put`, so it opens no level.
- Nothing that helps all your companies may be paid for by a public company's shareholders (see `famOf`, `allYours`).
- The shared world must stay identical for every player on every version: simulated companies and world maths stop at
  `MAX_LEVEL` = 4 (`35_world.js`); players go to `TOP_LEVEL` = 10. Don't change anything the world is computed from. Made-up
  companies' news never moves prices (`jumps: []`), and a bought one is hidden through the server's `sim_buys` list, not by
  changing the world.
- Made-up companies never sell for less than it would cost to set the company up yourself (`simTerms`: `fair` includes
  `cost`), so buying one can't be a shortcut that's cheaper than playing.
- Old saves must load and keep working (`adopt()`, `adoptCo()` in `30_sim.js`; fixtures in `test/fixtures/`).
- The first 15 minutes don't change: the playtest bot reaches Level 2 at about minute 14 (prices depend on the real clock,
  so compare versions run at the same moment: `--bot-only --page`).

## 2. Open items (a menu for him; none is started)

- **The link preview is old.** `public/og.png` (the picture a shared brickncoin.com link shows) is a screenshot of the
  starting menu from v0.28; the menu changed in v0.50 (the 2×2 grid). `node brick-and-coin/tools/site_images.js` remakes
  it and the icons. Look at it before committing.
- **Levels 5–10 pacing** ($5M … $10B) hasn't been checked by playing. Taller buildings (v0.50) give a full town room to
  grow, but no test has played much past Level 5. The orders board's sizes and rewards were tuned by script.
- **Gift Hampers dominate Level 4**, and one product on every lot beats spreading (v0.31 notes): a balance decision for him.
- **Landmarks on the leaderboard** need a server column: ask first.
- **Made-up companies for sale: watch how they play.** In tests the asking prices came out at about 2–3× what a company is
  worth today (it never sells below what it would cost you to set up), paying back in 20–60 minutes of its profit. The dials
  are the constants at the top of `src/56b_simco.js` (`SIM_PREM`, `SIM_EARN`, `SIM_LOWBALL`, `SIM_LOCK`, …). Changing them
  changes no save. Who bought what is in the server's `sim_buys` table (buyer, price, time); the owner's dashboard doesn't
  show it yet, which would be a small add.
- **"Building boom" headlines can repeat** several times in the news. It happened before v0.50 too; not looked into.
- Only the game checks the one-day wait after going private; the server doesn't.
- Banners can sit over a full-screen window's intro text on a phone (minor).
- The `wip/v0.37-wallet` branch (shipped inside v0.38) can be deleted, with his yes.
- Bigger ideas never built: contracts or an order book between players; email password recovery for accounts (needs
  Olympus Hunt's server); the server handing out the world seed bit by bit (anyone reading the page's code could work
  out tomorrow's news; see the deeper reference's "Known loose ends").

## 3. Where the code is (what came after the deeper reference)

`BRICK_AND_COIN_HANDOFF.md` maps the files as of v0.24. The parts added or grown since:

| File | What's in it now |
|---|---|
| `src/30_sim.js` | Also: `profitMade()` (the top bar's profit), goals by id, `bldMax`/`hqTop` (taller buildings), this browser's earlier saves (`BAK_KEY`), tearing down (`tearDown`). |
| `src/32_chain.js` | Bulk and the feed, supply lines (`lineStep`; `lineSold` pays between different owners), quality (`qualCalc`), specialities. |
| `src/35_world.js` | The world. The random-walk market from `MKT_SWITCH` (v0.42). Made-up companies: v1 (`SIM_EVERY`, 6 h) and, from `SIM2_AT` (9 Dec), v2 (`sim2Of`, every 4 h, n ≥ `SIM2_N`), walked together by `simEach`. |
| `src/36_group.js` | Several companies, the home company (`homeCo`, `toYou`), Move money, managers (stars, `MGR_SPEED`, `MGR_ACTS`, `mgrRules`; v0.51: `mgrPay`, `dirPayNext`, `DIR_STEP`). |
| `src/37_net.js` | Sync and saves with the server, one copy at a time (`NET.tab`, `NET.base`); `netTake` passes the server's bought made-up companies to `simBuysTake`. |
| `src/39_orders.js`, `src/59_orders_ui.js` | Orders and mastery. |
| `src/41_levels.js` | Levels 5–10, the Bank, loans between your companies (`lend`), landmarks (`lmGive`, `lmPreview`; the panel `lmView` is in `50_ui.js`). |
| `src/55_pub.js` | Public companies: several per player, Go private, special dividends, share charts (`pubSeries`). |
| `src/56_offers.js` | Offers between players for a whole company. |
| `src/56b_simco.js` | Made-up companies for sale: pricing (`simTerms`), haggling (`simOffer`), the company you get (`simBuild`, `simLay`), buying (`simBuy`), the For sale tab (`simSaleView`). It adds to `LIVE`, so it must sort after `50_ui.js`. |
| `src/57_shop.js` | The Business shop. |
| `src/58_group_ui.js` | The Your companies screen. |
| `src/62_community.js` | Community (Discussion, voting) and the owner's dashboard (`OW`, `owRender`); daily visit counts (`netHit`). |
| `server/index.js` | Tables: players, sessions, meta, listings, holdings, pub_hist, offers, save_bak, forum_t, forum_r, ideas, idea_votes, idea_com, comm_gap, daily, sim_buys. `HIDDEN` keeps accounts off the leaderboard; `OWNER` = `theowner` gets the dashboard. |

## 4. Build, test, ship

```
python3 brick-and-coin/build.py                      # joins src/ into public/index.html (+ dist/artifact.html, not uploaded)
node brick-and-coin/test/playtest.js                 # the full playtest, ~5 min; screenshots in test/out/
node brick-and-coin/test/companies_check.js          # companies, home company, Move money, loans, managers
node brick-and-coin/test/chain_check.js              # bulk, supply lines, quality, specialities
node brick-and-coin/test/orders_check.js             # orders and mastery
node brick-and-coin/test/levels_check.js             # Levels 5–10, the Bank, landmarks, taller buildings
node brick-and-coin/test/investors_check.js          # IPO money in parts
node brick-and-coin/test/goals_check.js              # v0.31 goals by id, old saves, side goals, level progress, saving for, orders badge
node brick-and-coin/test/shop_check.js               # v0.35 Business shop, Market amounts, offers for a company that isn't public
node brick-and-coin/test/offers_check.js             # v0.30 offers between players (game side)
node brick-and-coin/test/managers_check.js           # managers: stars, speed, rules, salary, slots; v0.51 several Directors and their balance
node brick-and-coin/test/qol_check.js                # v0.36 tear down, Undo, charts, profitSteady, banners
node brick-and-coin/test/phone_check.js              # v0.54 the game by touch at real phone sizes: turned, upright, tutorial, zoom
node brick-and-coin/test/ticker_check.js             # v0.40 the news ticker scrolls (laptop and sideways phone)
node brick-and-coin/test/saves_check.js              # v0.48 earlier saves (add a server URL as 2nd arg for the server side)
node brick-and-coin/test/press_check.js              # v0.49 panels don't rebuild under a finger
node brick-and-coin/test/simco_check.js              # v0.50 made-up companies for sale: the stream, prices, haggling, buying, layout
node brick-and-coin/test/tidy_check.js                # v0.53 layout on five screens, banners, no dead ends, no Trading Cards
node brick-and-coin/test/market_numbers.js           # v0.42 the random-walk market: swings, drift, no give-back, flips vs fees
node brick-and-coin/test/late_numbers.js             # prints the late-game numbers (no pass/fail)
node brick-and-coin/test/bestpick_numbers.js         # Best pick vs an even spread; a grow manager given $3M for 3 hours
# against a local server (wrangler dev, below), URL = http://localhost:8787:
node brick-and-coin/test/server_check.js URL         # the API
node brick-and-coin/test/online_check.js URL         # the online game in a browser
node brick-and-coin/test/clash_check.js URL          # v0.34 one copy at a time, who's playing (two browsers)
node brick-and-coin/test/pubs_check.js URL           # v0.38 several public companies, Go private
node brick-and-coin/test/lost_check.js URL           # v0.49 listings a game stopped reporting get closed
node brick-and-coin/test/community_check.js URL      # v0.50 Community, the owner's dashboard, /api/simbuy
```
- Playwright and Chromium are preinstalled in Claude's cloud sessions (`require('playwright')`). Pages open as files and
  play offline; `?nosplash` skips the splash. The game's functions are globals: drive it with `page.evaluate`
  (`window.__game` at the end of `90_main.js` exports what the tests need).
- **Run the heavy checks one at a time.** The playtest's first-sale and tutorial steps failed when it ran alongside the
  server checks, and passed alone.
- **Known flaky check:** the playtest's "Grand Piano ... makes money doing it" depends on live world prices at that minute.
  If it fails, run the previous build at the same moment (`--page`); identical numbers mean it's the market, not you.
- **Comparing with the live build:** `git show HEAD:brick-and-coin/public/index.html > <scratch>/old.html`, then
  `--page <scratch>/old.html`. Don't `git stash` to do it: a chained command that fails before the pop leaves work stashed.
- **The local server** (needed if you touch `server/` or the save format): in a cloud session, `npm i wrangler@4.45.0`
  in a scratch folder, and a config like the repo's `wrangler.jsonc` for brick-and-coin but with no `services`, `"main"`
  and `"assets"` pointing at this checkout, a D1 binding `DB` with any id, and
  `"vars": { "DEV_LOGIN": "1", "DEV_FAST": "1" }`; then `npx wrangler dev -c that.jsonc --persist-to <fresh dir> --port 8787`.
  Any name logs in with password `secret1`. Use a fresh `--persist-to` for each full run: test players pile up on the
  leaderboard and break `online_check.js`. On Windows keep the `--persist-to` path short.
- **Shipping, after his yes:** bump `VERSION` in `src/10_data.js` and add a `WHATS_NEW` entry (same file; each item gets a
  tag in `k`: new, imp, fix, bal, note). Check `origin/main` hasn't moved, push, then watch
  `gh api repos/ctkey0604-crypto/olympus-hunt/commits/<sha>/check-runs` until `Workers Builds: brickncoin` succeeds, and
  `curl -s https://brickncoin.com/ | cmp - brick-and-coin/public/index.html` to prove the live page is what you tested.
  Check `https://olympushunt.com/` still matches the repo's `public/index.html`.
- **If the Cloudflare build fails at once, wait.** On 11 Dec both Workers Builds failed within a second, then Cloudflare
  retried them by itself and both succeeded about two minutes later. If one stays failed, the check run's details link
  opens its log in the Cloudflare dashboard (his login) with a Retry build button. Never push an empty commit to kick it.
  `npx wrangler deploy --dry-run -c brick-and-coin/wrangler.jsonc` checks the bundle locally.
- Write file edits with the editing tools or small scripts written to a file; inline heredocs containing JavaScript have
  tripped the session's command safety check before.

## 5. What each version did (newest first)

The briefs this file used to carry (the manager system, 30 Nov; quality of life for v0.36, 1 Dec; the buyouts plan) are
all done. They're in this file's git history if you need the reasoning.

**v0.54 (23 Dec): sideways again, and a better upright view.** `src/12_view.js` (new) decides which way up the game is drawn.
- **Playing sideways on any phone.** An upright phone gets the page turned a quarter in CSS (`:root.turned`), so it works with
  auto-rotate off and on an iPhone, which has no lock a web page can use. Android also goes full screen and locks sideways on
  the first tap (`viewStart`). `VIEW.want` ('side' or 'up') is kept in localStorage, set by the turn button (`flipView`).
- **Rules for anything new:** sizes come from `VIEW.W`/`VIEW.H`, never `innerWidth`; positions from `boxOf(el)` and `ptOf(e)`,
  never `getBoundingClientRect`/`clientX`; in the styles use `var(--vw)`/`var(--vh)` and `var(--sat)` and so on, never
  `vw`/`dvh`/`env()`. While the page is turned (or a keyboard is open) the @media size rules are answered in JS
  (`mediaHolds`), so a new kind of size rule needs a case there. Swipes and sliders are handled there too while turned.
- Two fingers zoom the map (`CAM.z`, `zoomMap`). Turning the phone keeps the map's spot, the open panel and the window.
- Building panels on a phone put Upgrade, Buy and Renovate right under the name (`.s-act`); `showSpot(i)` slides the map until
  a lot is clear of the panel and the tutorial's card; `.panel` on `#mapwrap` means a panel is open.
- Phone layout is one block at the end of `00_style.html` ("v0.54: phones, sideways and upright"). The top bar shows short
  numbers (`.pl`); a tap on the level says the rest. Windows' opening words fold to a line or two (`foldIntro`).
- Fold-out sections keep their state across redraws (`drawKeep` in `50_ui.js`; use it for any panel that has one).
- Not tested on a real iPhone or Android phone, only in Chromium with touch.
- Laptops too: the map was sized before the news strip came in under it, and the browser could scroll `#mapwrap` out from
  under a click (a `ResizeObserver` and `overflow:clip` fix that).
- `simco_check`'s "value is what it's worth" and `playtest`'s piano profit use the live world's prices and can miss for a few
  minutes (a town company that has just opened is worth $0 for a moment, and isn't for sale then). Run them again before
  looking for a bug, and run `playtest` on its own: a busy machine makes it miss.

**v0.53 (21 Dec): a big tidy-up.** Found by tapping at random through every window on four screens and by reading
screenshots of each one.
- Upright phones: Production is a chart (`TREE`, `treeW()` in `50_ui.js`; every product has a fixed place, and no line runs
  behind another product), the Invest tabs and Menu sections are grids, start picks are rows, Tear down is only its hammer.
- Sideways phones: Invest has the list and the pick side by side. Laptops: a one-line top bar, orders side by side.
- Banners: `placeToasts()` puts them under the tutorial's card, or at the bottom while a window is open; `trimToasts()`
  keeps two on a phone, four elsewhere, and never drops one with Undo; the same text twice shows once.
- `buildingPreview` crops the empty rows (`PREV_H`): pictures had been squashed since v0.50 made the sprites taller.
- `townAid()` in `30_sim.js`: a player's only company with nothing built, nothing to sell and too little cash for the
  cheapest building is topped up to it. It counts as `put`, so it opens no level.
- `.tbox` uses `safe center`: a start-menu page taller than the screen used to have its top out of reach.

**v0.51 (12 Dec): a Director in every company.** His words: "I want you to be able to have directors on the other companies
while maintaining a balance".
- `canHire` no longer refuses a second ★★★ (v0.33 allowed one at a time). The balance is the salary: `hireMgr` sets
  `c.mgr.pay` = `dirPayNext(c)` = 20% + `DIR_STEP` (5%) × the Directors you have in other companies, so 20%, 25%, 30%, 35%
  (40% for a fifth). `mgrPay(c)` is what `mgrSecond` charges; a Director from before (no `pay`) takes 20%. Letting one go
  (`fireMgr`) changes no other's salary. Set at hiring, not counted live, so hiring one never raises what another company
  pays (a public company's shareholders would otherwise pay for your other companies' Directors).
- Measured (four more companies, three game hours; `managers_check.js` runs the first): from $500k each at Level 2, the old
  limit (1 Director + 3 ★★) made $53M, 4 ★★ $34M, 4 Directors at a flat 20% $86M (too strong), at 20/25/30/35% $71M. From
  $1.5M each at Level 3: $147M, $132M, $156M, $155M (2 Directors: $158M). A fully built town nets 100% less the salary
  under a Director and 85% × 90% = 76.5% under a ★★, so a third or fourth Director pays only while a company grows.
- Screens: the hiring card lists the ★★★ salary a Director hired there would take and why ("you have 2"); a ★★'s card says
  what it would take as a Director; a running manager's card says "Its salary: N%". How to Play and What's New updated.
- Side note: the single-Director growth in `managers_check.js` reads $15.6M now (older notes say $27M); v0.50 gives the
  same, so it changed in some earlier version, not here.

**v0.50 (11 Dec): Community, the owner's dashboard, What's New, taller buildings, made-up companies for sale.** His words:
finish the game's mechanics, UI and flow; "a community section like Olympus hunt"; "the what new tab cleaned up so it looks
more professional"; Levels 5–10 = "Taller buildings"; buying the made-up companies = "Yes, build it"; "Let Theowner have a
dashboard like Olympus hunt"; "make the made up companies more realistic in the way they work so buying them out is
seamless and allow new ai companies to pop up and grow so we don't run out and let them be intelligent enough to not be
low-balled or scammed by players"; shipping = "Push live when tested".
- **Community** (`src/62_community.js`, ported from Olympus Hunt's 94_forum/94_vote): title page `community` and
  `MODAL.community` (Menu → Community). Discussion (threads, replies; the owner pins and deletes) and Community voting (one
  vote per round, change it any time, not your own idea, comments). Reading needs no account. Server: tables `forum_t`,
  `forum_r`, `ideas`, `idea_votes`, `idea_com`, `comm_gap` (slow-down: a thread a minute, a reply, comment or idea every
  10 s), `daily`; rude words and links refused (`isRude`/`cleanPost`, from Olympus Hunt). Routes in `communityPublic` /
  `communityAuthed`.
- **The owner's dashboard** (`OW`/`owRender` in `62_community.js`; title page `owner`, `MODAL.owner`, "· Dashboard" on the
  title's account line and in the Menu, only for `theowner`): accounts, playing now, played today/week/month, a levels
  chart, community counts, 14 days of visits (`/api/hit`: visit/play/new once a day per browser, `netHit`, Chicago days),
  the players table with presence, and each player's earlier saves with Put back (keeps the current save as an earlier one,
  `save_tab='owner'`). `GET /api/owner`, `/owner/backups?name=`, `POST /owner/restore`, `/owner/pin`, `/owner/ideas`.
- **What's New** redesigned (`wnHTML`, `.wn2`): a rail of versions by month, and release notes with a tag per item (`k` in
  `WHATS_NEW`: new, imp, fix, bal, note; one per item, in order) and dates from git. Also in Menu → What's New. Title menu:
  Continue / New, then a 2×2 grid (How to Play, Community, What's New, Settings).
- **Taller buildings:** `bldMax(c)` = 5, +1 a level from Level 5 (Lv 11 at 10); `hqTop(c)` = 9 HQ upgrades +1 a level
  (`HQ_CAP`/`HQ_COST` extended to 517 slots, $400M); `UPGRADE_MULT` to Lv 11. Sprites: `SPR_H` 136, Lv 6+ towers
  (`towerH`), turrets from 8, a spire and beacon from 10. Lv ≤ 5 looks as before.
- **Made-up companies for sale** (`src/56b_simco.js`; the stream in `35_world.js`):
  - From `SIM2_AT` (9 Dec) a new stream (`sim2Of`, n ≥ `SIM2_N` = 100000): one every 4 h, lasting 4–21 days, 1 in 5 goes
    bust, $30k–$12M. Names come in turn (`(m*97) % 400`), so none repeat among those alive. v1 companies born before stay
    exactly as they were (`simEach` walks both). News only, never prices (`jumps: []`), so the shared world is unchanged.
  - `simTerms` (per company, per 10 min, `SIM_Q`) builds the company itself (`simBuild`/`simLay`: of the main product's
    chain prefixes × building levels × counts, the layout with the best `steadyNet` within ~1.4× its value; Main Street
    first, HQ room slot by slot; cash = value − the rest, so `townValue` equals its worth exactly). Also `cost` (to set it up
    yourself) and `fair` = max(now, last-24h average, 6 h ahead, cost). Ask = fair × (1.25 + growth up to .2 + .1 if its
    product is hot; 1.1 if it's retiring) + min(25% of fair, 15 min of profit). Not for sale: under an hour old, or going
    bust within a day.
  - Haggling (`simOffer`): at or over the ask, a deal; at or over a hidden walk-away (91–96%; retiring 86–90%), a deal at the
    offer; at or over 85% (retiring 78%), a counter (valid 10 min; walk-away +2% a round; after 3 rounds, half an hour off);
    below that, an insult: 30 min locked out and +5% for a day. State in `ROOT.grp.simTalk`.
  - `simBuy`: the payer is the company you're in (as with offers: `put` moves, so no level); the owner is `offerOwner`.
    Server `POST /api/simbuy` (table `sim_buys`, `sid` primary key, first one wins; a 409 says who). The market payload's
    `sims` → `simBuysTake` → `SIM_BOUGHT`: hidden from `simsAlive`, its later news dropped, "X buys Y" in the news. Your own
    buys are also kept in `ROOT.grp.simBuys` (file mode, and loaded in `begin`). The new company: `put` = price, level = the
    made-up company's, no manager, `simFrom`, profit seeded.
  - Invest → **For sale** tab (`simSaleView`; the chart is a 2-hour average). Goal `cos2` and the Level 3 coach mention it.
- Checks: `test/simco_check.js` (game, file mode), `test/community_check.js` (wrangler dev: forum, ideas, dashboard,
  simbuy). Every check in §4 passed, plus a two-browser test of two players racing for the same company.

**Done in v0.49 (3 Dec, the owner: Odysseus's companies all show as public "but he hasn't actually gone public", and "the
Sell all buttons acting kind of buggy on one player's Chromebook"):** (1) Odysseus started new companies over his public ones
(same names); the old listings (OLDY, OKC, OADY, OSRS, and JNF's JPNF) stayed live under his name, frozen. Server `sync`: a
listing a v0.38+ game (b.pubs) doesn't report gets `listings.lost` = now; still missing after `LOST_AFTER` (10 min, DEV_FAST
4 s) it's closed like Start over (dead = ownerPrice, offers end, ticker moves on, a buyback offer's money refunded). Reported
again: lost = 0. Those five close on their owners' next syncs. Check: `test/lost_check.js` (wrangler dev). (2) Market "Your
goods" listed goods with inv > 0, so inputs bought and used up came and went and the rows jumped; now `UI.mktKeep` keeps a
good listed while the Market is open. And `pressing()` (50_ui.js): between a pointerdown in #modal/#side and its click (1.5 s
at most), renderModal/renderSide don't rebuild (numbers still update). Check: `test/press_check.js`.

**Done in v0.48 (3 Dec, the owner: "fix the issues with accidentally overriding save files"):** earlier saves. Server:
table `save_bak` (newest `BAK_KEEP` = 10 per player); `bakWhy` decides on each save/sync whether the save being replaced is
kept: a different company name, `fresh` (a new company, any name), `force` (a copy kept over a newer one), `restore`, and
Start over (`startOver`). Never as you play: an older copy of the same company would undo trades the server already settled.
Selling a company (`offerAnswer`) deletes the seller's earlier saves, so it can't be sold and got back. `GET /api/backups`
(list) and `?id=` (the save). Game (`30_sim.js`): `saveLocal` keeps this browser's save in `BAK_KEY` (5 newest) when a
different company (`saveId`: company|start|born) replaces it; also before Start over, a save code, the newer copy on the
clash page and a restore (`bakLocalNow`). Saves carry `netAcct`; logged in, only guest local copies are listed (the
server has the account's own; another account's stay with it). Title page `saves` (Earlier saves), two-tap `bakuse`:
adopts it, `NET.restore` + forced save, `begin(false)`. Texts on New company, the pick page, the clash page and Start over
now point at Earlier saves. Checks: `test/saves_check.js` (local; with a server URL as 2nd arg, the server's side too),
server/online/clash checks against wrangler dev.

**Server only, after v0.47 (2 Dec, the owner: "make my account private so it doesn't show up on the leader board or
anything"):** `HIDDEN` in `server/index.js` (lower-case account names, now `['theowner']`) keeps those accounts off the
leaderboard, the player count and the online/away counts. Their market flow still counts, and a listing would still show
their name (Theowner has none). Their own game still shows them on their own board (the client adds you locally).
Checked against wrangler dev: server, online and clash checks.

**Done in v0.47 (2 Dec, the owner: "allow players to buy items to make the landmarks", and player quesionthegreat's supply
lines between AuraMXNG.co and the MPEG companies wouldn't connect):** landmarks take any goods in storage (`lmStock` =
inv, not `ownStock`); `lmGive` takes inv and lets `qinvFit` trim qinv, so bought ones go first and own-made stay for orders.
keepBuffer: orders still hold own-made + extra, landmarks hold just `lmHold`. Supply lines: `lineOk` no longer needs the same
owners (`famOf`); `lineSold(L)` = different families, and then `lineStep` caps the move at what B's cash buys and B pays A
`withCo(A, price)` per unit (B's cost, A's profit and sales, `L.paid`). Same-family lines stay free. Game only. Checks:
chain_check (cross-owner line pays), levels_check (bought goods count, bought first).

**Done in v0.46 (2 Dec, the owner: players "can't send money from my public company to another public company that they
own"):** loans between your companies (`41_levels.js`: `lend`, `icRepay`, `icInterest`, `icTidy`, `ROOT.grp.loans`
[{a: lender cid, b: borrower cid, amt}]). Only where Move money refuses (a public company on either side). 1% an hour
(`ICL_RATE`), the borrower owes at most 4x its net worth (`ICL_MAX`); `townValue` adds what's lent and takes off what's owed,
so lending moves no net worth, value or level; interest is the borrower's cost and the lender's profit. A company with loans
can't be sold or closed. Screen: Your companies → "Lend between companies" under Move money (`loanCard`, chips `ic.`, acts
`iclend`/`icpay`). Game only, no server change. Check: companies_check.

**Done in v0.45 (2 Dec, the owner: the landmark panel "doesn't look very intuitive"):** `lmView` is a checklist: a row
each for cash and every good (`.lmrow`: icon, "N of M", bar, a status chip from LIVE `lmstat`: ✓ in / ready: N / make more
/ N bought: don't count / no cash in X). The button's text is LIVE `lmbtn`, from `lmPreview(id)` (what a tap would put in,
worked out as lmGive does, without doing it); with nothing it reads "Nothing to put in yet" and its tap says `lmWhyNot`.
"Keep goods for it" became a Store goods for it On/Off switch (act `lmholdset`); the rules sit under "What counts".

**Done in v0.44 (2 Dec, the owner: "he has everything in and it's still doing it"):** a stage that could never finish.
A public family pays at most `lmShare` of a stage (`lmRoom`), and an all-yours company pays the rest; since v0.38 every company
can be public, and then nobody could pay the rest (reproduced: a big public company at 95% share, a small one with no cash:
goods all in, cash $1.1M short, every tap refused). `lmFairShare()`: the cap applies only while some company is all yours.
`lmFull`/`lmFinish`: a stage with everything in finishes on the next tap (and the cash test allows a hair of rounding);
`lmcash` shows "to go" (money() rounding showed $29.996M as $30.00M). I couldn't see the player's save: if he still sees it,
ask for his save code (Menu → Save code) to load locally. Checks: levels_check (all public; full-but-unfinished).

**Done in v0.43 (2 Dec, the owner: a player "has enough resources for the Exhibition Hall but it still tells him nothing to be
put in yet"):** a landmark takes only goods your own buildings made (`ownStock`: `qinv` capped by `inv`), but bought goods
(Market, or factories' auto-buy of inputs) sit in the same storage and show in the Market's "you have". Reproduced: 2,000
bought Gift Hampers, Canned Food and Lunch Boxes gave exactly "Nothing to put in yet: it takes cash, and goods your own
buildings made, in storage". Now `lmWhyNot()` says per good what's missing and which bought ones don't count, and suggests
Keep goods for it; the panel's per-good line shows "N of yours ready · M bought don't count" (`lmOwnBought`). The rule itself
is unchanged (counting bought goods would make the goods part just more cash: ask the owner). Also seen: when storage is full,
Auto sells own-made stock before bought stock (`sellStock`), so without Keep goods for it, storage drifts to bought goods.
Check: levels_check.

**Done in v0.42 (2 Dec, the owner: "why does stuff crash when you buy it, like the crypto? it's supposed to go up"; then "make
the stock market engine more realistic ... balance further ... push it as v0.42"):** a random-walk market (`35_world.js`).
- Why it "crashed": buying never moved Millbrook prices; they were value noise around a fixed level (mean-reverting), news
  jumps faded right back (τ 12 h), the hourly swings were huge (index ~4%/h, PixCoin ~10%/h) and PixCoin fell 16% in Nov.
- From `MKT_SWITCH` (2 Dec 14:00 UTC, world 2728800) `marketAt` = each asset's log price at the switch (`mktBase`: the old
  model's price less the news then, so nothing jumps) + `stretch`(drift `ASSET_MU` by risk × days + β·market + γ·sector +
  own walk) + news. Walks: `bw()` = a Brownian path from the seed (daily steps summed, then a 14-level Brownian bridge inside
  the day; nervous/calm spells scale the in-day steps, `volMul`); `RW` holds the sizes (market 1.5%/day, sectors 1-2%,
  own = 0.6 × the asset's listed vol, PixCoin 8%). `RW.salt` = 28 picks the walk seed: the first seed (0) gave a 1-in-25
  slump for the next half year (mean z −1.4); 28 is ordinary (mean z +0.2, no asset below −0.5σ, monthly dips to −1.7σ).
  News (`jumpSums2`): scaled to 20% (PixCoin 35%) of the old sizes since it sticks now; a quarter fades in an hour, the rest
  over a day (`RW.tauNews`), `EV_KEEP` 4 days. Running sums (`jumpPre`) make it fast (cold start 0.7 s → 0.08 s); a list
  over 150 h (tests) adds every headline instead. `stretch` = A·tanh(x/A) (30× stocks, 200× PixCoin) so a world running
  for months can't run off. Homes keep the old model (`houseAt`, `houseJumps`).
- Measured (`test/market_numbers.js`, 120 days from the switch): index ~1%/h, stocks 1-1.3%/h, Nova 2.1%/h, PixCoin
  3.2%/h; hour-to-hour correlation ~−0.07; a week held pays after fees for every asset; buying after a crash headline
  loses to fees within 6 h. `market_check.js` now reports from a day after the switch.
- UI: a 1d chart (`h300`, a day in 5-minute steps), and a line under Trade about the fee and the trend.
- Old tabs (v0.41 and before) keep the old prices after the switch until they reload.

**Done in v0.41 (2 Dec, the owner: "why can't public companies send money to your main one", and players complained managers
"changing certain builds when it wasn't their current strategy"):**
- Manager rules per company (`mgrRules`, `setMgrRule`, `c.mgr.rules`, act `mrule`; the "What it may do" fold-out in
  `mgrRulesHTML`): builds 'same' (only products it makes now) / 'have' (anything researched) / 'new' (researches, ★★+);
  upgrades, HQ room, property (★★+) yes/no; replace weak buildings (★★★) **off by default** (it was always on for a
  Director); keeps 10/25/50% of town value in cash (`MGR_KEEP`). `mgrMove` follows them. Never tears anything down.
- Public company → you: a **special dividend** (`pubSpecial`, 10/25/50% of its cash, Invest → Your companies). Your part goes
  to the home company (or a sub's owner) as `put`; the shareholders' part goes in the next sync as `pubs[].special` (server
  adds it to `div`, capped at the company's value, counted even when the sync comes too soon). Value-neutral.
- Offers for a listed company retry once at the server's price on "The price moved" (`offerMake`).
- Checks: managers_check (rules), pubs_check (special dividend), online_check funded through the company you're in.

**Done in v0.40 (2 Dec, the owner: "make sure the news scrolls properly on both phones and web"):** the ticker (`renderTicker`
in `50_ui.js`) shows all the latest headlines in a CSS loop (`.tk-track` with two copies of `.tk-run`, moved by -50%,
`--tk-dur` from the width at 40 px/s, `fitTicker()` on resize and font load). Rebuilt only when the news changes (`TICK.key`),
still when it fits or with reduced motion, paused on hover, faded edges while it moves. Check: `test/ticker_check.js`.

**Done in v0.39 (2 Dec, the owner: "when a player decides to make a purchase or an offer of another person's [company] it uses
the money from the business that they are in"):** buying a player's shares and offers are paid by the company you're in (`S`).
- Shares belong to the company that bought them (`c.pubHold`; before, all lived in your first company): `holdOf`, `holdTotal`
  (the server's 10% stake is per player, so `buyRoomOf` counts all your companies), `pubTrade`/`pubTenderSell` use `S`.
  The server keeps one holding per player; at sync the game shares out the count (more than it knows of: to the first
  company, as old saves have them; fewer: scaled down). Dividends and buyouts come per ticker (server: sync `credits`, from
  `holdingsOf` `byT`) and `payTicker` splits them by shares held. Selling or closing a company moves its shares to another of
  yours (`holdMerge`).
- Offers: `offerPayer()` = `S`, no "Who pays" choice. A public payer (or a company a public one owns: `offerOwner`) owns what
  it buys; an all-yours payer's money comes out as `put` (doesn't move a level) and goes back as `put` if the offer ends.
- Checks: new block in `pubs_check.js` (buy, sell, dividends, offer and refund from a second company); `shop_check` who pays.

**Done in v0.38 (1 Dec, the owner said "All as .38" and to push without him): no wallet, and every company can go public.**
(There is no v0.37: the wallet work started as v0.37 on branch `wip/v0.37-wallet` and shipped inside v0.38.)
- No wallet (`36_group.js`): money that comes to you goes into your **home company**, `homeCo()` = your first company that's
  all yours: a sale (`offerSold`), closing one (`closeCo`), a manager's "send profit home" (`takeMoney`), your own dividends
  (`pubPayDividends`, takeDiv; a public company another owns sends its owner's part to that owner), an offer that ends.
  `toYou(amt)` adds it as `put` (not profit, not toward levels). Paying "as you" (founding, offers) is `youPay()`: the company
  you're in if it's all yours, else the home company. `grp.wallet` stays only as a fallback when no company is all yours;
  `walletSweep()` (on load and every second) moves it into the home company, and turns the home company's own "send profit
  home" order into grow. Move money is company to company (the wallet shows only while something is in it).
- Every company can go public (`55_pub.js`, server). Slots by best level `PUB_SLOT_LV` = [_, 3, 5, 6, 7, 8] (game and server;
  the game sends `level` with /ipo since the server's copy lags a sync). One listing per company: listings column `cid`
  (added by the schema code); a game from before (no cid) still gets one. A company another owns can go public: `withSubs`
  counts its part (`× ownFrac`), and money doesn't move between it and its owner once it's public. Sync: the game sends
  `pubs` [{ticker, company, book, profit, growth, div}] (dividends per ticker in `NET.divs`); the server answers `mines`,
  `inflows`, `refunds` per ticker and still `mine`/`inflow`/`refund` for games from before. players.ticker = the first live
  listing (`tickerNext`). /float, /dividend, /tender, /reclaim take `ticker`. New **/api/private** (`goPrivate`): every
  share outside at `ownerPrice` + 10% (`PRIVATE_PREM`), the listing dies at that price (players paid at sync), the game pays
  the cost; `c.privAt` makes it wait a day (`PRIV_WAIT`, game side) to list again.
- Invest → **Your companies** (was Your company): a list of every company (`pubCoList`, `UI.pubCo`, `pubPick()`), the picked
  one rendered under `withCo` (`pubOneView`, `modalLive()` for its live numbers); every action takes the company.
- Tests: `test/pubs_check.js` (new, against wrangler dev), new v0.38 block in `server_check.js`; companies, offers, shop,
  managers, online and playtest moved off the wallet. All §4 checks, the playtest, server/online/clash/pubs checks passed
  (fresh `--persist-to`).
- Not done: a server-side check of the one-day wait after going private (the game enforces it); the `wip/v0.37-wallet`
  branch can be deleted.

**Done in v0.36 (1 Dec, pushed without asking as he said): quality of life** (he asked to "work on quality of life ...
such as making it easier to delete structures"): the four items he was given, plus one found by playing.
- Tear down: a hammer button at the map's bottom right (or D) turns on Tear down mode (`tearMode()`, `UI.tear`, red corners
  on every building, a bar with Done); one tap tears a building down (`tearTap()` → `tearDown()` in `30_sim.js`). A banner
  has **Undo** for 6 s (`TEAR.undo`, `undoTear()`: refused if the lot was built on, the money was spent, the company changed,
  or it would go over 5 products), several undone one at a time. The HQ gets a Tear down card (all of one kind, two taps), and a
  building's panel has one-tap Tear down + "All N of them". Never the HQ (`tearDown` skips it). Refund still `TEAR_DOWN`.
- Banners: `placeToasts()` measures `#top` from layout (offsetTop/Height), again on resize/visualViewport; the founding
  banner waits 250 ms and blurs the name box first (a phone's keyboard was the likely cause). Couldn't reproduce it in
  Playwright either way, so this is defensive.
- Share charts (`55_pub.js`): `pubHistLoad` keeps the server's raw prices (`PUBH[tk].raw`); `pubSeries` merges them with this
  browser's, then fills any gap every 5 min with the company's part interpolated × the shared world's mood × wander (same for
  everyone). The mood is cached per 5-minute mark (`MOODC`, `moodAtMs`) and worked out ~6 ms at a time between frames
  (`moodPump`): a chart opening took 0.1 s on a laptop before, ~1 ms now; it fills in over a second or two.
- `profitSteady()`/`profitLong()`: fed money + goods into storage (`stockTick()` now runs before the averages). Measurement
  only. A test town holding goods after a build: old steady fell 283k → 172k/min while the top bar said 900k; new rises toward it.
- Sideways phone: `selectLot` brings a lot into view vertically too (one picked from a list was off screen).
- `test/qol_check.js` (new). All §4 game checks and the playtest passed; server untouched, so no wrangler run.
- Left then: buying made-up companies, Levels 5-10 adding to the map (both done in v0.50), landmarks on the
  leaderboard, Gift Hampers' balance; toasts can sit over a full-screen modal's intro text on a phone (minor).

**Done in v0.35 (1 Dec, pushed without asking as he said): offers for any company, a Business shop, Market amounts.**
- Offers: Invest → Players also lists other players' companies that aren't public ("Not public: offers only", `privCos()` in
  `56_offers.js`, from leaderboard rows [8]). Every sync sends `list` (`netList()` in `37_net.js`: [cid, name, level, value,
  profit, public, tied]); the server keeps it in players `cos_list` and adds it to board rows. `offerMakePriv()` on the server:
  price = that value × (1 + 10-100%), refused for a public one (offer for its shares), one owned by / owning another company,
  or a player's only company; offers rows have `cid`, ticker ''. On a yes the whole price goes to the owner (no shareholders)
  and other offers for it end. The game: `offerTarget('@owner:cid')`, `offerCo(o)`, `canSellFor(o)`; offers for any of your
  companies show in Invest → Your company (`offersCard()`). Who pays: `UI.ofrBy` (your wallet, or your public company, which
  then owns it). Start over cancels offers for your companies. Checks: `shop_check.js` (game side), `server_check.js`.
- Business shop (`57_shop.js`, Your companies → Shop): sales team (+2/4/6% on sales, `sellGoods`), bulk buyer (factory markup
  12/9/6% not 15%, never below the trade speciality's 5%, `factoryMarkup`), maintenance crew (−15/30/45% upkeep,
  `upkeepPerMin`), automation (+3/6/9% speed, `bldSpeed`). Per company (`c.shop`), each pays from its own cash (2% / 5% / 10%
  of its town value, at least $5k / $50k / $500k), counted in `S.spent.shop` toward levels. "All companies" buys the next
  level in each that can pay.
- Market: "At a time" 1 / 10 / 50 / 100 / 500 / 1,000 / 5,000 / Max for Buy and Sell (`MKT_QS`, `mainCo().mktQ`, `maxBuy()`).

**Done in v0.34 (1 Dec): managers that matter, one copy at a time, who's playing** (the owner: "rebalance the manager system
and fix bugs", "look at real player stats ... and use that to make balancing", "a better system for seeing when someone is afk
or inactive"; he said to push without asking).
- Real saves (the 15 players seen in a week, loaded into the game; scripts `analyze_real.js`, `income_real.js` in the session
  scratchpad, not in the repo): the top players (L6-L7, 4 companies, $47M-$266M in about a day) hire **no managers**. They build
  every company out themselves and, since v0.28, every company ran at full speed with nobody in it, so each extra company was
  one more full town (one player made 93% of his profit from three). Only the owner had managers, and his Directors were weak:
  a manager made **one move every 10 s**, so a Director with $5M upgraded one building level (or bought one slot of HQ room) at
  a time and took over an hour to finish a town.
- `MGR_SPEED` = [.5, .7, .85, 1]: a company you're not in runs at its manager's speed (none 50%, ★ 70%, ★★ 85%, ★★★ 100%),
  through the old `mgrSpeed()`/`mgrTick()` machinery. Salaries unchanged (5/10/20%). `MGR_ACTS` = [0, 2, 5, 10] moves per
  10 s, spread out by `mgrSecond()` (one a second at most, `m.mv`; nothing to do or saving up: `m.rest` = 9 s) because ten at
  once cost 80-150 ms on a full town. `mgrMove()` is one move (returns false when there's nothing); `mgrGrow(k)` does a burst
  (tests). `MGR_PLAN` = [0, 0, 2, 10] (★★ saves 2 minutes now). Measured on real saves, 10 game minutes, managers sending profit
  home: the two players living off extra companies lose ~45% with no managers, ~21% with ★★ in each; players whose first
  company earns most lose 1-3%. From $100k in 3 h: ★ $0.25M, ★★ $3.2M, ★★★ $27M. Tried and dropped: a level ceiling per star
  (a full town keeps earning anyway).
- One copy at a time (`NET.tab`, `NET.base`, server `saveClash()`, players columns `save_tab`, `active`): a sync or save from a
  copy built on an older server save than the latest, from another tab, gets 409 `clash`; the game stops on the title's
  "Saved somewhere else" page (`TPAGES.clash`, acts `clashload` / `clashkeep` + `force`). Saves carry `netTab`/`netBase`, and
  `pickSave()` prefers the server's copy over a browser copy built on an older one. A game from before sends no base: taken as
  before. `test/clash_check.js` (two browsers against `wrangler dev`) and new blocks in `server_check.js`.
- Who's playing: syncs send `idle` (seconds since input); the server keeps `active`. Board rows add [6] playing 2 / away 1
  (open, untouched 5 min: `AWAY`) / offline 0 and [7] minutes since played; listings add [23], [24]. [4] / [14] (what older
  games show as online) is now "playing". A save on leaving (`left`) shows offline at once. Inactive: 3 days, faded.
- A charge the server holds for a game (players.credit below 0) goes only to a game that sends `debit: true`, once, from its
  public company (`pubTake`). Used for the owner's Take back control by hand: $4,579,180.31 (what ICNS's `raised` was lowered
  by), set after the deploy.

**Done in v0.33 (1 Dec): fairer shares, fairer companies** (the owner: the stock system "isn't very well balanced", the
made-up companies feel "unfinished and unbalanced compared to real players", and making companies is "just a race as to who
can make the most of them and hire a director". He said to push v0.33 without asking.)
- Measured first (live market, 1 Dec): a player's shares earned 35-240% an hour (dividends + the value the owner's retained
  profit adds), the made-up stocks 1-2.4%. Buyers got rich on owners' work, and the money they paid went to nobody.
- Players buy **new shares** from the company (server `trade()` buy branch, `buyRoom()`; game `buyRoomOf()`): what they pay goes
  to it, as listings column `inflow`, paid to the owner's game at its next sync (`d.inflow` in `pubTake`, not profit) and
  added to the listing's book at once. Sells still go to Millbrook's investors. Limits, counted after the new shares: the
  owner keeps 51% (`PUB_MAX`), one player 10% (`STAKE_MAX`, was 25%), all players 20% (`PLAYERS_MAX`). Bigger stakes from
  before stay. A two-account pump (buy new, sell to investors) is bounded by the 49% cap: at most a 49% IPO at market price.
- **Take back control** (`/api/reclaim`, `reclaimQuote()`/`pubReclaim()`): a company sold past 49% under the old rules buys
  investors' shares back at raised / shares outside, until the owner has 51%, once; then listings column `locked` = 1 and it
  sells no new shares (float issue and players' buys refused). Market rows carry it at index 22.
- Made-up stocks (`ASSETS`): dividends 4%/h (index), 5%/h (low risk), 7%/h (medium); NOVA and PixCoin none. Prices untouched
  (shared world). The Stocks screen shows company value (shares x price), profit (dividends / `ASSET_PAYOUT` 0.4), payout.
- Buy buttons grow with cash (`buyAmts()`: the three biggest round amounts you can pay) plus Half and All, on both screens.
- Companies: managers take a salary (`MGR_PAY`: 5/10/20% of profit, from `mgrSecond()`, kept in `c.mgr.paid`); one Director
  at a time (`canHire`); slots by level (`GRP_SLOT_LV`: 2nd L3, 3rd L5, 4th L6, 5th L8; was L3, L4, $10M, $50M). A $100k company
  after 3 game hours: ★★ $3.3M -> $2.0M, ★★★ $50M -> $31M (salary alone isn't a big nerf; the one-Director rule and the slots
  end the race). Tried and dropped: acting every 30 s (made ★★ stronger: $14.5M), saving 3 min not 10 ($22M).
- Tests: server_check.js (new: inflow, 51%, 20%, 10%; old tests moved to the new rules), managers_check.js (salary, one
  Director, slots), companies/playtest adjusted. Take back control was checked against a local server with the listing edited
  to an old 90% sale (the script isn't in the repo). Note: server_check.js run again and again against the same local
  database pushes Alice off the top-25 leaderboard (its test players pile up): use a fresh `--persist-to`.
- Live database, by hand, 1 Dec (with the owner's say-so): Theowner's save was restored (a stale tab saved an old copy over
  it at 8:06 AM CST); ICNS was set to 51% owned (`own` 502,895 of 986,069, `raised` lowered by the $4.58M it would have cost,
  `issuet` set to year 2100 to stop new sales until v0.33's lock existed: after the deploy it's set back and `locked` = 1).
  The $4.58M wasn't taken from Theowner's cash (it needs his game closed): ask the owner if he wants it.
- Not done (done in v0.34, above): the server still takes any save over a newer one (a stale tab can do it again). Fix: refuse a save older than
  the one stored, or ask the game to reload first. Ask before changing the server.

**Done in v0.31 (30 Nov): polish** (he said the game "feels... unfinished"; he was sent a 10-item list and said fix them all).
- The font: Pixelify Sans drew the "fi" ligature as a broken glyph ("proAt", "Arst", "Aashing") everywhere. `*{font-variant-ligatures:none}`.
- The profit figure (`profitMade()` in `30_sim.js`, used by the top bar, `LIVE.ppm` and the companies list): the 60 s cash
  ledger plus goods put into or taken out of storage at their base price (`stockValue`, `stockTick`, ring `S.profV`, last value
  `S._iv`; reset after time away and on landmark gifts). Auto's holding (`autoHold`) made a late town read −$63k/min for
  4–5 minutes, then +$4.3M; now it reads $0.7–1.2M all along (`play/blip2.js` in the session folder). `profitPerMin()` (cash)
  still drives dividends, and `profitSteady()`/`profitLong()` (share prices) are unchanged.
- Banners (`toast()`) sit just under the top bar, smaller on a sideways phone.
- Your companies: list + Move money on the left, the picked company on the right from 760 px wide (`.cogrid`); the How-it-works
  card is three short lines; Move money and Supply lines use pixel buttons (`chips()`, act `chpick`) instead of `<select>`.
- Market on a sideways phone: no buy column, smaller trend, fixed widths for the Output and button columns (the headings were
  misaligned on every screen because each row's `auto` columns sized differently), a two-line intro.
- Locked/empty screens (`lockCard()` in `50_ui.js`): Orders before Level 2, a second company before Level 3 (with a bar to the
  level), Players with none listed. A landmark at stage 0 shows the finished building faded.
- Sounds (`40_audio.js`): `coins` (Move money), `order` (take), `deliver` (an order filled), `lay` (each landmark gift),
  `letter` (an offer for your company comes in), `error` (an order runs out). `LOG.onToast(text, kind, snd)` takes a sound.
- **From a 10-hour playthrough** (another session's test player, `play/feel.js`; Level 2 at 15 min, 3 at 66, 4 at 196, 5 at
  341 in that world moment), four more:
  - **Goals by id, in the order things open** (`GOALS` in `10_data.js`, `curGoal`/`checkGoals` in `30_sim.js`). Saves keep
    `S.gdone` (ids done; `S.goal` = how many, and `S.goal >= GOALS.length` still means all done, which tests use). Old saves:
    `adopt()` marks the first `S.goal` of `GOAL_OLD_IDS` done. `side:1` goals (stock, home, orders, speciality, second company,
    lines, landmarks, rank) never hold up the main path; one undone for 20 minutes (`GOAL_STEP_ASIDE`) steps aside (`S.gskip`);
    reaching a level pushes the open side goals before it aside so the next main goal shows at once; a main goal up 20 minutes
    takes turns with the oldest skipped one. New goals: `order1`, `spec`, `half` ($400k). Rewards for `cos2`/`ord3`/`line`
    went down (now at Level 3, not after Gold Hill). Measured (`play/feel31.js`, same world moment as v0.30): something new
    at 64, 84, 104 min in Level 3, the Gold Hill goal at once, and the same pacing (L2 14, L3 60, L4 110 vs 111).
  - **Levels show the money they count** (`goalProgress`): level goals say "$55k of $100k" in `levelValue()` (the side
    panel card has a bar and says what counts); on a phone the top bar's label is `#lvShort` ("Level 3: $55k of $100k").
  - **Saving for** (`saveHint`, `hintTxt`): the goal's next product (research + first building) when it costs more than
    you have, or, with no product goal, the cheapest useful buy when nothing is in reach; time from `profitMade()`.
  - **Orders badge**: open, untaken orders not yet seen (`o.seen`, set when the Orders screen opens).
  - Checked by the new `test/goals_check.js`. The playtest bot follows goals by id now.
  - Not built then: **Levels 5–10 add nothing to the map** (after ~5½ hours a one-company town is full). He picked taller
    buildings; done in v0.50.
- Not done, and why: **Best pick spreading** — measured with `test/bestpick_numbers.js`, one product on every lot really is
  best (Level 4: $202k/min vs $134k for five spread), so forcing a spread would cost players a third. Hampers win because
  their chain is shallowest (canned/lunchbox/books), so own-made inputs earn the quality bonus soonest. That's a balance
  decision for him. **Landmarks on the leaderboard** needs a server column: ask him first.
- Spotted, not fixed: `profitSteady()` (what investors value on) starts from the first second's ledger, so right after a big
  build it reads hugely negative for 10+ minutes (−$1.7M on a $1M/min town). Worth feeding it `profitMade()` too, but it moves
  share prices: check with him.

**Done in v0.30 (30 Nov): going public made realistic, and offers between players** (he found going public "unrealistic and
odd": selling 90% raised about 6x a company's worth from thin air, and the richest player bought up every listing).
- IPO: at most 49% (`PUB_MAX`, game and server), investors set the price (10% under fair value, bank 5%; the game no longer
  sends `m`), all the money at once (`ipoPay`; `S.ipoHeld` from v0.24-v0.29 sales still drips out). A company sold past 49%
  before keeps it: buyback only. One simple Go public screen.
- One player holds at most 25% of a company (`STAKE_MAX`, checked in the server's `/api/shares`).
- Landmarks: a public company pays up to its fair share (`lmShare`: its family's part of all your companies' value; all of
  it if it's everything you own). Tracked per stage in `lm[id].by`.
- Offers (`56_offers.js`, server `offerMake/Cancel/Answer/Done`, table `offers`): 10-100% over market value, open a day,
  money set aside by the buyer's game, owner says yes/no (never hostile: owners keep 51%+), not your only company or one that
  owns others. On a yes the seller's game sends the company alone (`offerPack` strips `OFFER_KEEP`), the listing dies at the
  offer price per share (holders paid at sync), the buyer's game picks it up at sync and acks (`/offer/done`). Selling your
  first company promotes the next one (`coLeave`). Checks: `offers_check.js` (game), `server_check.js` and `online_check.js`
  (against `wrangler dev`; on Windows keep `--persist-to` short or SQLite can't open its file).
- Leaderboard: every row is player name, then "Company and N more · best LV" (players column `cos`, sent with each sync and
  save as `cos`; a game from before counts as 1). The header says what net worth counts.
- Still to do then: buying simulated companies (done in v0.50); hostile takeovers stay off by design.

**Done in v0.29 (30 Nov):** the owner picked a simple version of the manager system: managers are **hired once with stars**, paid from the
company's own cash (★ Assistant 2% of its worth, min $5k: upgrades and builds what it already makes; ★★ Manager 10%, min
$25k: also researches and buys property; ★★★ Director 30%, min $250k: also saves up for the best buys and replaces weak
buildings). Promote = pay the difference; Let go = no refund; no cut of the profit; the cost counts toward levels like
research (`S.spent.mgr`); old managers became ★★ free. `test/managers_check.js` checks it (a $100k company after 3 game
hours: none $0.1M, ★ $0.35M, ★★ $3.3M, ★★★ $50M). The old grow manager was short-sighted (spent every 10 s, so it never
reached Gold Hill goods); the Director's saving up (`MGR_PLAN`) fixes that. Still to do then: buyouts
(done: v0.30, v0.35, v0.50) and rough edges (plus: a newly founded company's "opens for business" banner covers the cash in the top bar).

**v0.19 → v0.28, in short:**

- v0.19 several companies (up to 5) · v0.20 Best pick and the grow manager use a long-run profit model; Upgrade all,
  Replace all, founding at Level 2/3 · v0.21 bulk for your own factories (`S.feed`), supply lines, quality stars,
  specialities (`32_chain.js`) · v0.22 orders board and mastery (`39_orders.js`) · v0.23 Levels 5–10 with perks, the Bank,
  five landmarks north of town (`41_levels.js`, art in `22_landmark_art.js`) · v0.24 IPO money paid in parts · v0.25
  Your companies in tabs, supply-line suggestions, orders only for goods you make · v0.26 landmarks redrawn in the town's
  style · v0.27 orders fill themselves (paid as you go) with a time estimate; typing a company name no longer loses focus ·
  v0.28 a How-it-works card, your **wallet**, one **Move money** form, every company at full speed, managers optional.
- Measured late game (v0.24, `test/late_numbers.js`): an own supply chain earns 1.33–1.49× a building that buys its inputs;
  a second town that supplies the first adds +160%; a third adds about $876k/min.
