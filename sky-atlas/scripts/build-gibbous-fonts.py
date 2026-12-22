"""Build Gibbous Sans/Mono from the OFL Plex static TTF source files.

Usage: python build-gibbous-fonts.py SOURCE_DIRECTORY OUTPUT_DIRECTORY
Source filenames: Sans-Light.ttf, Sans-Regular.ttf, Sans-Medium.ttf,
Sans-SemiBold.ttf, Mono-Regular.ttf, Mono-Medium.ttf.
Requires fonttools and brotli. See public/fonts/OFL.txt.
"""
from pathlib import Path
from math import ceil, cos, pi, sin
import sys

from fontTools.ttLib import TTFont
from fontTools.otlLib.builder import buildLookup, buildSingleSubstSubtable
from fontTools.ttLib.tables import otTables
from fontTools.pens.ttGlyphPen import TTGlyphPen


def ellipse(pen, cx, cy, rx, ry, reverse=False):
    direction = 1 if reverse else -1
    step = direction * pi / 4
    pen.moveTo((cx + rx, cy))
    for index in range(8):
        start = index * step
        end = start + step
        middle = (start + end) / 2
        control = (cx + rx * cos(middle) / cos(step / 2),
                   cy + ry * sin(middle) / cos(step / 2))
        pen.qCurveTo(control, (cx + rx * cos(end), cy + ry * sin(end)))
    pen.closePath()


def arc(pen, cx, cy, rx, ry, start, end):
    """Draw an elliptical arc using smooth quadratic segments."""
    count = ceil(abs(end - start) / (pi / 4))
    step = (end - start) / count
    for index in range(count):
        a = start + index * step
        b = a + step
        middle = (a + b) / 2
        control = (cx + rx * cos(middle) / cos(step / 2),
                   cy + ry * sin(middle) / cos(step / 2))
        pen.qCurveTo(control, (cx + rx * cos(b), cy + ry * sin(b)))


def bounds(font, char):
    name = font.getBestCmap()[ord(char)]
    glyph = font['glyf'][name]
    glyph.recalcBounds(font['glyf'])
    return name, ((glyph.xMin + glyph.xMax) / 2,
                  (glyph.yMin + glyph.yMax) / 2,
                  (glyph.xMax - glyph.xMin) / 2,
                  (glyph.yMax - glyph.yMin) / 2)


def phase_counter(pen, cx, cy, left, right, height):
    # The two halves meet smoothly at the poles, like a lunar terminator.
    pen.moveTo((cx, cy - height))
    arc(pen, cx, cy, right, height, -pi / 2, pi / 2)
    arc(pen, cx, cy, left, height, pi / 2, 3 * pi / 2)
    pen.closePath()


def lunar_disk(font, char, stroke, mono=False, display=False):
    name, (cx, cy, rx, ry) = bounds(font, 'O' if char == 'Q' else char)
    if char == 'Q':
        name = font.getBestCmap()[ord('Q')]
    pen = TTGlyphPen(None)
    ellipse(pen, cx, cy, rx, ry)
    left = rx - stroke * (1.12 if mono else 1.40)
    right = rx - stroke * (0.88 if mono else 0.72)
    height = ry - stroke * 0.90
    if display:
        # An offset crescent shadow gives the wordmark its own waxing-gibbous o.
        left = rx * .30
        right = rx - stroke * .52
        height = ry - stroke * .69
    phase_counter(pen, cx, cy, left, right, height)
    if char == 'Q':
        # An orbital tail crosses the lower limb of the disk.
        pen.moveTo((cx + rx * .18, cy - ry * .61))
        pen.lineTo((cx + rx * .42, cy - ry * .52))
        pen.lineTo((cx + rx, cy - ry - 136 + stroke * .65))
        pen.lineTo((cx + rx * .75, cy - ry - 136))
        pen.closePath()
    if display:
        alternate = 'o.gibbous'
        font.setGlyphOrder(font.getGlyphOrder() + [alternate])
        font['hmtx'].metrics[alternate] = font['hmtx'].metrics[name]
        font['glyf'][alternate] = pen.glyph()
        add_wordmark_feature(font)
    else:
        font['glyf'][name] = pen.glyph()


def add_wordmark_feature(font):
    # Keep the original OpenType substitutions, positioning and language features.
    table = font['GSUB'].table
    lookup = buildLookup([buildSingleSubstSubtable({'o': 'o.gibbous'})])
    lookup_index = len(table.LookupList.Lookup)
    table.LookupList.Lookup.append(lookup)
    table.LookupList.LookupCount += 1
    record = otTables.FeatureRecord()
    record.FeatureTag = 'ss07'
    record.Feature = otTables.Feature()
    record.Feature.FeatureParams = None
    record.Feature.LookupListIndex = [lookup_index]
    record.Feature.LookupCount = 1
    records = table.FeatureList.FeatureRecord
    index = next(i for i, item in enumerate(records) if item.FeatureTag > 'ss07')
    records.insert(index, record)
    table.FeatureList.FeatureCount += 1
    for script_record in table.ScriptList.ScriptRecord:
        script = script_record.Script
        languages = [item.LangSys for item in script.LangSysRecord]
        if script.DefaultLangSys:
            languages.append(script.DefaultLangSys)
        for lang in languages:
            lang.FeatureIndex = sorted([i + (i >= index) for i in lang.FeatureIndex] + [index])
            lang.FeatureCount = len(lang.FeatureIndex)
            if lang.ReqFeatureIndex != 65535 and lang.ReqFeatureIndex >= index:
                lang.ReqFeatureIndex += 1


