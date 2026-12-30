"""Prepares the site's display type. Needs Python 3 with fonttools, brotli, numpy and Pillow.

After new Chinese text:

    python tools/build_title_type.py NotoSerifSC-VF.ttf

  public/fonts/noto-*.woff2       web fonts: a small one with the characters in the source, and "more"
                                  with the other common ones, which browsers fetch only when needed

After adding a scene (extend ORDER and WORDS), these as well:

    python tools/build_title_type.py NotoSerifSC-VF.ttf CormorantGaramond.ttf CormorantGaramond-Italic.ttf

  src/data/titleGlyphs.ts         the scene titles as brush strokes, in writing order
  public/fonts/cormorant-*.woff2  the Latin letters

The variable fonts are open source (SIL OFL 1.1). Windows 11 has the first one in C:\\Windows\\Fonts,
Cormorant Garamond is at github.com/google/fonts/tree/main/ofl/cormorantgaramond.
"""

import heapq
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
TITLE_WEIGHT, WORD_WEIGHT = 400, 500

# Noto Serif SC keeps nearly every brush stroke as its own contour. Each entry lists contour
# numbers in writing order. "r" runs the pen the other way. "L" and "R" cut a contour that joins
# an upright to the bar beside it, because those are two strokes.
ORDER = {
    '午': '3 1 2 0',
    '夜': '0 8 6 7 3 4 2 5 1',
    '都': '4 6 5 9 3 0 7 1 2 10 8 11',
    '市': '0 4 2L 2R 3 1',
    '极': '10 8 9 7 2 6 1 0 5 4 3',
    '地': '2 3 4r 5 6 0 1',
    '木': '3 2 1 0',
    '屋': '3 1 2 0 9 5 4 6 8 10 7',
    '静': '0 3 4 1 5L 5R 6 7 8 14 9 10 11 15 2 12 13',
    '谧': '3 4 2 1 0r 9 12 11 13 10 7L 7R 6 5 8',
    '森': '8 9 10 11 0 3 5 4 1 2 6 7',
    '林': '3 5 4 6 0 2 1 7',
}
WORDS = ['Midnight', 'City', 'Arctic', 'Cabin', 'Quiet', 'Forest']
# Cormorant's letters are built from pen strokes too. "o" joins a ring to its hole. What follows
# "+" is left until the word is finished, the way a hand goes back to dot an i or cross a t.
LETTERS = {
    'A': '0 1', 'C': '0', 'F': '0 1', 'M': '1 0', 'Q': '1o2 0', 'a': '0o1', 'b': '0', 'c': '0',
    'd': '0o1 2', 'e': '0', 'g': '1o2 0 3', 'h': '0 1', 'i': '0 + 1', 'n': '1 0', 'o': '0o1',
    'r': '1 0', 's': '0', 't': '0 + 1', 'u': '0 1', 'y': '1 0',
}  # fmt: skip
# Characters of the parts still to come: sound, times of day, focus timer and statistics.
COMING = (
    '三么义之乐习五什仅今任份休余使例倒偏停允元减击别剩副加务动势包化历原及另史同向吧含启告周四围图多天如始完定对'
    '少屏差弃态息情想成截报据效昨显暂暮曦月期权束构果查标核检步段每浅添点热版生留番目看短示稿空章第简算系素累组结'
    '置至范茄草触许设详趋跟轨轮轻载输达连退适配钟长限随隐零颜'
)


