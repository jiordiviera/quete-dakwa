#!/usr/bin/env python3
"""Copies légères des textures et modèles de la rue, pour les téléphones.

Travaille sur l'export (out/street-preview), jamais sur les originaux : écrit
assets-light/ et assets-light/index.json. Géométrie et animations inchangées ;
les images sont réduites, les modèles et le ciel
compressés en gzip (suffixe .gz, décompressés par la rue). Sans ce dossier, la rue charge les originaux.
"""
import gzip, io, json, struct, sys
from pathlib import Path
from PIL import Image

street = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / "out/street-preview")
src, dst = street / "assets", street / "assets-light"
QUALITE = 74

def reduire(octets, cote_max):
    """Renvoie (octets, type MIME) ; garde l'original s'il est déjà plus petit."""
    image = Image.open(io.BytesIO(octets))
    mime = Image.MIME[image.format]
    if max(image.size) > cote_max:
        k = cote_max / max(image.size)
        image = image.resize((max(1, round(image.width * k)), max(1, round(image.height * k))), Image.LANCZOS)
    sortie = io.BytesIO()
    alpha = image.mode in ("RGBA", "LA") or "transparency" in image.info
    if mime == "image/jpeg":
        image.convert("RGB").save(sortie, "JPEG", quality=QUALITE, optimize=True, progressive=True)
        nouveau = "image/jpeg"
    else:
        image.convert("RGBA" if alpha else "RGB").save(sortie, "WEBP", quality=QUALITE + 6 if alpha else QUALITE, method=4)
        nouveau = "image/webp"
    return (sortie.getvalue(), nouveau) if sortie.tell() < len(octets) else (octets, mime)

def glb(octets, cote_max):
    longueur = struct.unpack_from("<I", octets, 12)[0]
    doc = json.loads(octets[20:20 + longueur])
    binaire = octets[28 + longueur:]
    images = {i["bufferView"]: i for i in doc.get("images", []) if "bufferView" in i}
    # Toutes les plages du tampon 0 : vues directes, et flux meshopt compressés.
    plages = []
    for n, vue in enumerate(doc["bufferViews"]):
        if vue.get("buffer", 0) == 0:
            plages.append((vue, n))
        compresse = vue.get("extensions", {}).get("EXT_meshopt_compression")
        if compresse and compresse.get("buffer", 0) == 0:
            plages.append((compresse, None))
    tampon = bytearray()
    for cible, n in plages:
        debut = cible.get("byteOffset", 0)
        morceau = binaire[debut:debut + cible["byteLength"]]
        if n in images:
            morceau, images[n]["mimeType"] = reduire(morceau, cote_max)
        tampon += b"\0" * (-len(tampon) % 4)
        cible["byteOffset"], cible["byteLength"] = len(tampon), len(morceau)
        tampon += morceau
    tampon += b"\0" * (-len(tampon) % 4)
    doc["buffers"][0]["byteLength"] = len(tampon)
    texte = json.dumps(doc, separators=(",", ":")).encode()
    texte += b" " * (-len(texte) % 4)
    total = 28 + len(texte) + len(tampon)
    return b"".join([struct.pack("<4sII", b"glTF", 2, total), struct.pack("<I4s", len(texte), b"JSON"), texte,
                     struct.pack("<I4s", len(tampon), b"BIN\0"), bytes(tampon)])

faits, avant, apres = [], 0, 0

def ecrire(nom, octets, origine):
    global avant, apres
    (dst / nom).parent.mkdir(parents=True, exist_ok=True)
    faits.append(nom)
    avant += origine
    if nom.endswith((".glb", ".hdr")):
        nom, octets = nom + ".gz", gzip.compress(octets, 9, mtime=0)
    (dst / nom).write_bytes(octets)
    apres += len(octets)

parts = json.loads((src / "block-materials.parts.json").read_text())["parts"]
bloc = b"".join((src / p["file"]).read_bytes() for p in parts)
ecrire("block-materials.glb", glb(bloc, 768), len(bloc))

# Nom du modèle → côté maximal de ses textures.
for nom, cote in {"moto-125": 1024, "moto-125-loin": 512, "hero-three-compact": 768, "habitante": 512, "commercante": 512,
                  "benskineur": 512, "man-in-polo-shirt": 512, "man-with-backpack": 512, "woman-in-summer-dress": 512,
                  "taxi-mint": 512, "van-mint": 512}.items():
    fichier = src / f"{nom}.glb"
    if fichier.exists():
        ecrire(fichier.name, glb(fichier.read_bytes(), cote), fichier.stat().st_size)

# Géométrie seule et ciel : rien à réduire, seulement à compresser.
for nom in ("block-near.glb", "block-far.glb", "sky.hdr"):
    ecrire(nom, (src / nom).read_bytes(), (src / nom).stat().st_size)

for image in sorted(src.rglob("*.jpg")):
    octets = image.read_bytes()
    ecrire(image.relative_to(src).as_posix(), reduire(octets, 1024)[0], len(octets))

(dst / "index.json").write_text(json.dumps(faits))
print(f"Version légère : {len(faits)} fichiers, {avant / 1e6:.1f} Mo -> {apres / 1e6:.1f} Mo")
