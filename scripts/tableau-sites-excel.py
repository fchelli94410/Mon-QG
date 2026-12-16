"""Tableau des sites de collecte (cahier COL14) en Excel : onglet Sites et onglet Documents.
Sources : config/sites-depart.json (fiche de chaque site), pc/sites-factures.json (adresses des pages),
et les constats de la collecte du 06/12/2026 écrits ci-dessous. AUCUN mot de passe : la liste n'en contient pas
et rien n'est lu dans le Word de Franck. Usage : python3 scripts/tableau-sites-excel.py <sortie.xlsx> [--existant <fichier actuel>]
07/12/2026 (demandes de Franck) :
- colonne « Description » (sa colonne personnelle, titre exact « Description ») : jamais reprise de config, jamais colorée,
  jamais comptée ; recopiée telle quelle depuis le fichier actuel de Franck (par défaut la sortie si elle existe déjà), repérée
  par son titre et par le n° de la ligne (colonne « N° »). Si ce fichier existe mais ne se lit pas : rien n'est écrit.
- case sûre (valeur avec sa source vérifiée et sa date, règle V1) = vert clair #E2F0D9 et commentaire avec la source ;
  toute autre case reste blanche ; ligne de légende et compteur « X cases sûres sur Y » sous le titre.
- « Mail qui reçoit » : destinataire d'un mail réellement reçu (config/sites-depart.json, champ « mail »), jamais l'identifiant.
Relecture du 07/12 :
- mêmes règles que l'écran (api/_verite.js, api/_sites_preuves.js) : source « aVerifier » ou méthode qui doute = jamais verte ;
  mail transféré, publicité ou d'un autre service = jamais vert ; mêmes 7 colonnes comptées (CASES_COMPTEES) ;
- colonne Payeur masquée (IBAN, carte, RIB : 4 derniers chiffres), même règle que masquerLibelle ;
- Description : ancien titre « Description (Franck) » accepté en lecture ; valeur ET style recopiés ; une Description sans ligne
  correspondante (N° absent de la liste ou ligne ajoutée) = erreur, rien n'est écrit ; aucun fichier existant lu = rien n'est
  écrit, sauf --premier (tout premier fichier, Description vide voulue).
3e relecture du 07/12 :
- plus aucune copie des règles en Python : cases vertes, « Mail qui reçoit » et Payeur masqué viennent de scripts/preuves-sites.mjs,
  qui appelle les fonctions de l'écran (casesSures, controlerMail, controlerEnregistrement, masquerLibelle) ; s'il échoue, rien
  n'est écrit ;
- fichier de Franck : un N° en double, une colonne ou un onglet inconnu = erreur, rien n'est écrit ; Description : commentaire et
  lien recopiés avec la valeur et le style ; hauteur des lignes gardée (par N°).
4e relecture du 07/12 :
- les 6 champs de la fiche (site, adresse, identifiant, mode, module, payeur) et le mail sont ceux de l'écran (ps['valeurs'],
  payeur déjà masqué), plus la table C codée en dur ; --premier : Description = celle de la liste de départ, recopiée telle quelle ;
- fichier de Franck refusé (rien n'est écrit, avec le message) aussi pour : une case remplie hors des colonnes connues, un
  commentaire hors des cases Mon QG (vertes) et de sa Description, une ligne remplie sans N°, un onglet Documents modifié.
5e relecture du 07/12 : refusé aussi pour un commentaire « Mon QG » sur une case comptée non verte et pour une case « Arrivée des
factures » ou « État » changée à la main ; payeur vide = « À relever » (comme l'écran), jamais vert."""
import json, sys, os, subprocess
from copy import copy
from openpyxl import Workbook, load_workbook
from openpyxl.comments import Comment
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