def cut(path, text, weight, keep_names=True):
    """The font reduced to `text`, at one weight."""
    font = TTFont(path)
    options = Options()
    options.layout_features = ['kern', 'liga', 'lnum', 'tnum', 'pnum', 'mark']
    options.name_IDs = ['*'] if keep_names else [1, 2]
    subsetter = Subsetter(options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    return instantiateVariableFont(font, {'wght': weight})


def full_height_figures(font):
    """Cormorant's own figures rise and hang like small letters, which looks broken beside Chinese."""
    table = font['GSUB'].table
    for index in {i for f in table.FeatureList.FeatureRecord if f.FeatureTag == 'lnum' for i in f.Feature.LookupListIndex}:
        for sub in table.LookupList.Lookup[index].SubTable:
            tall = getattr(sub, 'ExtSubTable', sub).mapping
            for characters in font['cmap'].tables:
                characters.cmap = {code: tall.get(name, name) for code, name in characters.cmap.items()}


def contours(font, character):
    """The outlines of one character, as lists of pen operations."""
    glyphs = font.getGlyphSet()
    pen = DecomposingRecordingPen(glyphs)
    glyphs[font.getBestCmap()[ord(character)]].draw(pen)
    found, current = [], []
    for operation, points in pen.value:
        if operation in ('closePath', 'endPath'):
            found.append(current)
            current = []
        elif operation == 'qCurveTo':
            off, end = points[:-1], points[-1]
            for i, control in enumerate(off):
                last = i == len(off) - 1
                after = end if last else tuple((a + b) / 2 for a, b in zip(control, off[i + 1]))
                current.append(('Q', (control, after)))
        elif operation == 'curveTo':
            current.append(('C', points))
        else:
            current.append(('M' if operation == 'moveTo' else 'L', points))
    return found


def move(contour, change):
    return [(command, tuple(change(*point) for point in points)) for command, points in contour]


def flatten(contour, steps=10):
    points = []
    for command, given in contour:
        if command in 'ML':
            points.append(given[0])
            continue
        curve = [points[-1], *given]
        for k in range(1, steps + 1):
            row = curve
            while len(row) > 1:
                row = [tuple(a + (b - a) * k / steps for a, b in zip(p, q)) for p, q in zip(row, row[1:])]
            points.append(row[0])
    return points


def clip(points, x, keep_left):
    """The part of a polygon on one side of an upright line."""
    out = []
    for a, b in zip(points, points[1:] + points[:1]):
        inside_a, inside_b = ((p[0] <= x) == keep_left for p in (a, b))
        if inside_a:
            out.append(a)
        if inside_a != inside_b:
            out.append((x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])))
    return [('M' if i == 0 else 'L', (point,)) for i, point in enumerate(out)]


GRID = 4
STEPS = [(dy, dx, math.hypot(dy, dx)) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]


def walk(inside, cost, start):
    """Shortest ways from `start` to every pixel of a shape."""
    distance, before, queue = {start: 0.0}, {}, [(0.0, start)]
    while queue:
        so_far, here = heapq.heappop(queue)
        if so_far > distance[here]:
            continue
        for dy, dx, length in STEPS:
            there = (here[0] + dy, here[1] + dx)
            if not inside[there]:
                continue
            total = so_far + length * cost[there]
            if total < distance.get(there, math.inf):
                distance[there], before[there] = total, here
                heapq.heappush(queue, (total, there))
    return distance, before


def centre_line(outline):
    """The line a pen follows through a stroke: between its two far ends, along the middle."""
    left, top = (min(p[i] for p in outline) - 5 * GRID for i in (0, 1))
    width, height = (int((max(p[i] for p in outline) - o) / GRID) + 6 for i, o in ((0, left), (1, top)))
    image = Image.new('L', (width, height))
    ImageDraw.Draw(image).polygon([((x - left) / GRID, (y - top) / GRID) for x, y in outline], fill=1)
    inside = np.array(image, bool)
    depth, layer, level = np.zeros(inside.shape), inside.copy(), 0
    while layer.any():
        level += 1
        depth[layer] = level
        for axis in (0, 1):
            layer = layer & np.roll(layer, 1, axis) & np.roll(layer, -1, axis)
    even = np.ones(inside.shape)
    farthest = lambda start: max(walk(inside, even, start)[0].items(), key=lambda item: item[1])[0]  # noqa: E731
    first = farthest(tuple(np.argwhere(inside)[0]))
    last = farthest(first)
    before = walk(inside, 1 + 9 * (1 - depth / depth.max()) ** 2, first)[1]
    way = [last]
    while way[-1] != first:
        way.append(before[way[-1]])
    line = np.array([((x + 0.5) * GRID + left, (y + 0.5) * GRID + top) for y, x in way])
    padded = np.pad(line, ((9, 9), (0, 0)), 'edge')
    middle = np.array([padded[i : i + 19].mean(0) for i in range(len(line))])
    middle[0], middle[-1] = line[0], line[-1]
    # Pens move down and to the right.
    down = lambda point: point[1] + 0.4 * point[0]  # noqa: E731
    return middle if down(middle[0]) <= down(middle[-1]) else middle[::-1]


