"""Build the original MonsterCross Cut display face. No system fonts are used.

The checked-in TrueType and WOFF2 are ready to use. To edit, draw in the
100-unit design grid below. To regenerate, run this script with Python,
fonttools 4.69.1 and brotli 1.2.1. No Python dependency in the game build.
"""

from pathlib import Path
from math import hypot
from random import Random

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1] / "src" / "art" / "fonts"
NAME = "MonsterCross Cut"

# Paper coordinates. Each pair is a knife cut, going from cap line 0 down
# to baseline 100. A slash starts a fresh scrap and ! starts a counter.
# Caps are deliberately a little off-square. Long lines should read as a
# single cut. A few missing corners and bites survive even at menu sizes.
letters = {
    "A": "0,99 16,6 54,-3 74,100 48,97 47,76 26,78 24,99 ! 29,57 43,56 34,21",
    "B": "0,1 49,-2 67,14 65,36 53,47 69,55 67,85 51,101 4,98 ! 24,18 26,39 44,33 43,17 ! 27,60 28,81 46,79 45,56",
    "C": "63,-2 66,19 28,25 24,76 68,72 64,94 12,101 0,89 4,14 21,4",
    "D": "0,-1 46,2 69,26 63,81 44,100 3,102 ! 23,20 26,81 43,75 46,31 39,23",
    "E": "1,5 64,-3 60,18 25,22 26,40 53,33 56,55 26,61 26,80 66,73 61,98 0,101 4,51",
    "È": "1,5 64,-3 60,18 25,22 26,40 53,33 56,55 26,61 26,80 66,73 61,98 0,101 4,51 / 7,-21 33,-23 48,-7 27,-8",
    "F": "4,0 66,1 63,21 26,22 25,44 54,39 55,62 26,65 25,99 0,102",
    "G": "64,0 63,21 29,23 23,81 47,77 48,59 35,60 38,44 72,39 69,95 12,101 0,88 5,18 23,2",
    "H": "2,1 25,-1 24,40 43,37 46,2 70,0 65,99 40,102 43,59 23,62 25,97 0,100",
    "I": "3,2 29,-2 25,44 28,98 0,101",
    "J": "17,1 67,-1 63,83 49,101 0,94 2,64 21,62 24,79 40,78 43,20 13,22",
    "K": "0,-1 26,1 24,42 48,-3 71,4 43,49 75,94 50,102 24,58 26,100 1,98",
    "L": "3,3 29,-1 24,78 64,71 60,97 0,101",
    "M": "0,101 2,2 27,-2 44,41 61,4 85,-1 87,99 62,102 64,44 43,79 24,41 25,95",
    "N": "0,102 4,3 23,-2 49,48 46,0 71,2 69,99 50,102 24,55 24,98",
    "O": "0,85 4,13 24,0 57,-2 74,13 69,85 50,101 16,100 ! 23,77 43,81 51,23 30,18",
    "P": "1,2 52,-2 69,11 67,47 50,63 24,66 26,98 0,102 ! 24,21 25,46 45,39 46,19",
    "Q": "0,78 5,15 22,0 62,0 75,13 69,75 81,92 62,105 54,95 19,101 ! 23,78 43,76 33,64 45,56 52,21 29,19",
    "R": "0,99 2,4 52,-3 69,11 65,49 45,59 76,94 50,104 23,63 26,100 ! 22,21 24,45 45,38 46,17",
    "S": "61,-3 67,18 26,24 25,35 69,54 65,86 51,99 0,102 2,79 43,77 45,67 1,48 4,14 17,3",
    "T": "0,4 77,-2 72,21 48,22 46,98 20,103 24,24 2,26",
    "U": "0,1 25,-1 23,79 44,76 47,3 71,0 66,93 16,101 1,87",
    "V": "0,4 27,-2 39,68 49,1 74,-1 54,97 23,102",
    "W": "0,1 24,-1 28,61 41,24 56,23 66,60 69,0 93,3 82,100 59,98 48,68 34,100 10,103",
    "X": "0,5 24,-3 38,29 55,-1 76,7 51,49 76,94 50,102 36,69 22,101 0,96 22,52",
    "Y": "0,5 24,-3 38,36 55,0 79,2 49,59 48,101 22,99 25,58",
    "Z": "0,3 73,-2 70,19 29,79 72,73 68,96 0,101 3,79 41,21 2,25",
}
# Alternate sorts to stagger repeated letters on the poster. The rest
# of the lowercase codepoints use caps, as on a box of display type.
alternates = {
    "m": "0,103 8,1 32,-4 45,37 66,5 86,-1 92,109 63,99 67,39 42,75 25,37 27,93",
    "n": "0,104 4,6 23,-5 51,51 46,0 79,4 67,106 48,99 22,52 28,92",
    "t": "0,4 80,-5 73,17 47,19 51,101 17,105 26,23 3,29",
    "c": "60,-5 72,15 30,26 23,80 73,62 64,93 7,104 0,85 4,13",
    "s": "65,-2 70,21 20,22 70,56 63,96 0,105 5,75 51,76 0,36 9,1",
    "o": "0,18 45,-4 79,11 71,85 28,102 0,82 ! 25,28 22,76 45,80 54,17",
    "e": "1,-5 64,1 68,22 24,17 25,39 58,36 51,62 24,59 22,77 70,70 58,101 0,101",
    "r": "0,97 4,1 51,0 69,15 63,47 42,53 72,97 44,100 24,60 23,100 ! 25,20 25,42 44,36 45,20",
}
numbers = {
    "0": "0,83 5,21 21,0 53,-1 67,18 63,82 49,100 15,101 ! 22,79 42,79 46,20 27,21",
    "1": "0,14 28,-3 41,-1 38,79 53,77 51,99 0,101 1,80 15,81 17,27 3,34",
    "2": "3,5 48,-1 66,11 63,43 25,70 23,82 65,76 63,98 0,101 4,58 42,32 43,20 5,26",
    "3": "0,2 52,-1 65,14 60,43 46,49 66,57 63,89 50,102 0,98 4,76 41,82 43,60 14,59 16,40 40,37 42,20 2,24",
    "4": "0,47 24,-2 46,4 20,53 42,52 44,29 65,27 64,50 75,50 73,70 63,70 63,98 39,101 41,72 0,74",
    "5": "5,-2 63,3 65,23 25,19 23,39 50,39 67,53 64,89 49,101 0,99 1,77 41,81 44,58 0,57",
    "6": "58,-2 62,16 26,23 23,43 54,36 67,50 64,85 49,101 9,98 0,84 4,17 21,3 ! 22,60 22,79 42,81 44,56",
    "7": "2,3 66,-2 64,17 33,100 7,97 40,19 0,24",
    "8": "0,13 14,-2 54,1 66,13 62,42 52,49 69,55 65,88 51,101 10,97 0,85 2,57 15,48 3,40 ! 23,18 24,39 42,37 45,17 ! 23,60 22,79 44,81 44,58",
    "9": "0,15 16,1 56,-3 69,12 64,87 46,99 8,102 7,83 44,77 44,58 15,64 0,51 ! 23,21 22,43 45,39 46,17",
}

