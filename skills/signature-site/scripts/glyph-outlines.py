import sys, os, json; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'py'))
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont(sys.argv[1]); print({a.axisTag: (a.minValue, a.maxValue) for a in f['fvar'].axes}, file=sys.stderr)
f = instantiateVariableFont(f, {a.axisTag: {'wdth': 150, 'wght': 900}.get(a.axisTag, a.defaultValue) for a in f['fvar'].axes}); gs = f.getGlyphSet(); cm = f.getBestCmap(); out = {}
for ch in 'PLOD':
    g = gs[cm[ord(ch)]]; b = BoundsPen(gs); g.draw(b); x0, y0, x1, y1 = b.bounds; p = SVGPathPen(gs, ntos=lambda v: str(round(v))); g.draw(TransformPen(p, (1, 0, 0, -1, -x0, y1))); out[ch] = [round(x1-x0), round(y1-y0), p.getCommands()]
print('// Outlines of Anybody (OFL), width 150, weight 900.\nexport const GLYPHS = ' + json.dumps(out, indent=2))
