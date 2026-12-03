"""Resume the built-in image-generation deck by ID and import individual results."""
import argparse
import json
import os
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
SPEC = json.loads((ROOT / "spec.json").read_text(encoding="utf-8"))
CARDS = [(m["theme"], card) for m in SPEC["months"] for card in m["cards"]]


def destination(card_id):
    return ROOT / f"{card_id:02d}.webp"


def is_valid(card_id):
    try:
        with Image.open(destination(card_id)) as image:
            if image.size != (400, 640) or image.format != "WEBP":
                return False
            image.load()
            return True
    except OSError:
        return False


def import_image(card_id, source):
    with Image.open(source) as original:
        image = ImageOps.fit(original.convert("RGB"), (400, 640), method=Image.Resampling.LANCZOS)
    target = destination(card_id)
    temporary = target.with_suffix(".tmp")
    image.save(temporary, "WEBP", quality=88, method=5)
    os.replace(temporary, target)


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("command", choices=["pending", "prompts", "put", "check"])
parser.add_argument("items", nargs="*")
args = parser.parse_args()
missing = [i for i in range(len(CARDS)) if not is_valid(i)]
if args.command == "pending":
    print(json.dumps(missing))
elif args.command == "prompts":
    ids = [int(item) for item in args.items] if args.items else missing
    print(json.dumps({i: f"{SPEC['style']} Month palette: {CARDS[i][0]}. Scene: {CARDS[i][1]}." for i in ids}, ensure_ascii=False))
elif args.command == "put":
    card_id, source = args.items
    card_id = int(card_id)
    if not 0 <= card_id < len(CARDS):
        parser.error("Card ID must be between 0 and 47.")
    import_image(card_id, source)
elif missing:
    parser.exit(1, f"{len(CARDS) - len(missing)}/{len(CARDS)} ready. Missing: {missing}\n")
else:
    print(f"{len(CARDS)}/{len(CARDS)} ready.")
