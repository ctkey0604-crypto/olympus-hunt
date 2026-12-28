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
9. **Nobody has listened to the sounds.** *Fix:* Connor listens and picks.
10. **Small things:** long tips, old test pictures in the project (the spelling is American everywhere now).

## The looks

Made in the real game (`tools/looks/`): **Fireside** (hardly any boxes), **Timber and iron** (signs and boards), **Banners** (your team's cloth), and
**the mix**: Timber's signs in the lobby and menus, Fireside's open screen in a match. **Connor chose Fireside, for everything** (27 December).

## Next, in this order (paused 27 December, nothing of this is built yet)

1. **The Fireside lobby.** `tools/looks/scene.js` becomes a part of the game (`src/client/fort.js`, drawn on `#lobbyBg`): your fort in the evening, in the land you last
   played, your party round the fire, no match running behind it (lighter for Chromebooks). Customize moves the view close to your fighter. The sizes are in `tools/looks/looks.js`.
2. **The match screen.** No line under the flames: each score's own color heats up as that team nears 100 (yours and theirs), the flame keeps its team color. Nothing
   shows until you have it; the clock only when it matters.
3. **Rewards laid out anew** (Connor: "more clear which ones are progression items and which ones are crate items"). Level rewards: one road, level 1 to 18, what each level
   gives always in sight, the level right beside the prize. Crates: a surprise, with how to earn the next. In Customize two sections with their own sign, a level badge or a crate, and
   every item says how you get it. Still only crate items you own are shown, no odds, few words. (From reading: Clash Royale's road of sure rewards; War Robots' prize screen,
   which put what a box can hold beside the box.)
4. Friends, Settings, pause, scoreboard, results; then the tutorial, light and weather for every land, the rest of the list, every check, new pictures.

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
