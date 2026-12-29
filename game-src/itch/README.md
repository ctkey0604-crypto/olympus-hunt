# Olympus Hunt on itch.io (https://inspirapixel.itch.io/olympus-hunt)

LIVE since 28 December 2026, with Connor's yes. So is InspiraPixel's own page, https://inspirapixel.itch.io (`studio/`: Edit theme for the banner, Edit profile for the text).

**The way back**: the file from before (olympus-hunt-itch.zip) is still on the page, hidden: swap the "played in the browser" and "hide" ticks. The theme was itch.io's own (`#eeeeee`, `#ffffff`, `#222222`, `#fa5c5c`, no pictures). The texts from before are in `before.md`. The five old screenshots still stand after the six new ones: ask Connor before deleting them, no other copy is known.

**Uploading through a browser tool**: itch.io's buttons make a file box and click it. Catch `HTMLInputElement.prototype.click` for file boxes, put the box in the page, and give it the file. Screenshots show only with Edit theme > Screenshots on Sidebar.

**The game file.** `python game-src/build.py` makes `dist/itch.html`: zip it as `index.html` and upload it. It opens olympushunt.com in itch.io's own window by itself (`94_itch.js`), so players always
get the newest game with multiplayer, and it needs no new upload for a new version. Put the site live first: the version before 1.2.2 shows its save list on arrival. Settings there: 960 x 540, fullscreen button on.

**The look** (Edit theme): background `#130d0b` with `pictures/background.png` repeated, page `#1d1411`, text `#f0e4cc`, links `#f0a24a`, buttons `#cf6a2f`, banner `pictures/banner.png`.
**Cover**: `pictures/cover.png` (630 x 500). **Screenshots**: `pictures/shot-1` to `shot-6`, in that order. **Text**: `page.html`. **Short description**: "Hunt the gods of Olympus and the North, alone or with up to five friends. Free."

**The pictures** are painted by `art.js` from the game's own characters: load the game from a local server, wait for the font Jersey 10, and run `itchArt('banner' | 'cover' | 'back')` or `itchStrip('gods' | 'head:Words')` inside its script.