RACINE = __file__.rsplit('/scripts/', 1)[0]
depart = json.load(open(f'{RACINE}/config/sites-depart.json', encoding='utf8'))['sites']
# D283 : un site du robot sans numéro (pas encore dans la liste de départ, ex. second compte Airbnb « pasPret ») n'a pas de ligne
# dans le tableau : ignoré ici (avant : KeyError 'n', tableau jamais écrit)
robot = {s['n']: s for s in json.load(open(f'{RACINE}/pc/sites-factures.json', encoding='utf8'))['sites'] if 'n' in s}
TITRE_DESCRIPTION = 'Description'
TITRE_ETAT = 'État au 06/12/2026'
NUMEROS = {x['n'] for x in depart}
TITRES_DESCRIPTION_LUS = (TITRE_DESCRIPTION, 'Description (Franck)')  # ancien titre accepté en lecture seulement
VERT = PatternFill('solid', fgColor='E2F0D9')

def plein(v): return v is not None and str(v).strip() != ''

def preuves(payeurs):
  """Cases sûres, mail prouvé et payeurs masqués calculés par les fonctions de l'écran (scripts/preuves-sites.mjs)."""
  r = subprocess.run(['node', f'{RACINE}/scripts/preuves-sites.mjs'], input=json.dumps({'payeurs': payeurs}, ensure_ascii=False),
                     capture_output=True, text=True, encoding='utf8', timeout=120)
  if r.returncode != 0: raise RuntimeError(r.stderr.strip()[-500:] or 'scripts/preuves-sites.mjs a échoué')
  return json.loads(r.stdout)

class FichierRefuse(Exception):
  pass

def descriptions_existantes(chemin):
  """(Descriptions, orphelines) lues dans le fichier actuel de Franck : {n° : (valeur, cellule, hauteur de ligne)} et la liste
  des Descriptions sans ligne (N° illisible ou ligne ajoutée) ; None si la lecture échoue (alors on n'écrit rien).
  FichierRefuse : N° en double, colonne ou onglet inconnu (rien n'est écrit : on ne sait pas ce que Franck y a mis)."""
  try:
    f = load_workbook(chemin)
  except Exception:
    return None
  inconnus = [n for n in f.sheetnames if n not in ONGLETS]
  if inconnus: raise FichierRefuse(f'onglet inconnu : {", ".join(inconnus)}')
  if 'Sites' not in f.sheetnames: return None
  ws = f['Sites']
  if 'Documents' in f.sheetnames:
    vu = [[('' if c is None else c) for c in l] for l in f['Documents'].iter_rows(values_only=True) if any(plein(c) for c in l)]
    attendu = [list(TETE_DOCUMENTS)] + [list(t) for t in TROUS]
    if [l[:len(TETE_DOCUMENTS)] for l in vu] != attendu or any(plein(c) for l in vu for c in l[len(TETE_DOCUMENTS):]):
      raise FichierRefuse('onglet Documents modifié (il ne garde que la liste des trous de Mon QG ; une note de Franck y serait perdue)')
  for ligne in ws.iter_rows(min_row=1, max_row=10):
    titres = [c.value for c in ligne]
    titre = next((x for x in TITRES_DESCRIPTION_LUS if x in titres), None)
    if 'N°' in titres and titre:
      autres = [str(t) for t in titres if plein(t) and t not in TITRES_CONNUS]
      if autres: raise FichierRefuse(f'colonne inconnue : {", ".join(autres)}')
      i_n, i_d, r0 = titres.index('N°'), titres.index(titre), ligne[0].row
      dernier = max(i for i, t in enumerate(titres) if plein(t))
      verts = {i for i, t in enumerate(titres) if t in COMPTEES}
      hors, comms = [], []
      for l in ws.iter_rows():
        for c in l:
          i = c.column - 1
          if plein(c.value) and (i > dernier or (c.row < r0 and not (c.row <= 2 and i == 0))): hors.append(c.coordinate)
          if c.comment is not None and not (c.row > r0 and (i == i_d or (i in verts and c.comment.author == 'Mon QG'))): comms.append(c.coordinate)
          # 5e relecture : commentaire « Mon QG » sur une case comptée qui n'est pas verte = posé ou déplacé à la main
          if c.comment is not None and c.row > r0 and i in verts and c.comment.author == 'Mon QG' and not str(c.fill.fgColor.rgb or '').endswith('E2F0D9'): comms.append(c.coordinate)
      if hors: raise FichierRefuse(f'case remplie hors des colonnes connues : {", ".join(hors[:10])}')
      if comms: raise FichierRefuse(f'commentaire hors des cases de Mon QG et de la Description : {", ".join(comms[:10])}')
      out, orphelines, doublons, sans_n, modifiees = {}, [], [], [], []
      for l in ws.iter_rows(min_row=r0 + 1):
        n, cel = l[i_n].value, l[i_d]
        if isinstance(n, (int, float)) or (isinstance(n, str) and n.strip().isdigit()):
          if int(n) in out: doublons.append(str(int(n)))
          out[int(n)] = (cel.value, cel, ws.row_dimensions[cel.row].height)
          # 5e relecture : « Arrivée des factures » et « État » viennent de Mon QG (table C) : une case changée par Franck serait écrasée
          arr, _r, _p, etat = C.get(int(n), ('À relever', '—', 'À relever', ''))
          for titre_c, attendu in ((('Arrivée des factures', arr), (TITRE_ETAT, etat)) if int(n) in NUMEROS else ()):
            if titre_c in titres and str(l[titres.index(titre_c)].value or '') != str(attendu or ''): modifiees.append(f'{l[titres.index(titre_c)].coordinate} ({titre_c})')
        elif plein(cel.value): orphelines.append(f'ligne {cel.row} (N° « {n} ») : {str(cel.value)[:60]}')
        elif any(plein(c.value) for c in l): sans_n.append(str(cel.row))
      if doublons: raise FichierRefuse(f'N° en double : {", ".join(doublons)}')
      if sans_n: raise FichierRefuse(f'ligne remplie sans N° : ligne {", ".join(sans_n[:10])}')
      if modifiees: raise FichierRefuse(f'case de Mon QG modifiée à la main (elle serait écrasée ; à écrire dans la Description) : {", ".join(modifiees[:10])}')
      return out, orphelines
  return None

