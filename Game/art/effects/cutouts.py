from pathlib import Path
from PIL import Image, ImageOps
import sys

root = Path(__file__).resolve().parent
destination = root / "cutouts"
keys = sorted(p.stem.removeprefix("charm-") for p in root.glob("charm-*.webp"))

def complete(key):
    try:
        with Image.open(destination / (key + ".webp")) as im:
            im.load()
            return im.size == (224, 224) and im.mode == "RGBA" and im.getpixel((0, 0))[3] == 0
    except OSError:
        return False

if len(sys.argv) == 1:
    print("\n".join(key for key in keys if not complete(key)))
else:
    key, source = sys.argv[1:]
    if key not in keys:
        raise ValueError(key)
    destination.mkdir(exist_ok=True)
    with Image.open(source) as img:
        if "A" not in img.getbands():
            raise ValueError("Generated image has no alpha")
        alpha = img.getchannel("A")
        bounds = alpha.point(lambda value: 255 if value > 36 else 0).getbbox()
        if not bounds or alpha.getextrema()[0] > 18:
            raise ValueError("Generated alpha does not separate a clear object")
        picture = ImageOps.contain(img.crop(bounds), (206, 206), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", (224, 224))
    result.alpha_composite(picture, ((224 - picture.width) // 2, (224 - picture.height) // 2))
    target = destination / (key + ".webp")
    temporary = target.with_suffix(".tmp")
    result.save(temporary, "WEBP", quality=88, method=5)
    temporary.replace(target)
