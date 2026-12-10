from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

out = Path("public/screenshots")
out.mkdir(parents=True, exist_ok=True)

brand = (24, 41, 135)
accent = (216, 15, 46)
white = (255, 255, 255)
muted = (234, 240, 255)


def make(size: tuple[int, int], name: str, label: str) -> None:
    img = Image.new("RGB", size, muted)
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, size[0], int(size[1] * 0.18)], fill=brand)
    draw.rectangle(
        [int(size[0] * 0.08), int(size[1] * 0.28), int(size[0] * 0.92), int(size[1] * 0.78)],
        fill=white,
        outline=brand,
        width=4,
    )
    draw.ellipse(
        [int(size[0] * 0.42), int(size[1] * 0.4), int(size[0] * 0.58), int(size[1] * 0.55)],
        fill=accent,
    )
    try:
        font = ImageFont.truetype("arial.ttf", max(28, size[0] // 28))
    except OSError:
        font = ImageFont.load_default()
    draw.text((int(size[0] * 0.08), int(size[1] * 0.05)), "Pausas Activas", fill=white, font=font)
    draw.text((int(size[0] * 0.1), int(size[1] * 0.84)), label, fill=brand, font=font)
    img.save(out / name, optimize=True)


make((1280, 720), "wide.png", "Escritorio · Uniempresarial")
make((750, 1334), "mobile.png", "Móvil · Pausas Activas")
print("screenshots ok")
