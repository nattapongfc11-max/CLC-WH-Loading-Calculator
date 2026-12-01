#!/usr/bin/env python3
"""Builds the CLC app icons (icons/*.png) from one design: Pioneer wordmark, container panel, "CLC".
Needs: fontTools, Pillow, rsvg-convert, DejaVu Sans Bold.   Run from the repo root:  python3 icons/build-icons.py
The Pioneer wordmark is the vector logo embedded in index.html (PIONEER_LOGO), drawn in white."""
import base64, io, re, subprocess, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from PIL import Image

RED, YEL, WHITE = '#A90533', '#F6C313', '#FFFFFF'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def logo_paths():
    html = open('index.html', encoding='utf8').read()
    b64 = re.search(r"PIONEER_LOGO='data:image/svg\+xml;base64,([^']*)'", html).group(1)
    svg = base64.b64decode(b64).decode()
    vb = [float(v) for v in re.search(r'viewBox="([^"]*)"', svg).group(1).split()]
    parts = []                                          # every shape of the logo: <path d=...> and <polygon points=...> (the "i")
    for m in re.finditer(r'<(path|polygon)\b([^>]*)>', svg):
        a = m.group(2)
        parts.append(('<path d="%s"/>' % re.search(r' d="([^"]*)"', a).group(1)) if m.group(1) == 'path' else ('<polygon points="%s"/>' % re.search(r'points="([^"]*)"', a).group(1)))
    return vb, parts

def clc_path(size, x_center, baseline):
    f = TTFont(FONT); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm; k = size / upm
    adv = [gs[cmap[ord(c)]].width for c in 'CLC']; total = sum(adv) * k
    x = x_center - total / 2; out = []
    for c, a in zip('CLC', adv):
        pen = SVGPathPen(gs); gs[cmap[ord(c)]].draw(TransformPen(pen, (k, 0, 0, -k, x, baseline)))
        out.append(pen.getCommands()); x += a * k
    return ' '.join(out)

def design(round_corners=True):
    """The artwork in a 512 x 512 box (returned as SVG group content)."""
    vb, parts = logo_paths(); lw = 358.0; ls = lw / vb[2]; lh = vb[3] * ls
    top = 58                                           # wordmark top
    px0, px1 = 77, 435                                 # container panel, as in the earlier icon
    py0 = top + lh + 32; ph = 180; strip = 20          # panel height, yellow strip
    g = [f'<g transform="translate({px0 + (lw - lw) / 2:.2f},{top}) scale({ls:.5f}) translate({-vb[0]},{-vb[1]})" fill="{WHITE}">' + ''.join(parts) + '</g>']
    g.append(f'<path d="M{px0},{py0 + ph} V{py0 + 14} Q{px0},{py0} {px0 + 14},{py0} H{px1 - 14} Q{px1},{py0} {px1},{py0 + 14} V{py0 + ph} Z" fill="{WHITE}"/>')
    g.append(f'<rect x="{px0}" y="{py0 + ph}" width="{px1 - px0}" height="{strip}" fill="{YEL}"/>')
    for i in range(7):
        bx = 122 + 43 * i
        g.append(f'<rect x="{bx}" y="{py0 + 28}" width="10" height="{ph - 37}" rx="5" fill="{RED}"/>')
    base = py0 + ph + strip + 27 + 90 - 6
    g.append(f'<path d="{clc_path(118, 255, base)}" fill="{WHITE}"/>')
    return ''.join(g)

def svg(size, scale=1.0, rounded=True):
    bg = f'<rect width="512" height="512" rx="112" fill="{RED}"/>' if rounded else f'<rect width="512" height="512" fill="{RED}"/>'
    t = f'<g transform="translate({256 * (1 - scale):.2f},{256 * (1 - scale):.2f}) scale({scale})">' + design() + '</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 512 512">{bg}{t}</svg>'

def png(svg_text, px, path):
    big = subprocess.run(['rsvg-convert', '-w', '1024', '-h', '1024'], input=svg_text.encode(), capture_output=True, check=True).stdout
    im = Image.open(io.BytesIO(big)).convert('RGBA')
    im = im.resize((px, px), Image.LANCZOS) if px != 1024 else im
    im.save(path, optimize=True)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'icons'
    open(f'{out}/icon-source.svg', 'w', encoding='utf8').write(svg(512))
    png(svg(512), 512, f'{out}/icon-512.png')
    png(svg(512), 192, f'{out}/icon-192.png')
    png(svg(512), 32, f'{out}/icon-32.png')
    png(svg(512, 0.74, rounded=False), 512, f'{out}/icon-maskable-512.png')      # full bleed, artwork inside the 80 % safe zone
    png(svg(512, 0.90, rounded=False), 180, f'{out}/apple-touch-icon.png')       # iOS rounds the corners itself
    print('ok')
