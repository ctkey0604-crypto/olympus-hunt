# Handoff: finishing Hearthenfell, and giving Windows its own graphics

Written 27 December 2026 for a new chat that starts with nothing. Read this first, then `NOTES.md` (how everything works,
how to build and test) and `PLAN.md` (what the game is). Where they disagree, this file wins: PLAN.md says mobile first, and
that's old. Computers come first now, and phones must keep working.

Connor makes this game and doesn't code. Use plain words, keep messages short, and show pictures.

This repo is public. Never write anything private in it (emails, passwords, keys, player data, details of anyone’s computer).

## The job

1. **A Windows version that looks much better than the web version**: light, particles, weather, everything. Start here.
2. **Both versions play together.** One game, one set of rules, one server, the same matches and parties.
3. **Cleaner screens for both**: more professional, less cluttered, easier to understand without being told.
4. **A really good tutorial.**
5. **Everything else that looks unfinished, repetitive, generic, AI-made or unoriginal**: menus, combat screen, fighting,
   building, gathering, bots, maps, animation, sound, wording, the reasons to play again. The mechanics are open to change too.

It's in free early access on itch.io, and Connor is aiming for Steam quality. A paid Steam version of the Windows game is a
hope for later, not decided. Most of the players are on school Chromebooks, so the web version stays free (decided; Windows costs $0.99 on itch.io) and has to play
well on a small screen, a trackpad and a slow processor.

Be honest and picky. Don't call something good to be nice.

## Where things are

- Newest code: branch `claude/hearthenfell-0.17`, folder `arena/`. Version 0.17.3 is live. Other branches are older.
- Work on a new branch from it, `claude/hearthenfell-finish`. Commit and push there as you go. Never force-push, never push
  to `main` (that puts Olympus Hunt live), and leave Olympus Hunt alone.
- `src/shared/` rules (also run on the server), `src/client/` drawing, input, menus, sound, `src/page/` HTML and CSS,
  `server/` online play, `windows/` the Windows game (`Hearthenfell.cs`, WebView2), `build.mjs` joins it into one page.

## Two versions, one game

### What is true today
- Both versions run the same page. The Windows game keeps a copy on the PC, opens that, and fetches a newer one from the
  live address while it's open (at the start, then every 20 minutes). It switches over on the title or in an idle lobby.
- **Crossplay works.** Checked with `windows/test/crossplay_check.mjs`: a Windows player and a web player joined one party by
  code, played in the same online match, and each saw the other move.
- **The graphics chip is there to use.** Checked inside the real Windows game with `windows/test/gpu_check.mjs`: WebGL 2,
  WebGPU and floating-point targets all work. On a mid-range gaming PC at 1920x1080, handing the picture to the chip and
  going over it 20 times took about 2 ms of the 16.7 ms a frame has. An ordinary laptop has far less: measure on one.
- Today's drawing uses no graphics-chip effects at all. It is plain 2D canvas: `#game` (about 480x270, enlarged by a whole
  number so the pixels stay sharp), `#gameMe` (your own fighter, apart so it moves smoothly) and `#gameMarks` (names, bars).
  The combat screen is HTML on top. Particles are in `src/client/parts.js`, at most 600 at once.

### How to split them (a plan, not built or tested yet)
- **Never fork the rules or the server.** `src/shared/` and `server/` stay one copy. Only drawing, sound and settings differ.
- Put the Windows graphics in their own files (say `src/desktop/`), and have `build.mjs` make a second page, say
  `public/desktop/index.html`. The web page must not get bigger or slower because of it: compare its size before and after.
- The Windows game asks for the normal address and says `HearthenfellApp/2.0` in its user agent. If `server/worker.js`
  answers that with the desktop page, people who already have the 0.17.3 download should get the new graphics by themselves.
  Test that with the real 0.17.3 file first. `windows/build.ps1` packs `public/index.html` into the download, so that has
  to become the desktop page too (then a new download goes on itch.io).
- If the graphics chip fails or the effects crash, fall back to today's drawing by itself. A broken page reaches every open
  Windows game within 20 minutes.
- **A graphics slider in Settings on Windows** (Connor asked for it): players move it themselves, from plain and fast to
  everything on, and see the change at once. The game picks a good place for the PC the first time. Smooth at 60, 144 and more frames a
  second, right at 1366x768, 1920x1080, 2560x1440, 4K and ultrawide.
