"""Draw the third-cut caption into a full-frame transparent PNG (overlaid by ffmpeg).

Usage: python3 -I caption.py <out.png> <width> <height> <lines-json>
lines-json is a JSON list of already-wrapped lines (see wrapCaption in lib.mjs).
White text on a dark rounded box, centred in the bottom third of the frame.
Needs Pillow only. Exit code 0 on success.
"""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]


def load_font(size):
    for path in FONTS:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def main():
    out, width, height, lines = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), json.loads(sys.argv[4])
    img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    lines = [str(l) for l in lines if str(l).strip()]
    if lines:
        draw = ImageDraw.Draw(img)
        margin, pad_x, pad_y, gap = 40, 28, 20, 10
        size = 46
        while True:
            font = load_font(size)
            boxes = [draw.textbbox((0, 0), l, font=font) for l in lines]
            text_w = max(b[2] - b[0] for b in boxes)
            if text_w <= width - 2 * (margin + pad_x) or size <= 20:
                break
            size -= 2
        line_h = max(b[3] - b[1] for b in boxes)
        block_h = line_h * len(lines) + gap * (len(lines) - 1)
        box_w, box_h = text_w + 2 * pad_x, block_h + 2 * pad_y
        cx, cy = width // 2, int(height * 0.80)  # bottom third, above the platform UI strip
        x0, y0 = cx - box_w // 2, cy - box_h // 2
        draw.rounded_rectangle((x0, y0, x0 + box_w, y0 + box_h), radius=18, fill=(0, 0, 0, 175))
        y = y0 + pad_y
        for l, b in zip(lines, boxes):
            w = b[2] - b[0]
            draw.text((cx - w // 2 - b[0], y - b[1]), l, font=font, fill=(255, 255, 255, 255))
            y += line_h + gap
    img.save(out, "PNG")


if __name__ == "__main__":
    main()
