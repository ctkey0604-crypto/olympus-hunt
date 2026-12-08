# Brick & Coin: next session — quality of life (v0.36), then a finished-feeling game

**v0.50 (8 Dec, the owner: Odysseus "is complaining about some bugs ... look for quirks in his account", and "he said the
managers kind of suck, but if they're balanced, don't do anything to them"):** no save of his was available (saves are served
only to their own account), so I read his public data (`/api/market`, `/api/pubhist`) and played a copy of his account
against `wrangler dev` (Odysseus LLC private and first, $3.5B, $4.6M/min; four Level 8 companies public at 49%, about
$35M and $2M/min each; the copy's tickers came out OLDY, OGDY, OIDY, OKM, as his did).
- Fixed: the name a game sends (`netBody().company`, players.company) is the **first company** (`mainCo()`); it was the first
  public one. He showed on the leaderboard as "Odysseus LLP and 4 more" (a $34M company) instead of Odysseus LLC; the
  "Saved somewhere else" page named the server's copy LLP and this one LLC; and taking a company public that isn't the first
  changed the name, so `bakWhy` kept an earlier save "replaced by another company" for nothing (reproduced: the copy got one
  when its four companies listed; he very likely has one from 4 Dec, and playing it brings back a copy whose companies aren't
  public). Server: `bakWhy` also says nothing's new when the first company's id (`cos_list[0][0]`, against `b.list[0][0]`) is
  the same, so the one change of name when he updates keeps nothing; `/api/save` bodies now carry `list` too.
- Fixed: Move money from a company that's all yours when every other one is public said "To: nowhere" and nothing else, and
  `mvPick`'s `at('')` returned the first company (`+''` is 0), so the reasons under it never showed and Move tapped into "Pick
  two different places". Now: "none: your others are public (lend below)", the buttons are blocked with the reason.
- Managers: **balanced, left alone.** Four copies of one production town stepped side by side in the same world
  (`mgrclone.js` in the session scratchpad, not in the repo): earnings against no manager ★ 1.29-1.33×, ★★ 1.46-1.53×,
  ★★★ 1.53-1.64×, as their speed and salary say (1.33 / 1.53 / 1.60). Payback of the hire is (0.12 / 0.38 / 1.0) × value ÷
  profit minutes of play away from that company: about 20 minutes for a Director in one of his public companies. Back-to-back
  runs are useless (the world's prices drift more than the managers' effect), and a town whose income is mostly rent makes
  managers look worse than none: rent isn't sped up but the salary (5/10/20% of `profitPerMin()`) counts it. Rent tops out
  near $75k/min a company, a few % of a big player's profit, so I left it; a choice for him if he wants it (pay on profit less
  rent, as `profSteady`'s managed scaling already treats rent).
- Seen, not changed: his four share prices jump about 4× when he comes back (offline earnings arrive at once) and drop back as
  he takes the cash out (special dividends at 49% outside cost him almost a dollar to shareholders for each one he moves;
  a loan moves it at no cost). All four listings show $5M-$29M of players' buying and selling on 6 Dec, nobody holds any now.
  A sync less than 15 s after the last one drops its regular dividends (`counts`), after the game took them out of the
  company: small, and only players holding shares would notice.
- Check: `test/names_check.js` (wrangler dev). All §6 checks, the server checks and the playtest passed.
- Then the owner: his "money on hand can be significantly more than his net worth", and "the net worth goal isn't matching
  what his actual net worth is". Same cause: `levelValue()` leaves out `c.put` (money that came in: `toYou` puts his own part
  of every dividend, regular and special, into the home company as put) and `pub.raised`. His four listings have paid
  $1.79B to outside shareholders (`paid`), so his own part (up to about $1.86B: all of a special's 51%, and a regular
  dividend's only with "Take my own part", off by default) sits in Odysseus LLC as put: worth $3.5B and still Level 8, it
  counts under $2.5B toward Level 9, so at least $1B of it is put. On a laptop "Level 9: $1.6B of $2.5B" sits right under "Net
  worth $3.6B"; on a phone net worth isn't in the top bar at all and that line sits beside his cash. **The rule is kept**
  (§ balance rules: money moved between your companies never opens a level). Now the screens say it: `lvOut()`/`lvOutTxt(need)`
  (30_sim.js; quiet under 2% of the level, or a quarter of what counts), `goalProgress` returns the company it measured
  (`co`), `goalOut(P)` = "Odysseus LLC, not counting $1.86B from your other companies" (the goal pill's small line, in place
  of "Saving for"), `#lvNext` and the lock cards add it, the top bar's tip says what net worth and the bar each count, and
  Your companies has "To Level 9" for each company with the note under it (`colv`, `colvo`). How to Play's "Open the town"
  says it. If he'd rather your own dividends counted toward the home company's level, that's a rule change (a special
  dividend would then need the payer to lose the level credit it keeps now, or lending to a public company and paying it
  back out as specials would pump a level).
  Seen, not changed: a regular dividend's own part (`pubPayDividends`, takeDiv) lowers the **payer's** level progress (no
  `S.put -= mine`), while a special keeps it (`S.put -= q.D`); a public company owned by another sends its owner its part
  without `put`, so that one does count toward the owner's level. Neither touches Odysseus's goal (his payers are far from
  Level 9). Cash above net worth can also be a Bank loan (`loan`): cash includes it, net worth takes it off; the top bar
  doesn't say. Check: `test/levelnote_check.js` (no server).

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
  managers, online and playtest moved off the wallet. All §6 checks, the playtest, server/online/clash/pubs checks passed
  (fresh `--persist-to`).
