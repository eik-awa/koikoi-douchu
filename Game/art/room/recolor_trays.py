# お盆の絵を珍しさ(★1〜★4)の色に塗り直す。明るさだけを残し、色の帯(暗い色→明るい色)を当てる。
# 使い方: python3 recolor_trays.py (このフォルダの tea-tray.webp と tea-cradle.webp から作る)
from pathlib import Path
from PIL import Image, ImageOps
HERE = Path(__file__).parent
MAPS = {  # 珍しさ: (暗い所, 中ほど, 明るい所)
    1: ('#4a3018', '#c49a5e', '#fff0cc'),   # 白木
    2: ('#3a0a08', '#c2321f', '#ffb08a'),   # 朱塗り
    3: ('#1c0b2e', '#7a46b0', '#e3c8ff'),   # 紫
    4: ('#3a2400', '#d6a21e', '#fff2b0'),   # 金
}
for name in ('tea-tray', 'tea-cradle'):
    src = Image.open(HERE / f'{name}.webp').convert('RGBA')
    alpha = src.getchannel('A')
    gray = ImageOps.autocontrast(src.convert('L'), cutoff=1)
    for r, (dark, mid, light) in MAPS.items():
        out = ImageOps.colorize(gray, black=dark, white=light, mid=mid).convert('RGBA')
        out.putalpha(alpha)
        out.save(HERE / f'{name}-r{r}.webp', quality=90)
        print(name, r)
