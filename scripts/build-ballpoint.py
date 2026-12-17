"""Build MonsterCross Ballpoint from the same paths the animated pen follows.

Uses fonttools 4.69.1, brotli 1.2.1 and skia-pathops 0.9.2. The two
checked-in fonts work in the game without these build tools. Coordinates
are in pen order, with the baseline at 100. Upper and lower character codes hold two
independently drawn sets of capitals.
"""
import json
from pathlib import Path
from random import Random
from math import hypot

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.filterPen import FilterPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
import pathops

ROOT = Path(__file__).resolve().parents[1] / "src" / "art" / "fonts"
NAME = "MonsterCross Ballpoint"
STEM = NAME.replace(" ", "")
UNIT = 8


class InkEdge(FilterPen):
    """Put a little drag in long pen lines before perturbing the outline."""

    def lineTo(self, pt):
        if self.current_pt:
            x, y = self.current_pt
            dx, dy = pt[0] - x, pt[1] - y
            n = max(1, round(hypot(dx, dy) / (UNIT * 14)))
            for j in range(1, n):
                super().lineTo((x + dx * j / n, y + dy * j / n))
        super().lineTo(pt)


def glyph(char, advance, d):
    pen = TTGlyphPen(None)
    if not d:
        return pen.glyph(), (advance * UNIT, 0)
    path = pathops.Path()
    # Keep the long overbars, low tails and uneven bearings. The native
    # axis already has the hand's slight backwards lean.
    parse_path(d, TransformPen(path.getPen(), (UNIT, 0, 0, -UNIT, 0, 100 * UNIT)))
    rng = Random(char)
    width = 6.94 + rng.uniform(-.55, .38)
    path.stroke(width * UNIT, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
    path.convertConicsToQuads(.75)
    path.simplify(clockwise=True)
    path.draw(InkEdge(Cu2QuPen(pen, max_err=.85)))
    outline = pen.glyph()
    # Slightly uneven ink along the outer and inner edges of a stroke.
    for i, (x,y) in enumerate(outline.coordinates):
        outline.coordinates[i] = (x + rng.randint(-4,4), y + rng.randint(-4,4))
    return outline, (advance * UNIT, min(x for x,_ in outline.coordinates))


def build():
    drawings = json.loads((ROOT / "ballpoint.json").read_text())
    names = {char: "space" if char == " " else char if char.isascii() and char.isalpha() else f"uni{ord(char):04X}" for char in drawings}
    symbols = {".notdef": glyph("missing", 65, "M 3 100 L 3 0 L 57 0 L 57 100 L 3 100")}
    for char, (width, path) in drawings.items():
        symbols[names[char]] = glyph(char, width, path)
    cmap = {ord(char): name for char, name in names.items()}
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(symbols))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf({k: g for k, (g,_) in symbols.items()})
    fb.setupHorizontalMetrics({k: m for k, (_,m) in symbols.items()})
    fb.setupHorizontalHeader(ascent=1000, descent=-370)
    fb.setupNameTable({
        "familyName": NAME, "styleName": "Regular",
        "uniqueFontIdentifier": STEM + "-Regular 2.000",
        "fullName": NAME + " Regular", "psName": STEM + "-Regular",
        "version": "Version 2.000",
        "description": "A quick, rough, all-capitals ballpoint hand for race photographs in MonsterCross.",
    })
    fb.setupOS2(sTypoAscender=1000, sTypoDescender=-370, sTypoLineGap=0,
                usWinAscent=1000, usWinDescent=370, fsType=0, sxHeight=636, sCapHeight=800)
    fb.setupPost()
    fb.font.recalcTimestamp = False
    fb.font["head"].created = fb.font["head"].modified = 3880224000
    for ext in ("ttf", "woff2"):
        path = ROOT / f"{STEM}.{ext}"
        fb.font.flavor = None if ext == "ttf" else ext
        fb.save(path)
        with TTFont(path, checkChecksums=2) as font:
            assert font.getBestCmap() == cmap
            assert font["name"].getDebugName(1) == NAME
            print(path.name, len(font.getGlyphOrder()), "glyphs,", len(cmap), "characters")


if __name__ == "__main__":
    build()
