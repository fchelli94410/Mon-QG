import test from 'node:test';
import assert from 'node:assert/strict';

// Le dossier est en « type: module » : les fichiers du navigateur s'accrochent à globalThis.
await import('../public/compta-ui.js');
await import('../public/compta-papiers.js');
const ui = globalThis.ComptaUI;
const papiers = globalThis.ComptaVues.papiers;
const listes = globalThis.ComptaVues.papiersListes;
await import('../public/compta-comptable.js');
const comptable = globalThis.ComptaVues.comptable;
const texte = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
// Chiffre affiché dans la tuile k (D62).
const tuile = (h, k) => (new RegExp(`data-pap="${k}"[^>]*><b[^>]*>([^<]*)</b>`).exec(h) || [])[1];
// Contenu de la liste ouverte par la tuile k.
const listeDe = (h, k) => (new RegExp(`data-pap-liste="${k}"[^>]*>([\\s\\S]*?)(?=<div class="pap-l"|<details class="pap-plus"|$)`).exec(h) || [])[1] || '';

// Extraits minimaux de la forme réelle d'etat_lmnp / etat_gestion (valeurs fictives, années inventées).
const LMNP = {
  annee: 2031, calcule_le: '2031-12-09T03:11:19.868Z',
  total: { ok: 232, manque: 3, a_verifier: 0, a_venir: 33, introuvable: 4, a_classer: 2 },
  manquants: [
    { document: 'Justificatifs des dépenses', periode: '2031-01', libelle: 'janv. (2)', ou: 'factures', debits: [{ cle: 'A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: '', compte: 'Banque A' }, { cle: 'B|2031-01-12|100,00', date: '2031-01-12', montant: 100, libelle: 'Prlv Syndic / Appel 1', compte: 'Banque B' }] },
    { document: 'Justificatifs des dépenses', periode: '2031-03', libelle: 'mars (1)', ou: 'factures', debits: [{ cle: 'C|2031-03-02|500,00', date: '2031-03-02', montant: 500, libelle: ' / Ref 1', compte: 'Banque B' }] },
    { document: 'Relevé banque <X>', periode: '2031', libelle: 'à jour au 26/10', ou: 'appli', debits: [] },
  ],
  a_classer: [{ bien: 'Bien A', fichier: 'Facture A.pdf' }, { bien: 'Bien B', fichier: 'Facture B.pdf' }],
  doublons: [{ id: 'ID1', cle: 'fic|ID1', fichier: 'X.pdf', fournisseur: 'Fourn', montant: '169,25 €', statut: 'doublon possible', doublon_de: { nom: 'Y.pdf' } }, { fichier: 'Z.pdf', statut: 'doublon' }],
  banque: {
    total: 40, parStatut: { 'justifié': 10, 'décidé': 5, 'sans facture': 22, 'à justifier': 3 },
    enRetard: [{ cle: 'A|2031-01-08|15,88', date: '2031-01-08', montant: 15.88, libelle: 'Assurance habitation / x', statut: 'à justifier', compte: 'Banque A' }],
    moisManquants: ['2031-02', '2031-10'],
    comptesManquants: [{ compte: 'Banque C', mois: ['2031-02'] }, { compte: 'Banque D', mois: ['2031-10'], partiels: { '2031-10': { lu: [['2031-10-01', '2031-10-26']], manque: [['2031-10-27', '2031-10-31']] } } }],
    nonLus: [{ compte: 'Banque C', nom: 'r1.pdf' }, { compte: 'Banque E', nom: 'r3.pdf' }],
    etat: 'contrôle impossible', raison: 'relevé 2031-02 absent',
    entrees: { total: 30, classees: 20, questions: [{ date: '2031-01-02', montant: 217.33, libelle: 'Virement' }, { date: '2031-02-02', montant: 10, libelle: 'Virement' }] },
  },
};
const FCI = {
  annee: 2031,
  total: { ok: 77, manque: 12, a_verifier: 7, a_venir: 18, introuvable: 0, a_classer: 5 },
  manquants: [
    ...['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'].map((m) => ({ groupe: 'Factures', document: 'Factures et justificatifs du mois', periode: `2031-${m}`, libelle: 'x', ou: 'factures du mois' })),
    { document: 'Échéancier Urssaf', periode: '2031', libelle: '2031', ou: 'urssaf.fr' },
    { document: 'Avis de couponnement', periode: '2031-10', libelle: 'oct.', ou: 'compte-titres' },
  ],
  a_classer: [{ groupe: 'Banque', fichier: 'Attestation.pdf' }],
  banque: {
    total: 20, parStatut: { 'justifié': 2, 'décidé': 1, 'sans facture': 12, 'à justifier': 5 },
    moisManquants: [], comptesManquants: [], etat: 'bloquant',
    aJustifier: [
      { cle: 'banque|512001|2031-01-05|46.14', date: '2031-01-05', montant: 46.14, libelle: 'Prlv Assureur / contrat', compte: '512001', sens: 'debit' },
      { cle: 'banque|512001|2031-08-10|2409.60', date: '2031-08-10', montant: 2409.6, libelle: 'Virement Web Fournisseur', compte: '512001', sens: 'debit' },
      { date: '2031-09-01', montant: 1, libelle: 'Frais', compte: '512001', sens: 'debit' },
      { date: '2031-09-02', montant: 999, libelle: 'Entrée', compte: '512001', sens: 'credit' },
    ],
    facturesDevise: [{ fichier: 'Notion.pdf', devise: 'USD', statut: 'manque', raison: 'aucun débit proche' }, { fichier: 'Ok.pdf', statut: 'trouvé' }],
    entrees: { total: 58, classees: 33, questions: [{ date: '2031-01-09', montant: 12.23, libelle: 'Ristourne' }] },
    generique: { mois: { '2031-01': { couvert: true }, '2031-04': { couvert: true }, '2031-12': { couvert: false } } },
  },
  fiches_pieces: { an: 2031, lisibles: 309, avec_fiche: 309 },
};
const PERSO = {
  annee: 2031,
  total: { ok: 7, manque: 0, a_verifier: 0, a_venir: 8, introuvable: 0, a_classer: 9 },
  manquants: [], a_classer: [{ groupe: 'Impôts', fichier: 'Axa.pdf' }],
  documents_impot_a_lire: [{ nom: 'a.pdf', an: 2022 }, { nom: 'b.pdf', an: 2025 }, { nom: 'c.pdf', an: 2021 }],
  banque: { total: 690, parStatut: { 'justifié': 0, 'décidé': 83, 'sans facture': 607, 'à justifier': 0 }, moisManquants: ['2031-02'], comptesManquants: [{ compte: 'Banque N', mois: ['2031-01', '2031-02', '2031-03'] }], nonLus: [], aJustifier: [], voirLmnp: { total: 258, aJustifier: 75, enRetard: 68 }, etat: 'contrôle impossible' },
};
const CHELSY = {
  annee: 2031,
  total: { ok: 24, manque: 0, a_verifier: 0, a_venir: 19, introuvable: 0, a_classer: 1 },
  manquants: [],
  a_classer: ['2031-01-12 - Tarification.pdf'],
  doublons: [{ fournisseur: 'ETHICA', montant: '3434,91 €', date: '2031-09-08', statut: 'doublon possible' }], // inventé
  banque: { moisManquants: [], comptesManquants: [], aJustifier: [], facturesDevise: [{ fichier: 'Relevé de factures.pdf', devise: 'USD', statut: 'manque' }] },
  fiches_pieces: { lisibles: 238, avec_fiche: 238, sans_fiche: 0 },
};

test('papiers lmnp : recherche, gestes, 3 chiffres égaux à leurs listes', () => {
  const h = papiers({ id: 'lmnp', nom: 'L' }, LMNP, ui);
  assert.match(h, /<a href="\/pieces\?domaine=lmnp"/);
  assert.match(h, /data-action="scanner"/);
  assert.match(h, /data-action="deposer"/);
  assert.match(h, /au 09\/12/);
  // 1 case sans lignes de relevé + 2 relevés (Banque C févr., Banque D oct.) + 2 mal lus = 5
  assert.equal(tuile(h, 'manquants'), '5');
  assert.equal(tuile(h, 'doublons'), '1');
  assert.equal(tuile(h, 'depenses'), '3');
  const L = listes({ id: 'lmnp' }, LMNP);
  assert.equal(L.manquants.cases.length + L.manquants.releves.length + L.manquants.malLus.length, L.manquants.n);
  assert.equal(L.depenses.liste.length, L.depenses.n);
  const m = texte(listeDe(h, 'manquants'));
  assert.match(m, /Relevé banque &lt;X&gt;|Relevé banque <X>/);
  assert.ok(!/Justificatifs des dépenses/.test(m), 'justificatifs de dépenses comptés au 3e chiffre, pas au 1er');
  assert.match(m, /Relevé Banque C février/); // C2 (lot D66) : mois en toutes lettres, regroupés
  assert.match(m, /Relevé Banque D du 27\/10 au 31\/10/);
  assert.match(m, /Relevé mal lu · Banque E redéposer un relevé lisible détail r3/); // C2 : nom du fichier replié sous « détail »
  assert.match(listeDe(h, 'manquants'), /data-action="deposer"/);
  const dp = texte(listeDe(h, 'depenses'));
  assert.match(dp, /somme des 3 lignes −615,88 €/);
  assert.match(dp, /Assurance habitation/, 'libellé vide repris de la même ligne (même clé) dans enRetard');
  assert.match(dp, /Ref 1/, 'libellé commençant par « / » : premier morceau non vide');
  assert.match(listeDe(h, 'depenses'), /data-pap-dec="perso" data-pap-ent="lmnp" data-pap-an="2031" data-pap-cle="A\|2031-01-08\|15,88"/);
  assert.doesNotMatch(listeDe(h, 'depenses'), /data-pap-dec="sansfacture"/, 'pas de décision « sans facture » pour la location meublée (aucune route)');
  const db = listeDe(h, 'doublons');
  assert.match(db, /op=pieces-ouvrir&amp;id=ID1|op=pieces-ouvrir&id=ID1/);
  assert.match(db, /data-pap-dec="doublon"[^>]*data-pap-cle="fic\|ID1"/);
  assert.doesNotMatch(db, /data-pap-dec="pasdoublon"/); assert.match(db, /data-pap-non="1"[^>]*>Non, 2 papiers différents/);
  assert.ok(!db.includes('>Z<'), 'doublon sûr (déjà compté une fois) non montré');
  // D103 tour 3 : la 1re liste à traiter (manquants ici) est ouverte d'office, les autres fermées
  assert.doesNotMatch(h, /data-pap-liste="manquants" hidden/, '1re liste ouverte au départ');
  assert.match(h, /data-pap-liste="doublons" hidden/, 'autres listes fermées');
});

test('plus de détails : contrôle, mois après mois, entrées, toutes les lignes, cases, à classer (repliés)', () => {
  const h = papiers({ id: 'lmnp', nom: 'L' }, LMNP, ui);
  assert.match(h, /<details class="pap-plus">/);
  const d = texte(h.slice(h.indexOf('pap-plus')));
  assert.match(d, /Contrôle des relevés : contrôle impossible pourquoi relevé févr\. 2031 absent/); // C2 : raison repliée sous « pourquoi »
  assert.match(d, /Mois après mois/);
  assert.match(d, /Mars .*1 sans papier/);
  assert.match(d, /Entrées d’argent à expliquer 2/);
  assert.match(d, /somme des 2 lignes à expliquer \+227,33 €/);
  assert.match(d, /Toutes les lignes du relevé 40/);
  assert.match(d, /pas besoin de facture \(règle\) 22/);
  assert.match(d, /232 reçues · 3 en manque/);
  assert.match(d, /Facture A/);
});

test('société : décisions perso et sans facture par la route gestion, crédits ignorés, clé absente = ancienne page', () => {
  const h = papiers({ id: 'fci', nom: 'F' }, FCI, ui);
  assert.equal(tuile(h, 'manquants'), '12');
  assert.equal(tuile(h, 'doublons'), '0');
  assert.equal(tuile(h, 'depenses'), '3');
  assert.match(texte(listeDe(h, 'manquants')), /Factures et justificatifs du mois \(10 mois\) Factures · janvier à octobre/);
  const dp = listeDe(h, 'depenses');
  assert.match(dp, /data-pap-dec="sansfacture" data-pap-ent="fci"/);
  assert.match(dp, /data-pap-dec="perso" data-pap-ent="fci"/);
  assert.match(dp, /data-action="ancien"/, 'ligne sans clé : ancienne page');
  assert.ok(!/999,00/.test(texte(dp)), 'une entrée (crédit) n’est pas une dépense');
  assert.match(h, /Factures en devise sans débit trouvé · 1/);
  assert.match(h, /309 sur 309/);
  assert.equal(globalThis.ComptaVues.papiersDecisions.sansfacture.startsWith('sans facture'), true);
});

test('perso : dépenses traitées avec la location meublée, relevés manquants comptés par mois', () => {
  const h = papiers({ id: 'perso', nom: 'P' }, PERSO, ui);
  assert.equal(tuile(h, 'depenses'), '75');
  assert.match(listeDe(h, 'depenses'), /data-ent="lmnp"/);
  assert.equal(tuile(h, 'manquants'), '3');
  assert.match(texte(listeDe(h, 'manquants')), /Relevés \(3\) Banque N janvier à mars/);
  const pc = comptable({ id: 'perso', nom: 'P' }, PERSO, ui); // D57 : impôts dans Bilan comptable
  assert.match(pc, /Papiers d’impôts à relire · 3/);
  assert.match(pc, /revenus 2021 à 2025/);
  assert.doesNotMatch(h, /Papiers d’impôts/);
});

test('chelsy : doublon sans clé = réponse dans l’ancienne page, à classer en texte', () => {
  const c = papiers({ id: 'chelsy', nom: 'C' }, CHELSY, ui);
  assert.equal(tuile(c, 'doublons'), '1');
  assert.match(c, /<div class="s">8 sept\. 2031<\/div><div class="s">ETHICA · 3 434,91 €/); // D106 (P2) : date en français, à part ; D108 (L3) : espace des milliers // inventé
  assert.doesNotMatch(listeDe(c, 'doublons'), /data-pap-dec/);
  assert.match(c, /2031-01-12 - Tarification/);
  assert.equal(tuile(c, 'manquants'), '0');
});

test('champ absent : « à vérifier », jamais un 0 inventé ; rien ne plante', () => {
  for (const d of [{}, null, undefined, { total: {}, banque: null, manquants: null }]) {
    const h = papiers({ id: 'fci' }, d, ui);
    assert.match(h, /href="\/pieces(\?domaine=[a-z]+)?"/);
    assert.equal(tuile(h, 'manquants'), 'à vérifier');
    assert.equal(tuile(h, 'depenses'), 'à vérifier');
    assert.ok(!/NaN|undefined/.test(h));
  }
  assert.equal(tuile(papiers({ id: 'x' }, {}, ui), 'doublons'), 'à vérifier');
  // catalogue lu mais état des relevés absent : à vérifier (les relevés manquants ne sont pas comptés pour 0)
  assert.equal(tuile(papiers({ id: 'x' }, { total: {}, manquants: [], banque: { aJustifier: [] } }, ui), 'manquants'), 'à vérifier');
  assert.equal(tuile(papiers({ id: 'x' }, { total: {}, manquants: [], banque: { aJustifier: [] } }, ui), 'depenses'), '0');
});

test('texte venu des données échappé', () => {
  const d = { annee: 2031, total: {}, manquants: [{ document: '<b>x</b>', periode: '2031-01' }], banque: { etat: '<b>x</b>', comptesManquants: [{ compte: '<i>c</i>', mois: ['2031-01'] }], moisManquants: ['2031-01'], aJustifier: [{ cle: 'banque|512001|2031-01-01|1.00"><x', date: '2031-01-01', montant: 1, libelle: '<script>', compte: '<u>' }] } };
  const h = papiers({ id: 'fci' }, d, ui);
  assert.ok(!/<script>|<i>c<\/i>|<b>x<\/b>|<u>|"><x/.test(h));
});

test('lignes mal lues : montant marqué à vérifier sur le relevé', () => {
  const d = { annee: 2026, total: {}, manquants: [], calcule_le: '2026-12-09T10:00:00Z', banque: { moisManquants: [], comptesManquants: [], aJustifier: [{ cle: 'k1', date: '2026-11-02', montant: 10, libelle: 'X' }, { cle: 'k2', date: '2026-11-03', montant: 5, libelle: 'Y' }], enRetard: [{ cle: 'k1', date: '2026-11-02', montant: 10, question: 'ligne du relevé mal lue' }], generique: { mois: { '2026-11': { couvert: false }, '2026-12': { couvert: false } } } } };
  const h = papiers({ id: 'x', nom: 'X' }, d, ui), t = texte(listeDe(h, 'depenses'));
  assert.match(t, /Ligne mal lue/);
  assert.match(t, /montant à vérifier sur le relevé/);
  assert.match(texte(h), /Nov\. relevé manquant · 2 sans papier, dont 1 mal lue/);
  // relevé de novembre (mois fini, non lu) compté dans les papiers manquants ; décembre (en cours) non
  assert.equal(tuile(h, 'manquants'), '1');
  assert.match(texte(listeDe(h, 'manquants')), /Relevé · compte non précisé novembre/);
});

test('lecture des papiers : papiers de locataire et illisibles comptés à part, total recoupé', () => {
  const h = papiers({ id: 'x', nom: 'X' }, { fiches_pieces: { lisibles: 972, avec_fiche: 911, sans_fiche: 17, proteges: 43, illisibles: 1 } }, ui);
  const t = texte(h);
  assert.match(t, /911 sur 928/);
  assert.match(t, /17 sans fiche · 43 papiers de locataire \(jamais lus\) · 1 illisible/);
  assert.doesNotMatch(t, /total à vérifier/);
});

test('lecture des papiers : un nombre absent n’est jamais pris pour 0', () => {
  const t = texte(papiers({ id: 'x', nom: 'X' }, { fiches_pieces: { lisibles: 10, avec_fiche: 10 } }, ui));
  assert.doesNotMatch(t, /0 sans fiche/);
  assert.match(t, /à vérifier/);
});

test('liste ouverte gardée au nouveau rendu (relecture en direct)', () => {
  globalThis.ComptaVues._papOuvert = 'depenses';
  try {
    const h = papiers({ id: 'fci' }, FCI, ui);
    assert.match(h, /data-pap-liste="depenses">/);
    assert.match(h, /data-pap-liste="manquants" hidden/);
  } finally { globalThis.ComptaVues._papOuvert = null; }
});

// ——— Relecture du 09/12/2026 (G1, M8, année close) ———
test('G1 : « Non, 2 papiers différents » n’envoie rien (jamais « ignore », qui écarte tous les papiers du fournisseur, toutes années)', () => {
  const dec = globalThis.ComptaVues.papiersDecisions;
  assert.ok(!Object.values(dec).includes('ignore'), 'aucune décision « ignore » envoyée depuis /compta');
  assert.equal(dec.pasdoublon, 'pasdoublon'); // D216 : « pas un doublon » enregistré pour la paire seule (clé dbl|<id>|<id>), jamais « ignore »
  assert.equal(dec.doublon, 'doublon');
  assert.equal(globalThis.ComptaVues.papiersPasDoublon, 'Rien n’est enregistré : garde les deux papiers.'); // C2 : 10 mots au plus
});

test('G1 : « doublon » ne fait apprendre aucune règle fournisseur et ne vaut que pour son année', async () => {
  const { regleDepuisDecision } = await import('../api/_boite_arrivee.js');
  const { decisionsCorrigees, decisionValide } = await import('../api/_lmnp.js');
  const fiche = { bien: 'lmnp:x', fournisseur: 'EDF' };
  assert.equal(regleDepuisDecision('fic|ABCD', 'doublon', fiche), null);
  assert.ok(regleDepuisDecision('fic|ABCD', 'ignore', fiche), 'ignore, lui, apprend une règle (raison du retrait)');
  assert.equal(decisionValide('fic|ABCD', 'doublon'), true);
  assert.equal(decisionsCorrigees({}, [{ 'fic|ABCD': 'doublon' }])['fic|ABCD'], undefined, 'pas recopié sur les autres années');
});

test('M8 : entrées d’argent à expliquer dites sous les 3 chiffres (l’Agenda y envoie) ; année close au lieu de « à vérifier »', () => {
  const h = texte(papiers({ id: 'lmnp' }, { ...LMNP }, ui));
  assert.match(h, /2 entrées d’argent à expliquer virements reçus dont l’origine n’est pas dite dire d’où vient chaque virement ›/); // D115 (F5, P2) : 4e tuile, même style d’action
  assert.doesNotMatch(h, /rien d’autre à faire ici/);
  const c = papiers({ id: 'lmnp' }, { annee: 2025, annee_close: 'tout fourni', total: { manque: 0 }, manquants: [], banque: null }, ui);
  // D102 (correction 9) : année close = une carte « remis au cabinet », ni tuiles, ni Scanner, ni Déposer
  assert.match(texte(c), /Année 2025 close/); assert.match(texte(c), /plus rien à déposer ni à trancher/);
  assert.doesNotMatch(c, /data-action="deposer"|data-action="scanner"|data-pap=/);
});

// D106 (audit « ce qui manque pour 9 », P1 à P6) : papiers peut-être en double lisibles, sans chemin ni date de machine
test('D106 : doublons lisibles (nom, date en français, dossier court, chemin en infobulle), 5 paires puis « Voir les N autres »', () => {
  const paire = (i) => ({ id: `ID${i}`, cle: `fic|ID${i}`, fichier: `2031-01-${String(i).padStart(2, '0')} - Fourn ${i} - Box internet - 24,46 € - Bien A.pdf`, dossier: 'Racine/Sous-dossier/Bien A',
    fournisseur: 'Fourn', montant: '24,46 €', statut: 'doublon possible', doublon_de: { nom: '2031-01 - Fourn - Box internet - Bien A.pdf', dossier: 'Racine/Sous-dossier/Bien A' } });
  const h = papiers({ id: 'lmnp' }, { ...LMNP, doublons: Array.from({ length: 7 }, (_, i) => paire(i + 1)) }, ui);
  const db = listeDe(h, 'doublons');
  assert.match(h, /Papiers peut-être en double/); assert.doesNotMatch(h, /oublons à trancher/);
  assert.match(db, /<div class="t"[^>]*>Fourn 1 · Box internet<\/div><div class="s">1 janv\. 2031<\/div><div class="s">Bien A · Fourn · 24,46 €/);
  assert.match(db, />Fourn · Box internet<\/div><div class="s">janv\. 2031</, 'mois seul : « janv. 2031 »');
  assert.doesNotMatch(texte(db), /Racine\/|2031-01-0/, 'ni chemin ni date de machine à l’écran');
  assert.match(db, /title="Racine\/Sous-dossier\/Bien A\/2031-01-01[^"]*">ouvrir<\/a>/, 'chemin dans l’infobulle');
  assert.match(db, /class="pap-lien"[^>]*>retrouver le fichier<\/a>/); assert.doesNotMatch(db, />chercher</);
  assert.equal((db.split('<details class="pap-autres">')[0].match(/Est-ce le même papier/g) || []).length, 5);
  assert.match(db, /<summary><span class="pill pap-voir">Voir les 2 autres<\/span><\/summary>/); // D109 (M8) : même bouton que « Voir la liste »
  assert.equal((db.match(/data-pap-dec="doublon"/g) || []).length, 7, 'chaque paire garde sa décision');
});

// D107 (5e passage de forme, K3 à K5) : « Sources » au lieu de « Plus de détails » ; dossier sans numéro de rangement ; références
// de facture longues retirées du titre (le reste du titre gardé) ; question et boutons d'une paire sur une seule ligne
test('D107 : « Sources », dossier sans « 1 - », référence de facture retirée, question et boutons sur une ligne', () => {
  const x = { id: 'ID9', cle: 'fic|ID9', fichier: '2031-02-03 - Syndic - Appel de fonds FAC00000712 - 120,00 € - Bien A.pdf', dossier: 'Racine/Bien A/3 - Appels de fonds',
    fournisseur: 'Syndic', montant: '120,00 €', statut: 'doublon possible', doublon_de: { nom: '2031-02 - Syndic - Facture FAC00000712 du 2031-02-03.pdf', dossier: 'Racine/Bien A/1 - Achat, prêt et gros travaux' } };
  const h = papiers({ id: 'lmnp' }, { ...LMNP, doublons: [x] }, ui);
  const db = listeDe(h, 'doublons');
  assert.match(h, /<summary class="h"[^>]*><span>Sources<\/span><\/summary>/, 'D116 (P-5) : « Sources » seul'); assert.doesNotMatch(h, /Plus de détails/);
  assert.match(db, />Syndic · Appel de fonds<\/div>/, 'référence retirée, le reste du titre gardé');
  assert.match(db, />Syndic · Facture du 2031-02-03<\/div>/, 'date gardée (pas une référence)');
  assert.doesNotMatch(texte(db), /FAC00000712|\d+ - (Appels|Achat)/);
  assert.match(db, /<div class="s">Appels de fonds · Syndic · 120,00 €/); assert.match(db, />Achat, prêt et gros travaux · Syndic · 120,00 €/);
  assert.match(db, /title="Racine\/Bien A\/3 - Appels de fonds\/[^"]*">ouvrir/, 'chemin complet toujours dans l’infobulle');
  assert.match(db, /<div class="pap-q"><span class="s">Est-ce le même papier \?<\/span><span class="pill" data-pap-dec="doublon"[^>]*>Oui, c’est le même<\/span><span class="pill" data-pap-non="1"[^>]*>Non, 2 papiers différents<\/span><\/div>/);
});

// D108 (6e passage de forme, L3) : montant d'une paire au format habituel de l'appli (ui.eur, espace des milliers), même valeur lue ;
// « rien à faire » sous une tuile à 0 = texte simple (pas la couleur des liens).
test('D108 (L3) : « 9 700,00 € » dans les paires ; « rien à faire » en texte simple', async () => {
  const x = { id: 'ID8', cle: 'fic|ID8', fichier: 'A.pdf', fournisseur: 'Fourn', montant: '9700,00 €', statut: 'doublon possible', doublon_de: { nom: 'B.pdf' } };
  const h = papiers({ id: 'lmnp' }, { ...LMNP, doublons: [x] }, ui);
  const db = listeDe(h, 'doublons');
  assert.match(db, /Fourn · 9 700,00 €/); assert.doesNotMatch(db, /9700,00/);
  assert.equal(ui.eur(9700), '9 700,00 €', 'même formateur que le reste de l’appli');
  const h0 = papiers({ id: 'lmnp' }, { ...LMNP, doublons: [] }, ui);
  assert.match(h0, /data-pap="doublons"[\s\S]*?<span class="pap-a pap-a0">rien à faire<\/span>/);
  assert.doesNotMatch(h0, /<span class="pap-a">rien à faire/);
  const css = (await import('node:fs')).readFileSync(new URL('../public/compta.css', import.meta.url), 'utf8');
  assert.match(css, /\.pap-a\.pap-a0\{color:#4B5563;font-weight:400\}/);
});

// D109 (7e passage de forme, M8) : « Voir les N autres » est un bouton (même classe que « Voir la liste ») ; montant écrit dans le titre
// d'une paire retiré (« 9700 TTC », « 9 700 € », « 150,21 € HT »), le reste du titre gardé, le montant toujours dit dans la ligne du dessous.
test('D109 (M8) : « Voir les N autres » en bouton ; montant du nom de fichier gardé dans le titre (relecture), dit aussi dessous', () => {
  const paire = (i, nom, montant) => ({ id: `ID${i}`, cle: `fic|ID${i}`, fichier: nom, dossier: 'Racine/Bien A', fournisseur: 'Fourn', montant, statut: 'doublon possible', doublon_de: { nom: `Autre ${i}.pdf`, dossier: 'Racine/Bien A' } });
  const liste = [paire(1, 'Creacitiz facture travaux 9700 TTC.pdf', '9700,00 €'), paire(2, '2031-03 - Creacitiz - Acompte 9 700 € - Bien A.pdf', '9700,00 €'),
    paire(3, 'Abonnement box 150,21 € HT.pdf', '150,21 €'), paire(4, 'Ticket 2031-02-03 lot 12.pdf', '3,00 €'), paire(5, 'Appel 3 2031.pdf', '4,00 €'), paire(6, 'Six.pdf', '1,00 €'), paire(7, 'Sept.pdf', '1,00 €')];
  const h = papiers({ id: 'lmnp' }, { ...LMNP, doublons: liste }, ui);
  const db = listeDe(h, 'doublons');
  const titres = [...db.matchAll(/<div class="s">Papier 1<\/div><div class="t"[^>]*>([^<]*)<\/div>/g)].map((m) => m[1]);
  assert.deepEqual(titres.slice(0, 5), ['Creacitiz facture travaux 9700 TTC', 'Creacitiz · Acompte 9 700 €', 'Abonnement box 150,21 € HT', 'Ticket 2031-02-03 lot 12', 'Appel 3 2031'], 'relecture D109 : titre fidèle au nom du fichier (un écart HT/TTC aide à répondre)');
  assert.match(db, /Bien A · Fourn · 9 700,00 €/); assert.match(db, /Bien A · Fourn · 150,21 €/, 'montant toujours dans la ligne du dessous');
  assert.match(db, /<details class="pap-autres"><summary><span class="pill pap-voir">Voir les 2 autres<\/span><\/summary>/);
  assert.match(h, /class="pap-c" data-pap-voir="entrees"/, 'D115 (P2) : entrées d’argent en 4e tuile (plus de bouton « Voir la liste »)');
  const un = listeDe(papiers({ id: 'lmnp' }, { ...LMNP, doublons: liste.slice(0, 6) }, ui), 'doublons');
  assert.match(un, /<summary><span class="pill pap-voir">Voir l’autre<\/span><\/summary>/);
});
