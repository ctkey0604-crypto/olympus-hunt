# Hearthenfell · notes

**The next big job is in `HANDOFF.md`** (27 December): a Windows version with its own graphics, crossplay kept, cleaner screens, a real tutorial.

Updated 25 Dec 2026, version **0.15.0** (the one version number lives in `package.json`; the build puts it in the lobby, the
start screen and the app). `PLAN.md` (same folder) has the game, the decisions behind it and the project layout. This
file is how to work on it and where things stand. **New here? Read the next section and "Changing it"; the older
handoffs below are history.**

## Checklist (25 December 2026, in this order)
1. DONE (see 0.14.0): **Weapons balancing overhaul** (Connor: "Remember that the dagger hits faster. Add weapons balancing overhaul to the checklist"), as part of 0.14.0. Compare weapons by damage a second and by even duels, never by damage a hit alone; no new weapons, nothing gimmicky. The dagger at 13 has the most damage a second of all (44.8; axe 41.3, sword 39.1, spear 38.3, fists 22.9; it was 34.5 at 10), which the bots' takedown counts don't show.
2. DONE: Every check on the final 0.14.0 build, `smooth_check` alone, the online ones; fill in the figures below; hand it over.
3. DONE (first cut sent to Connor, 25 December; `node tools/trailer.mjs trailer.mp4`, six minutes, shots in `tools/trailer/shots.js`; the film itself isn't in the repo): The cinematic trailer: real gameplay, the whole flow of a match, as an advertisement.
4. A second look: long walks with nobody near, Outposts and Mortars wrecked within a minute, Duos' late Armory.

## 0.22.1: the ping on Windows, quieter leaves, the dark edge round words (LIVE since 30 December 2026, Worker d8aad515-f754-45b8-b5d5-cba8baa057bf, branch `claude/pensive-lamport-hycwyu`; the way back is 0.22.0, Worker 433ac79f-7f30-4333-a17b-96d7e548c6aa: `npx wrangler rollback <id>`)

**The ping that climbed to 27000 on Windows** (Connor: "i swear my internet isn't this bad"; 1100, 5000, 27000). He was right: it was the program.

- It has one thread for everything: a picture, then ONE turn for the internet (`breathe`, windows/app/main.js). One compressed message takes several turns, so it read slower than the server sends, and everything came later and later. The same loop here, on the live server, which itself answered in 15 ms: at 137 pictures a second 60 to 90 ms and steady; at 61, 2000 after 50 s; at 30, 25000; at 20, 27000 after 40 s. So the slower the computer, the worse.
- Now `src/client/wire.js` (`openLine`) holds the lines in a helper on another core, which the program has had since 0.21. Same loop: 16, 33 and 100 ms at 60, 30 and 10 pictures a second, steady. If the helper can't, the page opens the line itself as before. It's in the page, so it reaches everybody's program by itself; programs older than 0.21 have no helper and need the new download.
- Tried and no good: more turns a picture (6 at 30 a second still climbed), and taking the compression out of the request in the Worker (Cloudflare's runtime agrees to it anyway).
- **The web version never had it**: a browser reads beside the page. In a real one, slowed down 6 and 20 times (46 and 7 pictures a second): at most 49 and 338 ms, not climbing.
- `test/wire_check.mjs` (local server) runs the program's own loop and helper; `--plain` shows the fault. It compares with what a bare line gets (20 updates a second, 16 from a server on Windows).
- **Tried in the real .exe** (Node 26.13.1), two minutes each, local server: `node windows/test/ping_long.mjs <exe> [0 | 30 | busy] [seconds]` also counts who holds the line. 0.22.1: at most 10 ms at full speed, 34 held to 30 a second; the helper held every line and the page opened none. 0.22.0 held to 30: 25594 after a minute. After the deploy, over the real internet on the live server: 35 to 50, and 43 to 68 with slow pictures. A line cut off or gone silent is back in 0.7 s. `ping_watch.mjs` (a minute each, 0.22.0 against this one) wasn't run: ping_long does the same for longer. Also passed: online_smooth, together_check, and crossplay_check (with HF_OLD, the first, browser-based Windows game).
- **A program from before 0.21 isn't cured by this**: it has no helper, and 0.18.1's own code playing 0.22.1 still climbed to 22933 in 45 s. It needs the new download (itch.io has had 0.21.0 since 29 December, and that one is cured). On the hidden desktop an old program looks fine: nobody sees it, so it rests 8 ms after each picture, and the internet gets turns it doesn't have on a screen.

**Leaves** (Connor: "the grass brushing sound when siting still is too much"): that was the wind in the leaves (`bed('leaves'`, audio.js), always on and loud near trees. A third of what it was; the desert's sand too.

Passed on a page built to try it: edge, sound, play, net, lag, line, stray, long, chat; with the local server: wire, online, mm, friends, rejoin, party_chat, spotty.

### The dark edge round words

Connor: "the text outline still look odd and jaged", "it's almost artifacting". Three causes:

- **Names over heads** (`textSprite`, font.js): the edge had no corners, so it was a row of teeth. Now all eight ways. Damage numbers too.
- **Menus and the HUD** (`--edge`, `--edge1`, style.css): the extra row below was only as wide as the letters, so each leg had a tooth under it. Now it's as wide as the rest.
- **Phones and scaled screens** (`edge`, hud.js): how thick it is was a whole number of page pixels, not of the screen's own, so it was fuzzy. Now it counts `devicePixelRatio`.
- Tried and left: a real stroke (thinner and greyer at these sizes), and every word set to a size that fits the screen's dots (sharpest, but at 1366 by 768 only 11 and 22 dots high fit, so 14 px words would grow by a quarter).
- Passed on a page built to try it: edge, hud, play, touch, panel, long. Looked at in the Windows program too (lobby, match): no teeth.
- The connection sign (Connor: "i swear my internet isn't this bad"): `line_check` passes and rooms are made near the first player. Nothing changed; it needs the numbers from his screen (tap fps, Copy).

## 0.22.0: no stray effects, the bow drawn by hand, a clearer screen (LIVE since 30 December 2026, Worker 433ac79f-7f30-4333-a17b-96d7e548c6aa; the way back is 0.21.1, Worker 9086fc9d-c88d-4ce4-99f2-bb525d74e624: `npx wrangler rollback <id>`)

Connor (30 Dec 2026): "random effects appearing"; "make sure the rarity of the weapon shows up in the HUD as well. Maybe as color, like a fade"; "when you're building just the fist shows for some reason, be sure to have B in there to back out"; "further refine the look of the sprite with a two-handed bow", then "that looks terrible, look online for references on sprites for bow draws", then "The arrow still is clipping and doesn't look natural".

- **Stray effects, three causes, in both versions** (`test/stray_check.mjs`). (1) A slash was drawn where its fighter was LAST drawn: somebody who fell beside you and chopped a tree back home left slashes in the air next to you (50 px from you, the swinger 865 away). Now `st.on` (render.js) says who's drawn in this picture. (2) On Windows the grass bent at the same old spots (gfx.js, `press`). (3) After a gap in the internet everything missed went off in one picture, up to 54 happenings, some 2.4 s old. `play` (netplay.js, LATE: a third of a second) marks what's long over, `told` (main.js) lets it change and say what it does, without bits, flashes, slashes, shakes or sounds. The chip itself is clean: stepped picture by picture, nothing shows in one picture only.
- **The bow** (`src/client/archer.js`): twenty whole poses set pixel by pixel, five views (mirrored: eight ways), four moments. Arms, hands, string and arrow used to be worked out apart for any angle, each rounding to its own pixel, so they ran through each other. The rules are at the top of the file. Carried, the bow is as it always was. The pose now shows the nearest of eight ways; the arrow still flies exactly where the mouse points, and is drawn only once it's past the bow. For any character art: look at real sprites first (studied here, pose only, nothing copied: [Elf Archer](https://bobddadoo.itch.io/tiny-questers-elf-archer), [8-way archer](https://antahonist.itch.io/archer-sprite-pack), [Germanic Archer](https://opengameart.org/content/germanic-archer)). `node tools/looks/archer_sheet.mjs <page> out.png [--walk]` and `archer_film.mjs <page> out.gif` show it.
- **On the screen**: a glow in its rarity's colour behind each weapon (style.css, `.slot.r0` to `.r3`); Q under the one you'd swap to; building shows the hammer with "B Back" (a fist before, and no key); nothing in your hands while you're down; 1 to 7 pick what you come back with; your heal's key glows under 45% health; what a building does is told the first time only.
- No new `.exe`: only the page and the server changed. Programs from 0.21.0 and 0.18.1 took the live files and changed over by themselves in 3 to 5 s. `shade_check.mjs` is a little over its limit going up and down (10 to 14 dots a picture, the limit is 12), the same in 0.21.1: your own shadow and a Hearth's smoke.
- **The Armory took a Fine sword off you for a Common one** when you pressed E: `noBetter` (match.js). Picking a different weapon there still works as before.

## 0.21.1: spotty internet (live 29 to 30 December 2026, Worker 9086fc9d-c88d-4ce4-99f2-bb525d74e624; the way back is 0.21.0, Worker 0159c8bc-fb02-4284-bde0-a90891fa44a1: `npx wrangler rollback <id>`)

Connor (29 Dec): "further improve server performance on spotty internet and in general". Only the site and the server change: no new .exe.

- **A line that goes quiet** (Wi-Fi that drops out, another network) used to cost 6 to 8 s, a bot at your buttons and the whole match (137 KB) again. Now, after 0.65 s without the match going on, `quietWatch` (online.js) opens a fresh line beside the old one and asks for the updates since the last one it got; the server keeps the last 6.5 s of them (`past`, `catchUp`, worker.js). The match stays the same match. If the old line stays silent the new one takes over, seat and all (`swap` here, `promote` there). Too long ago (`lost`): in again the old way. Attempts are numbered (`nth`): one given up on can arrive late and must not push out the one that works. `room.two` is 2 on a server that can do this; with an older one the page does as before.
- Measured, before and now: line dead for good 7.8 s and loaded again, 0.8 s; cut off at once 0.5 s and loaded again, not noticeable; nothing at all for 3.3 s, 6.3 s, 3.6 s; 0.7 s of nothing, 1.5 s, 0.8 s. An old page on the new server, and a new page on an old one, do as the old did (tried).
- **A blip slows nothing down afterwards**: what comes after a silence no longer counts as the usual lateness (`hear`, netplay.js), so others are shown 73 ms late again at once, not 207 for 8 s. A second line is opened after one uneven second, not two.
- **The server** works out what changed in one walk (`follow`, net.js) with no copy of the whole match, and compares the map four bytes at a time: 0.89 ms for every 50, was 1.36. `net_check` holds it against the old way.
- Test: `test/spotty_check.mjs` (needs the local server): a line on this computer that breaks on purpose, four ways. The server's end of it, also on the live server, in a private room: `node test/freshline_check.mjs https://olympushunt.com` (passed after the deploy). Before blaming the game or the server for a bad line, ping the router and the outside side by side.

## 0.21.0: faster on Windows, real rain (went live 29 December 2026, Worker 0159c8bc-fb02-4284-bde0-a90891fa44a1; the way back is 0.20.0, Worker b11edd8e-0a96-452f-8a02-aa6e8b3ef788: `npx wrangler rollback <id>`)

On itch.io since the same day: the new `Hearthenfell-Windows.zip` (0.21.0) and the seven new pictures (six screenshots, one in the text); the old ones are kept in itch-0.18/ (outside the repo).

Connor (29 Dec): the frame rate dropped whenever it started raining; "the rain sounds like little dribbles ... make the droplets localized to each individual puddle"; "it said I have a poor connection when I don't think I have"; "make a dynamic system that gives cores depending on your PC jobs to do"; "the big black circle ... as soon as you press R".

- **The card stood idle, for two reasons.** (1) `pace.js` halved the pictures for up to 10 minutes after a few hitches on any screen over 110 Hz: a rule for phones; Windows draws every one now. (2) The program let only one picture be in the works, so processor and card took turns. `S.atOnce` (chip.js) allows two when taking turns can't keep up with the screen (`busy`, main.js); with time to spare it's one, the quickest under your hand. (1) reaches everybody by itself, (2) needs the new .exe. A downpour at 1080p Ultra: 91 pictures a second in turns, about 170 side by side, the card about 90% busy. Measure: `windows/test/rain_perf.mjs` (`--turns`, `--exe`), `windows/test/where_time.mjs`.
- **Helpers on other cores** (`helpers.js`): one queue, and as many threads as the computer can spare (six cores: 4; four: 2; the web version always 1), hired when there's work, sent home after 15 idle seconds. All the sounds are made by them. In the .exe: `HF_NATIVE.helper`, with no more powers than the page. An older .exe has none: then a little between pictures (`bit`, wild.js). The picture itself stays on one core: its steps are tiny and need each other. Test: `test/helpers_check.mjs`.
- **Between two pictures the program must `await breathe()`**: that's when what came over the internet and timers get their turn. A comment put in the middle of that line once took it out.
- **Red edges when hurt** are drawn by the chip (`uRed`, GRADE), footprints are stamped from kept ovals.
- **Rain** (`airOf`, wild.js) is a rush: thousands of tiny hits a second that melt together. Single drops belong to the **puddles**: `src/desktop/puddles.js` does the chip's own sum for where water lies (`low`, `pool` in LIGHT; change both together), and `drips` (main.js) lets each drip from its place: left or right, clear at your feet, dull farther off, big ones deeper. Steps in one splash.
- **The black circle** (online, when you let a fireball go): your own shot is a guess with a word for an id (`g12`) until the server's comes; the flicker of its light was worked out from the id, gave no number, and the chip painted that black. `lights.js` takes no light that isn't a number.
- **People are lit smoothly**: no steps and no dots of dither on bodies, and their own light and dark marks (eyes, trim) aren't dents any more (`mark`, geo.js): by firelight they broke faces up into odd squares.
- To try an installed program on the LIVE update files: tests never talk to the real server (main.js, `site`), so pass `windows/latest.json` and `game.bin` through a little server on 127.0.0.1. 0.18.1 changed over in 4 s.
- **The connection sign** (`line.js`) complained when updates came unevenly, though the game hid it. Now it counts how much of the time somebody really had to be drawn by guess (`guessed`, netplay.js).
- **Online traffic**: it was never much (WebSockets are squeezed: 400 bytes an update, 64 kbit/s). What only a bot's own rules need isn't sent any more: 332. The server needs 1.4 ms for every 50.
- **Bots know fire** (`dodgeFire`, bots.js): out of burning ground, round it, sometimes out from under a firebomb or fireball, after the time each needs to react; and they lead a fireball as they lead an arrow. `tools/bots_ab.mjs <older bots.js>`: half the teams old, half new. Burns down 84%, fireball hits 26%, matches won even within chance. Test: `test/bots_fire_check.mjs`.
- **Less haze** (`uAirK`, shaders.js, GRADE): the firelight in the air added up where several fires burn in one fort, most in the rain: a grey veil over the walls. It levels off now, and goes easy on what stands in it.
- **New store pictures**: `node tools/looks/store_shots.mjs <folder> <names> --n 6` (every green scene is there in the desert too), pick, then `node tools/looks/store_labels.mjs <out> name=picture.png ... --pair web.png windows.png`. The set for 0.20 waits for Connor in refine-pictures/itch-0.20/ (outside the repo).

## 0.20.0: light, fire and sound (went live 29 December 2026, Worker b11edd8e-0a96-452f-8a02-aa6e8b3ef788; the way back is 0.19.2, Worker d4fc7a09-f0d6-438e-a3f0-4434944244b8: `npx wrangler rollback <id>`)


On itch.io since the same day: the new `Hearthenfell-Windows.zip` (0.20.0; the same name replaces the old one and keeps its price, its Windows tick and the count) and two lines about the ray tracing. The browser file there is still 0.19.2: it goes on to the site, so it needs no upload. The page's pictures are still from before 0.20.0. (Chrome's upload tool takes 10 MB at a time: the zip went over in pieces, was joined on the page and compared by its SHA-256.)

Connor: "don't compromise the shadows. I just want them to be more steady"; "ultra mode needs to be harder on hardware ... from an optimized but looking beautiful standpoint", "and have it scale linearly with high, medium, and low"; "the fireball gives off like a black disk instead of FX"; "add sound effects to make it more alive"; "look up ways to make the sound more atmospheric too"; "make the tree hitting sound more like wood"; "Mention the custom ray tracing".

- **Steady** (`windows/test/shade_check.mjs`; dots that change with each step, Ultra: 465 in the live version, about 4 now, all your own shadow walking). The sunbeams lie on the ground; the picture is drawn wider than the screen (`X.room`); grass grows a little past the edges (its shadows popped in on the left); snow glitters in its own time, not by where you stand. Any dither goes by the GROUND (`uAt`), never by the screen.
- **Faster, the same picture to the dot**: `PEAK` (shaders.js) says how tall the tallest thing is in every block of 8 by 8; a ray that's higher jumps over it. Ultra's shadows went from 2.5 ms to 0.9. `--set '{"slow":1}'` turns it off, to compare.
- **What it's spent on**: light twice as fine as the art's dots (`fine`, from Medium up), soft edges that widen with distance (`spread`, `flame`), real outlines by firelight (`fires`) and up walls and people (`stand`), firelight in the air (`AIR`), billowing smoke drawn by the chip (`puffs`, under the flames, never over them), rings where feet land in puddles, prints in mud.
- **Even steps**: Low 0.8, Medium 2.5, High 4.0, Ultra 5.7 ms of chip at 4K (it was 0.8, 1.15, 1.85, 3.5). Low is as it was. `WORK` in gfx.js tells Auto. `windows/test/chip_check.mjs` measures it (alone, nothing else running); `--parts`, `--shots`.
- **All rays are in one loop** (LIGHT): each place that shoots rays costs the shader compiler 0.6 s. **Prepared light**: the finished .exe used to get new shaders ready at EVERY start after an update; now it keeps them (`chip.bin`, main.js). Only a new .exe has that, so upload one: 3.3 s for the first start after an update, 0.8 s after that. Old ones wait a second or two each time.
- **The black disk**: never a single bug. Bursts were flat ovals with ink round them that ended as black dots (Blink: black with a purple middle), over a flat dark oval on the ground; the smoke was plus signs. Now `src/client/blaze.js` works out fire, smoke, burns, rime and light dot by dot from one table of noise, each picture once; the big ones are made ahead (`blazeAhead`). On Windows burns and rings are on a layer of their own (`X.low`), so they lie on the grass instead of cutting it away. `node tools/looks/spells.mjs <folder> all [--web] [--skin 1,2,3] [--time]` films every spell and particle.
- **Results you can hear** (`playCues`, menus.js; `test/results_check.mjs`, `--wav <folder>` to listen): each line set down, the bar climbs or falls in plucks (`play(..., high)`), a level lost, a prize, a crate; a warm fire if you won, cold wind if you didn't.
- **Air** (`ambience`, `setPlace`, audio.js; `node tools/atmosphere.mjs <folder>` records it): leaves and wind swell with the same gusts that bend the grass, beds of 9, 11 and 13 s so they never come round alike, an echo for each land, duller from behind a wall. **Rain and thunder on Windows had never made a sound**: nobody had hooked them up.
- **Chopping** (`tock`, foley.js): a few clear low notes that die the sooner the higher they are. Nobody has listened to any of the new sounds but Connor.
- Where the ideas came from: soft shadows [Quilez](https://iquilezles.org/articles/rmshadows); jumping over empty blocks [Tevs and others](https://pure.mpg.de/pubman/item/item_1325622_5/component/file_3590464/i3d08.pdf); fire that cools and tears [GameDev.net](https://archive.gamedev.net/archive/reference/articles/article1679.html), [Quirkbit](https://quirkbit.itch.io/adrift-arena/devlog/122433/creating-stylised-explosions); the result bar [gamejuice](https://gamejuice.pages.dev/articles/reward-progression-juice-levelups-loot); layers of air [Audiokinetic](https://blog.audiokinetic.com/en/designing-ambience-systems-in-wwise/), [Roblox](https://create.roblox.com/docs/resources/beyond-the-dark/sound-design.md); outdoor echoes [BOOM Library](https://www.audiokinetic.com/en/blog/outdoor-impulse-responses-boom-library); rain [Audiokinetic](https://www.audiokinetic.com/en/blog/generating-rain-with-pure-synthesis/); wood [modal damping](https://gamma.cs.unc.edu/gpdsynth/data/gpdsynth.pdf).
- `tools/bench_view.mjs` stalls on 0.19.2 too (it waits for 40 recorded sounds): not looked into. `spells.mjs --web --time` compares two builds meanwhile.

## 0.19.2 (went live 28 December 2026, Worker d4fc7a09-f0d6-438e-a3f0-4434944244b8; the way back is 0.19.1, Worker 3c07b694-ae7f-4faa-95f2-05e76c50c702: `npx wrangler rollback <id>`)

- **Nothing shows before InspiraPixel's name** (Connor: "there's a little screen that flashes before the startup screen"). A browser shows a page while it still reads it: that was the lobby without its pictures, for 0.3 s here and over a second on a computer slowed six times. Now `<html class="early">` keeps all of it dark (#0b0706, the start screen's own) till `boot` is through (style.css, main.js); should the game never start, it shows after 12 s. A slow first moment doesn't skip letters of the name any more (start.js). Windows never had it: its window opens in that colour. `node test/start_check.mjs`.
- **The itch.io file goes to the site again** (build.mjs). Since 0.18.0 the page has `const ARENA_ITCH = false;` twice, the sound worker's first, and only that one was changed: uploaded, such a file would have stayed on itch.io against bots. The one on itch.io is from 0.17.1 and right, but showed its old lobby for a moment. Uploaded 28 December: `hearthenfell-itch-0.19.2.zip` (dist/itch/index.html zipped); 0.17.1b is still on the page, hidden: the way back. **Deploy first, then upload.**
- **The itch.io page's backdrop**: `node tools/looks/backdrop.mjs out.png` (a forest at night, the red fire left, the blue right). Edit theme: Background, repeat None, align Center, Fixed on. Embed BG: a dark picture, both colours #0b0706, Alpha full, so the game's window is dark and not grey-brown before the game comes. Live since 28 December. Connor: "looks a bit cluttered", so `--calm` paints only the two fires glowing into the dark. Connor first said to swap it, then "nvm": the forest stays, the calm one is kept in refine-itch-hearthenfell/.

## 0.19.1 (went live 28 December 2026, Worker 3c07b694-ae7f-4faa-95f2-05e76c50c702; the way back is 0.19.0, Worker 0e290f7f-756b-44e9-be14-4fe2dc2c73d0: `npx wrangler rollback <id>`)

- **The bad connection sign is fair** (`line.js`, `node test/line_check.mjs`). Connor saw it with good internet. It came after two bad seconds, one late answer was enough, a busy computer or a server starting again counted as the internet, and it said "Your internet". Now the usual answer counts, five bad seconds, nothing while the computer itself was held up, and it says "Slow connection", "Uneven connection" or "Waiting for the server".

- **A bad connection is handled better** (Connor: "I want optimizations to the internet stuff so it handles a bad connection better"). The updates were never the trouble: squeezed they're about 400 bytes, always one packet. Three things:
  - **A spare line** (`spareLine`, online.js; `arrive`, `uneven`, netplay.js; `spare`, worker.js), only once the first has proved uneven for two seconds. The same updates come over both, the first copy counts (`p`: the update before this one), buttons go over both (`ins`, three packets in one). Lose 3 in 100 packets and everybody else used to be shown 207 ms late: 73 ms in `lag_check spare`, 147 in the real page. A good line never opens it. It costs the server a third more messages from that player, only while it's open.
  - **People glide on** when an update is late (`GLIDE`, netplay.js) instead of walking on for a tenth of a second and stopping dead: on the worst line 0.2 stops a minute each (5.8 before).
  - **A blow counts where you saw them** (`sawAt`, combat.js), a fifth of a second back at most: each packet says which moment the screen was showing (`v`). `node test/hit_check.mjs`: seen 180 ms late, 32 of 32 land (16 before). A roll still saves you. Bots, your own matches and arrows are as they were.
  - Pages from before go on working with the new server. `tools/slow_line.mjs` can lose packets now (`loss`).

## 0.19.0 (went live 28 December 2026, Worker 0e290f7f-756b-44e9-be14-4fe2dc2c73d0, branch `claude/hearthenfell-refine`; the way back is 0.18.2, Worker 2d04410b-508c-4d18-ba2d-1e143f31110c: `npx wrangler rollback <id>`)

Connor: "autonomously finding thing to futher refine and fix on both games"; "focuse mainly on harthenfell"; "Make sure in your optimizations that you don't hinder gameplay for the desktop version. And don't be afraid to explore other ways to improve the fidelity and graphics of the desktop version".

- **A first match a newcomer can follow** (`m.lesson`, set by guide.js, read by bots.js; only in a match of your own, never on the server). Played by hand it went wrong three ways: enemies with maces killed whoever was still at "Click a tree" after 80 s; "wall it in" came when teammates had long closed the fort; and "An enemy! Point and click" stayed for good once teammates had killed that enemy. Now enemies walk past the new player and leave their fort alone until the line about an enemy (270 s at most), the team leaves a gap of three tiles left of the Hearth (200 s) and the Armory (75 s: at 100 s they fell behind), the arrow points at a tree in a straight line, and the enemy is yours; if somebody else gets them another comes, three times at most. After one whole match the next is an ordinary one (`guideOver`): before, everybody played alone against bots until their team had put out a Hearth. `node test/lesson_check.mjs` (30 s): the new player fell 4 times in 8 matches before, 0 in 16 now.
- **The 2 reads as a 2**: the digits are Brick & Coin's newer ones (`src/page/fonts/digits.css`; for Windows `node tools/fonts.mjs`).
- **Small**: one flame in Settings (hovering looked like choosing), nothing over "Back in 5" when you fall just after a big moment, the title's words clear of the fire, the results in line, "Too far away" once and not three times.
- **Raids on slow computers**: arm shapes are worked out once for everybody (`SHAPES`, body.js), a swinging weapon is kept as strips (`Rows`, render.js) and gets a picture only when an angle keeps coming back. 7,240 arms and weapons compared: the same to the pixel. The same staged raid, slowed six times: drawing 19.0 ms a picture before, 15.6 now (0.17.3: 9.0, with one-handed weapons). A picture at once for every angle was tried and is worse.
- **Windows** (High and Ultra, `rich` in gfx.js): water clear by the bank and deep farther out, with small waves (`shore`, shaders.js); a Hearth lights more the darker it gets (`night`, lights.js); smoke over every Hearth; snow glitters; steel catches the light; the low sun comes through leaves. The chip takes at most 0.07 ms more. `HF_GFX.old = true` shows the light as it was. Same frame times in a raid as 0.18.2.
- **After the deploy**: the program from itch.io (0.18.1 inside) took the live files and changed over by itself in 4 s. Its own letters (`windows/app/fonts.json`) are inside the .exe, so the new 2 shows there only after a new upload to itch.io. (`--test` never talks to the real site: pass its two files on from a local address.)
- **Fixed on Windows**: the drawing broke for as long as somebody holding a bow healed or opened a chest by day (`glint` knew no bow).

## 0.18.2 (went live 28 December 2026, Worker 2d04410b-508c-4d18-ba2d-1e143f31110c; the way back is 0.18.1, Worker ffed77a8-97d3-41cd-b41b-f55f347a3955: `npx wrangler rollback <id>`): it says which version you're playing

Connor: "I need a way of signifying that that's a web version", and "I want the average Joe Schmo with a computer to feel really motivated to get the desktop version". In a browser the title and the lobby say Web version (`ssKind`, `ver`); on a Windows computer the lobby has one line under the challenges, "Get better graphics on Windows" (`getWin`), to the itch.io page. Not on Chromebooks, Macs or phones, which can't run it. At the top of the itch.io page since the same day: the same fort in both versions side by side (`itch-0.18/web-and-windows.png`; made with `store_shots.mjs --level 0` and without).

## 0.18.1 (went live 28 December 2026, Worker ffed77a8-97d3-41cd-b41b-f55f347a3955; the way back is 0.18.0, Worker 958762d2-0c0f-46f0-b75b-118a57e5baaa: `npx wrangler rollback <id>`): the letters on a phone

Connor, on their phone: "weird artifacting for the shadows of the characters in the UI", most of all in the match. The dark edge round words is copies of each letter moved outward; at 2 pixels on letters whose strokes are about 1 thick it fell apart into dots and combs (41 kinds of words on a phone, 26 on a tablet, 5 or 6 tiny ones on laptops). Small words have a thinner edge now (`--edge1`, `--ow1`), and on phones and tablets every word has. New check: `node test/edge_check.mjs` (about 60 s).

## 0.18.0 (went live 28 December 2026, Worker 958762d2-0c0f-46f0-b75b-118a57e5baaa; the way back is 0.17.3, Worker 1ecad37c-b0b1-467f-a3a2-ee5421bf39eb: `npx wrangler rollback <id>`)

Connor: "update the itch site with the .99 cent desktop version, and push an optimized web version with all new art". The site has it, and the itch.io page since the same evening: the Windows program for $1.00 (itch.io refuses anything between $0 and $1.00, single files too), the browser game free, new pictures and text, and a devlog. **Uploading a file with the same name on itch.io replaces the old one at once, before anything is saved**: set the price first, then upload, or the new one is free for a while.

- **The web version is lighter.** Measured on a computer slowed six times against 0.17.3: a busy moment 9.5 ms a picture (10.8 before), a quiet walk 4.6 (5.2), ready after 1.07 s (1.31), 311 KB to fetch (360). **Slower in one case**: a raid of all 18 and two Golems on one spot runs at about 42 pictures a second (49 before).
- How: sounds are worked out on a thread of their own (`foley_worker.js`, in the page as text); fighters' pictures are made only when they're shown, arms in a swing are drawn as strips (`Straight`, body.js), and when a frame has used up its time for new pictures (`Making`) others keep their last one for up to six frames (`shown`, `bodyOf`, render.js).
- **The page is made small** by esbuild (`small`, build.mjs; it comes with wrangler). `node build.mjs --plain` leaves it as written, for tools that say which function the time went to; `tools/plain.mjs` gives checks a readable copy. **The line `const ARENA_VERSION = "` must stay as it is**: the first Windows game looks for it before it takes a new page.
- **No birds in the web version** (Connor); the Windows program keeps them (`Birds.on`).
- The first, free Windows game (WebView2) gets this page by itself and works with it: `HF_OLD=<its .exe> node windows/test/update_check.mjs off|odd|party|match` (the version numbers it complains about are its own, 0.17.3).
- Store pictures: `node tools/looks/store_shots.mjs <folder>` (the trailer's scenes in the Windows program, at Ultra).

## In 0.18.0: Hearthenfell for Windows is a program of its own

Connor: "I want a full-on Windows program", "make sure my PC actually reads it as a game", "whenever it's online, the game checks for updates and automatically updates", "assume the desktop players have a mouse. So you don't have to lock on". What was studied, the list and the looks: `STUDY.md`.

- **The program** (`windows/app/`, app version 3.0): no browser in it. Node (packed into the .exe) opens the window, draws with DirectX 11 and plays sound with Windows itself, and runs the same built page as the web on its own small page engine (`page.js`, `css.js`, `layout.js`, `paint.js`, `canvas.js`, `gl.js`, `mixer.js`). One game, two bodies: rules, server and `src/` are shared, so crossplay stays. Build: `node build.mjs`, then `node windows/build-app.mjs` → `dist/windows/Hearthenfell.exe`, `dist/Hearthenfell-Windows.zip`.
- **What its page engine can't do**, so don't use it in `src/page/style.css`: `border-image`, `mask`, `backdrop-filter`, columns, `drop-shadow` on anything but pictures. New CSS: look at it in the program too.
- **Updates**: `build.mjs` also writes `public/windows/game.bin` and `latest.json`; the program asks the site for them at the start, every 20 minutes, and every 10 s to 2 minutes while there is no answer, checks size and fingerprint, tries the new page out of sight, and changes over on the title or in the lobby, never in a match. A page that won't start is dropped and the old one stays. It works once a deploy has put those two files on the site. The .exe itself doesn't update.
- **Its own graphics** (`src/desktop/`, only in the Windows page): light and shadow, evening and night, weather, water, grass that bends, fire light, particles; `STEPS` in `gfx.js` is the slider in Settings, and Auto finds a step the computer keeps up with. The web page has none of it.
- **Settings** is one screen (`settings.js`), from the lobby and from pause: graphics, sound, keys of your own (`keys.js`), FPS and frame time.
- **The mouse aims, exactly**: no lock-on, no help, no red corners on a computer (`input.js`). Phones keep them.
- Fifteen auras (`auras.js`), weapons with weight (`HEFT`, `recoil`, `glint` in render.js).
- **Tests never reach the live site**: `--test` gives the program a dead address. The save is `%LOCALAPPDATA%\Hearthenfell\save.json`; **still to do before release: bring over saves from the WebView2 app**.
- The WebView2 app (`Hearthenfell.cs`, `build.ps1` and its three checks) stays in the repo until the new one is out.

| Check | What it's for |
|---|---|
| `node windows/test/together_check.mjs` (needs the local server on 8789) | the program and a browser in one party and one match |
| `node windows/test/online_smooth.mjs [the .exe]` (local server on 8789; about 70 s, nothing beside it) | the time between the program's pictures against bots, online, and online over a poor line made by `tools/slow_line.mjs` |
| `node windows/test/line_shot.mjs <folder> [the .exe]` (local server on 8789) | the sign for a poor internet connection shows over a poor line and stays away over a good one |
| `node tools/looks/staged_shots.mjs <folder> <land> [level] [the .exe]` | chests, crates and birds easy to see by day, at dusk and at night, against the plain picture; whether the ground flickers as you walk |
| `node windows/test/sounds_check.mjs [the .exe]` (about 20 s) | the sounds from `foley.js` in the program: all worked out soon after the start, right through its own mixer, pictures not held up |

The program's checks say how large the menus are (`--scale`, 1 unless `HF_SCALE` is set): without it they failed on a 4K screen at 300%.
| `node windows/test/keepup_check.mjs [exe] [title\|match\|broken]` | it updates on the title, waits out a match, drops a broken page, opens offline |
| `node windows/test/settings_check.mjs [exe]` | the Settings screen, by clicking through it in the program |

## 0.17.3 (live from 27 to 28 December 2026, Worker 1ecad37c-b0b1-467f-a3a2-ee5421bf39eb; the way back is 0.17.2, Worker e2c1104f-7ad7-4beb-8ad5-d33c5f617469: `npx wrangler rollback <id>`): Hearthenfell for Windows runs from the computer

Connor: "build it so it loads the latest copy, but updates the actual game whenever it does connect to internet", "so it actually loads the game. So you're not just like having a launcher".

- **The game is on the computer** (`windows/Hearthenfell.cs`, app version 2.0): it always opens from there, internet or not, in about a second; before, it opened the site's page and the copy was only for when that failed. It's still shown under olympushunt.com/hearthenfell/, so accounts, matches and saves are as they were. First the copy in `%LOCALAPPDATA%\Hearthenfell\game.html`, or the one inside the .exe when that's newer (`game.from` says which .exe kept the copy).
- **It updates while it's open**: it fetches the page at the start, whenever the computer's network changes, every 10 s while there's no answer, and every 20 minutes. Different from what it has: kept, and the page is told (`news` in itch.js), which loads again by itself, back where it was, only on the title or in the lobby with nothing open (`free` in main.js: no party, no search, no match, no typing). Same thing when it started without internet and the site answers now: that's how it goes online.
- So **a deploy reaches open Windows games within 20 minutes**, and a rollback too. A page that breaks at the start would break the Windows game until the next one: check a deploy at once.
- It asks with `Accept: */*`: Cloudflare adds its visitor counter to the page for a browser, and "is this a new version?" compares every byte.
- Half a page, an error or a Wi-Fi log-in page is never kept. A virus scanner can hold the file just written (it lost an update in a test), so keeping it is tried for about 20 s.
- The first app (HearthenfellApp/1.x) goes on as before: it opens the site's page. Only a new download gets this.
- The game is the only thing that updates itself: a change to `Hearthenfell.cs` still needs a new upload and a new download.

## 0.17.2 (live 27 December 2026, Worker e2c1104f-7ad7-4beb-8ad5-d33c5f617469; the way back is 0.17.1, Worker 51ee2e1d-02c1-49cb-a387-6b46d3e92480: `npx wrangler rollback <id>`): the studio is InspiraPixel

Connor asked for it: the name has a capital P everywhere, in the logo too (`GLYPH.P` in menus.js, as wide as the small p, so nothing moves), and one account works in "every InspiraPixel game". Olympus Hunt has the same (its splash, its sign-up box, the account page and the emails). Don't name Brick & Coin in account text. The font's name, "Inspirapixel Digits", is only in the code and stays.

itch.io and Windows show the live page, so nothing was uploaded; the copies packed inside those two files (seen only when the site can't be reached) keep the old spelling until the next upload.

## 0.17.1 (LIVE 27 December 2026, Worker 51ee2e1d-02c1-49cb-a387-6b46d3e92480; the way back is 0.17.0, Worker f434d740-3531-496b-abac-daab1bf85579: `npx wrangler rollback <id>`): the styled pointer stays (itch.io and Windows)

Connor: "the mouse dosnt stay styled". Two causes, both measured (what Windows itself showed, sampled in the app):
- The computer's own pointer came back over the character in the lobby, the version, name fields, Settings' drop-down, the chat's buttons, and over the whole match once a touchscreen had been touched. Now one sheet (`pointers` in itch.js) covers everything on the page; give a new thing that can be pressed a place in `HAND` if it isn't a button. Text fields have their own bar.
- **A browser drops a pointer's picture where it would hang over the edge of the window** (the last 26 px or so). In full screen the page now draws it there itself (`#pointer`, 40 px from the edges), and where a picture is dropped there's none, never the computer's own. Trimming the picture near the edge instead flickered.
- The plain website keeps the ordinary pointer.
- **After it went live, in the itch.io file only** (`goHome`, `dist/itch`; `public/` here is still the live page): once in 35 openings the site's answer took longer than 2.5 s and the file on itch.io stayed on its own copy, where nobody can log in. Now it keeps asking while its title is up, and stops once somebody presses it. Tried with a server that is late, drops twice, never answers, or answers after play was pressed. The next build puts the same lines in the live page, where they do nothing.

## 0.17.0 (LIVE 27 December 2026, Worker f434d740-3531-496b-abac-daab1bf85579; the way back is 0.16.3, Worker 80420442-c81a-48e3-841f-b76feafb040c: `npx wrangler rollback <id>`): log in inside the game, the itch.io version, Hearthenfell for Windows

Connor: "forcing it to be full screened. I want it to look like an actual game", "make it to where you can log in from that game", "be sure to incorporate the email for recovery", "make it to where it automatically updates itself whenever you open it". Main focus from now on: itch.io and computers.

- **Accounts** (`src/client/account.js`): log in, create an account, email for getting back in, forgotten password, log out, over the lobby (the last button in the menu; also in Friends and Settings). It uses Olympus Hunt's own `/api/login`, `register`, `forgot`, `account` on the same site: **no server change**. The password never goes to Hearthenfell's Worker. A reset link opens `/account.html`, as before.
- **itch.io** (`src/client/itch.js`): `dist/itch/index.html` is what's uploaded there. If the site answers, it goes on to `/hearthenfell/?from=itch` in the same frame: always the newest version, and logins are safe (all itch.io games share one storage area). No answer: its own copy plays against bots. Progress made there comes along once (`carryIn` in cloud.js).
- **Windows** (`windows/`): `node build.mjs`, then `powershell -ExecutionPolicy Bypass -File windows\build.ps1`: one small .exe, using WebView2 (part of Windows). It loads the site's version each time it opens and keeps a copy for when there's no internet (since 0.17.3: always the copy, and it updates that). Not signed, so Windows warns the first time. The game knows it by `HearthenfellApp` in the browser name (`APP`).
- **A change to the game needs only a deploy**: both get it. Upload to itch.io again only when `windows/` or the itch.io file's own part (`goHome`) changes. **Order matters the first time**: deploy first, then upload the new itch.io file (an older site doesn't know `?from=itch` and would play in the small frame).
- Don't show players the address olympushunt.com/hearthenfell on itch.io or in either version (Connor, 27 December).
- `itch/PAGE.md` and `tools/itch.mjs` (from another session the same day) are the earlier plan, bots only: not what's on itch.io. The page is up since 27 December: https://inspirapixel.itch.io/hearthenfell
- Fixed on the way: a sign-in the server no longer takes left Friends on "Signing in…" for good; now it says to log in.

## 0.16.4 (built 27 December 2026 at ffe2f8b, never put live by itself: it went live inside 0.17.0): Turrets shoot only Golems, and every price looked at

Connor: "the turret kind of makes the outpost kind of dumb ... it also hits players ... kind of annoying", "Make it Golem-only", "make sure the turrets have good particles and sound effects, because they're not going to go off very often", "look over all that [prices, materials] and see what needs to be changed".

- **Golem-only**: it aims at Golems (someone driving first, then an empty one), and an ember that lands beside people does nothing to them. Bots build them as before. 60 matches each way, the same seeds: 6.1 v 6.2 min, won by 25 v 24, Hearths out 2.0 v 2.2, Golems 3.9 v 3.6, brought down 2.2 v 2.1, deaths 139 v 143: within luck, so nothing else was rebalanced. `mech_check turrets 48`: one Turret 48%, two 33% of Hearths out.
- **What you see and hear**: it wakes when an enemy Golem is within `WAKE` (main.js: a bit past its range): the flame stands up tall, `turretWake`. A bigger flash, a bigger ball with a glow and a trail of sparks and smoke, two bursts, stone knocked off the Golem, a scorched ring. `turretShot` and `turretHit` are fuller and longer (the hit as loud as a slam). Nobody has listened to them, only measured.
- **Prices**: `node tools/economy.mjs` (new) says what comes in, what it goes on, and how each building does, for each team size, and tries other prices. Mills and Quarries bring 70% of the wood and nearly 90% of the stone, and about half of it is never spent; coins are what people are short of, and both Armory levels are bought in nearly every match. Changed: **Turret 40+80 to 30+60** (it has one job now; a Watchtower is 100), **Outpost 100+60 to 80+40** (dearest after the Golem, and up for only 1 to 3 minutes).
- Tried and left: a Golem at 250+150 (17% fewer Golems, so Turrets would hardly fire), Mills at 80, Quarries at 90, Mortars at 80+90 (no difference: packs were just as full).

### The Turret's fire (0.16.4 too)

Connor: "whenever it's loading up, there's like still a bright little fire on top of it while it dims. That looks unfinished". The full ember was painted into the turret's picture, with a dark smudge over it and a full flame on top. Now the picture in the world has only coals in its bowl, and `turretFire` (render.js) draws the rest by how far along it is: coals, a dull ember that grows and rises, orange, gold, and a flame only once it's all but ready. Only the look changed. `node tools/turret_sheet.mjs`: a whole reload, large.

## The itch.io page (27 December 2026; made, not up yet)

Connor asked for it. `itch/PAGE.md` has what to put in each box and the words; the cover and five screenshots are beside it, all pictures of the game itself. `node tools/itch.mjs` makes the zip from the built page and plays it in a frame from another address, as itch.io shows it. That copy is bots only: nothing offers a sign-in, and Friends points to the website. The live page is untouched. Connor has to make the account and upload it.

## 0.16.3 (live 27 December 2026 from 19:56 UTC until 0.17.0 the same day, Worker 80420442-c81a-48e3-841f-b76feafb040c, built at 826fa6f; the way back is 0.16.2, Worker 195245d3-76c7-416a-8931-a0c2e0a876fb: `npx wrangler rollback <id>`): the Golem's arms

Connor: "when their arms extend outward to slam, they look like they extend, which is so weird ... it just pops up with their arms having like an extra length on them". True: the slam picture had an extra block of stone in each arm, and there were only three pictures (rest, up, down), so they jumped.

- `mechSprite(view, pose, ...)` (art.js): twelve pictures of a slam from each of the five views. An arm is an upper arm, a forearm and a fist on a shoulder and an elbow (`mechArm`), always 21 px long; what gets the fists to the ground is the body crouching, leaning in and hunching (`POSE`, `mechShift`). The eyes, the fire and the crystal's glow move with it.
- `slamPose` (render.js) says which picture when. Only the picture changed: when it hits, how far and how hard are as they were.
- **Made ahead** (`makeMechs` in render.js): a first slam needs eleven new pictures in a row (it was two), 3.5 ms each on a slow phone and 7 with a skin. They're now drawn in runs instead of pixel by pixel (half the time, the same dots: 720 pictures compared), and made while the Golem is still rising, in the time each frame has left over. First slams at a sixth of the speed, frames over 12 ms in six of them: 0.16.2 10, without this 50, with it 4. Another match lets the last one's go (`newMechs`): 140 pictures a Golem, 3.3 MB, and as much again with a skin; pictures were never let go of before, and other skins every match would have filled a phone.
- `node tools/golem_sheet.mjs [skin]`: all sixty large, and it fails if an arm is ever drawn longer than it is.

## The store page video (28 December 2026; tools only, nothing in the game changed)

Connor: "I need a video ad for it in itch.io. I don't have a YouTube channel", "look up advertisement qualities online", "Reduce film quality as well if you need to in order to get across the hook". itch.io's trailer box takes only YouTube and Vimeo; its page editor says it takes .mp4 with the picture button, but the server answers "invalid image type" (tried 28 December). **So the page gets a .gif** (3 MB at most; it plays by itself, tried in the editor). **LIVE at the top of Hearthenfell's page since 28 December, with Connor's yes** (the way back: take the first line out of the page's text). The films aren't in the repo.

- `node tools/trailer/windows.mjs <folder>` films soon.js's scenes in the real Windows program at Ultra, a picture at a time on a held clock, on a hidden desktop (half a minute for all, some 230 MB). `node tools/trailer/page_film.mjs <folder> out.mp4 --logo <the wordmark>` cuts them, puts the words on and squeezes to `--mb` (2.95); `--sheet out.png` gives stills, `--w 1280 --mb 9.4 --sound` the one to share. No ffmpeg: Chrome squeezes it, unseen.
- 22.5 s, no sound on the page's one (a film without a sound track may start by itself). The hook: the goal, the danger and the blow in the first 0.6 s, no logo first. One idea a shot, words that read at the size of a thumbnail, faster cuts toward the last stand, then the name and "Available on Windows", large (Connor: not "play free in your browser", that's the small line).
- The .gif: `windows.mjs <folder> --still --fps 12.5`, then `node tools/trailer/gif.mjs <folder> out.gif --logo <the wordmark>`: 15.7 s, 720x402, every dot of the game whole, only what changes drawn again. Sharper than the .mp4 at the same size, but 12.5 pictures a second.
- The camera is closer than in a match and there are no names or bars. No label in the corner (Connor had it taken off); that these are the Windows graphics is said by the ending, "Available on Windows".

## The "Coming soon" ad (27 December 2026; tools only, nothing in the game changed)

`node tools/trailer.mjs tall.mp4 --edit soon --tall` (1080x1920, the main one) and the same without `--tall` (1920x1080). 36.6 s. The films aren't in the repo. The old edits (`hype`, `story`) still work.

- Connor asked for: "coming soon", more hype, less fast-paced, new sound with drums and beat drops, an ad for the game and not "Connor's game". So the end card is HEARTHENFELL, COMING SOON and nothing else: no address, no maker.
- `tools/trailer/soon.js`: shots, captions (six short lines, most of them things you do: many people watch with the sound off), title, and a film grade: dusk, lit by what burns in the game. No names, bars or numbers on screen. The game itself is brighter than this.
- `tools/trailer/score.py` (Python, numpy): the whole score, made from sines and noise, 100 beats a minute, every cut on a beat. Of the game's own sounds only those listed per shot in `EDITS.soon` are kept. Mixed to -14 LUFS. If a shot changes length, its times have to change there too.
- Its shape comes from reading up: two peaks with a build before each (Thomsen and Heiselberg, film trailers), few scenes and the biggest near the end (Liu, Shi, Teixeira and Wedel 2018), the strongest moment and the last one are what's remembered (Baumgartner, Sujan and Padgett 1997). So: first drop where three teams meet, second where one of you is left in front of your own fire. It's a video friends watch through, so nothing is hurried for people who'd skip.
- `--dir some/folder` keeps the filmed shots; then `--only a,b` films just those again, and `--only none` makes only the sound and joins it up (half a minute).

## 0.16.2 (live 26 December 2026, 20:30 UTC, until 0.16.3 on 27 December, Worker 195245d3-76c7-416a-8931-a0c2e0a876fb, built at ef203ab; the way back is 0.16.1, Worker a717cc01-8eee-43f0-909c-004b485d75dc: `npx wrangler rollback <id>`): teammates that get on with it, the mace without its arc

Connor: his brother's bots "sometimes ... don't do anything", "like they're thinking before they do anything", "like set an armory down or work on getting more quarries or lumber yards out". It was real, and mostly on a real player's team:

- **The builder waited for good.** With somebody standing where a building was to go, a bot steps aside and waits. When that somebody was the player, it waited until they left, and nothing else went up. Now it moves on after a second, and buildings aren't planned where a player is standing.
- **More hands on buildings.** The guard puts up buildings too (it only did walls, then walked about: patrol was 12 to 16% of all bots' time). Buildings start 45 s into a match (was 60). Once a team has an armory, mill, quarry and tower it goes for a second quarry and a second mill.
- **Less standing about.** A raid waits 16 s at most for the others (was 30), and whoever waits there, or keeps a player company, chops what's next to them (`nearbyJob`).
- Every team's bots got this, not only the player's. A player who stands at home, 20 matches: their team's first quarry at 93 s (was 243, and 6 in 20 never had one), tower 89 (was 204), armory 68 (was 79). The other teams: 80, 82, 62 (were 124, 109, 76).
- 60 bot matches: 6.15 min, Hearths out 2.27, takedowns 138, pieces built 234 a match (was 174), wins 17/18/25.
- New check: `busy_check`. It fails on 0.16.1.

**The mace**: Connor: "get rid of the little yellow unnecessary strips when the mace charges up ... a little bit more like slash particles ... a sound effect, like a whoosh ... make sure the cosmetic slashing also is compatible". The arc in front of you is gone (an enemy's red warning stays). A charged swing (`pow` on the swing event) has a fuller, longer sweep with short streaks off its end, and a whoosh, both bigger the longer it was held. Drawn by `drawSlash` like every other, so all 14 trails colour it and their leaves, hearts and the rest ride along.

**Two things found on top of that, and fixed (`bots.js`):**

- **One fort in five came out too small for a tower**, on a player's own team one in three (0.16.1: 11 of 60, 8 of 20). Bots size their ring by how far out most of the walls already are, and the four corner posts every fort starts with stand a tile further in: a plan made with two or three walls up went for a ring of 4 instead of 5, and no tower fits in there. The posts don't count now: 60 of 60 forts full size, all with a tower, 57 with three or more mills and quarries. (Should a fort be too small anyway, say one a player built: the second quarry and mill no longer wait for a tower.)
- **Keeping off the player** also kept the free tile round a building off them, so with somebody right by the fire no tower went up at all (0 of 13). Now only the building itself keeps off, and if there's no other room it's planned there all the same.
- `busy_check` has both: a player by the fire, and a tower in every fort. 57 bot matches after it: 6.2 min, Hearths out 2.07, takedowns 142, pieces 264, wins 16/17/24 (before it, the same maps: 6.25, 2.25, 142, 257, 17/22/17).

**A lost frame, eight times a minute, since 0.14.0.** Every time a mill or quarry mended something, the page's own code stumbled over a name that didn't exist there (`m` in `onEvent`), and that frame was never drawn; whatever else had happened in the same tick (a hit's number, a sound) was lost with it. 48 frames a match in 0.16.1, and it would have been 71 with the busier bots. Fixed. No check played on for long enough to meet it, so there's a new one: `long_check`, six minutes of a match in the real page in 15 seconds, on a laptop and a phone. (A look through all the code for other names that don't exist found none.)

**Speed** with the forts built up (`bench_view --late 300` and twelve pairs of moments in ordinary play, 200 to 320 s in, six maps): the same as 0.16.1 (-0.06 +- 0.19 ms a frame).

- All 38 checks passed on the final build (30 offline and `busy_check`, 7 online, `mortar_check` both ways). A real 0.16.1 page in a match with the new server, everyone with a mace: same charges on both, its own plain sweep, no errors. Speed again on the final build: -0.12 +- 0.23 ms a frame against 0.16.1.

## 0.16.1 (live 26 December 2026, until 0.16.2, Worker a717cc01-8eee-43f0-909c-004b485d75dc; the way back is 0.16.0, Worker a98f595e-681a-4b95-8a53-7d90b35ac89a: `npx wrangler rollback <id>`): the mace charges up

Connor: "just make the mace charge up and swing", "the spinting mechanic is too obscure", "and swing wider". So the mace is one idea now: **hold to charge, let go to swing**. Gone: the extra damage on someone sprinting, and stopping them from sprinting (`smash`, `trip`, `tripT`).

- A tap: 24 damage, 0.3 s. Held 0.6 s at the top: 54, all the way up (in between, in between). It lands 0.1 s after you let go, where you aim as you let go. Held 0.9 s longer it swings by itself, so holding the button on a tree or a wall works, at the same gathering speed (`charge`, data.js; `updateSwing`, combat.js). You walk at three quarters speed meanwhile; a roll or a swap calls it off.
- It swings about 140 degrees wide (was 75), and takes 0.6 s to recover (was 0.5), so a full swing that misses costs you. Its splash is as before, a share of the blow: 22 beside a full one.
- What you see: the mace drawn right up, trembling when it's full; an arc in front of you that fills, gold and bolder when it's full; a small sound, and a buzz on a phone. Enemies charging show the red warning arc for as long as they hold it.
- Bots start charging on the way in and let go in reach. Duels (100 rounds a pair, new / okay / good players): 57 / 52 / 47 in a hundred against the other blades (was 62 / 58 / 48). 60 bot matches: 6.30 min, Hearths out 2.28, takedowns 140, wins 21/21/18; 3.2 takedowns a minute held (2.9 in 0.15.0).
- `PAGE` is 4: a page from before this lets go of a held mace too early on its own screen, so a match with one in it has axes and spears instead of maces and scythes, as in 0.15.0.
- **Online** (`lag_check mace`, new: 130 ms and jittery, held for 0.1 to 1.8 s, 12 times): each lands once here and once on the server, with the same charge (13 ms apart at worst), 113 ms after letting go.
- Passed: `sim`, `net`, `mech`, `weapon`, `feel`, `siege`, `xp`, `gather`, `lag`, `walk`, `gun`, `spell`; and on a page built to try it: `hud`, `touch`, `play`, `aim`, `sound`, `smooth`. On the final build all 36 checks pass, the online ones too; two real pages in one match see the same charge (also held with a finger), and a match a 0.16.0 page is in, from the start or joining late, has axes instead.

## 0.16.0 (live 26 December 2026, until 0.16.1, Worker a98f595e-681a-4b95-8a53-7d90b35ac89a; the way back is 0.15.0, Worker 7808f00a-14c5-42eb-9da1-bc2eb261c717: `npx wrangler rollback <id>`): more in crates, and more crates; the scythe flipped, even gathering, a swing out of a run

Connor: "work on more stuff to get from crates and more opportunities to get them because they are way too sparse". The scythe, the materials, the swing out of a run and the bots that shut themselves in (next heading) are in it too. The server and the page go out together.

- **More ways to a crate** (progress.js): one every 3 new levels (`CRATE_LEVELS`, was 5), one every 5 wins (`CRATE_WINS`, new), one every day you do all three challenges (was every seventh such day), and now and then one is hidden in a big chest in the middle (7%) or a supply crate (10%) that you open yourself (`CRATE_FIND`, new; the page rolls it, it's yours at once and opens after the match). Wins from before count for up to three crates.
- **How often that is**, reckoned from what 432 bots did in 24 matches (0.39 big chests and 0.50 supply crates each) for somebody who plays 4 matches a day and wins 40%: a crate every 2.5 matches in the first week, one every 4 after (0.15.0: one every 11, then one every 46). 3 a day and 25% wins: 3.8, then 6.3. 6 a day and 60%: 2, then 2.7. All 91 take that middle player some 300 matches (Connor, before: "I feel like you'd very easily unlock everything").
- **91 skins** (39 before), still never the same one twice: seven more Golems (Cow, Slime, Cookie, Candy cane, Rainbow…), seven more Fireballs and spell looks, six more auras (still only the top two rarities), and two new kinds: **weapon trails** (13: your swings and arrows leave hearts, bats, stars, a rainbow…) and **headwear** (12: straw hat to halo, worn in place of an ordinary hat, under Headwear in Customize).
- **Where you see it**: Crates shows a bar for each way; Today's challenges ends in "All three: a crate"; the results say what each crate was for ("LEVEL 9 · 5 WINS, 2 crates"). Bots may wear trails and headwear too, never better than Rare.
- **Saves**: `cratedWins` (wins already paid for) joins like `crated`; two devices on the same fifth win get one crate between them. An older page doesn't know the new skins and would send a save without them: the server keeps what it had (`keepSkins`). **Going back to 0.15.0 or older loses that**: whoever syncs with an old page then loses skins it doesn't know, so go back only if it's bad.
- **Bug found, live since 0.9.1**: the bars under Today's challenges and the first match's steps always looked empty. `@property --p` (made for the ring when you hold a finger on a piece) made every other `--p` with a percentage invalid. The ring has its own name now (`--hold`).
- `crate_check` opens all 91 beside the rest of the check (2.5 minutes), and tests found crates, wins, the bars and the headwear. `save_check`: three devices winning at random get exactly one crate for every five wins. `bench_view +skins`: everybody swings with a trail, twelve arrows about.
- **Speed** (`bench_view`, slowed 6x, middle of five, work a frame): 16.1 ms, 0.15.0 the same; `+skins` 32.8, 0.15.0 32.2.
- **An old page (0.15.0) with this server**: plays on in the same match, sees the new hats, opens crates, and its account keeps the skins it doesn't know.
- **Drawing a weapon**: all seven come out of the same saved pictures: 3.5 to 4.3 µs each, mace 3.6 and scythe 4.3 (drawn afresh each time: 16 to 116).

## Also in 0.16.0: the scythe the right way round, even gathering, a swing out of a run, bots that shut themselves in

Connor: "If the site does more damage whenever you're further away then what's the point in it drawing people closer into you". So it's flipped. The outer half of its reach **hooks**: 20 damage, and it drags them from the end of the blade into the close half (`far`, `hook`). **Close in is the full hit**: 33, and no pull. The swing takes as long as it did near enough (0.70 s, was 0.74), with more warning (0.26 s, was 0.22). Bots step in after a hook; so do the made-up players in `duels.mjs`.

- Duels (200 rounds a pair, new / okay / good players): it wins 64 / 51 / 45 in a hundred against the other blades (was 54 / 48 / 52). It has changed who it beats: now the dagger (95+) and, but for good players, the spear; good sword players beat it nearly always (95). The axe beats it 6 or 7 times in ten; the mace is about even.
- The other way, no pull and the damage kept at the tip, came out about as even (62 / 51 / 53) but loses to a good dagger every time (97) and it's one more wide swing: the hook gives it something of its own.
- Bots, 48 matches: 3.8 takedowns a minute held (was 3.7; axe 4.0, dagger 4.3). Whole matches, 60: 6.28 min, Hearths out 2.38, takedowns 143, wins 21/24/15 (0.15.0: 6.39, 2.45, 147, 17/19/24).
- No line in the game describes the scythe, so there was none to change.

**Every weapon gathers at the same speed** (same version). Connor: "Right now the daggers are the best at getting materials ... can you balance it out for all the weapons". A hit used to give the same whatever you swung (the axe double), so it went by swing speed: by the numbers, 27.6 wood a second with a dagger, 9.1 with a mace. Now a hit is worth its own swing (`swingTime`, nature.js, worked out from WEAPONS): about 17 wood or 13 stone a second with anything, fists too (`gather.time`: 3.7 s a tree). A tree still gives exactly 64 and a rock 48; what's left over from a hit goes on your next one, so the number that pops up can differ by one from hit to hit. The bow gathers nothing, as before.

- The axe has lost its double gathering; it still breaks walls twice as fast. Builder bots no longer take one just to gather (axes held 19% of the time, now 7%).
- 60 bot matches: 6.39 min (6.28 before), Hearths out 2.33 (2.38), takedowns 143 (143), built 175 a match (177), wins 16/25/19. From the first seat table, stone walls 29 a match (36), towers 4.5 (3.9).
- New check: `gather_check` (each weapon timed on a tree and a rock, within 4% of each other).

**Swinging out of a run** (same version). Connor: "the sprinting and then hitting doesn't work very well in game I know it could be player error". It wasn't: pressing attack cut you from 112 px a second to as little as 28 (axe) there and then, so against someone running the axe and mace never landed from any distance, and the scythe only from 19 px of its 36. Now a swing that starts out of a real run keeps going at 1.4 times walking speed (`fighter.carry`, `act.run`) until it has landed, then slows you as before. Only forwards (within 60 degrees of your aim), and never swing after swing: you have to run again.

- Chasing someone who runs, it lands from: fists 21 px, dagger 24, sword 30, spear 40, axe 27, mace 24, scythe 33: about each one's own length. `weapon_check` holds it there.
- Duels between made-up players moved by a few points either way. 60 bot matches with all of this in: 6.38 min, Hearths out 2.37, takedowns 142, wins 15/23/22.
- A page from before this, online, doesn't expect the extra speed: you'd see small corrections as you swing out of a run until you reload.

**Bots that shut themselves in.** `sim_check` found 3 bots stood still. They had put a building in the mouth of a gap cut into a forest, between the trees and it, for good. An old bug (1 in 64 matches before, 9 with the new gathering); now they cut their way out (`cutOut`, bots.js): 1 in 64, and that one was hacking at a door.

`sim`, `net`, `mech`, `weapon`, `feel`, `siege`, `xp`, `gather`, `lag`, `walk` and `gun` pass. `lag_check` now allows for a wall built across the way as you walk off a mortar (it met one). On the final 0.16.0 build all 36 checks pass, the online ones against the local server too, with a page from 0.15.0 and one from before the Mortar.

## 0.15.0 (live 25 December 2026, until 0.16.0, Worker 7808f00a-14c5-42eb-9da1-bc2eb261c717; the way back is 0.14.4, Worker 5ca504b4-46d8-4222-bdea-713c7db0473c: `npx wrangler rollback <id>`): the mace and the scythe

Connor: "mace that dose more damage hiting cancing a sprint and it has splash dammage and give an idea for syths", then "yes" to building both as described. (Earlier the same day a mace was trashed: "you can just weapon swap". This one's bonus is only on someone sprinting, and what it stops is the sprint, not their walking or rolling: at most one dagger hit fits in before they can run again.)

- **Mace**: 32 a hit, slow (0.88 s) and short. On someone sprinting: half as much again, and no sprinting for 0.8 s (`tripT`). Everyone else within 26 px of whoever it hits takes 40% (`splash`). A ring on the ground as wide as the splash, no bits off anyone.
- **Scythe**: 32 at the outer half of its reach, 22 closer in (`tip`, `near`), a wide slow sweep, and it pulls a few pixels instead of pushing.
- Both come from the armory, chests and crates; bots use them. Walls: like a sword.
- **An older page** can't draw them: PAGE is 3 now. A match someone joins on one has neither (`noNew`: an axe and a spear instead). A page from 0.13 on keeps its mortars (`oldPage(m, pg)`). **So the Worker and the page go out together.**

**Balance.** Duels (`duels.mjs --players`, 150 rounds a pair, made-up players new / okay / good). The mace wins 62 / 58 / 48 in a hundred against the other blades: best against the sword and the axe, hopeless against a good spear. The scythe 54 / 48 / 52: beats the spear, loses to the dagger. At 31 damage instead of 32 both take five hits rather than four and fall right off. In bot matches (48), takedowns a minute held: axe 4.0, dagger 4.0, scythe 3.7, sword 3.6, spear 3.5, mace 2.9 (bots don't pick sprinters out for it: people will do better). Whole matches, 60 each, 0.14.4 then this: 6.28 and 6.39 min, Hearths out 2.42 and 2.45, takedowns 139 and 147, wins 23/16/21 and 17/19/24.

**The screens** (Connor: "make sure it looks good and dosn't clip on moble", "look over the ui and be sure it look uniform"): seven weapons fit in one row at the armory and on the death card, on every screen `hud_check` has. Also put right: "Upgrade" spilled out of its button on phones; messages showed through the death card (on a phone they wait, on a computer they sit lower); chat lines lay on it on the shortest phones; the takedown feed ran under it on the narrowest. `hud_check` looks for all of those now, except the text in the Upgrade button.

The privacy page says where the lobby chat's lines go.

New check: `weapon_check`. All 35 checks pass (the online ones against a local server, with the mortar one too); `land_check` missed a fade with two others beside it, and passed alone. Not tried on a real phone, nobody has listened to `reap` and `smash`.

## 0.14.4 (live 25 December 2026, until 0.15.0, Worker 5ca504b4-46d8-4222-bdea-713c7db0473c; the way back is 0.14.3, Worker 645d2700-f1f2-4206-a938-fe0297df2736: `npx wrangler rollback <id>`): your party can chat in the lobby

Connor: "The game needs a chat in the lobby", and on 25 December "send it". Only while someone else is in your party: the last few lines and a line to type in, bottom middle on a laptop, bottom left on a phone (at the top while you type, clear of the keyboard). Your party only, nobody else; it goes through the room the party already has, so nothing in the rules or the server changed. Settings > Chat off hides it. The lines go when you leave the party. A sound when someone joins your party (`partyJoin`, three notes up), leaves it (`partyLeave`, three down), and for a line sent and a line that comes in (the match chat's); none when everyone goes off to a match or comes back from one. (Connor: "and sound effects when a player joins and leaves and chats". Nobody has listened to them.) New check: `party_chat_check` (two pages, against a local server). All 34 checks pass (the online ones against a local server); `chromebook_check` missed one roll on an earlier run with others beside it, and passed on this build. Not tried on a real phone.

## 0.14.3 (live 25 December 2026, until 0.14.4, Worker 645d2700-f1f2-4206-a938-fe0297df2736; has 0.14.2 in it; the way back is 0.14.1, Worker 9bb036e4-4093-47b6-b14b-a3308be81a8f: `npx wrangler rollback <id>`): building by thumb, a smoother start, solid crates, turrets with some fire in them

- **Build buttons on a phone** (Connor: "the buttons for building aren't as responsive as I want them to be"). They waited for the browser's `click`, which only comes when the finger lifts, not after it slides, and never for a second finger: with a thumb on the stick, tapping a card did nothing at all. Now a card takes the finger going down, the other panels the finger coming up on the same button (`presses`, hud.js), and the gaps between cards belong to the cards. `touch_check` tries each case.
- **The Golem's card shows its materials** (Connor: "the golem has percentage instead of materials on mobile"), stacked beside its picture so the card stays the size of the others.
- **Sprinting costs stamina again** (Connor: "at least make it slowly drain"). Free out of a fight in 0.14.0, on purpose; now 7 a second there (`sprintEasy`: about 14 s of running), 20 in one, as before.
- **Supply crates are solid once down** (Connor: "I don't want players cliping through supply crates"). Like a chest: `map.prop`, now sent online too. They land on the middle of a tile with open ground all round if there's any near, so they never plug a doorway.
- **Balance after those two** (Connor: "retest the game"), 60 bot matches each way: 6.35 min, now 6.28; Hearths out 2.58, now 2.42; wins by team 21/19/20, now 23/16/21; takedowns 141, now 139. Someone stood inside a crate 275 times (looking twice a second), now 0. Bots hardly run low: people will feel the sprint, bots don't.
- **Turrets** (Connor: "aren't very interesting they lacks sound effects and particles"). Its fire burns low after a shot and gathers again, drawing sparks in before the next; a flash, sparks, smoke and a ring as it fires; a ball of flame with a long tail thrown high; a proper burst. Three sounds: `turretCharge`, `turretShot`, `turretHit` (nobody has listened to them). What it does is the same. It only gathers for a shot after its first.

**Chromebook** (Connor's: a Samsung, Intel Celeron, 4 GB. "in the beginning of a match you get down to 15 frames per second", "it did drop down to like 15 … two golems and a bunch of players trying to raid"):
- **The start.** Two things were being made while you played. The ground: a whole square of it every frame; now half the work for the same pixels (every pixel compared, three lands, and after trees fall), nearest you first, a strip at a time in what the frame has left over. And about 2,000 small pictures of the fighters, mostly 5 to 12 s in, right when the first fight starts, 12 at a time whenever somebody first rolled; now nearly all made during the count-down (`makeFaces`). Slowed 6x, frames in each of the first three seconds, two runs: 11 19 21 and 15 26 40; now 27 46 51 and 24 47 50.
- **Big fights: not shown to be faster.** Weapons in hand were over half of all the drawing in one (874 calls a frame, now 520): each way of holding one is now drawn once and kept. That should help a weak graphics chip, but on this machine, which has none, work a frame is the same (`bench_view --mechs`: within its noise, if anything 1 ms more). What holds his Chromebook back in a fight isn't known: **ask him for the breakdown (tap the frames counter, Copy) from a fight.**
- `?draw=cpu` on the address draws with the processor instead of the graphics chip: to try on a real Chromebook, not a setting.
- New tools: `tools/start_trace.mjs` (frames a second from the first moment, what the long ones were spent on; `--fight`: a raid with two Golems), `frame_trace.mjs` (the browser's own work too), `threads.mjs` (every thread, sound included), `calls.mjs --fight`. New check: `feel_check` (crates, sprinting).

**Checks:** all 33 pass (the online ones against a local server). `panel_check` failed once on fade timings with two others running beside it, and passed three times alone. `mech_play_check` looked for the fire blast sooner than it can go off, on 0.14.2 too: it waits for it now. Drawn by the old code and the new (`compare_view`, brought up to date), 34 of 40 moments are the same and 6 differ by a pixel or two at the edge of a weapon.

Not tried on a real phone or Chromebook.

## 0.14.2 (built 25 December 2026, went live as part of 0.14.3): your party's names at the start of a match

With friends in your party, their names on the "You're on RED" band stacked in a crooked column: `.party` is also the lobby's grid. Now they're in the line with the rest (one rule at the end of style.css). `hud` and `play` checks pass; nothing else changed since 0.14.1.

(The lobby chat that waited here is in 0.14.4.) A trident and a mace were asked for by Connor's brother: Connor said no.

## 0.14.1 (live 25 December 2026, until 0.14.3, Worker 9bb036e4-4093-47b6-b14b-a3308be81a8f; the way back is 0.13.1, Worker 30ada1f9-76b6-4f41-a827-76e77a01d77d: `npx wrangler rollback <id>`): the lands have no names

Connor: "I don't really want them to have names". Greenwood, Frostfell and Sunscar are gone from the start of a match and from Playtest's map picker (Grass, Snow, Desert); the lands themselves are as they were. Everything else is 0.14.0, below. `land`, `hud`, `play` and `panel` checks pass on it.

## 0.14.0 (built 25 December 2026, went live as part of 0.14.1): armed sooner, on the road faster, falling costs less

Connor asked for a session "going over all the concepts of the game … in an effort to make the game more playable and fun". Measured first, from one seat (`tools/seats.mjs`, new: how long a life lasts, time with nobody near, what each weapon does a minute, how long buildings stand, where coins go). Bots only, plus one match watched on a laptop and one on a phone screen, with a bot in the player's seat.

**What hurt most, and what changed** (before: 48 matches; now: 32 on the final numbers; most of these differences are clear, those marked ~ are within chance):
| | before | now |
|---|---|---|
| time with bare fists | 32% | 26% |
| coins earned that were lost by falling | 63% | 43% |
| fort to fort, sprint held | 11.8 s | 10.0 s |
| dagger, takedowns a minute with someone near (sword 3.6) | 2.3 (fists 2.4) | 4.2 (sword 3.5, fists 2.4) |
| walls worn (under 70%) at the end | 9% | 4% |
| ~ ahead halfway and won | 52% | 34% (even teams: 33%) |
| Hearths out a match | 2.06 | 2.72 |

- **The Armory arms everyone at once** (`armTeam`, build.js). When one went up, 4.8 of a team's 6 stood there empty-handed until they walked over or fell. An upgrade makes the weapons people already hold better too.
- **Sprinting is free out of a fight** (`CFG.fighter.calm`, `calm` in combat.js): nobody has hurt you, nor you anybody, for 5 s. Bots are with nobody near for half of a match, and that hardly moved: they don't sprint more. It's people who'll notice.
- **A quarter of your coins spills when you fall**, not half.
- **Assists**: 10 coins and a line to whoever did 45 or more to somebody in the 8 s before a teammate finished them (`_hits`, `coins.assist`), and 4 XP each at the end (a takedown is 10, as before). No points. 4.3 a match for a seat, against 7.7 takedowns (from 20 damage it was 7.8: too many, Connor: "not too crazy"). **XP is still balanced** (his ask): a win pays 445 (426), last place 251 (236); after 1000 matches levels settle at 15.6, 20.7 and 30.3 for winning 20, 33 and 50%, against 14.8, 19.3 and 29.2 without them (20 bot matches, same sum both ways).
- **The Mortar**: a shot every 4 s (5), and whoever is at it takes 30% less (`cover`). 1.22 shells a turn, now 1.45 (12 matches). Two in three still get broken; more health for it (700) made no difference.
- **Weapons, all of them** (Connor: "Remember that the dagger hits faster", "take into account the dynamics of player misses and how each weapon works"). `tools/duels.mjs`, new: every pair one against one, fought by made-up players at three levels who see late, misjudge aim and distance anew each swing, back off, hold a spear at its length, stay close with a dagger, roll from what they can see coming. How far off they are is a guess, not measured from people.
  - **Dagger 13** (10). If everything lands it has the most damage a second (44.8), but it has to get in past longer weapons that shove it back out. In duels it beats the sword 23, 28, 43 times in 100 (new, okay, good player); at 12 with more reach it was 8, 12, 12.
  - **Axe**: swing 0.96 s (0.92), shove 150 (230). It led everywhere: each hit threw you out of reach before you could answer. Dagger against axe 17, 47, 93 (8, 7, 17): forgiving in new hands, beatable by good ones.
  - **Spear**: 0.64 s (0.60). A good player's spear beat a sword 87 to 97 times in 100, now 80. A good spear still beats an axe nearly always: it's the answer to it, the axe is easy to see coming.
  - **Sword, bow, fists**: as they were. On endless empty grass nobody catches an archer who shoots and runs (100 in 100, even begun at arm's length), but matches have walls and teammates: there it takes down 1.4 a minute and falls 1.1. Tried and taken out, as they hardly moved it: a blow that spoils a draw, no sprint while the bow comes down.
  - In matches, takedowns a minute with somebody near: dagger 4.2, axe 3.9, sword 3.5, spear 3.4 (0.13.2 with the bots' old pause: dagger 2.3, sword 3.6). **The bots' breather after a swing is now as long as the weapon is slow** (`holdT`, bots.js): it was the same for all, which made a quick weapon useless to them and hid all this.
- **Mills mend wood, quarries mend stone** (`BUILDINGS.mend`, `mend` in match.js): a tenth of its health with every payout, to every piece nobody has hit for 8 s. Never a Hearth. Few walls are worn at any moment (they're broken or untouched), so this is about seeing your fort recover, not about balance.
- **Tried and taken out**: health and stamina for a takedown, stamina back for a clean roll. Connor: "Try not to make it too gimmicky", "a clean roll costs as much as a panicked one. I'm actually fine with that".

**The fire in the Mortar** (Connor: "get rid of the weird fireball … unless you can animate it better", then "you can have fire animated in it, just make it to where it looks better", "make sure the fire doesn't clip the barrel"). A cold iron bore after a shot, warming; a shell hops in from the pile; then real flames (the Hearth's) burn down in it until it's fired. `mortarFire` (art.js) cuts them to the mouth at every tilt: behind the near lip, out of the top. Whoever is at it still has the seconds on the button and the ring that fills.

**Hats in the menu** (Connor: "some areas where hats don't move with the character whenever you rotate them"). The feather goes round the head, the iron helm keeps its steel and nose guard side on, the horned helm's horn no longer looks like a cone, the hood has no ears. And you turn all the way round, eight ways: it jumped from your back to your front (`VIEWS`, lobby.js).

**Checks**: all 26 offline ones, `smooth_check` on its own, and save, online, friends, matchmaking and rejoin against the local server, all pass on this build. `gun_check` counted shots for the old 5 s reload; it now works the count out from `mortar.every`. `land`, `mortar` and `panel` time real seconds: they failed while something heavy ran beside them and passed alone. Everything here was measured with bots and made-up players; **nobody has tried it on a real phone.**

## 0.13.2 (built 25 December 2026, went live as part of 0.14.1): Sound and Music each do their own thing

Connor: "the music and sound button dont work sepperatly". Sound off turned the whole output down, the music with it (`setMuted`, audio.js). Now it's the effects and the world around you only (`fxLoud`: A.fx, A.amb), in the pause menu and in Settings; the music has its own button, as before. **M** still silences everything, and again brings back what was on (`hush`, main.js). `sound_check` listens to each of them; it fails on 0.13.1.

`tools/try.mjs` (new): what a number does, over whole matches, next to today's: `node tools/try.mjs "BUILDINGS.mortar.dmg=120"`.

## 0.13.1 (LIVE since 25 December 2026, Worker 30ada1f9; back to 0.13.0: `npx wrangler rollback 8d3c5142-2018-4ab0-88c3-e3da649bcc07`): the Mortar hits harder, mills and quarries help whoever is short

**The Mortar against what's built.** Connor, passing on a player: "morters need building damage buff", "take with grain of salt" (25 Dec). Measured first, and the player was right.
- **What was wrong:** somebody alone at a mortar 150 to 200 px from a real fort (2.5 minutes in, defenders and all, 30 forts) got off 2.4 shells in 10 s before they were killed or it was broken. A wooden wall took 3 shells and stone 8, so in 60% of tries nothing broke at all. An axe opens stone in about 14 s; a mortar needed 36.
- **Now** (`BUILDINGS.mortar`, data.js): 125 to walls and doors of wood, 112 to stone, 150 to buildings (90, 75, 110). Shells right on it: wooden wall 2, stone 5, watchtower 7, armory 8. A Hearth still takes nothing.
- **Measured, before and now:** breaks through in 40% of tries, now 73%; the first piece after 11 s, now 6. With the shooter never dying (18 forts, 60 s) a fort loses 9%, now 10%, at worst 26 and 27%: the mortar itself gets broken. 125, 140, 180 was hardly better (77%).

**The Mortar against people** ("they should proly do more player damage considering how easy they are to dodge"): 95 in the middle, 40 at the rim (60, 30). The ring shows when the shell goes up, 0.8 s before it lands, and walking clears it in 0.6 s (sprinting 0.4), so one that lands has to count. Never full health (125) in one: `gun_check`. The ring, the reload and the reach are as they were. Bots, 48 matches: takedowns 2.2 a match, now 3.4 (of about 155); 110 and 50 gave 3.8.

**Mills and quarries** ("the producers are still lacking"): **double to whoever holds under 100 of it** (`BUILDINGS.income.low`, `more`; the payout's event lists them, so the number over your head is what you got).
- Chopping gives about 17 wood a second and a mill 1, so it never felt like much; but more for everybody only spills over full packs (0.12.2). Half the players hold under 100 wood and 79% under 100 stone, and that's who is building.
- A player a minute, from the machines: wood 38, now 47; stone 30, now 44; as much spilled as before (10%, 11%).
- **They already mattered to a team:** one that gets no payouts won 10 of 60 (20 would be even), now 9.

**Hearths have 360 health (400).** With the rest in, forts held better: 1.57 went out a match against 1.79 (144 matches each, ± 0.07), the wrong way for "actually break the fort". At 360: 1.78.

**Checks:** all 32 pass (the online ones against the local server), and one payday watched in the real page. Nobody has tried it on a real phone yet.

## 0.13.0 (went live 25 December 2026, Worker 8d3c5142; back to 0.12.2: `npx wrangler rollback d6bc6bb5-1715-467e-9cb9-70f3183d79e0`): teammates break in with you, better doors and Outposts, a leak

Connor: "Make teammates actually break the fort when I push in, and work on making them more intelligent", "and more human like" (25 Dec).
- **A push is a squad's job now** (`follow.js`: who comes; `squad`, `push`, `pushAt`, `pushCamp` in `bots.js`: what they do). Up to four come, the guard too, each 0.6 to 3.4 s after they notice; the builder stays home unless they're all you have (in Duos nobody ever came). They come to your side, not to the fort one by one; one keeps the defenders off, the rest break what you're hitting; with a way in and three of you there they rush the Hearth. One with 100 wood and 60 stone puts up an Outpost outside, so the fallen are back in seconds; back at an armory they take an axe. With you down they meet out of the towers' reach. The guard turns home if their own Hearth is under 75% and being hit.
- **What was wrong:** they came one at a time, met three defenders alone and lived 6 s; and one with a firebomb ran off to the leading team's fort.
- **Measured** (a stand-in player who hacks at the walls, falls and comes back, 90 s, mid-match): teammates' damage to the fort 1337 before, about 2,490 now; pieces broken 4.1, now 6.7; the Hearth out in 23% of pushes, now 29 to 46% (two runs of 24). Tried and worse: everybody on the defenders first, nobody on them, only through the wall.
- **Between pushes** (`backUp`, `withPlayer`; only a real player's own team): up to two within 300 px turn on whoever is hitting you, 0.2 to 0.8 s after it starts; the two nearest go home when the Hearth is hit; one tags along for 12 to 26 s, never quite the same distance off, then does something of its own. Their aim and dodging are as they were.
- **Whole matches** with the stand-in as a normal player: won 31% of 240 with the new behaviour and 34% of 180 without: no measurable difference in who wins (33% is even). (The first runs said it cost matches: the stand-in was picking up the teammates' habits itself. Only `ctrl: 'bot'` does now.)
- `follow_check` is new: 30 matches on all cores (40 s). The old one looked at 4 and was a coin flip.

**How hard it is** (Connor, 25 Dec: "this game is hard lol"; "dont rig it"; "make the bots match the difficulty of the XP that you're at. So newer players can actually get an easier game. Not significantly easier"; with other people in the match "average that out"; "if someone's getting their butt beat, then make the bots slightly looser. But only slightly"). He'd like to win 30 to 40%, but not by tuning to it.
- It already went by the average level of the people in the match. **What was wrong:** from level 8 the other teams' bots were halfway to "hard" while your own stayed at normal. Now your own keep up (`byLevel`, `skillFor`).
- The drift during a match was up to 0.9 of a step either way, now 0.3 (`DRIFT`).
- Whole matches with the stand-in, 120 each: at level 10 it won 15% before and 29% now; at level 1, 33% now. 33% is even with three teams.

**Bots with eyes and hands** (Connor: "there is no input delay with bots … a little bit more natural while not … super slow"). `seen`, `hands` in `bots.js`: they fight where you were about 0.16 s ago, guessing on from how you were moving, so a sudden turn makes them miss; they keep to a direction for 0.08 to 0.18 s in a fight; an arrow or a new job takes a moment (a new job only when they're standing: a short stop in mid-walk looks like lag, and `lag_check` caught it). All bots alike. The Golem's slams keep the delay they had.

**The ground you stand on in the menu** (Connor: "the pedestals overlap and it looks dumb"): one land's ground faded out over the next one's. Now the new one spreads out from under your feet, each spot one or the other (`spreadOver` in `lobby.js`).

**Checks:** all 32 pass (the online ones against the local server). Nobody has tried it on a real phone yet.

**Doors** (Connor: "they kinda suck at placing doors", "making sure that you don't place doors that are obstructed"; and not by the shortest walk, "humans don't think about things like" that). `doorSpot`, `doorFits`: in a straight bit of wall with two clear tiles in front and behind, a front door facing the middle and a back door well away from it, and nothing is built in front of one later. In a closed ring: 1.98 doors (1.06 before), 93% lead from inside to outside (82%), 98% clear. Auto-lock prefers a clear spot for yours too. `node test/door_check.mjs`.

**Outposts** (Connor: "the bots like to put the out post close to the base whith is dumb"): three fifths of the way to the enemy they're after (or the leader), 38 tiles from their own Hearth instead of 16 (`findSpot`).

**The menu's ground jumped** when you swapped modes, 11 to 20 px, for up to a second: the Invite button was made anew each time and the ground measured before it was back in place. Now nobody on the stage is redrawn unless they change (`drawParty`, `placeStage`); `panel_check` watches every frame of a swap.

**The page got slower the longer it was open** (Connor: "my game started to lag on my pc"; the live server was fine: 20 updates a second, evenly, 19 ms). `body.js` kept every look it ever drew, up to 300 pictures each, and since 0.12.0 the lobby brings 18 new faces every 16 s: 7,800 pictures became 15,600 in 45 s in the lobby, and it never stopped (now about 2,800, and flat). Now the 40 looks seen last are kept, and the match behind the lobby doesn't draw ahead (`newFaces`). Not proven to be what Connor saw. Any new cache that's keyed by a look, a name or a match needs a limit.

## 0.12.2 (went live 25 December 2026, Worker d6bc6bb5; back to 0.12.1: `npx wrangler rollback 57384e09-faea-4583-9760-d11ff660d36f`): mills and quarries pay more

Connor: "the resource gathering part of it, the machines … don't really help a whole lot. Just make sure it's balanced, but push an update by yourself that involves buffing those maybe a little bit." (25 Dec)
- **A Lumber mill pays 10 wood (was 6), a Quarry 8 stone (was 4)**, to each living teammate every 10 s (`BUILDINGS.income` in `data.js`). Costs, health, points and the limit of 2 each are the same. Their tips in the build menu now say the amount, and `sim_check` fails if the words and the payout differ.
- **Measured in whole matches, bots only, 3 teams of 6.** What a player gets a minute from the machines: 22 wood and 14 stone before, 34 and 28 now (by hand: about 33 and 13). Stone walls built a match: 32 before, 36 now (28 matches, so not much more than chance).
- **Balance:** one team got no payouts at all, 56 matches each (even would be 19 wins). It won 20 at 6/4, 16 at 10/8, 9 at 12/8. So before, machines made no difference to who won; now a small one at most. Kills, Hearths and match length stayed the same.
- **Not higher**, because packs hold 300: at 12 wood 15% of it is lost to full packs, at 18 wood 30% (10% now).
- All checks pass but `follow_check`, whose "a push should break more of that fort" is a coin flip on its 4 matches, and not from this change: over 40 matches each, a push broke 2.20 pieces against 2.52 at home in 0.12.1, and 2.17 against 1.88 now (both within chance). Any 4 matches fail it 63% of the time in 0.12.1, 45% now. Teammates do come (2.7 against 1.3), they just don't break more. The check is as it was: either the bots or the check should change.

## 0.12.1 (went live 25 December 2026, Worker 57384e09): a menu fades out whole

Connor: "it very quickly turns into a half menu … I just want it to fade back to normal". Closing took the panel's name off at once, and its width goes by its name, so Customize and Crates shrank from 560 to 380 px on their way out. Now it keeps its name, size and cards until it has faded (`open` in `menus.js`). `node test/panel_check.mjs`.

## 0.12.0 (live as part of 0.12.1; a real sign-in saving progress is still to be checked): progress saved to accounts, a snowy map, crates with filler, less drawing

Connor: "Save progress to accounts" (25 Dec). Signed in, your level, XP, crates, skins, records, challenges, tutorial and look are kept on the server too.
- **The game still plays from the browser's copy** (`Records`, `Settings.look`), signed in or not. `cloud.js` joins it with the account's when the game opens, 2 s after anything is saved, and when you come back to the tab. No answer: it tries again, 15 s and then longer.
- **Joining** (`shared/save.js`, `mergeSave`): the browser remembers the copy it last shared (`arena.sync.v1`: owner, rev, base, pend). What it did since is added to what the server has now, so a phone and a laptop never overwrite each other. A level both gave a crate for counts once; the same skin on both gives a crate back. A first sign-in takes the better of the two, never both lots of crates.
- **The server** (`/api/save`, `saveApi`, table `saves`, made by itself): each save has a number, and a page that started from an old one gets the new one back to join first. `ids` tells a page whose answer got lost that its save did arrive. `cleanSave` lets only what belongs in through. It can't check you won those matches: the page counts them.
- **Another account on the same browser** gets its own; the first one's waits in `arena.save.<name>`.
- **Deleting:** Delete my online profile takes the save too, and a page open elsewhere doesn't put it back. Delete saved data clears only the device. `about.html` (privacy) says all this.
- `node test/save_check.mjs` (needs the stub server): 300 random histories on three devices with lost requests and answers, then real browsers.
- **The crate menu** (Connor: "Don't show the rarity rates in the crate menu it looks too cluttered", "only show what you have in your inventory and of course it's rarity"): only yours, the rarest first, each with its rarity. The odds are in `SKIN_TIERS`, and above.

**Frostfell, the snowy map** (Connor: "a snowy map first then others"). The match's seed picks the land (`map.land`, a third each with the desert below; Playtest has a Map row to choose). Same forts, roads and rules; in the snow a pond is frozen but for a hole in the middle, so you can walk and build on it.
- The ice is the SAND tile, and the server sends every page the tiles, so a page from before 0.12 plays on it too (it draws grass and sand).
- `client/land.js` holds how each land looks: ground colours, the small map, snowfall, footprints (6 s, never those of somebody hiding from you). Trees, rocks and bushes ask it in `art.js` (`treeKind`: two pines to one bare birch). `body.pale` puts something dark behind the numbers at the top.
- **The next land:** colours in `land.js`, its trees in `art.js`, details in `terrain.js` (`snowBits`, `sandBits`), a name, and its id in `LANDS` in `map.js`. `node test/land_check.mjs`.

**Sunscar, the desert** (Connor: "Just make one more map"). Laid out exactly like the green, so only the looks differ: palms and cacti (a cactus for every two palms), red sandstone, dry bushes, a green oasis round each pond, sand blowing across, footprints, its own step (`stepSand`). Every match's woods, ponds, ruins, roads and chests were already random ("maybe make the maps randomized"); now the land is too.

**The lobby goes round the lands** (Connor: "the menu can transition from each map cinematically. In the background blur"). Every 16 s the match behind the lobby melts into one on the next land over 2.8 s (`nextLand`, `soften` in `main.js`), and the ground under your fighter with it (`drawStage`).

**Rarer crates** (Connor: "a new crate on every level I feel like you'd very easily unlock everything"; then "Just make crates really occasional and it's okay if that means that all of them have a skin in them"). One every 5 levels (`CRATE_LEVELS`) and one for every 7 days, any days, you finish all three challenges (`CRATE_DAYS`, `Records.days`); before, one a level and one a day. Always a skin you don't have. (Small prizes in most crates, and shards towards a sure skin, were tried first and taken out: they looked unfinished.)

**Simpler menus** (Connor: "Make sure the menus stay relatively minimalistic. It keeps the games looking more finished", "Make sure the crates and their unlockables are all in the customizable section. And the crate section is just for opening"). Crates is a crate, how many you have, and Open. Customize has everything you can wear: four tabs of clothes, four of skins (`skinTabs`, `skinTab` in `crates.js`). The Collection box, the counts on tabs and the extra tips are gone (Your progress has the next unlock); How to play is a line or two each. Keep new menu text this short.

**No more building skins** (Connor: "Why do I still see the buildings tab", "I thought we got rid of those"). They went live in 0.11.0 and never should have stayed: buildings are plain for everybody, 39 skins are left, and each building skin somebody had turns into a crate (`menus.js`). `SKINS.build` stays in the list, empty: a look's skins go by their order, on older pages too.

**A bot with only a bow stood still for the rest of the match**: sent to break a Mortar, it found a bow no use there and was sent again, for ever (`onlyBow`, `bots.js`; since 0.10). `sim_check` found it.

**Less drawing** (Connor: "optimize mobile/Chromebook performance"). `tools/calls.mjs` counts a frame's drawing calls and who makes them; `tools/profile.mjs` shows where the script's time goes. Calls a frame: 227 to 154 on green, 309 to 130 on snow (an earlier build of 0.12.0) (snowfall and footprints were a square each). The ring round a safe Hearth, glows and small shadows are pictures made once; trees are found by number, not by a name put together each time. In `bench_view` it's level with 0.11.1 on both: the gain should show on a weak graphics chip, which can't be measured here.

## 0.11.1 (LIVE since 25 December 2026, Worker 46af781c): small fixes

- Wood and stone paid out together no longer print over each other (`income`, main.js): wood on one line, stone under it.
- **The Mortar's colours** (Connor: "The mortar does not match the color scheme", "If it has to be flame then do it"): it was purple and pink. Then "It can be artillery alike", "No", "Regular mortar" (so the Mortar is let off "weapons on machines are magic, not guns"; the Golem isn't). Now a short, fat, banded iron barrel with the team's band, tilted up on a timber bed, two shells beside it, an iron shell trailing fire, a fiery burst with no beam of light, and a rolling boom with no glass or chimes: its mouth, shell, blast and icon use the turret's ember colours (`STARRY`). Rings: an enemy's red, your team's gold; aiming, bone, gold with an enemy in it. The map flashes an enemy one orange.
- **Its firepower** (Connor: "I don't want the fire power to be too like weak looking"): looks only, the damage is the same. The blast fills its ring (it was smaller than it), throws fire up over it, four more go off round it, the ground stays burnt for 5 s, a bigger flash at the mouth, more shake. Made of the pictures drawn once (`fx.booms`), so few more particles.
- **Speed** (`bench_view`, slowed 6x, middle of five): 13.0 ms a frame, 0.11.0 13.0; firing a mortar (`+man`) 17.9, 0.11.0 17.1. All 28 checks pass.
- Build menu: Connor asked "Is the build UI on mobile uniform too". Every cell measures the same (Pixel 7 58 px, iPhone 13 56.7, iPhone SE 49.3). The Golem's gold outline when you could afford it looked like a second picked piece: gone ("ready" stays gold). The hint over your health goes onto two lines on a small phone instead of being cut off.

## 0.11.0 (24 Dec 2026): the Mortar is a building, losing costs XP, spells with life, crates. LIVE (24 Dec 2026)

Live on Connor's "put 0.11.0 live once the crates are in and checked": Worker version `858e8749-4827-4d5f-9871-7811c50c9ddb`, the build of commit 3ee453a. `online_check`, `mm_check` and
`rejoin_check` pass on olympushunt.com. To go back to 0.10.8: `npx wrangler rollback 0ccde996-726b-406a-916a-81142a527590`.

**What Connor said:** "I'm thinking about moving it from a spell to a entire thing that you can build, while keeping everything uniform and even in the building menu", "just make it to where you
can put it anywhere", "you have to use it, and when your player uses it, it shoots with a cooldown", "it can be used as defensive, it can be used as offensive". And: "the armor particle effects
for people, that can probably go", the armor sound "more armory sounding instead of like a bell". And: "once all of it's done will push it in One update", so the Mortar, XP and spells go live together.

- **The rules** (`PIECES.mortar`, `BUILDINGS.mortar`, data.js; `manMortar`, `useMortar`, `mortarReach`, `mortarBurst`, combat.js): 60 wood, 70 stone, 500 health, two a team, no territory of its own. It stands
  anywhere, enemy ground included (`free`, `buildCheck`), but not on the plaza, not by a chest, and not within a tile of a Hearth's own spot (a piece there would stop a Hearth being lit again).
  Your team only, one at a time. It never fires by itself. 52 to 220 px, a shot every 5 s, 0.8 s in the air, ring of 36 px; 60 in the middle, 30 at the rim, 200 to a Golem. **What's built there** (Connor: "it should damage buildings")
  loses 90 (wooden walls, doors), 75 (stone) or 110 (buildings) in the middle, half at the rim: 3 shells for a wooden wall, 8 for stone, 9 for a watchtower. **A Hearth: nothing**, someone has to go in. You can be hit while you're on it and stay on; walking, rolling, Use or a big knock gets you off. Its load belongs to the building: getting off and on doesn't help.
- **The scroll is gone**; its share of the chests went to Fireball (`SPELL_WEIGHTS`).
- **Using it** (input.js, "THE MORTAR"; `f.act.type === 'man'`). Phone: walk up, tap Mortar, drag the one big button (all the way out at 100 px, half is half), let go; Leave is beside it. Mouse: E, the ring is under the pointer, click. Keys: J at the target it picked.
  **You see further while you're on it** (`widen`, main.js; `V.wide`, render.js): one step of the pixel grid smaller, so it stays sharp, eased by stretching the canvases for 0.24 s. The view leans to the spot. With a mouse the numbers on the screen let the pointer through.
- **Build menu:** eleven pieces. Phone: the same 4 by 3 grid of equal cells, eleven and Done; Next is a round button beside Place now. Mouse: eleven equal cards in a row, `-` is the eleventh; the old keys are the same.
- **Bots** (bots.js: `gunner`, `target`, `mortarOnUs`, `breakMortar`, `raidMortar`): build one when the fort has the rest, man it when someone's in reach, aim with an error and a reaction time, at buildings when nobody's in reach, take one along on some raids, and go and break one that shells them.
- **The map flashes an enemy mortar** (pink; orange since 0.11.1) for the seconds after it fires, so you can find it, and a line says so when your team is being shelled. "with a mortar" in the takedown line.
- **An older page in the match** (`PAGE` 2; `oldPage`, loot.js): no mortars; ones that stand are taken away and paid back, and the menu says why (`m.noMortar`: on the match, not in its settings, so it can start halfway).
- **Armor:** nothing flies off people when it breaks. `armor` and `shatter` (audio.js, `plate`): a hard clank that's over at once, notes close together instead of a bell's.
- **Headwear and hair at the diagonals** (Connor: "the head turns within the helmet looking straight at you"): `styled` (body.js) used the straight-on drawing there. Now the nose guard, cheek
  plates, horns, feather, crown's gem, headband knot, hood, ponytail, bun and mohawk turn with the head. `tools/sprite_sheet.mjs` draws every one of them from all views, mirrored, on both bodies (`hats.png`).
- **To try it:** Playtest, "Full pockets: On" (new): everyone always has wood, stone and coins.

Measured (simulation and this machine's emulator; not the feel in the hand, the sounds in the ear, or real people):
- `gun_check` (new), `mortar_check`: lands on the ring to 0.1 px at all of 220 px, finger never nearer the edge than 15 px, ring and you on the screen, on three phones. Online, 120 ms away: up 34 ms after the click. The live 0.10.8 page in a match with this one: no errors, no mortars.
- Bots, 16 matches, a match: 4.2 built (2.1 away from home), 15.9 shots, 11.8 people hit, 1.9 takedowns of 150, 2.4 broken. Hearths out 2.06 a match (0.10.8: 2.16); a stripped fort 1.69 against 0.44.
- Both of a team's mortars on one fort's walls, ten forts each: alone, silenced after 17 s on average, 18% of the fort gone; with four guards 31 s (at most 65), 24 to 32% gone (at most 56%).
- Somebody alone at a mortar 130 or 210 px from an enemy Hearth, shells hurting buildings, never leaving: killed or the mortar broken after 4 to 28 s, 24 times of 24. So no extra limit near Hearths.
- `bench_view`, phone slowed 6x, middle of five: 9.9 ms of work a frame, 0.10.8 9.8; at a mortar with the wider view, three shells and three bursts all the time (`+man`): 13.9. 60 a second in all.
- With 25 walls under every shell, a shell every 0.7 s (far more than a match has): 41 to 58 frames a second, against 39 to 57 for the same shells on open ground: the walls breaking aren't what costs.

### Losing costs XP
**What Connor said:** "make it so you lose xp when you loss", "it doesn't need to be super crazy, like punishing, but it should at least bring them down a little bit".
- `lossXP`, `settleXP`, `quitXP` (progress.js). Last place: 100 + 30 for each level you have. Places between: less (second of three 15 a level, about even). The winner: nothing. What the match earned still counts, so last at level 5 is about even and at
  level 18 about 400 down. Nobody under level 3 loses any, and nobody is taken back under it. Works for two, three and four teams.
- **What's unlocked stays unlocked:** `Records.top`, the highest level reached (an old save starts at the level it has); the lobby and the results go by that (`topLevel`), so UNLOCKED never shows twice.
- **Leaving early counts as last place** (`leaveEarly`, main.js), and the pause menu says what it would cost. A lost connection, a server update or a broken match costs nothing. Closing the tab isn't counted either: it can't be told from a phone closing the page.
- The results show the minus line with why, and the bar goes down. `xp_check` (new). With the average earnings of 24 bot matches, levels settle at about 19, 25 and 37 for winning 20, 33 and 50% of the time (after 1000 matches).

### Spells
**What Connor said:** "there's not enough fireball", "I want spells to be doing a bunch of effects and cool sound effects and particles and explosions", "the blink spell is pretty useless".
- **How they look: `spells.js`.** Each goes by how far along it is and is a few shapes and pictures drawn once (`fx.spells`), not hundreds of particles. Fireball gathers over the hands, leaves with a gout of flame, flies as a comet, and goes off as a flash,
  a pillar, a bloom with four more round it, and burning bits flung out. Mending: a shaft of light, crosses rising. Ward: a dome of gold panes that lights up when it's hit. Frost: the ground freezes and ice spikes burst up. Blink: a rip at each end, copies of you between.
- **Fireball**: gathers 0.26 s and goes where you aimed when you pressed (`act.type === 'spell'`; a roll or swap calls it off and keeps the scroll); 45 damage (was 40), radius 36 (was 30), throws people back. **Blink**: 130 px (was 84), through walls, trees, rocks and
  water, never past a cliff (`blinkSpot`), and a blast where you land: 25 damage and a shove. Bots use it to get into forts, too.
- **Scrolls**: golden chests 44%, supply crates 1 in 3, chests 1 in 6; Fireball over half of them. About 15 picked up a match (0.10.8: 5.6), Fireball about 8 (was 1.4), about half the fighters hold one at some point (was a quarter).
- Seven new sounds (audio.js), every spell its own. Measured for loudness, not heard by anyone yet.
- `bench_view`, same phone, middle of five: 0.10.8 11.2 ms, this 12.0 (60 a second), `+spells` (new: spells going off all the time) 15.3 (57 a second). `lag_check` (new: a Fireball every 2.6 s, 130 ms away): 13 pressed, 13 left, each shown once.

### Chromebooks (24 Dec)
Connor: "Make sure auto aim and everything like that works for Chromebook while not being overpowered", "And all the functions".
- **J** auto-aims as a phone's button does. **Clicking** now gets help too (`aimHelp`, input.js), as a trackpad can't point while your hands walk and click: a blade within 11° of an enemy in reach (40° once the pointer's been left alone half a second), a bow within 5° (10°), and the bow goes 80% of the way and leads by half.
- **How good it is** (`node test/aim_check.mjs`): bow against somebody dodging, 150 px off: J 46%, 240 px off 32%; trackpad 29%, against 27% for a pointer held right on them. Sword beside you: about 80% either way. Pointing away from them: nothing.
- **Fixed:** two fingers sliding swapped weapons over and over (one swap a slide now); a palm on the pad took auto-aim away (it takes 40 px of real movement); after touching the screen, the pad didn't take over again.
- `node test/chromebook_check.mjs`: every key, the pad, a finger, and going between them. Not tried on a real Chromebook.

### Crates (cosmetics): built 24 Dec
Connor: "I wish there were crates that you open"; "Make sure the supply crates have a skins for golem and buildings whenever you make them and skins for fireballs and spell effects"; "sound effects and feedback that is satisfying"; "a good variety of skins"; "maybe there's auras". (Not the supply crates that land in a match.)
- **Earning** (`giveCrates`, menus.js): one for each new highest level, one for all three of a day's challenges. Losing XP and climbing back gives none. A save from before starts with up to five. Never for money, never the same skin twice, never more crates than skins left. `Records`: crates, crated (the level the last one was for), skins (`'golem:3'`), skinsSeen, daily.crate.
- **What's in them** (`SKINS`, data.js): 49. Golem 10, buildings 10, Fireball 10, spell effects 10, auras 9. Five rarities (`SKIN_TIERS`; Connor: "a lot of different rarities so it's like a dopamine hit"): Fine 50%, Rare 28%, Epic 14%, Legendary 6.5%, Mythic 1.5%, shown in the panel. As one runs out, the others share its chance. **Auras are only Legendary or Mythic** (Connor: "The auras need to be rare"): about one crate in 31 to begin with. Saves and pages say a skin by its number in the list, so **add new ones at the end**. Golems and buildings are the usual pictures repainted once each and kept (`dressed`, skins.js): stone, wood and crystal change, the team's colours never do. Fireballs and spells are drawn from a few colours, and some carry little leaves, petals, stars.
- **Buildings and teammates:** Connor saw that skins would clash when several people build one fort. So **only the big buildings wear a skin, each its builder's; walls, fences and doors are shared and always plain**. Everybody sees it.
- **Others see yours:** the numbers go with `look` in hello; `lookFrom` keeps only ones that exist and sends `look.skins` = [golem, build, fire, magic, aura]. A Golem carries its caller's skin whoever gets in (`mech.skin`). The server can't check you own one (nothing about XP is on the server), the same as level unlocks. Pages from before just draw the plain ones. About 1 bot in 3 has one, never better than Rare, none for buildings.
- **Opening** (crates.js, `#crateBox`): three taps, each hopping, cracking and leaking more light; then it swells and hums, 0.7 s to 2.3 s, its light climbing from colour to colour with a rising note, and stopping at the skin's own; then the burst: the screen jumps, a beam in its colour, planks, confetti, buzz on phones, and the name slams in. It's yours before the first tap, so closing the page loses nothing. Calm for people who ask for less motion. Rainbow changes colour 3 times a second and no faster: over a Frost ring more would be a strobe.
- **Speed** (`bench_view`, slowed 6x, middle of five, work a frame; a busier machine than the figures above): 0.10.8 17.6 ms, before crates 19.4, now 17.9; `+spells` 22.3 before, 23.6 now; `+skins` (all 18 in auras and skins, three Golems, spells all the time) 25.0.
- The lobby has a **Crates** button (with how many), and the results screen offers to open one. `node test/crate_check.mjs` (new); `bench_view` `+skins` (new).

## 0.10.8 (24 Dec 2026): the Mortar scroll. LIVE (24 Dec 2026)

Live on Connor's "Put 0.10.8 live": Worker version `0ccde996-726b-406a-916a-81142a527590`, the build of commit 6b91ace. `online_check`, `mm_check`, `rejoin_check` and
`mortar_check online` pass on olympushunt.com. To go back to 0.10.6: `npx wrangler rollback 46b79670-4d00-4ef7-8ea7-38128186794c`.

**What Connor said:** "make a magic morder spell that can alow you to chose where it hits", then "not walls just somthing like a morter you ame". So: a
spell scroll like the others (one use, one at a time, the same chests), lobbed high, and it comes down on the spot you pick. No building, and no wall breaker.

- **The rules** (`SPELLS.mortar`, data.js; `castSpell`, `mortarBurst`, combat.js): up to 160 px off, over anything in between, 0.8 s in the air, ring of 36 px. 60 in
  the middle, 30 at the rim, thrown outwards; a Golem takes 200 (all of it, front or back); buildings and Hearths nothing. Not your own team, not
  you. The page sends the spot with the cast (`I.to`): the rules take only real numbers and hold them to the range and the map.
- **Aiming** (input.js, "THE MORTAR"). *Phone:* drag from its button, the way you drag and the further the further off, all the way at 100 px: that fits under
  the button on a 568 px wide phone. The ring on the ground is the true size, gold with an enemy in it. The other buttons and the numbers fade, the
  view moves so the whole ring is on the screen, and it stays there until the shell has landed (`lobAt`, main.js: it used to snap back, and a shot upwards
  burst under the score). Back on the button calls it off. A finger that rolls as it lifts doesn't move the spot (`steady`: where it was 50 ms before). *A tap:* the
  nearest enemy in reach, half of the way ahead of them. *Mouse:* hold R, the ring is under the pointer, let go; a quick tap of R throws it there; a roll calls it
  off. *Keys only:* hold R to see whom it picked, let go.
- **Being shot at:** everyone sees the ring (red if it's an enemy's) from the moment it's thrown, and hears it whistle down. Bots run out of it if they noticed in time (`dodgeMortar`, once a
  shell): about half of the shells thrown at one coming at you hit.
- **To see and hear:** a flash and a kick, a star climbing with a tail, a beam and a purple burst (`starfall`, `drawShell`, `drawStrike`, render.js); `mortar`, `mortarFall`, `mortarHit`
  (audio.js). Nothing comes off the people it hits.
- **Online:** your shell goes up at once (a ghost, like an arrow) and the server's takes over without a jump.
- **A page left open from before** can't draw a Mortar scroll: one on the ground nearby stopped the rest of its picture. So the page now says how
  old it is (`PAGE`, data.js, in `hello`); with an older one in the match there are no Mortars in it (`oldPage`, loot.js: Fireballs instead), and that
  person gets a line to refresh. **Raise `PAGE` whenever a match gets something new to draw**, and keep it out of matches with older pages the same way.
- **To try it:** `?dev=1` (or five quick taps on the version number), Playtest, "Free scrolls: Mortar": everyone gets one, and another within 5 s.

Measured (simulation and this machine's emulator; the feel in the hand, the sounds in the ear, real people, 120 Hz screens and slow graphics chips can't be):
- `mortar_check` (new), three phones, mouse, keys: lands on the ring to 0.1 px; reaches 160 px with the finger never nearer the edge than 46 px; ring and you on the screen all the while.
- Online, 120 ms away, two pages: up 29 ms after letting go, the other player sees the ring for 0.7 s. `lag_check mortar` (130 ms, jittery): up after 17 ms, never gone from
  sight, 48 ms still to go at the moment it lands. The live 0.10.6 page in a match with this one: no errors, no Mortars.
- Bots in 24 whole matches: 25 Mortars picked up (about one a match), 14 of 23 shells hit somebody, 3 takedowns. Hearths out 2.16 a match (0.10.6: 2.04; the same, within the noise).
- Emulated phone slowed 6x, a crowded fight (`bench_view`, middle of six turns): 18.6 ms of work a frame, 0.10.6 18.3: the same. With three shells and three bursts on the screen
  at once, all the time (`page.html+mortars`): 22.4, so one Mortar is a bit over 1 ms a frame, for a second. The first burst of a match is no slower than the next.
- **`bench_view` had been leaving out part of the picture:** its made-up fires had no `max`, so the flames threw and the rest of the frame (swings, sparks, numbers, bursts)
  wasn't drawn. Matches always have it. Fixed, and it shouts now if a page logs an error. Older crowded-fight numbers from it (13.6 ms and the like) are too low and
  can't be set against these.
- `sound_check` failed one run in two, on the live version as well: it compared two different passages of the tune. It works out the same passage twice now, calm and in a fight.

## 0.10.7 (24 Dec 2026): stronger stone walls. TAKEN BACK OUT, never live

Connor: "buff stone walls", then, on seeing the numbers (a Golem slam: 2 to break one, 4 after the buff), "the wall was fine". So stone walls are as they
were: 550 health, 280 a slam. The whole change (800 health, 230 a slam, bot Golems going round by a door nearby, its tests and what was measured) is in commit
c2e65f0 if it's ever wanted. Kept from it: `mech_check rules` counts the slams that land (2; it counted swings begun, and said 3).

## 0.10.6 (24 Dec 2026): "Drive the Golem!". Was live on 24 Dec, until 0.10.8

Live on Connor's "Put 0.10.6 live": Worker version `46b79670-4d00-4ef7-8ea7-38128186794c`, the build of commit fee5705. `online_check`, `mm_check` and `rejoin_check`
pass on olympushunt.com. To go back to 0.10.5: `npx wrangler rollback c284fe94-6618-4ec9-abf6-039ada362310`.

Connor: 'change it to "drive the gollem!'. The touch button and the prompt beside an empty Golem ("Get in", "Get into your Golem and drive it") and the banner
once you're in ("You drive the Golem!") all say "Drive the Golem!" now. The button puts it on two lines in smaller letters (`#tUse.long`);
`mech_play_check` checks that the words fit it on both phones. Words only: no rule changed.

## 0.10.5 (24 Dec 2026): you climb into the Golem. LIVE (24 Dec 2026; it brought 0.10.4 with it, which never went live by itself)

Live on Connor's "Put 0.10.5 live": Worker version `c284fe94-6618-4ec9-abf6-039ada362310`, the build of commit 73094f8. `online_check`, `mm_check` and `rejoin_check`
pass on olympushunt.com. To go back to 0.10.3: `npx wrangler rollback 53638f15-995e-48e9-87f9-d844aac9a7ca`.

**What Connor said:** "make it so you have to get inside of it after you make it", "let anyone on you team get in", and "im not sure how to keep
stealing from happening within the team thou". Hence: whoever paid has it to themselves for 20 s, then any teammate can take it; a bot never
takes one a person paid for.

- **Bought, it stands there empty** (`raiseMech`, mech.js): `m.golems`, a synced list, each `{ id, empty, by, team, x, y, aim, holdT, mech: { hp, max, boltT,
  wakeT } }`. It's shaped like a fighter nobody steers, so blows, arrows, embers and fire work on it as on any other: loops that mean "everyone who
  can be hit or bumped into" go over `bodies(m)` (physics.js); `m.fighters` is still only the people.
- **Getting in** is "use" (E, or the touch button; it said "Get in" until 0.10.6) within reach of it (`useTarget` kind `golem`, before anything else in reach) → `boardMech`. From
  there it is the Golem of before (`f.mech`). It still comes to life for 4 s from when it was bought; one that's awake already moves 0.6 s after you get in.
- **Whose:** `mechWait(m, f, g)`: seconds until you may get in, 0 or Infinity. One standing empty per buyer. `mech.hold` and `mech.start` in config.js.
- **Its fire** (= its health) keeps for those 20 s, then burns as usual, so one left behind is gone after 140 s. The other teams can break it:
  they get the points as always. Turrets shoot an empty one only with nobody else in range, towers never.
- **Solid** for everybody (also in the online copy: `step`, netplay.js). A bot stuck behind its own team's empty one squeezes past (`slipT`): one left in
  a gate would have shut the whole team in.
- **Bots** climb into their own at once (`golemFor`, `toGolem`), or into one another bot left standing.
- To see: dark eyes and a cold furnace until someone is in it, a gold arrow over it if you may get in, the buyer's name and the seconds if you can't
  yet, hollow on the map, GOLEM at the edge of the screen when yours is out of sight; you hop up into it and it wakes. The roar moved from
  `mechUp` to `mechIn` (audio.js).

Measured (simulation and this machine's emulator; feel, sounds in the ear, real people, 120 Hz screens and slow graphics chips can't be):
- All checks pass on the frozen copy, the online ones against a local server; `sound_check` once missed its music level by a hair (0.0410, wanted
  0.0412) and passed on every rerun.
- Bots climb in 0.1 s after theirs is up (it rises beside them). 40 whole matches: 1.55 Golems a match (0.10.4: 1.45), 85% brought down (82%), 18%
  put a Hearth out (15%): the same, within the noise. 16 matches of `stuck.mjs`: never stuck at home.
- Online, 130 ms and jittery (`lag_check climb`): in it 0.28 s after pressing; leaning on it from all sides, 0 px into it, corrections 0.6 px (p95).
- Emulated phone slowed 6x, a crowded fight (`bench_view`, middle of five turns): 13.6 ms of work a frame, 0.10.3 13.8.
- `smooth_check` "failed under load" for days: on about one map in three its walk ran into a chest. The live version did the same; it was the
  test. It clears the chests now.

## 0.10.4 (24 Dec 2026): a real sidestep, solid swords, Golems that find their way out. LIVE as part of 0.10.5

**What Connor said** after playing 0.10.3: "the walking animation looks kinda odd when strifing go aheave and look up how other Games do it
with their pixel sprites", "the swords get random black lines runing in the middle of them as you walk with them like a shimer", and "the
bots get stuck in the base when they get the golem".

- **The sidestep.** 0.10.3 drew the legs the way you walk, whatever way the body faced: side-on legs under a body facing you looked
  twisted at the waist. Other games keep the hips square to the body: ahead a walk, back the same walk in reverse, sideways a
  shuffle of its own (feet apart, the trailing one in, together, the leading one out), and the other way the same pictures in reverse.
  Sources, studied for the motion, no art copied: slynyrd.com Pixelblog 55; 14Hertz's 8-direction template on OpenGameArt (its
  strafe sheet). Ours: `GAIT` 5 to 8 (body.js), six pictures a stride for each view; `stride` (render.js) picks by the angle
  between the way you walk and the view drawn: under 67 degrees ahead, over 112 back.
- **The mouse held still** for 2.5 s and then a step: the game took you for keys-only and turned you to face the step. Now whoever attacks
  with the mouse keeps aiming with it (`mouse.hand`, input.js); an attack key still means keys only.
- **Swords.** The blade was two one-pixel lines side by side that didn't meet at 52 of 144 angles, so its black outline showed through
  and flickered as it swayed; spear tips too. Now a filled shape (`rod`, render.js), turned in steps of a pixel at the tip and set on whole
  pixels, so its edges don't crawl either.
- **Golems stuck at home.** Bots found the Golem's way with the route-finder for people: a tile wide (it is 22 px), and enemy walls as
  no way through. To a walled fort there was no way, so it went straight, into its own buildings, for good. `golemPath` (path.js) goes by the
  corners between tiles, through what the enemy built (each tile counts 2.5 further), and as near as it can if there's no way at all.
  Bots also don't call one up where it couldn't get out (`golemSpot`).
- New checks: `walk_check` (64 ways to walk and face, the right foot first; the mouse held still; no holes in a blade),
  `mech_check home` (48 full bases, every enemy walled in: 10 didn't get out before, 0 now).
- A trap: render.js already had a `bar` (health bars); a second one of the same name silently won. Look before naming.

Measured (all on this machine's emulator and in simulation: 120 Hz screens, slow graphics chips and how it feels in the hand can't be):
- `stuck.mjs`-style count over 20 whole matches: a bots' Golem stood still 6.5 s of its 41 s (10.2 of 44 before, one of them for 74 s).
- `golemPath`: 0.63 ms in the middle, 1.46 ms at the 95th percentile, 10.6 ms at worst (the first call).
- Golems that find their way out aren't stronger for it: one Turret, 49 charges, the Hearth out in 39% (43 to 47% in 0.10.3); two, 18%. In 40 whole
  matches 1.45 Golems a match, 15% put a Hearth out (17%), 82% brought down.
- Swords: gaps in the blade at 52 of 144 angles before (spears 44), none now.
- `play_check` found a real one: a fighter first seen already walking had no place in the stride yet, and the page stopped for a frame.
  `walk_check` tests it now (it fails on the build before the fix).

## 0.10.3 (23 Dec 2026): facing one way and walking another, without the clunk. LIVE (23 Dec 2026)

Live as Worker version `53638f15-995e-48e9-87f9-d844aac9a7ca` (with all of 0.10.2). Rollback to 0.10.1: `npx wrangler rollback c4af7b15-ad52-4c23-8f18-3c5b2a5b991a`.

**What Connor said:** "make the movment natral ... like you can point you character one way like the golem and it will be able to
move in another", then: "our character will be able to face one way while walking another well thats just that thing i want
that to be less clunky". You could always do it; four things made it clunky:

- **Turning popped** from picture to picture. The body now comes round to the aim in about 0.1 s, past the views in between
  (`st.face`, `TURN` in `nextPose`, render.js). Only the picture: the aim, and so every hit, is still at once.
- **The legs stepped forwards whatever you did.** They're drawn by themselves now (`GAIT` and `fr.on` in body.js put any body on any
  legs): they step the way you walk, and backwards when you back away (`stride`, render.js). A real stride of four pictures
  instead of two, moved on by the ground covered, so feet don't slide.
- **They froze in a swing.** They walk on through it, and through drawing a bow, healing and opening.
- **Speed came and went in one jump.** Now nine tenths of the way in 0.09 s (`fighter.ease`, config.js; `wx`, `wy` on a fighter, played ahead
  online like the rest: netplay.js `MINE`). Top speed is the same. A roll runs out into the walk.
- **On a phone** a run is face first now, even with someone near; a walk keeps facing them, so you can back away and circle.
- The Golem's walking is untouched (he likes it).
- `test/walk_check.mjs` checks all of it: 32 ways of walking and facing, turning, a swing on the move, a phone.
- A trap: a stepped clock (tests) gets a moved mouse or finger only with the page's next real frame: wait a moment after moving it.

**Measured:** all checks pass, the online ones on a local server; corrections online as small as before (`lag_check`). Emulated phone slowed
6x: 11.6 ms a frame (0.10.2: 11.1, within the noise), 59 fps. Bot fights: `siege_check` 1.88 Hearths out a match (0.10.2: 2.53). Most likely luck, not the
easing: with `ease` 40 it was 2.31, with no easing at all 2.03 (so 32 matches are good to about 0.3). `mech_check dodge` 64% and 65%.
**Turrets, looked at again before it went live** (Connor: "push it live once the turrets are sorted"):
- One Turret seemed to have got weaker (Hearth out 34% in 0.10.2, 59% here). It hadn't: 34% came from 32 charges and was luck. On 105 fresh ones
  0.10.2 loses 53%, this version 59%. **So use 100 charges or more for one number** (`turrets 48` is 32 to 39 that count; good to about 0.08).
- A lone Turret was weaker than meant, then: `BUILDINGS.turret.mech` 225 → 300 (265 made no difference). Hearth out with one 45% (102
  charges), with two 18% (49), with none 97%. In whole matches a Golem still puts a Hearth out 17% of the time, 1.43 a match.
- What had really got worse: **bots on foot against a Golem.** They steered round it by where they stood, not where their easing feet were
  taking them, overshot, and did a quarter less damage. They look ahead now (`X`, `Y` in `fight`, bots.js): 162 in 10 s over 192 set
  fights (127 without it, 164 with no easing). `mech_check crowd` checks it.
**Not measured, can't be here:** how it feels in the hand, above all on a real phone. If it feels slow to start or stop, raise `ease` (40);
if the turn does, raise `TURN` (32).

## 0.10.2 (23 Dec 2026): a fire blast worth pressing, bots that get hit, a new voice for the Golem. Live as part of 0.10.3

**What Connor said** after playing 0.10.1: "The bots are unrealistically good a dodging the golem and the embers are real boring
to shoot like not a lot is going on when you press r", and "update the sound effects for the gollem as well". **Next, he
asked:** make facing one way while walking another less clunky, for people on foot (its own version, after this one).

- **Bots and the slam:** every bot ran from under every slam. Now it gets one chance a slam (`b.slam`, `b.clear` in `fight`,
  bots.js): `mech.seen` (0.2) plus how well it dodges (0.02 to 0.45). `dodgeSwings` leaves Golems alone, so nothing rolls twice.
- **The fire blast** (R, was "ember bolt"; `SPELLS.bolt`, data.js): press, and its chest fills with fire for 0.4 s while it comes
  round to where you aimed (`act.type` 'blast', `updateBlast` in combat.js; predicted online like a swing). Then a kick
  backwards and a big ball of fire: 34 px burst, people thrown back, trees and rocks felled, the ground alight, and five cinders
  that fly over walls and burn where they land. Every 7 s, as before.
- **How it's drawn:** the bursts are seven pictures a size, made once (`boomPic`, render.js), not particles. The first version used
  so many particles that it filled a phone's whole budget (300). `disc()` does the same for the ground under every fire.
- **On a phone** the blast's button sat where the scroll's is: far from the thumb, and on a small iPhone on top of the Golem. While
  you drive it's now beside the red button, and bigger. `mech_play_check` checks it.
- **Turning:** `windTurn` 6 → 8, `slamTurn` 1 → 1.6. With bots standing their ground it was facing the wrong way again (59%).
- **Sounds:** steps, waking up, fists going up (new: the `raise` event, so people hear a slam coming), slam, a hit on its
  stone, a hit on its crystal, going down, and charge, launch and burst. Three materials (`boom`, `grind`, `glass`, audio.js).
  A phone's speaker plays little under 250 Hz, and only 1% of the old step was above that; now 16%. **Nobody has heard them yet.**

**Measured with bots:**
- `mech_check dodge` (new, with limits): the bot a slam is meant for is hit 62% of the time one on one, 67% with four about (0.10.1: 11%
  and 50%).
- `mech_check crowd`: facing away 33% (22% in 0.10.1), coming round 1.0 s (0.6 s), slams that hit 76% (27%), takedowns 5.5 (3.3).
- `mech_check turrets 48`: the Hearth went out in 84% with no Turret, 34% with one, 16% with two (0.10.1: 86, 36, 23). Turrets hit a Golem harder for that
  (`BUILDINGS.turret.mech` 190 → 225): at 190 the new blast made it 44 and 28. (Small samples: see 0.10.3.)
- `mech_check 40`, both versions, the same maps: 1.45 Golems a match (1.6), 2.1 takedowns each (0.9), 75% brought down (74%), 18% put a Hearth out (24%):
  bots stop to fight whoever they can now hit. Points gained in the next 75 s: last team 13, leaders 7. Hearths out a match 2.45 (2.40). `siege_check` 2.53 (1.2 to 2.8 is right).
- Tried and dropped: bot drivers who ignore people near the Hearth (no clear difference).
- As if everyone kept buying them: 6 a match, nearly 4 at once, 2.9 Hearths out, 5.5 min.
- Emulated phone slowed 6x, three Golems in a fight: 9.7 ms a frame (0.10.1: 11.8). All three firing as often as they can: 12.0 ms, 60 fps. Five times as
  often as they can: 16.4 ms, 54 fps (18.8 ms before the particles were cut).
- All checks pass, the online ones on a local server. smooth_check failed once with other work running, passed alone.
- **Not measured, can't be here:** whether it's fun, how the sounds sound, real people dodging, a 120 Hz screen, a slow graphics chip.

## 0.10.1 (23 Dec 2026): a Golem that turns, that anyone can buy, seen from eight sides; a smaller death card. LIVE since 23 Dec

Worker version c4af7b15-ad52-4c23-8f18-3c5b2a5b991a, the build of commit 62150d0, put live on Connor's yes. The live page matches
it; online_check, mm_check and rejoin_check passed on the live site. To go back to 0.10.0:
d54a3b34-8ae2-4c60-bca5-144089d9358f. Not heard yet: how it plays on his phone, and with real people.

**What Connor said** after playing 0.10.0: "its slow on turning and fustrating", "when enymeys crowd you"; "its ok if its strong
thats kinda the point"; "to simplify the game flow each player shoud be able to independently be able to buy a golem"; "when you
die it says you droped when you realy dont drop anything can you make the death screens slightly more minimalistic"; "make
the diagonal work on the gollem".

- **Turning** has three speeds now (`turn`, `windTurn`, `slamTurn` in `mech`, config.js; used in `actFighter`): 5 radians a second
  walking (it was 1.9 always), 6 while its fists go up, so a slam lands where you point, and 1 just after a slam: that is when
  to get behind it. Bots know both sides of that: drivers start a slam while still coming round, and people on foot step out
  from under the fists and then go for the crystal.
- **Anyone buys one**, from Build, with their own things: 200 wood, 100 stone, 200 coins (`PIECES.mech.cost`). The team's fund,
  paying in at the Hearth and the counter beside your mats are gone. Where and when: as before. **No limit a team**
  (`mech.most` 0; set it to 1 or 2 if people overdo it). `mech.bots` 1: a team's bots have one out at a time.
  Half the bots save for one (`saveJob`), and those keep 200 coins back when they buy shipments.
- **Eight sides:** it was drawn from the front, side and back only, so on a diagonal it looked sideways. Two new pictures
  (`fdiag`, `bdiag` in `mechSprite`), mirrored for the left. Walking and slamming on a diagonal always worked.
- **The death card:** who got you, the countdown, the coins that spilled (the `death` event carries `coins`, no longer a list of
  what broke), your weapon and where to come back. Big messages wait while it's up. With an armory and an Outpost the old one
  ran off the bottom of a phone; `hud_check` has a `down` situation now.

**Measured with bots** (they show only part of it: people save, drive and gang up better):
- `mech_check crowd`, 3 or 4 enemies round it: facing away from the nearest one 99% of the time → 22%; coming round to one 3.3 s →
  0.6 s; slams that hit 14% → 27%; takedowns 0.2 → 3.3. Hits on it are still 92% from behind. **It wins those fights now:** brought
  down within a minute in 78% → 0%. Three or four people with fists and blades should bring Turrets or friends (Connor: strong is the point).
- `mech_check turrets`: the Hearth went out in 86% with no Turret, 36% with one, 23% with two (0.10.0: 86, 43, 21).
- `mech_check 24`: 1.5 Golems a match, the first after 5.5 min; each stands 44 s, 72% brought down, 28% put a Hearth out. Points
  gained in the next 75 s: last team 24, leaders 5. `siege_check` 2.38 Hearths out a match (1.2 to 2.8 is right).
- **As if everyone kept buying them** (a third of the price, any number of bots): 7 a match, nearly 5 at once, 9 at the most. The
  last team still gained more from them than the leaders (11 against 7), Hearths fell 3.5 times a match, matches took 5.7 min
  instead of 6.7. A limit of 2 or 1 a team changed little, so there is none.
- 250 of each was too dear: 0.4 a match. Coins spill at every fall, wood and stone don't.
- Emulated phone slowed 6x: with three Golems 13.1 ms of work a frame, the same as 0.10.0; with eight 15.5 ms, 59 fps.
- Failed once with many checks running at once, passed alone: build_check (a line of walls), touch_check (a held bow at a runner: 6 of 6
  after that, 0.10.0 too), sound_check (more music with enemies close, right at its limit).
- **Not measured, can't be here:** people playing it, a 120 Hz screen, a slow graphics chip.

## 0.10.0 (23 Dec 2026): the Golem, the Turret, an even build menu. Was live on 23 Dec, until 0.10.1

(How it was then. Paying together, slow turning and one Golem a team are gone: see 0.10.1.)

Worker version d54a3b34-8ae2-4c60-bca5-144089d9358f, the build of commit ada995c. The live page matches it; online_check,
mm_check and rejoin_check passed on the live site, a match was opened there on an emulated phone without errors, and Olympus
Hunt still answers. To go back to 0.9.5: dd6806fd-b547-4060-b613-28d23dc3f541. **Every version needs Connor's own yes.** A
new container isn't signed in to Cloudflare: `npx wrangler login --device` prints a link and a code (good for 5 minutes).
Not heard yet: how it plays on his phone, and with real people.

**What Connor decided** (23 Dec): "just want it to be a juggernaut" that can "deal significant damage to forts while still
being balanced"; nobody comes back to life at it; one player drives it and it carries nobody; magic, not guns; a weak spot
on its back; the team pays and it should "cost a lot" (no iron); "deployed not automatically built", "only deploy it in
your own territory", "Outposts do count"; balancing is up to us. Then: "maybe add a turret too so the mech doesn't stick
out too much", "so that the turret will be the answer for mechs", and "resize the build menu so it looks more uniform".

**The name:** it was built as "the Mech". Connor had it renamed to **the Golem** before it went live: a stone giant suits this game,
and "Mech" sounds like science fiction. **The code still says `mech`** (`f.mech`, mech.js, mech_check): only what players read changed.

**The Golem** (`shared/mech.js`, numbers in `mech` in config.js)
- Paid for at the Hearth with Use (100 of each thing a press): 550 wood, 250 stone, 200 coins for the whole team. Then
  anyone picks it in Build. Not while the Hearths are safe, not within 12 tiles of an enemy Hearth, one a team at a time.
- **Whoever calls it up IS the Golem** (`f.mech`, null otherwise): so bots, the camera and the online copy know it already.
  `legs(f)` (team + 100) goes to `moveCircle`/`blocksMove`/`findPath` in place of the team, so it steps over its own walls,
  and trees and rocks go down, the same in the online prediction.
- 2600 health that also burns down by itself in 120 s. Hits from in front count 0.4, on the crystal behind 1.8. It turns
  slowly, so a person can get round it. It slams (two for a stone wall: a slam does 280; three when it did 200) and throws an ember bolt every 7 s. When it falls
  the driver climbs out alive, and whoever brought it down gets 8 points and 60 coins.
- Bots pay in, call it up (only in teams with no people: a person decides for theirs), drive it at a Hearth, and go for its back.

**The Turret** (`PIECES.turret`, `BUILDINGS.turret`, `turretShot`): 40 wood, 80 stone, two a team. A slow ember over the walls,
at a Golem first (190 a hit, whichever side), else at the nearest enemy (15, and you can walk out of it). It hurts nothing
built, so an Outpost with Turrets isn't a way to take a fort. Bots build one, and a second when a Golem is out.

**The build menu:** on a phone twelve cells of one size, four by three (ten pieces, Next, Done), so the Golem no longer sticks out;
with a mouse ten cards in a row, key 0 is the tenth. Every picture fills the same box. While you build on a small phone the
score moves over, and below 700 px of width the clock is left out.

**Measured with bots** (three teams of six; bots show only part of it, people will use both better):
- `mech_check 32`: 1.97 Golems a match, the first after 5.0 min; each stands 45 s; 69% are brought down, 35% put a Hearth
  out. Points gained on the others in the next 75 s: 25 for the last team, 2 for the leaders. So it helps a team catch up.
- `mech_check turrets`, the same 28 charges from 14 tiles away: the Hearth went out in 86% with no Turret, 43% with one, 21% with two.
- `siege_check`: 2.28 Hearths out a match (0.9.5 without Golems: 1.69; it should be 1.2 to 2.8), matches 6.9 min (7.4).
- Emulated phone, processor slowed 6x, a crowded fight: 0.9.5 13.1 ms of work a frame, 0.10.0 12.7, 0.10.0 with three Golems in it
  14.1; all at 58 to 59 fps. Against 0.9.4 in the same scene: 14.3 and 17.8 ms, 58 and 53 fps; on a quiet walk 8.5 and
  10.3, both 60 fps (that is the smooth scrolling of 0.9.5, not the Golem). Runs differ by 2 ms or more.
- Online, on an ok connection: driving a Golem is corrected by 0.12 px (p95), the same as on foot.
- **Not measured, can't be here:** a 120 Hz screen, a slow graphics chip, and people playing it.

**Traps:**
- Golems called up next to an enemy fort put Hearths out twice as often: hence the 12 tiles and the 4 s of waking up.
- Dear in stone it came too late to matter; cheap, Hearths fell nearly 3 times a match. After any change run `siege_check`,
  `mech_check 32` and `mech_check turrets`.
- `castSpell` replaces `f.mech` with a copy; never write into it from code the online prediction runs.
- `bench_view` used to let the waiting page draw on, and could count its work instead: now it freezes it. Older numbers from it
  were taken in turns, so they compare fairly, but a turn with very low "busy" and low fps was that mistake.
- play_check's fireball scroll failed about one run in three (0.9.5 too): it had already burst on a tree. It looks for the fire too now.
- The `fireball` event carries its size `r`: only the Fireball scroll gets the big burst.

## 0.9.5 (23 Dec 2026): smooth scrolling, even frames, the fps breakdown, the bow. Was live on 23 Dec, until 0.10.0

Worker version dd6806fd-b547-4060-b613-28d23dc3f541, the build of commit f4aa8d2; the live page matches it, and online_check,
mm_check and rejoin_check passed. To go back to 0.9.4: 15153242-112c-483e-a8eb-75acf662f1ef. Connor, 23 Dec: "Ill test further
on my phone later but it feels prety smooth on my pc compared to .94". So his phone is still to be heard from.

**What he asked for** (23 Dec): "the gameplay seems to be kind of choppy still on my mobile device ... I wanted to be
smooth gameplay", "add the breakdown to the fps counter", and the bow "gives off a sound effect from a guitar". It must
run well on **all phones**; his own (120 Hz, Snapdragon 6 Gen 3) matters less.

**What's built:**
- **Smooth scrolling** (`createView`, `drawWorld` in render.js). The camera used to go in whole art pixels, about 4 or 5
  real ones: a jerk several times a second even at a perfect 60 fps. Now the picture is one pixel bigger than the screen
  and the canvas is moved by what's left over, in whole real pixels (`V.put`). Your own fighter is on a small canvas of
  its own (`#gameMe`), or it would shake against the moving world; whatever is drawn after it and near it is drawn there
  again with `source-atop` (`drawOver`, `drawItem`). The markers at the screen's edge are on a third one (`#gameMarks`).
- **Even frames** (`pace.js`): on a screen of 110 Hz or more that misses over 10% of frames for 2 s, every second frame
  is drawn (a steady 60); full speed is tried again after 20 s, then 40, 80... 60 and 90 Hz are never halved.
- **The breakdown** (`perf.js`): tap the fps counter. It measures only while open; Copy puts everything on the clipboard,
  the phone's model and graphics chip too. **If Connor says it's still choppy, ask for that text first.**
- **The bow**: a snap, a low thump that falls too fast to be a note, and air. `launch` (a shipment thrown) still uses the
  plucked string: ask him.
- **Lighter**: the numbers and bars are written about 30 times a second and only when they change; the stamina bar and
  the Build button's glow no longer repaint; the browser isn't asked for the screen's size mid-frame; body frames,
  shadows and edge markers are kept; things off the screen are skipped; the lobby's background is drawn 15 times a second.

**Measured** (emulated phone, 60 Hz, no graphics chip):
- Walking, the picture is never more than 0.72 real pixels off an even step, and your fighter stays put on the screen.
- Same picture as 0.9.4 when both are on whole pixels: 38 of 40 moments within 3 of 255; the others are specks and the red
  low-health edge, which no longer tints the markers.
- Milliseconds of work a frame, processor slowed 6x (0.9.4, then 0.9.5): quiet walk 8.5, 9.7; a crowded fight about 13 to 15,
  15.5 to 17. **So 0.9.5 costs slightly more**, all of it for moving the picture (7.3 with that switched off). Part of it is the
  emulator painting on the processor, which a phone should do on its graphics chip (expected, not measured).
- **Not measured, can't be here:** a 120 Hz screen (`pace.js` is only tested with made-up times) and a slow graphics chip.

**Traps:**
- A second drawing must not move anything on (weapon springs, dust, name stacking): `drawFighter` with `tags` null.
- No CSS transition on `#game`'s transform: the picture would trail behind the camera.
- For a fair benchmark: the same map, sounds finished recording, nothing else running, builds in turns
  (`bench_view.mjs` does all that). Single runs differ by 2 ms or more.
- touch_check's "held bow shot at a runner" failed once with four checks running at once, and passed five times after.

## Start here (21 Dec 2026, late): for a session looking the game over

### Where it stands
- **Live** at olympushunt.com/hearthenfell/: **0.9.0** (Worker version 4f715dcb, 21 Dec), the same as the branch
  `claude/pensive-lamport-hycwyu`. Live checks passed: page matches the build, online_check, mm_check, rejoin_check, a match
  in a browser; Olympus Hunt still answers. The next version needs Connor's go-ahead (see "Putting it on
  olympushunt.com/hearthenfell").
- **What stands between this and 1.0:** a run on real phones with real people, somebody listening to the sound, a contact
  address for the privacy page, and matches that stay closer.

### What 0.9.4 changes (23 Dec; was live until 0.9.5, Worker version 15153242)
- **Sounds are recorded once, then played back** (Connor: "do the sound engine"). Built from scratch, a sound is 5 to
  30 parts (tones, noise, filters, envelopes) put together each time it plays, many times a second in a fight. Now each
  is recorded in the background (an OfflineAudioContext, two takes, a few seconds after sound is turned on, in spare
  moments) and played back with one part; the pitch wobble, how far, which side and the room are still added each time
  (`play`, `take`, `record` in audio.js). Until its recording is ready a sound is built as before. A recording that's
  still sounding at its end is made again, longer (up to 4 s), so nothing is cut short (60 sounds, from 0.06 s to
  3.2 s, all as long as with a 6-second recording). In a fight, sound went from about 6% to 4% of the main thread's
  time, and much less for the audio thread (the work that crackles on a weak phone). The plucked strings and drum hits
  are kept across contexts now (a buffer plays in any).
- (Test note: right after a deploy, rejoin_check twice crashed once and passed on a rerun: Cloudflare drops open
  connections as the new version starts, and the test script doesn't handle that. The game reconnects. Run the live
  checks half a minute after deploying: then it passes first time.)

### What 0.9.3 changes (23 Dec; live since 23 Dec, Worker version 88176fa1)
Lighter, with the picture exactly the same (Connor: "making it a lighter game ... not compromising on any fidelity").
- Fighter pictures not drawn yet are made in the browser's spare moments (`spare` in body.js), so a fight seldom makes
  one mid-frame.
- A firebomb's flame spots are worked out once per fire, not sorted every frame; flames are found by a number, not a
  string built per flame per frame (`fireArt` in render.js, `flamePics` in parts.js).
- Fixed from 0.9.1: a fighter standing in a tree's shadow got a darker patch where the two overlapped (shadows were one
  layer before). The overlap is cut out first now (`shadeNear`, `shadeCut`): around a fighter in a tree's, rock's or
  bush's shadow, 0 pixels differ from 0.9.0.
- Tried and dropped: drawing a fire's glow and scorch from a picture (it rounds a shade differently, up to 6 of 255).
- Steady busy scene (18 fighters, six fires, processor slowed 6x), three runs each: 46.9 → 48.7 fps. The big gains were
  0.9.1 and 0.9.2. What's left, by size: the bots' thinking offline (~5%; online it's the server's), sound (~3-5% in a
  fight: every sound is built from scratch each time), the frames' pictures (~300 small canvases a fighter).

### What 0.9.2 changes (22 Dec; live since 23 Dec, Worker version 0cb7ebd2)
- **No stalls when someone new comes on screen** (Connor: "I get down to 15 frames per second", "run smoothly on a lot
  of things"). Each fighter's ~70 frames were all drawn at once, ~300 small canvases, the first time that fighter was
  seen: about 60 ms each with the processor slowed 4x. Now a frame's pixels are worked out in memory and each picture
  (plain, flipped, white for a hit) is made the first time it's drawn (`lazy`, `spritePixels`, `pixelCanvas` in
  body.js and art.js): about 2 ms. The same for the roll's turns and the flames' flicker (`flamePic` in parts.js).
  Every fighter frame is pixel for pixel the same as before (tools/sprite_sheet.mjs, old against new: 0 pixels differ).
- **The bots' fort planning** (`findSpot` in bots.js: every 2 s, each kind of building a team lacks, up to 45x45 spots)
  built strings and arrays for every spot: about 95 ms in one step, slowed 4x, on the server too. Now lookups made once
  per search: about 24 ms. The bots choose exactly as before (sim_check's whole report is the same).
- Together, slowed 4x: a full match 54 → 60 fps (the screen's limit), worst frame 183 → 33 ms. A crowded fight with
  six fires burning: 54 fps, worst 50 ms. An online match (bots on the server): 60 fps, worst 17 ms.
- **Hits**: no spray of chips or sparks off a fighter any more (Connor: "just looks dumb"), just the white flash, a
  small star, the number and the slash. Armour breaking still bursts; burning gives off fewer embers.
- **Arrows fly about 1.6x faster** (Connor: "way slower than they need to"): 380 for a quick tap, 700 at full draw
  (were 240 and 440); range unchanged. Hits are checked along the whole flight, so nothing is skipped over. Tower
  arrows are unchanged.
- Drawing was already only what's on screen (Connor asked); the big costs were the ones above.

### What 0.9.1 changes (22 Dec; live since 22 Dec)
- **Faster** (Connor: "I frequently get down to like 40 frames per second"). The shadows of trees, rocks, stumps and
  bushes were stamped into a view-sized layer and blended in every frame; they're painted into the ground now
  (`shadows` in terrain.js), so only fighters' shadows are drawn each frame. After a tree falls or grows back, or a rock
  breaks, only the patch round it is repainted, in place (`paintArea`; it used to repaint whole 256 px squares,
  sometimes several in one frame). A tree or rock growing back draws its growing shadow itself until it's grown
  (`terrain.growing`). Measured on a laptop-sized screen with the processor slowed 4x, a full match: **40.4 → 54.2 fps**,
  worst frame 167 → 100 ms, garbage collection 6.1% → 0.8% of the time. The same match in the old and new build, pixel by
  pixel: only animated things differ. The bots' thinking is the next biggest cost offline (about 11%; online the server
  does it). Sound is under 2%: the music stays the lute and flute (Connor asked for 8-bit, then: "keep the instrumental").
- **The campfire** (Connor: "sounds like water trickling"): its crackle was little pitched pings; now clicks of noise in
  bursts, a loud snap now and then, over a soft roar that breathes and a faint hiss, as loud overall as before.
- **Lag in matchmade games:** the matchmaker used to make each room itself, so the room ran near the matchmaker (or in
  the first player's part of the world, with a hint). Now it only names the room, and the first person's own connection
  makes it (`Room.ask` asks the matchmaker once whether it named it), so it runs at the data centre nearest them.
  Measured live from New York before the change: 63 ms to a matchmade room against 37 ms to one made by the player. Not
  measured live after (it isn't live yet).
- **Building, easier** (Connor: "the pop up to tear down or replace comes up when you don't want it to" and "you want
  smooth gameplay with mobile and building mechanics in this are not that"). On a phone a tap on the ground builds there
  at once; a drag draws a straight line of walls (shown as you drag, with the count and cost, built when you let go); a
  finger held still on one of your pieces opens its panel (a ring fills first); Place still builds on the gold corners.
  While building, the stick keeps the left third of the screen. With a mouse, a click on one of your pieces no longer
  opens its panel (a line dragged from your wall just carries on): right-click it; right-click open ground to stop.
  `test/build_check.mjs` checks all of it on a phone and a laptop.

### What 0.9.0 changes
- **Lag** (Connor, 21 Dec: "The lag is real on internet that isn't perfect"). Your own fighter now does what you press at
  once, attacks and rolls too, and replays the buttons the server hasn't answered yet (`client/netplay.js`; how it works
  is in "Online play"). On a 100 ms connection that wobbles and stalls: press to swing 208 → 26 ms, press to roll
  233 → 33 ms, other people freezing 147 → 16 times, your own fighter no longer yanked back.
- **Hearths** fall about twice a match (Connor: twice is fine, and one that isn't defended can be farmed). Health 480 →
  400, a firebomb does 45 a second to one (was 70), and bots raid more: 40% of raids go at the leader, 45% at the fort
  with the thinnest defences. A fort stripped bare fell 1.63 times a match, the others 0.59 (`siege_check`).
- **Sound, music, particles:** all new (Connor: "the style that you see fit"). The style: a campfire and a village band.
  Sounds are made from what's hit (wood, stone, steel, fire, earth); there are footsteps by ground, fire and water you hear
  as you get near, birds when it's calm. The lobby has a slow tune on lute and flute; in a match drums and low strings
  join in as danger grows. Real flames with embers and smoke, chips that tumble, sparks off armour and stone, dust, leaves.
- **Privacy page** now says what online play sends and keeps, and how to delete it. It has no contact address yet.
  Its address, olympushunt.com/hearthenfell/privacy.html, used to send people to a missing page on Olympus Hunt; fixed in worker.js.
- **Coming back too late** to a room that's gone says so (in 0.8.0 the lobby just appeared).
- A match's room is now made near the first player (`nearTo` in worker.js, Cloudflare's `locationHint`). Not checked live.

### What has been checked, and what hasn't
Everything in the table under "Changing it" passes on 0.9.0, the online ones against a local server. Not covered:
- **No real phone.** Every phone check is Chrome pretending to be one. Vibration has never been felt, Safari on an iPhone
  never used, thumbs never tried.
- **No real people together.** Online was tested with two scripted players on one computer, with lag faked in the page.
- **Nobody has listened to the sound or music.** They were only measured: nothing silent, clipping or out of tune, and it
  gets louder with danger. `node tools/record_music.mjs` records all of it to `test/listen/`.
- Aimed firebombs and spells were tested offline only, not in an online match.
- On a computer slowed 4x, a crowded fight with fires runs as fast as before 0.9.0 (48.5 against 49.8 frames a second, six
  matches each, which is within the noise). Never measured on a real slow Chromebook or phone.

### Where to look next, weakest first
1. **Lopsided matches**: the winner leads by 27 points in a full match (3 teams of 6, bots only). Nothing helps a team
   that's behind.
2. **2 teams of 6**: almost no Hearths fall (only reachable from the Playtest tab).
3. **The first five minutes for a new player**: the How to play list is long (it scrolls in the pause menu, even on a
   laptop), and the guide stops after five steps. Watch someone play who never has.
4. **Bows** get about 3-7% of kills in 3 teams of 6. They may be too weak since 16-17 Dec.
5. **`style.css`** has piled up: later rules override earlier ones all over, which makes layout changes easy to
   get wrong.

**Using more CPU cores (looked at 23 Dec, not built).** On olympushunt.com nearly every match runs on the server: Play
goes through matchmaking, which sends even a solo player into a server match (a team of one plus bots; the client's
`solo` answer is never sent any more). Matches run in the page only when the server can't be reached, from a file, or
in Dev mode. So running offline matches in a Web Worker would barely touch real play. In an online match (18 fighters,
CPU slowed 6x, 44 fps) the page spends about half its script time drawing (`drawWorld`), about 9% on the connection
(`ws.onmessage`, `hear`, `press`, `show`, `play`), 3% on the HUD and 2% on effects. The only big multi-core option left
is drawing on a second core (OffscreenCanvas): a large rewrite (sprites, terrain and the match copy move to a worker,
the HUD stays). With graphics acceleration on, the browser already does the pixel work off the main thread.

### Waiting on Connor (don't guess)
- [ ] **A contact address for the privacy page.** Connor only has a personal one, which must not be published.
- [ ] **Big monitors** (1920x1080 and up): the lobby stays laptop-sized in the middle. Zooming it broke the stage and
  title placement (they measure real positions), so it needs its own layout pass.
- [ ] **Phones narrower than 658 px** held sideways (2016 iPhone SE, 568): the mode card covers Invite, and the HUD's scores
  touch the mats. Supported or not?
- [ ] **13 old test pictures** in this folder (`lock-*.png`, `on-*.png`, `seat.png`, committed 16 Dec): nothing seems to
  use them. Delete?
- [ ] Features not started: "reduce flashing" and bigger text; colour-blind team shapes; rebinding keys, left-handed
  touch and button size; controllers; a match recap card; a trademark check; XP and levels on the account (they live on
  each device); not sending enemies in bushes to every phone (a cheater could read them).

(The "something big a team works towards" of 23 Dec is the Golem, in 0.10.0.)

## Handoff (21 Dec 2026, night): 0.8.0 (live)

### What 0.8.0 changes
- **Reconnecting after a real signal loss.** The 21 Dec afternoon fix only worked when the server saw the old connection
  close. A phone that loses its signal never closes it, so the server thought the seat was still taken. Now each page
  load has an id (`SID` in online.js), sent with `hello`; the server closes that page's old connection first and gives
  the same fighter back (it stays leader too). A try every 2 s for about 14 s, in lobby and party rooms as well. Someone
  not heard from for 90 s (`QUIET_MS`) is dropped and a bot takes over. Back too late: the lobby, with a message.
- **Phone controls:**
  - Fire and Spell are thrown when you let go. A tap picks the target (`tossAim` in input.js: an enemy it can hit, else
    their nearest piece, else the way you face); a drag aims by hand with a line and a landing ring; sliding back onto
    the button calls it off.
  - A press up to 0.3 s too early (roll, swap, heal, throw, a tapped swing) waits for its moment instead of being lost
    (`Input.wait`; keyboards too).
  - A roll standing still goes away from the enemy with the red corners (it went at them).
  - Build mode: one tap on your own piece opens its panel, a tap on the ground closes it.
  - Pictures on the thumb buttons (your other weapon on Swap, the weapon in hand on Attack, counts, the crate's
    price); the ones that can't do anything now fade.
  - A short vibration when hit, on a takedown and on a fall (`buzz` in main.js; Settings > Vibration).
  - When the last finger lifts, nothing stays held (`allUp`).
- **Bots:** 12 got stuck in the standard 25 matches; now 0, there and in two more sets of 25 new maps. Causes: a team with no
  door walled itself in again and again; bots with two bows swapped them forever at a wall; routes ran through chests;
  corners caught keyboard-style walkers.
- **Stutter:** bots with no way to their goal searched for a route on every tick. In the worst match found (seed 9018)
  ticks over 8 ms went from 1,905 to 9, the slowest from ~45 ms to 12. `sim_check` fails if it comes back.
- **Loot** only lands where whoever opened the chest can walk.
- **Screens:** pause with Controls open ran off the top and bottom of a laptop screen; the scoreboard opened half over
  the guide, kill feed, chat, coins and map (they step aside now); the Friends panel in the offline copy said "coming
  soon".

## Handoff (21 Dec 2026, afternoon): the finishing audit (live)

**Was live** as v0.3.0 (Worker version 06b794ff, 21 Dec; live checks passed: page matches the build, online_check, mm_check,
rejoin_check against olympushunt.com; Olympus Hunt's page still answers).

A full audit (every screen on a laptop, a Chromebook, a Pixel 7, an iPhone 13; also 1920x1080, 2560x1440, an iPhone held
upright, an iPhone SE, a tablet; every weapon, roll, heal, firebomb, each spell, shipment, every piece, chest, chat,
falling and coming back, pause, results; online in two browsers against `npx wrangler dev`). Every existing check
passed. What it found, most important first, and what's done:

**Bugs (fixed)**
- [x] **Play online could do nothing.** When everyone left a matchmade room, the matchmaker wasn't told, so for 4
  minutes it sent new players into that dead match ("Joining a match that just started…") and they bounced silently
  back to the lobby. With few players online (live today) that's most of the time someone quits early. Now an empty
  room tells the matchmaker at once (`leave` in server/worker.js), and a player bounced like that looks again
  (`Net.on.back` in main.js). `mm_check` step 4 (fails on the old server).
- [x] **A dropped connection threw you out of the match** (back to the lobby, the match lost). (**Only half fixed here:**
  after a real signal loss you came back as someone else. Finished in 0.8.0, see the top.) Now the page reconnects
  by itself, a few tries over ~8 s, to the same room and **the same fighter** (kills, weapons, where you stood):
  `Net.on.closed` in main.js sends `back` (your fighter's id) with `hello`; `joinSeat(m, name, team, back)` in
  seats.js. A room everyone left keeps its match 15 s for that. A connection that goes silent (a phone losing its
  signal usually never sees a close) counts as lost after 6 s without a message (`joinRoom` in online.js). The server
  now answers a close (the page's side used to hang in "closing"). `online_check` (comes back to the same fighter
  with nobody else in the room) and new `test/rejoin_check.mjs` (a real browser: closed, then silent).
- [x] One mistake in a frame froze the whole game for good (the loop stopped). Now it's reported once and the next frame
  carries on (`frame` in main.js; tests still see the error).

**Rough edges (fixed)**
- [x] Phones, build mode: the "Build your fort!" banner sat over the preview's label and ran under the piece grid. It
  gives way while you build (`#banner.start`).
- [x] Phones, results: only "First win of the day" showed, so the XP lines didn't add up to the total. All lines show
  now, in two columns.
- [x] Phones, lobby: opening a panel slid your fighter off the left edge ("evel 1 · progress").
- [x] Phones held upright: the match ran sideways-cramped with HUD parts off screen. Now a "Turn your phone sideways"
  screen, and a match pauses (`#rotate`; play_check turns the phone).
- [x] Chrome warned about slow canvas read-backs (the roll frames, the build bar pictures): they read through one
  scratch canvas now (`pixelsOf` in art.js).
- [x] **Delete my online profile** (Friends panel, signed in; two taps): `/api/forget` deletes your profile, friends
  and requests, and your friends' lists drop you. `friends_check` covers it. The privacy page still needs rewriting
  (below).
- [x] New rooms are capped at 20 a minute per address (the "cap on rooms per minute" in Online play's "Not yet").

**Open:** see "Waiting on Connor" at the top.

## Handoff (20 Dec 2026, evening)

**Live** (Worker version 13a0b2e7, 20 Dec late evening; live checks passed): the mobile controls rework, a HUD that
never overlaps, and a smoother roll. Connor should try it on his phone.
- **Roll** (Connor: "choppy"): the ball turns through 12 steps (was 4 quarter turns), the way you roll (`rollL`,
  mirrored, rolling left), one whole turn slowing with the roll so it lands upright; a small hop, a faint trail while
  fast, a puff of dust as you push off. Timed on the screen's clock (`st.rollAt` in `poseOf`), so it's smooth between
  rules ticks and between online updates. `rotPixels` in art.js turns a pixel sprite by any angle.
- **Android app: started, then paused** (Connor: "I'll save the android porting for later"). `android/` builds a
  plain full-screen web view app (signed builds worked here; never run on a phone). Everything about it, the Play Store
  steps (a separate Google account: Connor's stays under Family Link), and a privacy page draft: `android/README.md`.
  The game already has the app's hooks (`window.hfBack`, `window.hfPause`, no full screen buttons in the app).
- **Moving:** the stick rests faint in the bottom-left corner and jumps to wherever the left thumb lands on the left
  half. A clear ring; past the ring it sprints (gold); a small dead zone (`STICK_R`, `SPRINT_AT` in input.js).
- **On a computer everything goes exactly where the mouse points** (Connor, 27 Dec: "assume the desktop players have a mouse, so you don't have to lock on"): no
  lock, no help, no red corners. J goes where the pointer is too; left alone for 10 s, keys alone take over and you swing the way you face. `aim_check` holds it.
- **Aiming on a phone:** the red button goes for the enemy marked with red corners (`drawLock` in render.js): the aim lock, the
  nearest in reach and on screen, kept until they leave reach or someone's clearly closer (`autoAim`). With nobody
  near, a tap swings at the tree, rock or enemy piece beside you (`hitAssist`: measured along the line the swing's
  probes follow, as in combat.js; touch_check tries 20 trees and rocks from every side). A drag
  is measured from where the thumb landed (it was from the button's middle, so a tap near its edge aimed that way)
  and only counts past 30 px, or 18 px held a moment. A drawn bow lets go the way you dragged (it used to fire at the
  lock). Bows lead a runner using the arrow's real speed for the draw, and a speed measured over real time (`leadAim`,
  `velocity`; online positions come 20 a second, so the old one-step guess was 3x off).
- **Building:** the pieces sit in a 3x3 grid above Place, by the right thumb (wall and stone beside Done, which is the
  Build button's own cell); each shows a picture, a short name and its cost. Next steps the preview through the best
  few spots (`autoSpots` in shared/autobuild.js: `autoSpot` is its first, the same pick as before in all 73,344 cases
  compared); Place builds exactly where the preview shows (checked for every piece); a tap on the ground still aims it.
  One line over your health says what Place will do. The minimap steps aside while building.
- **HUD, every screen:** nothing overlaps with a full pack (two weapons, herbs, elixir, firebombs, a spell, 99999
  coins, 300 wood and stone) at a chest, at your armory, with the kill feed, messages, chat and the guide all showing,
  or building. Phones: mats drop to a row under the pause buttons when they'd reach the scores (`fitMats` in hud.js);
  herb, elixir and firebomb counts are on Heal and Fire; Open/Take, Ship and Build share the row above Place (Upgrade
  takes Ship's place at your armory); the armory's weapons sit above your health; the kill feed is back at the left
  (a finished slide-in animation had pinned it over the minimap: HUD slide-ins now use `backwards`); fps beside the
  minimap; chat lines and messages each have their column. Slots name the weapon, its colour the rarity. Laptops:
  messages wrap in the middle, chat lines in their own column (sized by the HUD zoom, `--z`). Touch screens keep the
  HUD at zoom 1 so it lines up with the thumb buttons (tablets were off).
- **New checks:** `node test/touch_check.mjs` (real touches on a Pixel 7 and an iPhone 13: stick, tap at the button's
  edge, lock, drag, bow drag and lead, tree assist, every piece, Next, ground tap, Done) and `node test/hud_check.mjs`
  (9 screens x 5 situations, every HUD box against every other; round buttons as circles). Layouts aim at phones 658
  px wide and up (the 2016 iPhone SE, 568 wide, is below that).
- **Privacy page is out of date:** `public/privacy.html` (15 Dec) still says nothing is sent and online play isn't
  here; online play sends the account name, friends and chat. Must be rewritten before the Play Store (Data safety).

**Play Store:** paused with the Android app; the plan and where it stands are in `android/README.md`.

## Handoff (20 Dec 2026, afternoon)

**Live** (Worker version 2426968d, live checks passed): everything below, plus three fixes since:
- Phones: every build bar piece can be picked (the left thumb's move area lay over the left of the bar, so Stone
  wall, Door, Armory and Lumber mill taps did nothing and Place built the last piece). `body.building #hud{z-index:3}`.
- Online: going back into a match that's on (Leave then Join, or a dropped connection) puts you on your own team, else
  your room-mates' team (`seat` in server/worker.js). Before, it was the team with the most people, which split
  friends. online_check tests it. (Two solo players who press Play at once are still enemies on purpose: invite a
  friend into your party to play together.)
- Shadows: trees, rocks, stumps, bushes and fighters cast shadows in one layer under everything that stands up
  (`groundShadow` in art.js, drawn in `drawWorld`), falling down and right, shaped like what casts them.

**Next, agreed with Connor (20 Dec: "mobile play is ass"; worst: moving and aiming, and building):** a mobile controls
rework, in a fresh session (done the same evening: see above):
1. Moving: a floating joystick that appears wherever the left thumb lands (not a fixed zone), with a dead zone and a
   clear ring; sprint by pushing to the edge as now.
2. Aiming: the red button locks onto the nearest enemy in reach by default (show who's targeted); a drag aims by hand;
   check bows (lead the target) and that a tap never fires the wrong way.
3. Building: bigger piece buttons, Place builds exactly where the ghost piece shows, one tap to rotate/line up, and the
   build bar never under a thumb zone. Test all of it in emulation (`/tmp`-style scripts like the build bar test: tap
   each piece, Place, check what got built) at Pixel 7 and iPhone 13 sideways, and ask Connor to try it on his phone.

## Handoff (17 Dec 2026, evening)

**Live:** all of the below has been on olympushunt.com/hearthenfell/ since 17 Dec evening (Worker version 7746cd68); the live
checks passed (page matches the build, online room, matchmaking; Olympus Hunt's page still answers).

**Done this session (Connor's asks, 17 Dec):**
- **Chests are solid** (Connor: "fix the player clipping chests"). Each chest is a small box on its tile (`PROP_BOX`,
  `map.prop` in physics.js / map.js): fighters stop at it from every side. Bots route round chests (a chest's tile is
  closed to routes, in path.js), aim beside them (`clearOfProps` in `steer`), and a chest is never placed in a one-tile gap.
  `node test/chest_check.mjs` checks nobody stands in one and no bot gets stuck by one.
- **The title never runs under the menu** (Connor: "the UI clipping the logo"). It happened in narrow windows (such as
  the game beside a chat on a Chromebook): `fitTitle` in lobby.js shrinks "Hearthenfell" to the room left; if even
  small it won't fit, the menu moves under it and side panels open below the menu. Checked at 20 window sizes.
- **Start screen** (`client/start.js`): "Inspirapixel" spells itself out ("presents"), then the title with flickering
  flames and embers waits for a tap, a click or a key (this is also what turns sound on in phone browsers); a tap during
  the name skips it. The title then glides into its place in the lobby while the lobby fades in. Once per page load.
- **Diagonal walking frames:** fighters face 8 ways. Two new three-quarter views in body.js (`fdiag` toward you and to
  the right, `bdiag` away and to the right, flipped for the left) for standing, walking and running; swings and a drawn
  bow still turn to the nearest straight view. `poseOf` in render.js picks one of 8 from the aim (`OCT`), with a little
  hysteresis. The lobby stage turns through them. `node tools/sprite_sheet.mjs` shows all five views.
- **Smoother screen changes** (`client/fade.js`): a quick dip through dark between the lobby, a match and the results
  (online matches fade in when the server starts them); the lobby's parts slide into place; side panels slide in and
  out; the match HUD slides in; pause pops in. All off with the system's "reduce motion".
- **Customize, built round unlockables** (Connor: "looks kind of sparse... more dedicated to its unlockables and
  equipables"): a wider panel with Collection (how many of the 11 unlockables are yours, what's next, XP to go), tabs
  (Headwear, Hair, Outfit, Body, Eyes) with counts, bigger crisp picture tiles: gold tick on what you wear, a lock and
  level on what you don't have (tap to try it on for a few seconds), NEW on fresh unlocks (and a dot on the Customize
  button), a rarity strip (Fine 2-5, Rare 6-12, Legendary 13+, the weapons' colours). Hair, skin and eye colours have
  names now (`CUSTOM` in data.js). `drawLocker` in lobby.js; seen pieces in `Settings.seen`.
- Tests that open the page tap through the start screen (play_check, tools/audit.mjs).

## Handoff (17 Dec 2026, morning)

**Live:** olympushunt.com/hearthenfell/ is Hearthenfell's own Cloudflare Worker "hearthenfell" (route
`olympushunt.com/hearthenfell*`, D1 database "hearthenfell", Durable Objects Room, Hub, Matchmaker). Olympus Hunt's own
Worker, database and page are untouched; its early-access banner is still **on hold** (Connor: only once online play
fully works). Work is on branch `claude/pensive-lamport-hycwyu`; nothing is on main. Connor's private artifact (owner
only) is republished from `dist/artifact.html` after each milestone.

**Putting a new version live (works from a cloud session too):** in `arena/`: `npx wrangler login --device` (Connor
opens the link it prints on his phone and approves; the login then stays for that session), `node build.mjs`,
`npx wrangler deploy`, then check `node test/online_check.mjs https://olympushunt.com` and
`node test/mm_check.mjs https://olympushunt.com`, and that `curl olympushunt.com/hearthenfell/` matches `public/index.html`.

**Done 16-17 Dec:** in-match chat (team/everyone, quick lines; bots are silent but act on calls like "help at our
Hearth" / "push with me"); human-like bot names and habits; **adaptive bots out of sight** (enemy bots start near
normal, nudged by the people's levels, then drift every 15 s with how the match goes; adaptSkill in bots.js);
**matchmaking** (Play online: whoever presses Play within ~4 s goes in one match, each party on its own team; late
joiners take a team with no people; a party plays as one team and returns to its room; Matchmaker in server/worker.js);
friend invites fixed (feedback in the lobby, keep-alive beats); friend name suggestions as you type; fps and ping under
the minimap; **spell scrolls** (Mending, Fireball that smashes stone, Blink, Ward, Frost; one use, one at a time, R or
the Spell button; 1 in 4 golden chests, ~1 in 9 crates, ~1 in 18 chests); bows nerfed up close and for spam but with
more range; the axe always chops from up high, blade first; lobby finished (meadow stage, Pick a name, Level button
opens Your progress, made by Inspirapixel) and Customize finished (sections, picture tiles, locked rewards visible);
Settings: effect and music volume steps, screen shake, chat, fps/ping, tutorial; lobby backdrop smooth and at 60 fps;
phone UI sweep (no text collisions).

**Tests:** `node test/sim_check.mjs quick`, `node test/play_check.mjs`, `node test/touch_check.mjs`, `node test/hud_check.mjs`, `node test/build_check.mjs`, `node test/chest_check.mjs`, `node test/spell_check.mjs`,
`node test/adapt_check.mjs`, `node test/chat_check.mjs`, `node test/follow_check.mjs`, `node test/net_check.mjs`; with
`npx wrangler dev` running: `online_check`, `mm_check`, `rejoin_check`, and with `npx wrangler dev --var OH_API:stub`: `friends_check`.

**Next ideas (not started):** a real-device play test with friends (invites, matchmaking, chat); style.css cleanup
(now also the 17 Dec additions at the end of the file); colour-blind team shapes; ranked people-only matches; more
spells; diagonal attack frames (swings still use the straight views); the Olympus Hunt early-access banner when Connor
says go. (Done 17 Dec: diagonal walking frames, the "tap to start" title.)

## Where things stand

- **Playable offline** in any browser, touch first (mouse and keyboard work too): `public/index.html` (684 KB,
  fonts included, no internet needed). A private Claude artifact of it exists (owner only).
- **v0.2 has:** 3 teams of 6 in forts round a bigger map (114 tiles across, 18 players); points scoring (1 a kill,
  25 for putting out an enemy Hearth; first to 100, or ahead at 30 minutes); respawn at your Hearth in 5 s (12 s at the camp while it's out; it relights after 90 s);
  sprint, roll and stamina; coins; building (wooden wall, stone wall, door, arrow slit) with wood and stone gathered
  from trees and rocks; firebombs; shipments; chests that refill; whole-body animations in
  three directions; bots with jobs (builder, guard, fighters) that raid together; seats that real players can take
  over or leave mid-match, keeping real players on one team.
- **Look and feel (latest pass):** wooden walls join up by themselves, Clash of Clans style: each wall looks at its
  neighbours and draws one joined run, so an up-and-down wall reads as one fence instead of a stack of logs. Dragging
  to build locks to a straight line and fills any gaps. No floors anywhere (forts are grass inside; the stone plaza
  in the middle stays). Weapons swing on a spring: they lag a little behind your aim and settle, each at its own speed (the
  dagger snaps, the axe is heavy) and each with its own resting carry. The bow is smaller (about chest high).
- **Trees and rocks (latest):** every hit wears them down (a notch in the trunk, cracks in the rock; no health bars).
  A tree that has given 64 wood falls over and leaves a stump you can walk over; a rock crumbles into pebbles after
  48 stone. They grow back after 2.5 and 3 minutes when nobody is standing there. The outer two rings of trees (the
  edge of the world) never fall. Swings now hit the first solid thing along their path: before, a swing could reach
  past a lone tree or wall right next to you and miss it.
- **Phones (latest, 15 Dec):** in build mode, tap the ground to aim the preview anywhere in reach (either side of the
  screen; a drag is still walking), tap the same spot again to build, and tap further along a row or column to see and
  build a whole line. The build bar is slimmer and sits at the very bottom while building (weapons and items step
  aside), so the ground round you stays clear. The first-match guide is a slim strip under the scores and hides while
  you build. The lobby's full screen icon shows on phones.
- **Full screen (15 Dec):** a button beside pause in a match, one at the end of the lobby menu, and one in the pause
  menu. Hidden where the browser can't do it (iPhone). On a phone it also tries to hold the screen sideways.
- **Building pass (latest, 15 Dec):** you can build about 6 tiles away (was 3½; bots still walk up close). A door
  goes straight into one of your walls. With a mouse or touchpad (a Chromebook), place a wall, then point further
  along the same row or column: the line shows with its cost ("7 walls · 140 wood") and one click builds it; dragging
  still works. The preview has a solid outline and says why a spot won't take a piece; a faint ring shows your reach;
  your territory has a light wash and a clear edge; new pieces rise out of the ground. Not done yet: a restyle of the
  build bar (bigger icons, costs in red when you can't afford them).
- **Finishing pass 2 (14 Dec):**
  - **Scoreboard:** hold Tab (or tap the scores at the top on a phone): every team's players with takedowns and falls,
    who's down, and whose Hearth is out and when it relights.
  - **Pause menu:** Resume, Sound, Music, Controls (opens the list beside it), Restart, Leave match, and a note that
    leaving early earned no XP (since 0.11.0 it costs what last place does). The controls list is up to date (pieces 1-8, armory, U to upgrade, Tab) and shows touch
    controls on phones.
  - **First-match guide:** for a new player, one step at a time under your wood and stone (above the buttons on a
    phone): punch trees for wood, wall in your Hearth, build an Armory, take a weapon, take down an enemy. Each ticks
    off with a sound; once all are done it's gone for good. Settings can show it again. `client/guide.js`.
  - **Callouts:** big short words for your moments: Double / Triple takedown, Unstoppable, On a roll (3 without
    falling), Rampage (5), Legendary (8+), Shutdown (ending someone's run of 3+), Revenge, First takedown of the match.
    `callouts()` in `client/main.js`.
  - The start message is shorter and says "tap Build" on phones. The Settings line "an Inspirapixel game" is gone.
  - The browser check now also runs the match fast past the safe time with the scoreboard open (dozens of falls),
    so a mistake in what happens on a takedown shows up as an error.
- **Finishing pass (14 Dec):**
  - **Fixed:** the match froze when you fell (the death card read a name before it was set). The browser check now
    falls on purpose and makes sure the match keeps going.
  - **Something to work toward:** XP after every match (played 100, win 150 or second place 60, 10 a takedown, 75 a
    Hearth you put out, 20 a building you wreck, a little for building, chests and damage; first win of the day +150).
    Levels need 300 XP, then 60 more each level. Three daily challenges (200 XP each, the same for everyone that
    day, progress adds up over the day). Levels unlock looks: headwear (headband 2, hood 4, feather cap 6, iron helm 9,
    horned helm 13, crown 18), mohawk hair (3) and four outfit colours (5, 8, 11, 15). Locked choices show their level
    in Customize. Rules in `shared/progress.js` and `UNLOCKS` in `shared/data.js`; saved with your records.
  - **Lobby:** your level, XP bar, next unlock and record in a card on the left, today's challenges under it, "Level N"
    under your name. The stone dais is centred on you and sized to the whole party (you stand in front, friends a step
    behind); it's placed from the real positions on screen (`placeStage` in `client/lobby.js`).
  - **End of a match:** the winner and how (points, a Hearth, or time), every team's players with takedowns and falls,
    the best player with their picture, your numbers, and your XP line by line with the bar filling, "Level up!" and
    pictures of what you unlocked. The game behind is blurred. Fits a phone held sideways.
  - **Start of a match:** a band in your team's colour: "You're on RED", who's with you (party in gold), the goal and
    the count (4 seconds now).
  - **Music:** a lobby tune and a quicker, quieter loop with drums in matches, made in code like the sounds
    (`client/audio.js`, `SONGS`). Settings has Music on/off; M still mutes everything.
  - **Name:** the title sizes itself so "Hearthenfell" fits beside the menu on every screen.
- **Lobby, more finished (latest):** the match behind the menu is blurred and darkened, and its name tags and
  edge arrows are hidden, so the menu reads first. A bigger logo with "colors v colors" and the Inspirapixel name
  right under it; small pixel icons on the menu buttons (shirt, friends, flask, book, gear). Your party stands on a
  stone dais with a rim in your outfit colour; every empty seat shows a dark silhouette with a "+ Invite" tag (one
  for Duos, three for Squads, five for Sixes). The corner shows only "v0.2".
- **Finished lobby (latest):** a logo (the Hearth with red, blue and yellow flames) and "colors v colors"; menu along the
  top (Customize, Friends, Playtest, How to play, Settings: sound, start your look over, Playtest back to normal);
  "Your squad" over the party; your record in a card, a rotating tip and the version bottom left; the team size
  picker and a glowing Play button in one card bottom right; a soft spotlight and vignette over the match behind.
  At your armory (alive), a row of its weapons: tap or click one to take it (into an empty hand, else in place of
  the one you hold).
- **Team size in the lobby:** Fortnite-style, players pick Duos (2 a team), Squads (4) or Sixes (6) above
  the Play button; three teams by default, bots fill every empty seat. The lobby shows one Invite slot per other
  seat on your team. Same setting as Playtest's "Per team" (now 2/4/6, default 6).
- **Bots more human, teammate names:** bots no longer get sharper against real players (`bots.humanBoost`
  is 0). They need a moment to notice a swing before they can roll out of it (so quick attacks often land), take
  a short, varied breather after each swing (`pause` in each bot skill), react, turn and aim slower on Normal,
  and sprint and panic-roll less. Normal bots roll about 60 times a match (was about 200). Teammates show their
  name above them; people who came in your party (online, later: `f.party`) show in gold with a diamond.
- **Lobby and Customize:** the title screen is a lobby: your fighter on show between two Invite slots, Play at
  the bottom right, and panels along the top: Customize (name, body 1 or 2, skin, hair style (short, long,
  ponytail, bun, spiky, bald), hair colour, eyes, outfit colour, turn the preview, Surprise me), Friends (what's
  coming with online play), Playtest, How to play. Saved on this device (`Settings.look`, `Settings.name`). In a
  match you wear it with your team's colour on the tunic and your outfit colour on the trim; bots get random looks
  from the same lists. The options live in `CUSTOM` (shared/data.js); hair styles and body 2 are small edits to the
  frame grids (`styled` in client/body.js). The online plan is in PLAN.md.
- **Easier building:** in build mode, tap or click one of your pieces: a panel over it says what it is
  and offers its actions with their costs: Make it stone (walls), Upgrade to level N (armory), Remove (shows what
  you get back). The Remove tool left the build bar. At your armory, outside build mode, the prompt offers Take and
  Upgrade (U, or the Upgrade button on touch). Costs say what you have ("Needs 20 wood (you have 8)"). The Build
  button pulses during the safe start until you've built something. Chests give a weapon now and then (about 1 in
  15, Common or Fine, rarely Rare). Production shows: a mill or quarry paying out bounces, rings, throws sawdust or
  chips and floats "+6 wood" over itself; the armory's forge smokes; a watchtower flashes when it shoots.
- **The name:** Hearthenfell (it was Hearthfall until 14 Dec 2026; hearthfall.com was taken). Weapons: your team's Armory makes them. You come back holding the
  weapon you picked on the death card (sword, spear, axe, bow, dagger), or walk up to the Armory and press Use to
  take one. Its level sets their quality: build an Armory onto your Armory to upgrade (level 2: 80 stone + 60
  coins, Fine; level 3: 140 stone + 120 coins, Rare); destroy theirs and they're back to fists. Weapons, heals and
  fire break when you fall (only some coins spill). Chests rarely hold weapons: each gives coins, a heal and one extra
  (scraps, firebomb, plate or herbs), and chests are shared out evenly between the teams' sides of the map. The only
  Legendary weapons: golden chests in the middle (30%) and supply crates. Fighters have 125 health (was 100) so
  fights last a bit longer; herbs heal 30, elixirs 85. Mills and quarries show their payout (+6 wood / +4 stone to
  every teammate every 10 s) as a pop over you and sawdust or chips at the building. Bot raids also hit mills,
  quarries and outposts out in the open, stay on task on the way, and go for the door; stone walls have 550 health.
- **Buildings and territory:** you build wherever you like inside your territory (near your Hearth, or near
  any of your buildings; never in the middle plaza or right by a chest). Walls don't claim ground, so nobody can wall
  in the map. 2x2 buildings (`PIECES` in data.js, what they do in `BUILDINGS`): Armory (team comes back with a sword),
  Lumber mill and Quarry (wood or stone to every teammate every 10 s; built by trees or rocks, anywhere outside enemy
  territory), Watchtower (shoots enemies in range; the kill counts for whoever built it), Outpost (anywhere outside
  enemy territory; your team can come back there: pick it on the death card). Each claims ground round it and is
  worth 3-5 points to whoever destroys it. The Remove tool takes down your own piece for half its cost back. Walls
  complete themselves: a piece that only touches another at a corner gets the corner filled in, free. Arrow slits
  are gone.
  Bots no longer follow a fixed fort plan: every 2 s each team looks at what stands (whoever built it) and lists what
  its base needs: close the gaps (a walk out from the Hearth that escapes is a gap; they wall the spot that best
  joins walls already there, so they finish people's walls in their shape; the first piece is a door facing the
  middle), then the buildings it lacks, then stone. Walled in with no door, they take a wall down; buildings keep a
  tile of room round them so they never block a door.
- **Open forts, fists start:** a fort starts as its Hearth and four corner posts, with its plan drawn as an
  outline on the ground (walls, gold doors, white arrow slits). For the first 2 minutes no Hearth can be hurt
  (`match.safeTime`; a timer under the clock, banners at both ends, a shimmer round each Hearth). Everyone starts
  and comes back with nothing but fists (fists gather like a weapon); weapons, heals and armor are found, and all of
  it drops when you fall. While you're down the world greys and a card says who got you, with what, how much
  health they have left, what you dropped, and when you're back; you come back out of your Hearth's flames.
  Bots: everyone builds during the safe start (each takes the nearest missing piece, wood first, slits last, and
  they spread over different trees), and raids only start once Hearths can be hurt. Rolling clear of a swing that
  would have hit counts as a dodge (so you see DODGE on yourself, in white).
- **Colors v colors:** teams are Red, Blue, Yellow, Purple (no green: it would vanish into the grass). Bots have
  short plain names, Greek fire is now the firebomb, the middle is a grey stone plaza, and each Hearth burns in its
  team's colour with a glow on the ground.
- **Hearths are worth points:** putting out an enemy Hearth gives your team 25 points. The Playtest tab can
  make it 50, or make it win the match outright. Team scores are points now; kills are still counted on their own.
- **Polish pass (latest):** a felled tree lands as a log with its crown flat on the ground; a broken rock bursts into
  chunks; standing behind a tree fades only its leaves; enemy names only over the one you're targeting; damage
  numbers sit above the bars; the comeback panel has a backing; the middle plaza's ring is a muted inlay; the supply crate is
  bigger, iron-framed and X-braced, so it never looks like a chest.
- **Shipments:** no more light beam. The crate is flung in by catapult from your fort's side of the map:
  a shadow and a dashed ring mark the spot for 6 s, it tumbles in and lands a few steps from you, and it still
  flattens anyone standing in the ring. Rare and Legendary loot twinkles instead of having a light column.
- **Known gaps:**
  - Bot raids: a team plans a raid every minute or two; its fighters meet outside the target fort, hack at the same
    door or wall until there's a way in, then at the Hearth (360 health; 400 until 0.13.1). One falls about twice a match (0.9.0; `siege_check`).
  - Fists are only what's in your empty hand: everyone comes back with a weapon. The punch animation also
    shows when gathering.

## Launch checklist (audit of 15 Dec 2026)

A full play-through of every screen (lobby, each panel, countdown, building, fighting, falling, scoreboard, pause,
results) on a laptop (1280x720), a Chromebook (1366x768), a Pixel 7 and an iPhone 13 held sideways, judged against a
finished, published indie game. Speed was measured with the processor slowed 4x (cheap Chromebook) and 6x (cheap
phone). `[x]` = done.

**Must fix (before anyone outside sees it)**
- [x] **Online play before it goes online (Connor, 15 Dec):** (built and tested locally; see "Online play" below) real matches with other people, a party you can invite
      friends into, and friends: send a request, accept or decline, add by name. Plan in PLAN.md ("Online play").
      Needs a decision first: where it lives and how it shares InspiraPixel accounts with Olympus Hunt.
- [x] The page's description (what search results and shared links show) still describes the old Greek battle royale
      (Cornucopia, Favor, closing fog). Same in `package.json`.
- [x] Phones: the first-match guide strip sits right on top of the "Build your fort!" banner at the start.
- [x] Phones: messages ("A wooden wall of yours was destroyed") cover the Fire button; the Ship button half covers the
      corner of the map. (Messages now sit left of the thumb buttons; Ship sits beside Use.)
- [x] Name tags over teammates pile into each other when they stand together ("UMAYURI").
- [x] Build bar restyle: bigger icons, the name of each piece on phones too (phones show only the cost now, so a new
      player can't tell a door from a wall), costs in red when you can't afford them. (Done: pictures cropped and
      zoomed in whole steps, a wood or stone icon on each part of the cost, each part red when short, one row on phones.)
- [ ] The music and sounds (new in 0.9.0) have never been heard by a person. **Connor: please listen.** Recordings:
      `music-lobby.mp3`, `music-match.mp3` and `sounds.mp3` in `test/listen/` (made with `tools/record_music.mjs`; not committed).
- [x] No app icon, no browser tab icon, no install info (a web manifest). Needed for the Play Store and for "Add to
      home screen". (Done: icons made from the Hearth emblem by `tools/make_icons.mjs`, a tab icon built into the page,
      `public/manifest.webmanifest`. A designed store icon can replace it later.)
- [x] Privacy policy and credits pages. Google Play requires a privacy policy link for every app, even one that
      collects nothing. Credits: Inspirapixel, the fonts' licences, "made with Capacitor". (Done: in Settings under "Privacy and credits", and
      `public/privacy.html` for the store link; plus a Delete saved data button. Its web address waits on hosting.)
- [ ] Android app through Capacitor: project, landscape lock, splash screen, the phone's Back button pauses (instead of
      closing the game), keep the screen awake in a match, version number shared between the game and the app.
- [x] Lobby: the grey "+ Invite" silhouettes are gone (Connor, 15 Dec); just you on the stage.
- [x] Decide what a player sees from Playtest (a tool for us) and Friends (a "coming later" page) in a first release:
      hide them, or keep them. (Playtest is hidden: tap the version 5 times for it; Friends is real now.)

- [x] **Auto-lock building (Connor, 15 Dec):** aim assist for building, so the number keys alone can build a fort.
      The preview locks onto the best spot in reach that follows your walls (gaps that would close the fort first,
      using the bots' leak finder `sealJobs` in shared/bots.js; then the next tile along the wall you're next to or
      facing). Press 1 and a wall goes there; press 1 again for the next one. 2 locks onto your nearest wooden wall to
      turn it to stone, 3 puts a door into the nearest gap or wall, 4-8 find a good free spot (the bots' `findSpot`).
      The mouse wins when it has moved recently; on phones Place builds on the locked spot. Always show the locked
      spot first; with no spot, say why. Picking lives in shared/ so bots and people agree; placing still goes
      through buildCheck. (Connor turned down a separate "Close the gaps" button.) Done 15 Dec: `shared/autobuild.js`
      (`autoSpot`), gold corners mark the locked spot, a held key or Place keeps building every 0.3 s; tested on keys only
      at Chromebook size and with Place on a phone.
- [x] **Teammates follow your push (replaces the attack ping, Connor, 16 Dec: "ping is dumb when I'm trying to get
      players to think they're playing with players"):** no command to give bots. When a real player stays in an enemy's
      territory a few seconds or hits an enemy wall or building, up to four of the team come to help, each after their own
      short delay, and break in with them (0.13.0). The builder stays home; nothing on screen announces it. `shared/follow.js`; checked by `node test/follow_check.mjs`.

## Sieges and game flow

Connor, 15 Dec: "brainstorm ways coordinated attacks can more realistically defeat the enemy hearth and defences".

**Settled 21 Dec (0.9.0):** about two Hearths fall in a full match, and a fort without defences can be farmed. The ideas
below weren't needed for that; they're still open if sieges should feel bigger. When this was written bot-only matches put
out about 0 per match. Ideas to weigh, each judged on fun, fairness, readability on a
phone and how hard it is to build (to present to Connor with a pick of 3-4, then tune with sim_check to an agreed
target such as 1-2 Hearths per match):
- More damage to a wall or Hearth for each extra attacker hitting it at once (rewards a group, not a lone player).
- Siege gear that needs teamwork: a battering ram two carry, a powder keg to plant at a wall, ladders.
- The attack ping above, so a real player can lead the bots.
- An attackers' camp or outpost near the enemy so a push keeps its momentum.
- Timed moments that open forts up (a siege horn, a Hearth flare-up).
- Towers you can silence; defenders repairing under pressure.
- Look at the match minute by minute (build phase, first fights, mid game, the end, comebacks) for where it drags or
  ends too quietly.

## Online play (built 15 Dec, live since 16 Dec)

- **What works:** play with friends by inviting them from your friends list (no codes or links: Connor, 15 Dec; a
  room's code is only used inside the game); friends stand on the lobby stage; the
  leader picks the team size (and their Playtest settings) and presses Play; the server runs the match with bots in
  every empty seat; people can join a match that's on (they take a bot's seat) and leave (a bot carries on). What
  you do shows at once and is corrected from the server. Signed in with the InspiraPixel account (the one
  Olympus Hunt saved in the browser): friends by name, requests to accept or decline, who's online and in which
  room, invites that pop up as a card with Join.
- **How:** Hearthenfell has its own Cloudflare Worker (`server/worker.js`, settings `wrangler.jsonc`): it serves the
  game under `/hearthenfell/`, runs one Room (Durable Object) per room and one Hub (who's online, invites), and keeps
  friends in its own D1 database. Sign-ins are checked by asking Olympus Hunt's public `/api/me`; Hearthenfell never
  reads or writes Olympus Hunt's database or code. Updates are about 1.5 KB, 20 a second (30 KB/s); joining is 120 KB.
- **How it hides lag** (`client/netplay.js`, `shared/net.js`): every tick your page plays your own fighter with the same
  rules the server has (`guessTick` in match.js), and numbers the buttons it sends. Each update says which number the
  server got to; the page takes the server's fighter and plays the later buttons again on top, easing out what's left of a
  difference. The server keeps each player's buttons in a short line, waits a moment when it runs dry and catches up after a
  stall. Everybody else is shown a little in the past (`R.delay`, 5 to 12 ticks): the worse the connection, the further back,
  so a late update doesn't freeze them. Aiming leads by that much (`viewLag`). Damage is only ever the server's.
- **Checks:** `node test/net_check.mjs` (sync), and with `npx wrangler dev --var OH_API:stub` running:
  `node test/online_check.mjs` (a room, two players) and `node test/friends_check.mjs` (request, accept, online,
  invite, remove). In the browser, `?lag=100,60,300,3000` fakes a bad connection:
  100 ms there and back, up to 60 more now and then, and a 300 ms stall about every 3 s.
- **Not yet:** progress (XP, levels) still lives on each device; hiding enemies in bushes from the data sent (today a
  clever player could read where everyone is). (Done since: quick play with strangers (matchmaking, 16 Dec);
  reconnecting after a dropped connection and a cap on new rooms (21 Dec).)

### Putting it on olympushunt.com/hearthenfell (needs Connor: Cloudflare access and a go-ahead)
**Live since 16 Dec 2026** at olympushunt.com/hearthenfell/ (its own "hearthenfell" Worker; Olympus Hunt untouched).
To upload a new version from a cloud session: `npx wrangler login --device` (Connor opens the link it prints on his
phone and approves), then `node build.mjs && npx wrangler deploy` in arena/, then
`node test/online_check.mjs https://olympushunt.com` (two players, one room, a match, chat: on the real server).
1. In this folder: `npx wrangler login` (Connor's Cloudflare account), then `npx wrangler d1 create hearthenfell` and
   paste the id it prints into `wrangler.jsonc`.
2. `npx wrangler deploy`: creates the separate "hearthenfell" Worker (Olympus Hunt's Worker is untouched).
3. Attach it to the address: in `wrangler.jsonc` add
   `"routes": [ { "pattern": "olympushunt.com/hearthenfell*", "zone_name": "olympushunt.com" } ]` and deploy again
   (or Cloudflare dashboard > Workers > hearthenfell > Settings > Domains & Routes > Add route). Cloudflare's docs:
   a route "takes precedence" over a Custom Domain on the same hostname, so only /hearthenfell... goes to it.
4. Check: olympushunt.com still plays Olympus Hunt; olympushunt.com/hearthenfell/ plays Hearthenfell; sign in on
   Olympus Hunt, then Hearthenfell's Friends panel says "signed in as ...".
5. The early-access banner on Olympus Hunt's page is the one change to Olympus Hunt: only with Connor's go-ahead, and
   publishing it means pushing to main.

## Gentler bots for new players (Connor, 16 Dec: "the bots are too hard for new players")

- Every player used to meet normal bots (Bot skill was only in Playtest). Now the bots on the **other teams** go easier
  while you're new, by your level (`NEWCOMER` / `foesFor` in config.js). **Changed 16 Dec** (Connor: "now the bots are
  too easy"): **replaced the same day** by bots that adapt out of sight (Connor: "not nerfed for a low level; based on
  everyone's XP and adaptive, under the table"): see adaptSkill/skillFor in bots.js and test/adapt_check.mjs.
  Before that: only level 1 met **steady** bots; from level 2 they were normal. Before that it was: level 1 **gentle** (new), levels 2-3 **easy**,
  levels 4-5 **steady** (new, between easy and normal), from level 6 normal. Bots on **your** team stay normal so they
  still help. `cfg.bots.foes` is that skill; a bot on a team with no real player on it uses it (`brain` in bots.js).
  Bot-only matches (title screen, sim tests) are unchanged.
- The client adds `foes` to the match rules (`matchRules` in menus.js); online, the leader's level decides for the room
  (the server takes it like the other Playtest choices). Playtest has an "Enemy bots" row (By level / each skill).
- `node test/newcomer_check.mjs` (removed when the bots became adaptive; `adapt_check` replaced it): the rules, then a gentle bot plays a person's seat on the same 8 maps against each
  step. 16 Dec: the seat's team won 1/8 against normal bots (avg place 2.75 of 3), 2/8 against easy, 7/8 against
  gentle (avg 1.13); takedowns 3.1 → 5.9 a match. With gentle bots a first match is usually won (~300 XP, so level 2
  after about one match); normal bots from roughly the 10th match.
- build.mjs writes its section labels with / on Windows too (they came out with \ there).

## Chat, and bots that play like people (Connor, 16 Dec)

Connor: hold the Olympus Hunt release until online play fully works; bots should behave like players (people will
complain about obvious bots); a chat like Olympus Hunt's, in the match.

- **Chat** (`shared/chat.js` rules, `client/chatbox.js` screen). Enter talks to your team, Shift+Enter to everyone;
  the chat button (top left, next to Pause) opens the box: every line so far, six ready-made lines to tap (Push with
  me!, Help at our Hearth!, On my way, Need wood, Nice!, gg), a line to type in and Team/Everyone. New lines fade from
  the bottom-left corner after 9 s. Settings: hear everyone, my team only, or chat off. Five lines per 8 s at most; a
  short list of slurs and swear words is starred out by the rules (so the server does it online). Lines are 'chat'
  events like any other; the server sends a team's lines only to that team (`broadcast` in `server/worker.js`), and
  passes lines in the room between matches straight on. Same look and sounds as Olympus Hunt's room chat.
- **Bots are silent** (Connor, 16 Dec: "make them silent but intelligent"; this replaced bots that chatted like
  people, with small talk, remarks on the match and "gg"). They never type a line, but they still understand calls
  and **do what they're told**: "help at our Hearth" / "defend" / "home" brings up to three teammates back
  (`callHome` in follow.js), "push with me" / "attack" / "go" brings them along to what you're hitting or the nearest
  enemy Hearth (`callPush`); they also come along by themselves when they see you push (follow.js).
- **Names:** bots are named like people name themselves (mossy_toad, Fern27, SlyFox, Kit_04...), never "Bot".
- **Habits** (`brain` in bots.js): 6 in 10 bots steer like keyboard players (eight directions, a small zigzag on long
  walks); every bot looks around during the countdown; now and then one stops for a second to look about (never in a
  fight or a raid); some swing at the air after a takedown. Tested: no stuck bots, follow_check still passes.
- `node test/chat_check.mjs`: lines cleaned, spam slowed, help/push acted on, and not one line from a bot all match.

Ideas for later (Connor may want competitive play against only people): a **Ranked** queue with people only (no bots,
so no question about them), matchmaking by level, and a season leaderboard on the InspiraPixel account.

## Early access and online (Connor, 15 Dec)

- **Step 1, early access on olympushunt.com (solo with bots):** Connor wants it on Olympus Hunt's domain for now. A
  copy of the built game at the repo's `public/hearthenfell/index.html` would be served at
  olympushunt.com/hearthenfell/ with no change to Olympus Hunt's server code, settings, database or Durable Objects
  (checked read-only 15 Dec: the Worker serves every path outside `/api/` as a file; there's no service worker; saved
  data doesn't clash: Olympus Hunt uses `olympus-hunt/...`, Hearthenfell `arena....`, and Delete saved data only
  removes `arena.` keys). Plus a small, dismissible "Hearthenfell, early access" banner on Olympus Hunt's page, an
  "Early access" label in the game and a feedback link (Connor picks where). This is the one permitted exception to
  "don't touch Olympus Hunt", and going live means pushing to main: **only with Connor's go-ahead at each step.**
- **Step 2, real online play:** private rooms first (a room code or invite link, bots fill empty seats; one Durable
  Object per match runs src/shared), then accounts, friends and parties. On the same domain that means adding to
  Olympus Hunt's live Worker, or giving Hearthenfell its own Worker on a subdomain (e.g. play.olympushunt.com).
  Connor's decision.

**Should fix (makes it feel finished)**
- [x] The match HUD is small on a laptop and Chromebook: wood/stone/coins, the clock, the "Hearths safe" timer and the
      kill feed use 10-12 px text, and the health bar is thin. Scale the HUD up a step on big screens.
- [x] (16 Dec: the Level button under your name opens Your progress.) Phones never show your level progress or daily challenges (the lobby hides that card for room). Add a small
      level badge you can tap to open them.
- [ ] Settings are thin: only Sound and Music on/off. Add volume sliders (effects, music), screen shake on/off, and
      "reduce flashing". Bigger text would help phones. (Done 16 Dec: volumes, shake, chat, fps; still open: reduce
      flashing, bigger text.)
- [x] The fist icon in the weapon slots reads as a face.
- [x] The start banner's small line ("Hearths are safe for 2:00 ...") is grey on grass and hard to read.
- [x] (16 Dec: 60 now; the backdrop is softened in the picture 15 times a second.) The lobby runs at about 38 frames a second even on a fast machine, because the blur behind the menu is redone
      every frame. Fine on a good GPU, but a cheap Chromebook will feel it. Blur a still picture instead, or draw the
      backdrop at half size.
- [ ] `style.css` has piled up: many later rules override earlier ones (the phone rules for the lobby are spread over
      eight separate blocks). Merge them so each part of the screen is styled in one place.
- [x] Results: the best player line says "You (you!)" when it's you.
- [x] (17 Dec: client/start.js.) A first-time player lands straight in the lobby. A short "tap to start" title moment (logo, Inspirapixel)
      would also unlock sound properly on phones.
- [x] (Decided: olympushunt.com/hearthenfell/, live 16 Dec.) Hosting on inspirapixel.com is undecided (alongside Olympus Hunt, or its own site); needed before online play
      and for the privacy policy's address.

**Nice to have**
- [x] Diagonal walking frames (Connor, 16 Dec: "in later versions"): fighters face 8 ways instead of 4. (17 Dec: standing,
      walking and running; swings still use the straight views.)
- [ ] Rebind keys; a left-handed layout for touch.
- [ ] Colour-blind help: teams are told apart by colour alone (red/yellow/blue/purple). A small shape per team on
      flags, name tags and the scoreboard would help.
- [ ] Controller support (Chromebooks and Android both take game pads).
- [ ] A match recap card to share.
- [ ] Trademark check on the name before launch (see PLAN.md).

**What's already good:** no errors anywhere in the walk-through; matches stay at a smooth 60 frames a second with the
processor slowed 4x and 6x; the pixel art is consistent and readable in a fight; the results screen, pause menu and
scoreboard fit every screen; the team reveal and callouts feel like a real game.

## Playing it

- Open `public/index.html` (double-click works). The **Playtest** tab sets teams (2/3/4), per team (4/6/8), kills to
  win (50/100/150), what a Hearth is worth (25/50/the win), time limit, bot skill, run speed, damage and stamina. Saved in that browser.
- Laptop: WASD move, Shift sprint, Space/right click roll, mouse aim and click to attack, E use, Q swap, H heal,
  G firebombs, T shipment, B build (1-4 pick a piece; click, or drag for a straight line; right click or B to stop),
  Esc pause.
- Phone: the stick appears where the left thumb lands (push past its ring to sprint); the red button attacks the
  enemy with red corners (drag from where the thumb lands to aim by hand); Roll, Use, Heal, Swap, Fire, Spell, Ship and
  Build round it. Fire and Spell: tap to throw at the best target, drag to aim, slide back to call it off. In build mode the red button becomes Place, the pieces sit in a grid above it, Next moves the preview.

## Changing it

1. Edit `src/`. Rules in `src/shared/` (no drawing, no keyboard: this part runs on the server later), the screen in
   `src/client/`, HTML and CSS in `src/page/`.
2. `node build.mjs` makes `public/index.html` (and `dist/artifact.html`).
3. Run the checks for what you touched, and all of them before a version goes live (the table below).
4. **Look at a screenshot** before calling anything visual done: `play_check`, `hud_check` and `tools/audit.mjs` save them
   in `test/shots/` (not committed).
5. `node tools/sprite_sheet.mjs` draws every fighter frame big; `node tools/record_music.mjs` records the music and every sound to
   `test/listen/`; `node tools/make_icons.mjs` remakes the icons from the emblem (then build again).

| Check | What it's for |
|---|---|
| `node test/sim_check.mjs` (about a minute on 4 cores; `quick` for fewer matches) | 25 bot-only matches: the same seed replays the same match, nobody inside anything solid, health and stamina in range, scores add up, no more than 2 bots stuck (each listed with seed, time and place), not too many route searches. Prints the balance report |
| `node test/play_check.mjs` | the real page on a laptop and a phone: a whole match, falling, results, all five spells |
| `node test/touch_check.mjs [pixel\|iphone]` | real touches: stick, lock, aim, throwing, early presses, building, the piece panel |
| `node test/build_check.mjs` | building: a tap builds, a drag draws a wall line, a held finger or a right-click opens a piece's panel (and nothing else does) |
| `node test/hud_check.mjs [device]` (about 1.5 minutes for all 10) | nothing on the match screen overlaps or runs off it, in 9 situations |
| `node test/lag_check.mjs [good\|ok\|bad\|awful\|lossy\|spare\|away\|mech\|mortar\|mace\|climb]` | the netplay on five kinds of connection, without a browser (and driving a Golem, and climbing into one): how fast a press shows, how often others freeze or jump, how far your fighter is pulled back |
| `node test/siege_check.mjs [matches] [team size]` (about a minute) | how often Hearths fall in full matches, and that a fort without defences falls more |
| `node test/walk_check.mjs` (about 15 s) | speed comes and goes smoothly; the body comes round to the aim; the legs step the way you walk, also in a swing; a phone's run is face first |
| `node test/mech_check.mjs [matches\|rules\|turrets\|crowd\|dodge\|home]` (32 matches: about 1.5 minutes) | the Golem's rules; a Golem with 3 or 4 enemies round it (`crowd`: can it turn, do slams land, is its back still open); `dodge`: how often a slam hits the bot it is meant for; bot matches with and without it; `home`: do bots' Golems find their way out of a full base; the same charge at the same fort with 0, 1 and 2 Turrets |
| `node test/mech_play_check.mjs` | the Golem in the real page, two phones and a laptop: pay, it stands there, walk up, get in, walk, slam, bolt, wrecked |
| `node test/feel_check.mjs` (no browser) | landed supply crates are solid, open from beside, never plug a gap; sprinting drains slowly out of a fight, at the full rate in one |
| `node test/party_chat_check.mjs <server>` | two friends in a party write to each other in the lobby |
| `node test/hit_check.mjs` (no browser, 2 s) | online, a blow counts where you saw somebody, and a roll still saves them |
| `node test/line_check.mjs` (no browser, a moment) | the sign for a poor connection: when it shows, and that one late answer or a busy computer isn't enough |
| `node test/lesson_check.mjs` (no browser, 30 s) | a new player's first match: enemies leave them alone, their team leaves the gap and the Armory |
| `node test/weapon_check.mjs` (no browser) | the mace's sprint stop and splash, the scythe's reach and pull, neither in a match with an older page |
| `node test/gather_check.mjs` (no browser) | every weapon gathers at the same speed, and a tree or rock gives exactly what it holds |
| `node test/long_check.mjs [a page]` | six minutes of a match in the real page, in 15 seconds, on a laptop and a phone: no frame may fail |
| `node test/busy_check.mjs` (no browser) | a player's teammates get their buildings up about as soon as other teams, and don't stand about |
| `node test/smooth_check.mjs` (about 12 s; run it alone) | even scrolling, your fighter still on the screen, the frame pacing with made-up screens, the fps breakdown |
| `node test/gun_check.mjs` | the Mortar's rules: where it may stand, getting on and off, loading, where it lands and whom it hurts, old pages, nonsense from a page |
| `node test/mortar_check.mjs` (about 45 s; also `online <address> [an old page's file]`) | the Mortar in the real page: it lands where the ring was, on three phones, with a mouse and with keys; online, two pages in one room |
| `node test/sound_check.mjs` (about 35 s) | every sound asked for exists; in a real match there's music, footsteps, more with danger, and quiet in a hidden tab |
| `node test/door_check.mjs` (about 30 s) | bots' doors: two in most closed rings, clear on both sides, and nobody shut in |
| `chest_check` · `spell_check` · `adapt_check` · `chat_check` · `follow_check` · `net_check` | one part of the rules each (the comment at the top of each says what) |
| `node windows/test/crossplay_check.mjs` (about 30 s; the Windows checks need Windows, Node, `windows/build.ps1` and the local server on 8789, no Playwright) | a player in the Windows game and one in a browser: one party, one match, each sees the other walk |
| `node windows/test/gpu_check.mjs` (not beside crossplay_check: one app at a time on an address) | inside the Windows game: which graphics chip, WebGL 2 and WebGPU, and what full-screen effects cost |
| `node windows/test/update_check.mjs <live\|off\|odd\|party\|match>` (up to 80 s; the five can run side by side) | the Windows game updates itself, waits during a match or party, and opens with no internet or a broken page |
| `node tools/audit.mjs [laptop\|chromebook\|pixel7\|iphone13]` | a picture of every screen, and any errors |
| `node tools/compare_view.mjs <old arena folder> [moments]` | the same moments drawn by two versions, pixel by pixel: for drawing changes that shouldn't show |
| `node tools/try.mjs "PIECES.hearth.hp=300; CFG.fighter.hp=140"` (about 3 minutes; `--n`, `--team`, `--seed`) | what a number does: whole matches, bots only, today's and yours on the same maps, side by side, with how much is chance |
| `node tools/duels.mjs [--players] [--n 120]` (under a minute) | which weapon beats which, one against one, with players who miss |
| `node tools/seats.mjs [--n 32] [--team 2]` (a minute) | what a match is like from one seat: lives, waiting, weapons, buildings, coins, whether being ahead decides it |
| `node tools/bench_view.mjs <old.html> <new.html[+mechs\|+mortars\|+man]> [--calm] [--mechs] [--rate 6]` (run it alone) | how long a frame takes in two builds, on a slowed phone |

**Don't run `node build.mjs` just before or during the online checks:** the local server restarts and drops everybody.
**Online checks** need the local server: `npx wrangler dev --var OH_API:stub --port 8787`, then `online_check`,
`friends_check`, `mm_check`, `rejoin_check` (each takes another address as its first argument, such as
`https://olympushunt.com`; `friends_check` only works against the local one). Someone gone silent: start the server with
`--var QUIET_MS:4000` and run `node test/online_check.mjs http://127.0.0.1:8787 quiet`. To play it yourself, open
http://localhost:8787/hearthenfell/. The browser checks need Playwright (installed globally in the cloud sessions).

Slow checks can run side by side by naming one device each, up to about three browsers at a time on 4 cores.
In a page, `window.ARENA` is the running game (`G` in main.js: the match `m`, your fighter `me`).

Rules for the source (the build explains itself if broken): imports on one line; export only with
`export function / const / class` or `export { a, b }`; never `export let`; one name per `export const` (the
bundler only sees the first of `export const a = 1, b = 2`; since 0.9.0 the build stops if a name you import isn't there). **Rules code never uses
`Math.random()` or the clock**: use `rnd(m)` (the sim check catches it).

## Tuning: which number does what

All in `src/shared/config.js` and `src/shared/data.js`.

- **Match:** `match.teams`, `teamSize`, `killsToWin`, `timeLimit`, `respawn`, `fallbackRespawn`, `spawnShield`, `hearthRelight`.
- **Feel:** `fighter.speed`, `sprintMul`, `stamina`, `staminaRegen`, `regenDelay`, `sprintCost`, `rollCost`,
  `exhaustedUntil`, `rollTime`, `rollSafe` (the window nothing can hurt you), `rollSpeed`.
- **Weapons** (`WEAPONS` in data.js): `dmg`, `reach`, `arc`, `windup` (the warning), `recover`, `moveMul`, `knock`.
  How they *look* in the hand is screen-only, in `src/client/render.js`: `carryAngle` (resting carry per weapon) and
  `STIFF` (how springy: higher snaps faster, lower swings heavier).
  An unarmored fighter at 100 health falls to about 6 sword hits (2.5 s of steady hitting).
- **Building:** `PIECES` in data.js (cost, health); `build.pieceCap`, `vsMelee` / `vsAxe` / `vsArrow` / `vsHearth`
  (how hard each hit hurts a piece), `build.fire` (firebombs), `map.buildRadius` (how far from the Hearth you may build),
  `map.fortClear` (the open meadow round each fort), `gather` (wood and stone per hit; `tree`/`rock`: how much one gives before it goes;
  `regrow`/`reform`: seconds to come back).
- **The Golem and the Turret:** `mech` in config.js, `BUILDINGS.turret` and `PIECES.turret` in data.js.
- **Money:** `coins.kill`, `coins.chest`, `shipment.cost`, `shipment.flightTime` (how long the landing spot shows), `chests.refill`, `loot.despawn`.
- **Sieges:** a Hearth's health is `PIECES.hearth.hp` in data.js; how much fire hurts one is `build.fire`; how often bots raid and
  who is in bots.js. Run `siege_check` after any of them.
- **Sound:** each sound is a few lines in `SFX` (client/audio.js), the music is client/music.js. **Particles:** the kinds and
  how many (`setBudget`) are in client/parts.js.
- **Bots:** `bots.skills`, `bots.humanBoost` (sharper per real player on another team). Brains in `shared/bots.js`.
- **Progress:** `shared/progress.js`: `LEVEL_XP` (the level curve), `matchXP` (what a match is worth), `CHALLENGES`
  (the daily pool), `CHALLENGE_XP`, `FIRST_WIN_XP`. What unlocks when: `UNLOCKS` in data.js.

## Balance report (`node test/sim_check.mjs`, bots only, matches to 50 points, 21 Dec, 0.9.0)

| Match | Length | Lead at the end | Hearths out | Kills by weapon |
|---|---|---|---|---|
| 3 teams of 6 (10 matches) | 4.1 min | 13 | 1.1 | sword 30%, axe 25%, spear 20%, fists 13%, dagger 6%, bow 6% |
| 3 teams of 6, hard (3) | 3.7 min | 19 | 0.7 | sword 31%, axe 25%, spear 21%, fists 8%, dagger 8%, bow 7% |
| 3 teams of 6, easy (3) | 4.0 min | 21 | 0.7 | sword 34%, axe 31%, spear 14%, fists 13%, dagger 4%, bow 3% |
| 2 teams of 6 (3) | 5.3 min | 7 | 0 | axe 34%, spear 28%, sword 23%, fists 8%, bow 6% |
| 4 teams of 4 (3) | 5.8 min | 18 | 0.7 | axe 36%, sword 25%, spear 16%, fists 9%, bow 7% |
| 3 teams of 2 (3) | 8.5 min | 26 | 0.7 | axe 39%, sword 22%, spear 17%, bow 12% |

These are half-length matches. **Full ones (`siege_check`, 32 of them, 3 teams of 6): 1.94 Hearths, 7.0 min, won by 27
points**, at least one Hearth in every match.

## Next

- Watch real play: is time-to-kill right with rolls, is building worth it, do forts get raided?
- Progress lives on this device for now; XP, level and unlocks should move to the InspiraPixel account, with the server
  working out the XP (the rules are already in `shared/`).
- Send each phone only what it may see (nobody in a bush).
- The rest: "Where to look next" and "Waiting on Connor" at the top.

## Rules for working on this (from the owner's other projects)

- Ask before pushing to `main`. This work is on the branch `claude/pensive-lamport-hycwyu`.
- Commits use Claude's identity. One commit for `src/` (+ tests, notes), one for the built `public/index.html`.
- Don't touch Olympus Hunt (repo root `public/`, `src/`, `wrangler.jsonc`, `game-src/`) or Brick & Coin.
- Anything visual: look at a screenshot before calling it done (`test/play_check.mjs`, `tools/sprite_sheet.mjs`).
