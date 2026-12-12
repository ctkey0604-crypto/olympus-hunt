#!/usr/bin/env python3
"""Build the Trading Cards page for each place it runs, and the card data for the server.

  python3 olympus-cards/build.py

  olympus-cards/public/index.html   the standalone test page (a pretend bank with test coins). Open it in a browser.
  public/cards.html                 Olympus Hunt's Trading Cards (olympushunt.com/cards.html), opened over the game.
  src/cards_data.js                 the card sets and odds as a module for Olympus Hunt's server, which rolls the packs.

Parts in src/ are joined in name order: 00_style.html, 01_body.html, then shared/cards_data.js and every .js file.

The card art is Olympus Hunt's own: this script copies the sprite code straight out of game-src/20_art.js and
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

digits = [l for l in read(os.path.join(OH, '00_style.html')).splitlines() if l.startswith('@font-face{font-family:"Inspirapixel Digits')]
if not digits:
    sys.exit('build.py: no "Inspirapixel Digits" @font-face lines found in game-src/00_style.html.')

shared = read(os.path.join(HERE, 'shared', 'cards_data.js'))
style = read(os.path.join(SRC, '00_style.html')).replace('/*DIGITS*/', '\n'.join(digits))
body = read(os.path.join(SRC, '01_body.html'))
js = oh_art + shared + ''.join(read(p) for p in sorted(glob.glob(os.path.join(SRC, '*.js'))))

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
SEARCH = ('Trading Cards for the pixel-art game Olympus Hunt: a test page with test coins. Tear open a foil pack with a tap, or drag '
          'across its top to rip it yourself, flip five pixel-art cards of monsters and gods, and collect all 60 of Series I in your library. '
          'Rarer cards glow before they turn over and have holographic foil that follows the pointer.')
write(os.path.join(HERE, 'public', 'index.html'), page('Olympus Hunt Cards', f'<meta name="claude:search" content="{SEARCH}">\n', None))

# 2. Olympus Hunt's Trading Cards, served by its site next to the game. It uses the game's sign-in (same site, same browser).
write(os.path.join(ROOT, 'public', 'cards.html'), page('Trading Cards · Olympus Hunt', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n<meta name="robots" content="noindex">\n',
      {'game': 'oh', 'gameName': 'Olympus Hunt', 'api': '/api/cards', 'token': 'olympus-hunt/session', 'home': '/', 'sets': ['oh1']}))

# 3. the card data for Olympus Hunt's server (src/index.js imports it through src/cards.js)
EXPORTS = 'RAR, RARS, SLOTS, FOIL, PACK_PRICE, PITY, SETS, SET_IDS, CARD, BY_RAR, cardOdds, rarOdds, foilOdds, oneIn, pickRar, rollPack'
write(os.path.join(ROOT, 'src', 'cards_data.js'),
      '// Made by olympus-cards/build.py from olympus-cards/shared/cards_data.js. Edit that file and build, not this one.\n'
      + shared + f'\nexport {{ {EXPORTS} }};\n')
