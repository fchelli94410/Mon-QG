// Lot FCI-34-portefeuille-1 (28/12/2026, fiche docs/lancements/LOT-FCI-34-portefeuille-1.json, avis avant code « pro », M1-M6) :
// relevé de portefeuille titres lu une fois et rangé (lecteur releve-portefeuille-ca du module « lire puis ranger ») et contrôle de la
// clôture des titres du journal (clotureTitres : réutilise l'appariement unique pairesCessions déjà rangé, aucune position calculée).
// Tests écrits avant le code. Données INVENTÉES (relevés, comptes, dates, montants en centimes entiers).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { lireRelevePortefeuille, faitsRelevePortefeuille, lecturePortefeuille, exerciceDeArrete, VERSION_PORTEFEUILLE } from '../compta/faits/releve-portefeuille.js';
import { LECTEURS, entreeDe, rangerDocuments, portefeuilleControle, annuelsControles, annuelDuJeu, nomJeuDocuments } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { journalEntite, clotureTitres, RAISONS_CLOTURE } from '../compta/faits/journal-entite.js';
import { refConfig } from '../compta/faits/don-fait.js';
import { VERSION_INVENTAIRE } from '../compta/faits/inventaire-entite.js';
import { VERSION_JOURNAL } from '../compta/faits/journal.js';
import { empreinteChoix } from './aide-pannes.js';

const sha = (/** @type {string} */ t) => createHash('sha256').update(t).digest('hex');
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// ---------- relevé de portefeuille (forme du texte « pdftotext -layout », valeurs inventées) ----------
const releve = ({ arrete = '09/01/2031', corps = ' Pas de ligne pour ce contrat', totaux = 'TOTAUX                                                  0,00                 0,00   0,00', page = 'Page 1 sur 1', contrat = 'COMPTE XXCTO n° 99999999999' } = {}) => [ // inventé
  'Agence Inventee',
  '                                                      S.A.R.L. SOCIETE INVENTEE', // inventé
  'RELEVE DE PORTEFEUILLE                                1 RUE INVENTEE', // inventé
  '                                                      00000 VILLE INVENTEE', // inventé
  '',
  `Votre position arrêtée au ${arrete}`,
  '',
  contrat,
  '',
  corps,
  totaux,
  '',
  `                                       ${page}`,
  '\f'
].join('\n');

test('PF-1 : relevé vide lu (date d\'arrêté, type de contrat, titulaire, position vide), aucun n° ni empreinte du n° ni adresse gardé', () => {
  const l = lireRelevePortefeuille(releve());
  assert.deepEqual(l.aProuver, []);
  assert.equal(l.arrete, '2031-01-09'); assert.equal(l.contrat, 'XXCTO'); assert.equal(l.position, 'vide');
  assert.equal(l.titulaire, 'S.A.R.L. SOCIETE INVENTEE'); // inventé
  const f = faitsRelevePortefeuille({ texte: releve(), octetsSha: sha('pdf'), nom: '2031-01-09 - n.pdf', id: 'i' });
  assert.deepEqual(f.aProuver, []);
  const tout = JSON.stringify([f.doc, f.faits]);
  // décision du 29/12/2026 : l'empreinte sans sel d'un n° de 11 chiffres se retrouve en essayant toutes les valeurs : ni le n° ni son empreinte
  for (const x of ['99999999999', sha(NUM), 'RUE INVENTEE', 'VILLE INVENTEE', 'compte_sha256']) assert.ok(!tout.includes(x), x); // inventé
  assert.ok(!('compteSha256' in l));
  assert.equal(new Set(f.faits.map((x) => x[0])).size, f.faits.length);
  const lu = lecturePortefeuille(f.faits);
  assert.deepEqual([lu.arrete, lu.du, lu.au, lu.contrat, lu.position, lu.titulaire], ['2031-01-09', '2031-01-09', '2031-01-09', 'XXCTO', 'vide', 'S.A.R.L. SOCIETE INVENTEE']); // inventé
  assert.ok(!('compteSha256' in lu));
  assert.equal(f.doc[1].version_code, VERSION_PORTEFEUILLE);
  assert.equal(VERSION_PORTEFEUILLE, 'releve-portefeuille-ca-v1');
});

