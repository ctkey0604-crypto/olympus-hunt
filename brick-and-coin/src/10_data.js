'use strict';
/* ============================================================================
   DATA — products, buildings, recipes, prices, levels, companies, events, goals.
   Every number here is a v0.01 first guess, tuned so a first session hits
   Level 2 in roughly 15–20 minutes. Change freely.
   ========================================================================== */
const VERSION = 'v0.54';
// v0.53: Trading Cards are switched off for now (the owner: "remove the cards from both games for now"): no buttons, no help page,
// no coin banners. Set it to true to bring them back. Cards, coins and gems stay in Olympus Hunt's card bank, untouched.
const CARDS_OPEN = false;
const SAVE_KEY = 'inspirapixel_bizgame_v001';   // never change: players' saves live under this key
const TUT_DONE = 99;                              // S.tut value once the tutorial is finished or skipped

const PAL = {
  k:'#140d0b', w:'#f0e4cc', W:'#fff6d8', F:'#c9bc9e',
  t:'#c09a63', T:'#a8834f', b:'#8a5a34', B:'#5a3a22', h:'#3a2416',
  y:'#ebc152', Y:'#ffd463', A:'#b8913a',
  o:'#cf6a2f', i:'#e8874a', O:'#86391a',
  r:'#d9493b', z:'#ff8a7a', R:'#7f2618',
  g:'#9bbb55', G:'#5b7832', d:'#2e461b',
  l:'#c8d0da', s:'#8a93a0', S:'#5a6270', x:'#30343c', X:'#4a5060',
  u:'#5b9bd5', U:'#2f5f8f', c:'#cdeeff', C:'#9fd0ff',
  n:'#c47a3a', N:'#7a4422', L:'#e8a868',
  e:'#6e5e4f', E:'#584a3c', j:'#8a7a68', m:'#6b2416', q:'#a8532c',
  a:'#e0c48a', v:'#e6cf98', V:'#c4a66a', f:'#efe6d4',
  p:'#b48cff', P:'#6f4cb0',
};

/* 16x16 icons; a black outline is added automatically around every shape. */
const ICONS = {
wood:`
................
................
................
....ttbbbbbbbb..
...tTTtbbbBbbbb.
...tTtTbbbbbbbb.
...tTTtbBbbbbBb.
....ttBBBBBBBB..
................
..ttbbbbbbbb....
.tTTtbbbBbbbb...
.tTtTbbbbbbbb...
.tTTtbBbbbbBb...
..ttBBBBBBBB....`,
planks:`
................
................
................
...tttttttttttt.
...TTTTbTTTTTTT.
...bbbbbbbbbbbb.
................
..tttttttttttt..
..TTTTTTTTbTTT..
..bbbbbbbbbbbb..
................
.tttttttttttt...
.TTTbTTTTTTTT...
.bbbbbbbbbbbb...`,
chair:`
................
...BB...........
...bt...........
...bt...........
...bt...........
...bt...........
...bt...........
...bttttttttt...
...bbbbbbbbbb...
...BBBBBBBBBB...
...b........b...
...b........b...
...b........b...
...B........B...`,
wheat:`
................
....aa..aa..aa..
...aAaa.aAa.aAa.
...aaAa.aaa.aaA.
...aAaa.aAa.aAa.
....aa..aa..aa..
.....aa.aa.aa...
......aaaaaa....
......hhhhhh....
......aaaaaa....
.....aa.aa.aa...
....aa..aa..aa..
...aa...aa...aa.
...a....aa....a.`,
flour:`
................
................
......hhhh......
.......ff.......
......ffff......
.....ffffff.....
....fffffffF....
...ffffffffFF...
..fffaaaaaffFF..
..ffaAaaAaffFF..
..fffaaaaaffFF..
..fffffffffFFF..
..fffffffffFFF..
...FFFFFFFFFF...`,
bread:`
................
................
................
................
................
.....iiiiii.....
...iiiiiiiiii...
..iiaiiiaiiiai..
.iiiiaiiiaiiiai.
.ioiiiaiiiaiiio.
.oooooooooooooo.
.oooooooooooooo.
..OOOOOOOOOOOO..`,
ore:`
................
................
................
................
................
.....jjjj.......
...jjjeejje.....
..jjeqeeeeeee...
..eemqeeeqeeee..
.eeeeeeeemqeeee.
.eeeqeeeeeeeeEe.
.eEeeeeeqmeeeEe.
.EEeeeeeeeeeEEE.
..EEEEEEEEEEEE..`,
steel:`
................
................
................
................
....llllllll....
....lWllllll....
....ssssssss....
....SSSSSSSS....
................
.llllll..llllll.
.lWllll..lWllll.
.ssssss..ssssss.
.ssssss..ssssss.
.SSSSSS..SSSSSS.`,
tools:`
................
................
...lllllllll....
..Wllllllllls...
..sssssssssS....
...SSSbbSSS.....
......bB........
......bB........
......bB........
......bB........
......bB........
......bB........
......hh........
......hh........`,
charcoal:`
................
................
................
................
................
......XX........
....XXxXX.XX....
...XxxxxXXxXX...
..XxxxxxxXxxxX..
..xxxXxxxxxxxx..
.XxxxxoxxxXxxxX.
.xxxxxxxxxxxxxx.
..xxxxxxxxxxxx..`,
paper:`
................
................
...wwwwwwwwww...
...wFFFFFFFFw...
...wwwwwwwwww...
...wFFFFFFwww...
...wwwwwwwwww...
...wFFFFFFFFw...
...wwwwwwwwww...
...wFFFFwwwww...
...wwwwwwwwww...
...wFFFFFFFww...
...wwwwwwwwww...
...FFFFFFFFFF...`,
iron:`
................
................
................
................
................
.....ssssss.....
....slssssss....
...ssssssssss...
...XXXXXXXXXX...
..XXXXXXXXXXXX..
..XXXXXXXXXXXX..
..xxxxxxxxxxxx..`,
nails:`
................
................
..lll..lll..lll.
...s....s....s..
...s....s....s..
...s....s....s..
...s....s....s..
...s....s....s..
...s....s....s..
...s....s....s..
...S....S....S..`,
pasta:`
................
................
................
................
......rrrr......
....aarRrraa....
...aYaaaaYaaa...
..aaaYaaYaaaYa..
.wwwwwwwwwwwwww.
..wwwwwwwwwwww..
...wwwwwwwwww...
....FFFFFFFF....`,
sofa:`
................
................
................
................
...uuuuuuuuuu...
...ucuuuucuuu...
...uuuuuuuuuu...
.uuuUUUUUUUUuuu.
.uuucccccccccuu.
.uuuuuuuuuuuuuu.
.UUUUUUUUUUUUUU.
..B..........B..`,
books:`
................
................
................
...rrrrrrrrrr...
...ryrrrrrrww...
...RRRRRRRRRR...
................
..uuuuuuuuuu....
..uyuuuuuuww....
..UUUUUUUUUU....
................
....gggggggggg..
....gyggggggww..
....GGGGGGGGGG..`,
lunchbox:`
................
................
................
......SSSS......
.....S....S.....
..uuuuuuuuuuuu..
..ucccccccccuu..
..uuuuuuuuuuuu..
..uuuuuyyuuuuu..
..uuuuuuuuuuuu..
..uuuuuuuuuuuu..
..UUUUUUUUUUUU..`,
canned:`
................
................
................
.....llllll.....
....lWllllll....
....ssssssss....
....rrrrrrrr....
....rwwwwwwr....
....rwaaaawr....
....rwwwwwwr....
....rrrrrrrr....
....ssssssss....
....SSSSSSSS....`,
trophy:`
................
................
...YYYYYYYYYY...
.y.Yyyyyyyyyy.y.
.y.Yyyyyyyyyy.y.
..yYyyyyyyyyAy..
...YyyyyyyyyA...
....YyyyyyyA....
.....yyyyyy.....
......yyyy......
.......yA.......
.......yA.......
.....yyyyyA.....
....bbbbbbbb....
....BBBBBBBB....`,
lock:`
................
................
......ssss......
.....s....s.....
.....s....s.....
.....s....s.....
....yyyyyyyy....
....yYyyyyyy....
....yyyAAyyy....
....yyyAAyyy....
....yyyyyyyy....
....AAAAAAAA....`,
bars:`
................
................
................
..........yyy...
..........yYy...
......ggg.yyy...
......gGg.yyy...
......ggg.yyy...
..uuu.ggg.yyy...
..uUu.ggg.yyy...
..uuu.ggg.yyy...
..uuu.ggg.yyy...
..uuu.ggg.yyy...`,
crate:`
................
................
................
..tttttttttttt..
..tTTTTTTTTTTt..
..tTTTTTTTTTTt..
..tbbbbbbbbbbt..
..tTTTTTTTTTTt..
..tTTTTTTTTTTt..
..tbbbbbbbbbbt..
..tTTTTTTTTTTt..
..tTTTTTTTTTTt..
..BBBBBBBBBBBB..`,
gear:`
................
......ssss......
..ss..ssss..ss..
..sslllllllsSS..
...lllllllllsS..
.sslllllllllsSS.
.sslll....llsSS.
.sslll....llSSS.
.sssll....lsSSS.
.sssss....sSSSS.
.sssssssssSSSSS.
...sssssssSSS...
..SSssssSSSSSS..
..SS..SSSS..SS..
......SSSS......`,
house:`
................
.......oo.......
......oooo......
.....oiiioo.....
....oiiiiioo....
...oooooooooo...
....wwwwwwww....
....wCCwwCCw....
....wwwwwwww....
....wwwBBwww....
....wwwBBwww....
....FFFBBFFF....`,
full:`
................
.wwww......wwww.
.w............w.
.w............w.
.w............w.
................
................
................
................
................
................
.w............w.
.w............w.
.w............w.
.wwww......wwww.`,
turn:`
................
.wwwwww.........
.w....w..www....
.w....w....ww...
.w....w.....w...
.w....w...w.w.w.
.w....w....www..
.w....w.....w...
.w..............
.w..wwwwwwwwwww.
.w..w.........w.
.wwww.........w.
....w.........w.
....w.........w.
....wwwwwwwwwww.`,
sound:`
................
................
................
.......w....w...
......ww.....w..
.....www..w..w..
.wwwwwww...w..w.
.wwwwwww...w..w.
.wwwwwww...w..w.
.wwwwwww...w..w.
.....www..w..w..
......ww.....w..
.......w....w...`,
mute:`
................
................
................
.......w........
......ww........
.....www..r...r.
.wwwwwww...r.r..
.wwwwwww....r...
.wwwwwww...r.r..
.wwwwwww..r...r.
.....www........
......ww........
.......w........`,
robot:`
................
........y.......
........s.......
...llllllllll...
...lssssssssl...
..slsCCssCCsls..
..slsCCssCCsls..
...lssssssssl...
...lsSSSSSSsl...
...lssssssssl...
...SSSSSSSSSS...`,
};
// v0.04 Gold Hill goods
Object.assign(ICONS, {
piano:`
................
..BBBBBBBBBBBB..
..BhhhhhhhhhhB..
..BhyyyyyyyyhB..
..BhhhhhhhhhhB..
..BhhhhhhhhhhB..
..BBBBBBBBBBBB..
.hhhhhhhhhhhhhh.
.hwxwxwwxwxwxwh.
.hwxwxwwxwxwxwh.
.hwwwwwwwwwwwwh.
.hhhhhhhhhhhhhh.
..hb........bh..
..hb........bh..
..hh........hh..`,
hamper:`
................
.....bbbbbb.....
....bb....bb....
...bb.rRuu.bb...
...b..rRuu..b...
..tttttttttttt..
..tTtTtyytTtTt..
..TtTtTyyTtTtT..
..tTtTyYYytTtT..
..TtTtTyyTtTtT..
..tTtTtTtTtTtT..
..TtTtTtTtTtTt..
...TTTTTTTTTT...`,
car:`
................
................
................
....rrrrrrr.....
...rccrrcccr....
..rrccrrcccrr...
.rrrrrrrrrrrrrr.
.yrrrrrrrrrrrrW.
.RRRRRRRRRRRRRR.
..xsx......xsx..
..sSs......sSs..
..xsx......xsx..`,
hammer:`
................
..xxxxxxxxxxx...
..xlllllllllx...
..xllllllllsx...
..xssssssssSx...
..xxxxxtbxxxx...
.......tb.......
.......tb.......
.......tb.......
.......tb.......
.......tb.......
.......tb.......
.......tb.......
.......BB.......`,
});
const PROC_ICONS = {
  coin(x, y) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d <= 6.8) {
      if ((x === 7 || x === 8) && y >= 4 && y <= 11) return x === 8 ? 'A' : 'Y';
      if (d > 5.4) return (x + y) < 15 ? 'Y' : 'A';
      return 'y';
    }
  },
  pxc(x, y) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d <= 6.8) {
      const P = (x === 6 && y >= 4 && y <= 11) || (y === 4 && x >= 6 && x <= 9) || (y === 7 && x >= 6 && x <= 9) || (x === 9 && y >= 4 && y <= 7);
      if (P) return 'W';
      if (d > 5.4) return (x + y) < 15 ? 'p' : 'P';
      return 'p';
    }
  },
  index(x, y) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d <= 6.8) {
      if (d > 5.6) return 'k';
      const a = Math.atan2(y - 7.5, x - 7.5);
      if (a < -1.2) return 'y';
      if (a < 0.6) return 'g';
      if (a < 2.2) return 'u';
      return 'o';
    }
  },
};

