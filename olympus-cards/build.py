#!/usr/bin/env python3
"""Build the Trading Cards page for each place it runs, and the card data for the server.

  python3 olympus-cards/build.py

  olympus-cards/public/index.html   the standalone test page (a pretend bank with test coins). Open it in a browser.
  public/cards.html                 Olympus Hunt's Trading Cards (olympushunt.com/cards), opened over the game.
  brick-and-coin/public/cards.html  Brick & Coin's (brickncoin.com/cards), the same page in Millbrook's colours.
  src/cards_data.js                 the card sets and odds as a module for Olympus Hunt's server, which rolls the packs.

Parts in src/ are joined in name order: 00_style.html, 01_body.html, then shared/cards_data.js and every .js file.

The card art is each game's own: this script copies Brick & Coin's art out of brick-and-coin/src, and the sprite code straight out of game-src/20_art.js and
game-src/25_titan_art.js (and the "Inspirapixel Digits" font from game-src/00_style.html), so a sprite changed in
Olympus Hunt changes on its card at the next build. If those files are reorganised and a marker below can't be found,
the build stops and says which one.
"""
import os, glob, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
SRC = os.path.join(HERE, 'src')
OH = os.path.join(ROOT, 'game-src')


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:   # LF on every machine, like the repo
        f.write(text)
    print(f'{os.path.relpath(path, ROOT)}: {len(text.encode("utf-8")):,} bytes')


def between(text, start, end, name):
    """The text from the line starting `start` up to (not including) the line starting `end`."""
    a = text.find(start)
    b = text.find(end, a + 1) if a >= 0 else -1
    if a < 0 or b < 0:
        sys.exit(f'build.py: can\'t find "{start if a < 0 else end}" in {name}. Olympus Hunt\'s art moved: update the markers.')
    return text[a:b]


art = read(os.path.join(OH, '20_art.js'))
titans = read(os.path.join(OH, '25_titan_art.js'))
oh_art = ('/* ===== Olympus Hunt sprites, copied by build.py from game-src/20_art.js and 25_titan_art.js. Edit them there. ===== */\n'
          + between(art, 'const PAL = {', '/* ---- icons ---- */', '20_art.js')
          + between(art, 'function mkCanvas(', 'const STONE = ', '20_art.js')
          + between(titans, 'const TITAN_BASE = ', '// Monsters under the temple', '25_titan_art.js')
          + '/* ===== end of Olympus Hunt sprites ===== */\n\n')

# Brick & Coin's art, for the Millbrook cards: its palette, product icons, buildings and landmarks, copied the same way,
# inside a function of its own so its names (PAL, K, rng...) don't meet Olympus Hunt's. The page uses BCART.
BC = os.path.join(ROOT, 'brick-and-coin', 'src')
bc_data, bc_art, bc_lm, bc_lv = (read(os.path.join(BC, f)) for f in ('10_data.js', '20_art.js', '22_landmark_art.js', '41_levels.js'))
lm_size = next((l for l in bc_lv.splitlines() if l.startswith('const LM_Y = ')), None)
if not lm_size:
    sys.exit('build.py: can\'t find "const LM_Y = " in brick-and-coin/src/41_levels.js. Brick & Coin\'s landmarks moved: update the marker.')
bc_art_js = ('/* ===== Brick & Coin art, copied by build.py from brick-and-coin/src (10_data.js, 20_art.js, 22_landmark_art.js). Edit it there. ===== */\n'
             'const BCART = (() => {\n'
             + between(bc_data, 'const PAL = {', 'const BRANCH = {', 'brick-and-coin 10_data.js')
             + between(bc_art, "const K = '#140d0b';", '/* ---------- real estate', 'brick-and-coin 20_art.js')
             + lm_size + '\n'
             + bc_lm[bc_lm.find('const LM_SPR'):]
             + '\nreturn { iconCanvas, buildingSprite, landmarkSprite };\n})();\n/* ===== end of Brick & Coin art ===== */\n\n')

digits = [l for l in read(os.path.join(OH, '00_style.html')).splitlines() if l.startswith('@font-face{font-family:"Inspirapixel Digits')]
if not digits:
    sys.exit('build.py: no "Inspirapixel Digits" @font-face lines found in game-src/00_style.html.')

shared = read(os.path.join(HERE, 'shared', 'cards_data.js'))
style = read(os.path.join(SRC, '00_style.html')).replace('/*DIGITS*/', '\n'.join(digits))
body = read(os.path.join(SRC, '01_body.html'))
js = oh_art + bc_art_js + shared + ''.join(read(p) for p in sorted(glob.glob(os.path.join(SRC, '*.js'))))

FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jersey+10&family=Pixelify+Sans:wght@400;500;600;700&display=swap">\n')


def page(title, extra_head, cfg):
    head = ('<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
            f'<title>{title}</title>\n' + extra_head + '<meta name="theme-color" content="#130d0b">\n' + FONTS)
    config = f'const TC_CFG = {json.dumps(cfg, ensure_ascii=False)};\n' if cfg else ''
    return head + style + '</head>\n<body>\n' + body + '<script>\n{\n' + config + js + '}\n</script>\n</body>\n</html>\n'


# 1. the standalone test page (also what the Claude artifact shows)
SEARCH = ('Trading Cards for the pixel-art games Olympus Hunt and Brick & Coin: a test page with test coins and gems. Tear open a foil pack '
          'with a tap or drag across it to rip it, flip five pixel-art cards, and collect 120 monsters, gods, goods and tycoons in your library. '
          'A shop sells spare cards for gems, buys power-ups and forges missing cards, and you can trade spares with a pretend player.')
write(os.path.join(HERE, 'public', 'index.html'), page('Olympus Hunt Cards', f'<meta name="claude:search" content="{SEARCH}">\n', None))

# 2. Olympus Hunt's Trading Cards, served by its site next to the game. It uses the game's sign-in (same site, same browser).
write(os.path.join(ROOT, 'public', 'cards.html'), page('Trading Cards · Olympus Hunt', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<meta name="robots" content="noindex">\n',
      {'game': 'oh', 'gameName': 'Olympus Hunt', 'api': '/api/cards', 'token': 'olympus-hunt/session', 'home': '/', 'sets': ['oh1', 'bc1']}))

# 2b. Brick & Coin's, served by brickncoin.com (as /cards). Its server passes the card calls on to Olympus Hunt's.
write(os.path.join(ROOT, 'brick-and-coin', 'public', 'cards.html'), page('Trading Cards · Brick & Coin', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<meta name="robots" content="noindex">\n',
      {'game': 'bc', 'gameName': 'Brick & Coin', 'api': '/api/cards', 'token': 'inspirapixel_bizgame_account', 'tokenJson': True, 'home': '/', 'sets': ['bc1', 'oh1']}))

# 3. the card data for Olympus Hunt's server (src/index.js imports it through src/cards.js)
EXPORTS = ('RAR, RARS, SLOTS, FOIL, GILD, PACK_PRICE, GRAND, PITY, SETS, SET_IDS, CARD, BY_RAR, cardOdds, rarOdds, foilOdds, gildOdds, oneIn, pickRar, rollPack, '
           'SELL, FOIL_SELL, GILD_SELL, FORGE, POWERUPS, POWERUP, TRADE, spareOf, cardValue, tradeValue, tradeFair')
write(os.path.join(ROOT, 'src', 'cards_data.js'),
      '// Made by olympus-cards/build.py from olympus-cards/shared/cards_data.js. Edit that file and build, not this one.\n'
      + shared + f'\nexport {{ {EXPORTS} }};\n')