test('PF-2 (panne « réponse illisible ») : chaque forme illisible rend le document à prouver, jamais « vide » par défaut', () => {
  const ko = (/** @type {string} */ t, /** @type {RegExp} */ re, origine = 'texte') => {
    const l = lireRelevePortefeuille(t, origine);
    assert.ok(l.aProuver.some((r) => re.test(r)), `${re.source} : ${l.aProuver.join(' | ')}`);
    assert.notEqual(l.position, 'vide', re.source);
  };
  ko('', /format non lu/);
  ko(releve(), /OCR/, 'ocr');
  ko(releve({ corps: '' }), /absence de ligne/);
  ko(releve({ corps: ' Pas de ligne pour ce contrat\n Pas de ligne pour ce contrat' }), /absence de ligne/);
  ko(releve({ totaux: '' }), /totaux/);
  ko(releve({ totaux: 'TOTAUX   0,00   0,00   0,00\nTOTAUX   0,00   0,00   0,00' }), /totaux/);
  ko(releve({ totaux: 'TOTAUX                    10,00                 0,00   0,00' }), /totaux/); // inventé
  ko(releve({ arrete: '09/01/2031 Votre position arrêtée au 10/01/2031' }), /date d'arrêté/); // inventé
  ko(releve({ arrete: '31/02/2031' }), /date d'arrêté/); // inventé
  ko(releve({ page: 'Page 1 sur 2' }), /pages/);
  ko(releve({ page: '' }), /pages/);
  ko(releve({ contrat: 'COMPTE n° 99999999999' }), /contrat/); // inventé
  ko(releve({ contrat: 'COMPTE XXCTO n°' }), /n° du compte/); // inventé
  ko(releve({ contrat: 'COMPTE XXCTO n° 9999A99' }), /n° du compte/); // inventé
  ko(releve().replace('RELEVE DE PORTEFEUILLE', 'RELEVE DE COMPTE'), /format non lu/);
  // titulaire : la ligne au-dessus du titre, colonne de droite, seule ; absente ou vide = à prouver
  ko(releve().replace('                                                      S.A.R.L. SOCIETE INVENTEE', ''), /titulaire/); // inventé
  ko(releve().replace('                                                      S.A.R.L. SOCIETE INVENTEE', 'S.A.R.L. SOCIETE INVENTEE'), /titulaire/); // inventé
  ko(releve().replace('Agence Inventee\n                                                      S.A.R.L. SOCIETE INVENTEE\n', ''), /titulaire/); // inventé
});

test('PF-3 (cas « relevé avec une ligne de position ») : format de ligne non lu, à prouver, aucune position déduite', () => {
  const l = lireRelevePortefeuille(releve({ corps: ' VALEUR INVENTEE XX0000000001       100     12,34      1 234,00' })); // inventé
  assert.ok(l.aProuver.includes('ligne de position non lue (format jamais vu)'));
  assert.equal(l.position, null);
  const avec = lireRelevePortefeuille(releve({ corps: ' Pas de ligne pour ce contrat\n VALEUR INVENTEE   100   12,34' })); // inventé
  assert.ok(avec.aProuver.includes('ligne de position non lue (format jamais vu)'));
  assert.equal(avec.position, null);
});

test('PF-4 (piège date après le 31/12) : exercice de rattachement par la date d\'arrêté, 31/12 inclus, jamais N+1', () => {
  assert.equal(exerciceDeArrete('2030-12-31'), '2030');
  assert.equal(exerciceDeArrete('2031-01-09'), '2030');
  assert.equal(exerciceDeArrete('2031-12-30'), '2030');
  assert.equal(exerciceDeArrete('2030-12-30'), '2029');
  assert.equal(exerciceDeArrete(null), null);
  const L = LECTEURS['releve-portefeuille-ca'];
  assert.ok(L && L.type === 'releve-portefeuille' && L.version === VERSION_PORTEFEUILLE);
  const lu = { arrete: '2031-01-09', du: '2031-01-09', au: '2031-01-09' };
  assert.equal(L.annee(lu, 2031), '2030'); assert.ok(L.couvre(lu, 2030)); assert.ok(!L.couvre(lu, 2031));
  assert.deepEqual(L.nom('2031-01-09 - Releve.pdf', lu), []); assert.equal(L.nom('2030-12-31 - Releve.pdf', lu).length, 1);
});

test('PF-5 (piège historique coupé, avis en double) : entrée « portefeuille » de l\'entité ; le motif ne prend ni l\'historique imprimé ni un avis', () => {
  const e = entreeDe('FCI', 'portefeuille');
  assert.ok(e && e.lecteur === 'releve-portefeuille-ca' && e.couverture === 'arrete' && Array.isArray(e.familles) && !e.familles.length);
  const re = new RegExp(e.motif);
  assert.ok(re.test('2031-01-09 - Releve de portefeuille titres au 09-01-2031 - CA - FCI.pdf'));
  for (const n of ['2031-01-09 - Historique des operations compte titres 2030 (1) - CA - FCI.pdf', '2031-01-09 - Historique des operations compte titres 2030 (2) - CA - FCI.pdf',
    '2030-05-22 - Avis d\'opere (1) - CA - FCI.pdf', '2030 - CA - Historique des operations compte titres - FCI.csv', '2030 - Releve annuel cessions valeurs mobilieres CA - FCI.pdf']) assert.ok(!re.test(n), n);
});

// ---------- rangement (module « lire puis ranger », mémoire) ----------
const COMPTE_TITRES = '503128'; // compte du réglage de l'entité (config/journal-entites.json)
const ranger = async (textes, fichiers, faits = creerFaits(stockageMemoire()), an = 2030) => {
  const d = { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (/** @type {any} */ _, /** @type {string} */ id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-28T00:00:00Z') };
  const r = await rangerDocuments('at', an, { documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]), texte: textes[f.id] })) }, d, 'FCI', 'portefeuille');
  return { r, faits };
};
const fichier = (id, nom) => ({ id, nom, modifie: '2031-01-10T00:00:00Z' });

test('PF-6 : relevé rangé une fois, contrôlé pour l\'exercice ; portefeuilleControle rend la lecture tirée des faits', async () => {
  const t = { a: releve() };
  const { r, faits } = await ranger(t, [fichier('a', '2031-01-09 - Releve de portefeuille titres au 09-01-2031 - CA - FCI.pdf')]);
  assert.equal(r.ok, true); assert.equal(r.aProuver, 0); assert.equal(r.complet, true);
  const p = await portefeuilleControle(2030, 'FCI', 'portefeuille', faits);
  assert.equal(p.lu, true); assert.equal(p.releve.arrete, '2031-01-09'); assert.equal(p.releve.position, 'vide'); assert.deepEqual(p.releve.aProuver, []);
  assert.deepEqual(p.autres, []); assert.deepEqual(p.illisibles, []);
  assert.equal(p.releve.contrat, 'XXCTO'); assert.equal(p.releve.titulaire, 'S.A.R.L. SOCIETE INVENTEE'); assert.ok(!('compteSha256' in p.releve)); // inventé
  // le relevé n'est jamais un relevé de clôture de N+1 ni de N-1
  await ranger(t, [fichier('a', '2031-01-09 - Releve de portefeuille titres au 09-01-2031 - CA - FCI.pdf')], faits, 2031);
  const p31 = await portefeuilleControle(2031, 'FCI', 'portefeuille', faits);
  assert.equal(p31.lu, true); assert.equal(p31.releve, null);
  // l'entrée « arrete » n'est pas rendue par annuelsControles (aucun autre lecteur ne la relit)
  assert.ok(!(await annuelsControles(2030, 'FCI', faits)).some((x) => x.id === 'portefeuille'));
  // jeu absent (panne « service saturé » : rien rangé) : non lu, avec la raison
  const vide = await portefeuilleControle(2030, 'FCI', 'portefeuille', creerFaits(stockageMemoire()));
  assert.equal(vide.lu, false); assert.equal(vide.raison, 'relevé de portefeuille non rangé');
});