/* ---------------------------------------------------------------- products */
// ring: 1 Main Street, 2 Market Row, 3 Industrial Park, 4 Gold Hill. branch decides colour + where it sits on the web.
// rec: inputs per cycle; out: units per cycle; sec: cycle time at building level 1.
const PRODUCTS = {
  wood:     { name:'Wood',      branch:'wood',  ring:1, base:5,   raw:true, rec:{},                       out:1, sec:8,  bld:'Lumber Camp' },
  wheat:    { name:'Wheat',     branch:'food',  ring:1, base:4,   raw:true, rec:{},                       out:1, sec:6,  bld:'Wheat Farm' },
  ore:      { name:'Iron Ore',  branch:'metal', ring:1, base:6,   raw:true, rec:{},                       out:1, sec:9,  bld:'Iron Mine' },
  planks:   { name:'Planks',    branch:'wood',  ring:1, base:22,  rec:{ wood:2 },                         out:1, sec:10, bld:'Sawmill' },
  flour:    { name:'Flour',     branch:'food',  ring:1, base:20,  rec:{ wheat:2 },                        out:1, sec:10, bld:'Windmill' },
  charcoal: { name:'Charcoal',  branch:'wood',  ring:1, base:22,  rec:{ wood:2 },                         out:1, sec:10, bld:'Charcoal Kiln' },
  chair:    { name:'Chair',     branch:'wood',  ring:2, base:120,  rec:{ planks:3 },                       out:1, sec:15, bld:'Chair Workshop' },
  paper:    { name:'Paper',     branch:'wood',  ring:2, base:22,  rec:{ wood:3 },                         out:2, sec:12, bld:'Paper Mill' },
  bread:    { name:'Bread',     branch:'food',  ring:2, base:24,  rec:{ flour:2 },                        out:3, sec:12, bld:'Bakery' },
  pasta:    { name:'Pasta',     branch:'food',  ring:2, base:34,  rec:{ flour:2 },                        out:2, sec:10, bld:'Pasta Kitchen' },
  iron:     { name:'Iron',      branch:'metal', ring:2, base:72,  rec:{ ore:2, charcoal:1 },              out:1, sec:12, bld:'Smelter' },
  nails:    { name:'Nails',     branch:'metal', ring:2, base:21,  rec:{ iron:1 },                         out:5, sec:10, bld:'Nail Works' },   // v0.04: was 17, lost money on bought iron
  sofa:     { name:'Furniture Set', branch:'wood', ring:3, base:1090, rec:{ chair:4, iron:2 },             out:1, sec:20, bld:'Furniture Factory' },
  books:    { name:'Books',     branch:'wood',  ring:3, base:178, rec:{ paper:4 },                        out:1, sec:10, bld:'Printing Press' },
  lunchbox: { name:'Lunch Box', branch:'food',  ring:3, base:178, rec:{ bread:3, paper:1 },               out:1, sec:8,  bld:'Lunch Box Plant' },
  canned:   { name:'Canned Food', branch:'food', ring:3, base:159, rec:{ pasta:3, iron:1 },                out:2, sec:10, bld:'Cannery' },
  steel:    { name:'Steel',     branch:'metal', ring:3, base:325, rec:{ iron:2, charcoal:1 },             out:1, sec:12, bld:'Steel Mill' },
  tools:    { name:'Tools',     branch:'metal', ring:3, base:540, rec:{ steel:1, planks:2 },              out:1, sec:10, bld:'Toolworks' },    // v0.04: was 460, earned less than Steel
  // Gold Hill (v0.04): each needs Level 3 goods from more than one branch
  piano:    { name:'Grand Piano', branch:'wood', ring:4, base:2950, rec:{ sofa:1, steel:2 },               out:1, sec:20, bld:'Piano Workshop' },
  hamper:   { name:'Gift Hamper', branch:'food', ring:4, base:1380, rec:{ canned:2, lunchbox:1, books:1 }, out:1, sec:12, bld:'Hamper House' },
  car:      { name:'Motor Car',  branch:'metal', ring:4, base:2700, rec:{ steel:3, tools:1, chair:2 },     out:1, sec:15, bld:'Motor Works' },
};
const PIDS = Object.keys(PRODUCTS);
for (const id of PIDS) PRODUCTS[id].id = id;

const BRANCH = {
  wood:  { name:'Wood',  color:'#c09a63' },
  food:  { name:'Food',  color:'#ebc152' },
  metal: { name:'Metal', color:'#8a93a0' },
};

// cost to build (level 1), upkeep per building level per minute, research cost
function tierOf(p) { const P = PRODUCTS[p]; return P.raw ? 0 : P.ring; }
const BUILD_COST = [250, 600, 3000, 15000, 60000];
const UPKEEP     = [3, 5, 12, 35, 90];
const RESEARCH   = [400, 800, 4000, 20000, 100000];
const UPGRADE_MULT = [1.0, 1.5, 2.2, 3.2, 4.8, 7.2, 10.8, 16.2, 24.3, 36.5];   // cost of Lv1→2, 2→3, 3→4, 4→5 (× build cost); v0.50: then on to Lv 11, half as dear again each time
const MAX_BLD_LV = 5, MAX_BLD_TOP = 11;   // v0.50, taller buildings: the cap is 5 to Level 4, then one more each level (Level 10: Lv 11): bldMax()
const MAX_ACTIVE_PRODUCTS = 5;

const BLURB = {
  wood:'A cabin, a stump and a sharp axe. Cuts wood all day.',
  wheat:'Golden rows and a red barn. Grows wheat with no inputs.',
  ore:'A tunnel into the hill. Mine carts roll out full of ore.',
  planks:'The big saw turns logs into planks.',
  flour:'Wind turns the sails, the stones grind wheat into flour.',
  charcoal:'Brick kilns slow-burn wood into charcoal for smelting.',
  chair:'Carpenters build chairs from planks.',
  paper:'The water wheel drives the pulper. Wood in, paper out.',
  bread:'Warm ovens bake bread from flour.',
  pasta:'Fresh pasta, dried on racks out front.',
  iron:'A roaring furnace melts ore with charcoal into iron.',
  nails:'A loud press stamps iron into nails by the barrel.',
  sofa:'Big sawtooth-roof factory. Chairs and iron frames become furniture sets.',
  books:'The presses print books from paper. The clock never stops.',
  lunchbox:'A conveyor packs bread with paper wrap into lunch boxes.',
  canned:'Silos and a canning line seal pasta into iron cans.',
  steel:'Twin chimneys. Iron and charcoal become steel.',
  tools:'Anvil out front, steel and planks become tools.',
  piano:'Fine wood from the furniture factory, steel strings, and a tuner who never stops playing.',
  hamper:'Wicker baskets packed with canned treats, a lunch box and a cookbook, tied with a gold ribbon.',
  car:'A showroom on the hill. Steel bodies, tools and leather seats roll out as shiny motor cars.',
};

/* ---------------------------------------------------------------- levels, HQ, warehouse */
const LEVELS = [
  null,
  { n:1, name:'Main Street',     nw:0 },
  { n:2, name:'Market Row',      nw:10000 },
  { n:3, name:'Industrial Park', nw:100000 },
  { n:4, name:'Gold Hill',       nw:1000000 },
];
const MAX_LEVEL = 4;                     // v0.04 adds Gold Hill
const MARKET_SIZE = [0, 1, 1.6, 2.5, 4]; // NPC demand grows with your level
const HQ_CAP  = [10, 18, 28, 40, 56, 78, 110, 160, 200, 235, 282, 329, 376, 423, 470, 517];   // v0.50: + a storey of the whole town (47) per level from 5, for taller buildings   // v0.09: more room for factories (was 6, 12, 20, 30, 45, 65, 95, 140); v0.14: two more upgrades, up to a full town (47 lots x 5 levels)
const HQ_COST = [800, 3000, 9000, 25000, 70000, 200000, 600000, 1000000, 1600000, 4e6, 10e6, 25e6, 60e6, 150e6, 400e6];   // v0.50: the last six open at Levels 5 to 10 (hqTop())
const HQ_BASE_TOP = 9;   // the HQ upgrades open to every company (to 235 slots: a full town of Lv 5 buildings)   // v0.09: cheaper (was 1000, 4000, 12000, 35000, 100000, 300000, 900000)
// v0.16: from 40 slots up, HQ room is bought a slot at a time. Within each upgrade a slot climbs from 0.7 to 1.3 times its
// average price, and they add up to exactly the old price. hqLv stays the number of whole upgrades, so older saves mean what
// they always did; the slots of the next one bought so far are in S.hqPart (see capMax()).
const HQ_SLOTWISE = 3;
const HQ_UNITS = HQ_COST.map((cost, lv) => {   // what you buy in turn within each upgrade: [slots, price]
  const n = HQ_CAP[lv + 1] - HQ_CAP[lv]; if (lv < HQ_SLOTWISE) return [[n, cost]];
  const u = Array.from({ length: n }, (_, i) => [1, Math.round(cost / n * (.7 + .6 * i / (n - 1)) / 10) * 10]);
  u[n - 1][1] += cost - u.reduce((a, x) => a + x[1], 0);
  return u;
});
const TRADE_IN = .75, TEAR_DOWN = .4;   // what a building gives back: towards its replacement (v0.16), or torn down
const WH_CAP  = [200, 400, 800, 1500, 3000, 6000, 12000];
const WH_COST = [600, 2000, 6000, 18000, 50000, 150000];
const START_CASH = 2000;
const STARTUP_BOOST = 1.5;            // production speed until you reach Level 2
const BOOST_FADE = 15 * 60;           // v0.16: seconds of play it then takes to fade out (it used to end at once, cutting income by a third)
const OFFLINE_RATE = 0.25, OFFLINE_MAX = 2 * 3600;   // closed or hidden: a quarter speed for up to 2 hours
const RENT_MAX = 8 * 3600;                            // v0.17: rent keeps coming in full while the game is closed or idle, for up to 8 hours
const IDLE_AFTER = 10 * 60;                           // v0.05: left open with no input for 10 minutes counts as away too
const NPC_MARKUP = 1.3;               // buying from the NPC market by hand costs 30% over the sell price
// v0.15: a factory buying its own inputs pays 15% over (it was 30% too). Hand buying stays at 30%: at 15%, filling storage
// in a slump and selling after it would pay several times better than it does.
const FACTORY_MARKUP = 1.15;
/* v0.09: your own selling. Millbrook's buyers are a big market, so your steady output barely moves a price (a few percent at
   most); dumping a huge pile at once still pushes it down for a couple of minutes (square-root law, like real order books),
   never by more than 40%. Buying works the same way upwards. Before v0.09 a busy factory line could cut its own price in half. */
