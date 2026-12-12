#!/usr/bin/env python3
"""Join the Olympus Hunt Cards source parts into one playable page.

  python3 olympus-cards/build.py

  public/index.html   the whole prototype as one page. Open it in a browser, or upload it anywhere.

Parts in src/ are joined in name order: 00_style.html, 01_body.html, then every .js file.

The card art is Olympus Hunt's own: this script copies the sprite code straight out of game-src/20_art.js and
game-src/25_titan_art.js (and the "Inspirapixel Digits" font from game-src/00_style.html), so a sprite changed in
Olympus Hunt changes on its card at the next build. If those files are reorganised and a marker below can't be found,
the build stops and says which one.
"""
import os, glob, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
OH = os.path.join(HERE, '..', 'game-src')


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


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

style = read(os.path.join(SRC, '00_style.html')).replace('/*DIGITS*/', '\n'.join(digits))
body = read(os.path.join(SRC, '01_body.html'))
js = oh_art + ''.join(read(p) for p in sorted(glob.glob(os.path.join(SRC, '*.js'))))

TITLE = 'Olympus Hunt Cards'
SEARCH = ('A pack-opening card game prototype set in the world of Olympus Hunt. Tear open a foil pack with a tap, or drag across '
          'its top to rip it yourself, flip five pixel-art cards of monsters, gods and Titans, and collect all 25 in your library. '
          'Rarer cards glow before they turn over and have holographic foil that follows the pointer.')
HEAD = ('<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        f'<title>{TITLE}</title>\n'
        f'<meta name="claude:search" content="{SEARCH}">\n'
        '<meta name="theme-color" content="#130d0b">\n'
        '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jersey+10&family=Pixelify+Sans:wght@400;500;600;700&display=swap">\n')

page = HEAD + style + '</head>\n<body>\n' + body + '<script>\n{\n' + js + '}\n</script>\n</body>\n</html>\n'
out = os.path.join(HERE, 'public', 'index.html')
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'w', encoding='utf-8') as f:
    f.write(page)
print(f'Olympus Hunt Cards: {os.path.relpath(out, HERE)}, {len(page.encode("utf-8")):,} bytes')
