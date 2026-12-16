/* ============================== HEARTHENFELL BANNER ============================== */
// A small "Hearthenfell, early access" banner on the title screen, under the Trading Cards one. Hearthenfell is a separate
// game with its own Worker at olympushunt.com/hearthenfell/ (the arena/ folder), so this banner is all of it in this game.
// Only on this site (Store.api), where that address exists: itch.io, CrazyGames and the artifact copy never show it.
// The × hides it for good in this browser.
const HF_KEY = 'olympus-hunt/hearthenfell-banner';
async function hearthBanner() {
  await Store.ready;
  let closed = false;
  try { closed = localStorage.getItem(HF_KEY) === 'closed'; } catch (e) {}
  $('adHearth').hidden = !Store.api || closed;
}
$('adHearthClose').onclick = () => {
  try { localStorage.setItem(HF_KEY, 'closed'); } catch (e) {}
  $('adHearth').hidden = true;
};