const OWN_DEPTH = 8;                  // how many hours of one building's output it takes to move a price ~30% (× the level's MARKET_SIZE)
const OWN_MIN = 0.6, OWN_MAX = 1.4;
/* v0.07: the shared market. What every player sells and buys adds up (on the server) and moves a good's price for
   everyone, on top of your own selling (which still hits your own price hardest). Real markets move with the square root
   of how much is dumped: one player barely moves a price, a crowd moves it a lot, and it's capped. See crowdMult(). */
const CROWD_HALF = 300;               // seconds: a burst of selling fades with a 5-minute half-life (the server uses the same)
const CROWD_R0 = 300;                 // everyone together selling the output of 300 building levels non-stop: about −29%
const CROWD_MIN = 0.7, CROWD_MAX = 1.35;   // the most a crowd can move a price: −30% selling, +35% buying
/* v0.08: going public (see 55_pub.js; the server has the same numbers). A company at Level 3 can sell up to 90% of itself (v0.18; it was 49%) in
   new shares: the cash goes into the company, and its owner keeps the rest. Investors value a company at what it's worth plus
   15 minutes of its steady profit, at most 25% more (v0.10: it was an hour, up to 3× its worth, so share prices ran far
   ahead of the company); an IPO is priced 10% under that, and the bank keeps 5%. A public company pays part of its profit (30%, or what its owner sets since v0.18) as
   dividends, split by who owns it, so its outside shareholders get their part. */
const PUB_LEVEL = 3;
// v0.30, more like real life: at most 49% (you always own more than half, as most founders do: v0.18-v0.29 allowed 90%, which
// raised about 6x a company's worth in cash), investors set the price (10% under what it's worth), and the money comes at once.
// One player can own at most 25% of another player's company, and players can offer to buy a whole public company.
const PUB_SHARES = 100000, PUB_MAX = 0.49, PUB_PREMIUM = 15, PUB_PREM_CAP = 0.25;
const STAKE_MAX = 0.10;                                  // the most of a company one player can hold (v0.30: 25%; v0.33: 10%)
const PLAYERS_MAX = 0.20;                                // v0.33: the most of a company all players together can hold
// v0.33: players buy NEW shares from the company (the money goes to it), only while the owner keeps 51%. Bigger stakes from before stay.
const OFFER_PREM = [0.1, 1], OFFER_FOR = 24 * 3600e3;    // an offer for a whole company: 10% to 100% over its market value, open for a day
const PROF_AVG = 600;   // seconds: "steady profit" is profit averaged over about 10 minutes (it values companies)
// v0.11: investors weigh the profit trend too: steady profit against its average over the last hour. A company whose profit
// is climbing is worth up to 1.5× its 15 minutes of profit, one whose profit is sliding as little as half of it.
const PROF_LONG = 3600, GROWTH_MIN = 0.5, GROWTH_MAX = 1.5;
// v0.11: Millbrook's investors lean against a stretched share price: players' buying and selling pressure fades up to 4×
// faster (a 7½-minute half-life instead of 30) the further it has pushed the price from its fair value.
const PUB_REVERT = 3;
/* v0.11: smarter automation.
   - An Auto product whose price is well below normal (a slump, or players dumping it) waits in storage for a better price
     instead of being sold cheap, while storage is under 75% full; it sells again, a little at a time, once the price is back.
   - A factory that buys its inputs waits out a price spike (an input 15%+ over its usual price) if buying it would lose
     money, and stocks up (3 cycles' worth) when an input is 10%+ under its usual price and there's room. */
const HOLD_BELOW = 0.9, HOLD_UNTIL = 0.96, HOLD_ROOM = 0.75;
const BUY_WAIT = 1.15, BUY_CHEAP = 0.9, BUY_STOCK = 3;
const PUB_HALF = 1800, PUB_DEPTH = 0.05, PUB_MOVE = [0.6, 1.6];   // players' trading moves a share price (fades over 30 min), within ×0.6..×1.6
const IPO_DISCOUNT = 0.9, IPO_FEE = 0.05, ISSUE_FEE = 0.05, BUYBACK_FEE = 0.005;
const PUB_DIV = 0.3;
// v0.18, freer going public (the server has the same numbers): the owner picks how much to sell, the price (against what investors
// think a share is worth), the ticker and the dividend, and can offer to buy shares back from the players who hold them.
const PUB_STEPS = [0.1, 0.25, 0.4, 0.49];   // quick picks for how much an IPO sells (v0.30: up to 49%)
const PUB_MIN = 0.05, IPO_PRICE = [0.8, 1.25], DIV_MAX = 0.8, DIV_WAIT = 3600e3, DIV_HALF = 12 * 3600e3, ISSUE_WAIT = 3600e3;
const TENDER = [1, 1.25], TENDER_MAX = 0.1;

/* ---------------------------------------------------------------- town layout (native px) */
const MAP_W = 480, MAP_H = 270, LOT = 40;
const HILL_EXTRA = 122;   // v0.04: the world reaches further south to fit Gold Hill
const TX = 200, TY = 120, WORLD_W = MAP_W + 2 * TX, WORLD_H = MAP_H + 2 * TY + HILL_EXTRA;   // countryside around the town so the map can fill any screen
const BLOCK_X = [20, 176, 332];
const ROW_Y = [26, 92, 160, 226];   // 26 px between rows so upgraded buildings can grow upward
const ZONE_LEVEL = [2, 1, 3, 4];      // left block = Market Row, middle = Main Street, right = Industrial Park, south = Gold Hill
const ZONE_NAME = ['Market Row', 'Main Street', 'Industrial Park', 'Gold Hill'];
const LOTS = 48;                      // 12 per zone, in the order above
const HQ_LOT = 12 + 3 + 1;            // middle block, row 1, col 1
// Gold Hill: a plateau south of town, two rows of three pairs of lots that sit between the roads
const GH_X = [64, 108, 198, 242, 332, 376], GH_Y = [322, 388];
const HILL = { x: -12, y: 276, w: 504, h: 164 }, HILL_ROAD = { y: 286, h: 12 };
function lotXY(i) {
  const b = Math.floor(i / 12), k = i % 12;
  if (b === 3) return { x: GH_X[k % 6], y: GH_Y[Math.floor(k / 6)], block: b };
  const row = Math.floor(k / 3), col = k % 3; return { x: BLOCK_X[b] + col * 44, y: ROW_Y[row], block: b };
}
// fenced boxes around a zone's lots, the spots for its "opens at" labels, and its middle (town px)
function zoneBoxes(b) {
  if (b === 3) return [0, 2, 4].map(c => [GH_X[c] - 3, GH_Y[0] - 3, GH_X[c + 1] + LOT + 2, GH_Y[1] + LOT + 2]);
  return [[ROW_Y[0], ROW_Y[1]], [ROW_Y[2], ROW_Y[3]]].map(([a, z]) => [BLOCK_X[b] - 3, a - 3, BLOCK_X[b] + 3 * 44 - 4 + 2, z + LOT + 2]);
}
function zoneLabelSpots(b) { return b === 3 ? [[240, (GH_Y[0] + GH_Y[1] + LOT) / 2]] : [[BLOCK_X[b] + 64, (ROW_Y[0] + ROW_Y[1] + LOT) / 2], [BLOCK_X[b] + 64, (ROW_Y[2] + ROW_Y[3] + LOT) / 2]]; }
function zoneCenter(b) { return b === 3 ? [240, 372] : [BLOCK_X[b] + 64, 146]; }
const ROAD_H = { y: 138, h: 16 };
const ROAD_V = [{ x: 154, w: 16 }, { x: 310, w: 16 }];

/* ---------------------------------------------------------------- real estate
   Homes and offices on plots west and east of town. Buy one, collect rent every second,
   renovate it (up to level 3), sell when the housing market is up. yld = rent per minute
   as a share of the base price (0.0028 = about 17% an hour; v0.17: four times what it was, when a home took 16 to 24 hours
   to pay for itself and a factory under half an hour). */
const PROPS = {
  cottage:   { name:'Cottage',       price:5000,   yld:0.0028,  lvl:1, about:'A small family home with a garden out front.' },
  townhouse: { name:'Townhouses',    price:18000,  yld:0.003, lvl:1, about:'Two narrow homes sharing a wall. Two sets of renters.' },
  apartment: { name:'Apartments',    price:70000,  yld:0.0032,  lvl:2, about:'Three floors of renters and a laundry room that never works.' },
  office:    { name:'Corner Office', price:240000, yld:0.0036,  lvl:3, about:'Glass-front offices rented to small companies.' },
  mansion:   { name:'Mansion',       price:900000, yld:0.004,   lvl:3, about:'The fanciest address in Millbrook. Columns, gardens, a fountain.' },
  villa:     { name:'Hilltop Villa', price:3000000, yld:0.0044, lvl:4, about:'A white villa on Gold Hill with a pool and a view over all of Millbrook.' },
};
const PROP_BUY_FEE = 0.03, PROP_SELL_FEE = 0.05, PROP_MAX_RENO = 3;
const RENO_COST = 0.25, RENO_VALUE = 0.2, RENO_RENT = 0.5;   // each renovation: costs 25% of the base price, +20% value, +50% rent
const PLOT = 36;
const PLOTS = [
  { x:-184, y:98, t:'cottage' }, { x:-144, y:98, t:'cottage' }, { x:-104, y:98, t:'townhouse' }, { x:-64, y:98, t:'townhouse' },
  { x:-184, y:158, t:'cottage' }, { x:-144, y:158, t:'townhouse' }, { x:-104, y:158, t:'apartment' }, { x:-64, y:158, t:'apartment' },
  { x:492, y:98, t:'apartment' }, { x:532, y:98, t:'office' }, { x:572, y:98, t:'office' }, { x:612, y:98, t:'mansion' },
  { x:492, y:158, t:'townhouse' }, { x:532, y:158, t:'apartment' }, { x:572, y:158, t:'office' }, { x:612, y:158, t:'mansion' },
  { x:4, y:356, t:'villa' }, { x:440, y:356, t:'villa' },   // v0.04: on Gold Hill (add new plots at the end: saves match them by position)
];
const PLOT_SIDE = k => PLOTS[k].y > HILL.y ? 'Gold Hill' : PLOTS[k].x < 0 ? 'West side' : 'East side';
const PLOT_WHERE = k => PLOTS[k].y > HILL.y ? 'on Gold Hill' : PLOTS[k].x < 0 ? 'on the west side of town' : 'on the east side of town';

