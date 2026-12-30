"""Generate the original facade atlas. The Blender exporter embeds this intermediate JPEG."""
from pathlib import Path
import random
import sys
from PIL import Image, ImageDraw, ImageFont

SIZE = (128, 64)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
IDENTITIES = [
    ('ÉPICERIE', 'BIENVENUE'), ('ALIMENTATION', 'OUVERT'),
    ('EAU FRAÎCHE', 'VENTE EN DÉTAIL'), ('GRILLADES', 'PRODUITS DU JOUR'),
    ('COIFFURE', 'BIENVENUE'), ('PRÊT-À-PORTER', 'ARTICLES & SERVICES'),
    ('COSMÉTIQUES', 'BIENVENUE'), ('BOUTIQUE', 'VENTE EN DÉTAIL'),
    ('QUINCAILLERIE', 'ARTICLES & SERVICES'), ('ÉLECTROMÉNAGER', 'VENTE EN DÉTAIL'),
    ('PIÈCES AUTO', 'ARTICLES & SERVICES'), ('SERVICES', 'BONJOUR AKWA'),
    ('PHOTOCOPIE', 'SERVICE DU QUARTIER'), ('MOBILE MONEY', 'DÉPÔT • RETRAIT'),
    ('TRANSFERT D’ARGENT', 'SERVICE DU QUARTIER'), ('BUVETTE', 'BIENVENUE'),
]


def label(draw, y, text, size, color):
    font = ImageFont.truetype(FONT, size)
    while font.getlength(text) > 102:
        font = ImageFont.truetype(FONT, font.size - 1)
    draw.text((64, y), text, font=font, anchor='mm', fill=color)


def tile(index):
    rng = random.Random(286 + index)
    colors = ['#715945', '#586764', '#80654f', '#626869']
    image = Image.new('RGB', SIZE, colors[index % 4])
    draw = ImageDraw.Draw(image)
    if index < 4:  # street plinth and concrete drip edge
        draw.rectangle((0, 0, 128, 9), fill='#b9aa91')
        draw.rectangle((0, 10, 128, 13), fill='#6d6252')
        draw.rectangle((0, 43, 128, 63), fill='#5f4e3e')
        for x in range(10 + index * 6, 128, 32):
            draw.line((x, 16, x - 2, 58), fill='#82715a', width=1)
    elif index < 12:  # divided panes, reflected sky, shadow and worn painted frame
        frame = ['#beb8a2', '#747e73', '#a28870', '#9caba8'][index % 4]
        draw.rectangle((0, 0, 128, 63), fill=frame)
        for y in range(5, 58):
            draw.line((6, y, 122, y), fill=(max(18, 83-y), max(29, 119-y), max(32, 132-y)))
        draw.polygon([(7, 26), (121, 11), (121, 21), (7, 42)], fill='#62858a')
        draw.polygon([(7, 46), (121, 35), (121, 40), (7, 52)], fill='#415f66')
        draw.rectangle((4, 56, 124, 58), fill='#484a41')
        if index < 8:
            draw.rectangle((62, 4, 66, 57), fill=frame)
        draw.line((6, 5, 122, 5), fill='#333e3e', width=2)
    elif index < 16:  # the painted jamb and sill profile share these swatches
        draw.rectangle((0, 0, 128, 63), fill=['#b39f81', '#4b655d', '#a96548', '#586f79'][index % 4])
        draw.rectangle((0, 2, 128, 6), fill='#d7c6a9')
        draw.rectangle((0, 52, 128, 63), fill='#6f6453')
    elif index < 32:
        bg, ink = [('#325d59', '#fff0cc'), ('#e1ba70', '#313b32'), ('#914f3e', '#f8ead2'), ('#39546c', '#f6e8cd')][index % 4]
        draw.rectangle((0, 0, 128, 63), fill=bg)
        draw.rectangle((6, 6, 121, 57), outline=ink, width=2)
        title, subtitle = IDENTITIES[index - 16]
        label(draw, 23, title, 19, ink)
        label(draw, 43, subtitle, 12, ink)
    else:
        draw.rectangle((0, 0, 128, 63), fill='#dfd1a9')
        draw.rectangle((8, 8, 119, 55), outline='#385951', width=2)
        label(draw, 23, ('OUVERT', 'BIENVENUE', 'ENTRÉE', 'SERVICE')[index % 4], 19, '#385951')
        label(draw, 42, 'BONJOUR AKWA', 10, '#385951')

    pixels = image.load()
    for _ in range(950):
        x, y = rng.randrange(128), rng.randrange(64)
        drift = rng.choice((-12, -6, 6, 10))
        pixels[x, y] = tuple(max(0, min(255, v + drift)) for v in pixels[x, y])
    return image


def build(path):
    atlas = Image.new('RGB', (1024, 512))
    for index in range(64):
        atlas.paste(tile(index), (index % 8 * 128, index // 8 * 64))
    atlas.save(path, quality=87, optimize=True, subsampling=0)


if __name__ == '__main__':
    build(Path(sys.argv[1]))
