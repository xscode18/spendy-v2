# Half-size copies of the largest scans in the pool and on the table. A first visit starts with these and swaps in the
# full ones once the game is playable; Low never needs more. Run after build-textures.py. usage: python3 tools/build-first-textures.py
import os
from PIL import Image
TEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex'); OUT = os.path.join(TEX, 's'); os.makedirs(OUT, exist_ok=True); total = 0
# Keep in step with FIRST in game/world/assets.js.
for name in 'paint paint_n table table_n mosaic mosaic_n oak plaster coping patio cracks'.split():
    a = Image.open(f'{TEX}/{name}.webp'); a = a.resize((a.width // 2, a.height // 2), Image.LANCZOS) if a.mode == 'RGB' else Image.merge('RGBA', [c.resize((a.width // 2, a.height // 2), Image.LANCZOS) for c in a.split()])
    a.save(f'{OUT}/{name}.webp', quality=74, method=6, alpha_quality=60, exact=True); n = os.path.getsize(f'{OUT}/{name}.webp'); total += n; print(name, n // 1024, 'KB')
print(total // 1024, 'KB')