marks = {
    ".": "1,77 25,75 22,99 0,101",
    ",": "3,77 26,75 23,99 3,119 0,112 6,98 0,98",
    ":": "2,18 25,17 23,40 1,43 / 0,71 26,68 23,91 0,92",
    ";": "3,18 25,17 24,41 2,41 / 3,71 26,68 23,92 3,112 0,106 7,91 0,93",
    "!": "0,-1 32,2 24,65 6,68 / 3,79 27,75 24,99 3,101",
    "?": "1,7 49,-2 69,11 65,44 41,56 38,66 18,68 18,46 44,32 45,19 0,29 / 16,78 41,75 39,98 15,101",
    "'": "2,0 23,-3 11,32 0,33",
    '"': "2,0 22,-3 13,30 0,32 / 29,-1 50,1 38,32 26,30",
    "\u2018": "12,1 23,-2 21,30 0,33",
    "\u201c": "11,1 23,-3 20,30 0,31 / 38,0 49,1 48,31 27,32",
    "*": "0,10 20,14 24,-4 41,0 35,15 51,5 60,21 43,28 59,35 46,49 32,35 25,53 8,46 18,31 0,30",
    "+": "0,43 21,43 22,22 42,19 41,41 63,38 61,58 40,60 40,81 19,83 20,62 1,64",
    "-": "1,43 45,40 47,59 0,63",
    "/": "0,105 36,-5 56,-3 20,104",
    "\\": "0,-2 20,-6 55,104 35,105",
    "=": "0,25 58,22 60,42 3,44 / 2,58 61,56 59,74 0,78",
    "<": "47,8 56,27 23,51 56,74 45,91 0,58 1,44",
    ">": "0,26 11,9 56,42 56,56 10,92 0,74 34,50",
    "[": "0,-7 38,-9 38,7 21,9 19,95 36,94 35,110 1,111",
    "]": "0,-9 38,-7 37,110 0,111 2,96 20,94 18,8 0,7",
    "(": "21,-8 40,-3 20,31 19,73 39,104 23,112 0,79 1,26",
    ")": "17,-9 40,27 39,75 14,111 0,102 19,71 21,34 0,0",
    "{": "11,5 39,-8 42,7 29,15 26,40 19,50 26,60 26,88 41,94 37,110 10,99 9,62 0,55 0,45 10,35",
    "}": "5,-6 33,5 33,35 43,45 42,56 34,61 33,98 5,110 0,94 16,88 16,61 23,50 16,40 14,15 1,9",
    "$": "25,-10 40,-12 39,2 59,0 61,19 24,23 22,37 63,55 59,87 40,94 38,110 22,111 23,97 1,101 0,80 39,75 41,66 0,50 2,12 24,5",
    "#": "1,24 17,23 21,1 39,-2 34,22 51,21 54,0 71,1 67,21 82,19 80,37 64,38 60,61 76,60 75,75 57,76 54,99 36,101 40,77 24,78 21,98 4,101 8,79 0,80 1,63 11,62 15,40 0,41 ! 31,40 28,62 44,61 48,39",
    "%": "0,9 9,-1 35,2 36,36 22,44 1,42 ! 12,12 13,31 21,30 22,12 / 3,96 62,-2 76,4 18,101 / 44,67 56,56 80,58 79,91 69,100 45,101 ! 58,68 56,87 65,86 67,67",
    "&": "2,17 15,1 49,-2 58,10 56,31 37,48 49,61 59,43 76,50 61,74 79,91 65,104 50,89 36,99 8,100 0,88 1,62 13,49 3,38 ! 20,65 20,82 38,77 25,60 ! 20,18 21,29 25,36 39,24 39,17",
    "@": "2,16 18,2 68,-1 84,16 81,74 64,76 56,70 49,77 25,77 21,67 23,31 35,22 63,21 62,61 68,61 70,10 27,14 16,24 14,83 67,84 71,96 11,100 0,87 ! 37,36 35,61 46,60 49,34",
    "^": "0,31 23,0 35,-3 60,31 45,37 29,17 13,38",
    "_": "0,105 64,103 66,117 1,120",
    "|": "0,-9 18,-8 17,118 2,119",
    "~": "0,51 19,36 43,49 56,36 65,48 46,65 21,53 8,65",
    "\x60": "0,-3 22,1 25,33 13,30",
    "\u00b7": "1,41 25,38 24,62 0,64",
    "\u2022": "0,43 10,34 27,35 35,42 33,61 24,69 7,67 0,60",
    "\u26a1": "27,-7 58,-3 32,37 64,29 5,107 20,58 0,63",
}
aliases = {
    **{key.lower(): key for key in letters if key.lower() not in alternates},
    "\u2019": "'", "\u201d": '"', "\u00a0": " ", "\u2212": "-",
}
notdef = "0,0 56,0 56,100 0,100 ! 9,9 9,91 47,91 47,9"


