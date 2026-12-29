// Lot A77cg (étape 77, g4, 24/12/2026) : causes des lignes « à prouver », liste fermée et commune (config/causes.json).
// Chaque raison des gérants et de la conciergerie a son code ici, texte exact ; un texte non prévu = cause-inconnue, qui bloque.
// Une raison est codée avant d'être jointe aux autres : un texte assemblé n'est jamais recoupé. Fonctions pures.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
/** @type {Record<string, { sens: string, bloque: boolean }>} */
const LISTE = req('../../config/causes.json').codes;
export const CONFIG_CAUSES = LISTE;
export const CODES = new Set(Object.keys(LISTE));
export const DOCUMENT_INCONNU = 'document de la ligne inconnu : pièce à retrouver';
/** facture payée dont le détail n'est pas lu */
export const DETAIL_NON_LU = 'paiement trouvé, détail de la facture non lu';

/** @type {Record<string, string[]>} */
const TEXTES = {
  'paiement-non-trouve': ['compte rendu du gérant, virement à rapprocher de la banque', 'acompte du propriétaire sans son débit de banque unique au compte du gérant', 'facture de la conciergerie, paiement à prouver',
    'paiement non trouvé ou non unique en banque : dette fournisseur (401) à établir',
    // lot conciergerie-annuelle-1 : la conciergerie se paie sur les loyers qu'elle encaisse
    'honoraires retenus sur les loyers : compensation non prouvée', 'loyers encaissés par la conciergerie et net reversé à l\'exploitant : à prouver'],
  'montant-incertain': ['sens non lu', 'montant illisible ou nul', 'ligne non contrôlée par un solde imprimé', 'taxe payée par le propriétaire : débits et crédits du mois, ou années, différents', 'total absent, illisible, nul ou négatif',
    'montant de la pièce absent ou non vérifié', 'pièce dans une autre devise', 'devise non lue', 'montant de la dette différent de celui de la pièce', 'total imprimé absent ou en double', 'taux de TVA inconnu ou total de ligne qui n\'en suit pas',
    'somme des lignes différente du total de la facture', 'récapitulatif de la facture qui ne tombe pas juste', 'total imprimé différent du total rangé'],
  'nature-non-lue': ['section inconnue', 'nature du loyer non lue : aucun détail, ou somme des détails différente du total', 'nature d\'un détail non lue : dépôt de garantie, indemnité ou frais refacturés possibles',
    'détail d\'un total écrit en partie, nature non lue : dépôt de garantie, indemnité ou frais refacturés possibles', 'recette de nature non lue', 'plusieurs encaissements pour une même liste « pour mémoire » : nature non lue ligne par ligne',
    'TVA sans honoraires écrits juste avant', 'nature à lire sur la facture', 'ligne de compte de libellé inconnu : à lire, jamais écrite', 'ligne à montant non reconnue sur la facture',
    'achat ou ligne hors de la liste des services de la conciergerie, ou débours isolé : nature et compte à juger', 'nature de la pièce hors liste : usage à trancher', 'type de pièce hors liste pour cette nature', 'avis d\'impôt : taxe foncière non écrite',
    'avis d\'impôt : autre impôt que la taxe foncière', 'prestation ou appareil, pas une fourniture consommable', 'facture d\'énergie ou d\'eau : échéance, impayé, matériel, travaux, combustible ou entretien possible', 'fourniture consommable à confirmer, ni prestation ni appareil'],
  'compte-a-confirmer': ['bien sans compte de loyer unique', 'compte jugé sur la pièce autre que les honoraires'],
  'charge-ou-immobilisation': ['travaux : charge ou immobilisation, part courante possible', 'meuble ou équipement loué : charge ou immobilisation à trancher', 'dépense au-dessus du plafond : immobilisation possible',
    'achat repris de la liasse : agencement ou mobilier, charge ou immobilisation à confirmer', 'charge jugée sur la facture reliée : charge ou immobilisation à confirmer'],
  'detail-a-sortir': ['refacturation au locataire égale à une charge écrite : motif à lire sur le décompte du locataire', 'provisions et charges refacturées comprises', 'fonds de travaux, solde antérieur, régularisation et part d\'un autre lot à sortir',
    'contenu de la facture non lu : avoir, caution, ménage, fournitures, travaux, achats à immobiliser et sommes avancées ou reversées à sortir', 'ménage, fournitures, travaux, achats à immobiliser et sommes avancées ou reversées à sortir',
    'facture de conciergerie avec avoir, caution, travaux ou achat à immobiliser', 'plusieurs lots possibles sur l\'avis, majoration ou pénalité à sortir', 'consommation d\'une autre année, solde antérieur et options à sortir', 'fonds de travaux, gros travaux, solde antérieur et part d\'un autre lot à sortir'],
  'periode-a-prouver': ['période illisible ou hors de l\'exercice', 'mois du loyer différent du mois du compte rendu, ou non lu', 'régularisation de charges ou taxe comprise : année non lue', 'loyer d\'un autre mois, ou mois non lu',
    'charge d\'une autre année, ou année non lue', 'mois facturé illisible ou hors de l\'exercice', 'date de la facture illisible ou avant le mois facturé', 'facture non parvenue à la clôture (408) : hors de ce lot',
    'période de la pièce hors du mois lu dans le nom du fichier', 'date de la pièce différente de celle de la facture', 'mois lu dans le nom du fichier', 'pièce d\'un autre exercice ou sans date : charge ou dette à trancher',
    'période de la pièce hors de l\'exercice', 'période de la pièce illisible', 'période à répartir', 'période non lue : charge d\'un autre exercice possible', 'plusieurs mois imprimés sur la facture', 'mois imprimé différent du mois du fichier',
    'aucun mois imprimé, facture émise loin de la fin du mois nommé', 'autre mois ou autre année nommés sur la facture',
    'année facturée illisible ou hors de l\'exercice', 'année imprimée sur la facture : prestations du détail non datées'],
  'double-possible': ['fait absent ou en double dans le jeu', 'charge du même montant en banque ou en fin d\'année : double compte non exclu', 'appels peut-être payés aussi en banque', 'plusieurs factures ou document en double pour ce mois : à trancher', 'plusieurs factures pour l\'année : à trancher',
    'commissions des plateformes peut-être comprises dans la facture : double compte possible avec les commissions déjà au 622',
    'pièce reliée à une ligne de banque : charge déjà écrite ailleurs', 'pièce ou paiement de la conciergerie du même montant ailleurs : double compte non exclu', 'plusieurs pièces notées pour le document : à trancher', 'même identifiant de pièce en double'],
  'remboursement-possible': ['loyer rendu ou annulé : mois d\'origine non lu', 'charge rendue ou remboursée : origine non lue', 'paiement peut-être rendu : crédit du même montant dans les jours qui suivent',
    'somme reçue de la conciergerie : avoir ou remboursement possible', 'avoir ou remboursement après la clôture non vérifié'],
  'bien-non-lu': ['bien de la facture différent de celui de la conciergerie', 'bien de la pièce différent de celui de la facture', 'bien non noté sur la pièce', 'bien inconnu de la configuration', 'bien de la pièce différent du dossier où elle est rangée',
    'bien non imprimé sur la facture : prouvé par le total perçu, égal aux versements des plateformes pour ce bien', 'autre bien nommé sur la facture', 'titres différents d\'une facture à l\'autre : autre logement ou autre client possible',
    'bien couvert et paiement dû à vérifier', 'autre assurance que celle du bien loué possible'],
  'part-privee': ['part privée à répartir', 'part privée à retirer au 31/12'],
  'autre-regime': ['part des lots hors location meublée, lue sur le récapitulatif du gérant', 'déclaration d\'un autre régime que la location meublée, part à vérifier', 'pièce d\'une autre entité'],
  'ouverture-non-soldee': ['à-nouveaux non lus, ou dette ouverte du même montant : paiement ambigu'],
  'controle-non-fait': [DOCUMENT_INCONNU, DETAIL_NON_LU, 'loyer du mois non écrit', 'document de la facture absent du jeu : double compte non exclu', 'copies du même document notées différemment : à trancher', 'biens à quote-part non fournis', 'liste des biens non fournie',
    'pièces non fournies', 'pièce introuvable', 'pièce notée « à vérifier » à la lecture', 'détail de la facture non lu', 'aucune ligne lue sur la facture']
};
const CODE_DE = new Map(Object.entries(TEXTES).flatMap(([code, ts]) => ts.map((t) => /** @type {[string, string]} */ ([t, code]))));
const MOIS_IMPAYE = /^compte rendu du gérant, mois non prouvé payé : /, LOYER_DOUTEUX = /^charge d'un mois au loyer non prouvé \((.*)\)$/;