# Documents attendus et fréquence, par famille (étude des 51 sites, 06/12/2026)
FAMILLE = {
  'energie': ('Facture mensuelle ; avis de prélèvement ; échéancier ; régularisation annuelle ; avoirs', 'Mensuel'),
  'plateforme': ('Facture de commission ; relevé des versements ; récapitulatif annuel des revenus ; taxe de séjour', 'Mensuel'),
  'gestion': ('Relevé de gestion ; honoraires ; appels de fonds ; décompte annuel des charges ; PV d\'AG', 'Mensuel / trimestriel'),
  'banque': ('Relevé mensuel ; relevé au 31/12 ; récapitulatif annuel des frais ; attestation d\'intérêts des prêts ; IFU', 'Mensuel'),
  'paiement': ('Export de l\'activité janvier à décembre ; relevé annuel ; rapport fiscal', 'Mensuel + annuel (15/01)'),
  'admin': ('Échéancier ; appels et attestations de paiement ; avis d\'imposition ; attestation fiscale', 'Selon échéances'),
  'assurance': ('Avis d\'échéance ; attestation annuelle ; relevé annuel du contrat ; attestation fiscale PER / Madelin', 'Mensuel + annuel'),
  'abonnement': ('Facture mensuelle au nom de FCI ; reçu de paiement ; changement de plan ou de prix', 'Mensuel'),
  'transport': ('Reçu de chaque course ou achat ; récapitulatif mensuel ; attestation annuelle', 'À chaque achat'),
}
def famille(n):
  if n <= 8: return 'energie'
  if n <= 11: return 'plateforme'
  if n <= 14: return 'gestion'
  if n <= 23: return 'banque'
  if n <= 25: return 'paiement'
  if n <= 31: return 'admin'
  if n <= 33: return 'assurance'
  if n <= 45 or n == 47: return 'abonnement'
  return 'transport'