def ring_line(outer, hole):
    """Once around a ring, from the upper right and anticlockwise, like writing an o."""
    centre = np.mean(hole, axis=0)

    def reach(points, angle):
        ray, best = np.array([math.cos(angle), math.sin(angle)]), 0
        for a, b in zip(points, points[1:] + points[:1]):
            a, b = np.array(a) - centre, np.array(b) - centre
            along = b - a
            across = ray[0] * along[1] - ray[1] * along[0]
            if abs(across) > 1e-9 and 0 <= (a[1] * ray[0] - a[0] * ray[1]) / -across <= 1:
                best = max(best, (a[0] * along[1] - a[1] * along[0]) / across)
        return best

    angles = np.linspace(math.radians(-52), math.radians(-52 - 372), 40)
    return np.array([centre + (reach(outer, a) + reach(hole, a)) / 2 * np.array([math.cos(a), math.sin(a)]) for a in angles])


def simplify(line, tolerance):
    a, b = line[0], line[-1]
    span = b - a
    offset = np.abs(span[0] * (line[:, 1] - a[1]) - span[1] * (line[:, 0] - a[0])) / (np.hypot(*span) or 1)
    far = int(offset.argmax())
    if len(line) < 3 or offset[far] < tolerance:
        return np.array([a, b])
    return np.vstack([simplify(line[: far + 1], tolerance)[:-1], simplify(line[far:], tolerance)])


def distance_to(line, point):
    best = math.inf
    for a, b in zip(line, line[1:]):
        span = b - a
        t = min(1, max(0, float(np.dot(point - a, span) / (np.dot(span, span) or 1))))
        best = min(best, float(np.hypot(*(a + span * t - point))))
    return best


def stroke(shapes, line, tolerance=6):
    """One entry for the title effect: outline, pen line, and how far the ink reaches from it."""
    ring = np.hypot(*(line[0] - line[-1])) < 60 and len(line) > 30
    half = len(line) // 2
    pen = np.vstack([simplify(line[: half + 1], tolerance)[:-1], simplify(line[half:], tolerance)]) if ring else simplify(line, tolerance)
    pen = pen.round()
    reach = max(distance_to(pen, np.array(point)) for shape in shapes for point in flatten(shape))
    path = ''.join(
        ''.join(command + ' '.join(f'{round(x)} {round(y)}' for x, y in points) for command, points in shape) + 'Z'
        for shape in shapes
    )
    return [path, [int(v) for v in pen.flatten()], math.ceil(reach) + 4]


def character_strokes(font, character):
    # The ideographic square runs from 880 above the baseline to 120 below it.
    shapes = [move(c, lambda x, y: (x, 880 - y)) for c in contours(font, character)]
    strokes = []
    for item in ORDER[character].split():
        shape = shapes[int(re.match(r'\d+', item)[0])]
        if item[-1] in 'LR':
            points = flatten(shape)
            left, bottom = min(p[0] for p in points), max(p[1] for p in points)
            foot = [p[0] for p in points if p[1] > bottom - 60 and p[0] < left + 120]
            shape = clip(points, max(foot) + (3 if item[-1] == 'L' else 1), item[-1] == 'L')
        line = centre_line(flatten(shape))
        strokes.append(stroke([shape], line[::-1] if item[-1] == 'r' else line))
    return strokes


def kerning(font):
    """Looks up pair kerning, which Cormorant needs in "Ca" or "Fo"."""
    table = font['GPOS'].table
    wanted = {i for f in table.FeatureList.FeatureRecord if f.FeatureTag == 'kern' for i in f.Feature.LookupListIndex}
    tables = []
    for index in sorted(wanted):
        for sub in table.LookupList.Lookup[index].SubTable:
            sub = getattr(sub, 'ExtSubTable', sub)
            if sub.LookupType == 2:
                tables.append(sub)

    def between(left, right):
        for sub in tables:
            if left not in sub.Coverage.glyphs:
                continue
            if sub.Format == 1:
                for pair in sub.PairSet[sub.Coverage.glyphs.index(left)].PairValueRecord:
                    if pair.SecondGlyph == right:
                        return getattr(pair.Value1, 'XAdvance', 0) or 0
            else:
                record = sub.Class1Record[sub.ClassDef1.classDefs.get(left, 0)]
                value = record.Class2Record[sub.ClassDef2.classDefs.get(right, 0)].Value1
                if value is not None and getattr(value, 'XAdvance', 0):
                    return value.XAdvance
        return 0

    return between


