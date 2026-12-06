"""新しいお守りの透過画像を cutouts/<key>.webp(224×224)に取り込む。
python3 art/effects/import_new.py <生成画像のフォルダ>   … フォルダ内の <key>.png をまとめて取り込む
生成の指示は new-charms.json(style + charms[key])。"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parent
spec = json.loads((root / "new-charms.json").read_text())
src_dir = Path(sys.argv[1])
done, missing, bad = [], [], []
for key in spec["charms"]:
    src = src_dir / f"{key}.png"
    if not src.exists():
        missing.append(key)
        continue
    with Image.open(src) as img:
        img = img.convert("RGBA")
        alpha = img.getchannel("A")
        bounds = alpha.point(lambda v: 255 if v > 36 else 0).getbbox()
        if not bounds or alpha.getextrema()[0] > 18 or img.getpixel((0, 0))[3] > 18:
            bad.append(key)
            continue
        picture = ImageOps.contain(img.crop(bounds), (206, 206), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", (224, 224))
    result.alpha_composite(picture, ((224 - picture.width) // 2, (224 - picture.height) // 2))
    result.save(root / "cutouts" / f"{key}.webp", "WEBP", quality=88, method=5)
    done.append(key)
print("取り込み", len(done), "/ なし", missing, "/ 透過でない", bad)
