# Olympus Hunt on itch.io (https://inspirapixel.itch.io/olympus-hunt)

Made 28 December 2026. Connor said yes to it the same day ("Put all three live"); `studio/` is InspiraPixel's own page (https://inspirapixel.itch.io), a draft until Connor says yes to that one.

**The game file.** `python game-src/build.py` makes `dist/itch.html`: zip it as `index.html` and upload it. It opens olympushunt.com in itch.io's own window by itself (`94_itch.js`), so players always
get the newest game with multiplayer, and it needs no new upload for a new version. Put the site live first: the version before 1.2.2 shows its save list on arrival. Settings there: 960 x 540, fullscreen button on.

**The look** (Edit theme): background `#130d0b` with `pictures/background.png` repeated, page `#1d1411`, text `#f0e4cc`, links `#f0a24a`, buttons `#cf6a2f`, banner `pictures/banner.png`.
**Cover**: `pictures/cover.png` (630 x 500). **Screenshots**: `pictures/shot-1` to `shot-6`, in that order. **Text**: `page.html`. **Short description**: "Hunt the gods of Olympus and the North, alone or with up to five friends. Free."

**The pictures** are painted by `art.js` from the game's own characters: load the game from a local server, wait for the font Jersey 10, and run `itchArt('banner' | 'cover' | 'back')` or `itchStrip('gods' | 'head:Words')` inside its script.
