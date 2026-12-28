// Étape 72, essai final : dans config/ (dépôt public), aucun montant de l'utilisateur et aucun nom d'une autre personne (son nom à lui reste,
// son choix du 23/12/2026). Tout nombre écrit comme un montant est refusé, sauf s'il est nommé ici : fichier, chemin exact ET valeur permise.
// Le message donne le chemin, jamais la valeur (journal public). Adresses mail, téléphones et liens : essai 72h-1.
// PAS VU, donc à la relecture : un entier sous 100, ou entre 1990 et 2099, sans monnaie ; un montant en toutes lettres ; un entier collé seul
// dans un texte (« 4321 », comme un numéro de compte) ; un nombre collé à un mot par un tiret
// (« lot-12,50 ») ou à trois décimales ; un prénom rare ou un nom de famille seul, sans civilité et absent des empreintes.
// Faux positif (« chapitre 3.2 », « rue Victor Hugo ») : ajouter le chemin et la valeur exacte à la liste permise, avec sa raison.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { empreintesNoms, empreintesVraies } from './aide-empreintes.js';

const DOSSIER = new URL('../config/', import.meta.url);
const reglage = (/** @type {string} */ n) => JSON.parse(readFileSync(new URL(n, DOSSIER), 'utf8'));
const CONFIGS = readdirSync(DOSSIER).filter((x) => x.endsWith('.json'));