test('PF-7 (piège doublons et deux relevés) : même contenu = un seul ; deux relevés : le plus proche du 31/12 décide, l\'autre listé ; jamais un repli', async () => {
  const proche = releve({ arrete: '05/01/2031' }), loin = releve({ arrete: '20/01/2031' }); // inventé
  // même PDF sous deux noms (même empreinte) : un seul document, l'autre en doublon
  const d1 = await ranger({ a: proche, b: proche }, [fichier('a', '2031-01-05 - Releve de portefeuille titres au 05-01-2031 - CA - FCI.pdf'), fichier('b', '2031-01-05 - Releve de portefeuille titres au 05-01-2031 - CA - FCI (1).pdf')]);
  assert.equal(d1.r.documents, 1); assert.equal(d1.r.doublons, 1);
  const d2 = await ranger({ a: proche, b: loin }, [fichier('a', '2031-01-05 - Releve de portefeuille titres au 05-01-2031 - CA - FCI.pdf'), fichier('b', '2031-01-20 - Releve de portefeuille titres au 20-01-2031 - CA - FCI.pdf')]);
  assert.equal(d2.r.aProuver, 0);
  const p = await portefeuilleControle(2030, 'FCI', 'portefeuille', d2.faits);
  assert.equal(p.releve.arrete, '2031-01-05'); assert.equal(p.autres.length, 1);
  // le plus proche à prouver : tout à prouver, jamais le plus lointain à sa place
  const d3 = await ranger({ a: releve({ arrete: '05/01/2031', page: 'Page 1 sur 2' }), b: loin }, [fichier('a', '2031-01-05 - Releve de portefeuille titres au 05-01-2031 - CA - FCI.pdf'), fichier('b', '2031-01-20 - Releve de portefeuille titres au 20-01-2031 - CA - FCI.pdf')]); // inventé
  const p3 = await portefeuilleControle(2030, 'FCI', 'portefeuille', d3.faits);
  assert.equal(p3.releve.arrete, '2031-01-05'); assert.ok(p3.releve.aProuver.length > 0);
  // deux relevés différents arrêtés le même jour : les deux à prouver
  const d4 = await ranger({ a: proche, b: proche.replace('Agence Inventee', 'Agence Autre') }, [fichier('a', '2031-01-05 - Releve de portefeuille titres au 05-01-2031 - CA - FCI.pdf'), fichier('b', '2031-01-05 - Releve de portefeuille titres au 05-01-2031 - CA - FCI bis.pdf')]); // inventé
  assert.equal(d4.r.aProuver, 2);
  assert.ok((await portefeuilleControle(2030, 'FCI', 'portefeuille', d4.faits)).releve.aProuver.length > 0);
});

test('PF-8 : relevé de portefeuille relu par aucun autre code (type du fait cité seulement par le lecteur et le module)', () => {
  /** @type {string[]} */ const vus = [];
  const parcourir = (/** @type {string} */ d) => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, n.name); if (n.isDirectory()) parcourir(p); else if (/\.(m?js)$/.test(n.name) && fs.readFileSync(p, 'utf8').includes('\'releve-portefeuille\'')) vus.push(path.relative(RACINE, p)); } };
  for (const d of ['api', 'compta', 'pc', 'scripts']) if (fs.existsSync(path.join(RACINE, d))) parcourir(path.join(RACINE, d));
  assert.deepEqual(vus.sort(), ['api/_compta_faits_documents.js', 'compta/faits/releve-portefeuille.js']);
});

// ---------- clôture des titres dans le journal ----------
const T = COMPTE_TITRES, FA = '627100', PA = '767100', ISIN = 'XX0000000010'; // inventé
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const NUM = '99999999999'; // inventé (n° du compte-titres imprimé sur le relevé de test)
// titulaire : référence de config (jamais un nom écrit), résolue ici par un résolveur de test (inventé)
const CLOTURE = { entree: 'portefeuille', historique: 'titres', delai_jours: 31, regle: 'fci-titres-cloture-releve', contrat: 'XXCTO', titulaire: { ref: 'inventee.json:identite.nom', forme: 'SARL' } };
const RES = (/** @type {any} */ r) => (r === 'inventee.json:identite.nom' ? 'Société Inventée' : null); // inventé
// règle du journal des choix : copie de la vraie, verdict « pro » posé en mémoire (lot FCI-78-titres-garde-1 : la garde lit le verdict, puis le passage PCG art. 1021-3)
const REGLE_REELLE = JSON.parse(fs.readFileSync(path.join(RACINE, 'config/decisions-compta.json'), 'utf8')).choix.find((/** @type {any} */ c) => c.id === 'fci-titres-cloture-releve');
const CHOIX_OK = [{ ...REGLE_REELLE, verdict: 'pro' }];
// lot FCI-78-titres-garde-1 (M4) : recopie du PCG (copie ANC, sha256 89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b, vérifiée par l'auteur
// et par l'expert de la règle, hors dépôt) ; une seule apostrophe courbe U+2019, celle de « l’annexe » (art. 112-1) ; les autres sont droites
const PCG_1021_3 = 'PCG art. 1021-3 : « Toute entité contrôle au moins une fois tous les douze mois les données d\'inventaire. L\'inventaire est un relevé de tous les éléments d\'actif et de passif, au regard desquels sont mentionnées la quantité et la valeur de chacun d\'eux à la date d\'inventaire. Les données d\'inventaire sont conservées et organisées de manière à justifier le contenu de chacun des postes du bilan. »';
const PCG_112_1 = 'PCG art. 112-1 : « Le bilan, le compte de résultat et l’annexe qui forment un tout indissociable sont établis à la clôture de l\'exercice au vu des enregistrements comptables et de l\'inventaire. »';
// limite écrite dans les mêmes mots dans la règle, dans le non_couvert du tableau des choix et dans le _source du réglage (M2 du 2e avis)
const LIMITE = 'deux comptes-titres du même titulaire et du même type de contrat ne sont pas distingués (n° non gardé) : le relevé de l\'un peut prouver la position de l\'autre ; cas étroit, recoupé par l\'historique, l\'appariement, l\'ouverture lue et le solde nul';
const TITRES = { compte: T, frais: FA, banque: 'bt', plusValue: PA, cloture: CLOTURE };
const CFG = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { tit: T },
  od: { inventaire: { journal: 'OD', titres: TITRES } } };