/* ---------------------------------------------------------------- stock market */
// vol = company-specific volatility per hour; jump = chance per second of a sudden move; yld = dividend per minute (fraction of price)
// v0.33: real dividends (they paid 1-2.4% an hour, against 20-40% for players' companies): the index fund 4% an hour, low risk 5%,
// medium 7%; the growth stock and PixCoin none. Each company pays out ASSET_PAYOUT of its profit, so its profit is shown as
// dividends ÷ that. Prices are untouched (they come from the shared world).
const ASSET_PAYOUT = 0.4;
// v0.42: what each asset climbs by on average (log, per day) under the random-walk market (35_world.js, marketAt): the riskier
// the asset, the more it pays for the swings. Real markets pay you for holding risk; Millbrook's do now too.
const ASSET_MU = { Low: .0025, Medium: .0035, High: .01, Extreme: .012 };
const ASSETS = [
  { t:'MB10', name:'Millbrook 10 Index', owner:null, kind:'Index fund', risk:'Low', icon:'index', p0:100, yld:0.04 / 60, index:true,
    about:'Holds every listed company, weighted by size. Moves with the whole market: slow, steady, usually up over time.' },
  { t:'TSW',  name:'Titan Steel Works', owner:'SteelQueen', kind:'Stock', risk:'Medium', icon:'steel', sector:'metal', p0:64, shares:3.0e6, beta:1.2, gamma:.8, vol:.025, jump:1/9000, jsize:.035, yld:.07 / 60 },
  { t:'FORG', name:'Forgeline Tools', owner:'TycoonTom', kind:'Stock', risk:'Medium', icon:'tools', sector:'metal', p0:88, shares:1.5e6, beta:1.3, gamma:.8, vol:.03, jump:1/8000, jsize:.04, yld:.07 / 60 },
  { t:'CRMB', name:'Crumb & Co.', owner:'BreadBaron', kind:'Stock', risk:'Low', icon:'bread', sector:'food', p0:38, shares:2.5e6, beta:.6, gamma:.7, vol:.015, jump:1/12000, jsize:.03, yld:.05 / 60 },
  { t:'RDLN', name:'Redline Paper', owner:'PaperPam', kind:'Stock', risk:'Medium', icon:'paper', sector:'wood', p0:27, shares:3.0e6, beta:.9, gamma:.7, vol:.028, jump:1/9000, jsize:.035, yld:.07 / 60 },
  { t:'SITW', name:'Sitwell Furniture', owner:'ChairMan', kind:'Stock', risk:'Medium', icon:'sofa', sector:'wood', p0:52, shares:2.0e6, beta:1.0, gamma:.8, vol:.022, jump:1/10000, jsize:.035, yld:.07 / 60 },
  { t:'GLDN', name:'Golden Grain Co.', owner:'GrainGary', kind:'Stock', risk:'Low', icon:'wheat', sector:'food', p0:45, shares:2.0e6, beta:.7, gamma:.8, vol:.018, jump:1/12000, jsize:.03, yld:.05 / 60 },
  { t:'NOVA', name:'Nova Robotics', owner:'RoboRita', kind:'Growth stock', risk:'High', icon:'robot', sector:'tech', p0:140, shares:2.0e6, beta:1.8, gamma:1, vol:.07, jump:1/2400, jsize:.06, yld:0 },
  { t:'PXC',  name:'PixCoin', owner:null, kind:'Crypto', risk:'Extreme', icon:'pxc', p0:8400, crypto:true, yld:0,
    about:'A cryptocurrency. No company and no dividends behind it, just what people will pay. It tends to climb over weeks, but with huge swings both ways, sudden crashes and hype runs.' },
];
const FEE = { stock:0.005, crypto:0.01 };

// other players on the leaderboard. link = the asset whose price moves their fortune.
const RIVALS = [
  { name:'SteelQueen', nw:2.4e6,  g:.0008, link:'TSW',  k:.7 },
  { name:'TycoonTom',  nw:1.6e6,  g:.0010, link:'FORG', k:.7 },
  { name:'BreadBaron', nw:9.0e5,  g:.0012, link:'CRMB', k:.6 },
  { name:'PaperPam',   nw:5.2e5,  g:.0015, link:'RDLN', k:.6 },
  { name:'ChairMan',   nw:3.1e5,  g:.0018, link:'SITW', k:.6 },
  { name:'GrainGary',  nw:1.8e5,  g:.0022, link:'GLDN', k:.6 },
  { name:'RoboRita',   nw:9.5e4,  g:.0025, link:'NOVA', k:.8 },
  { name:'MoonMike',   nw:6.0e4,  g:0,     link:'PXC',  k:.95 },
  { name:'PlankPete',  nw:4.2e4,  g:.0030 },
  { name:'OreOscar',   nw:1.8e4,  g:.0035 },
  { name:'NewbieNed',  nw:6.0e3,  g:.0045 },
  { name:'CopperKid',  nw:3.0e3,  g:.0050 },
];
const RIVAL_CO = { SteelQueen:'Titan Steel Works', TycoonTom:'Forgeline Tools', BreadBaron:'Crumb & Co.', PaperPam:'Redline Paper',
  ChairMan:'Sitwell Furniture', GrainGary:'Golden Grain Co.', RoboRita:'Nova Robotics', MoonMike:'PixCoin trader',
  PlankPete:'Pete’s Planks', OreOscar:'Oscar Mining', NewbieNed:'Ned’s Bread', CopperKid:'Kid Copper Co.' };

/* simulated companies (v0.07, see simOf() in 35_world.js): made-up tycoons that open, grow and close like real players */
const SIM_FIRST = ['Ada', 'Bea', 'Cal', 'Dot', 'Eli', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jo', 'Kit', 'Lou', 'Max', 'Nell', 'Otto', 'Pip', 'Quin', 'Rae',
  'Sal', 'Tess', 'Uma', 'Vic', 'Wes', 'Zoe', 'Bram', 'Cleo', 'Finn', 'Mae', 'Ned', 'Rosa'];
const SIM_TAG = ['Builds', 'Trades', 'Makes', 'Deals', 'Biz', 'Coin', 'Gold', 'Boss', 'Works', 'Tycoon', 'Rich', 'Inc'];
const SIM_SUR = ['Ashford', 'Bramble', 'Copperfield', 'Dunmore', 'Elmwood', 'Fairley', 'Granger', 'Hollis', 'Ironside', 'Juniper', 'Kettle', 'Larkin',
  'Merriweather', 'Northgate', 'Oakley', 'Pennywhistle', 'Quarry', 'Redfern', 'Stonebridge', 'Thistle', 'Underhill', 'Vane', 'Whitlock', 'Yardley'];
const SIM_KIND = { wood: ['Timber', 'Mills', 'Woodworks', 'Lumber Co.'], wheat: ['Bakery', 'Grain Co.', 'Foods', 'Farms'], ore: ['Mining', 'Ironworks', 'Metals', 'Forge'] };

/* ---------------------------------------------------------------- goals */
// v0.31: each goal has an id, and they come in the order the game opens things: orders at Level 2, a second company, supply
// lines and specialities at Level 3, landmarks at Gold Hill. Until v0.30 those were at the end (saves kept goals by position),
// so the two hours of Level 3 had one goal. A save keeps the ids done (S.gdone; S.goal is how many). A goal marked side (a
// feature to try) never holds up the ones after it, and one left undone for 20 minutes steps aside for the next (S.gskip).
// lv: a level goal, shown with how far the company has got, in the money levels count (levelValue()).
const GOALS = [
  { id:'first', text:'Build your first producer. Click an empty lot in the middle of town.', reward:150, done:s => countBuildings(s) >= 1 },
  { id:'sales', text:'Make $150 from sales. Your goods sell automatically.', reward:150, done:s => s.stats.sales >= 150 },
  { id:'three', text:'Own 3 buildings.', reward:300, done:s => countBuildings(s) >= 3 },
  { id:'unlock', text:'Unlock a new product in Production (P).', reward:300, done:s => Object.keys(s.unlocked).length >= 2 },
  { id:'factory', text:'Build a factory that turns materials into a product.', reward:500, done:s => s.lots.some(l => l && l.b !== 'hq' && !PRODUCTS[l.b].raw) },
  { id:'hq', text:'Upgrade your HQ so it can run more factories.', reward:500, done:s => s.hqLv >= 1 },
  { id:'lv2', lv:2, text:'Grow your company to $10,000 to open Market Row.', reward:1000, done:s => s.level >= 2 },
  { id:'stock', side:1, text:'Buy into a stock, the index fund or PixCoin (S).', reward:500, done:s => Object.values(s.hold).some(h => h.q > 0) },
  { id:'lv2prod', text:'Build a Level 2 product.', reward:2000, done:s => s.lots.some(l => l && l.b !== 'hq' && PRODUCTS[l.b].ring === 2) },
  { id:'home', side:1, text:'Buy a property: homes are for sale west and east of town (Invest → Real estate).', reward:1000, done:s => (s.props || []).some(p => p.own) },
  { id:'order1', side:1, text:'Take an order and fill it (O): shops pay well over the market price.', reward:3000, done:() => !!mainCo().orders && mainCo().orders.done >= 1 },
  { id:'upg3', text:'Upgrade any building to level 3.', reward:2000, done:s => s.lots.some(l => l && l.b !== 'hq' && l.lv >= 3) },
  { id:'lv3', lv:3, text:'Grow your company to $100,000 to open Industrial Park.', reward:5000, done:s => s.level >= 3 },
  { id:'lv3prod', text:'Build a Level 3 product.', reward:10000, done:s => s.lots.some(l => l && l.b !== 'hq' && PRODUCTS[l.b].ring === 3) },
  { id:'spec', side:1, text:'Pick a speciality for your company: tap ▾ at the top left, then Your companies. The first is free.', reward:5000, done:() => allCos().some(c => c.spec) },
  { id:'cos2', side:1, text:'Found a second company (tap ▾ at the top left, then New company), or buy one in Invest → For sale.', reward:25000, done:() => allCos().length >= 2 },
  { id:'ord3', side:1, text:'Deliver 3 orders (O).', reward:25000, done:() => !!mainCo().orders && mainCo().orders.done >= 3 },
  { id:'line', side:1, text:'Run a supply line between two of your companies (Your companies).', reward:30000, done:() => lines().length >= 1 },
  { id:'half', nw:4e5, text:'Grow your company to $400,000: on the way to Gold Hill.', reward:15000, done:s => s.level >= 4 || levelValue() >= 4e5 },
  { id:'gold', lv:4, text:'Grow your company to $1,000,000 to open Gold Hill, south of town.', reward:25000, done:s => s.level >= 4 },
  { id:'lv4prod', text:'Build a Gold Hill product (Level 4).', reward:100000, done:s => s.lots.some(l => l && l.b !== 'hq' && PRODUCTS[l.b].ring === 4) },
  { id:'lm1', side:1, text:'Finish a stage of a landmark: tap the Clock Tower north of town.', reward:500000, done:() => lmStages() >= 1 },
  { id:'top5', side:1, text:'Climb into the top 5 richest players.', reward:20000, done:s => playerRank(s) <= 5 },
  { id:'richest', side:1, text:'Become the richest player in Millbrook.', reward:50000, done:s => playerRank(s) === 1 },
  { id:'lv5', lv:5, text:'Grow your company to $5,000,000 to reach the Harbour (Level 5).', reward:250000, done:() => topLevel() >= 5 },
  { id:'lv6', lv:6, text:'Reach the Railway (Level 6, $25M).', reward:1000000, done:() => topLevel() >= 6 },
  { id:'lv7', lv:7, text:'Reach Bank Street (Level 7, $100M).', reward:5000000, done:() => topLevel() >= 7 },
  { id:'lmall', side:1, text:'Finish a whole landmark.', reward:10000000, done:() => lmDone() >= 1 },
  { id:'lv8', lv:8, text:'Reach the Research Lab (Level 8, $500M).', reward:25000000, done:() => topLevel() >= 8 },
  { id:'lv9', lv:9, text:'Reach the Grand Exchange (Level 9, $2.5B).', reward:100000000, done:() => topLevel() >= 9 },
  { id:'lv10', lv:10, text:'Become the Tycoon of Millbrook (Level 10, $10B).', reward:250000000, done:() => topLevel() >= 10 },
];
// the goals in their v0.04 to v0.30 order: a save from before v0.31 had done the first S.goal of these
const GOAL_OLD_IDS = ['first', 'sales', 'three', 'unlock', 'factory', 'hq', 'lv2', 'stock', 'lv2prod', 'home', 'upg3', 'lv3', 'lv3prod', 'gold',
  'lv4prod', 'top5', 'richest', 'cos2', 'ord3', 'line', 'lv5', 'lm1', 'lv6', 'lv7', 'lmall', 'lv8', 'lv9', 'lv10'];