def lunar_crescent(font, char, stroke, mono=False):
    name, (cx, cy, rx, ry) = bounds(font, char)
    # The crescent thickens at its shadowed limb and narrows at the tips.
    thickness = stroke * (1.12 if mono else 1.34)
    offset = thickness * .23
    irx, iry = rx - thickness, ry - stroke * .84
    pen = TTGlyphPen(None)
    outer_start = 0 if char == 'G' else -pi * .20
    outer_end = -pi * 1.72
    pen.moveTo((cx + rx * cos(outer_start), cy + ry * sin(outer_start)))
    arc(pen, cx, cy, rx, ry, outer_start, outer_end)
    inner_start = pi * .30
    inner_end = pi * (1.84 if char == 'G' else 1.78)
    pen.lineTo((cx + offset + irx * cos(inner_start), cy + iry * sin(inner_start)))
    arc(pen, cx + offset, cy, irx, iry, inner_start, inner_end)
    if char == 'G':
        pen.lineTo((cx + rx - stroke, cy - stroke * .46))
        pen.lineTo((cx + stroke * .10, cy - stroke * .46))
        pen.lineTo((cx + stroke * .10, cy + stroke * .49))
        pen.lineTo((cx + rx, cy + stroke * .49))
    pen.closePath()
    font['glyf'][name] = pen.glyph()


def moon_symbols(font, weight):
    order = font.getGlyphOrder()
    width = font['hmtx'].metrics[font.getBestCmap()[ord('0')]][0]
    cx, cy = width / 2, 350
    radius = min(width * .42, 255)
    outline = 27 + (weight - 400) * .035
    # Solid disk, waxing crescent, first quarter, waxing gibbous,
    # full disk, waning gibbous, last quarter, waning crescent.
    for index, fraction in enumerate((0, .25, .5, .75, 1, .75, .5, .25)):
        codepoint = 0x1F311 + index
        name = f'gibbousPhase{index}'
        pen = TTGlyphPen(None)
        ellipse(pen, cx, cy, radius, radius)
        inner = radius - outline
        if fraction == 1:
            ellipse(pen, cx, cy, inner, inner, True)
        elif fraction:
            side = 1 if index < 4 else -1
            # Reverse-wound inset follows the illuminated limb and terminator.
            points = []
            for step in range(25):
                angle = -pi / 2 + step * pi / 24
                points.append((cx + side * inner * cos(angle), cy + inner * sin(angle)))
            for step in range(24, -1, -1):
                angle = -pi / 2 + step * pi / 24
                points.append((cx + side * (1 - 2 * fraction) * inner * cos(angle), cy + inner * sin(angle)))
            if side < 0:
                points.reverse()
            pen.moveTo(points[0])
            for point in points[1:]:
                pen.lineTo(point)
            pen.closePath()
        order.append(name)
        font['glyf'][name] = pen.glyph()
        font['hmtx'].metrics[name] = (width, round(cx - radius))
        for table in font['cmap'].tables:
            if table.isUnicode() and table.format in (12, 13):
                table.cmap[codepoint] = name
    font.setGlyphOrder(order)
    # The source may have only a BMP character map.
    if not any(table.isUnicode() and table.format == 12 for table in font['cmap'].tables):
        from fontTools.ttLib.tables._c_m_a_p import CmapSubtable
        table = CmapSubtable.newSubtable(12)
        table.platformID, table.platEncID, table.language = 3, 10, 0
        table.cmap = dict(font.getBestCmap())
        table.cmap.update({0x1F311 + i: f'gibbousPhase{i}' for i in range(8)})
        font['cmap'].tables.append(table)


def build(source, output, family, style, weight, stroke):
    font = TTFont(source / f'{family}-{style}.ttf')
    for char in 'OoQ':
        lunar_disk(font, char, stroke, mono=family == 'Mono')
    for char in 'CcG':
        lunar_crescent(font, char, stroke, mono=family == 'Mono')
    if family == 'Sans':
        lunar_disk(font, 'o', stroke, display=True)
    moon_symbols(font, weight)
    # Explicitly rename the derivative under the reserved-font-name license.
    name = font['name']
    full_family = f'Gibbous {family}'
    full_name = f'{full_family} {style}'
    postscript = f'Gibbous{family}-{style}'
    for record in list(name.names):
        if record.nameID in {1, 2, 3, 4, 5, 6, 16, 17, 18, 21, 22}:
            name.removeNames(record.nameID, record.platformID, record.platEncID, record.langID)
    for ident, value in {1: full_family if style == 'Regular' else full_name,
                         2: 'Regular', 3: f'Gibbous 0.2 {postscript}',
                         4: full_name, 5: 'Version 0.2', 6: postscript,
                         16: full_family, 17: style}.items():
        name.setName(value, ident, 3, 1, 1033)
    font['head'].fontRevision = .2
    font['OS/2'].usWeightClass = weight
    # The original outlines retain their existing instruction programs.
    # Remove the digital signature because the modified file is unsigned.
    if 'DSIG' in font:
        del font['DSIG']
    font.flavor = 'woff2'
    font.save(output / f'{postscript}.woff2')


if __name__ == '__main__':
    source, output = map(Path, sys.argv[1:])
    output.mkdir(parents=True, exist_ok=True)
    for family, styles in [('Sans', [('Light', 300, 52), ('Regular', 400, 82),
                                      ('Medium', 500, 100), ('SemiBold', 600, 122)]),
                           ('Mono', [('Regular', 400, 80), ('Medium', 500, 101)])]:
        for style, weight, stroke in styles:
            build(source, output, family, style, weight, stroke)