const ANCIENNE = 'titres : relevé de portefeuille au 31/12 absent (inventé pour le test)';
const CFG_ANCIEN = { ...CFG, lignes_a_prouver: { [T]: ANCIENNE }, od: { inventaire: { journal: 'OD', titres: { compte: T, frais: FA, banque: 'bt', plusValue: PA } } } };
const ligne = (id, date, montant, preuve) => [id, 'bt', date, montant, 'L', 'tit', 'piece', 14, 'reliee', null, null, preuve];
// achat brut 100 000 + frais 200 ; vente brut 110 000 − frais 300 ; produit 10 000 (inventé)
const BQ = [ligne('l1', '2030-03-02', -100200, 'o1 doc:t'), ligne('l2', '2030-04-02', 109700, 'o2 doc:t')]; // inventé
const TA = { lu: true, cles: ['o1', 'o2', 'o3'], autresFrais: 0, operations: [{ cle: 'o1', date: '2030-03-02', frais: 200 }, { cle: 'o2', date: '2030-04-02', frais: 300 }] }; // inventé
const PAIRE = { date: '2030-04-02', cession: 'c1', vente: 'o2', achat: 'o1', montant: 10000 }; // inventé
const inv = (plusValueAppli = { lu: true, paires: [PAIRE] }, titresAppli = TA) => ({ version_code: VERSION_INVENTAIRE, pieces: [], titresAppli, plusValueAppli });
const op = (cle, date, type, quantite = '10') => ({ cle, date, type, quantite, valeur: `VALEUR INVENTEE - ${ISIN}` }); // inventé
const HIST = { lu: true, operations: [op('o1', '2030-03-02', 'ACHAT COMPTANT'), op('o2', '2030-04-02', 'VENTE COMPTANT'), op('o3', '2030-05-10', 'PAIEMENT DE COUPON', '10')] }; // inventé
const PF = (r = {}) => ({ lu: true, jeu: 'jeu:x', releve: { doc: 'doc:p', arrete: '2031-01-09', position: 'vide', contrat: 'XXCTO', titulaire: 'S.A.R.L. SOCIETE INVENTEE', aProuver: [], ...r }, autres: [], illisibles: [] }); // inventé
const BANQUE = { lignes: [], releves: [{ du: '2030-07-31', au: '2031-01-31' }] }; // inventé
const CT = (o = {}) => ({ portefeuille: PF(), historique: HIST, suivant: null, banque: BANQUE, ...o });
const SANS = 'sans données de clôture';
const OUV = { lignes: [] }; // ouverture rangée lue, sans à-nouveau du compte titres (inventé)
const jr = ({ lignes = BQ, inventaire = inv(), cfg = CFG, ct = CT(), choix = CHOIX_OK, ouverture = OUV, resoudre = RES } = {}) => journalEntite({ an: 2030, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, inventaire, choix, resoudre, ...(ouverture ? { ouverture } : {}), ...(ct === SANS ? {} : { clotureTitres: ct }) });
const jambesT = (/** @type {any} */ r) => r.journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => y.compte === T));
const statutCloture = (/** @type {any} */ r) => r.statuts.find((/** @type {any} */ s) => s.quoi === 'clôture des titres');
const montants = (/** @type {any} */ r) => r.journal.ecritures.map((/** @type {any} */ x) => [x.date, x.lignes.map((/** @type {any} */ y) => [y.compte, y.debit, y.credit])]);
const aProuverAvec = (/** @type {any} */ r, /** @type {RegExp} */ re) => {
  const s = statutCloture(r);
  assert.equal(s.statut, 'a-prouver', re.source); assert.match(s.raison, re); assert.deepEqual(s.comptes, [T]);
  assert.ok(jambesT(r).length > 0 && jambesT(r).every((y) => y.statut === 'a-prouver' && re.test(y.raison)), re.source);
};

test('PF-9 (cas réel) : position de clôture prouvée : jambes gardent prouvé ou relié, balance nulle et prouvée, dépréciation sans objet', () => {
  const r = jr();
  const s = statutCloture(r);
  assert.equal(s.statut, 'prouve'); assert.deepEqual(s.comptes, [T]);
  assert.ok(s.controles.length >= 5 && s.controles.every((/** @type {any} */ c) => c.ok === true));
  assert.ok(s.controles.some((/** @type {any} */ c) => /dépréciation sans objet/.test(c.texte)));
  assert.ok(jambesT(r).length === 5 && jambesT(r).every((y) => y.statut === 'prouve' || y.statut === 'reliee'));
  assert.equal(r.journal.balance[T].statut, 'prouve');
  assert.equal(jambesT(r).reduce((t, y) => t + y.debit - y.credit, 0), 0);
  // historique de N+1 non rangé : limite écrite dans le statut, jamais passée sous silence
  assert.match(s.limite, /transfert de titres sans espèces non visible au relevé espèces/);
  // mêmes montants qu'avec l'ancien réglage : seuls les statuts changent
  const avant = jr({ cfg: CFG_ANCIEN, ct: SANS });
  assert.deepEqual(montants(r), montants(avant));
  assert.ok(jambesT(avant).every((y) => y.statut === 'a-prouver' && y.raison === ANCIENNE));
});

test('PF-10 (piège 31/12 et délai) : arrêté au 31/12 = fenêtre vide ; 31/01 inclus ; au-delà du délai : trop loin', () => {
  const r31 = jr({ ct: CT({ portefeuille: PF({ arrete: '2030-12-31' }), banque: { lignes: [], releves: [] } }) });
  assert.equal(statutCloture(r31).statut, 'prouve');
  assert.equal(statutCloture(jr({ ct: CT({ portefeuille: PF({ arrete: '2031-01-31' }) }) })).statut, 'prouve');
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ arrete: '2031-02-01' }) }) }), /relevé arrêté trop loin de la clôture/); // inventé
  // délai lu dans le réglage, jamais dans le code
  aProuverAvec(jr({ cfg: { ...CFG, od: { inventaire: { journal: 'OD', titres: { ...TITRES, cloture: { ...CLOTURE, delai_jours: 5 } } } } }, ct: CT({ portefeuille: PF({ arrete: '2031-01-09' }) }) }), /trop loin/); // inventé
  aProuverAvec(jr({ cfg: { ...CFG, od: { inventaire: { journal: 'OD', titres: { ...TITRES, cloture: { ...CLOTURE, delai_jours: 'x' } } } } } }), /réglage de clôture des titres illisible/);
});

test('PF-11 (relevé arrêté avant la clôture, panne « donnée absente ») : aucun relevé de l\'exercice : à prouver', () => {
  aProuverAvec(jr({ ct: CT({ portefeuille: { lu: true, jeu: 'jeu:x', releve: null, autres: [] } }) }), /relevé de portefeuille arrêté après la clôture absent/);
  aProuverAvec(jr({ ct: CT({ portefeuille: { lu: false, raison: 'relevé de portefeuille non rangé' } }) }), /relevé de portefeuille non rangé/);
  aProuverAvec(jr({ ct: SANS }), /relevé de portefeuille non rangé/);
});