/** Fichiers entiers de textes officiels ou de taux publics : montants non cherchés (les noms, si). */
const OFFICIELS = { 'fiscalite.json': 'barèmes et seuils de la loi', 'taux-bce.json': 'taux publiés par la BCE' };
const LOI = 'seuil ou montant de la loi', JOURS = 'nombre de jours ou d’heures', PLACE = 'taille de la base en Mo', TRANSFERT = 'transfert en Mo : limite gratuite lue, plafond choisi', CHANGE = 'taux de change public', PART = 'part, pas un montant';
const FORMAT = 'exemple de format', ZERO = 'zéro euro', ARRONDI = 'arrondi à l’euro', VERSION = 'numéro de version ou de paragraphe', TVA = 'taux de TVA', CASE = 'numéro de ligne d’un imprimé';
/** Nombre de cases d'un imprimé officiel, recompté par ses propres essais. */
const NOMBRE_DE_CASES = /^(?:cases-2042|imprimes-2026)\.json › imprimes\.[^.]+\.nombre$|^mesures-2026\.json › declarations\.\d+\.cases\.nombre$/;
/** Par fichier et chemin : la raison, puis les seules valeurs permises. @type {Record<string, Record<string, (string | number)[]>>} */
const PERMIS = {
  'boites.json': {
    'boites.id=fci.imap.port': ['port de messagerie', 993],
  },
  'calendrier.json': {
    'echeances.id=solde-is-2026.titreEcran': [ZERO, 0], 'echeances.id=solde-ir-2026.source': [LOI, 300], 'echeances.id=solde-ir-2026.noteEcran': [LOI, 300], 'echeances.id=occupation-2027.source': [LOI, 150],
    'echeances.id=tva-fci-2027.source': [LOI, 1000000, 1100000], 'echeances.id=acomptes-is-fci-2027.condition': [LOI, 3000], 'echeances.id=acomptes-is-fci-2027.source': [LOI, 3000], 'echeances.id=acomptes-is-chelsy-2027.condition': [LOI, 3000],
    'echeances.id=acomptes-is-chelsy-2027.source': [LOI, 3000], 'echeances.id=das2-fci-2026.condition': [LOI, 1200, 2400], 'echeances.id=das2-fci-2026.source': [LOI, 2400], 'echeances.id=das2-chelsy-2026.condition': [LOI, 2400],
    'echeances.id=das2-chelsy-2026.raison': [LOI, 2400], 'echeances.id=acompte-cfe-fci-2027.condition': [LOI, 3000], 'echeances.id=acompte-cfe-fci-2027.raison': [LOI, 3000], 'echeances.id=acompte-cfe-fci-2027.source': [LOI, 3000], 'echeances.id=acompte-cfe-fci-2027.noteEcran': [LOI, 3000],
    'echeances.id=acompte-cfe-chelsy-2027.condition': [LOI, 3000], 'echeances.id=acompte-cfe-chelsy-2027.raison': [LOI, 3000], 'finRegimeSimplifieTVA.source': [LOI, 1000000],
    'echeances.id=tva-lmnp-t4-2026.raison': [LOI, 4000], 'echeances.id=tva-lmnp-t1-2027.raison': [LOI, 1000000, 1100000], 'echeances.id=tva-lmnp-t2-2027.raison': [LOI, 1000000, 1100000], 'echeances.id=tva-lmnp-t3-2027.raison': [LOI, 1000000, 1100000],
    'echeances.id=das2-lmnp-2026.condition': [LOI, 2400], 'echeances.id=das2-lmnp-2026.source': [LOI, 2400],
  },
  'classement.json': {
    fenetreJours: [JOURS, 366], 'quotesParts.montevrain-pret.den': [PART, 315],
  },
  'decisions-compta.json': {
    'choix.id=lmnp-tva-franchise-en-base.choix': [LOI, 37500, 41250, 85000, 93500], 'choix.id=lmnp-part-fonciere-lot.choix': [ARRONDI, 1], 'choix.id=chelsy-qp-sci-decision-ag.choix': [ARRONDI, 1], 'choix.id=lmnp-compte-sur-piece.choix': [LOI, 500], 'choix.id=lmnp-compte-sur-piece.passage': [LOI, 500], 'choix.id=lmnp-sans-justificatif.choix': [LOI, 500],
    'choix.id=liasse-2033e-non-a-fournir.choix': [LOI, 152500], 'choix.id=liasse-2033e-non-a-fournir.passage': [LOI, 152500], // seuil du tableau 2033-E (notice 2033-NOT-SD 2026)
  },
  'factures.json': {
    'devises.taux.GBP.2024': [CHANGE, 1.181], 'devises.taux.GBP.2025': [CHANGE, 1.17], 'devises.taux.GBP.2026': [CHANGE, 1.15], 'devises.taux.GBP.defaut': [CHANGE, 1.17],
    'devises.taux.CHF.2024': [CHANGE, 1.05], 'devises.taux.CHF.2025': [CHANGE, 1.07], 'devises.taux.CHF.2026': [CHANGE, 1.07], 'devises.taux.CHF.defaut': [CHANGE, 1.06],
  },
  'fci.json': {
    'tva.comptes.collectee.5.5 (clé)': [TVA, 5.5], 'tva.comptes.collectee.2.1 (clé)': [TVA, 2.1], 'regleDSEC.source': [VERSION, 6.3],
    'tva.periodiciteLue.2027.source': [LOI, 1000000, 1100000], 'greffe.seuils.micro.bilan': [LOI, 450000], 'greffe.seuils.micro.ca': [LOI, 900000],
    'greffe.seuils.petite.bilan': [LOI, 7500000], 'greffe.seuils.petite.ca': [LOI, 15000000],
  },
  'fin-lmnp.json': {
    'sorties.elimination_car': ['nombre de caractères', 600], 'part_privee.motifs_taux.source': [FORMAT, 0.33],
    'acquisitions.contrepartie_exploitant.sources.2.dit': ['exemple cité d’un site public', 1200], 'acquisitions.ouverture_prouvee.statuts.egal-euro': ['écart permis en centimes', 100],
    'acquisitions.durees_usuelles.natures.id=literie.charge.plafond_centimes': [LOI, 50000], 'acquisitions.durees_usuelles.natures.id=literie.charge.choix': [LOI, 500],
  },
  'fraicheur.json': {
    'robots.5.maxHeures': [JOURS, 840],
  },
  'intermediaires.json': {
    'sources.id=abritel._annee': [VERSION, 7.8],
    'sources.id=conciergerie-arles._faits': [ZERO, 0], 'sources.id=conciergerie-arles.banque.apresJours': [JOURS, 120],
  },
  'journal-entites.json': {
    'entites.FCI.od._a_prouver': [VERSION, 1.2],
    'lmnp.comptes_pieces._source': [LOI, 500], 'lmnp.comptes_pieces.plafond_consommable': [LOI, 50000], 'lmnp.sans_justificatif.remboursement_marchand.delai_jours': [JOURS, 180],
  },
  'lecteurs.json': {
    _source: [FORMAT, 12.5, 45000], 'liasse-entite': [VERSION, 3],
  },
  'liasse-2031.json': {
    'modeles.2025.2.lignes.7': [LOI, 3000, 6100], 'modeles.2025.2.lignes.10': [LOI, 73],
  },
  'liasse-cases.json': {
    minimum: ['nombre de cases d’un imprimé', 259],
  },
  'liasse_is.json': {
    note_totaux: [ARRONDI, 1],
  },
  'memoire-mails.json': {
    base_max_mo: [PLACE, 740],
  },
  'organisation.exemple.json': {
    'base.limite_mo': [PLACE, 500],
  },
  'organisation.json': {
    'base.limite_mo': [PLACE, 500],
  },
  'perso.json': {
    'releves.dons.noteRelecture': [FORMAT, 25],
  },
  'pointage.json': {
    'fournisseurs.0.2': [JOURS, 120], 'fournisseurs.7.2': [JOURS, 200], 'fournisseurs.8.2': [JOURS, 200], 'fournisseurs.9.2': [JOURS, 120], 'fournisseurs.14.2': [JOURS, 365],
    'entrees.seuilMixte': ['seuil d’alerte rond', 300],
  },
  'suivi.json': {
    'prealables.id=relecteur.quoi': ['plafond de dépense d’une relecture, pas une donnée des comptes', 100],
  },
  'taxe-tva.json': {
    'tva.franchise.conditions.annee_precedente': [LOI, 85000], 'tva.franchise.conditions.annee': [LOI, 93500], 'tva.franchise.conditions.autres_services': [LOI, 37500, 41250],
  },
  'classement-entites.json': {
    'entites.FCI.inventaire.rubriques.id=interets-cc.source': [VERSION, 2.1], 'entites.FCI.inventaire.soldes.plusValue.source': [VERSION, 2.1], 'entites.FCI.documents.id=cessions._source': [VERSION, 2.1],
    'entites.FCI.documents.id=ventes._source': [VERSION, 2.1], 'entites.FCI.documents.id=ventes.taux.2': [TVA, 5.5], 'entites.FCI.documents.id=ventes.taux.3': [TVA, 2.1], 'entites.FCI.documents.id=achats.taux.2': [TVA, 5.5], 'entites.FCI.documents.id=achats.taux.3': [TVA, 2.1],
    'entites.FCI.documents.id=achats.max_noeuds_combinaisons': ['borne de calcul (nœuds explorés), pas un montant', 9000],
  },
  'commun.json': {
    'seuilsEcartN1.euros': ['seuil d’alerte rond', 500], 'seuilsEcartN1.verifier.euros': ['seuil d’alerte rond', 1000],
  },
  'efi.json': {
    'lmnp.lignes.47.valeur': [CASE, 2042.5], 'lmnp.lignes.48.valeur': [CASE, 2042.5],
  },
  'sites-depart.json': {
    ajouteLe: ['millisecondes d’une date', 0],
  },
  'lmnp.json': {
    'biens.id=montevrain.quotePart': [PART, 27.94], 'biens.id=saintmaurice.quotePart': [PART, 64.1], 'biens.id=saintmaurice.nuitsMax': [LOI, 120],
    'fecComptes.charges.0.ligne': [CASE, 244], 'fecComptes.charges.1.ligne': [CASE, 294], 'fecComptes.charges.2.ligne': [CASE, 242],
  },
  'transfert.json': {
    'supabase.limite_mo': [TRANSFERT, 5000], 'supabase.sauvegarde.complete_mo': [TRANSFERT, 110], 'supabase.sauvegarde.jour_mo': [TRANSFERT, 155], 'supabase.sauvegarde.cycle_mo': [TRANSFERT, 1800], 'compta.jour_unique.jour_mo': [TRANSFERT, 100],
  },
  'tableau-pro.json': { // nombres de cases d'un imprimé, comparés à la mesure de nuit par tests/compta-lotA51d.test.js
    'compteur.baisses.0.de': ['nombre de cases du compteur', 202], 'compteur.baisses.0.a': ['nombre de cases du compteur', 201],
  },
};

