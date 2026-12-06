"""Tableau des sites de collecte (cahier COL14) en Excel : onglet Sites et onglet Documents.
Sources : config/sites-depart.json (fiche de chaque site), pc/sites-factures.json (adresses des pages),
et les constats de la collecte du 06/12/2026 écrits ci-dessous. AUCUN mot de passe : la liste n'en contient pas
et rien n'est lu dans le Word de Franck. Usage : python3 scripts/tableau-sites-excel.py <sortie.xlsx>"""
import json, sys, datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

RACINE = __file__.rsplit('/scripts/', 1)[0]
depart = json.load(open(f'{RACINE}/config/sites-depart.json', encoding='utf8'))['sites']
robot = {s['n']: s for s in json.load(open(f'{RACINE}/pc/sites-factures.json', encoding='utf8'))['sites']}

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

wb = Workbook()
ws = wb.active; ws.title = 'Sites'
TETE = ['N°', 'Site', 'Adresse de connexion', 'Identifiant', 'Mode de connexion', 'Module', 'Arrivée des factures',
        'Adresse de réception', 'Payeur (compte, carte, PayPal, IBAN)', 'Documents attendus', 'Fréquence', 'Prochain passage',
        'Page des factures (robot)', 'État au 06/12/2026', 'Description (Franck)']
ws.append(TETE)
for s in sorted(depart, key=lambda x: x['n']):
  n, f = s['n'], s['fiche']
  arr, rec, payeur, etat = C.get(n, ('À relever', '—', 'À relever', ''))
  if f.get('paiement') and payeur == 'À relever': payeur = f['paiement']
  docs, freq = FAMILLE[famille(n)]
  if n in (41, 42, 43): docs, freq = 'Aucun (plan gratuit)', 'Aucune'
  r = robot.get(n, {})
  ws.append([n, f['site'], f['connexion'], f['identifiant'], f['mode'], f['module'], arr, rec, payeur, docs, freq,
             '—' if freq == 'Aucune' else prochain(freq), r.get('documents') or '', etat, s.get('description', '')])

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

for feuille in (ws, wd):
  for c in feuille[1]:
    c.font = Font(bold=True, color='FFFFFF', name='Century Gothic'); c.fill = PatternFill('solid', fgColor='305496')
  for ligne in feuille.iter_rows(min_row=2):
    for c in ligne: c.font = Font(name='Century Gothic', size=10); c.alignment = Alignment(wrap_text=True, vertical='top')
  for i, col in enumerate(feuille.columns, 1):
    feuille.column_dimensions[get_column_letter(i)].width = min(45, max(8, max(len(str(c.value or '')) for c in col) * 0.9))
  feuille.freeze_panes = 'C2'; feuille.auto_filter.ref = feuille.dimensions
wb.save(sys.argv[1] if len(sys.argv) > 1 else 'sites.xlsx')
