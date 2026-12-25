import sys, os, glob
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
src, dst = sys.argv[1:3]
def go(p):
    rel = os.path.relpath(p, src).replace('\\', '/'); out = os.path.join(dst, rel[:-4] + '.webp')
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(p): return 0
    try: im = Image.open(p); im.load()
    except Exception: return 0  # still being written
    os.makedirs(os.path.dirname(out), exist_ok=True); n = os.path.basename(p)
    q = 78 if n[0] == 's' and n[1].isdigit() else 86
    im.save(out, quality=q, alpha_quality=90, method=4); return 1
with ThreadPoolExecutor(3) as ex: print('exported', sum(ex.map(go, glob.glob(src + '/*.png') + glob.glob(src + '/*/*.png'))))
# Until the turntable is rendered, frame 0 comes from the large side view: same camera, same distance.
k = 0
for p in glob.glob(src + '/*/side.png'):
    d = os.path.dirname(p); out = os.path.join(dst, os.path.basename(d), 's00.webp')
    if os.path.exists(d + '/s00.png') or os.path.exists(out): continue
    try: Image.open(p).resize((770, 550), Image.LANCZOS).save(out, quality=82, alpha_quality=90, method=4); k += 1
    except Exception: pass
print('stills filled', k)
