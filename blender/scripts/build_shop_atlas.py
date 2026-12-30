"""Make the original retail notice atlas using Pillow (no external photos/logos)."""
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import random,math
root=Path(__file__).resolve().parents[2]
fontpath='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
reg='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
W,H=256,352
atlas=Image.new('RGB',(W*4,H*2)); r=random.Random(2026)
designs=[
 ('#E4D6B0','#23625B','MOBILE','MONEY','DÉPÔT • RETRAIT','circle'),
 ('#E5C66C','#284743','ICI','OUVERT','BIENVENUE','sun'),
 ('#E6D3AB','#974E32','PRODUITS','DU JOUR','DEMANDEZ NOS PRIX','leaf'),
 ('#D6C7A8','#3B5159','INFOS','BOUTIQUE','REOUVERTURE','clock'),
 ('#E1D2BB','#34535A','SERVICE','CLIENT','MERCI DE VOTRE VISITE','circle'),
 ('#C7D4C0','#244A42','PAIEMENT','MOBILE','ACCEPTÉ ICI','circle'),
 ('#E3C778','#9A5037','BONJOUR','AKWA','BONNE JOURNÉE','sun'),
 ('#DFD1B5','#58433C','PRIX','AFFICHÉS','RENSEIGNEZ-VOUS','leaf'),
]
def font(size,bold=True):return ImageFont.truetype(fontpath if bold else reg,size)
def fit(d,tx,y,text,size,ink):
    f=font(size)
    while d.textbbox((0,0),text,font=f)[2]>224:f=font(f.size-1)
    d.text((tx,y),text,anchor='mt',font=f,fill=ink)
for i,(paper,ink,a,b,c,icon) in enumerate(designs):
    im=Image.new('RGB',(W,H),paper);d=ImageDraw.Draw(im);d.rectangle((7,7,W-8,H-8),outline=ink,width=3)
    d.rectangle((15,15,W-16,38),fill=ink)
    d.text((128,27),'QUARTIER • AKWA',anchor='mm',font=font(12),fill=paper)
    fit(d,128,56,a,41,ink);fit(d,128,103,b,46,ink)
    if icon=='circle':
        d.rounded_rectangle((94,173,162,263),radius=13,outline=ink,width=7)
        d.rounded_rectangle((105,188,151,244),radius=4,fill=ink)
        d.ellipse((124,251,132,259),fill=ink)
        d.arc((72,166,184,277),start=205,end=330,fill=ink,width=3)
    elif icon=='clock':
        d.ellipse((85,178,171,264),outline=ink,width=5);d.line((128,221,128,192),fill=ink,width=5);d.line((128,221,151,232),fill=ink,width=5)
    elif icon=='sun':
        d.ellipse((105,197,151,243),fill=ink)
        for j in range(12):
            t=j*math.tau/12;d.line([(128+31*math.cos(t),220+31*math.sin(t)),(128+47*math.cos(t),220+47*math.sin(t))],fill=ink,width=5)
    else:
        d.ellipse((78,188,178,250),fill=ink);d.line((98,240,160,197),fill=paper,width=3)
    d.rectangle((15,288,W-16,333),fill=ink);fit(d,128,299,c,17,paper)
    # tiny paper flecks and fading, not distracting grunge
    pix=im.load()
    for _ in range(4200):
        x=r.randrange(W);y=r.randrange(H);v=r.choice([-13,-8,6,9,16]);pix[x,y]=tuple(max(0,min(255,q+v)) for q in pix[x,y])
    atlas.paste(im,((i%4)*W,(i//4)*H))
out=root/'blender/assets/hero_shop_atlas.png';out.parent.mkdir(exist_ok=True,parents=True);atlas.save(out,optimize=True)
print(out, out.stat().st_size)
