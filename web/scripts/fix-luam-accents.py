"""Rebuild the broken uppercase accents of Luam Bold.

Luam-Bold.otf ships Á É Í Ó Ú with a near-invisible acute (a tiny dash) and
Ü without its dieresis, so CSS-uppercased headings read "GESTION", "EXITO".
The lowercase marks (á, ü...) are drawn correctly: this script copies them
onto the capitals, scaled up, centered over the base letter and raised above
cap height.

Usage (from web/, needs `pip install fonttools`):
    python3 scripts/fix-luam-accents.py src/fonts/Luam-Bold.otf
The file is rewritten in place. Each capital is rebuilt from the base letter
plus the lowercase mark, so running it again gives the same result.
"""
import sys

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

# capital -> (base capital, lowercase source of the mark, lowercase base)
TARGETS = {
    "Á": ("A", "á", "a"),
    "É": ("E", "é", "e"),
    "Í": ("I", "ó", "o"),  # í has no separate dot-less base; borrow ó's acute
    "Ó": ("O", "ó", "o"),
    "Ú": ("U", "ú", "u"),
    "Ü": ("U", "ü", "u"),
}
GAP = 25  # font units between cap height and the bottom of the mark
SCALE = 1.5  # capitals need a bigger mark than lowercase to read at text sizes


def contours(glyph_set, name):
    pen = DecomposingRecordingPen(glyph_set)
    glyph_set[name].draw(pen)
    out, cur = [], []
    for op, args in pen.value:
        cur.append((op, args))
        if op in ("closePath", "endPath"):
            out.append(cur)
            cur = []
    return out


def bounds(contour_list):
    pts = [p for c in contour_list for _, args in c for p in args]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def replay(pen, contour_list):
    for c in contour_list:
        for op, args in c:
            getattr(pen, op)(*args)


def main(path):
    font = TTFont(path)
    cmap, gs, glyf, hmtx = font.getBestCmap(), font.getGlyphSet(), font["glyf"], font["hmtx"]
    changed = []
    for cap, (base, src, low_base) in TARGETS.items():
        name, base_name = cmap[ord(cap)], cmap[ord(base)]
        base_c = contours(gs, base_name)
        low_y_max = bounds(contours(gs, cmap[ord(low_base)]))[3]
        mark = [c for c in contours(gs, cmap[ord(src)]) if bounds([c])[1] > low_y_max]
        if not mark:
            continue
        mx0, my0, mx1, _ = bounds(mark)
        bx0, _, bx1, by1 = bounds(base_c)
        dx = (bx0 + bx1) / 2 - SCALE * (mx0 + mx1) / 2
        dy = by1 + GAP - SCALE * my0
        pen = TTGlyphPen(None)
        replay(pen, base_c)
        replay(TransformPen(pen, (SCALE, 0, 0, SCALE, dx, dy)), mark)
        glyf[name] = pen.glyph()
        glyf[name].recalcBounds(glyf)
        hmtx[name] = (hmtx[base_name][0], glyf[name].xMin)
        changed.append(cap)
    font.save(path)
    print("rebuilt:", " ".join(changed))


if __name__ == "__main__":
    main(sys.argv[1])
