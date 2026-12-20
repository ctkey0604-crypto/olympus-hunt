# Hearthenfell for Android (paused 20 Dec 2026)

One full-screen web view that plays the live game at olympushunt.com/hearthenfell/, so sign-in (the InspiraPixel
account, username and password on Olympus Hunt's page: works in a web view), friends and online play work as on the
web, and every deploy reaches the app at once. With no connection it plays the copy of the game bundled in the app
(solo against bots). Around it (`MainActivity.java`): held sideways, system bars hidden, screen kept on, clear of a
camera cutout, Back asks the game first (`window.hfBack` in client/main.js: pauses or resumes a match, closes the chat
or a panel, results back to the lobby), leaving the app pauses a match (`window.hfPause`), links to other sites open
in the browser. The game hides its full screen buttons in the app (user agent `HearthenfellApp/<version>`).

Why not Capacitor: its docs say loading a live site is "not intended for production", and it proxies page requests;
a plain web view is fewer moving parts. (No plugins are needed.)

- App id `com.inspirapixel.hearthenfell` (permanent once on Google Play: Connor to confirm), name Hearthenfell.
- Version from `../package.json`: 0.3.0 is versionCode 300 (major x 10000 + minor x 100 + patch); every Play upload
  needs a higher one. minSdk 26, targetSdk 36 (Google Play's requirement from 31 Aug 2026), compiled against 37.2 (the
  AndroidX libraries need it). Icons from `../public/icons` (adaptive: maskable-512 on the game's dark).
- Built and signed here on 20 Dec (debug APK, release APK and .aab all fine), but never run on a device or emulator
  (the cloud machine has no virtualisation). Test on a real Android phone first.

## Building
Needs JDK 17+ and the Android SDK (platforms android-37.2, build-tools 36.0.0). In this folder:
`echo sdk.dir=/path/to/android-sdk > local.properties`, then `./gradlew assembleDebug` (a test APK in
app/build/outputs/apk/debug). A release: make an upload key once (`keytool -genkeypair -keystore upload.jks -storetype
PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000`), keep it outside the repo and safe (Google Play only
takes updates signed with it; a lost one can be reset through Play Console), write its path and password to a
keystore.properties (storeFile, storePassword, keyAlias, keyPassword; never committed) here or at
`$HF_KEYSTORE_PROPS`, then `./gradlew bundleRelease` (app/build/outputs/bundle/release/app-release.aab). The key made
on 20 Dec was thrown away (nothing had gone to Google).

## Google Play: where it stands
1. **A separate Google account for the developer account.** Connor's own Gmail stays under Family Link supervision
   (by choice), and a supervised account can't use Play Console; a supervised phone can't add a second personal
   account either (only a school account). So: a new Google account, made on a PC, used only for this.
2. **Play Console registration** with it: $25 once, identity check (legal name and ID).
3. **A real Android phone** (Android 10+, not rooted) to verify the new account once in the Play Console app: required
   for new personal accounts before publishing. Connor's supervised phone can't take the new account, so a family
   member's or friend's phone, or a spare one (one phone can verify several accounts; it takes under a minute).
4. **Closed test:** personal accounts made after 13 Nov 2023 need at least 12 testers opted in for 14 days in a row
   before going public. Line up 15+ friends with Android phones.
5. **Privacy page:** `public/privacy.html` (from src/page/about.html) still says nothing is sent and online play isn't
   here. A draft that matches what the server keeps is below; it promises a "Delete my online profile" button (Google
   requires deletion for apps with accounts) that isn't built yet: an `/api/forget` in server/worker.js that deletes
   the player's rows in profiles, friends and requests, and a button in the Friends panel. It also needs a contact
   email (Google asks for a privacy contact): the developer account's.
6. **Store listing:** 512 px icon (public/icons/icon-512.png), a 1024x500 feature graphic, phone screenshots
   (landscape), short and full description, content rating questionnaire (fantasy violence; players can chat), Data
   safety form (account name, friends, chat in transit; nothing shared or sold; no ads).
7. Upload the signed .aab: internal test, then the closed test, then production.

## Privacy page draft (for src/page/about.html, replacing its Privacy section)
```html
<p><b>Playing on your own</b> (against bots) keeps everything on your device: the name and look you choose, your settings, your level, your daily challenges and your match records. To delete all of it, use <b>Delete saved data</b> in Settings, or clear the app's data (in a browser: clear this site's data).</p>
<p><b>Playing online</b> (matches with other people, friends, chat) needs Hearthenfell's server, run by Inspirapixel on Cloudflare. This is what it gets, and why:</p>
<ul>
<li><b>Your InspiraPixel account name</b>, when you're signed in. You sign in on Olympus Hunt (olympushunt.com), with the same account; Hearthenfell never sees your password. The server asks Olympus Hunt who you are and remembers the answer for a few minutes.</li>
<li><b>Kept on the server:</b> your account name, your fighter's look, when you last played, your friends and your friend requests. That's how friends find you by name, see you online and invite you. Other signed-in players can find your account name when they look for friends.</li>
<li><b>Only while you're connected, never saved:</b> that you're online and which room you're in, your moves in a match, and your chat lines (they go to your team or to everyone in the match; a short list of slurs and swear words is starred out).</li>
<li>Like any website, your connection passes through Cloudflare, which handles your IP address to deliver it.</li>
</ul>
<p>No ads, no tracking, no analytics. Nothing about you is sold or shared with anyone.</p>
<p><b>Deleting it:</b> remove friends in the Friends panel. <b>Delete my online profile</b> (in the Friends panel, when you're signed in) removes everything the server keeps about you: your name, your look, your friends and your requests. Your InspiraPixel account itself belongs to Olympus Hunt.</p>
<p>{{CONTACT}}</p>
<p class="hint">Last updated 20 December 2026.</p>
```