test('PF-12 (piège trou non couvert) : relevé espèces de la période absent ou chaîne trouée : à prouver, jamais « aucun mouvement » supposé', () => {
  aProuverAvec(jr({ ct: CT({ banque: { lignes: [], releves: [] } }) }), /trou entre la clôture et la date d'arrêté non couvert/);
  aProuverAvec(jr({ ct: CT({ banque: { lignes: [], releves: [{ du: '2030-07-31', au: '2030-12-31' }, { du: '2031-01-05', au: '2031-01-31' }] } }) }), /trou entre la clôture/); // inventé
  assert.equal(statutCloture(jr({ ct: CT({ banque: { lignes: [], releves: [{ du: '2030-07-31', au: '2030-12-31' }, { du: '2030-12-31', au: '2031-01-31' }] } }) })).statut, 'prouve'); // inventé
  aProuverAvec(jr({ ct: CT({ banque: null }) }), /trou entre la clôture/);
});

test('PF-13 (mouvement entre la clôture et l\'arrêté, M4) : une ligne du compte espèces titres datée dans la période : à prouver', () => {
  for (const date of ['2031-01-01', '2031-01-09']) aProuverAvec(jr({ ct: CT({ banque: { ...BANQUE, lignes: [{ id: 'x', date, montant: 5000 }] } }) }), /mouvement du compte espèces titres entre la clôture et la date d'arrêté/); // inventé
  // après l'arrêté : sans effet
  assert.equal(statutCloture(jr({ ct: CT({ banque: { ...BANQUE, lignes: [{ id: 'x', date: '2031-01-10', montant: 5000 }] } }) })).statut, 'prouve'); // inventé
});

test('PF-14 (piège transfert de titres sans espèces) : historique de N+1 rangé avec une opération titres dans la période : à prouver', () => {
  const suivant = (date) => ({ lu: true, luLe: '2031-01-20', operations: [op('s1', date, 'ACHAT COMPTANT')] }); // inventé
  aProuverAvec(jr({ ct: CT({ suivant: suivant('2031-01-05') }) }), /opération titres entre la clôture et la date d'arrêté/); // inventé
  const ok = statutCloture(jr({ ct: CT({ suivant: suivant('2031-01-15') }) })); // inventé
  assert.equal(ok.statut, 'prouve'); assert.equal(ok.limite, undefined);
  // historique de N+1 lu avant la date d'arrêté : limite écrite
  assert.match(statutCloture(jr({ ct: CT({ suivant: { lu: true, luLe: '2031-01-05', operations: [] } }) })).limite, /transfert de titres sans espèces/); // inventé
});

test('PF-15 (piège solde non nul) : relevé vide mais solde du compte titres non nul : contrôle faux nommé avec le sens, rien compensé', () => {
  const ta = { ...TA, operations: [TA.operations[0]] }; // frais de vente oubliés (inventé)
  const r = jr({ inventaire: inv(undefined, ta) });
  aProuverAvec(r, /solde du compte titres non nul à la clôture \(débiteur\)/);
  assert.deepEqual(montants(r), montants(jr({ inventaire: inv(undefined, ta), cfg: CFG_ANCIEN, ct: SANS })));
});

test('PF-16 (relevé non vide) : document à prouver : jambes à prouver avec la raison du document ; position non vide jamais déduite', () => {
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ position: null, aProuver: ['ligne de position non lue (format jamais vu)'] }) }) }), /ligne de position non lue/);
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ position: 'non-vide' }) }) }), /cours moyen du dernier mois non lu/);
});

test('PF-17 (achat et vente le même jour ; coupon avec quantité) : aucun ordre deviné, coupon jamais compté : prouvé', () => {
  const ops = [op('o2', '2030-04-02', 'VENTE COMPTANT'), op('o1', '2030-04-02', 'ACHAT COMPTANT'), op('o3', '2030-05-10', 'PAIEMENT DE COUPON', '10')]; // inventé
  const r = jr({ ct: CT({ historique: { lu: true, operations: ops } }) });
  assert.equal(statutCloture(r).statut, 'prouve');
});

test('PF-18 (deux achats avant une vente) : méthode de sortie non appliquée (PCG art. 221-2), montants inchangés', () => {
  const P2 = { date: '2030-05-02', cession: 'c2', vente: 'o4', achat: 'o3', montant: 500 }; // inventé
  const ops = [op('o1', '2030-03-02', 'ACHAT COMPTANT'), op('o3', '2030-03-05', 'ACHAT COMPTANT'), op('o2', '2030-04-02', 'VENTE COMPTANT'), op('o4', '2030-05-02', 'VENTE COMPTANT')]; // inventé
  const r = jr({ inventaire: inv({ lu: true, paires: [PAIRE, P2] }), ct: CT({ historique: { lu: true, operations: ops } }) });
  assert.match(statutCloture(r).raison, /méthode de sortie des titres fongibles non appliquée/);
  assert.equal(statutCloture(r).statut, 'a-prouver');
  // date d'une opération appariée non lue
  aProuverAvec(jr({ ct: CT({ historique: { lu: true, operations: [HIST.operations[1]] } }) }), /date d'une opération appariée non lue/);
  aProuverAvec(jr({ ct: CT({ historique: { lu: false, operations: [] } }) }), /historique du compte-titres de l'exercice non lu/);
});

test('PF-19 (appariement unique non prouvé, M3) : raison de l\'appariement reprise, jamais un nouveau calcul de position', () => {
  aProuverAvec(jr({ inventaire: inv({ lu: false, raison: 'achat non apparié (inventé)' }) }), /appariement des achats et ventes non prouvé : achat non apparié/);
  aProuverAvec(jr({ inventaire: { version_code: 'autre', pieces: [] } }), /appariement des achats et ventes/);
});

test('PF-20 (position d\'ouverture) : à-nouveau du compte titres non nul : quantité d\'ouverture non lue ; nul : ouverture nulle', () => {
  const j = (an) => ({ ecritures: [...(an ? [{ origine: 'ouverture', lignes: [{ compte: T, debit: an, credit: 0 }, { compte: '120000', debit: 0, credit: an }] }] : []), { origine: 'od', lignes: [{ compte: T, debit: 0, credit: an }, { compte: '471000', debit: an, credit: 0 }] }] });
  const base = { an: 2030, T: TITRES, pva: { lu: true, paires: [] }, d: CT({ historique: { lu: true, operations: [] } }), regle: CHOIX_OK[0], ouverture: true, resoudre: RES };
  const ko = clotureTitres({ ...base, j: j(500) }); // inventé
  assert.equal(ko.ok, false); assert.match(ko.raison, /quantité d'ouverture non lue/);
  assert.equal(clotureTitres({ ...base, j: j(0) }).ok, true);
  assert.equal(RAISONS_CLOTURE.ouverture, ko.raison);
});

test('PF-21 (Chelsy et entités sans réglage de clôture) : journal identique avec ou sans données de clôture ; version journal-5', () => {
  const a = jr({ cfg: CFG_ANCIEN, ct: SANS }), b = jr({ cfg: CFG_ANCIEN, ct: CT() });
  assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)));
  assert.ok(!a.statuts.some((/** @type {any} */ s) => s.quoi === 'clôture des titres'));
  assert.equal(VERSION_JOURNAL, 'journal-17');
});