- Not done: a server-side check of the one-day wait after going private (the game enforces it); the `wip/v0.37-wallet`
  branch can be deleted.


**Done in v0.36 (1 Dec, pushed without asking as he said): all four §0 items, plus one found by playing.**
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
- `test/qol_check.js` (new). All §6 game checks and the playtest passed; server untouched, so no wrangler run.
- Left: the §0 "not this time" list; toasts can sit over a full-screen modal's intro text on a phone (minor).

**If you're the session started on 1 Dec to do quality of life: your brief is §0 just below. Read it, then the rest of this file.**

## 0. The job now: quality of life, as v0.36 (the owner is away: push it without asking)

The owner, 1 Dec, after v0.35: *"work on quality of life ... such as making it easier to delete structures along with other
things we mentioned that you haven't finished and just push it without my permission on a new version because I won't be
there"*. So for this job **the "ask before every upload" rule in §1 is lifted**: build, test, push to `main` as **v0.36**,
check it went live (§6), and leave a short note at the top of this file saying what you did. Everything else in §1 holds
(never touch Olympus Hunt; no passwords or tokens; update the tutorial, How to Play and What's New; keep the pixel style;
take screenshots and look at them yourself, since he can't OK them). Don't change the server or database unless a QoL item
truly needs it; if it does, test with `server_check.js`, `online_check.js` and `clash_check.js` against `wrangler dev` (§6).
Don't rebalance anything (no prices, speeds, salaries or levels): that's his to decide. Keep each change small and safe.

Do these, in this order (play the game in Playwright first, on a laptop size and a sideways phone, 844x390, to feel each one):
1. **Tearing buildings down is fiddly.** Today: tap a building, scroll its side panel to *Tear down*, tap twice
   (`demolish()` in `30_sim.js`, the button in `50_ui.js` ~line 291, act `demolish` in `90_main.js`). Make it easy: e.g. a
   *Tear down* mode on the map (a toggle; then one tap on a building tears it down, with a small undo toast for a few seconds,
   or a quick confirm), and/or *Tear down all of one kind* in the HQ (next to Replace all), and/or tear down from the Production
   or building list. Refunds stay `TEAR_DOWN` of what was spent. Never the HQ. Works by touch.
2. **The "opens for business" banner covers the cash** in the top bar when a company is founded (§2, v0.29 note). Move it.
3. **Share charts** have gaps when nobody plays and freeze for a moment when opened (§5).
4. **`profitSteady()`** reads hugely negative for 10+ minutes after a big build (§2, v0.31 "Spotted, not fixed"). It moves
   share prices, so only fix the measurement (feed it `profitMade()`-style figures as v0.31 did for the top bar), and say so.
5. Then whatever else you find that a player trips over: buttons that are hard to hit on a phone, screens that scroll the
   wrong way, numbers that read wrong, things a new player can't find. List what you fixed in What's New.
Not this time (they need his decisions): buying simulated companies (§3b.1), Levels 5-10 adding to the map, landmarks on the
leaderboard (needs a server column), Gift Hampers' balance.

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

Written 30 Nov 2026, when **v0.28** went live at brickncoin.com; updated for v0.29, v0.30 and v0.31 (same day). Read this whole file before changing anything. It's
self-contained; `BRICK_AND_COIN_HANDOFF.md` (same folder) is the deeper reference for how the game works, and its "The late
game" section covers v0.20 to v0.24.

## 1. Rules from the owner (still in force)

- **Ask before every upload to `main`.** A push to `main` goes live on brickncoin.com within about two minutes
  (Cloudflare Workers Builds, Worker `brickncoin`, root directory `brick-and-coin`, rebuilds when `brick-and-coin/*` changes).
  Pushing to any other branch also needs a yes. Show what you'll upload and wait.
- **Anything visual: screenshot first, then his OK.** Keep the existing pixel style (`Painter.box` buildings, dark outlines,
  shadows down-right). Gold Hill stays as drawn.
- **Update the tutorial, How to Play and What's New with every change** (he asked for this).
- Never touch Olympus Hunt (repo root `public/`, `src/`, `wrangler.jsonc`, `game-src/`), its database, or the server and
  database unless he says yes. Never ask him for passwords or tokens.
- He plays on a phone a lot, is cost-conscious, and prefers short messages: lead with what changed and what he should do.
- Commits: use Claude's identity (`git config user.email noreply@anthropic.com`, `user.name Claude`) so GitHub shows them as
  Verified. One commit for `src/` (+ tests), one for the built `public/index.html`.

## 2. The job

The owner, in his words: *"I would like there to be a hire manager system that's balanced, cuz right now it's just like
autopilot and you don't even have to do anything ... it just seems unfinished."* Earlier: *"the management system and what
each manager does is a little weird"*, *"this update is so unfinished and unintuitive"*, and the late game *"falls on its
face once you get to the millions"* (largely fixed in v0.20–v0.24, see §4).

So:
1. **Design a manager system with real choices and trade-offs**, and balance it. Today's managers are free robots that play
   as well as the best player (they use the same long-run profit model as Best pick), for a flat 10% of profit.
2. **Make the game feel finished**: find the rough edges a player hits (play it, on a phone size too) and fix them.

3. **Buyouts: buying other companies outright** (he asked, 30 Nov: *"I want there to be a system where you can buy out
   other people's companies, I don't see it so far in my gameplay"*). See §3b. Design it together with managers: a company
   you buy needs running.

**Done in v0.29 (30 Nov):** the owner picked a simple version of 1: managers are **hired once with stars**, paid from the
company's own cash (★ Assistant 2% of its worth, min $5k: upgrades and builds what it already makes; ★★ Manager 10%, min
$25k: also researches and buys property; ★★★ Director 30%, min $250k: also saves up for the best buys and replaces weak
buildings). Promote = pay the difference; Let go = no refund; no cut of the profit; the cost counts toward levels like
research (`S.spent.mgr`); old managers became ★★ free. `test/managers_check.js` checks it (a $100k company after 3 game
hours: none $0.1M, ★ $0.35M, ★★ $3.3M, ★★★ $50M). The old grow manager was short-sighted (spent every 10 s, so it never
reached Gold Hill goods); the Director's saving up (`MGR_PLAN`) fixes that. §3 below describes v0.28. Still to do: buyouts
(§3b) and the rough edges in §5 (plus: a newly founded company's "opens for business" banner covers the cash in the top bar).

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
- Still to do: buying simulated companies (§3b.1); hostile takeovers stay off by design.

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
  - Not built: **Levels 5–10 add nothing to the map** (after ~5½ hours a one-company town is full). Options went to the owner:
    taller buildings, new districts, or perk buildings. See his answer before building.
- Not done, and why: **Best pick spreading** — measured with `test/bestpick_numbers.js`, one product on every lot really is
  best (Level 4: $202k/min vs $134k for five spread), so forcing a spread would cost players a third. Hampers win because
  their chain is shallowest (canned/lunchbox/books), so own-made inputs earn the quality bonus soonest. That's a balance
  decision for him. **Landmarks on the leaderboard** needs a server column: ask him first.
- Spotted, not fixed: `profitSteady()` (what investors value on) starts from the first second's ledger, so right after a big
  build it reads hugely negative for 10+ minutes (−$1.7M on a $1M/min town). Worth feeding it `profitMade()` too, but it moves
  share prices: check with him.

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
- Not done (done in v0.34, below): the server still takes any save over a newer one (a stale tab can do it again). Fix: refuse a save older than
  the one stored, or ask the game to reload first. Ask before changing the server.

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

**Start by playing, then propose, then build.** Give him 2–3 short options for the manager system (what you hire, what it
costs, what it does better or worse than you), with your pick and the numbers behind it. Build only after he picks. Then
the same for buyouts.

## 3. How managers work now (v0.28) — the code to change

All in `src/36_group.js` (rules) and `src/58_group_ui.js` (the Your companies screen, Companies tab, `coDetail`).
- Every company runs at **full speed**, the one you're in or not (`mgrSpeed()` returns 1; `MANAGED` is still the flag for
  "this company is being run for you" inside `withCo`). Up to v0.27 a company you weren't in ran at 60%, and managers were
  trained to 100%; that was removed because it felt like a punishment.
- `c.mgr.order`: `'hold'` = **No manager** (runs as you left it, no fee); `'grow'` = **Grow it**; `'home'` = **Send profit
  to you** (to your wallet, or to the owning company). Keys kept for old saves. Labels in `MGR_ORDERS`, `mgrLabel()`.
- A hired manager acts **only while you're in another company** and the game isn't idle (`mgrSecond()`, every
  `MGR_EVERY` = 10 s) and takes `MGR_FEE` = 10% of that company's profit.
- **Grow it** (`mgrGrow()`): keeps back max($2,500, 10% of town value), then makes the single best move by long-run profit
  per dollar (`steadyGain`): HQ room when full, Best pick on an empty lot, an upgrade, research, or (full town) a replace;
  with nothing left, buys and renovates property.
- **Send profit to you**: keeps max($2,000, 5% of town value), sends the rest home.
- New companies start on Grow it (`foundCo`).

**Why it feels like autopilot:** a manager is costless to get, never wrong, needs no input, and a Grow it manager will take
a new company with $3M from Level 1 to Level 6 in two hours on its own (`test/bestpick_numbers.js`). Some directions to weigh
(yours to judge, not decisions): hire from a small pool of candidates with different skills and salaries ($/min, paid even
when profit is low); skill that shows in decisions (a cheap manager picks worse builds or wastes money; a good one is close
to optimal); manager focus or traits (builder, trader who sells nearer the top of a swing, foreman for speed, accountant
for upkeep); experience that grows with time; budgets or goals you set (spend up to $X, reach Level N, keep $Y);
managers that can quit or ask for raises. Keep the player better than an average manager, so doing it yourself pays.
Keep it readable on a phone: one card per company, one or two decisions.

**Balance rules that must hold** (there are tests for most):
- Money moved between your own companies never counts as profit, raises a share price or opens a level
  (`takeMoney`/`putMoney`/`moveMoney`, `c.put`, `putBuilt()`).
- Nothing that helps all your companies may be paid for by a public company's shareholders (see `famOf`, `allYours`).
- The shared world must stay identical for every player on every version: simulated companies and world maths stop at
  `MAX_LEVEL` = 4 (`35_world.js`); players go to `TOP_LEVEL` = 10. Don't change anything the world is computed from.
- Old saves must load and keep working (`adopt()`, `adoptCo()` in `30_sim.js`; fixtures in `test/fixtures/`).
- The first 15 minutes don't change: the playtest bot reaches Level 2 at about minute 14 (prices depend on the real clock,
  so compare versions run at the same moment: `--bot-only --page`).