# Constats site par site (06/12/2026) : arrivée des factures, adresse de réception, payeur, état
C = {
  1: ('Site (robot OHM)', 'fc@saintam.fr', 'Bunq Arles (prélèvement)', 'Factures récupérées'),
  2: ('Site (robot OHM)', 'fchelli@altedis.com', 'Bunq Courbevoie (prélèvement) ; Saint-Maurice : à relever', 'Factures récupérées ; 206,76 € impayés Courbevoie'),
  5: ('Site', 'fchelli@altedis.com', 'À relever', 'Facture de novembre à reprendre ; mot de passe absent du Word'),
  6: ('Site', 'fchelli@altedis.com', 'Bunq, prélèvement automatique, IBAN …2974 (lu sur le site le 06/12)', 'Factures récupérées ; robot connecté (session gardée)'),
  7: ('Site + mail', 'chellifranck@sfr.fr', 'Prélèvement SEPA, IBAN FR76 2763 …4242 (lu sur le site le 06/12)', 'Robot connecté ; factures mars à août à reprendre'),
  8: ('Site', 'fchelli@altedis.com', 'À relever', 'Factures sept. à nov. à reprendre ; connexion refusée par Free au robot'),
  9: ('Site (extranet propriétaire)', 'fchelli@altedis.com', 'Retenue sur les versements', 'Commissions fév., mai, sept. rangées ; identifiants corrigés le 06/12, à retester'),
  10: ('Site', 'fchelli@altedis.com', 'Retenue sur les versements', 'Rapports jan., fév., avril rangés ; code SMS à chaque connexion'),
  11: ('Site', 'fchelli@altedis.com', 'Retenue sur les versements', 'Paiements 2026 rangés ; robot connecté (session gardée)'),
  12: ('Site', 'fchelli@altedis.com', 'Retenue sur les loyers', 'Relevé de novembre manquant'),
  13: ('Site', 'Identifiant syndic', 'À relever', 'Robot connecté seul ; pages documents et profil trouvées'),
  15: ('Site (relevés)', '—', 'Compte lui-même', 'Lecture seule ; connexion par Franck (clavier virtuel)'),
  16: ('Site (relevés)', '—', 'Compte lui-même', 'Lecture seule ; connexion par Franck'),
  17: ('Site (relevés)', '—', 'Compte lui-même', 'Lecture seule ; connexion par Franck'),
  18: ('Site (relevés)', '—', 'Compte lui-même', 'Lecture seule ; connexion par Franck'),
  19: ('Site (relevés)', '—', 'Compte lui-même', 'Lecture seule ; connexion par Franck'),
  20: ('Site (relevés)', '—', 'Compte lui-même', 'Lecture seule ; connexion par Franck'),
  21: ('Export depuis l\'appli', '—', 'Compte lui-même', 'Export du 26/10 au 30/11 à faire'),
  22: ('Appli', '—', 'Compte lui-même', 'Validation dans l\'appli'),
  23: ('Appli', '—', 'Compte lui-même', 'Code dans l\'appli'),
  24: ('Mail + export', 'fchelli@altedis.com', 'Alimenté par virement Crédit Agricole perso ou SG', 'La Poste, Apple, OpenAI, OVH à justifier'),
  25: ('Export', '—', 'Compte lui-même', 'Double authentification : Franck'),
  26: ('Site', '—', 'À relever', 'Mot de passe absent du Word'),
  27: ('Site (jamais par le robot)', '—', 'À relever', 'Franck seul'),
  28: ('Site (jamais par le robot)', '—', 'À relever', 'Franck seul'),
  29: ('Site', '—', 'Sans objet (allocation reçue)', 'Mot de passe absent du Word'),
  30: ('Site', '—', 'À relever', 'Mot de passe absent du Word'),
  31: ('Mail', 'fchelli@altedis.com', 'À relever', 'Pas d\'espace client connu'),
  32: ('Site', '—', 'Crédit Agricole FCI (prélèvement)', '11 prélèvements sans papier'),
  33: ('Site', '—', 'Crédit Agricole FCI (prélèvement)', 'Prélèvements 284,36 € et 123,35 € sans papier ; code SMS'),
  34: ('Site', '—', 'PayPal (perso) — à passer sur FCI', 'Novembre à vérifier ; code à la connexion'),
  35: ('Mail', 'fchelli@altedis.com', 'À relever', 'Factures par mail'),
  36: ('Mail', 'fchelli@altedis.com', 'À relever', 'Reçus en pièce jointe'),
  37: ('Mail', 'fchelli@altedis.com', 'PayPal (perso) — à passer sur FCI', 'Reçus 09, 10, 11 rangés'),
  38: ('Site', 'fchelli@altedis.com', 'À relever', 'Code Microsoft : Franck ; 3 factures 01/26'),
  39: ('Site', '—', 'PayPal (perso) — à passer sur FCI', '13 factures, pas septembre'),
  40: ('Site', 'cf@fci-consulting.fr', 'PayPal', 'Le robot se connecte depuis le 06/12 au soir ; page des factures à trouver'),
  41: ('Aucune (gratuit)', '—', 'Sans objet', 'Rien à ranger'),
  42: ('Aucune (gratuit)', '—', 'Sans objet', 'Rien à ranger'),
  43: ('Aucune (gratuit)', '—', 'Sans objet', 'Rien à ranger'),
  44: ('Site (mails de facturation éteints)', 'chellifranck@gmail.com', 'Stripe Link (carte à identifier)', 'Oct. et nov. rangés ; prochain 26/12'),
  45: ('Mail', 'fchelli@altedis.com', 'À relever (perso et Business)', 'Organisation 2027 à décider'),
  46: ('Mail', 'fchelli@altedis.com', 'À relever', '12 justificatifs ; jan., juil., août, oct. à vérifier'),
  47: ('Site', '—', 'BRED (prélèvement le 4, 40 €/mois)', 'Juin, oct., nov. absents du site : à demander'),
  48: ('Mail', 'cf@fci-consulting.fr', 'SG (perso) ; Crédit Agricole FCI (pro)', 'Boîte cf@ pas encore lue'),
  50: ('Mail', 'cf@fci-consulting.fr', 'À relever', 'Boîte cf@ pas encore lue'),
}

