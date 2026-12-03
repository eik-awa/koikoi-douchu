"""List missing effects artwork, emit its prompts, or import one generated image."""
import argparse
import json
import os
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
spec = json.loads((ROOT / "spec.json").read_text())
prompts = {"plate": spec["plate"]}
for category in ("yaku", "charm"):
    for key, subject in spec[category].items():
        prompts[f"{category}-{key}"] = f"{spec[category + 'Style']} {subject}."

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("action", choices=("pending", "prompts", "put", "check"))
p.add_argument("key", nargs="?")
p.add_argument("source", nargs="?")
args = p.parse_args()


def target(key):
    dimensions = (360, 120) if key == "plate" else (640, 360) if key.startswith("yaku-") else (160, 160)
    return ROOT / (key + ".webp"), dimensions


def valid(key):
    path, dimensions = target(key)
    try:
        with Image.open(path) as picture:
            picture.load()
            return picture.format == "WEBP" and picture.size == dimensions
    except OSError:
        return False


if args.action == "put":
    if args.key not in prompts or not args.source:
        p.error("Expected a listed asset key and the generated image path.")
    destination, dimensions = target(args.key)
    with Image.open(args.source) as src:
        mode = "RGBA" if args.key == "plate" else "RGB"
        src = src.convert(mode)
        if args.key == "plate":
            bounds = src.getchannel("A").getbbox()
            src = src.crop(bounds) if bounds else src
            image = ImageOps.contain(src, dimensions, Image.Resampling.LANCZOS)
            result = Image.new("RGBA", dimensions)
            result.alpha_composite(image, ((dimensions[0]-image.width)//2, (dimensions[1]-image.height)//2))
        else:
            result = ImageOps.fit(src, dimensions, Image.Resampling.LANCZOS, centering=(.5, .48))
    temporary = destination.with_suffix(".tmp")
    result.save(temporary, "WEBP", quality=88, method=5)
    os.replace(temporary, destination)
else:
    missing = [key for key in prompts if not valid(key)]
    if args.action == "pending":
        print(json.dumps(missing))
    elif args.action == "prompts":
        print(json.dumps({key: prompts[key] for key in missing}, ensure_ascii=False))
    elif missing:
        p.exit(1, f"{len(prompts)-len(missing)}/{len(prompts)} ready. Missing: {missing}\n")
    else:
        print(f"{len(prompts)}/{len(prompts)} ready.")
