# 主・本気の姿・鬼の姿・札の絵を codex の画像生成で作る(2026-12-10)。
# 使い方: python3 gen_2026-12-10.py <lords|hard|oni|cards> [番号...]。PNG はこの台本のある場所の段階名のフォルダに出る。
# 取り込み: lords→../lords、hard→../lords-hard、oni→../lords-oni は 512px の webp、cards→../moe は moe/deck_art.py put
import json, subprocess, sys, pathlib, concurrent.futures as cf
CODEX = "/Users/awa/Library/Application Support/orca/agent-runtimes/codex/0.174.0/bin/codex"
G = pathlib.Path(__file__).parent
A = G.parent
H = {k: {'en': v['指示']} for k, v in json.load(open(A/'lords/prompts.json')).items() if k.isdigit()}
SPEC = json.load(open(A/'moe/spec.json'))
NOTXT = "No text, no letters, no numbers, no frame, no watermark, no signature. Do not resemble characters from existing works."
LORD_STYLE = ("Original hanafuda game. Soft cute Japanese anime style, thin elegant lines, warm cel shading, big expressive eyes, traditional kimono. "
  "Square 1024x1024, chest-up portrait, face centered so that a circle crop keeps the face and hair ornament; fill the whole square edge to edge with the background (NO circular frame or medallion, NO white margins or corners). "
  "Small palette, clear silhouette recognizable when small. The HAIR COLOR AND HAIRSTYLE described are the most important identifying feature; draw them exactly and prominently.")
def job(stage, key):
    out = G/stage; out.mkdir(exist_ok=True)
    name = f"{key}.png"
    if (out/name).exists(): return f"{stage}/{name} 既にある"
    refs = []
    if stage == 'lords':
        m = int(key); h = H[key]
        p = (f"{LORD_STYLE} Draw the lord of month {m}: {h['en']}. Background: warm ivory with a faint Japanese pattern and the month's flower in big simple shapes ({SPEC['months'][m-1]['theme']}). "
             f"The attached image shows only the overall art style; do NOT copy its hair, face or outfit. {NOTXT}")
        refs = [A/'lords/06.webp']
    elif stage == 'hard':
        m = int(key); h = H[key]
        p = (f"{LORD_STYLE} The first attached image is a character from our own game. Redraw THE SAME woman (same face, exact same hair color and hairstyle, same outfit motifs: {h['en']}) "
             "as her SERIOUS 'hard difficulty' form: she now means business, wearing a white hachimaki headband or battle tasuki and a short jinbaori-style haori over her outfit, a sharp determined gaze with a confident smile, "
             "holding a fan of hanafuda cards (blank faces, no readable marks). Background: deep indigo twilight sky with a gold rim of sunset and the month's flowers whirling in a strong wind. "
             f"Not demonic, no horns. Clearly the same character. {NOTXT}")
        refs = [G/'lords'/name]
    elif stage == 'oni':
        m = int(key); h = H[key]
        p = (f"{LORD_STYLE} The first attached image is a character from our own game. Redraw THE SAME woman (same face, exact same hair color and hairstyle, same outfit: {h['en']}) "
             "as her fearsome ONI difficulty form: small elegant oni horns, glowing amber eyes, a confident dangerous smile, dark dusk background with purple and crimson flames mixed with the month's flowers. "
             f"The second image shows the oni style to match (only the mood, not the character). Still cute and stylish, clearly feminine, not gory. {NOTXT}")
        refs = [G/'lords'/name, A/'lords-oni/06.webp']
    elif stage == 'cards':
        cid = int(key); m = cid // 4 + 1; h = H[f"{m:02d}"]
        scene = SPEC['months'][m-1]['cards'][cid % 4]
        p = (f"{SPEC['style']} Month palette: {SPEC['months'][m-1]['theme']}. "
             f"The woman in this card is this month's heroine, shown in the first attached image: {h['en']}. Keep her exact face, HAIR COLOR AND HAIRSTYLE; outfit may follow the scene's colors but keep her signature items. "
             f"Scene (replace any other description of the woman's hair with hers): {scene}. Portrait 5:8 image (1024x1536). Do not add any frame.")
        refs = [G/'lords'/f"{m:02d}.png"]
    prompt = f"Use your built-in image generation tool to create ONE image, then copy the resulting PNG into the current directory as {name}. Do not write any code to draw or edit it. {p}"
    cmd = [CODEX, "exec", "--skip-git-repo-check", "-s", "workspace-write", "-C", str(out), prompt]
    for r in refs: cmd += ["-i", str(r)]
    for attempt in range(2):
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=900)
        if (out/name).exists(): return f"{stage}/{name} できた"
    return f"{stage}/{name} 失敗"
stage = sys.argv[1]; keys = sys.argv[2:]
with cf.ThreadPoolExecutor(int(__import__('os').environ.get('PAR', '6'))) as ex:
    for r in ex.map(lambda k: job(stage, k), keys): print(r, flush=True)