def prochain(freq):
  if freq.startswith('Mensuel'): return '05/01/2027'
  if freq.startswith('À chaque'): return '05/01/2027'
  return '15/01/2027'

TETE = ['N°', 'Site', 'Adresse de connexion', 'Identifiant', 'Mode de connexion', 'Module', 'Arrivée des factures',
        'Mail qui reçoit', 'Payeur (compte, carte, PayPal, IBAN)', 'Documents attendus', 'Fréquence', 'Prochain passage',
        'Page des factures (robot)', TITRE_ETAT, TITRE_DESCRIPTION]
ONGLETS = ('Sites', 'Documents')
# mêmes cases comptées que l'écran (CASES_COMPTEES de api/_sites_preuves.js) : la Description de Franck n'est jamais comptée
COMPTEES = {'Site': 'site', 'Adresse de connexion': 'connexion', 'Identifiant': 'identifiant', 'Mode de connexion': 'mode', 'Module': 'module',
            'Payeur (compte, carte, PayPal, IBAN)': 'paiement', 'Mail qui reçoit': 'mail'}
TITRES_CONNUS = set(TETE) | set(TITRES_DESCRIPTION_LUS) | {'Adresse de réception'}  # ancien titre de colonne (avant le 07/12)

TROUS = [
  (33, 'AG2R', 'Avis d\'échéance (284,36 € et 123,35 €)', 'Janvier à novembre 2026', 'Manque', 'Débits sur Crédit Agricole FCI sans papier'),
  (33, 'AG2R', 'Relevé annuel et attestation fiscale', '2026', 'Manque', ''),
  (32, 'AXA', 'Avis d\'échéance (46,14 à 69,42 €)', '11 prélèvements 2026', 'Manque', 'Débits sur Crédit Agricole FCI'),
  (7, 'RED by SFR', 'Factures', 'Mars à août 2026', 'Manque', 'Mars 40,90 ; avril 38,17 ; mai 38,17 ; juin 103,59 ; août 1,89 €'),
  (8, 'Free', 'Factures', 'Septembre à novembre 2026', 'Manque', '19,99 ; 15,99 ; 22,23 ; 33,93 ; 62,20 €'),
  (5, 'Saur', 'Facture', 'Novembre 2026', 'Manque', 'Mail envoyé'),
  (12, 'Cleerz', 'Relevé de gestion', 'Novembre 2026', 'Manque', ''),
  (21, 'bunq', 'Export', '26/10 au 30/11/2026', 'Manque', ''),
  (24, 'PayPal', 'Justificatifs La Poste, Apple, OpenAI, OVH', '2026', 'À justifier', 'Factures à prendre sur chaque site'),
  (34, 'OpenAI', 'Facture', 'Novembre 2026', 'À vérifier', ''),
  (46, 'Navigo', 'Justificatifs', 'Janvier, juillet, août, octobre 2026', 'À vérifier', 'Probablement aucun achat'),
  (47, 'Canal+', 'Notes de facturation', 'Juin, octobre, novembre 2026', 'Manque', 'Absentes du site : à demander à Canal+'),
  (40, 'Hostinger', 'Factures', '2023 à 2026', 'Manque', 'Compte propriétaire à retrouver'),
  (44, 'Notion', 'Factures', 'Octobre et novembre 2026', 'Reçu', 'Rangées FCI\\FRAIS 2026'),
  (9, 'Booking', 'Commissions', 'Février, mai, septembre 2026', 'Reçu', '56,45 ; 313,73 ; 490,01 €'),
  (10, 'Airbnb', 'Rapports de gains', 'Janvier, février, avril 2026', 'Reçu', ''),
  (37, 'GitHub', 'Reçus', 'Septembre à novembre 2026', 'Reçu', ''),
  (39, 'OVH', 'Factures', '2026 sauf septembre', 'Reçu', '13 factures'),
  (0, 'Loyer du bureau', 'Bail ou quittances (799 €)', '6 virements 2026', 'Manque', 'Pas de site : à demander au bailleur'),
  (0, 'Capex', 'Facture 2 409,60 €', '10/08/2026', 'Manque', 'Pas de site'),
]
TETE_DOCUMENTS = ['N°', 'Site', 'Document', 'Période', 'Statut', 'Détail']

