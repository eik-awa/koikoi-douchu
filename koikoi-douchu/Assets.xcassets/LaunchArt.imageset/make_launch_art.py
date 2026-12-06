# 起動画面の絵: タイトルの絵(Game/art/moon-teahouse.webp)から満月の円だけを切り抜き、
# 起動画面の藍色(LaunchBackground)の上に、淡い光をにじませて置く。
# 月の下には「Loading...」と書く(起動画面は動かせないので、絵に描き込む)。
# 使い方: python3 make_launch_art.py
#   このフォルダに launch-art@1x/2x/3x.png(文字あり。起動画面とゲームの読み込み中)、
#   隣の LaunchMoon.imageset に launch-moon@1x/2x/3x.png(文字なし。アプリを切り替えたときの目隠し)を書き出す
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = Path(__file__).parent
SRC = HERE.parents[2] / 'Game' / 'art' / 'moon-teahouse.webp'
BG = (0x13, 0x24, 0x3a)        # LaunchBackground と同じ藍色
CX, CY, R = 770, 140, 122      # 元の絵での満月の中心と半径(画素)
PT = 200                       # 画面に出す大きさ(pt)。月はその半分ほど
MOON = .5                      # 絵の幅に対する月の直径
TEXT = 'Loading...'            # 月の下の文字
TEXT_Y = .86                   # 文字の中心の高さ(絵の高さに対する割合)
TEXT_PT = 15                   # 文字の大きさ(pt)
TEXT_COLOR = (0xf2, 0xdb, 0xa8)  # 月の光に合わせた淡い金色
# 書体: Bodoni Moda(SIL Open Font License。Google Fonts で配布)
FONT = Path.home() / 'Library' / 'Fonts' / 'BodoniModa_18pt-Medium.ttf'
MOON_DIR = HERE.parent / 'LaunchMoon.imageset'
im = Image.open(SRC).convert('RGB')
crop = im.crop((CX - R, CY - R, CX + R, CY + R))
# 月にかかる松の枝と雲を消す: 月のなめらかな色(強くぼかした月)から外れた画素を、反対側の画素で埋める(2回)
for _ in range(2):
    px = crop.load(); smooth = crop.filter(ImageFilter.MedianFilter(41)).load()
    bad = lambda x, y: sum(abs(px[x, y][i] - smooth[x, y][i]) for i in range(3)) > 70 or px[x, y][1] < 150
    fix = [(x, y) for y in range(2 * R) for x in range(2 * R) if bad(x, y)]
    for x, y in fix:
        for mx, my in ((2 * R - 1 - x, y), (x, 2 * R - 1 - y), (2 * R - 1 - x, 2 * R - 1 - y)):
            if not bad(mx, my): px[x, y] = px[mx, my]; break
        else: px[x, y] = smooth[x, y]
    crop = crop.copy()
    print('fixed', len(fix))
for scale in (1, 2, 3):
    size = PT * scale
    d = int(size * MOON)
    out = Image.new('RGB', (size, size), BG)
    # 月のまわりの淡い光(山吹色)
    glow = Image.new('L', (size, size), 0)
    g = size * .5
    ImageDraw.Draw(glow).ellipse((g - d * .62, g - d * .62, g + d * .62, g + d * .62), fill=120)
    glow = glow.filter(ImageFilter.GaussianBlur(d * .22))
    out.paste(Image.new('RGB', (size, size), (0xd9, 0xa8, 0x4e)), (0, 0), glow)
    # 月の円
    moon = crop.resize((d, d), Image.LANCZOS)
    mask = Image.new('L', (d * 4, d * 4), 0)
    ImageDraw.Draw(mask).ellipse((6, 6, d * 4 - 6, d * 4 - 6), fill=255)
    mask = mask.resize((d, d), Image.LANCZOS).filter(ImageFilter.GaussianBlur(max(.6, scale * .4)))
    out.paste(moon, ((size - d) // 2, (size - d) // 2), mask)
    MOON_DIR.mkdir(exist_ok=True)
    out.save(MOON_DIR / f'launch-moon@{scale}x.png', optimize=True)
    # 文字は字の間を少し広げて1字ずつ置く
    font = ImageFont.truetype(str(FONT), TEXT_PT * scale)
    draw = ImageDraw.Draw(out)
    track = TEXT_PT * scale * .12
    widths = [draw.textlength(ch, font=font) for ch in TEXT]
    x = (size - (sum(widths) + track * (len(TEXT) - 1))) / 2
    for ch, w in zip(TEXT, widths):
        draw.text((x, size * TEXT_Y), ch, font=font, fill=TEXT_COLOR, anchor='lm')
        x += w + track
    out.save(HERE / f'launch-art@{scale}x.png', optimize=True)
    print(scale, size)