def cuts(outline, seed):
    """Cut small stable notches on long straight edges, never on counters."""
    rng = Random(seed)
    for raw in outline.replace('!', '/!').split('/'):
        hole = raw.strip().startswith("!")
        path = [tuple(map(int, point.split(","))) for point in raw.strip(" !").split()]
        area = sum(x * v - y * u for (x, y), (u, v) in zip(path, path[1:] + path[:1]))
        if (area > 0) == hole:
            path.reverse()
        contour = []
        for (x, y), (xx, yy) in zip(path, path[1:] + path[:1]):
            contour.append((x, y))
            dx, dy = xx - x, yy - y
            dist = hypot(dx, dy)
            if not hole and dist > 30 and rng.random() > .26:
                t = rng.uniform(.31, .74)
                width = rng.uniform(.9, 2.5)
                depth = rng.uniform(.8, 2.6)
                for slip, bite in [(-width, 0), (.4 * width, depth), (width, 0)]:
                    contour.append((
                        x + dx * t + (slip * dx - bite * dy) / dist,
                        y + dy * t + (slip * dy + bite * dx) / dist,
                    ))
        yield contour


def glyph(name, shape):
    pen = TTGlyphPen(None)
    if not shape:
        return pen.glyph(), (225, 0)
    contours = list(cuts(shape, name))
    left = min(x for line in contours for x, _ in line)
    right = max(x for line in contours for x, _ in line)
    margin = 24
    for line in contours:
        for j, (x, y) in enumerate(line):
            point = (margin + round((x - left) * 7.5), round((100 - y) * 7.5))
            (pen.lineTo if j else pen.moveTo)(point)
        pen.closePath()
    return pen.glyph(), (round(7.5 * (right - left)) + margin * 2, margin)