SORTIE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else 'sites.xlsx'
EXISTANT = sys.argv[sys.argv.index('--existant') + 1] if '--existant' in sys.argv else SORTIE
DESC = {}
PREMIER = False
if not os.path.exists(EXISTANT):
  PREMIER = True
  if '--premier' not in sys.argv:
    print(f'Aucun fichier actuel lu ({EXISTANT}) : rien n’est écrit (la colonne « {TITRE_DESCRIPTION} » sortirait vide). Donner --existant <fichier de Franck>, ou --premier pour le tout premier fichier.')
    sys.exit(1)
else:
  try:
    lu = descriptions_existantes(EXISTANT)
  except FichierRefuse as e:
    print(f'Fichier de Franck {EXISTANT} : {e} : rien n’est écrit.')
    sys.exit(1)
  if lu is None:
    print(f'Lecture impossible de la colonne « {TITRE_DESCRIPTION} » dans {EXISTANT} : rien n’est écrit (sa colonne ne doit jamais être perdue).')
    sys.exit(1)
  DESC, orphelines = lu
  connus = {s['n'] for s in depart}
  orphelines += [f'N° {n} (absent de la liste) : {str(v)[:60]}' for n, (v, _c, _h) in sorted(DESC.items()) if n not in connus and plein(v)]
  if orphelines:
    print(f'Descriptions sans ligne correspondante dans {EXISTANT} : rien n’est écrit (elles seraient effacées).\n- ' + '\n- '.join(orphelines))
    sys.exit(1)

wb = Workbook()
ws = wb.active; ws.title = 'Sites'
I_DESC = TETE.index(TITRE_DESCRIPTION)
ws.append(['Collecte compta 2026 - tableau des sites'])
ws.append(['vert = information vérifiée avec sa source'])
ws.append(TETE)
try:
  P = preuves({})
except Exception as e:
  print(f'Preuves des sites illisibles (scripts/preuves-sites.mjs) : rien n’est écrit.\n{e}')
  sys.exit(1)