const GOAL_STEP_ASIDE = 20 * 60;   // seconds a side goal stays up, undone, before the next one takes its place

/* ---------------------------------------------------------------- news events */
const EV_UP = ['{P} craze sweeps Millbrook', 'Big city order for {P}', 'Shortage of {P}: buyers pay more', '{P} sells out at the market'];
const EV_DOWN = ['Cheap {P} imports flood the market', 'Too much {P} around: prices slide', '{P} falls out of fashion'];
const EV_SECTOR = {
  wood:  ['Building boom: wood goods in demand', ['wood', 'planks', 'chair', 'sofa', 'paper', 'books', 'piano']],
  food:  ['Food festival: everything edible sells higher', ['wheat', 'flour', 'bread', 'pasta', 'lunchbox', 'canned', 'hamper']],
  metal: ['Railroad expansion: metal prices climb', ['ore', 'iron', 'nails', 'steel', 'tools', 'charcoal', 'car']],
};
const EV_STOCK_UP = ['{C} beats profit expectations', '{C} lands a huge contract', 'Investors pile into {C}'];
const EV_STOCK_DOWN = ['{C} misses profit expectations', '{C} CEO under fire', 'Factory fire hits {C}'];

/* ---------------------------------------------------------------- what's new
   The patch notes on the starting menu, newest first. Add an entry at the top with every release (its v must match
   VERSION): the What's New button shows a NEW badge until the player has read the latest one. */
