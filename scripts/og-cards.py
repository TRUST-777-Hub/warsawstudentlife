"""Makes the 1200x630 share cards in public/og/ (shown when a page is shared on WhatsApp, LinkedIn, etc.).

Run after `npm run build` whenever pages or titles change:  python scripts/og-cards.py
Needs Python with Pillow (pip install pillow) and the Inter font (falls back to Arial).
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "og"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 1200, 630
GREEN, INK, YELLOW, SOFT = (19, 112, 79), (23, 32, 51), (255, 201, 40), (238, 247, 241)


def font(weight, size):
    for name in (f"/usr/share/fonts/opentype/inter/Inter-{weight}.otf", f"C:/Windows/Fonts/Inter-{weight}.otf",
                 "C:/Windows/Fonts/arialbd.ttf" if weight != "Medium" else "C:/Windows/Fonts/arial.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


def wrap(draw, text, fnt, width):
    lines, line = [], ""
    for word in text.split():
        test = f"{line} {word}".strip()
        if draw.textlength(test, font=fnt) <= width:
            line = test
        else:
            lines.append(line)
            line = word
    lines.append(line)
    return lines


logo = Image.open(ROOT / "public" / "favicon-192.png").convert("RGBA").resize((72, 72), Image.LANCZOS)
pages = json.loads((ROOT / "pages" / "og-list.json").read_text(encoding="utf-8"))
for p in pages:
    card = Image.new("RGB", (W, H), "white")
    photo = Image.open(ROOT / "public" / "img" / f"{p['image']}-1600.webp").convert("RGB")
    photo = ImageOps.fit(photo, (470, H), Image.LANCZOS, centering=(0.5, 0.45))
    card.paste(photo, (W - 470, 0))
    d = ImageDraw.Draw(card)
    d.rectangle([W - 476, 0, W - 470, H], fill=YELLOW)
    # brand
    card.paste(logo, (60, 52), logo)
    d.text((148, 58), "Warsaw", font=font("ExtraBold", 34), fill=INK)
    d.text((149, 98), "STUDENT LIFE", font=font("Bold", 19), fill=GREEN)
    # kicker pill
    kf = font("SemiBold", 24)
    kw = d.textlength(p["kicker"], font=kf)
    d.rounded_rectangle([60, 190, 60 + kw + 36, 232], radius=21, fill=SOFT)
    d.text((78, 197), p["kicker"], font=kf, fill=GREEN)
    # title, shrink until it fits in 4 lines
    for size in (60, 54, 48, 42):
        tf = font("ExtraBold", size)
        lines = wrap(d, p["title"], tf, 600)
        if len(lines) <= 4:
            break
    y = 262
    for ln in lines:
        d.text((60, y), ln, font=tf, fill=INK)
        y += int(size * 1.18)
    d.text((60, H - 70), "warsawstudentlife.com", font=font("SemiBold", 26), fill=GREEN)
    card.save(OUT / p["key"], quality=84, optimize=True, progressive=True)
print(f"og-cards: {len(pages)} cards in public/og/")
