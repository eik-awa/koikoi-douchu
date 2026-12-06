# 主の肖像の PNG(生成そのまま)を、表示用の 512px の webp にする。
#   python3 art/lords/build.py
import pathlib
from PIL import Image
d = pathlib.Path(__file__).parent
for p in sorted(d.glob('[0-9][0-9].png')):
    im = Image.open(p).convert('RGB')
    im.thumbnail((512, 512))
    im.save(p.with_suffix('.webp'), 'WEBP', quality=82)
    print(p.with_suffix('.webp').name, p.with_suffix('.webp').stat().st_size)
