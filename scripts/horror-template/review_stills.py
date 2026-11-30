import argparse
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont


def export_stills(video, target):
    target.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-i", str(video),
            "-vf", r"select=not(mod(n\,12))", "-fps_mode", "vfr", "-frames:v", "120",
            "-start_number", "0", "-q:v", "2", str(target / "frame-%03d.jpg"),
        ],
        check=True,
    )
    stills = [target / f"frame-{index:03d}.jpg" for index in range(120)]
    if not all(path.is_file() for path in stills):
        raise ValueError("Expected 120 half-second stills from the 60-second, 24 fps export.")
    return stills


def contact_sheets(stills, target):
    width, height = 216, 384
    gutter, header, label = 14, 58, 31
    row_height = height + label + gutter
    font = ImageFont.load_default(size=20)
    heading = ImageFont.load_default(size=23)
    for first in range(0, len(stills), 24):
        sheet = Image.new("RGB", (4 * width + 5 * gutter, header + 6 * row_height), "#111820")
        draw = ImageDraw.Draw(sheet)
        draw.text((gutter, 17), f"THE WINDOW ACROSS  /  {first / 2:.0f}-{(first + 24) / 2:.0f}s", fill="#ffffff", font=heading)
        for offset, path in enumerate(stills[first:first + 24]):
            row, col = divmod(offset, 4)
            x = gutter + col * (width + gutter)
            y = header + row * row_height
            with Image.open(path) as frame:
                sheet.paste(frame.resize((width, height), Image.Resampling.LANCZOS), (x, y))
            draw.text((x, y + height + 5), f"{(first + offset) / 2:05.1f}s", fill="#f3bd9e", font=font)
        sheet.save(target / f"sheet-{first // 24 + 1:02d}.jpg", quality=92)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Review a 60-second, 24 fps horror draft in four-frame rows.")
    parser.add_argument("video", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    contact_sheets(export_stills(args.video, args.target), args.target)
