# Texte des scans du portable vers Mon QG (04/12/2026, demande de Franck).
# Lit l'index des documents du portable (C:\Users\fchelli\IndexDocs\index.db, rempli chaque nuit par indexer.py)
# et dépose le texte des fichiers NOUVEAUX ou MODIFIÉS dans OneDrive :
#   « 00 - Claude/Index documents/vers-qg/lot-AAAAMMJJ-HHMMSS-N.json »
# OneDrive l'envoie tout seul ; la synchro de Mon QG (api/_scans.js) recopie ce texte dans sa mémoire.
# Ne touche jamais aux documents : il lit l'index et écrit seulement ses propres lots.
# Rien n'est supprimé : les lots lus par Mon QG sont renommés « fait - lot-… » et restent (quelques Mo de texte).
#
# Usage (Python seul, rien à installer) :
#   python -I scans-vers-qg.py            dépose les lots
#   python -I scans-vers-qg.py --essai    dit seulement combien de textes partiraient
#   python -I scans-vers-qg.py --tout     renvoie tout (après une panne)
# À lancer après indexer.py, dans lancer-index.bat.
import hashlib
import json
import os
import re
import sqlite3
import sys
import time

ESSAI = '--essai' in sys.argv
TOUT = '--tout' in sys.argv
MAISON = os.path.expanduser('~')
INDEX = os.environ.get('INDEXDOCS_DB') or os.path.join(MAISON, 'IndexDocs', 'index.db')
ETAT = os.path.join(MAISON, 'IndexDocs', 'envoye-qg.json')
TEXTE_MAX = 4000  # base Supabase gratuite (500 Mo) : 4 000 caractères suffisent pour retrouver un scan
PAR_LOT = 300
OCTETS_MAX = 3 * 1024 * 1024
COPIE_ARCHIVE = re.compile(r'^archive-[0-9a-f]{64}\.[a-z0-9]{1,5}$', re.I)  # même motif que api/_archive_nom.js

COLS_CHEMIN = ('chemin', 'path', 'fullpath', 'full_path', 'fichier', 'file', 'filepath', 'file_path')
COLS_TEXTE = ('texte', 'text', 'contenu', 'content', 'ocr', 'body')


def racine_onedrive():
    for v in ('ONEDRIVE_ALTEDIS', 'OneDriveCommercial', 'OneDrive'):
        p = os.environ.get(v)
        if p and os.path.isdir(p) and 'ALTEDIS' in p.upper():
            return p
    p = os.path.join(MAISON, 'Onedrive_FC', 'OneDrive - ALTEDIS')
    if os.path.isdir(p):
        return p
    for nom in os.listdir(MAISON):
        if nom.upper().startswith('ONEDRIVE - ALTEDIS'):
            return os.path.join(MAISON, nom)
    return None


def trouver_source(con):
    """Requête (chemin, texte) qui ramène le plus de textes : texte dans la même table que le chemin,
    ou dans une autre table liée par l'id (ex. table plein-texte à côté de « docs »). Rien n'est écrit."""
    tables = []
    for (nom,) in con.execute("select name from sqlite_master where type in ('table','view') and name not like 'sqlite_%'"):
        try:
            cols = [r[1] for r in con.execute('pragma table_info("%s")' % nom.replace('"', ''))]
        except sqlite3.Error:
            continue
        bas = {c.lower(): c for c in cols}
        tables.append((nom, bas,
                       next((bas[c] for c in COLS_CHEMIN if c in bas), None),
                       next((bas[c] for c in COLS_TEXTE if c in bas), None)))
    essais = []
    for nom, bas, ch, tx in tables:
        if ch and tx:
            essais.append((nom, 'select "%s" as chemin, "%s" as texte from "%s"' % (ch, tx, nom)))
    for nb, bb, chb, _ in tables:
        if not chb:
            continue
        cle_b = bb.get('id', 'rowid')
        for nt, bt, _, txt in tables:
            if nt == nb or not txt:
                continue
            for lien in ('doc_id', 'docid', 'id_doc', 'document_id', 'fichier_id', 'file_id', 'id', 'rowid'):
                cle_t = bt.get(lien, 'rowid' if lien == 'rowid' else None)
                if cle_t:
                    essais.append(('%s + %s' % (nb, nt), 'select b."%s" as chemin, t."%s" as texte from "%s" b join "%s" t on t."%s" = b."%s"'
                                   % (chb, txt, nb, nt, cle_t, cle_b)))
    meilleur, n_max = None, 0
    for nom, sql in essais:
        try:
            n = con.execute('select count(*) from (%s) where length(trim(texte)) > 20' % sql).fetchone()[0]
        except sqlite3.Error:
            continue
        if n > n_max:
            meilleur, n_max = (nom, sql), n
    return meilleur


