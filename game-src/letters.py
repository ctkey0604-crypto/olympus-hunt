# Three capitals of Pixelify Sans (SIL Open Font License 1.1) redrawn to be told apart at small sizes: its Z was drawn exactly like its 2 ("2eus"), and its C and G are
# all but closed ("Olear", "8olden"). A Z with a slanting middle, a C and a G with a wide opening. Same widths as before, so nothing moves.
# usage: python letters.py <PixelifySans variable woff2>     prints the @font-face lines for 00_style.html (needs fontTools and brotli)
import sys, io, base64
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools import subset

def points(font, g):
    p = RecordingPen(); font.getGlyphSet()[g].draw(p); return [a[0] for op, a in p.value if op in ('moveTo', 'lineTo')]

def wide(font, g):                                   # the hooks at the opening, as short as an E's
    e = points(font, 'E'); up, down = e[10][1], e[19][1]; c = points(font, g); hi, lo = c[9][1], c[14][1]
    return [(x, up if y == hi else down if g == 'C' and y == lo else y) for x, y in c]

def zed(font):
    z = points(font, 'Z'); L, B, inB, R, T, inT = z[2][0], z[0][1], z[20][1], z[23][0], z[11][1], z[7][1]; t = inB - B + 2
    n = 5; x = [L + i * (R - t - L) / (n - 1) for i in range(n)]; y = [inB + i * (inT - inB) / n for i in range(n + 1)]
    left = [(L, B)] + [q for i in range(n - 1) for q in ((x[i], y[i + 1]), (x[i + 1], y[i + 1]))] + [(x[-1], inT), (L, inT), (L, T), (R, T)]
    right = [q for i in range(n - 1, 0, -1) for q in ((x[i] + t, y[i]), (x[i - 1] + t, y[i]))] + [(L + t, inB), (R, inB), (R, B)]
    return [(round(a), round(b)) for a, b in left + right]

for w in (400, 500, 600, 700):
    f = instancer.instantiateVariableFont(TTFont(sys.argv[1]), {'wght': w}, updateFontNames=False)
    new = {'C': wide(f, 'C'), 'G': wide(f, 'G'), 'Z': zed(f)}
    for g, pts in new.items():
        pen = TTGlyphPen(None); pen.moveTo(pts[0])
        for p in pts[1:]: pen.lineTo(p)
        pen.closePath(); q = pen.glyph(); f['glyf'][g] = q; q.recalcBounds(f['glyf']); f['hmtx'][g] = (f['hmtx'][g][0], q.xMin)
    o = subset.Options(); o.layout_features = []; o.flavor = 'woff2'; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in 'CGZ']); s.subset(f)
    for r in f['name'].names:
        if r.nameID in (1, 4, 6, 16): r.string = f'InspirapixelLetters-{w}'
    b = io.BytesIO(); f.flavor = 'woff2'; f.save(b)
    print('@font-face{font-family:"Inspirapixel Digits";font-style:normal;font-weight:%d;font-display:swap;unicode-range:U+0043,U+0047,U+005A;src:url(data:font/woff2;base64,%s) format("woff2")}' % (w, base64.b64encode(b.getvalue()).decode()))