- **Better looking, never an advantage.** Same camera distance, same things visible. Darkness, fog, smoke and weather may
  not hide or show an enemy differently from the web version.
- `PAGE` in `src/shared/data.js` goes up only when a match gets something new to draw (NOTES.md says how).

### What the Windows version could have (ideas: choose, and find better ones)
- **Fire that lights the world.** The Hearth is the most original thing in this game. Let it throw warm, moving light on
  walls, faces and trees; let the fort go cold and dim when it's put out. Firebombs, spells, Turrets and forges light up too.
- Shadows that follow the light, glow, heat shimmer, embers and smoke that catch the light, sparks that bounce.
- Many more particles, each kind with its own movement; marks that stay (scorches, chips, footprints, broken wood).
- Weather and air for each land, wind through trees and grass, water that moves and reflects, small animals.
- Smoother animation, heavier hits, richer sound in stereo.
It must still look like pixel art. Blurry, washed-out or over-glowing is worse than plain. Teams' colors must stay clear.

What turns out cheap enough may go to the web version as well.

## Cleaner screens (both versions)

Connor's words: "more finished and more intuitive", laid out the way real online games do it, "more professional and less
cluttered". Take inspiration without being afraid. Take ideas and layouts that work, never another game's
art, text or logos.

Seen in screenshots. Check these, then find much more:
- Almost every panel and button is the same dark box. Pause is a stack of them.
- Small spaced-out capital headings, and facts joined with "·", are everywhere. That looks AI-made.
- The lobby's top menu looks like a website's.
- When a match starts, a big color band covers the top half of the screen and hides teammates' names.
- Name tags overlap each other, the scores and the resources, and are hard to read.
- The match screen has something in every corner and along the bottom from the first second, before you own any of it: two
  identical "Fists" slots, empty healing and firebomb slots, Build, Shipment. Show things when they start to matter.
- The minimap and the scores sit on top of fighters.
- The clock starts at 30:00, but bot matches average about 6 to 11 minutes.
- "colors" in one place and "colours" in another. American spelling everywhere players read.

For each screen ask: what is the one thing the player should see first, what can go, and what can the world show instead?

## The tutorial (both versions)

Today it's five lines of text in a corner box (`src/client/guide.js`), in the middle of a real match with enemies: punch trees,
wall in the Hearth, build an Armory, take a weapon, take down an enemy. It never shows what a Hearth is for, and it never
covers rolling, sprinting, healing, upgrades, shipments, spells, Golems, Turrets or Mortars. "How to play" is a list of 13 or
so lines of keys.

What Connor wants is a real good one. Aim for:
- Learn by doing, one thing at a time, in a safe place first: move, hit, gather, build, protect your fire, put out theirs.
- Show it in the world (a light, an arrow, a teammate who does it) before using words. Short words when you do.
- The exciting part early: put out a Hearth within the first few minutes.
- The advanced things later, the first time each one matters, once.
- It can be skipped, played again, and works with keyboard and mouse, trackpad and touch.
- It ends by going straight into a match that a beginner can enjoy.
Study how the best games teach: George Fan's talk on teaching in Plants vs. Zombies, Portal, Brawl Stars, Clash Royale,
and research on tutorials (Andersen and others, 2012, "The Impact of Tutorials on Games of Varying Complexity").

## How to work

**1. Look.** Play whole matches, all three lands, every team size, both versions. Pictures of every screen at 1366x768,
1920x1080 and 2560x1440, and frame by frame in fights. Judge it like a stranger who just paid for it on Steam. Also check:
all three lands put the forts in the same triangle; there are large empty stretches of ground; about half of all wood and stone
is never spent while coins are short; NOTES.md has an old "weakest first" list.

**2. Study.** Read real sources online, not from memory. For each lesson say what it changes here, with the link.
- Game feel: Steve Swink's "Game Feel", "The Art of Screenshake", "Juice it or lose it", Celeste's forgiving controls, and
  studies on juicy feedback, including where too much hurts.
- Screens: Game UI Database, Game Accessibility Guidelines, Xbox Accessibility Guidelines, Fagerholt and Lorentzon's "Beyond the
  HUD", how good online games lay out a lobby, a match and a results screen.