def signature(chemin_complet, texte):
    """Change quand le fichier change (date + taille), sinon quand le texte change."""
    try:
        s = os.stat(chemin_complet)
        return '%d-%d' % (int(s.st_mtime), s.st_size)
    except OSError:
        return hashlib.sha1(texte.encode('utf-8', 'ignore')).hexdigest()


def main():
    if not os.path.exists(INDEX):
        print('Index introuvable :', INDEX)
        return 1
    racine = racine_onedrive()
    if not racine:
        print('Dossier OneDrive - ALTEDIS introuvable')
        return 1
    sortie = os.path.join(racine, '00 - Claude', 'Index documents', 'vers-qg')
    con = sqlite3.connect('file:' + INDEX + '?mode=ro', uri=True)
    t = trouver_source(con)
    if not t:
        print('Table de l\'index non reconnue. Tables et colonnes :')
        for (nom,) in con.execute("select name from sqlite_master where type in ('table','view')"):
            print(' ', nom, [r[1] for r in con.execute('pragma table_info("%s")' % nom.replace('"', ''))])
        return 2
    table, requete = t
    try:
        etat = {} if TOUT else json.load(open(ETAT, encoding='utf-8'))
    except (OSError, ValueError):
        etat = {}
    rac = os.path.normcase(os.path.abspath(racine)) + os.sep
    a_envoyer = []
    for chemin, texte in con.execute(requete):
        if not chemin or not texte:
            continue
        complet = os.path.abspath(str(chemin))
        if not os.path.normcase(complet).startswith(rac):
            continue  # hors OneDrive : Mon QG ne connaît pas ce fichier
        rel = complet[len(rac):].replace('\\', '/')
        if rel.startswith('00 - Claude/Index documents/vers-qg/'):
            continue
        if COPIE_ARCHIVE.match(rel.rsplit('/', 1)[-1]):
            continue  # copie de sécurité (api/_archive_nom.js) : jamais un document
        texte = str(texte)
        if len(texte.replace(' ', '').replace('\n', '')) < 20:
            continue
        sig = signature(complet, texte)
        if etat.get(rel) == sig:
            continue
        a_envoyer.append((rel, texte[:TEXTE_MAX], sig))
    con.close()
    print(len(a_envoyer), 'texte(s) à envoyer à Mon QG (table %s)' % table)
    if ESSAI or not a_envoyer:
        return 0
    os.makedirs(sortie, exist_ok=True)
    horo = time.strftime('%Y%m%d-%H%M%S')
    n, lot, taille = 0, [], 0

    def deposer(lot, n):
        p = os.path.join(sortie, 'lot-%s-%03d.json' % (horo, n))
        tmp = p + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump({'version': 1, 'elements': [{'chemin': r, 'texte': x} for r, x, _ in lot]}, f, ensure_ascii=False)
        os.replace(tmp, p)  # le lot n'apparaît qu'une fois complet
        for r, _, s in lot:
            etat[r] = s
        json.dump(etat, open(ETAT, 'w', encoding='utf-8'))

    for el in a_envoyer:
        lot.append(el)
        taille += len(el[1].encode('utf-8')) + len(el[0]) + 40
        if len(lot) >= PAR_LOT or taille >= OCTETS_MAX:
            n += 1
            deposer(lot, n)
            lot, taille = [], 0
    if lot:
        n += 1
        deposer(lot, n)
    print(n, 'lot(s) déposé(s) dans', sortie)
    return 0


if __name__ == '__main__':
    sys.exit(main())