def build():
    ROOT.mkdir(exist_ok=True)
    designs = {".notdef": notdef, " ": "", **letters, **alternates, **numbers, **marks}
    names = {char: (char if (char.isascii() and char.isalpha()) or len(char) > 1 else f"uni{ord(char):04X}") for char in designs}
    outlines = {names[k]: glyph(k, v) for k, v in designs.items()}
    cmap = {ord(k): names[aliases.get(k, k)] for k in list(designs)[1:] + list(aliases)}
    assert set(range(32, 127)) <= set(cmap)
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(list(outlines))
    builder.setupCharacterMap(cmap)
    builder.setupGlyf({k: g for k, (g, _) in outlines.items()})
    builder.setupHorizontalMetrics({k: m for k, (_, m) in outlines.items()})
    builder.setupHorizontalHeader(ascent=900, descent=-180)
    builder.setupNameTable({
        "familyName": NAME, "styleName": "Regular",
        "uniqueFontIdentifier": "MonsterCrossCut-Regular 1.001",
        "fullName": NAME + " Regular", "psName": "MonsterCrossCut-Regular",
        "version": "Version 1.001",
        "description": "Original all-caps punk flyer lettering for MonsterCross.",
    })
    builder.setupOS2(
        sTypoAscender=900, sTypoDescender=-180, sTypoLineGap=0,
        usWinAscent=900, usWinDescent=180, fsType=0, sxHeight=750, sCapHeight=750,
    )
    builder.setupPost()
    builder.font.recalcTimestamp = False
    builder.font["head"].created = builder.font["head"].modified = 3880224000
    for ext in ("ttf", "woff2"):
        artifact = ROOT / f"MonsterCrossCut.{ext}"
        builder.font.flavor = None if ext == "ttf" else ext
        builder.save(artifact)
        with TTFont(artifact, checkChecksums=2) as test:
            assert test.getBestCmap() == cmap
            assert test["name"].getDebugName(1) == NAME
            print(artifact.name, len(test.getGlyphOrder()), "glyphs,", len(cmap), "characters")


if __name__ == "__main__":
    build()