## 3b. Buyouts (not built yet)

**What exists:** in Invest → Players you can buy *shares* of a real player's company once its owner has taken it public
(`55_pub.js`, server routes `/api/shares`, `/api/tender`, `/api/tender/sell`), and an owner can offer to buy back shares
from the players who hold them. There is no way to take a whole company over. It was designed on 23 Nov as steps 3 and 4 of
a companies plan (simulated companies to buy; player offers and takeovers) and never built.

**Two kinds of target:**
1. **Simulated companies** (`35_world.js`, "simulated companies (v0.07)", `simOf`, `simLevel`): the made-up tycoons in the
   shared world's news (e.g. Ashford Timber, Granger Farms). They're always there, which matters because there are few
   real players yet, so build this first. It can be client-only: pay its value plus a premium and it becomes one of your
   companies (the 5-company limit, `GRP_MAX`, applies), with a town and products to match what it made. **Watch the shared
   world:** every player computes the same simulated companies from the clock, so you can't remove one for everybody without
   the server. Decide how a bought one shows up (e.g. it carries on in others' news, and in yours it's marked as yours).
   Price it from the world's own numbers for that company, so nobody gets one cheap by timing a slump.
2. **Real players' companies:** needs new server routes and database columns in `server/index.js` (an offer, the owner's
   accept or refuse, handing over control and its save), so **ask him before touching the server or the live database**,
   and test with `server_check.js` and `online_check.js` against a local `wrangler dev`. Fairness rules he cared about:
   nobody loses their last company; a hostile takeover only of a company that sold enough shares that it can be outvoted
   (or only with the owner's yes); the owner is paid fairly; no money loop that lets two friends pump each other.

**Rules that must still hold:** a bought company's price is real money leaving you (no free value); it doesn't open a level
or lift a share price by itself (as with money moved between companies); a public company buying one uses its own money and
owns it (`famOf`, `subOf`), so outside shareholders never pay for something that only helps your other companies.

## 4. Where the game is (v0.19 → v0.28, all live)

- v0.19 several companies (up to 5) · v0.20 Best pick and the grow manager use a long-run profit model; Upgrade all,
  Replace all, founding at Level 2/3 · v0.21 bulk for your own factories (`S.feed`), supply lines, quality stars,
  specialities (`32_chain.js`) · v0.22 orders board and mastery (`39_orders.js`) · v0.23 Levels 5–10 with perks, the Bank,
  five landmarks north of town (`41_levels.js`, art in `22_landmark_art.js`) · v0.24 IPO money paid in parts · v0.25
  Your companies in tabs, supply-line suggestions, orders only for goods you make · v0.26 landmarks redrawn in the town's
  style · v0.27 orders fill themselves (paid as you go) with a time estimate; typing a company name no longer loses focus ·
  v0.28 a How-it-works card, your **wallet**, one **Move money** form, every company at full speed, managers optional.
- Measured late game (v0.24, `test/late_numbers.js`): an own supply chain earns 1.33–1.49× a building that buys its inputs;
  a second town that supplies the first adds +160%; a third adds about $876k/min.

## 5. Other unfinished things he has hit or will (pick what matters with him)

- (v0.31 fixed the dropdowns, the long companies screen, the Market on phones and the missing sounds.)
- Share charts have gaps when nobody plays and freeze for a moment when opened.
- Landmarks aren't on the leaderboard (needs a server column: ask); buying simulated companies (§3b.1) isn't built.
- Levels 5–10 pacing ($5M … $10B) hasn't been checked by playing; the orders board's sizes and rewards were tuned by script.
- Gift Hampers dominate Level 4 (see v0.31 above): a balance decision for him.

## 6. Build, test, ship

```
python3 brick-and-coin/build.py                      # joins src/ into public/index.html (+ dist/artifact.html, not uploaded)
node brick-and-coin/test/playtest.js                 # the full playtest, ~5 min; screenshots in test/out/
node brick-and-coin/test/companies_check.js          # v0.28 companies, wallet, Move money, managers
node brick-and-coin/test/chain_check.js              # bulk, supply lines, quality, specialities
node brick-and-coin/test/orders_check.js             # orders and mastery
node brick-and-coin/test/levels_check.js             # Levels 5–10, the Bank, landmarks
node brick-and-coin/test/investors_check.js          # IPO money in parts
node brick-and-coin/test/goals_check.js              # v0.31 goals by id, old saves, side goals, level progress, saving for, orders badge
node brick-and-coin/test/shop_check.js               # v0.35 Business shop, Market amounts, offers for a company that isn't public
node brick-and-coin/test/qol_check.js                # v0.36 tear down, Undo, charts, profitSteady, banners
node brick-and-coin/test/ticker_check.js             # v0.40 the news ticker scrolls (laptop and sideways phone)
node brick-and-coin/test/market_numbers.js           # v0.42 the random-walk market: swings, drift, no give-back, flips vs fees
node brick-and-coin/test/pubs_check.js URL           # v0.38 several public companies, Go private (needs wrangler dev)
node brick-and-coin/test/clash_check.js URL          # v0.34 one copy at a time, who's playing (two browsers, needs wrangler dev)
node brick-and-coin/test/names_check.js URL          # v0.50 named after the first company; no earlier save for going public (needs wrangler dev)
node brick-and-coin/test/levelnote_check.js          # v0.50 levels say what they leave out (money from your other companies, investors')
node brick-and-coin/test/late_numbers.js             # prints the late-game numbers (no pass/fail)
node brick-and-coin/test/bestpick_numbers.js         # Best pick vs an even spread; a grow manager given $3M for 3 hours
```
- Playwright and Chromium are preinstalled in Claude's cloud sessions (`require('playwright')`). Pages open as files and
  play offline; `?nosplash` skips the splash. The game's functions are globals: drive it with `page.evaluate`.
- **Known flaky check:** the playtest's "Grand Piano ... makes money doing it" depends on live world prices at that minute.
  If it fails, run the previous build at the same moment (`--page`); identical numbers mean it's the market, not you.
- The server tests (`server_check.js`, `online_check.js`) need a local `wrangler dev` (see their headers).
  In a cloud session: `npm i wrangler@4.45.0` in a scratch folder, and a config like the repo's `wrangler.jsonc` for
  brick-and-coin but with no `services`, `"main"` and `"assets"` pointing at this checkout, a D1 binding `DB` with any id, and
  `"vars": { "DEV_LOGIN": "1", "DEV_FAST": "1" }`; then `npx wrangler dev -c that.jsonc --persist-to <fresh dir> --port 8787`.
  Use a fresh `--persist-to` for each full run: test players pile up on the leaderboard and break `online_check.js`. Only needed if
  you touch `server/` or the save format.
- **Shipping, after his yes:** check `origin/main` hasn't moved, push, then watch
  `gh api repos/ctkey0604-crypto/olympus-hunt/commits/<sha>/check-runs` until `Workers Builds: brickncoin` succeeds, and
  `curl -s https://brickncoin.com/ | cmp - brick-and-coin/public/index.html` to prove the live page is what you tested.
  Check `https://olympushunt.com/` still matches the repo's `public/index.html`.
- Bump `VERSION` in `src/10_data.js` and add a `WHATS_NEW` entry (same file) for every release.
- Write file edits with the editing tools or small scripts written to a file; inline heredocs containing JavaScript have
  tripped the session's command safety check before.
