"""Build a contact sheet of the sample property photographs for review."""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
source = ROOT / "apps" / "web" / "public" / "images" / "properties"
out = ROOT / ".tmp" / "property-contact-sheet.png"

files = sorted(source.glob("*.webp"))
cols, tw, th = 6, 260, 175
rows = (len(files) + cols - 1) // cols

sheet = Image.new("RGB", (cols * tw, rows * th), "white")
for index, path in enumerate(files):
    with Image.open(path) as image:
        tile = image.convert("RGB").resize((tw, th), Image.LANCZOS)
    sheet.paste(tile, ((index % cols) * tw, (index // cols) * th))

out.parent.mkdir(parents=True, exist_ok=True)
sheet.save(out)

print("files:", len(files))
print(", ".join(path.name for path in files))
print("saved:", out)