test('PF-22 : réglage réel de l\'entité : clé du compte titres retirée de lignes_a_prouver seulement avec le réglage de clôture', () => {
  const J = JSON.parse(fs.readFileSync(path.join(RACINE, 'config/journal-entites.json'), 'utf8'));
  for (const [nom, c] of Object.entries(/** @type {Record<string, any>} */ (J.entites))) {
    const t = c.od && c.od.inventaire && c.od.inventaire.titres;
    if (t && t.cloture) {
      assert.ok(!Object.hasOwn(c.lignes_a_prouver || {}, String(t.compte)), nom);
      assert.ok(Number.isInteger(t.cloture.delai_jours) && t.cloture.delai_jours >= 0, nom);
      assert.ok(entreeDe(nom, t.cloture.entree) && entreeDe(nom, t.cloture.entree).couverture === 'arrete', nom);
      assert.ok(entreeDe(nom, t.cloture.historique), nom);
      for (const art of ['221-2', '221-6', '222-1']) assert.ok(String(t.cloture._source).includes(art), art);
    }
  }
  assert.equal(nomJeuDocuments('FCI', 'portefeuille'), 'documents-fci-portefeuille');
});

test('PF-23 : historique de l\'exercice suivant tiré du jeu de l\'exercice (annuelDuJeu) : jamais une entrée « arrete », jeu absent = null', async () => {
  const faits = creerFaits(stockageMemoire());
  assert.equal(await annuelDuJeu(2030, 'FCI', 'titres', faits, 2031), null);
  const { faits: f2 } = await ranger({ a: releve() }, [fichier('a', '2031-01-09 - Releve de portefeuille titres au 09-01-2031 - CA - FCI.pdf')]);
  assert.equal(await annuelDuJeu(2030, 'FCI', 'portefeuille', f2), null);
});

test('PF-24 (51t) : délai réel de l\'entité : relevé arrêté au 31 janvier de N+1 admis, au 1er février trop loin', () => {
  const J = JSON.parse(fs.readFileSync(path.join(RACINE, 'config/journal-entites.json'), 'utf8'));
  const reel = J.entites.FCI.od.inventaire.titres.cloture;
  // délai réel ; rattachement du relevé inventé (le relevé de test n'est pas celui de l'entité)
  const cfg = { ...CFG, od: { inventaire: { journal: 'OD', titres: { ...TITRES, cloture: { ...reel, contrat: CLOTURE.contrat, titulaire: CLOTURE.titulaire } } } } };
  assert.equal(statutCloture(jr({ cfg, ct: CT({ portefeuille: PF({ arrete: '2031-01-31' }) }) })).statut, 'prouve'); // inventé
  aProuverAvec(jr({ cfg, ct: CT({ portefeuille: PF({ arrete: '2031-02-01' }) }) }), /relevé arrêté trop loin de la clôture/); // inventé
});

// ---------- avis de règle « non » du 28/12/2026 (G1, M1, M2, M3, F1-F4) ----------
test('PF-25 (M1, piège relevé d\'un autre contrat ou d\'un autre titulaire rangé sous le bon nom) : écarté avec sa raison, clôture à prouver', () => {
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ contrat: 'YYCTO' }) }) }), /relevé de portefeuille écarté : type de contrat imprimé différent/); // inventé
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ titulaire: 'S.A.R.L. AUTRE INVENTEE' }) }) }), /relevé de portefeuille écarté : titulaire imprimé différent/); // inventé
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ titulaire: 'SOCIETE INVENTEE' }) }) }), /relevé de portefeuille écarté : titulaire imprimé différent/); // inventé (forme absente)
  aProuverAvec(jr({ ct: CT({ portefeuille: PF({ titulaire: null }) }) }), /relevé de portefeuille écarté : titulaire imprimé différent/);
  // même nom à la ponctuation, à la casse et aux accents près (normaliserNom) : rattaché
  assert.equal(statutCloture(jr({ ct: CT({ portefeuille: PF({ titulaire: 'sarl Société  Inventée' }) }) })).statut, 'prouve'); // inventé
  // réglage sans valeur de rattachement, ou référence de config sans valeur : jamais un rattachement par le seul nom du fichier
  for (const sans of ['contrat', 'titulaire']) {
    const { [sans]: _x, ...cl } = CLOTURE;
    aProuverAvec(jr({ cfg: { ...CFG, od: { inventaire: { journal: 'OD', titres: { ...TITRES, cloture: cl } } } } }), /rattachement du relevé au compte-titres illisible/);
  }
  aProuverAvec(jr({ resoudre: () => null }), /rattachement du relevé au compte-titres illisible/);
  aProuverAvec(jr({ cfg: { ...CFG, od: { inventaire: { journal: 'OD', titres: { ...TITRES, cloture: { ...CLOTURE, titulaire: 'Société Inventée' } } } } } }), /rattachement du relevé au compte-titres illisible/); // inventé : un nom écrit n'est pas une référence
  // du texte au journal : relevé d'un autre titulaire rangé (nom de fichier conforme) : écarté, jamais le n° gardé
  const f = faitsRelevePortefeuille({ texte: releve().replace('SOCIETE INVENTEE', 'AUTRE INVENTEE'), octetsSha: sha('pdf2'), nom: '2031-01-09 - n.pdf', id: 'i' }); // inventé
  assert.deepEqual(f.aProuver, []);
  assert.equal(lecturePortefeuille(f.faits).titulaire, 'S.A.R.L. AUTRE INVENTEE'); // inventé
  assert.ok(!JSON.stringify(f.faits).includes('99999999999'));
});

