"""plan-2026-12-05.json の絵を取り込む。
python3 art/import_plan.py <生成画像のフォルダ>   … フォルダ/<グループ>/<key>.png をまとめて webp にする
透過のグループは不透明な部分で切り抜いてから枠に収め、背景のあるグループは中央を切って縮める。"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parent.parent
plan = json.loads((root / "art" / "plan-2026-12-05.json").read_text())
SIZE = {"winds": (768, 512), "diff": (192, 192), "families": (112, 112), "kinds": (72, 72), "rarity": (384, 256), "oniLords": (512, 512)}
src_root = Path(sys.argv[1])
for group, spec in plan["groups"].items():
    w, h = SIZE[group]
    out = root / spec["dir"]
    out.mkdir(parents=True, exist_ok=True)
    done, missing, bad = [], [], []
    for key in spec["items"]:
        src = src_root / group / f"{key}.png"
        if not src.exists():
            missing.append(key)
            continue
        with Image.open(src) as img:
            img = img.convert("RGBA")
            if spec["alpha"]:
                alpha = img.getchannel("A")
                bounds = alpha.point(lambda v: 255 if v > 36 else 0).getbbox()
                if not bounds or alpha.getextrema()[0] > 18 or img.getpixel((0, 0))[3] > 18:
                    bad.append(key)
                    continue
                pad = 0.06
                pic = ImageOps.contain(img.crop(bounds), (int(w * (1 - pad * 2)), int(h * (1 - pad * 2))), Image.Resampling.LANCZOS)
                result = Image.new("RGBA", (w, h))
                result.alpha_composite(pic, ((w - pic.width) // 2, (h - pic.height) // 2))
            else:
                rgb = img.convert("RGB")
                # 白地に丸く描かれた絵は、丸の外接四角まで切り詰めて枠いっぱいにし、四隅は暗い色で埋める
                if min(rgb.getpixel((4, 4))) > 235 and min(rgb.getpixel((rgb.width - 5, rgb.height - 5))) > 235:
                    dark = rgb.convert("L").point(lambda v: 255 if v < 225 else 0)
                    box = dark.getbbox()
                    if box:
                        side = max(box[2] - box[0], box[3] - box[1])
                        cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
                        rgb = rgb.crop((cx - side // 2, cy - side // 2, cx + side // 2, cy + side // 2))
                        mask = Image.new("L", rgb.size, 0)
                        from PIL import ImageDraw
                        ImageDraw.Draw(mask).ellipse((0, 0, rgb.width - 1, rgb.height - 1), fill=255)
                        base = Image.new("RGB", rgb.size, (40, 22, 40))
                        base.paste(rgb, (0, 0), mask)
                        rgb = base
                result = ImageOps.fit(rgb, (w, h), Image.Resampling.LANCZOS)
        result.save(out / f"{key}.webp", "WEBP", quality=86, method=5)
        done.append(key)
    print(group, "取り込み", len(done), "/ なし", missing, "/ 透過でない", bad)