const WHATS_NEW = [
  { v: 'v0.54', date: '2026-12-23', k: 'new imp new imp imp imp fix fix fix fix fix', title: 'Sideways again, and a better upright view', items: [
    '<b>Phones play sideways again,</b> whatever your phone’s rotation is set to. Hold it sideways and play, even with auto-rotate off or an iPhone’s orientation lock on. On Android, starting to play goes full screen too. Turn your phone at any time and you carry on where you were, with the same window open.',
    '<b>Rather hold it upright?</b> Tap the turn button (at the top of the screen, on the main menu, or in Settings), and tap it again to go back. The upright view has been redone: the top bar is shorter, so you see more of your town, and nothing on it is cut off.',
    '<b>Zoom the map with two fingers.</b> A second finger used to make it jump.',
    '<b>Production sideways.</b> The whole chart is on the screen, with the product you tap beside it. Held upright, tapping a product brings its details up; they used to open out of sight.',
    '<b>Windows and panels on a phone.</b> The opening words fold down to a line or two (tap More for the rest), the Market fits every phone, and a building’s panel has its name beside Close. Swipe the panel’s bar to put it away.',
    '<b>Upgrade and Buy are at the top of a building’s panel</b> on a phone. You had to scroll past a screenful of numbers to reach them.',
    '<b>Things that sat on top of each other.</b> Your companies’ names covered your goal, the tutorial’s card covered the building it pointed at, banners covered a panel’s Close button, and the news ran over its last lines.',
    '<b>Phones with a short screen.</b> The HQ button hid behind some browsers’ bars, Open for business was under the market prices, and opening the keyboard could rearrange the whole game.',
    '<b>The HQ button shows your HQ.</b> It used to open the panel and leave the map wherever it was.',
    '<b>Clicks that missed.</b> On a laptop the town could shift as you clicked it, so nothing happened, most often just after starting.',
    '<b>Sections stay open.</b> Ones you fold out, like Add a line by hand or How going public works, used to snap shut while you were in them.'] },
  { v: 'v0.53', date: '2026-12-21', k: 'new imp imp imp imp fix fix fix fix note', title: 'A big tidy-up', items: [
    '<b>Production on an upright phone.</b> It’s a chart now, from raw goods at the top to Gold Hill at the bottom, with every product on the screen. The old web ran off both sides.',
    '<b>Upright phones, all over.</b> Every Invest tab fits (Your companies was cut off), the Menu’s sections are a neat grid, starting a company fits on one screen, you can read your company’s name, and every amount in Market and Stocks is on one line.',
    '<b>Banners keep out of the way.</b> They show below the tutorial’s card, and at the bottom of the screen while a window is open. The same message twice shows once.',
    '<b>Sideways phones.</b> In Invest, the list and the one you picked are side by side. Tapping one used to leave its chart and its Buy buttons far down the page.',
    '<b>Laptops.</b> The top bar fits on one line, so you see more of your town, and orders sit side by side.',
    '<b>Buildings look right in menus.</b> Their pictures have been squashed to half their height since v0.50.',
    '<b>Windows open at the top.</b> They used to open wherever you’d scrolled the last one.',
    '<b>Covered up.</b> The area buttons hid Tear down on an upright phone, and the top of this page was cut off.',
    '<b>No more dead ends.</b> Out of money with nothing built and nothing to sell? The town council pays for a first building, so you never have to start over.',
    '<b>Trading Cards are taking a break</b> while they get more work. Your cards, coins and gems are kept, and any power-up you’ve already bought still arrives.'] },
  { v: 'v0.52', date: '2026-12-12', k: 'new new new note new new', title: 'Trading Cards', items: [
    '<b>Trading Cards.</b> A new button on the main menu (and Menu → Trading Cards) opens packs of five pixel-art cards. Collect all 60 of <b>Series I · Millbrook</b>: goods, buildings, the rival tycoons, Millbrook’s places and the landmarks, with Tycoon Tower as the rarest of all.',
    '<b>Coins for packs.</b> A pack costs 100 coins. You earn them by playing: reaching new levels, your first producer and factory, delivering orders, going public, finishing landmarks and more, plus three bounties a day and one a week. Your first visit brings 300 coins.',
    '<b>Coins pop up as you earn them,</b> and the Library keeps every card you’ve found, with the odds for each pack.',
    '<b>One collection for both games.</b> Your cards and coins belong to your Inspirapixel account, and Olympus Hunt has its own series of monsters and gods to open here too. Log in to earn coins.',
    '<b>Power-ups.</b> Sell spare cards for gems in the Trading Cards Shop, then spend them on power-ups: <b>Rush</b> (your buildings run twice as fast for 10 minutes of play), <b>New orders</b> (the board fills now), <b>Overtime</b> (earn for up to 4 hours while the game is closed, instead of 2) and once a week <b>Golden Hour</b> (twice as fast for an hour of play). They only speed up your own company: never cash, shares or the market. Gems also forge cards you’re missing.',
    '<b>Trades.</b> Swap spare cards with other players, card for card. A trade has to be close to fair, and one of every card always stays in your Library.'] },
  { v: 'v0.51', date: '2026-12-12', k: 'new bal', title: 'A Director in every company', items: [
    '<b>Directors everywhere.</b> You can hire a ★★★ Director in each of your companies now (it was one at a time). Your Directors from before stay as they are.',
    '<b>Directors are in demand.</b> Each one asks for more of its company’s profit than the last: 20% for your first, then 25%, 30%, 35%. A Director keeps the salary it was hired at, so hiring another never changes what the others take. Directors pay most in companies that are still growing; in one that’s fully built, a ★★ Manager (85% speed for 10%) often pays better than a third or fourth Director.'] },
  { v: 'v0.50', date: '2026-12-11', k: 'new new imp new imp imp', title: 'Community, companies for sale and taller buildings', items: [
    '<b>Community.</b> A new Community page (main menu, or Menu → Community) with a <b>Discussion</b> board for questions, tips and news, and <b>Community voting</b>: suggest ideas for the game, vote for the ones you want most, and talk them over. Log in to post.',
    '<b>Buy Millbrook’s other companies.</b> Invest → <b>For sale</b> lists the companies run by people who aren’t players, with what each makes, its buildings, cash and profit. Buy one and it becomes one of your companies, just as you saw it. Their owners know what their company is worth and haggle a little, but offer far too little and they won’t talk to you for half an hour. Each one can be bought once: first come, first served.',
    '<b>More companies in town, and real ones.</b> A new one opens about every 4 hours (every 6 before), runs for up to three weeks and can grow bigger. Each has its own buildings, goods and cash now, laid out the way a sensible owner would to make the most money.',
    '<b>Taller buildings.</b> From Level 5 your buildings can grow one level higher for each level (up to Lv 11 at Level 10), and your HQ can add a storey of room to match. From Lv 6 they’re towers, with turrets from Lv 8 and a gold spire from Lv 10.',
    '<b>A cleaner What’s New</b> (this page): updates grouped by month, newest first, with a label on each change. It’s in the in-game Menu too.',
    '<b>A tidier main menu:</b> How to Play, Community, What’s New and Settings sit together under Continue.'] },
  { v: 'v0.49', date: '2026-12-03', k: 'fix fix', title: 'Steadier buttons; old listings closed', items: [
    '<b>Buttons don’t slip away.</b> The screen no longer redraws under a button while you’re pressing it, so a tap or click always lands (Sell all on a Chromebook could miss, or hit the row below). In the Market’s <b>Your goods</b>, a good you had stays listed while the Market is open, so the rows don’t jump when one runs out.',
    '<b>Old listings closed.</b> When you start a new company over a public one, its listing used to stay on the stock market under your name. Now it closes on its own (about 10 minutes after your game stops having it): its shareholders are bought out at its price, as with Start over.'] },
  { v: 'v0.48', date: '2026-12-03', k: 'new imp', title: 'Earlier saves: get back a company that was replaced', items: [
    '<b>Earlier saves</b> (main menu): when your save is replaced (a new company, picking the other of two companies, Start over, a save code, or a copy from another device kept over it), the one it replaced is kept. Tap it to play it again, and what you had is kept in its place.',
    'Logged in, the server keeps the last 10 for your account, so they’re there on any device; this browser keeps its last 5 too. A company you sell to another player can’t be got back this way.'] },
  { v: 'v0.47', date: '2026-12-02', k: 'new new', title: 'Buy goods for landmarks; supply lines between any of your companies', items: [
    '<b>Landmarks take bought goods.</b> Goods you buy at the Market now count, as well as what your buildings make. Bought ones go in first, so what you made stays for orders.',
    '<b>Supply lines between any two of your companies.</b> A line between companies with different owners (two public companies, or one and a company it doesn’t own) used to be paused. Now it runs: the company receiving pays the market price for what arrives, so neither one’s shareholders lose. Lines between companies with the same owners stay free.'] },
  { v: 'v0.46', date: '2026-12-02', k: 'new note', title: 'Loans between your companies', items: [
    '<b>Lend between companies</b> (Your companies, under Move money): a public company’s money is partly its shareholders’, so it can’t simply be moved to another company. Now one of your companies can <b>lend</b> to another: the money arrives at once, and the borrower pays 1% an hour interest until it pays it back (Pay back half or all, any time).',
    'A loan changes no net worth and no level: it counts in both companies’ values, owed to one and by the other, so neither company’s shareholders lose. A company can borrow up to 4 times what it’s worth, and one with loans can’t be sold or closed until they’re settled.'] },
  { v: 'v0.45', date: '2026-12-02', k: 'imp imp imp', title: 'A clearer landmark panel', items: [
    '<b>Landmarks, at a glance:</b> each stage is a checklist. Cash and every good have a bar and a status: <b>✓ in</b>, <b>ready</b> (how many go in on your next tap), <b>make more</b>, or how many bought ones <b>don’t count</b>.',
    'The button says exactly what a tap puts in (“Put in 120 Gift Hamper and $5.00M”), or “Nothing to put in yet”, and tapping it then says why.',
    '<b>Store goods for it</b> is an On/Off switch (it was the “Keep goods for it” tick box), with a line saying what it does. The rules are under <b>What counts</b>.'] },
  { v: 'v0.44', date: '2026-12-02', k: 'fix fix', title: 'Landmarks finish', items: [
    '<b>Fixed: a landmark stage that could never finish.</b> A public company pays at most its fair share of a stage, and a company that’s all yours pays the rest. With every company public, nobody could pay the rest, so a stage stayed a little short for good, with every tap saying “Nothing to put in yet”. Now, when none of your companies is all yours, your public companies pay all of it.',
    'A stage that has everything in finishes as soon as you tap <b>Put in what you have</b>, and the cash line says how much is still to go (it could show “$30.00M of $30.00M” while a few thousand dollars were missing).'] },
  { v: 'v0.43', date: '2026-12-02', k: 'imp note', title: 'Landmarks say what’s missing', items: [
    '<b>Landmarks explain themselves.</b> A landmark takes only goods your own buildings made. Goods bought at the Market, or bought by factories short of their inputs, sit in the same storage, so a player could see 1,500 Canned Food and be told only “Nothing to put in yet”. Now each good on a landmark says how many are yours and how many bought ones don’t count, and the message says exactly what’s missing.',
    'Turn on <b>Store goods for it</b> on a landmark and your buildings store what they make for it instead of selling it.'] },
  { v: 'v0.42', date: '2026-12-02', k: 'bal bal bal new note', title: 'A more realistic stock market', items: [
    '<b>Prices move like real ones now.</b> Millbrook’s stocks and PixCoin used to bounce around a fixed level, so a rise was usually given back and holding didn’t pay (PixCoin lost 16% in November). Now they take a random walk with an <b>upward drift</b>: the riskier the asset, the more it climbs on average, and the bigger its swings. A rise is as likely to keep going as to fall back.',
    '<b>News sticks.</b> A headline still moves a price at once, and a little of that is a first rush that fades within the hour, but most of it stays for days instead of fading right back.',
    '<b>Calmer, clearer swings:</b> the index moves about 1% an hour, ordinary stocks a little more, Nova about 2% and PixCoin about 3%. Nervous spells still come and go.',
    '<b>A 1-day chart</b> (1d) shows the trend, and the Trade card says what the fee means: you start that much down.',
    'Nothing jumped: every price carried on from where it was when the change came in (2 December, 14:00 UTC). Buying or selling Millbrook’s stocks never moves their price; it’s the same for everyone.'] },
  { v: 'v0.41', date: '2026-12-02', k: 'new fix new', title: 'Managers do what you say, money from public companies', items: [
    '<b>Tell a manager what it may do</b> (Your companies → a company → Manager → What it may do): build only what the company makes now, anything researched, or research new products too; upgrade or not; add HQ room or not; buy property or not; keep 10%, 25% or 50% of the town’s value in cash.',
    '<b>Managers no longer replace your buildings</b> unless you say yes (a ★★★ Director used to swap out buildings it thought were weak, even when they were part of your plan). They never tear anything down.',
    '<b>Money from a public company:</b> it can’t simply be moved to you, because part of it belongs to its shareholders. Now you can pay a <b>special dividend</b> (Invest → Your companies, 10%, 25% or 50% of its cash): your part goes straight into your home company, and the shareholders get theirs. Like moving money, it doesn’t change any level.'] },
  { v: 'v0.40', date: '2026-12-02', k: 'fix note', title: 'The news scrolls', items: [
    '<b>The news ticker scrolls</b> along the bottom, on phones and computers: the latest headlines from Millbrook and your own company, in a loop. It used to show one and a half, cut off with “…”.',
    'It pauses while your mouse is over it, stays still when everything fits, and stays still if your device is set to reduce motion.'] },
  { v: 'v0.39', date: '2026-12-02', k: 'imp imp note', title: 'Your company pays', items: [
    '<b>Buying a player’s shares</b> (Invest → Players) is paid with the cash of the company you’re in, and that company owns the shares: their dividends go to it, it sells them, and they count in its value. Shares you already had stay with your first company.',
    '<b>An offer for a whole company</b> is paid by the company you’re in. If that one is public (or a public company owns it), its public company owns what it buys; otherwise it’s all yours. If the offer ends, the money goes back to the company that paid.',
    'If you sell or close a company that holds shares, they move to another of your companies: they stay yours.'] },
  { v: 'v0.38', date: '2026-12-01', k: 'new new new imp note note imp note note', title: 'Every company can go public, and no more wallet', items: [
    '<b>Any of your companies can go public</b>, not just one: the first from Level 3, a second at Level 5, a third at 6, a fourth at 7 and a fifth at 8 (your best company’s level). That includes a company another of your companies owns: the owner keeps the part you don’t sell.',
    '<b>Invest → Your companies</b> lists every company you own, public or not, and what each can do. Pick one to take it public, sell more shares, buy shares back, set its dividend or take an offer, without going there.',
    '<b>Go private:</b> buy back every share outside at today’s price plus 10%. Millbrook’s investors are paid at once, and players who hold its shares at their next sync. It can list again after a day.',
    '<b>The wallet is gone.</b> Money that comes to you now goes straight into your <b>home company</b>, your first company that’s all yours: the price of a company you sell, a company you close, profit a manager sends home, your own part of your public company’s dividends, and an offer that ends. You see it at once in the cash at the top.',
    'Whatever was in your wallet has gone into your home company. Your net worth is the same, and as before, money that arrives this way doesn’t count toward that company’s next level.',
    '<b>Founding a company or making an offer</b> is paid by the company you’re in if it’s all yours, or else by your home company.',
    '<b>Move money</b> is now simply from one company to another.',
    'A public company never receives your own money (its shareholders would get part of it). If every company you have is public, money waits for you until one isn’t, and Move money shows it as “Your money”.',
    'Money doesn’t move between a public company and one it owns once that one is public too: each has its own shareholders.'] },
  { v: 'v0.36', date: '2026-12-01', k: 'imp new new fix fix fix fix', title: 'Easier tearing down, smoother charts', items: [
    '<b>Tear down, made easy:</b> tap the <b>hammer</b> at the bottom right of the map (or press <b>D</b>), then tap buildings to tear them down, one tap each. Tap <b>Done</b> when you’re finished. Your HQ always stays.',
    '<b>Undo:</b> for a few seconds after you tear something down, the banner has an <b>Undo</b> button that puts it back exactly as it was (you give back the money you got for it).',
    '<b>Tear down all of one kind:</b> from the HQ’s new Tear down card, or a building’s <b>All of them</b> button. A building’s own Tear down is now one tap, with the same Undo.',
    '<b>Share charts without gaps:</b> the server only notes a player company’s price while someone plays, so a quiet night showed as one straight line. The gaps now fill in with the market’s mood and the company’s own ups and downs, the same for every player. Charts also no longer freeze for a moment when they open.',
    '<b>Steadier share prices after a big build:</b> the profit investors value a company on now counts goods put into storage at their normal price, as the top bar has since v0.31. Right after a big build it used to read far below what the company really makes for 10 minutes or more. Only the measurement changed, nothing else.',
    '<b>Banners stay clear of your cash:</b> the “opens for business” banner waits for the phone’s keyboard to close, and banners keep their place under the top bar when the screen changes size.',
    '<b>On a sideways phone,</b> a building picked from a list or from the top bar’s Factories is brought into view above and below too, not only sideways.'] },
  { v: 'v0.35', date: '2026-12-01', k: 'new new new new', title: 'Offers for any company, a Business shop', items: [
    '<b>Offer for any company:</b> Invest → Players now lists every player’s companies that aren’t public too (“Not public: offers only”). Pick the one you want, offer 10% to 100% over what it’s worth, and its owner decides within a day; all the money goes to them. Offers for your own companies, public or not, show up in Invest → Your company.',
    '<b>Who pays:</b> if you have a public company, pick whether an offer is paid from your wallet (it’s all yours) or by that company (it owns what it buys).',
    '<b>Business shop</b> (Your companies → Shop): a <b>sales team</b> (sell for up to 6% more), a <b>bulk buyer</b> (factories pay as little as 6% over the price for materials, not 15%), a <b>maintenance crew</b> (up to 45% less upkeep) and <b>automation</b> (buildings up to 9% faster). Three levels each; each company pays for its own, and <b>All companies</b> buys the next level everywhere at once.',
    '<b>Buy as many as you like:</b> the Market’s Buy and Sell buttons move 1, 10, 50, 100, 500, 1,000 or 5,000 at a time, or <b>Max</b>: as much as your storage and cash allow.'] },
  { v: 'v0.34', date: '2026-12-01', k: 'bal bal new new', title: 'Managers that matter, one copy at a time', items: [
    '<b>Managers matter:</b> players’ real saves showed every company running at full speed with nobody in it, so a fourth company was just one more full town (one player made 93% of their profit that way), and one player in six had a manager. Now the company you’re in runs at full speed, and the others as fast as their manager: <b>half speed with none</b>, ★ Assistant 70%, ★★ Manager 85%, ★★★ Director 100%. Salaries stay 5%, 10% and 20% of the profit.',
    '<b>Managers keep up:</b> a manager made one move every 10 seconds, so a Director with millions to spend upgraded one building at a time and took over an hour to finish a town. Now a ★ makes up to 2 moves at once, a ★★ 5 and a ★★★ 10. A ★★ also saves up a little for a better buy, instead of the first thing it can pay for.',
    '<b>One copy at a time:</b> if your company is open on two devices or tabs, the one that’s behind stops and asks which copy to keep. A tab left open can no longer put an old copy over your newer one.',
    '<b>Who’s playing:</b> the leaderboard and Invest → Players show who’s <b>playing</b> now, who’s <b>away</b> (the game is open, but nobody has touched it for 5 minutes), and when everyone else last played. Players gone for 3 days fade out as inactive.'] },
  { v: 'v0.33', date: '2026-12-01', k: 'bal bal bal bal bal new bal imp', title: 'Fairer shares, fairer companies', items: [
    '<b>Managers take a salary:</b> while one runs a company it takes a share of that company’s profit: ★ Assistant 5%, ★★ Manager 10%, ★★★ Director 20%. A Director played about as well as you, for one payment, so the best way to play was five companies with a Director each.',
    '<b>One ★★★ Director at a time.</b> If you have more than one already, they stay.',
    '<b>More companies come with levels:</b> a second at Level 3, a third at Level 5, a fourth at Level 6 and a fifth at Level 8. Companies you have stay yours.',
    '<b>Your money goes to the company:</b> buying a player’s shares now buys <b>new shares</b> from their company, so what you pay goes into it. Before, players bought from Millbrook’s investors and the money went nowhere, while they shared in the owner’s work.',
    '<b>Smaller stakes:</b> one player can own at most <b>10%</b> of a company (it was 25%), all players together 20%, and the owner always keeps 51%. Bigger stakes bought before are kept, but can’t grow.',
    '<b>Take back control:</b> a company that sold more than 49% under the old rules can buy its investors’ shares back <b>at what they paid</b>, until its owner has 51% again (Invest → Your company). Once only: after that it can’t sell new shares.',
    '<b>Millbrook’s companies are real companies:</b> each stock shows the company’s value, its profit and how much of it it pays out, and their dividends are <b>4% to 7% an hour</b> (they were 1% to 2.4%). The growth stock and PixCoin still pay none.',
    '<b>Bigger buy buttons:</b> the amounts grow with your cash, with Half and All, for Millbrook’s companies and players’ shares alike.'] },
  { v: 'v0.31', date: '2026-11-30', k: 'imp imp new new fix fix imp imp imp imp new', title: 'Polish', items: [
    '<b>Goals that keep up:</b> orders, a speciality, a second company and supply lines now come up as soon as they open (Levels 2 and 3), not after Gold Hill. A goal you’d rather leave steps aside after 20 minutes, and it never holds up the level goals.',
    '<b>Levels say what counts:</b> level goals, and the bar at the top on a phone, show how far you’ve got in the money levels use: what your company is worth plus all you’ve put into your HQ, storage, research and landmarks. That’s more than your net worth.',
    '<b>Saving for:</b> when your next step costs more than you have, the goal says what you’re saving for and about how long it takes.',
    '<b>The Orders badge</b> counts only orders waiting for you (it counted every one that came in, even ones long gone).',
    '<b>Fixed broken letters:</b> the pixel font drew “fi” as a broken letter, so “profit” read “proAt” all over the game.',
    '<b>Profit you can trust:</b> the profit at the top now counts goods your buildings make into storage, at their normal price. Holding goods back for a better price (Auto does this) used to show as a loss for minutes at a time, and so did factories stocking up on materials.',
    '<b>Banners sit under the top bar</b>, so “Level 4!” and “… opens for business” never cover your cash.',
    '<b>Your companies</b> on a wide screen: the list and Move money on the left, the company you picked on the right. Move money and Supply lines use pixel buttons instead of plain dropdowns.',
    '<b>The Market fits a phone held sideways</b> with no sideways scrolling, and says what it needs to in two lines.',
    '<b>Screens that aren’t open yet</b> (Orders, a second company) say what they’re for and how far off they are. A landmark you haven’t started shows what it will look like.',
    '<b>New sounds</b> for moving money, taking and delivering orders, building landmarks, offers for your company, and an order running out.',
  ] },
  { v: 'v0.30', date: '2026-11-30', k: 'bal bal new new bal note imp', title: 'Going public, for real', items: [
    '<b>Going public works like it does in real life.</b> You sell <b>at most 49%</b>, so you always own more than half and run it. Investors set the price (10% under what it’s worth) and pay <b>all at once</b>. Selling 90% used to raise about six times a company’s worth from thin air.',
    '<b>One player can own at most 25%</b> of another player’s company, so nobody can buy up every listing.',
    '<b>Buy a whole company:</b> in Invest → Players, offer its owner 10% to 100% over its market value. They have a day to say yes. On a yes it’s yours, and its shareholders get your price too. On a no, your money comes back.',
    '<b>Offers for your company</b> show up in Invest → Your company. Sell it and your goals, landmarks, wallet and shares stay with you. You can’t sell your only company.',
    '<b>Landmarks:</b> a public company can pay for them now, up to its fair share (its part of what all your companies are worth). If it’s your only company, it can pay for all of it.',
    'Already sold more than 49%? You keep it as it is: you can buy back, but not sell more.',
    '<b>A clearer leaderboard:</b> every row shows the player, then their company and how many more they have (“Hartley Works and 2 more”), and their best level. It says what net worth counts: your wallet plus your part of every company.',
  ] },
  { v: 'v0.29', date: '2026-11-30', k: 'new note note note imp', title: 'Hire your managers', items: [
    '<b>Managers have stars, and you hire them.</b> A <b>★ Assistant</b> upgrades and builds what a company already makes. A <b>★★ Manager</b> also researches new products and buys property. A <b>★★★ Director</b> also saves up for the best buys and swaps out weak buildings.',
    'You <b>pay once</b>, from that company’s cash: 2%, 10% or 30% of what it’s worth (at least $5,000, $25,000 or $250,000). <b>Promote</b> one later by paying the difference. There’s no cut of the profit any more.',
    'A new company starts with <b>no manager</b>, and runs as you left it until you hire one: <b>Your companies</b>, tap the company.',
    'Managers you already had stay on as <b>★★ Managers</b>, free.',
    'A Director doesn’t spend every dollar the moment it has it, so it reaches the best buildings: a new company it runs ends up several times bigger than under the old manager.',
  ] },
  { v: 'v0.28', date: '2026-11-30', k: 'imp new bal imp', title: 'Clearer companies', items: [
    '<b>Your companies</b> starts with a short <b>How your companies work</b>, and each company says what it’s doing right now: you’re here, or its manager’s speed and orders.',
    '<b>Your wallet</b> (it was “your own money”) and one <b>Move money</b> form: from, to, how much. Money goes straight from one of your companies to another in one step.',
    '<b>Every company runs at full speed</b>, the one you’re in or not. No more 60%, and no training managers.',
    '<b>Managers are optional</b>: for a company you’re not in, hire one to <b>Grow it</b> or <b>Send profit to you</b>, for 10% of its profit. Without one, it runs as you left it, for free. A new company starts with a Grow it manager.',
  ] },
  { v: 'v0.27', k: 'imp imp imp', title: 'Easier orders', items: [
    '<b>Orders fill themselves</b>: take one and your companies send it what they make, every second, until it’s done. You’re paid as it goes. No more delivering by hand, and no pile in your warehouse.',
    'Each order says <b>how fast you make</b> what it wants and <b>about how long</b> it will take, and warns you before you take one you can’t finish in time.',
    'A taken order gets its goods even if the product is set to Sell, and orders start a little smaller.',
  ] },
  { v: 'v0.26', k: 'imp', title: 'Landmarks redrawn', items: [
    'The five <b>landmarks</b> are drawn like the rest of Millbrook now: roofs seen from above, front walls and shadows, standing on the grass. An open plot has corner posts, a sign and a pile of materials until work starts.',
  ] },
  { v: 'v0.25', k: 'imp imp imp imp fix imp', title: 'Tidied up', items: [
    '<b>Your companies</b> is now three tabs: <b>Companies</b> (a short list; tap one for its manager, speciality and money), <b>Supply lines</b> and <b>New company</b>.',
    '<b>Supply lines</b> suggests the lines worth adding, with one tap, and says plainly when a line carries something the other company doesn’t use.',
    '<b>Orders</b> only ask for goods your companies make.',
    'Founding a company says whose money pays, shows what each starting level costs, and tells you why you can’t before you tap.',
    'A <b>2</b> that no longer looks like an 8. Trees no longer poke into the landmark plots.',
    'Clearer building panel (quality says how to earn it), a shorter level card on your HQ, and one note when a level opens instead of three.',
  ] },
  { v: 'v0.24', k: 'bal note', title: 'Investors pay in parts', items: [
    'Money from <b>going public</b> or selling new shares now comes <b>in parts</b>: a quarter at once, and the rest as your company earns. Each $1 of profit brings $2 more, and at least a little comes every minute.',
    'Money still to come counts in your company’s value and share price all along, and Invest → Your company shows it. Going public is still how you grow fast. It no longer buys a finished town in one tap.',
  ] },
  { v: 'v0.23', k: 'new new new new', title: 'Bigger goals', items: [
    '<b>Six new levels</b> past Gold Hill, each opening something: the <b>Harbour</b> ($5M, export orders), the <b>Railway</b> ($25M, bigger bulk and better managers), <b>Bank Street</b> ($100M, loans), the <b>Research Lab</b> ($500M, faster mastery), the <b>Grand Exchange</b> ($2.5B) and <b>Tycoon Row</b> ($10B).',
    '<b>Landmarks</b> north of town: the Clock Tower, Grand Station, Opera House, Exhibition Hall and Tycoon Tower. Each is built in three stages from cash and goods your own buildings made, rises in town as you go, and helps all your companies.',
    '<b>The Bank</b> (Level 7): borrow against your company at 3% an hour.',
    '<b>Ten new goals</b>, all the way to Tycoon of Millbrook.',
  ] },
  { v: 'v0.22', k: 'new new new', title: 'Orders', items: [
    '<b>Orders</b> (O): from Level 2, customers ask for so many of something by a time, and pay 1.3 to 2.2 times the price. Take one and your companies keep what it needs in storage, so a <b>bigger warehouse</b> pays off. Deliver from all your companies at once.',
    'Delivering builds <b>reputation</b>: from local shops up to royal warrants, with bigger orders for more kinds of goods, and up to six at a time. The biggest need goods from more than one town.',
    '<b>Mastery</b>: from Level 3, every good you make builds mastery. Each level makes its buildings 2% faster in all your companies, and there is no top.',
  ] },
  { v: 'v0.21', k: 'new new new new imp', title: 'Working together', items: [
    '<b>Bulk for your own factories</b>: from Level 3, what a building makes for your own factories comes out in bulk (up to 30 times as much for raw goods, 20 for planks, flour and charcoal, 10 for Level 2 goods, 5 for Level 3). A few feeders now supply a whole row of factories. What you sell is made as before.',
    '<b>Supply lines</b> (Your companies): send a good from one of your companies to another, free, as fast as its factories use it. Each line shows what’s moving and what’s short.',
    '<b>Quality</b>: goods made from your own goods all the way down sell for more, up to +10% (Level 2 goods), +25% (Level 3) and +55% (Level 4), with stars on each product. Goods you buy and resell don’t count.',
    '<b>Specialities</b>: from Level 3 each company picks one: Wood, Food or Metal goods made 25% faster, Trade (materials at 5% over the price, not 15%) or Property (30% more rent). The first pick is free.',
    'Best pick and the grow manager count all of it.',
  ] },
  { v: 'v0.20', k: 'fix new new new fix imp', title: 'Straight answers', items: [
    '<b>Best pick tells the truth in big towns</b>: it now counts how your own selling lowers a price and your buying raises your materials, so it spreads across products instead of putting one thing on every lot. Build cards show what a building <b>adds</b> to your profit in the long run.',
    '<b>Upgrade all</b> and <b>Build Best pick on every empty lot</b>, on your HQ: one tap does what took dozens.',
    '<b>Replace all</b>: swap every building of one kind for another in one go.',
    '<b>Start a new company further along</b>: at Level 2 (from $150,000) or Level 3 (from $1.5M), never above your own level.',
    'Money put into a company and spent on buildings <b>no longer sets it back</b> toward its next level.',
    'The <b>grow</b> manager weighs everything it could do by what it adds, and replaces buildings that drag.',
  ] },
  { v: 'v0.19', k: 'new new new new note', title: 'More than one company', items: [
    '<b>Found a second company</b> at Level 3, a third at Level 4, and up to five: tap the ▾ at the top left. Each has its own town, HQ and five products.',
    '<b>Switch in one tap.</b> The one you’re in runs at full speed; the others run under a <b>manager</b> at 60%, trained up to 100%, for a tenth of their profit. Tell each to hold, grow, or send its money home.',
    '<b>Your own money:</b> what your companies send home, and your dividends from a public one if you take them. Use it to found companies or move it into one.',
    '<b>A public company can found companies too</b>, with its own money. It owns them, so your part of them is your part of it.',
    'Your net worth is your own money and your part of every company.',
  ] },
  { v: 'v0.18', k: 'new new new bal imp', title: 'Your terms', items: [
    '<b>Go public your way</b> (Invest → Your company): sell 5% to 90%, pick the price, the ticker and how much of the profit you pay out. A lower price sells every share; a higher one is better per share, but some may not sell. You always run your company.',
    '<b>Change your dividend</b> any time, from 0% to 80% of profit. Investors pay more for a company that pays more, once they believe it (about half a day).',
    '<b>Buy shares back from players</b>: offer up to 25% over the price, for a day. Their shares are cancelled, so you own more of the company.',
    'Money from investors no longer counts toward the next level. <b>What you make with it does.</b>',
    'A short guide when your company can go public, and new pages in How to Play.',
  ] },
  { v: 'v0.17', k: 'bal new imp bal', title: 'Landlord', items: [
    '<b>Rents are four times higher</b>: at normal prices a property now pays for itself in about 4 to 6 hours (it was 16 to 24).',
    '<b>Rent while you’re away</b>: property pays in full for up to 8 hours while the game is closed or left idle. Factories still run at 25% for up to 2 hours, so factories earn while you play and property earns while you don’t.',
    'Each property shows <b>how long it takes to pay for itself</b>.',
    '<b>Fairer share trading</b>: an order for a player’s shares now pays the average price along the way as it moves the market, and owners sell or buy back at the fair price. Buying and selling straight back no longer makes money.',
  ] },
  { v: 'v0.16', k: 'fix new fix new bal imp', title: 'Smoother growth', items: [
    '<b>Reaching Level 2 no longer cuts your income</b>: the startup boost now fades out over 15 minutes instead of ending at once.',
    '<b>HQ room a slot at a time</b>: from 40 slots up you buy one slot (or five) whenever you can afford it, for the same total price. No more waiting on one huge upgrade.',
    '<b>A full HQ takes no more buildings</b>: going over the limit only slowed everything down. If you’re already over, you keep what you have.',
    '<b>Replace</b> a building with a better one in one go: what you spent on it counts 75% towards the new one.',
    '<b>Investing counts</b>: what you put into your HQ, storage and research now counts in full towards the next level. (Net worth and share prices are unchanged.)',
    '<b>Best pick</b> now counts the HQ room a building takes, so it points to what really earns the most. It kept suggesting raw materials, even at Level 4.',
  ] },
  { v: 'v0.15', k: 'bal fix', title: 'Cheaper materials', items: [
    '<b>Cheaper materials</b>: a factory that buys its own materials now pays 15% over the market price (it was 30%). Buying by hand still costs 30% more.',
    'Leaving the game open and idle no longer makes your company <b>look like it’s failing</b>: the steady profit and trend investors see stay as you left them until you’re back. The town still runs at 25% speed while you’re idle.',
  ] },
  { v: 'v0.14', k: 'new', title: 'Room for a full town', items: [
    '<b>Two more HQ upgrades</b>: room for 200 building levels, then 235, enough for every lot in town at its highest level (it stopped at 160).',
  ] },
  { v: 'v0.13', k: 'imp', title: 'Smoother charts', items: [
    'Players’ share charts are <b>smooth and live</b>: the price every 10 seconds while you play (kept in this browser for 4 hours), joined up with the server’s 5-minute prices for the rest of the day.',
  ] },
  { v: 'v0.12', k: 'new', title: 'Share charts', items: [
    '<b>Price charts for players’ companies</b> in Invest → Players, yours included: the share price over the last 4 hours or day, every 5 minutes.',
  ] },
  { v: 'v0.11', k: 'imp imp imp fix imp imp', title: 'Smarter Millbrook', items: [
    '<b>Smarter selling</b>: an Auto product whose price is well below normal (a slump, or players dumping it) now waits in storage and sells, a little at a time, once the price recovers. The Market says when it is holding.',
    '<b>Smarter buying</b>: a factory that buys its materials waits out a price spike when buying would lose money, and stocks up when a material is cheap.',
    '<b>Smarter rivals</b>: Millbrook’s other companies each make a main product, switch to whatever is selling best, run flat out in a boom and cut back in a slump, and their fortunes follow their prices. Booms and slumps ease as they pile in or pull out.',
    'Coming back after time away no longer makes your <b>$/min profit</b> jump: what the company made while you were gone is paid, but isn’t counted as this minute’s profit.',
    'Once you’re public, <b>Invest → Players</b> shows your company too, marked YOU, as other players see it.',
    '<b>Smarter investors</b>: a company whose profit is climbing is worth more than one whose profit is sliding, and investors buy the dips and sell the spikes, so a share pushed far from its fair price comes back sooner.',
  ] },
  { v: 'v0.10', k: 'bal bal imp imp', title: 'Fair shares', items: [
    '<b>Share prices that add up</b>: investors now pay what a company is worth plus 15 minutes of its steady profit, at most 25% more. Before, they paid up to three times its worth, so a public company’s market value ran far ahead of its owner’s net worth.',
    'Companies are valued on their <b>steady profit</b> (about the last 10 minutes), so one big sale or a bulk buy of materials no longer swings a share price.',
    'Your company (Invest) shows how the share price is worked out, the market value next to the company value, and how many shares you own.',
    '<b>Clearer numbers</b>: every 5 now looks like a 5, not an S.',
  ] },
  { v: 'v0.09', k: 'bal new new new imp imp imp', title: 'Smoother', items: [
    'A more <b>realistic market</b>: Millbrook’s buyers are a big market, so your own steady selling barely moves a price any more (a busy factory line used to cut its own price in half). Dumping a huge pile at once still pushes it down for a couple of minutes, and what all the players do together sets the trends.',
    '<b>More room for factories</b>: your HQ starts with room for 10 building levels (was 6), and every upgrade adds more for less.',
    'A new <b>Portfolio</b> page (Invest → Portfolio): everything you own, what it’s worth, how it’s done and what it pays you, in one list.',
    '<b>Sell all spare</b> in the Market sells everything in storage that your factories don’t need.',
    'New factories buy their missing materials from the market by default, when that still makes a profit.',
    'The top bar tells you when factories are waiting for materials (tap it to go to one) or when your HQ is full.',
    'Upgrade buttons show how much more profit the upgrade brings.'] },
  { v: 'v0.08', k: 'new note new note note fix', title: 'Going public', items: [
    'Take your company <b>public</b> (Invest → Your company) once it reaches Level 3: sell 10% to 49% of it in new shares and the cash goes straight into the company to grow with. You keep the rest.',
    'Investors value a company at what it’s worth plus up to an hour of its profit. Your share price then moves with your company, the market’s mood, and players buying and selling it.',
    'Buy <b>other players’ companies</b> (Invest → Players): a public company pays 30% of its profit as dividends, and shareholders get their part, even while you’re away.',
    'Later you can sell more shares (up to 49% outside) or buy shares back from Millbrook’s investors.',
    'Your <b>net worth</b> is now your part of your company; areas of town still open with the whole company’s value.',
    'The stray white posts on Gold Hill are gone.'] },
  { v: 'v0.07', k: 'new new new new', title: 'Online', items: [
    'Play <b>online</b>: log into your <b>Inspirapixel account</b> (one account for every Inspirapixel game, the same as your Olympus Hunt account: just a name and a password) and your company is saved on the server, so you can pick it up on any device. Playing without an account still works, saved in your browser.',
    'A <b>shared market</b>: when players sell a lot of the same good its price drops a little for everyone, and buying pushes it up. One player barely moves it; a crowd can move it up to 30%, and it recovers over about 15 minutes. The Market shows how much players are moving each price.',
    'The <b>leaderboard</b> is real players only, with a green dot for who’s online now.',
    '<b>Simulated companies</b> come and go in the news like real ones: new ones open, grow, move into new areas of town, and some go bust. They never appear on the leaderboard.'] },
  { v: 'v0.06', k: 'new new new new new imp fix', title: 'Menus', items: [
    'The <b>Inspirapixel</b> logo plays when the game starts.',
    'A new <b>starting menu</b>: Millbrook drifts by behind the logo, with Continue, New Company, How to Play, Settings and this page.',
    'A <b>live market</b> strip on the starting menu shows the stock prices and latest news every player sees right now.',
    'A new in-game <b>Menu</b> (press Esc): How to Play, Settings, Save &amp; Transfer, About and Main Menu, each on its own page.',
    '<b>How to Play</b> is now six short illustrated pages.',
    'Sound settings stay with your device.',
    'Buttons you can’t afford no longer flash before they turn grey.'] },
  { v: 'v0.05', k: 'new bal bal imp', title: 'One shared world', items: [
    'The <b>stock market</b>, PixCoin, home prices, rival tycoons, the news, booms and slumps are now <b>the same for every player</b>, live.',
    'Time away is fairer: closed, or left untouched for 10 minutes, your company runs at <b>25% speed for up to 2 hours</b>.',
    'A calmer market: shares wander around fair prices instead of climbing forever, and news shocks fade slowly.',
    'Smaller saves, and save codes are about 4 times shorter.'] },
  { v: 'v0.04', k: 'new new new fix fix bal', title: 'Gold Hill', items: [
    '<b>Gold Hill</b> opens at $1,000,000 net worth: a golden hill south of town with 12 new lots and its own tune.',
    'Three new products: the <b>Grand Piano</b>, the <b>Gift Hamper</b> and the <b>Motor Car</b>.',
    'Two <b>Hilltop Villas</b> to buy on Gold Hill.',
    'Profit numbers now count materials you buy at the price you pay.',
    'Buildings waiting for materials no longer cost upkeep.',
    'Nails and Tools sell for more.'] },
  { v: 'v0.03', k: 'new', title: 'Where it started', items: [
    'Millbrook: Main Street, Market Row and Industrial Park, 18 products, a live market, stocks, PixCoin, real estate, goals and a tutorial.'] },
];

