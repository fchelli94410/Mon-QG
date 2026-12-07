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
  écrit, sauf --premier (tout premier fichier, Description vide voulue)."""
import json, sys, os, re, unicodedata
from copy import copy
from openpyxl import Workbook, load_workbook
from openpyxl.comments import Comment
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

RACINE = __file__.rsplit('/scripts/', 1)[0]
depart = json.load(open(f'{RACINE}/config/sites-depart.json', encoding='utf8'))['sites']
robot = {s['n']: s for s in json.load(open(f'{RACINE}/pc/sites-factures.json', encoding='utf8'))['sites']}
boites = json.load(open(f'{RACINE}/config/boites.json', encoding='utf8'))['boites']
TITRE_DESCRIPTION = 'Description'
TITRES_DESCRIPTION_LUS = (TITRE_DESCRIPTION, 'Description (Franck)')  # ancien titre accepté en lecture seulement
VERT = PatternFill('solid', fgColor='E2F0D9')
DATE = re.compile(r'^\d{4}-\d{2}-\d{2}')

def plein(v): return v is not None and str(v).strip() != ''
def sans_accents(v): return ''.join(c for c in unicodedata.normalize('NFD', str(v or '')) if unicodedata.category(c) != 'Mn').lower()
# même motif que DOUTE (api/_verite.js)
DOUTE = re.compile(r'suppos|a verifier|a confirmer|a revoir|probabl|sans doute|peut-etre|retouch|corrige|devenu|ecrit en http|\bhttps ici\b')
NATURES_MAIL = ('facture', 'reçu', 'relevé', 'avis d’échéance', 'avis de versement', 'alerte de connexion', 'document disponible')
TRANSFERT = re.compile(r'^\s*(tr|fw|fwd|transf[eé]r[eé]?)\s*:|transf[eé]r|en-t[eê]te .*recopi|mail d.origine', re.I)
PUB = re.compile(r'(^|\.)(mk|marketing|news|newsletter|promo|promotions?|offres?|mailing|campaigns?)\.', re.I)
MOTS_VIDES = {'the', 'les', 'des', 'and', 'par', 'pro', 'perso', 'mail', 'site', 'www', 'compte', 'energie', 'gestion', 'login', 'auth', 'app', 'espace', 'client'}
def masquer(v):
  """Même règle que masquerLibelle (api/_sites_preuves.js)."""
  v = re.sub(r'\b[a-z]{2}\d{2}(?:[ .-]?[a-z0-9]{1,4})*[ .-]*[…•*]+[ .-]*([a-z0-9]{4})\b', lambda m: '…' + m.group(1).upper(), str(v or ''), flags=re.I)
  def iban(m):
    c = re.sub(r'[\s.-]', '', m.group(0))
    return f"{m.group(1).upper()}•• •••• {c[-4:].upper()}" if 14 <= len(c) <= 34 and re.search(r'\d{6}', c) else m.group(0)
  v = re.sub(r'\b([a-z]{2})\d{2}(?:[ .-]?(?=[a-z]{0,3}\d)[a-z0-9]{1,4}){3,8}\b', iban, v, flags=re.I)
  return re.sub(r'[\d*](?:[ .\-]?[\d*]){10,}[ .\-]?\d', lambda m: '•••• ' + re.sub(r'\D', '', m.group(0))[-4:], v)
def source_ok(src):
  """Même règle que api/_verite.js (raisonSource) : relevé, pièce avec empreinte, lecture de site datée, mail reçu."""
  if not isinstance(src, dict): return False
  t = src.get('type')
  if t == 'releve': return plein(src.get('releve')) and plein(src.get('ligne'))
  if t == 'piece': return bool(re.fullmatch(r'[0-9a-fA-F]{64}', str(src.get('empreinte', ''))))
  if t == 'site': return plein(src.get('site')) and bool(DATE.match(str(src.get('lu_le', ''))))
  if t == 'mail': return plein(src.get('id')) and '@' in str(src.get('de', '')) and '@' in str(src.get('a', '')) and bool(DATE.match(str(src.get('recu_le', ''))))
  return False
def enregistrement_ok(e, valeur=None):
  """Valeur + source vérifiée + date + méthode, sans « aVerifier » ni doute dans la méthode ; la valeur doit être celle affichée."""
  if not isinstance(e, dict) or plein(e.get('aVerifier')) or not all(plein(e.get(k)) for k in ('valeur', 'source', 'date', 'methode')): return False
  if not source_ok(e['source']) or not DATE.match(str(e['date'])) or DOUTE.search(sans_accents(e['methode'])): return False
  return valeur is None or (plein(valeur) and str(e['valeur']) == str(valeur))
def expediteur_du_site(de, fiche):
  dom = sans_accents(str(de).split('@')[1] if '@' in str(de) else '')
  labels = [l for l in dom.split('.')[:-1] if l]
  hote = re.sub(r'^https?://', '', str(fiche.get('connexion') or '')).split('/')[0].lower()
  racines = [w for w in re.split(r'[^a-z0-9]+', sans_accents(fiche.get('site'))) + [(hote.split('.')[-2:] or [''])[0]] if len(w) >= 3 and w not in MOTS_VIDES]
  return any(r in l or (len(l) >= 4 and l in r) for l in labels for r in racines)
def mail_ok(e, fiche):
  """Même règle que controlerMail (api/_sites_preuves.js)."""
  if not enregistrement_ok(e) or e['source'].get('type') != 'mail': return False
  s = e['source']
  if s.get('transfert') or TRANSFERT.search(str(s.get('objet') or '')) or TRANSFERT.search(str(e.get('methode') or '')): return False
  if s.get('nature') not in NATURES_MAIL or PUB.search(str(s.get('de', '')).split('@')[-1]): return False
  if not expediteur_du_site(s.get('de', ''), fiche): return False
  return str(e['valeur']).strip().lower() == str(s.get('a', '')).strip().lower()
def texte_source(src):
  t = src.get('type')
  if t == 'site': return f"page {src['site']} lue le {src['lu_le']}"
  if t == 'mail': return f"mail de {src['de']} à {src['a']} reçu le {src['recu_le']} (id {src['id']})"
  if t == 'releve': return f"{src['releve']} : {src['ligne']}"
  return f"pièce {src.get('empreinte', '')[:12]}…"
def boite_lue(adresse):
  return any(b['adresse'].lower() == str(adresse).lower() and b.get('lecture') == 'tri' for b in boites)

def descriptions_existantes(chemin):
  """(Descriptions, orphelines) lues dans le fichier actuel de Franck : {n° : (valeur, cellule)} et la liste des Descriptions
  sans ligne (N° illisible ou ligne ajoutée) ; None si la lecture échoue (alors on n'écrit rien)."""
  try:
    f = load_workbook(chemin)
    ws = f['Sites']
    for ligne in ws.iter_rows(min_row=1, max_row=10):
      titres = [c.value for c in ligne]
      titre = next((x for x in TITRES_DESCRIPTION_LUS if x in titres), None)
      if 'N°' in titres and titre:
        i_n, i_d, r0 = titres.index('N°'), titres.index(titre), ligne[0].row
        out, orphelines = {}, []
        for l in ws.iter_rows(min_row=r0 + 1):
          n, cel = l[i_n].value, l[i_d]
          if isinstance(n, (int, float)) or (isinstance(n, str) and n.strip().isdigit()): out[int(n)] = (cel.value, cel)
          elif plein(cel.value): orphelines.append(f'ligne {cel.row} (N° « {n} ») : {str(cel.value)[:60]}')
        return out, orphelines
    return None
  except Exception:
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

SORTIE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else 'sites.xlsx'
EXISTANT = sys.argv[sys.argv.index('--existant') + 1] if '--existant' in sys.argv else SORTIE
DESC = {}
if not os.path.exists(EXISTANT):
  if '--premier' not in sys.argv:
    print(f'Aucun fichier actuel lu ({EXISTANT}) : rien n’est écrit (la colonne « {TITRE_DESCRIPTION} » sortirait vide). Donner --existant <fichier de Franck>, ou --premier pour le tout premier fichier.')
    sys.exit(1)
else:
  lu = descriptions_existantes(EXISTANT)
  if lu is None:
    print(f'Lecture impossible de la colonne « {TITRE_DESCRIPTION} » dans {EXISTANT} : rien n’est écrit (sa colonne ne doit jamais être perdue).')
    sys.exit(1)
  DESC, orphelines = lu
  connus = {s['n'] for s in depart}
  orphelines += [f'N° {n} (absent de la liste) : {str(v)[:60]}' for n, (v, _c) in sorted(DESC.items()) if n not in connus and plein(v)]
  if orphelines:
    print(f'Descriptions sans ligne correspondante dans {EXISTANT} : rien n’est écrit (elles seraient effacées).\n- ' + '\n- '.join(orphelines))
    sys.exit(1)

wb = Workbook()
ws = wb.active; ws.title = 'Sites'
TETE = ['N°', 'Site', 'Adresse de connexion', 'Identifiant', 'Mode de connexion', 'Module', 'Arrivée des factures',
        'Mail qui reçoit', 'Payeur (compte, carte, PayPal, IBAN)', 'Documents attendus', 'Fréquence', 'Prochain passage',
        'Page des factures (robot)', 'État au 06/12/2026', TITRE_DESCRIPTION]
# mêmes cases comptées que l'écran (CASES_COMPTEES de api/_sites_preuves.js) : la Description de Franck n'est jamais comptée
COMPTEES = {'Site': 'site', 'Adresse de connexion': 'connexion', 'Identifiant': 'identifiant', 'Mode de connexion': 'mode', 'Module': 'module',
            'Payeur (compte, carte, PayPal, IBAN)': 'paiement', 'Mail qui reçoit': 'mail'}
I_DESC = TETE.index(TITRE_DESCRIPTION)
ws.append(['Collecte compta 2026 - tableau des sites'])
ws.append(['vert = information vérifiée avec sa source'])
ws.append(TETE)
sures, total = 0, 0
for s in sorted(depart, key=lambda x: x['n']):
  n, f = s['n'], s['fiche']
  # _rec : ancien constat de l'adresse de réception, sans source : plus affiché (07/12), remplacé par « Mail qui reçoit » prouvé
  arr, _rec, payeur, etat = C.get(n, ('À relever', '—', 'À relever', ''))
  if f.get('paiement') and payeur == 'À relever': payeur = f['paiement']
  payeur = masquer(payeur)
  docs, freq = FAMILLE[famille(n)]
  if n in (41, 42, 43): docs, freq = 'Aucun (plan gratuit)', 'Aucune'
  r = robot.get(n, {})
  m = s.get('mail')
  if mail_ok(m, f): mail = m['valeur'] + ('' if boite_lue(m['valeur']) else ' (boîte non lue par l’outil)')
  else: mail = s.get('mail_vide') or 'aucun mail trouvé'
  ws.append([n, f['site'], f['connexion'], f['identifiant'], f['mode'], f['module'], arr, mail, payeur, docs, freq,
             '—' if freq == 'Aucune' else prochain(freq), r.get('documents') or '', etat, (DESC.get(n) or (None, None))[0]])
  ligne = ws[ws.max_row]
  # Description : valeur ET style de la cellule de Franck, recopiés tels quels
  ancienne = (DESC.get(n) or (None, None))[1]
  if ancienne is not None and ancienne.has_style:
    d = ligne[I_DESC]
    d.font, d.fill, d.border, d.alignment = copy(ancienne.font), copy(ancienne.fill), copy(ancienne.border), copy(ancienne.alignment)
    d.number_format, d.protection = ancienne.number_format, copy(ancienne.protection)
  # cases sûres : seulement une valeur avec sa source vérifiée et sa date, égale à la valeur affichée (mêmes règles que l'écran)
  sources = s.get('sources') or {}
  preuves = {titre: (m if mail_ok(m, f) else None) if cle == 'mail' else (sources.get(cle) if enregistrement_ok(sources.get(cle), ligne[TETE.index(titre)].value) else None) for titre, cle in COMPTEES.items()}
  for i, titre in enumerate(TETE):
    if titre not in COMPTEES: continue
    total += 1
    e = preuves.get(titre)
    if e:
      sures += 1
      ligne[i].fill = VERT
      ligne[i].comment = Comment(f"source : {texte_source(e['source'])} ; le {e['date']}", 'Mon QG')
ws['A2'] = f'vert = information vérifiée avec sa source — {sures} cases sûres sur {total} (sans la colonne {TITRE_DESCRIPTION})'

wd = wb.create_sheet('Documents')
wd.append(['N°', 'Site', 'Document', 'Période', 'Statut', 'Détail'])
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