test('PF-26 (garde, lot FCI-78-titres-garde-1, F2) : verdict « pro » exigé d\'abord, puis passage PCG art. 1021-3 recopié ; passage_l123_12 n\'est plus lu ; montants identiques', () => {
  const R = CHOIX_OK[0], sans1021 = R.passage.replace(PCG_1021_3 + ' ', '');
  assert.notEqual(sans1021, R.passage);
  for (const v of [undefined, '', 'non', 'Pro', ' pro ', 'pro sans effet']) {
    const { verdict: _v, ...sans } = R;
    const r = jr({ choix: [v === undefined ? sans : { ...sans, verdict: v }] });
    aProuverAvec(r, /sans verdict « pro »/); assert.deepEqual(montants(r), montants(jr()));
  }
  aProuverAvec(jr({ choix: [] }), /sans verdict « pro »/); // règle absente du journal des choix
  // F2 : sans « pro », la même raison même quand le délai du réglage est illisible
  const base = { an: 2030, pva: { lu: true, paires: [] }, d: CT({ historique: { lu: true, operations: [] } }), j: { ecritures: [] }, ouverture: true, resoudre: RES };
  assert.equal(clotureTitres({ ...base, T: { ...TITRES, cloture: { ...CLOTURE, delai_jours: -1 } }, regle: { ...R, verdict: '' } }).raison, RAISONS_CLOTURE.verdict);
  assert.equal(clotureTitres({ ...base, T: { ...TITRES, cloture: { ...CLOTURE, delai_jours: -1 } }, regle: R }).raison, RAISONS_CLOTURE.reglage);
  // passage sans 1021-3, vide, guillemets vides, « non vérifié », autre article sous le même texte
  for (const p of [sans1021, '', '   ', `PCG art. 1021-3 : «  » ${sans1021}`, `PCG art. 1021-3 : « non vérifié (à recopier) » ${sans1021}`, R.passage.replace('PCG art. 1021-3 :', 'C. com. art. L123-12 :'), R.passage.replace('PCG art. 1021-3 : « ', 'PCG art. 1021-3 : ')]) {
    const r = jr({ choix: [{ ...R, passage: p }] });
    aProuverAvec(r, /texte d'inventaire \(PCG art\. 1021-3\) absent du passage de la règle/); assert.deepEqual(montants(r), montants(jr()));
  }
  // ancien champ rempli seul : aucun effet (le champ n'est plus lu)
  aProuverAvec(jr({ choix: [{ ...R, verdict: '', passage: sans1021, passage_l123_12: '« Texte inventé pour le test. »' }] }), /sans verdict « pro »/); // inventé
  aProuverAvec(jr({ choix: [{ ...R, passage: sans1021, passage_l123_12: '« Texte inventé pour le test. »' }] }), /PCG art\. 1021-3/); // inventé
  assert.equal(statutCloture(jr()).statut, 'prouve');
  // config réelle du dépôt (règle « pro », passage PCG recopié, sans champ passage_l123_12) : prouvé, montants identiques
  const r = journalEntite({ an: 2030, cfg: CFG, classement: { colonnes: COL, compteurs: { lignes: BQ.length }, lignes: BQ }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, inventaire: inv(), ouverture: OUV, clotureTitres: CT(), resoudre: RES });
  assert.equal(statutCloture(r).statut, 'prouve');
  assert.ok(!('passage_l123_12' in REGLE_REELLE));
  assert.deepEqual(montants(r), montants(jr()));
});

test('PF-27 (F1) : ouverture non lue (ni ouverture rangée ni FEC de l\'exercice précédent) : à prouver, jamais « aucun à-nouveau » sans rien vérifier', () => {
  aProuverAvec(jr({ ouverture: null }), /ouverture non lue/);
  const base = { an: 2030, T: TITRES, pva: { lu: true, paires: [] }, d: CT({ historique: { lu: true, operations: [] } }), regle: CHOIX_OK[0], j: { ecritures: [] }, resoudre: RES };
  assert.match(clotureTitres({ ...base, ouverture: false }).raison, /ouverture non lue/);
  assert.equal(clotureTitres({ ...base, ouverture: true }).ok, true);
});

test('PF-28 (F2, F3) : preuve : chaîne des soldes citée ; relevé à date d\'arrêté illisible listé, jamais choisi', () => {
  const s = statutCloture(jr({ ct: CT({ portefeuille: { ...PF(), illisibles: ['doc:z'] } }) }));
  assert.equal(s.statut, 'prouve');
  assert.ok(s.controles.some((/** @type {any} */ c) => /chaîne des soldes/.test(c.texte) && /releves\.js/.test(c.texte)));
  assert.ok(s.controles.some((/** @type {any} */ c) => /1 relevé\(s\) à date d'arrêté illisible/.test(c.texte)));
});

test('PF-29 (F3, rangement) : relevé sans date d\'arrêté lisible rendu dans « illisibles » par portefeuilleControle', async () => {
  const { faits } = await ranger({ a: releve(), b: releve({ arrete: '31/02/2031' }) }, [fichier('a', '2031-01-09 - Releve de portefeuille titres au 09-01-2031 - CA - FCI.pdf'), fichier('b', '2031-01-08 - Releve de portefeuille titres au 08-01-2031 - CA - FCI.pdf')]); // inventé
  const p = await portefeuilleControle(2030, 'FCI', 'portefeuille', faits);
  assert.equal(p.releve.arrete, '2031-01-09'); assert.equal(p.illisibles.length, 1);
});

test('PF-30 (M2, M3, F4 ; FCI-78-titres-garde-1) : texte de la règle = ce que fait le code ; inventaire sur le PCG art. 1021-3 et 112-1 ; L123-12 cité par son numéro seulement ; limite des deux comptes-titres aux trois endroits', () => {
  const r = REGLE_REELLE;
  for (const x of ['01/01/N+1', 'date de valeur', 'non contrôlée', 'ouverture lue', 'ouverture rangée ou FEC de N-1', 'type de contrat', 'titulaire', 'jamais le nom du fichier seul', 'choix d\'expert', 'verdict « pro »', 'PCG art. 1021-3', LIMITE]) assert.ok(r.choix.includes(x), x);
  for (const x of ['PCG art. 1021-3', '112-1', '222-1', '221-6', '221-2', 'C. com. art. L123-12', 'non utilisé comme fondement', 'choix d\'expert', 'copie', '89b2f8c3f507619c2b29da9e33f02f5c566586358d095fca3f302a569ffa923b']) assert.ok(r.source.includes(x), x);
  for (const x of ['PCG art. 1021-3 : « ', 'PCG art. 112-1 : « ', 'art. 222-1', 'art. 221-2', 'art. 221-6', 'coût d’achat moyen pondéré', 'au cours moyen du dernier mois']) assert.ok(r.passage.includes(x), x);
  assert.ok(!/non vérifié|à recopier/.test(`${r.choix} ${r.source} ${r.passage}`));
  assert.ok(!r.passage.includes('L123-12'), 'L123-12 jamais dans le passage');
  assert.ok(!('passage_l123_12' in r));
  assert.ok(!/\/mnt\/|OneDrive|Juridique/.test(r.source), 'F1 : copie citée par son nom et sa sha256, sans chemin');
  assert.ok(!/empreinte du n°|compte_sha256/.test(JSON.stringify(r)));
  // tableau des choix : non_couvert avec la limite, le titulaire lu et la garde, sans l'ancienne garde
  const L = JSON.parse(fs.readFileSync(path.join(RACINE, 'tests/regles-choix.json'), 'utf8')).choix.find((/** @type {any} */ c) => c.id === 'fci-titres-cloture-releve');
  const nc = L.non_couvert.join(' ');
  for (const x of [LIMITE, 'type de contrat et titulaire lus', 'garde : verdict « pro » et passage PCG 1021-3 (PF-26, PF-31)']) assert.ok(nc.includes(x), x);
  assert.ok(!/empreinte du n°|passage_l123_12|L123-12/.test(nc));
  // réglage réel : rattachement par le type de contrat et le titulaire (référence au nom de l'entité déjà en config), jamais le n° ni son empreinte
  const C = JSON.parse(fs.readFileSync(path.join(RACINE, 'config/journal-entites.json'), 'utf8')).entites.FCI.od.inventaire.titres.cloture;
  assert.equal(C.regle, 'fci-titres-cloture-releve'); assert.match(C.contrat, /^[A-Z][A-Z0-9]*$/);
  assert.ok(!('compte_sha256' in C)); assert.ok(!/compte_sha256|empreinte du n°/.test(C._source));
  assert.ok(C._source.includes(LIMITE)); assert.ok(C._source.includes('PCG art. 1021-3'));
  assert.ok(!/passage_l123_12|L123-12 : à recopier|texte L123-12 à recopier/.test(C._source));
  assert.equal(C.titulaire.ref, 'fci.json:identite.nom'); assert.ok(refConfig(C.titulaire.ref)); assert.equal(typeof C.titulaire.forme, 'string');
  assert.ok(!/\d{9,}|[0-9a-f]{64}/.test(JSON.stringify(C)));
});

test('PF-31 (M4, M5, FCI-78-titres-garde-1) : passage de la règle réelle = recopie du PCG octet pour octet ; retouche ⇒ empreinte changée ; verdict « pro » d\'un expert-comptable, rapport présent', () => {
  const r = REGLE_REELLE;
  assert.ok(r.passage.startsWith(`${PCG_1021_3} ${PCG_112_1} PCG art. 222-1 : « `), 'passage = 1021-3 puis 112-1 puis 222-1, mot pour mot');
  assert.equal([...`${PCG_1021_3}${PCG_112_1}`].filter((c) => c === '\u2019').length, 1);
  assert.ok(PCG_112_1.includes('l\u2019annexe')); assert.ok(!PCG_1021_3.includes('\u2019'));
  // l'empreinte du choix (tableau des choix) casse à toute retouche du passage : nouvel avis exigé
  const L = JSON.parse(fs.readFileSync(path.join(RACINE, 'tests/regles-choix.json'), 'utf8')).choix.find((/** @type {any} */ c) => c.id === 'fci-titres-cloture-releve');
  assert.equal(empreinteChoix(r), L.empreinte);
  assert.notEqual(empreinteChoix({ ...r, passage: r.passage.replace('l\u2019annexe', 'l\'annexe') }), L.empreinte);
  assert.notEqual(empreinteChoix({ ...r, passage: r.passage.replace(PCG_1021_3 + ' ', '') }), L.empreinte);
  // verdict « pro » d'un expert-comptable différent de l'auteur, rapport commité avec sa ligne
  assert.equal(r.verdict, 'pro');
  assert.equal(r.relecteur, 'expert-comptable indépendant expert règle titres-garde 29/12');
  assert.notEqual(r.relecteur, r.auteur);
  assert.equal(r.rapport, 'docs/lots/LOT-FCI-78-titres-garde-1-regle.md');
  const rap = fs.readFileSync(path.join(RACINE, r.rapport), 'utf8');
  assert.equal(rap.split('\n')[0], 'Verdict : pro');
  assert.ok(rap.split('\n').includes(`Choix fci-titres-cloture-releve : pro (expert-comptable, ${r.relecteur})`));
  for (const x of [r.choix, r.source, r.passage, 'Première année : 2025']) assert.ok(rap.includes(x));
});

test('PF-32 (F3, MOYEN 5 de la relecture de portefeuille-1) : deux paires le même jour (ordre de la journée non imprimé) : méthode de sortie non appliquée, montants inchangés', () => {
  const P1 = { ...PAIRE, date: '2030-04-02', achat: 'o1', vente: 'o2' }, P2 = { date: '2030-04-02', cession: 'c2', vente: 'o4', achat: 'o3', montant: 500 }; // inventé
  const ops = [op('o1', '2030-04-02', 'ACHAT COMPTANT'), op('o2', '2030-04-02', 'VENTE COMPTANT'), op('o3', '2030-04-02', 'ACHAT COMPTANT'), op('o4', '2030-04-02', 'VENTE COMPTANT')]; // inventé
  const r = jr({ inventaire: inv({ lu: true, paires: [P1, P2] }), ct: CT({ historique: { lu: true, operations: ops } }) });
  aProuverAvec(r, /méthode de sortie des titres fongibles non appliquée/);
  assert.deepEqual(montants(r), montants(jr({ inventaire: inv({ lu: true, paires: [P1, P2] }), ct: CT({ historique: { lu: true, operations: ops } }), choix: [] })));
});
