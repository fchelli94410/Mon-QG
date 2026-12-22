"""Second lecteur des scans (feuille de route, action 14) : RapidOCR (modèles PP-OCR livrés dans le paquet, licence Apache 2.0),
gratuit, sans réseau : aucune image ne sort de la machine. Lancé par compta/preuves/lecture2.mjs avec les images à lire ;
écrit une ligne JSON par image : {"mots": [[texte, confiance, x0, y0, x1, y1], ...]} ou {"erreur": "<type>"}."""
import json
import logging
import sys

logging.disable(logging.CRITICAL)
from rapidocr import RapidOCR  # noqa: E402

moteur = RapidOCR()
for image in sys.argv[1:]:
    try:
        r = moteur(image)
        boites = [] if r.boxes is None else r.boxes
        mots = [[t, round(float(s), 3), *(round(float(f(p[k] for p in b))) for f, k in ((min, 0), (min, 1), (max, 0), (max, 1)))]
                for t, s, b in zip(r.txts or [], r.scores or [], boites)]
        ligne = {"mots": mots}
    except Exception as e:  # une image illisible n'arrête pas les autres
        ligne = {"erreur": type(e).__name__}
    sys.stdout.write(json.dumps(ligne, ensure_ascii=False) + "\n")
    sys.stdout.flush()
