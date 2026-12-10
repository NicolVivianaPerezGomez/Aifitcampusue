from pathlib import Path

from PIL import Image

src = Path("public/images/logo-isotipo.png")
out_dir = Path("public/icons")
out_dir.mkdir(parents=True, exist_ok=True)

logo = Image.open(src).convert("RGBA")
pixels = logo.load()
width, height = logo.size

for y in range(height):
    for x in range(width):
        r, g, b, a = pixels[x, y]
        if a > 0 and r < 35 and g < 35 and b < 35:
            pixels[x, y] = (r, g, b, 0)

sizes = [72, 96, 128, 144, 152, 192, 384, 512]
bg = (24, 41, 135, 255)  # #182987


def make_icon(size: int, pad_ratio: float) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), bg)
    max_logo = int(size * (1 - 2 * pad_ratio))
    ratio = min(max_logo / logo.width, max_logo / logo.height)
    new_size = (
        max(1, int(logo.width * ratio)),
        max(1, int(logo.height * ratio)),
    )
    resized = logo.resize(new_size, Image.Resampling.LANCZOS)
    x = (size - resized.width) // 2
    y = (size - resized.height) // 2
    canvas.alpha_composite(resized, (x, y))
    return canvas.convert("RGB")


for size in sizes:
    make_icon(size, 0.12).save(out_dir / f"icon-{size}x{size}.png", optimize=True)
    make_icon(size, 0.22).save(
        out_dir / f"icon-{size}x{size}-maskable.png", optimize=True
    )

print("icons ok:", len(list(out_dir.glob("*.png"))))
