"""珍しさの星を取り込む。
python3 import_stars.py <生成画像のフォルダ>   … フォルダ/r1〜r4.png を、透明でない所で切り抜いて star-r1〜r4.webp(64×64)にする"""
import sys
from pathlib import Path
from PIL import Image, ImageOps
HERE = Path(__file__).parent
SIZE, PAD = 64, 2
for r in range(1, 5):
    img = Image.open(Path(sys.argv[1]) / f"r{r}.png").convert("RGBA")
    box = img.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    pic = ImageOps.contain(img.crop(box), (SIZE - PAD * 2, SIZE - PAD * 2), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (SIZE, SIZE))
    out.alpha_composite(pic, ((SIZE - pic.width) // 2, (SIZE - pic.height) // 2))
    out.save(HERE / f"star-r{r}.webp", quality=92)
    print(r, pic.size)
