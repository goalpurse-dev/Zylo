import argparse
import json
import math
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont


def export_stills(video, target):
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=avg_frame_rate,nb_frames", "-of", "json", str(video)],
        check=True, capture_output=True, text=True,
    )
    stream = json.loads(probe.stdout)["streams"][0]
    if stream["avg_frame_rate"] != "24/1":
        raise ValueError("Expected a 24 fps horror draft.")
    count = math.ceil(int(stream["nb_frames"]) / 12)
    target.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y", "-i", str(video),
            "-vf", r"select=not(mod(n\,12))", "-fps_mode", "vfr", "-frames:v", str(count),
            "-start_number", "0", "-q:v", "2", str(target / "frame-%03d.jpg"),
        ],
        check=True,
    )
    stills = [target / f"frame-{index:03d}.jpg" for index in range(count)]
    if not all(path.is_file() for path in stills):
        raise ValueError(f"Expected {count} half-second stills.")
    return stills


def contact_sheets(stills, target):
    width, height = 216, 384
    gutter, header, label = 14, 58, 31
    row_height = height + label + gutter
    font = ImageFont.load_default(size=20)
    heading = ImageFont.load_default(size=23)
    for first in range(0, len(stills), 24):
        stop = min(first + 24, len(stills))
        rows = math.ceil((stop - first) / 4)
        sheet = Image.new("RGB", (4 * width + 5 * gutter, header + rows * row_height), "#111820")
        draw = ImageDraw.Draw(sheet)
        draw.text((gutter, 17), f"THE WINDOW ACROSS  /  {first / 2:g}-{stop / 2:g}s", fill="#ffffff", font=heading)
        for offset, path in enumerate(stills[first:stop]):
            row, col = divmod(offset, 4)
            x = gutter + col * (width + gutter)
            y = header + row * row_height
            with Image.open(path) as frame:
                sheet.paste(frame.resize((width, height), Image.Resampling.LANCZOS), (x, y))
            draw.text((x, y + height + 5), f"{(first + offset) / 2:05.1f}s", fill="#f3bd9e", font=font)
        sheet.save(target / f"sheet-{first // 24 + 1:02d}.jpg", quality=92)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Review a 24 fps horror draft in four-frame rows.")
    parser.add_argument("video", type=Path)
    parser.add_argument("target", type=Path)
    args = parser.parse_args()
    contact_sheets(export_stills(args.video, args.target), args.target)