const E = '[ \\u00a0\\u2009\\u202f]', NOMBRE = `\\d{1,3}(?:(?:${E}|[.'’])\\d{3})+(?!\\d)(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?`;
const MONNAIE = '(?:€|\\$|£|฿|(?:EUR|euros?|CHF|USD|GBP|THB|dollars?|francs?|bahts?)(?!\\p{L}))', AVANT = '(?<![\\d.,/]|[\\p{L}\\d]-)';
const FORMES = [
  new RegExp(`(?<![\\d.,])(${NOMBRE})${E}*(?:[kM]|mille|millions? d.)?${E}?${MONNAIE}`, 'giu'), // 12 €, 4 k€, 12 CHF
  new RegExp(`(?:€|\\$|£|฿|\\b(?:EUR|CHF|USD|GBP|THB))\\s*(${NOMBRE})`, 'giu'), /(?<![\d.,])(\d+(?:[.,]\d+)?)\s?k\b/g, // € 12, 42k
  new RegExp(`${AVANT}(\\d+[.,]\\d{1,2})(?![\\d%]|${E}%)(?![.,/-]\\d)`, 'gu'), // décimales
  new RegExp(`${AVANT}(?<!\\d${E})(\\d{1,3}(?:(?:${E}|[.'’])\\d{3})+(?:[.,]\\d+)?)(?!\\d)`, 'gu'), // milliers séparés
];
const lire = (/** @type {string} */ x) => Number(x.replace(/[ \u00a0\u2009\u202f'’]/g, '').replace(/\.(?=\d{3}(?!\d))/g, '').replace(',', '.'));
const annee = (/** @type {number} */ x) => Number.isInteger(x) && x >= 1990 && x < 2100;
/** Expression de recherche (clé faite pour cela ET écriture d'expression) : sa syntaxe est retirée, le reste est lu. @param {string} ou @param {string} v */
const sansSyntaxe = (ou, v) => (/(?:^|\.)(?:re|reRecu|contrat|compte|motif|libelle|mention|repere)$|(?:^|\.)motifs\./.test(ou) && /[\\|{[^$]/.test(v)
  ? v.replace(/\\u[0-9a-f]{4}|\\[a-z]|\{\d*,?\d*\}|[$^]/gi, ' ').replace(/\\/g, '') : v);
/** Montants vus dans une valeur, triés, une fois chacun. @param {string} ou @param {any} v @returns {number[]} */
export function montants(ou, v) {
  if (typeof v === 'number') return !annee(v) && (Math.abs(v) >= 100 || (Math.abs(v) >= 1 && !Number.isInteger(v))) ? [v] : [];
  if (typeof v !== 'string') return [];
  const t = sansSyntaxe(ou, v);
  return [...new Set(FORMES.flatMap((re) => [...t.matchAll(re)].map((m) => lire(m[1]))))].sort((a, b) => a - b);
}
/** Toutes les valeurs et toutes les clés, avec leur chemin (entrée de liste : son id s'il existe, sinon son rang). @param {any} v @returns {[string, any][]} */
const feuilles = (v, ou = '') => (v && typeof v === 'object'
  ? Object.entries(v).flatMap(([k, x]) => { const nom = Array.isArray(v) && x && typeof x.id === 'string' ? `id=${x.id}` : k, p = ou ? `${ou}.${nom}` : nom; return /** @type {[string, any][]} */ ([...(Array.isArray(v) ? [] : [[`${p} (clé)`, k]]), ...feuilles(x, p)]); }) : [[ou, v]]);
/** Chemins refusés d'un réglage, et exceptions inutiles. @param {string} n @param {any} c */
export function controler(n, c, permis = PERMIS[n] || {}) {
  const lus = feuilles(c).flatMap(([ou, v]) => { const m = montants(ou, v); return m.length && !NOMBRE_DE_CASES.test(`${n} › ${ou}`) ? [{ ou, m }] : []; });
  return { fautes: lus.filter(({ ou, m }) => !Object.hasOwn(permis, ou) || JSON.stringify(m) !== JSON.stringify(permis[ou].slice(1))).map(({ ou }) => `${n} › ${ou.replace(/\d+(?:[.,' ]\d+)*(?=.* \(clé\)$)/g, '…')}`),
    inutiles: Object.keys(permis).filter((ou) => !lus.some((x) => x.ou === ou)).map((ou) => `${n} › ${ou}`) };
}

// ——— Noms de personnes.
const plat = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const ORGA = reglage('organisation.json'), LUI = [ORGA.prenom, ORGA.nom].map(plat), CONNUS = new Set(empreintesNoms.personnes);
const empreinte = (/** @type {string} */ s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
// Prénoms courants. Absents, car ils nomment autre chose ici : « claude » (le logiciel), « maurice » hors de « Saint-Maurice » est cherché à part.
const PRENOMS = new Set(`adam adele adrien agathe agnes aicha alain albert alexandra alexandre alexis alice aline amandine amelie anais andre andrea angela angelique anne annick annie
anthony antoine arnaud arthur audrey aurelie aurelien axel aymeric baptiste barbara beatrice benedicte benjamin benoit bernadette bernard bertrand brigitte bruno
camille carine carole caroline catherine cecile cedric celia celine chantal charles charlotte chloe christelle christian christiane christine christophe claire
claudine clement colette corinne cyril damien daniel danielle david delphine denis denise didier dominique dorothee edouard elena eliane elisabeth elise elodie
emilie emma emmanuel emmanuelle eric estelle etienne eva evelyne fabien fabienne fabrice fanny farid fatima florence florent florian francis francois francoise
frederic frederique gabriel gaelle genevieve georges gerald geraldine gerard gilbert gilles ginette gregory guillaume guy hassan helene henri herve hugo hugues
ibrahim ines irene isabelle jacqueline jacques jean jeanne jeremy jerome joel joelle johan jonathan joseph josette josiane julia julie julien juliette karim karine
katia kevin laetitia laura laure laurence laurent lea leila leo lionel lise loic louis louise luc lucas lucie ludovic lydia magali manon marc marcel marguerite maria
marianne marie marina marine marion marjorie mark martin martine mathieu mathilde matthieu maurice maxime melanie michel michele michelle mickael mireille mohamed
monique morgan muriel myriam nadege nadia nadine nathalie nicolas nicole noemie odile olivia olivier pascal pascale patrice patricia patrick paul pauline philippe
pierre rachel raphael raymond regine remi renaud rene richard robert robin rodolphe roger roland romain samir sandra sandrine sarah sebastien serge severine simon
simone solange sonia sophie stephane stephanie steve suzanne sylvain sylvie tatiana thierry thomas valentin valerie vanessa veronique victor vincent vincenta
violaine virginie viviane walter william xavier yann yannick yves yvette yvonne zoe`.split(/\s+/));
const CIVILITE = /(?<![\p{L}\d])(?:MM?\.?|M[Rr]\.?|[Mm]mes?\.?|MMES?\.?|[Mm]lles?\.?|MLLE\.?|Me\.?|[Mm]onsieur|MONSIEUR|[Mm]adame|MADAME|[Mm]ademoiselle|[Mm]aître|[Dd]r\.?|[Dd]octeur)\s+(\p{Lu}[\p{L}'’-]{2,})/gu;
/** Prénoms permis : lieu, commerce ou organisme, jamais une personne. @type {Record<string, Record<string, string[]>>} */
const PRENOMS_PERMIS = {
  'classement.json': { 'regles.id=vie-cartes-2.libelle': ['brigitte', 'marina', 'nicolas'] }, // commerces, tels qu'imprimés sur les relevés de carte
  'intermediaires.json': { 'piecesBiens.autres.4.chemin': ['andre', 'benoit'] }, // nom de la rue d'Arles, ici et dans les deux fichiers qui suivent
  'liasses-deposees.json': { 'lmnp.2025.prets.0.document': ['andre', 'benoit'] },
  'lmnp.json': {
    'biens.id=arles.dossiers.0': ['andre', 'benoit'], 'biens.id=arles.motsBoite.re': ['andre', 'benoit'], 'biens.id=arles.prets.0.source': ['andre', 'benoit'], 'nuits.versements.abritel.note': ['andre', 'benoit'],
    'robots.ohm.2.reperes.1.re': ['andre', 'benoit'],
    'motsCompta.re': ['maurice'], // la commune, sans « saint »
  },
  'perso.json': { 'releves.dons.organismes7UD.3': ['pierre'] }, // nom d'une fondation
  'groupes-depenses.json': { 'groupes.id=service-paiement.mots.7': ['lydia'] }, // service de paiement
  'journal-entites.json': { 'lmnp.sans_justificatif.beneficiaire_inconnu.mots.15': ['lydia'] }, // service de paiement
  'pointage.json': { 'entrees.emetteursGeneriques.re': ['lydia'] }, // service de paiement
};
/** Noms vus dans un texte : prénom courant, nom connu par son empreinte, civilité suivie d'un nom. @param {any} v @returns {string[]} */
export function noms(v) {
  if (typeof v !== 'string') return [];
  const deplie = v.replace(/\\[bsdw]/g, ' ').replace(/\[(\p{L})[^\]]*\]/gu, '$1').replace(/(?<=\p{L})\?/gu, ''); // « ana[iï]s », « ann?e »
  const t = plat(deplie).replace(/\bs(?:ain)?t[^a-z0-9]{0,6}maurice\b/g, ' '), mots = t.match(/[a-z]+/g) || [], vus = new Set(mots.filter((x) => PRENOMS.has(x) && !LUI.includes(x)));
  for (let i = 0; i < mots.length; i++) for (let n = 1; n <= 3 && i + n <= mots.length; n++) { const m = mots.slice(i, i + n).join(' '); if (CONNUS.has(empreinte(m))) vus.add(m); }
  for (const m of v.matchAll(CIVILITE)) if (!LUI.includes(plat(m[1]))) vus.add(plat(m[1]));
  return [...vus].sort();
}
/** @param {string} n @param {any} c */
export function controlerNoms(n, c, permis = PRENOMS_PERMIS[n] || {}) {
  const lus = feuilles(c).flatMap(([ou, v]) => { const m = noms(v); return m.length ? [{ ou, m }] : []; });
  return { fautes: lus.filter(({ ou, m }) => JSON.stringify(m) !== JSON.stringify(permis[ou])).map(({ ou }) => (ou.endsWith('(clé)') ? `${n} › une clé` : `${n} › ${ou}`)),
    inutiles: Object.keys(permis).filter((ou) => !lus.some((x) => x.ou === ou)).map((ou) => `${n} › ${ou}`) };
}

test('72i-1 : aucun montant dans config/ hors des chemins et des valeurs nommés ici ; une exception devenue inutile se retire', () => {
  const r = CONFIGS.filter((x) => !Object.hasOwn(OFFICIELS, x)).map((n) => controler(n, reglage(n)));
  assert.ok(r.length > 40, 'les réglages sont lus');
  assert.deepEqual(r.flatMap((x) => x.fautes), []);
  assert.deepEqual([...r.flatMap((x) => x.inutiles), ...Object.keys(PERMIS).filter((n) => !CONFIGS.includes(n))], []);
});

test('72i-2 : aucun nom d’une autre personne dans config/ : prénom courant, civilité suivie d’un nom, nom connu par son empreinte', (t) => {
  const r = CONFIGS.map((n) => controlerNoms(n, reglage(n)));
  if (empreintesVraies) assert.ok(CONNUS.size >= 16, 'les empreintes des noms connus sont lues');
  else t.diagnostic('noms connus par leur empreinte non cherchés : clé absente sur ce poste (cherchés en recette)');
  assert.deepEqual(r.flatMap((x) => x.fautes), []);
  assert.deepEqual([...r.flatMap((x) => x.inutiles), ...Object.keys(PRENOMS_PERMIS).filter((n) => !CONFIGS.includes(n))], []);
});

test('72i-3 : formes de montants vues, et formes laissées (cas inventés)', () => {
  for (const [ou, v] of /** @type {[string, any][]} */ ([['a.raison', 'payé 12 €'], ['a.note', 'soit 4 k€ par an'], ['a.note', '€ 40'], ['a.note', 'EUR 40'], ['a.regle', 'prime de 11,22'], ['a.montant', 4321], ['a.montant', -150], ['a.taux', 1.5], // inventé
    ['a.note', 'soit 4 321 au total'], ['a.note', 'soit 4\u2009321'], ['a.note', 'solde - 11,22'], ['a.note', 'solde -11,22'], ['a.note', 'soit 4.321,22'], ['a.note', 'soit 4.321'], ['a.note', 'reste 11,2'], ['a.note', '40 CHF'], ['a.note', '4 millions d’euros'], // inventé
    ['a.note', 'environ 42k'], ['a.compte', 'solde de 77 €'], ['motifs.X', 'solde de 77 €'], ['a.motif', 'payé [en 2 fois] 77 €'], ['a.re', '^solde 77 €$'], ['a.re', '4\\.321,22']])) assert.ok(montants(ou, v).length, `${ou} : ${v}`); // inventé
  for (const [ou, v] of /** @type {[string, any][]} */ ([['a.re', 'compte.{0,20}€ ?\\d{3},\\d{2}'], ['a.an', 2026], ['a.date', '31/12/2025'], ['a.date', '31.12.2025'], ['a.n', 12], ['a.part', '27,94 %'], ['a.note', 'version 1.2.3']])) assert.deepEqual(montants(ou, v), [], `${ou} : ${v}`); // inventé
  assert.deepEqual(controler('x.json', { a: { '1 234 €': 1 } }, {}).fautes, ['x.json › a.… € (clé)']); // inventé
});

test('72i-4 : un montant ajouté à une phrase permise, ou mis à la place d’un seuil permis, est refusé', () => {
  const c = reglage('calendrier.json'), f = reglage('fci.json');
  c.echeances.find((/** @type {any} */ e) => e.id === 'acompte-cfe-fci-2027').raison += ' ; payé 1 111 € en 2025'; // inventé
  f.greffe.seuils.micro.ca = 987654; // inventé
  assert.deepEqual(controler('calendrier.json', c).fautes, ['calendrier.json › echeances.id=acompte-cfe-fci-2027.raison']);
  assert.deepEqual(controler('fci.json', f).fautes, ['fci.json › greffe.seuils.micro.ca']);
});

test('72i-5 : formes de noms vues, et formes laissées (noms inventés) ; le nom de l’utilisateur reste permis', () => {
  for (const v of ['bail signé par Sophie Exemple', 'VIR SOPHIE EXEMPLE', 'exemple|sophie', 'Mme Exemplier', 'Mr. Exemplier', 'Mme. Exemplier', 'mme Exemplier', 'M. EXEMPLIER', 'Maître Exemplier', 'Maurice Exemplier', 'Hélène', 'arles|h[ée]l[eè]ne', 'exemple|soph?ie']) assert.ok(noms(v).length, v);
  for (const v of ['Saint-Maurice', 'ST MAURICE', '\\bST\\.? ?MAURICE\\b', 'mme', 'M 12', 'Claude', `${ORGA.prenom} ${ORGA.nom}`, `M ${ORGA.nom.toUpperCase()}`]) assert.deepEqual(noms(v), [], v);
  assert.deepEqual(controlerNoms('x.json', { a: { 'Sophie Exemple': 1 }, b: 'Sophie' }, {}).fautes, ['x.json › une clé', 'x.json › b']);
  const p = reglage('pointage.json'), ou = Object.keys(PRENOMS_PERMIS['pointage.json'])[0];
  let o = p; const bouts = ou.split('.'); for (const k of bouts.slice(0, -1)) o = o[k];
  o[bouts.at(-1) || ''] += '|sophie';
  assert.deepEqual(controlerNoms('pointage.json', p).fautes, [`pointage.json › ${ou}`], 'un nom ajouté à une ligne permise est refusé');
});