def word_strokes(font, word):
    names, between, at = font.getBestCmap(), kerning(font), 0
    body, late = [], []
    for i, letter in enumerate(word):
        # Words are measured from their baseline.
        shapes = [move(c, lambda x, y: (x + at, -y)) for c in contours(font, letter)]
        group = body
        for item in LETTERS[letter].split():
            if item == '+':
                group = late
                continue
            parts = [shapes[int(n)] for n in item.split('o')]
            outlines = [flatten(part) for part in parts]
            line = ring_line(*outlines) if len(parts) == 2 else centre_line(outlines[0])
            group.append(stroke(parts, line, 4))
        name = names[ord(letter)]
        at += font['hmtx'][name][0]
        if i + 1 < len(word):
            at += between(name, names[ord(word[i + 1])])
    return body + late, at


def site_text():
    """Every Chinese character in the source, so any heading or label can use the display type."""
    text = ''.join(path.read_text('utf-8') for path in (ROOT / 'src').rglob('*') if path.suffix in ('.vue', '.ts'))
    return set(re.findall(r'[\u4e00-\u9fff]', text)) | set('，。、；：？！“”‘’（）《》…—·')


def common_characters():
    """The 3755 most common Chinese characters (GB 2312, level 1), for names people type and new pages."""
    codes = (bytes((row, cell)) for row in range(0xB0, 0xD8) for cell in range(0xA1, 0xFF))
    return {code.decode('gb2312') for code in codes if code <= b'\xd7\xf9'}


def write_titles(noto, italic):
    titles = cut(noto, ''.join(ORDER), TITLE_WEIGHT)
    words = cut(italic, ''.join(WORDS), WORD_WEIGHT)
    rows = [f'  {c}: {{ width: 1000, strokes: {json.dumps(character_strokes(titles, c), separators=(",", ":"))} }},' for c in ORDER]
    for word in WORDS:
        strokes, width = word_strokes(words, word)
        rows.append(f'  {word}: {{ width: {width}, strokes: {json.dumps(strokes, separators=(",", ":"))} }},')
    (ROOT / 'src/data/titleGlyphs.ts').write_text(
        '/* Generated by tools/build_title_type.py from Noto Serif SC and Cormorant Garamond (SIL OFL 1.1). */\n\n'
        '/** Outline, the line the pen follows, and how far the ink reaches from that line. */\n'
        'export type TitleStroke = readonly [outline: string, pen: readonly number[], reach: number]\n\n'
        '/** Strokes in writing order, in thousandths of an em. Characters start at the top of their\n'
        '    square, words at their baseline. */\n'
        'export interface TitleGlyph {\n  readonly width: number\n  readonly strokes: readonly TitleStroke[]\n}\n\n'
        '// prettier-ignore\nexport const titleGlyphs: Readonly<Record<string, TitleGlyph>> = {\n' + '\n'.join(rows) + '\n}\n',
        encoding='utf-8',
        newline='\n',
    )


def write_font(name, font):
    font.flavor = 'woff2'
    target = ROOT / f'public/fonts/{name}.woff2'
    font.save(target)
    print(f'{target.name}: {len(font.getBestCmap())} characters, {target.stat().st_size / 1024:.0f} KB')


def main():
    if len(sys.argv) not in (2, 4):
        sys.exit(__doc__)
    noto, *cormorant = sys.argv[1:]
    chinese = site_text() | set(COMING)
    write_font('noto-serif-sc-500', cut(noto, ''.join(sorted(chinese)), 500))
    write_font('noto-serif-sc-500-more', cut(noto, ''.join(sorted(common_characters() - chinese)), 500))
    if not cormorant:
        return
    upright, italic = cormorant
    write_titles(noto, italic)
    latin = ''.join(map(chr, range(0x20, 0x7F))) + '’–·%'
    for name, source, weight in (('500', upright, 500), ('italic-400', italic, 400)):
        font = cut(source, latin, weight)
        full_height_figures(font)
        write_font(f'cormorant-garamond-{name}', font)


if __name__ == '__main__':
    main()