- Light and effects in 2D pixel games: how Hyper Light Drifter, Dead Cells, Sea of Stars, Noita and Children of Morta do it.
- Why people keep playing: self-determination theory in games, first sessions.
- Similar games and what their players complain about: King Arthur's Gold, Fat Princess, Rust, Brawl Stars, Battlerite, Hades.
- What makes players call a game AI-made or an asset flip, and what makes a Steam page look professional.
- For later: whether a WebView2 game works well on Steam (overlay, achievements), or needs a different shell.

**3. Show, then stop once.** A ranked list: what's wrong, a picture, why it matters, your fix. Then, made in the real game and
not just described: two or three looks for the menus and combat screen, and the Windows graphics on one land, beside today's
picture. Plus the tutorial's steps in plain words. Say which you'd pick. Connor chooses.

**4. Build**, in this order unless Connor says otherwise: the Windows graphics, the cleaner screens, the tutorial, then the rest of
the list, biggest difference first. For each part:
- Change it, run its checks, and look at before and after yourself.
- Fighting and balance: measure before and after with `tools/` (`try`, `duels`, `seats`, `economy`). What doesn't help comes out.
- You can't hear. Make a simple page where Connor plays the sounds and music and picks what's good.
- Small things: decide. Big changes to how the game plays: ask.

## Keep these (Connor has already decided)

- The press-to-start title screen.
- Minimal menus. Nothing gimmicky.
- itch.io and Windows play in full screen, with the styled mouse pointer everywhere.
- The Windows game is the real game on the PC, not a launcher, and it updates itself. With no internet you play bots.
- The lands have no names shown. No rarity odds in the crate menu. No building skins. Crates stay occasional.
- Turrets only shoot Golems. The mace is hold to charge, let go to swing.
- Nothing you can pay for makes you stronger.
- The studio is InspiraPixel, spelled that way. No slogan, no Brick & Coin, and never show players the game's web address.
- Existing saves and accounts keep working. Never touch the live database, or Olympus Hunt's account server.

## Going live

- **Ask Connor before anything goes live, every time.** Every change reaches both versions.
- In `arena/`: `node build.mjs`, then `npx wrangler deploy`. Check the live page at once. To go back: `npx wrangler rollback
  1ecad37c-b0b1-467f-a3a2-ee5421bf39eb` (0.17.3; 0.18.1 is live since 28 December, see NOTES.md).
- A new Windows download goes on itch.io when `windows/` or what's packed in it changes: `windows/build.ps1`, then upload
  `dist/Hearthenfell-Windows.zip` under the same name.
- Don't open windows over the screen while Connor uses the PC. The checks in `windows/test/` use a hidden desktop.

### The itch.io page
The page already says that you're playing the web version there, that Windows has its own download, and that both play together.
**Once the new graphics are live, and not before**, add them (Connor asked for this), with pictures of the real thing:

> On a Windows computer? The free desktop version has better graphics: [what it really has, such as firelight, weather and
> bigger effects]. Both versions play together, so you can join friends who play in a browser.

## Checks

NOTES.md, "Changing it", lists them all. Those with a page need Playwright. The Windows ones need only Windows and Node
(first `node build.mjs`, `windows/build.ps1`, and the local server on port 8789):
- `node windows/test/crossplay_check.mjs`: a Windows player and a web player in one party and one match.
- `node windows/test/gpu_check.mjs`: what the graphics chip can do, and what effects cost. (Not at the same time as the one above.)
- `node windows/test/update_check.mjs <live | off | odd | party | match>`: opening, updating, no internet, broken pages.

Add one that matters most for this job: the same moment in both versions, showing the same fighters in the same places.

## Finished when

- Windows looks clearly better than the web version in a side-by-side picture, and stays smooth on an ordinary laptop.
- The web version is no slower on a cheap Chromebook than 0.17.3.
- Web and Windows players still share matches.
- A new player understands the game and has fun in the first five minutes without reading a wall of text.
- No screen looks like a template, and everything looks like one game.
- Hits, building and putting out a Hearth all feel great, and there's a real reason to play again.
- All checks pass, and you've played full matches on the final version.

At the end, tell Connor honestly what still isn't Steam quality.