/** code d'une raison entière ; jamais deviné @param {string} raison @returns {string} */
export function causeDe(raison) {
  const loyer = LOYER_DOUTEUX.exec(raison); // la charge suit le doute de son loyer
  if (loyer) return causeDe(loyer[1]);
  return MOIS_IMPAYE.test(raison) ? 'paiement-non-trouve' : CODE_DE.get(raison) || 'cause-inconnue';
}

/** causes d'une ligne : une par code, dans l'ordre des raisons @param {(string | null | undefined | false)[]} raisons @param {any} ref ligne qui pose le signal @returns {{ code: string, ref: string }[]} */
export function causesDe(raisons, ref) {
  const codes = [...new Set(raisons.filter(Boolean).map((r) => causeDe(String(r))))];
  return codes.map((code) => ({ code, ref: typeof ref === 'string' ? ref : '' }));
}

/** la validation attend-elle ? vrai sauf si chaque cause est de la liste, avec sa référence, et non bloquante @param {any} causes */
export const bloque = (causes) => !(Array.isArray(causes) && causes.length > 0 && causes.every((c) => !!c && typeof c.ref === 'string' && c.ref.trim() !== '' && c.ref !== '?' && Object.hasOwn(LISTE, c.code) && LISTE[c.code].bloque === false));
