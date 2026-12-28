# Finishing Hearthenfell: what I studied, what's wrong, what comes next

Written for Connor to choose from, 27 December 2026. Nothing here is live.

**Already done since the first version of this list:** the Windows version is a real program with its own graphics, a Settings screen with a graphics
slider, keys you can change, FPS and frame time; weapons swing and land with weight; fifteen new auras; aiming goes exactly where the mouse points, and
the red corners round an enemy are gone except on phones.

## What I studied, and what it changes here

| Lesson | What it changes here | Where from |
|---|---|---|
| In a fight, people see the edges of the screen only from the corner of their eye. Big single numbers and bright bars can be read that way; small text and look-alike boxes side by side can't. | Big scores, health as a bright bar, no rows of matching dark boxes, no small text at the edges during a match. | [Bob Tilford, a games user researcher, citing vision studies](https://www.gamedeveloper.com/design/perceiving-without-looking-designing-huds-for-peripheral-vision) |
| The main button should be the biggest, brightest thing on the screen, with your character in the middle and your friends' spots beside it. | Play is one big button, your fighter stands in the scene, friends join you round the fire. | [Brawl Stars critique, a design school](https://ixd.prattsi.org/2025/02/design-critique-brawl-stars/) (opinion, not a test) |
| Players often leave after a match because they want the next one sooner and can't skip ahead. | Results: one big "Play again" that works at once, the rest of the numbers a click away. | [Tim Baijens, watching 16 Overwatch matches](https://www.gamedeveloper.com/design/how-post-game-screens-keep-us-playing-or-don-t-) (a small, informal look) |
| Tutorials only paid off in the most complex game of three, and there lessons given at the moment you need them beat lessons up front. | A tutorial inside your first match, one thing at a time, when you need it. | [Andersen and others, over 45,000 players](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/chi2012.pdf) |
| Do instead of read, at most about eight words, never stop the player, only help those who need it. | Every step is something you do; a hint shows only if you haven't done it yet. | [George Fan, Plants vs. Zombies](https://www.gamedeveloper.com/design/gdc-2012-10-tutorial-tips-from-i-plants-vs-zombies-i-creator-george-fan) |
| Text at least 18 pixels high on a 1080p computer screen, and strong contrast. | No more 10-pixel labels. | [Xbox accessibility guidelines](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101) |
| Pixel art keeps its charm under real light if light and shadow follow the shapes. | How the Windows light works. | [Graveyard Keeper](https://www.gamedeveloper.com/programming/graveyard-keeper-how-the-graphics-effects-are-made), [Nectarmancer](https://80.lv/articles/how-pixel-art-lighting-was-set-up-in-seamless-world-of-nectarmancer) |
| People come back when they feel skilled, free to choose, and connected to others. | Reasons to play again: getting better at a weapon, choices, friends; not more rewards. | [Ryan, Rigby and Przybylski](https://link.springer.com/content/pdf/10.1007%2Fs11031-006-9051-8.pdf) |
| Feedback on a hit helps, but none and far too much both make a game worse. | Stronger hits, kept short; "reduce motion" keeps working. | Kao 2020, about 3,000 players (I read a summary, not the study) |

## What's wrong, biggest difference first

1. **The match screen is crowded and says little.** Two identical "Fists", empty herb and elixir slots, a 30-minute clock for matches that last 6 to 11. *Fix:* show a thing only once you have it, big scores, no clock unless it matters.
2. **The menus look like a website.** A menu bar, dark box after dark box, and on a big screen a small patch in the middle. Your fighter's pixels are bigger than the rest of the game's. *Fix:* the lobby becomes a place in the game, filling every screen.
3. **A new player isn't told what a Hearth is for.** The guide can sit on "Build an Armory" for minutes and never teaches rolling, healing or raiding. *Fix:* the tutorial below.
4. **The match opens with a wall of messages** over your team and its names. *Fix:* one short line, then get out of the way.
5. **A team that falls behind stays behind.** Winners lead by about 27 points and nothing helps the others. *Fix:* the leader's Hearth is worth more, so both others have a reason to raid it. To be tried in the match simulator first.
6. **Every fort is the same.** The three forts are always the same triangle and bots build nearly the same rectangle. *Fix:* a few fort shapes for bots, more variety in where things lie on the map.
7. **Bows hardly matter** (3 to 7% of takedowns), and about half of all wood and stone is never spent. *Fix:* balance both with the simulator.
8. **Customize, Settings, Friends, pause, results and the scoreboard** are the same dark box with small buttons. *Fix:* each gets its own layout in the look Connor picks. Results show your best moment, what you earned and Play again; the scoreboard says in words what its numbers mean.
9. **Nobody has listened to the sounds.** Connor was given a page to pick them by ear and answered: "Just pick it yourself" (28 December). *Fix:* done by measuring; change any that Connor doesn't like in play.
10. **Small things:** long tips, old test pictures in the project (the spelling is American everywhere now).

## The looks

Made in the real game (`tools/looks/`): **Fireside** (hardly any boxes), **Timber and iron** (signs and boards), **Banners** (your team's cloth), and
**the mix**: Timber's signs in the lobby and menus, Fireside's open screen in a match. **Connor chose Fireside, for everything** (27 December).

## Where it stands (paused 27 December, Connor out of usage; start here)

**Built, in the Fireside look, web and Windows, not live:** the lobby (`fort.js`: your fort, no match behind it), Customize, Rewards (level road above, crates below), Friends, the match
screen, scoreboard, results, pause, Settings. Scores heat up toward 100, no line under the flames. Far sounds are quieter, duller and more open; birds only after 9 calm seconds
and far off; trees and grass sway slowly and little. Photographed in a browser at 1920, 1366 and phone size (Friends only without a server, Settings not photographed yet), **not looked at in the Windows program yet**. Photos: `tools/looks/lobby_shots.mjs`, `match_shots.mjs`, `bow_shots.mjs`.

**Done later on 28 December** (in Connor's copy, not live)

- **The walk** (`gait.js`, `body.js`): the chest was pushed ahead twice while belt and hips stayed behind, the "duck" with its "butt sticking out". The whole body leans now and the hips go along with every lean
  (`hipsOf`); strides are longer and slower (`STRIDE`: 40 px walking, 54 running); feet nearer the middle; up a pixel half the time; arms closer in, two pixels thick whichever way they lie. A step is heard as the foot comes down.
- **Two hands** (`drawHeavy`, render.js): axe, mace, scythe and spear are carried and swung with both. **The bow** (`drawArcher`) hasn't moved: one arm holds it, the other draws the string and lets go. Look with `tools/looks/fighters.mjs`.
- Snow by day as bright as on the web; chests, crates and birds checked in all three lands by day, at dusk and at night (`staged_shots.mjs`).
- **Lag online**: the program draws as evenly online as off, also at 4K and over a poor line, so lag comes from the connection. A sign under the map says so when it happens (`poorLine`, main.js).
- **New sounds** (`foley.js`): 26 of them (blows, footsteps, the bow, wood and stone, the Golem), in the game since Connor said "Just pick it yourself". One of three versions each, picked by measuring: what a school
  laptop's little speakers still play, how easy it is to tell apart from the sounds around it, how sharp it gets when heard over and over, and whether it's loudest as the blow lands. The bow and armor are the versions
  that ring least (Connor once heard a guitar in one and a bell in the other). Heavy: axe and mace, punch, armor breaking, a wooden wall hit, building with stone, a rock crumbling, the Golem, steps on grass, snow and sand.
  Crisp: the bow, armor, a stone wall hit, a wooden wall breaking, steps on stone. Natural: the rest. The other versions and the page to hear them on (`tools/sounds.mjs`) are in commit `505585d`.
  Four takes of each are worked out in small steps between pictures (`making`, `bitByBit`), the longest step 10 ms on a computer six times slower than this one. As loud as the old ones.

**Next, in this order**

1. **The bow stays as it always was.** Two redesigns (upright; and after an online sprite set) were shown on 28 December, and Connor asked for the original back. Don't restyle it. (`drawArcher`, render.js.)
   **How fighters move: done 28 December.** A small skeleton (`gait.js`): eight pictures a stride in five views and any way of walking under the aim, arms that swing, reach and strike in all
   eight directions. The poses were checked against Puny Characters by Shade (OpenGameArt, CC0: studied, nothing copied). Look at them with `tools/looks/move_shots.mjs`.
   **Weapon icons: the original drawings**, bigger and sharp (`weaponURL`, art.js). They had gone blurry when the Fireside styles lost `image-rendering`; finer ones were tried and turned down. `test/blur_check.mjs` looks for blur on every screen.
   **Shadows and Ultra in the Windows program: done 28 December.** The sun's shadows are cast by what's really drawn (`cast`, shaders.js), not felt out through footprints; painted ground shadows go off with
   it (`setBare`, terrain.js); High adds soft edges, Ultra thick grass, flowers, stronger sunbeams and a golden edge. On this PC's card Ultra takes about 2.4 ms a picture; **not tried on a laptop's built-in chip**
   (it turns itself down there if it must). Look with `tools/looks/light_shots.mjs`. Fires' shadows still use the footprints.
2. **The sound effects: done 28 December** (above); waiting to hear how they are in play. First asked for as: "If you have to rework sound effects, then do it" (Connor).
   Far ones stay quieter, duller and more open; birds stay far and calm.
3. Done 28 December: "Menu" in a live match with three lines for its button, "Paused" only offline; login, chat, title and crate opening in the Fireside look; logging in works in the
   program (`windows/test/account_check.mjs`, against a pretend account server: never tried on the real one); every screen looked at in the program (`windows/test/screens.mjs`).
4. A new .exe for Connor. The one they have is from before Fireside. They still have to say
   whether their overlay shows FPS, and whether birds, distance and wind are right now: nobody here can hear.
5. The tutorial; light and weather for every land; ground warnings as bright at night as on the web; saves from the old Windows app; the rest of the list above.
6. Every check. Since the match screen changed **none has been run**; `hud_check` still looks for `#clockBox`, and `touch_check`, `mech_play_check` and `settings_check` may need the new layout.
   Passed on the new lobby, before the match screen: panel, crate, xp, play, chromebook. The quiet walk measured slower than 0.17.3 on the web (5.6 against 3.8 ms a frame): measure again.
7. New itch.io pictures. **Ask Connor before anything goes live.**

## The tutorial, step by step

It happens inside your first match, against easy bots. Nothing stops the game, and each step disappears the moment you've done it. If you already did something, its step never shows.

1. **"Chop trees for wood."** An arrow over the nearest tree.
2. **"This is your Hearth. Keep it burning."** The camera stays with you; your Hearth flares and a line leads to it.
3. **"Press B. Wall it in."** The spots to build on glow; three walls is enough.
4. **"Build an Armory, take a sword."** Your team gives the missing wood, so nobody waits.
5. **"An enemy! Click to swing."** One weak bot walks up to your gate.
6. **"Press Space to roll through a hit."** Only once somebody has swung at you.
7. **"Press H to heal."** Only when you're hurt.
8. **"Raid their Hearth. Put it out!"** An arrow to the nearest enemy fort; your team comes along.
9. **"25 points! First to 100 wins."** When a Hearth goes out, or at the first takedown. Then you're playing.

Later, once each and only when it first matters: the Golem, spells, the Mortar and shipments. On a phone the same steps name the buttons. Settings can start it again.

## What still wouldn't be Steam quality

Said plainly at the end of the work, and added to as I find it. So far:
- Nobody has played this on an ordinary laptop, a real Chromebook or a real phone. My numbers come from one PC with its processor slowed down.
- I can't hear. The sounds are measured, not listened to.
- Steam's overlay doesn't normally show over the kind of window the Windows game uses ([Construct](https://www.construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861)), so a Steam version may need another shell.
- Steam asks you to declare AI-made content that players see ([PC Gamer](https://www.pcgamer.com/software/ai/steam-updates-ai-disclosure-form-to-specify-that-its-focused-on-ai-generated-content-that-is-consumed-by-players-not-efficiency-tools-used-behind-the-scenes/)). This game's pictures and sounds are drawn by code that an AI wrote.

## Found by playing (Connor), to fix before the Windows program is called finished

- **Logging in fails in the Windows program**: an error like "cannot read ... of undefined" (Connor, 27 December, first try on the real server). The program was only ever
  tested against a local server, never the account box. Test the whole account box in the program: log in, create, forgot, log out, then friends and a match online.