sures, total = 0, 0
for s in sorted(depart, key=lambda x: x['n']):
  n, f = s['n'], s['fiche']
  # _rec : ancien constat de l'adresse de réception, sans source : plus affiché (07/12), remplacé par « Mail qui reçoit » prouvé
  arr, _rec, _p, etat = C.get(n, ('À relever', '—', 'À relever', ''))
  ps = P['sites'][str(n)]
  v = ps['valeurs']  # mêmes valeurs que l'écran (paiement déjà masqué)
  docs, freq = FAMILLE[famille(n)]
  if n in (41, 42, 43): docs, freq = 'Aucun (plan gratuit)', 'Aucune'
  r = robot.get(n, {})
  mail = ps['mail'] + ('' if ps['boite'] else ' (boîte non lue par l’outil)') if ps['mail'] else ps['mailVide']  # boite : lue ou non (booléen)
  desc = (s.get('description') or None) if PREMIER else (DESC.get(n) or (None,))[0]  # --premier : celle de la liste de départ
  ws.append([n, v['site'], v['connexion'], v['identifiant'], v['mode'], v['module'], arr, mail, v['paiement'] or 'À relever', docs, freq,
             '—' if freq == 'Aucune' else prochain(freq), r.get('documents') or '', etat, desc])
  ligne = ws[ws.max_row]
  # Description : valeur ET style de la cellule de Franck, recopiés tels quels
  _v, ancienne, hauteur = DESC.get(n) or (None, None, None)
  if ancienne is not None:
    d = ligne[I_DESC]
    if ancienne.has_style:
      d.font, d.fill, d.border, d.alignment = copy(ancienne.font), copy(ancienne.fill), copy(ancienne.border), copy(ancienne.alignment)
      d.number_format, d.protection = ancienne.number_format, copy(ancienne.protection)
    if ancienne.comment is not None: d.comment = Comment(ancienne.comment.text, ancienne.comment.author or 'Franck')
    if ancienne.hyperlink is not None: d.hyperlink = copy(ancienne.hyperlink)
  if hauteur is not None: ws.row_dimensions[ligne[0].row].height = hauteur
  # cases sûres : celles de l'écran (casesSures), et seulement si la case affichée est la valeur prouvée
  for i, titre in enumerate(TETE):
    if titre not in COMPTEES: continue
    total += 1
    cle = COMPTEES[titre]
    e = ps['surete'][cle]
    if e['sure'] and (cle == 'mail' or str(ligne[i].value or '') == ps['valeurs'][cle]):
      sures += 1
      ligne[i].fill = VERT
      ligne[i].comment = Comment(f"source : {e['source']} ; le {e['date']}", 'Mon QG')
ws['A2'] = f'vert = information vérifiée avec sa source — {sures} cases sûres sur {total} (sans la colonne {TITRE_DESCRIPTION})'

wd = wb.create_sheet('Documents')
wd.append(TETE_DOCUMENTS)
for t in TROUS: wd.append(list(t))

for feuille, tete in ((ws, 3), (wd, 1)):
  for c in feuille[tete]:
    c.font = Font(bold=True, color='FFFFFF', name='Century Gothic'); c.fill = PatternFill('solid', fgColor='305496')
  for ligne in feuille.iter_rows(min_row=tete + 1):
    for c in ligne:
      if feuille is ws and c.column == I_DESC + 1 and c.row > tete: continue  # Description : style de Franck gardé
      c.font = Font(name='Century Gothic', size=10); c.alignment = Alignment(wrap_text=True, vertical='top')
  for i, col in enumerate(feuille.columns, 1):
    feuille.column_dimensions[get_column_letter(i)].width = min(45, max(8, max(len(str(c.value or '')) for c in col if c.row >= tete) * 0.9))
  feuille.freeze_panes = f'C{tete + 1}'; feuille.auto_filter.ref = f'A{tete}:{get_column_letter(feuille.max_column)}{feuille.max_row}'
ws['A1'].font = Font(bold=True, size=14, name='Century Gothic'); ws['A2'].font = Font(italic=True, name='Century Gothic', size=10)
wb.save(SORTIE)
