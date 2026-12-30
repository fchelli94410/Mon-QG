// Lot FCI-34-attente-cg-1 (28/12/2026, fiche docs/lancements/LOT-FCI-34-attente-cg-1.json, avis avant code G1 à G3, M1 à M6) : la cause
// globale « banque reprise du cabinet » et le compte d'attente deviennent lisibles par le compteur de l'étape 38 comme « en attente d'un
// papier nommé et cherché ». (a) contrôles de la banque reprise rangés en champ structuré du statut (raison inchangée) ; la liasse écrit un
// segment fixe (contexte lié C-BANQUE-REPRISE), un segment par contrôle faux (bloquant) et la pièce qui la lève, « (recherche non notée) »
// sans preuve de la recherche ; (b) compte d'attente : liste fermée d'entrées par ligne en config, pièce manquante posée sur l'écriture de
// la ligne seulement si sa raison n'a aucune autre cause (G3), règle compte() existante (sans 2e calcul) ; (c) recherche contrôlée par sa
// forme (M5), candidats non lus = non notée (G1). Un test par cas réel et par panne de la fiche. Données INVENTÉES (aucun nom, n° ni
// montant réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { journalEntite, controlerBanqueCabinet, texteLeve, rechercheNotee, texteRecherche, poserPiecesAttente, SOLDE_NON_VERIFIE, RAISON_SANS_TIERS, FAMILLES_ACHATS, RAISON_ACHAT_SANS_AC } from '../compta/faits/journal-entite.js';
import { casesEntite, VERSION_LIASSE_ENTITE, SEGMENT_BANQUE } from '../compta/faits/liasse-entite.js';
import { LIASSE_ATTENTE, compterEtape38, verifierAttente } from '../compta/faits/liasse-etape38.js';
import { journalDe, VERSION_JOURNAL } from '../compta/faits/journal.js';
import { LIASSE_IS } from '../api/_config.js';

const AN = 2030; // inventé
const VI = '580000', BQ = '512002', ATT = '471000';
const RECH = { date: '2030-12-01', ou: 'fichier', ref: '/mnt/project-files/essai/recherche-inventee.md', resultat: 'non trouvé', candidats_non_lus: 0, couverture: 'complète' }; // inventé
const BC = { exercices: [AN], compte: BQ, journal: 'BR', delai_jours: 5, banque: 'BANQUEX', leve: 'relevés {banque} de mars à mai 2030 (jusqu\'au relevé de clôture) et lettre de clôture du compte', mention: 'Non prouvé : calculé avec des mouvements repris du grand livre du cabinet (texte inventé pour le test).', recherche: RECH }; // inventé
const CFGB = { banque_cabinet: BC, virement_interne: VI };
/** journal inventé de la banque reprise : un jour repris (virement interne vers le compte suivi), reçu deux jours après ; tout soldé */
const jBanque = (/** @type {any} */ o = {}) => ({
  ecritures: [
    { source: `banque-cabinet-${AN}-03-01`, date: `${AN}-03-01`, origine: 'od', lignes: [{ compte: VI, debit: 5000, credit: 0 }, { compte: BQ, debit: 0, credit: 5000 }] }, // inventé
    { source: 'r1', date: `${AN}-03-03`, origine: 'banque', lignes: [{ compte: '512001', debit: 5000, credit: 0 }, { compte: VI, debit: 0, credit: 5000 }] }, // inventé
  ],
  controles: { virement_interne_solde: 0, ...(o.controles || {}) }, balance: o.balance || {},
});
const statutBanque = ({ cfg = CFGB, j = jBanque(), bc = { od: [], refus: [] }, fecRange = true, capture = null } = /** @type {any} */ ({})) => {
  const st = /** @type {any[]} */ ([]); controlerBanqueCabinet(j, bc, cfg, st, fecRange, [], capture); return st[0];
};

// ---------- compte d'attente : journal de l'appli (journalEntite) ----------
const COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
const PAP_A = 'décision de rémunération applicable à l\'exercice qui couvre la prévoyance du gérant payée par la société'; // inventé
const PAP_D = 'décompte ou lettre de l\'administrateur qui nomme la société débitrice, le montant et l\'origine de la dette'; // inventé
const EA = { exercice: AN, regle: 'pr', cas: 'attente-appel-assureur', papier: PAP_A, recherche: RECH }; // inventé
const ED = { exercice: AN, regle: 'av', cas: 'attente-decompte-dette', papier: PAP_D, recherche: RECH }; // inventé
const T = { regles: ['pr', 'av'], noms: { 'NOM CONNU': '646001' } }; // inventé
const CFG = { attente: ATT, virement_interne: VI, ouverture: { code: 'AN' }, comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: { pr: ATT, av: ATT }, compte_libelle: [T], leve_attente: { [ATT]: [EA, ED] } }; // inventé
const lg = (/** @type {string} */ id, /** @type {string} */ regle, /** @type {number} */ montant, lib = 'Virement vers un tiers', date = `${AN}-07-02`) => [id, 'b', date, montant, lib, regle, 'piece', null, 'a-prouver', 'à prouver', null, null]; // inventé
const LIGNES = [lg('v', 'pr', -2000), lg('d', 'av', -3000, 'Virement solde dette', `${AN}-07-18`)]; // inventé
const OUV = { lignes: [{ compte: '101300', debit: 0, credit: 100000, statut: 'prouve' }, { compte: '512001', debit: 100000, credit: 0, statut: 'prouve' }] }; // inventé
const journal = (lignes = LIGNES, cfg = /** @type {any} */ (CFG), an = AN) => journalEntite({ an, cfg, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ouverture: OUV });
const ecr = (/** @type {any} */ r, /** @type {string} */ id) => r.journal.ecritures.find((/** @type {any} */ x) => String(x.source) === id);
const jambe = (/** @type {any} */ r, /** @type {string} */ id) => ecr(r, id).lignes.find((/** @type {any} */ y) => y.compte === ATT);

// ---------- chaîne entière : journal, statut de la banque, liasse, étape 38 ----------
/** jeu du journal tel que rangé (journal + statuts) ; contrôles du journal et solde au 31/12 dits justes pour isoler les deux causes */
const jeu = (/** @type {any} */ r, /** @type {any[]} */ plus = []) => ({ ...r.journal, statuts: [...r.statuts, ...plus], controles: { ...r.journal.controles, ok: true, soldes_banque: [{ compte: 'b', num: '512001', date: `${AN}-12-31`, egal: true }] } });
const CFGL = { comptes: { b: '512001' }, comptes_a_prouver: {}, alternatives: {}, leve_attente: CFG.leve_attente };
const liasse = (/** @type {any} */ j, cfg = /** @type {any} */ (CFGL)) => casesEntite({ an: AN, cfg, journal: j, liasse: null, regles: LIASSE_IS });
/** cases dont la raison n'est faite QUE des causes globales */
const seules = (/** @type {any} */ L) => Object.entries(L.cases).filter(([, c]) => /** @type {any} */ (c).statut === 'a-prouver' && /** @type {any} */ (c).raison === L.causes_globales.join(' ; ')).map(([k]) => k);
const e38 = (/** @type {any} */ L) => L.compteur.etape38;
/** cases sans autre cause que les causes globales qui sont en attente (jamais vide : sinon le test ne prouve rien) */
const nAtt = (/** @type {any} */ L) => { const ids = seules(L); assert.ok(ids.length > 0, 'aucune case à juger'); return ids.filter((id) => !e38(L).bloquantes_ids.includes(id)).length; };
const IDS = ['P-APPEL-ASSUREUR', 'P-DECOMPTE-DETTE', 'P-RELEVES-BANQUE'];
const une = (/** @type {string} */ raison, /** @type {any} */ j = null) => compterEtape38({ 'X|1': { statut: 'a-prouver', raison } }, { cases: [{ formulaire: 'X', case: '1' }] }, { journal: j });

test('cg-1 (cas réel 1) : seules causes = banque reprise (contrôles vrais sauf la capture, pièce nommée et cherchée) et compte d\'attente (2 lignes nommées et cherchées) : en attente, trois papiers ; statut et montant inchangés ; jamais juste', () => {
  const r = journal();
  assert.deepEqual(ecr(r, 'v').pieceManque, { cas: EA.cas, papier: PAP_A, recherche: texteRecherche(RECH), compte: ATT });
  assert.deepEqual(ecr(r, 'd').pieceManque, { cas: ED.cas, papier: PAP_D, recherche: texteRecherche(RECH), compte: ATT });
  const s = statutBanque();
  assert.deepEqual(s.controles.map((/** @type {any} */ c) => c.ok), [true, true, true, true, true, null]);
  assert.equal(s.controles[5].texte, SOLDE_NON_VERIFIE);
  assert.equal(s.recherche_notee, true);
  const L = liasse(jeu(r, [s]));
  assert.deepEqual(L.causes_globales, [`${SEGMENT_BANQUE} ; ${SOLDE_NON_VERIFIE} ; pièce qui la lève : ${texteLeve(BC)}`, `dépend de compte ${ATT} à prouver`]);
  const ids = seules(L);
  assert.ok(ids.length > 100, 'des cases n\'ont que les causes globales');
  for (const id of ids) assert.ok(!e38(L).bloquantes_ids.includes(id), id);
  for (const id of IDS) assert.ok(e38(L).papiers.some((/** @type {any} */ p) => p.id === id && ids.every((k) => p.cases_en_attente.includes(k))), id);
  assert.equal(e38(L).justes, 0); assert.equal(L.compteur.justes, 0);
  assert.ok(!e38(L).segments_hors_liste.some((x) => /^(banque reprise|compte d'attente|contrôle de la banque)|recherche non notée/.test(x)), e38(L).segments_hors_liste.join('\n'));
  // statuts et montants identiques au même jeu lu à l'ancienne (statut sans champ structuré : cause entière, bloquante)
  const { controles, recherche_notee, ...vieux } = s; void controles; void recherche_notee;
  const V = liasse(jeu(r, [vieux]));
  for (const id of Object.keys(L.cases)) { assert.equal(L.cases[id].statut, V.cases[id].statut, id); assert.equal(L.cases[id].appli, V.cases[id].appli, id); }
  for (const id of ids) assert.ok(e38(V).bloquantes_ids.includes(id), `panne : l'ancien texte reste bloquant (${id})`);
});

test('cg-2 (cas réel 2) : config réelle de l\'entité : banque cherchée et notée ; deux entrées 471 de l\'exercice 2025, chacune cherchée et notée (recherche de l\'assureur finie : appel trouvé, contrat au nom du gérant, décision de rémunération de l\'exercice non trouvée, G2) : les deux lignes ont leur pièce, aucune « recherche non notée »', () => {
  const F = journalDe('FCI');
  assert.equal(rechercheNotee(F.banque_cabinet.recherche), true);
  assert.ok(texteLeve(F.banque_cabinet));
  const E = F.leve_attente[F.attente];
  assert.ok(Array.isArray(E) && E.length === 2);
  assert.ok(E.every((/** @type {any} */ x) => x.exercice === 2025 && typeof x.regle === 'string' && typeof x.cas === 'string' && !/;/.test(x.papier)));
  const ids = E.map((/** @type {any} */ x) => LIASSE_ATTENTE.papiers.find((p) => (p.cas_piece_manque || []).includes(x.cas))?.id).sort();
  assert.deepEqual(ids, ['P-APPEL-ASSUREUR', 'P-DECOMPTE-DETTE']);
  // M5 : chaque entrée a sa recherche notée, ref = note sous /mnt/project-files/ ; aucun montant ni numéro dans le dépôt
  for (const x of E) {
    assert.equal(rechercheNotee(x.recherche), true, x.cas);
    assert.match(x.recherche.ref, /^\/mnt\/project-files\/\S+\.md$/, x.cas);
    assert.doesNotMatch(x.papier, /\d/, `aucun montant ni n° dans le papier (${x.cas})`);
  }
  // lot FCI-34-attente-cg-2 (c ; avis M3, Q3) : la décision applicable à l'exercice d'abord ; l'appel de l'assureur n'est jamais dit « lu »
  // tant qu'il n'est pas un fait rangé en base : « trouvé (mail), à ranger en base », demandé avec la décision ; aucun « seul papier qui dit les deux »
  const A = E.find((/** @type {any} */ x) => x.cas === 'attente-appel-assureur');
  const P = LIASSE_ATTENTE.papiers.find((p) => p.id === 'P-APPEL-ASSUREUR');
  for (const t of [A.papier, P?.papier]) {
    assert.match(String(t), /^décision de rémunération applicable à l'exercice/);
    assert.match(String(t), /prévoyance du gérant payée par la société/);
    assert.doesNotMatch(String(t), /déjà lu|un seul papier|dit les deux/);
  }
  assert.match(String(P?.papier), /appel de cotisation de l'assureur .*trouvé \(mail\), à ranger en base/);
  assert.equal(A.trouve.ou, 'mail'); assert.match(A.trouve.quoi, /^appel de cotisation de l'assureur/);
  assert.equal(A.recherche.detail, 'décision non trouvée, appel trouvé (mail), à ranger en base');
  // même réglage sur un journal inventé de 2025 : les deux lignes reçoivent leur pièce
  const cfg = { ...CFG, contreparties: { [E[0].regle]: ATT, [E[1].regle]: ATT }, compte_libelle: [{ regles: E.map((/** @type {any} */ x) => x.regle), noms: { 'NOM CONNU': '646001' } }], leve_attente: F.leve_attente };
  const r = journal(E.map((/** @type {any} */ x, /** @type {number} */ i) => lg(`l${i}`, x.regle, -1000 - i, 'Virement inventé', '2025-07-02')), cfg, 2025);
  const k = E.findIndex((/** @type {any} */ x) => x.cas === 'attente-appel-assureur');
  assert.equal(ecr(r, `l${k}`).pieceManque.cas, 'attente-appel-assureur');
  assert.doesNotMatch(jambe(r, `l${k}`).raison, /recherche non notée/);
  assert.equal(ecr(r, `l${1 - k}`).pieceManque.cas, 'attente-decompte-dette');
  const L = liasse({ ...jeu(r), an: 2025 }, { ...CFGL, leve_attente: F.leve_attente });
  assert.ok(!e38(L).segments_hors_liste.some((x) => /recherche non notée/.test(x)));
});

test('cg-3 (piège) : pièce nommée sans recherche notée (absente, vide, date mal formée) : « (recherche non notée) » hors liste, bloquante ; banque et compte d\'attente', () => {
  for (const recherche of [undefined, {}, { ...RECH, date: '2030-13-01' }, { ...RECH, date: '01/12/2030' }, '', null]) {
    const s = statutBanque({ cfg: { ...CFGB, banque_cabinet: { ...BC, recherche } } });
    assert.equal(s.recherche_notee, false);
    const L = liasse(jeu(journal(), [s]));
    assert.ok(L.causes_globales[0].endsWith(`pièce qui la lève : ${texteLeve(BC)} (recherche non notée)`));
    assert.equal(nAtt(L), 0, JSON.stringify(recherche));
    assert.ok(e38(L).segments_hors_liste.some((x) => x.startsWith('pièce qui la lève : relevés') && x.endsWith('(recherche non notée)')));
    // compte d'attente : entrée sans recherche → aucune pièce posée, raison écrite, bloquante
    const cfg = { ...CFG, leve_attente: { [ATT]: [{ ...EA, recherche }, ED] } };
    const r = journal(LIGNES, cfg);
    assert.equal(ecr(r, 'v').pieceManque, undefined);
    assert.equal(jambe(r, 'v').raison, `${RAISON_SANS_TIERS} ; pièce qui la lève : ${PAP_A} (recherche non notée)`);
    const M = liasse(jeu(r, [statutBanque()]), { ...CFGL, leve_attente: cfg.leve_attente });
    assert.equal(nAtt(M), 0);
  }
});

test('cg-4 (piège, limite dite) : recherche de bonne forme dont la ref ne désigne rien de réel : acceptée par le code (forme seulement)', () => {
  assert.equal(rechercheNotee({ ...RECH, ref: '/mnt/project-files/nulle-part/invente.md' }), true);
  assert.equal(rechercheNotee({ ...RECH, ou: 'base', ref: 'jeu:cle-inventee:2030' }), true);
  // forme fausse : ref hors des deux lieux, lieu inconnu, « ; » dans la ref, résultat autre
  for (const x of [{ ref: 'C:/x.md' }, { ou: 'mail' }, { ou: 'base', ref: '/mnt/project-files/x.md' }, { ref: '/mnt/project-files/a;b.md' }, { resultat: 'trouvé' }, { ref: '' }]) assert.equal(rechercheNotee({ ...RECH, ...x }), false, JSON.stringify(x));
});

test('cg-5 (piège) : cause globale mêlée à une cause de code : contrôle faux, jours non repris, aucun mouvement repris, autre segment : bloquante', () => {
  const r = journal();
  const cas = [
    ['virement interne non soldé', statutBanque({ j: jBanque({ controles: { virement_interne_solde: 1 } }) })],
    ['non repris', statutBanque({ bc: { od: [], refus: [`${AN}-04-01 : jour non équilibré`] } })],
    ['compte de banque non soldé', statutBanque({ j: jBanque({ balance: { [BQ]: { solde: 100 } } }) })],
    ['ouverture non lue', statutBanque({ fecRange: false })],
    ['réception sur le compte suivi non vérifiée', statutBanque({ j: { ...jBanque(), ecritures: [jBanque().ecritures[0]] } })],
  ];
  for (const [quoi, s] of cas) {
    assert.ok(s.controles.some((/** @type {any} */ c) => c.ok === false && c.texte.includes(quoi)), quoi);
    const L = liasse(jeu(r, [s]));
    assert.equal(nAtt(L), 0, quoi);
    assert.ok(e38(L).segments_hors_liste.some((x) => x.startsWith('contrôle de la banque reprise faux : ')), quoi);
  }
  // branche « aucun mouvement repris » : pas de champ structuré, cause entière, bloquante
  const st = /** @type {any[]} */ ([]); controlerBanqueCabinet({ ecritures: [], controles: {}, balance: {} }, { od: [], refus: [] }, CFGB, st, true, []);
  assert.equal(st[0].controles, undefined);
  assert.equal(nAtt(liasse(jeu(r, [st[0]]))), 0);
  // autre segment de code sur la même case : la règle du pire garde la case bloquante
  const L = liasse(jeu(r, [statutBanque()]));
  const id = seules(L)[0];
  assert.equal(compterEtape38({ [id]: { statut: 'a-prouver', raison: `${L.cases[id].raison} ; détail non calculé (inventé)` } }, { cases: [{ formulaire: id.split('|')[0], case: id.split('|')[1] }] }, { journal: jeu(r) }).bloquantes, 1);
  assert.equal(compterEtape38({ [id]: { statut: 'a-prouver', raison: L.cases[id].raison } }, { cases: [{ formulaire: id.split('|')[0], case: id.split('|')[1] }] }, { journal: jeu(r) }).en_attente, 1, 'jumeau');
});

test('cg-6 (piège) : ancienne liste, ancien réglage : versions montées ; texte unique du compte d\'attente refusé ; statut de banque sans leve : bloquante', () => {
  assert.equal(VERSION_LIASSE_ENTITE, 'liasse-entite-45');
  assert.equal(LIASSE_ATTENTE.version, 'liasse-attente-11');
  assert.equal(VERSION_JOURNAL, 'journal-12');
  const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: 'appel de cotisation … et pour toute autre ligne la pièce nommée dans sa raison' } });
  assert.equal(ecr(r, 'v').pieceManque, undefined);
  const L = liasse(jeu(r, [statutBanque()]), { ...CFGL, leve_attente: { [ATT]: 'texte unique (inventé)' } });
  assert.ok(L.causes_globales.includes(`compte d'attente ${ATT} : nature inconnue ; pièce qui la lève : non nommée en config`));
  assert.equal(nAtt(L), 0);
  const s = statutBanque({ cfg: { ...CFGB, banque_cabinet: { ...BC, leve: undefined } } });
  assert.equal(s.leve, null);
  const M = liasse(jeu(journal(), [s]));
  assert.ok(M.causes_globales[0].endsWith('pièce qui la lève : non nommée en config'));
  assert.equal(nAtt(M), 0);
});

test('cg-7 (piège) : case à 0 qui porte seulement la cause globale : en attente si tout est tenu, sinon bloquante ; jamais juste, 0 inchangé', () => {
  const r = journal();
  const L = liasse(jeu(r, [statutBanque()]));
  // zéro prouvé par l'absence de compte (montant non montré tant que la case est à prouver) ou montant de l'appli nul
  const zero = seules(L).filter((id) => L.cases[id].appli === 0 || L.cases[id].appli === null);
  assert.ok(zero.length > 0, 'au moins une case à 0');
  for (const id of zero) { assert.equal(L.cases[id].statut, 'a-prouver'); assert.ok(!e38(L).bloquantes_ids.includes(id), id); }
  const B = liasse(jeu(r, [statutBanque({ fecRange: false })]));
  for (const id of zero) { assert.ok(e38(B).bloquantes_ids.includes(id), id); assert.equal(B.cases[id].appli, L.cases[id].appli); }
});

test('cg-8 (piège) : compte d\'attente : une ligne nommée sur deux, ligne sans entrée, ligne qui correspond à deux entrées, jambe d\'un autre statut : bloquante', () => {
  const plein = jeu(journal(), [statutBanque()]);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, plein).en_attente, 1, 'jumeau : deux lignes nommées');
  // une seule entrée
  const r1 = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [EA] } });
  assert.equal(ecr(r1, 'd').pieceManque, undefined);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, jeu(r1)).bloquantes, 1);
  // troisième ligne sans entrée
  const r3 = journal([...LIGNES, lg('x', 'zz', -500)], { ...CFG, contreparties: { ...CFG.contreparties, zz: ATT }, compte_libelle: [{ ...T, regles: ['pr', 'av', 'zz'] }] });
  assert.equal(ecr(r3, 'x').pieceManque, undefined);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, jeu(r3)).bloquantes, 1);
  // ligne qui correspond à deux entrées : aucune pièce
  const r2 = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [EA, ED, { ...EA, cas: 'attente-decompte-dette', papier: PAP_D }] } });
  assert.equal(ecr(r2, 'v').pieceManque, undefined);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, jeu(r2)).bloquantes, 1);
  // jambe d'un autre statut (écart, reprise) avec la pièce : bloquante (règle compte() existante)
  for (const statut of ['ecart', 'repris-cabinet']) {
    const j = structuredClone(plein); jambeJ(j, 'v').statut = statut;
    assert.equal(une(`dépend de compte ${ATT} à prouver`, j).bloquantes, 1, statut);
  }
});
const jambeJ = (/** @type {any} */ j, /** @type {string} */ id) => j.ecritures.find((/** @type {any} */ x) => String(x.source) === id).lignes.find((/** @type {any} */ y) => y.compte === ATT);

test('cg-9 (piège) : écriture qui porte déjà une pièce manquante, deux jambes au compte d\'attente sur la même écriture : jamais d\'écrasement, rien posé', () => {
  const j = structuredClone(journal().journal);
  for (const x of j.ecritures) delete x.pieceManque;
  const v = j.ecritures.find((/** @type {any} */ x) => x.source === 'v');
  v.pieceManque = { cas: 'lecture-ia', papier: 'autre pièce (inventée)' };
  const d = j.ecritures.find((/** @type {any} */ x) => x.source === 'd');
  d.lignes = [d.lignes[0], { ...d.lignes[1], debit: 1000 }, { ...d.lignes[1], debit: 2000 }]; // inventé : deux jambes 471
  const lignes = LIGNES.map((l) => Object.fromEntries(COL.map((c, i) => [c, l[i]])));
  poserPiecesAttente(j, lignes, CFG, AN);
  assert.deepEqual(v.pieceManque, { cas: 'lecture-ia', papier: 'autre pièce (inventée)' });
  assert.equal(d.pieceManque, undefined);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, { ...j, statuts: [] }).bloquantes, 1);
});

test('cg-10 (piège) : jeu sans banque reprise ni réglage du compte d\'attente (forme de l\'autre société) : compteur inchangé, versions seules changent', () => {
  const r = journal(LIGNES, { ...CFG, leve_attente: undefined });
  assert.ok(r.journal.ecritures.every((/** @type {any} */ x) => !x.pieceManque));
  const L = liasse(jeu(r), { ...CFGL, leve_attente: undefined });
  assert.deepEqual(L.causes_globales, [`compte d'attente ${ATT} : nature inconnue ; pièce qui la lève : non nommée en config`]);
  assert.equal(e38(L).justes, 0); assert.equal(e38(L).en_attente, 22); assert.equal(e38(L).bloquantes, 338); // 14 et 346 avant le lot liasse-attente-cases-3 : 2033-E 020, 023, 024, 026, 128, 160, 186 et 2065 C4-outremer, raisons fixes, en attente de leur papier
  assert.equal(e38(L).liste, 'liasse-attente-11');
});

test('cg-11 (piège) : segment fixe de la banque reprise sans sa pièce sur la même raison : contexte lié seul, bloquant', () => {
  assert.equal(une(SEGMENT_BANQUE).bloquantes, 1);
  assert.equal(une(`${SEGMENT_BANQUE} ; ${SOLDE_NON_VERIFIE}`).bloquantes, 1);
  assert.equal(une(`${SEGMENT_BANQUE} ; ${SOLDE_NON_VERIFIE} ; pièce qui la lève : ${texteLeve(BC)}`).en_attente, 1, 'jumeau');
  assert.equal(une(`${SEGMENT_BANQUE} ; dépend de compte ${ATT} à prouver`, jeu(journal())).bloquantes, 1, 'un papier venu d\'une référence ne vaut pas pour le contexte');
});

test('cg-12 (piège, G1) : recherche de bonne forme dont la note liste encore des candidats non lus : non notée, bloquante', () => {
  for (const c of [3, 1, undefined, '0', -1]) {
    const recherche = { ...RECH, candidats_non_lus: c };
    assert.equal(rechercheNotee(recherche), false, String(c));
    const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [{ ...EA, recherche }, ED] } });
    assert.equal(ecr(r, 'v').pieceManque, undefined);
    assert.equal(statutBanque({ cfg: { ...CFGB, banque_cabinet: { ...BC, recherche } } }).recherche_notee, false);
  }
});

test('cg-13 (piège, G3) : ligne du compte d\'attente avec la pièce nommée ET une autre cause de code : aucune pièce posée, bloquante', () => {
  // autre cause posée par un réglage sur la jambe (raison ajoutée après le classement)
  const r = journal(LIGNES, { ...CFG, lignes_a_prouver: { [ATT]: 'cause de code inventée (montant différent d\'une échéance)' } });
  assert.equal(ecr(r, 'v').pieceManque, undefined); assert.equal(ecr(r, 'd').pieceManque, undefined);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, jeu(r)).bloquantes, 1);
  // autre raison de mise en attente (plusieurs tiers dans le libellé) : aucune pièce
  const p = journal([lg('v', 'pr', -2000, 'Virement NOM CONNU et NOM AUTRE'), LIGNES[1]], { ...CFG, compte_libelle: [{ ...T, noms: { 'NOM CONNU': '646001', 'NOM AUTRE': '646002' } }] });
  assert.match(jambe(p, 'v').raison, /plusieurs tiers/);
  assert.equal(ecr(p, 'v').pieceManque, undefined);
  // jumeau : raison seule de la mise en attente → pièce posée
  assert.equal(jambe(journal(), 'v').raison, RAISON_SANS_TIERS);
});

test('cg-14 (piège, M2) : entrée d\'un autre exercice ; entrée qui attrape deux lignes : aucune pièce', () => {
  const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [{ ...EA, exercice: AN - 1 }, ED] } });
  assert.equal(ecr(r, 'v').pieceManque, undefined); assert.ok(ecr(r, 'd').pieceManque);
  const deux = journal([...LIGNES, lg('w', 'pr', -700, 'Virement vers un tiers', `${AN}-08-02`)]);
  assert.equal(ecr(deux, 'v').pieceManque, undefined); assert.equal(ecr(deux, 'w').pieceManque, undefined);
  assert.ok(ecr(deux, 'd').pieceManque);
  // entrée avec des mots du libellé : n'attrape que la ligne qui les porte
  const m = journal([...LIGNES, lg('w', 'pr', -700, 'Virement AUTRE CHOSE', `${AN}-08-02`)], { ...CFG, leve_attente: { [ATT]: [{ ...EA, mots: ['AUTRE CHOSE'] }, ED] } });
  assert.equal(ecr(m, 'v').pieceManque, undefined); assert.equal(ecr(m, 'w').pieceManque.cas, EA.cas);
});

test('cg-15 (piège, M1) : capture du solde en cours d\'exercice : rangée et différente ou illisible = contrôle faux ; rangée et égale = vrai, segment retiré', () => {
  const egale = statutBanque({ capture: { date: `${AN}-03-15`, solde: -5000, cle: 'fait:capture:inventee' } });
  assert.equal(egale.controles[5].ok, true);
  const L = liasse(jeu(journal(), [egale]));
  assert.ok(!L.causes_globales[0].includes(SOLDE_NON_VERIFIE));
  assert.ok(e38(L).en_attente > 0);
  for (const capture of [{ date: `${AN}-03-15`, solde: -4999, cle: 'fait:capture:inventee' }, { solde: -5000, cle: 'fait:capture:inventee' }, { date: `${AN}-03-15`, solde: -5000 }, { date: `${AN}-03-15`, solde: -50.5, cle: 'fait:x' }]) {
    const s = statutBanque({ capture });
    assert.equal(s.controles[5].ok, false, JSON.stringify(capture));
    const M = liasse(jeu(journal(), [s]));
    assert.equal(nAtt(M), 0);
    assert.ok(e38(M).segments_hors_liste.some((x) => x.startsWith('contrôle de la banque reprise faux : solde lu en cours d\'exercice')));
  }
  assert.equal(statutBanque().controles[5].ok, null, 'aucune capture rangée : non vérifié, jamais vrai');
});

test('cg-16 (piège, relecture 1 G1) : jambe sœur de l\'écriture 471 à prouver pour une autre cause : aucune pièce posée ; pièce déjà posée jamais prise par une autre jambe ; bloquante', () => {
  // chemin réel : un réglage met la jambe de banque de chaque écriture « à prouver » pour une autre cause (lignes_a_prouver, journal-entite.js)
  const r = journal(LIGNES, { ...CFG, lignes_a_prouver: { '512001': 'autre cause de code inventée (jambe de banque)' } }); // inventé
  assert.equal(ecr(r, 'v').lignes.find((/** @type {any} */ y) => y.compte === '512001').statut, 'a-prouver');
  assert.equal(jambe(r, 'v').raison, RAISON_SANS_TIERS, 'la jambe 471 seule n\'a aucune autre cause');
  assert.equal(ecr(r, 'v').pieceManque, undefined); assert.equal(ecr(r, 'd').pieceManque, undefined);
  assert.equal(une(`dépend de compte ${ATT} à prouver`, jeu(r)).bloquantes, 1);
  // jeu rangé où la jambe de banque d'une écriture qui porte la pièce 471 devient « à prouver » (cas du relecteur, données de cg-1) :
  // la pièce de la jambe 471 ne vaut pas pour la jambe 512001 ; sa cause reste jugée, hors liste, bloquante
  const j = jeu(journal(), [statutBanque()]);
  const v = j.ecritures.find((/** @type {any} */ x) => x.source === 'v');
  const bq = v.lignes.find((/** @type {any} */ y) => y.compte === '512001');
  bq.statut = 'a-prouver'; bq.raison = 'autre cause de code inventée'; // inventé
  j.controles = { ...j.controles, a_prouver: [...j.controles.a_prouver, { ...bq, num: v.num, source: v.source }] };
  j.balance = { ...j.balance, '512001': { ...j.balance['512001'], statut: 'a-prouver' } };
  const b = une('dépend de compte 512001 à prouver', j);
  assert.equal(b.bloquantes, 1); assert.equal(b.en_attente, 0);
  assert.ok(b.segments_hors_liste.includes('autre cause de code inventée'), b.segments_hors_liste.join('\n'));
  assert.ok(!b.papiers.some((/** @type {any} */ p) => p.id === 'P-APPEL-ASSUREUR'));
  // la jambe 471 de la même écriture reste en attente de sa pièce
  assert.equal(une(`dépend de compte ${ATT} à prouver`, j).en_attente, 1);
});

test('cg-17 (jumeau de cg-16) : jambes sœurs prouvées ou reliées : pièce posée sur l\'écriture avec le compte d\'attente visé ; en attente ; pièce sans compte (autres traitements) lue comme avant', () => {
  const r = journal();
  for (const id of ['v', 'd']) assert.ok(ecr(r, id).lignes.filter((/** @type {any} */ y) => y.compte !== ATT).every((/** @type {any} */ y) => ['prouve', 'reliee'].includes(y.statut)), id);
  assert.deepEqual(ecr(r, 'v').pieceManque, { cas: EA.cas, papier: PAP_A, recherche: texteRecherche(RECH), compte: ATT });
  assert.equal(une(`dépend de compte ${ATT} à prouver`, jeu(r)).en_attente, 1);
  // jambe sœur « reliee » : pièce posée aussi
  const j = structuredClone(journal().journal);
  for (const x of j.ecritures) delete x.pieceManque;
  const v = j.ecritures.find((/** @type {any} */ x) => x.source === 'v');
  v.lignes.find((/** @type {any} */ y) => y.compte !== ATT).statut = 'reliee';
  poserPiecesAttente(j, LIGNES.map((l) => Object.fromEntries(COL.map((c, i) => [c, l[i]]))), CFG, AN);
  assert.deepEqual(v.pieceManque, { cas: EA.cas, papier: PAP_A, recherche: texteRecherche(RECH), compte: ATT });
  // pièce sans compte nommé (autres traitements, forme d'avant ce lot) : lue pour toute jambe à prouver de l'écriture, comme avant
  const k = jeu(journal());
  for (const x of k.ecritures) if (x.pieceManque) delete x.pieceManque.compte;
  assert.equal(une(`dépend de compte ${ATT} à prouver`, k).en_attente, 1);
});

test('panne réponse illisible : réglage illisible → non nommée / non notée, bloquante ; liste illisible → erreur au chargement', () => {
  for (const leve of [42, 'relevés {banque} {x}', 'a ; b', '']) assert.equal(texteLeve({ ...BC, leve }), null);
  for (const e of [{ ...EA, regle: '' }, { ...EA, cas: undefined }, { ...EA, papier: 'a ; b' }, { ...EA, exercice: '2030' }, null, 'texte']) {
    const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [e, ED] } });
    assert.equal(ecr(r, 'v').pieceManque, undefined, JSON.stringify(e));
  }
  const brut = JSON.parse(JSON.stringify({ version: 'v', papiers: LIASSE_ATTENTE.papiers.map(({ re, ...p }) => (void re, p)), contextes: LIASSE_ATTENTE.contextes.map(({ reconnait, ...c }) => (void reconnait, c)) }));
  assert.doesNotThrow(() => verifierAttente(brut));
  const c = brut.contextes.find((/** @type {any} */ x) => x.id === 'C-BANQUE-REPRISE');
  assert.ok(c, 'contexte C-BANQUE-REPRISE dans la liste');
  assert.deepEqual(c.papiers, ['P-RELEVES-BANQUE']);
  assert.throws(() => verifierAttente({ ...brut, contextes: brut.contextes.map((/** @type {any} */ x) => (x.id === 'C-BANQUE-REPRISE' ? { ...x, papiers: ['P-INCONNU'] } : x)) }), /papier permis inconnu/);
  assert.throws(() => verifierAttente({ ...brut, contextes: brut.contextes.map((/** @type {any} */ x) => (x.id === 'C-BANQUE-REPRISE' ? { ...x, textes: [] } : x)) }), /sans texte lisible/);
  // statut de banque au champ structuré illisible : cause entière, bloquante
  const s = statutBanque();
  for (const controles of [[{ texte: 'x ; y', ok: true }], [{ texte: '', ok: true }], [{ texte: 'x', ok: 'oui' }], 'texte']) assert.equal(nAtt(liasse(jeu(journal(), [{ ...s, controles }]))), 0, JSON.stringify(controles));
});

test('panne service saturé : sans objet (fonctions pures) ; jeu d\'une ancienne version tenu pour périmé par sa version', () => {
  assert.notEqual(VERSION_LIASSE_ENTITE, 'liasse-entite-39'); assert.notEqual(LIASSE_ATTENTE.version, 'liasse-attente-6'); assert.notEqual(VERSION_JOURNAL, 'journal-3');
  // même entrée, même sortie (aucun appel extérieur, aucun état gardé)
  assert.deepEqual(JSON.stringify(journal().journal), JSON.stringify(journal().journal));
});

test('panne donnée absente : journal absent ; statut sans champ structuré ; compte d\'attente sans entrée : bloquante avec sa raison, rien supposé', () => {
  const A = liasse(null);
  assert.ok(A.causes_globales.includes('journal de l\'exercice absent')); assert.equal(nAtt(A), 0);
  const s = statutBanque(); delete s.controles;
  assert.equal(nAtt(liasse(jeu(journal(), [s]))), 0);
  const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [] } });
  assert.ok(r.journal.ecritures.every((/** @type {any} */ x) => !x.pieceManque));
  assert.equal(nAtt(liasse(jeu(r, [statutBanque()]), { ...CFGL, leve_attente: { [ATT]: [] } })), 0);
});

// ---------- lot FCI-34-attente-cg-2 : corrections (a1) à (a3), (c), (d) de la fiche docs/lancements/LOT-FCI-34-attente-cg-2.json ----------
/** ligne du classement avec sa raison d'origine (inventée) */
const lgR = (/** @type {string} */ id, /** @type {string} */ regle, /** @type {number} */ montant, /** @type {any} */ raison, lib = 'Virement vers un tiers', date = `${AN}-07-02`, statut = 'a-prouver', famille = /** @type {any} */ (null)) => [id, 'b', date, montant, lib, regle, 'piece', famille, statut, raison, null, null]; // inventé
const DEP471 = `dépend de compte ${ATT} à prouver`;

test('cg-18 (piège, a1, script de casse de la relecture 2) : raison d\'origine du classement avec une autre cause, puis branche « aucun tiers » : aucune pièce, raison d\'origine hors liste, bloquante', () => {
  for (const autre of ['montant différent d\'une échéance (inventé)', 'aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)']) {
    const r = journal([lgR('v', 'pr', -2000, autre), LIGNES[1]]);
    assert.equal(ecr(r, 'v').pieceManque, undefined, autre);
    assert.equal(jambe(r, 'v').raison, `${autre} ; ${RAISON_SANS_TIERS}`);
    assert.ok(ecr(r, 'd').pieceManque, 'jumeau : la ligne sans autre cause garde sa pièce');
    const c = une(DEP471, jeu(r));
    assert.equal(c.bloquantes, 1); assert.equal(c.en_attente, 0);
    assert.ok(c.segments_hors_liste.includes(autre), c.segments_hors_liste.join('\n'));
  }
});

test('cg-19 (piège, a1) : aux_libelle obligatoire non lu, puis branche « aucun tiers » : cause gardée et jugée, aucune pièce, bloquante', () => {
  const r = journal(LIGNES, { ...CFG, aux_libelle: { regles: ['pr'], alias: { 'ZZZ': 'X1' }, obligatoire: true } });
  assert.equal(ecr(r, 'v').pieceManque, undefined);
  assert.match(jambe(r, 'v').raison, /^à prouver ; auxiliaire du tiers non lu .* ; aucun nom de tiers connu/);
  const c = une(DEP471, jeu(r));
  assert.equal(c.bloquantes, 1);
  assert.ok(c.segments_hors_liste.some((x) => x.startsWith('auxiliaire du tiers non lu')), c.segments_hors_liste.join('\n'));
});

test('cg-20 (piège, a1) : garde des achats (débit d\'une famille d\'achats « reliee ») puis branche « aucun tiers », raison de classement vide : la cause des achats compte, aucune pièce, bloquante', () => {
  const fam = [...FAMILLES_ACHATS][0];
  assert.ok(fam !== undefined, 'au moins une famille d\'achats en réglage');
  const r = journal([lgR('v', 'pr', -2000, null, 'Virement vers un tiers', `${AN}-07-02`, 'reliee', fam), LIGNES[1]]);
  assert.equal(ecr(r, 'v').pieceManque, undefined);
  assert.equal(jambe(r, 'v').raison, `${RAISON_ACHAT_SANS_AC} ; ${RAISON_SANS_TIERS}`);
  const c = une(DEP471, jeu(r));
  assert.equal(c.bloquantes, 1);
  assert.ok(c.segments_hors_liste.includes(RAISON_ACHAT_SANS_AC));
});

test('cg-21 (piège, a2) : raison d\'origine vide ou seul texte générique « à prouver » : pièce posée, en attente ; montant et statut inchangés', () => {
  for (const raison of [null, '', 'à prouver', '  à   prouver ']) {
    const r = journal([lgR('v', 'pr', -2000, raison), LIGNES[1]]);
    assert.equal(ecr(r, 'v').pieceManque?.cas, EA.cas, JSON.stringify(raison));
    assert.equal(jambe(r, 'v').raison, RAISON_SANS_TIERS);
    assert.equal(jambe(r, 'v').statut, 'a-prouver'); assert.equal(jambe(r, 'v').debit, 2000);
    assert.equal(une(DEP471, jeu(r)).en_attente, 1);
  }
});

test('cg-22 (piège, a2) : liste fermée raisons_admises en égalité exacte (trim, espaces réduits) ; texte suivi d\'un 2e segment, un mot différent, texte avec un chiffre : bloquante', () => {
  const ADM = 'nature du versement non lue sur un document (pièce à fournir : appel de l\'assureur)'; // inventé
  const cfg = { ...CFG, leve_attente: { [ATT]: [{ ...EA, raisons_admises: [ADM, 'versement du 2 du mois (inventé)'] }, ED] } };
  const ok = journal([lgR('v', 'pr', -2000, `  ${ADM.replace(' ', '   ')} `), LIGNES[1]], cfg);
  assert.equal(ecr(ok, 'v').pieceManque?.cas, EA.cas);
  assert.equal(une(DEP471, jeu(ok)).en_attente, 1);
  for (const raison of [`${ADM} ; relevés de ces comptes non jugés ici`, ADM.replace('versement', 'virement'), ADM.slice(0, 30), 'versement du 2 du mois (inventé)']) {
    const r = journal([lgR('v', 'pr', -2000, raison), LIGNES[1]], cfg);
    assert.equal(ecr(r, 'v').pieceManque, undefined, raison);
    assert.equal(une(DEP471, jeu(r)).bloquantes, 1, raison);
  }
  // une raison admise d'une AUTRE entrée ne vaut pas pour cette ligne
  const autre = { ...CFG, leve_attente: { [ATT]: [EA, { ...ED, raisons_admises: [ADM] }] } };
  assert.equal(ecr(journal([lgR('v', 'pr', -2000, ADM), LIGNES[1]], autre), 'v').pieceManque, undefined);
});

test('cg-23 (piège, a3) : raison d\'origine ajoutée seulement à une ligne attrapée par une entrée ; toute autre ligne garde sa raison octet pour octet', () => {
  const cfg = { ...CFG, contreparties: { ...CFG.contreparties, zz: ATT }, compte_libelle: [{ ...T, regles: ['pr', 'av', 'zz'] }] };
  const r = journal([...LIGNES, lgR('x', 'zz', -500, 'cause d\'origine inventée')], cfg);
  assert.equal(jambe(r, 'x').raison, RAISON_SANS_TIERS, 'ligne hors leve_attente : raison inchangée');
  const s = journal([...LIGNES, lgR('x', 'zz', -500, 'cause d\'origine inventée')], { ...cfg, leve_attente: undefined });
  assert.equal(JSON.stringify(s.journal), JSON.stringify(journal([...LIGNES, lgR('x', 'zz', -500, 'cause d\'origine inventée')], { ...cfg, leve_attente: undefined }).journal));
  assert.equal(jambe(s, 'v').raison, RAISON_SANS_TIERS);
});

test('cg-24 (piège, c) : appel de l\'assureur trouvé dans un mail mais non rangé en base : « trouvé (mail), à ranger en base », jamais « lu » ; rangé (fait lu) : « lu », seule la décision demandée ; jamais juste', () => {
  const TR = { quoi: 'appel de cotisation de l\'assureur qui nomme le contrat', ou: 'mail' }; // inventé
  const cfg = { ...CFG, leve_attente: { [ATT]: [{ ...EA, trouve: TR }, ED] } };
  const r = journal(LIGNES, cfg);
  const p = ecr(r, 'v').pieceManque;
  assert.equal(p.papier, `${PAP_A}, et ${TR.quoi} trouvé (mail), à ranger en base`);
  assert.match(p.recherche, /appel de cotisation de l'assureur qui nomme le contrat trouvé \(mail\), à ranger en base/);
  assert.doesNotMatch(`${p.papier} ${p.recherche}`, /\blu\b/);
  assert.equal(une(DEP471, jeu(r)).en_attente, 1); assert.equal(une(DEP471, jeu(r)).justes, 0);
  for (const faux of [{}, { [EA.cas]: 'clé sans préfixe' }, { [EA.cas]: 'fait:' }, { autre: 'fait:x' }]) {
    const k = journalEntite({ an: AN, cfg, classement: { colonnes: COL, compteurs: { lignes: 2 }, lignes: LIGNES }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ouverture: OUV, faitsAttente: faux });
    assert.match(ecr(k, 'v').pieceManque.papier, /à ranger en base$/, JSON.stringify(faux));
  }
  const lu = journalEntite({ an: AN, cfg, classement: { colonnes: COL, compteurs: { lignes: 2 }, lignes: LIGNES }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ouverture: OUV, faitsAttente: { [EA.cas]: 'fait:appel-inventé' } });
  const q = ecr(lu, 'v').pieceManque;
  assert.equal(q.papier, `${PAP_A} (${TR.quoi} lu : fait:appel-inventé)`);
  assert.doesNotMatch(`${q.papier} ${q.recherche}`, /à ranger/);
  assert.equal(une(DEP471, jeu(lu)).en_attente, 1);
  // entrée sans « trouve » : papier tel qu'écrit
  assert.equal(ecr(journal(), 'v').pieceManque.papier, PAP_A);
  // « trouve » illisible : entrée illisible, aucune pièce
  for (const trouve of [{ quoi: '' , ou: 'mail' }, { quoi: 'a ; b', ou: 'mail' }, 'texte', { quoi: 'x' }]) assert.equal(ecr(journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [{ ...EA, trouve }, ED] } }), 'v').pieceManque, undefined, JSON.stringify(trouve));
});

test('cg-25 (piège, d) : recherche à couverture partielle : texte « recherche partielle » avec ses limites, jamais « non trouvé » seul ; couverture absente ou mal formée : non notée, bloquante', () => {
  const PART = { ...RECH, couverture: 'partielle', limites: ['mails vus en partie (inventé)', 'index du PC non joignable (inventé)'] }; // inventé
  assert.equal(rechercheNotee(PART), true);
  const t = texteRecherche(PART);
  assert.match(t, /non trouvé, recherche partielle, à voir d'abord : mails vus en partie \(inventé\), index du PC non joignable \(inventé\)$/);
  assert.match(texteRecherche(RECH), /non trouvé, recherche complète$/);
  for (const x of [{ couverture: undefined }, { couverture: 'partielle' }, { couverture: 'partielle', limites: [] }, { couverture: 'partielle', limites: [''] }, { couverture: 'partielle', limites: ['a ; b'] }, { couverture: 'complète', limites: ['x'] }, { couverture: 'totale' }]) {
    const rech = { ...RECH, ...x };
    assert.equal(rechercheNotee(rech), false, JSON.stringify(x));
    assert.equal(texteRecherche(rech), null);
    const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [{ ...EA, recherche: rech }, ED] } });
    assert.equal(ecr(r, 'v').pieceManque, undefined);
    assert.equal(une(DEP471, jeu(r)).bloquantes, 1);
  }
  // partielle : en attente (avis Q4), texte rendu dans la pièce et dans le statut de la banque
  const r = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [{ ...EA, recherche: PART }, ED] } });
  assert.equal(ecr(r, 'v').pieceManque.recherche, t);
  assert.equal(une(DEP471, jeu(r)).en_attente, 1);
  const s = statutBanque({ cfg: { ...CFGB, banque_cabinet: { ...BC, recherche: PART } } });
  assert.equal(s.recherche_notee, true); assert.equal(s.recherche, t);
  assert.equal(statutBanque({ cfg: { ...CFGB, banque_cabinet: { ...BC, recherche: { ...RECH, couverture: undefined } } } }).recherche_notee, false);
});

test('cg-26 (cas réel) : ligne « solde dette » (raison de classement réelle : nature non prouvée avec d\'autres pièces, autres comptes suivis non jugés ici) avec la config réelle : bloquante, raison d\'origine hors liste', () => {
  const F = journalDe('FCI');
  const RAISON = 'nature non prouvée : avance entre sociétés (pièce à fournir : convention ou reconnaissance de dette, et relevé de l\'autre société) ; aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)';
  const E = F.leve_attente[F.attente];
  const ED2 = E.find((/** @type {any} */ x) => x.cas === 'attente-decompte-dette');
  const cfg = { ...CFG, contreparties: { [ED2.regle]: ATT }, compte_libelle: [{ regles: [ED2.regle], noms: { 'NOM CONNU': '646001' } }], leve_attente: F.leve_attente };
  const r = journal([lgR('d', ED2.regle, -3000, RAISON, 'Virement solde dette', '2025-07-18')], cfg, 2025);
  assert.equal(ecr(r, 'd').pieceManque, undefined);
  const c = une(DEP471, jeu(r));
  assert.equal(c.bloquantes, 1); assert.equal(c.en_attente, 0);
  assert.ok(c.segments_hors_liste.includes('aucune ligne de montant opposé lue dans les autres comptes suivis (relevés de ces comptes non jugés ici)'), c.segments_hors_liste.join('\n'));
  // jumeau : même ligne, raison d'origine « à prouver » : pièce posée, en attente
  const j = journal([lgR('d', ED2.regle, -3000, 'à prouver', 'Virement solde dette', '2025-07-18')], cfg, 2025);
  assert.equal(ecr(j, 'd').pieceManque?.cas, 'attente-decompte-dette');
  assert.equal(une(DEP471, jeu(j)).en_attente, 1);
  // config réelle : la recherche de chaque entrée dit sa couverture (d), l'assureur son appel trouvé non rangé (c)
  for (const x of E) assert.equal(rechercheNotee(x.recherche), true, x.cas);
  assert.equal(rechercheNotee(F.banque_cabinet.recherche), true);
  const A = E.find((/** @type {any} */ x) => x.cas === 'attente-appel-assureur');
  assert.equal(A.trouve.ou, 'mail');
});

// ---------- relecture 1 du lot FCI-34-attente-cg-2 (G1, M2) : script de casse transformé en test ----------
// « dépend de compte <attente> à prouver » n'est écrit que si TOUTES les jambes du compte d'attente de l'exercice (à-nouveau compris) sont
// « a-prouver » avec leur pièce nommée sur l'écriture ; sinon la cause bloquante d'origine, texte inchangé. Données INVENTÉES.
const NAT = `compte d'attente ${ATT} : nature inconnue ; pièce qui la lève : non nommée en config`;
/** journal inventé avec un à-nouveau du compte d'attente au statut donné (null = aucun à-nouveau au compte d'attente) */
const journalOuv = (/** @type {string | null} */ st, lignes = LIGNES) => journalEntite({ an: AN, cfg: CFG, classement: { colonnes: COL, compteurs: { lignes: lignes.length }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null,
  ouverture: { lignes: [{ compte: '101300', debit: 0, credit: 100000, statut: 'prouve' }, { compte: '512001', debit: 90000, credit: 0, statut: 'prouve' }, st ? { compte: ATT, debit: 10000, credit: 0, statut: st } : { compte: '512001', debit: 10000, credit: 0, statut: 'prouve' }] } }); // inventé
const jambesAtt = (/** @type {any} */ r) => r.journal.ecritures.flatMap((/** @type {any} */ x) => x.lignes.filter((/** @type {any} */ y) => y.compte === ATT).map((/** @type {any} */ y) => `${x.origine}:${y.statut}`));

test('cg-27 (casse G1, relecture 1 du lot -2) : à-nouveau PROUVÉ seul au compte d\'attente + deux lignes nommées : cause d\'origine « nature inconnue », bloquante ; jumeau sans à-nouveau : en attente', () => {
  const r = journalOuv('prouve');
  assert.deepEqual(jambesAtt(r), ['ouverture:prouve', 'banque:a-prouver', 'banque:a-prouver'], 'vraie chaîne : jambe prouvée à l\'ouverture');
  assert.equal(r.journal.balance[ATT].solde, 15000); // inventé
  const L = liasse(jeu(r));
  assert.ok(L.causes_globales.includes(NAT), L.causes_globales.join('\n'));
  assert.ok(!L.causes_globales.includes(`dépend de compte ${ATT} à prouver`));
  assert.equal(nAtt(L), 0);
  // jumeau : aucun à-nouveau au compte d'attente, les deux lignes nommées : référence, en attente
  const J = liasse(jeu(journalOuv(null)));
  assert.ok(J.causes_globales.includes(`dépend de compte ${ATT} à prouver`));
  assert.ok(nAtt(J) > 0);
  // montants et statuts des cases inchangés par la cause (seul le compteur change)
  for (const id of Object.keys(L.cases)) assert.equal(L.cases[id].statut === 'juste', false, id);
});

test('cg-28 (casse G1) : ligne de banque RELIÉE au compte d\'attente (vraie chaîne) + deux lignes nommées : cause d\'origine, bloquante', () => {
  const rel = ['rl', 'b', `${AN}-08-02`, -700, 'Virement relie', 'rl', 'piece', null, 'reliee', '', null, 'preuve inventée']; // inventé
  const cfg = { ...CFG, contreparties: { ...CFG.contreparties, rl: ATT } };
  const r = journalEntite({ an: AN, cfg, classement: { colonnes: COL, compteurs: { lignes: 3 }, lignes: [...LIGNES, rel] }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, ouverture: OUV });
  assert.deepEqual(jambesAtt(r).sort(), ['banque:a-prouver', 'banque:a-prouver', 'banque:reliee']);
  assert.ok(!r.journal.controles.a_prouver.some((/** @type {any} */ y) => y.source === 'rl'), 'la jambe reliée sort de a_prouver');
  const L = liasse(jeu(r));
  assert.ok(L.causes_globales.includes(NAT), L.causes_globales.join('\n'));
  assert.equal(nAtt(L), 0);
});

test('cg-29 (casse G1) : à-nouveau REPRIS, ligne a-prouver sans pièce (entrée manquante), jambe d\'une OD : cause d\'origine, bloquante', () => {
  const R = liasse(jeu(journalOuv('repris-n-1')));
  assert.ok(R.causes_globales.includes(NAT)); assert.equal(nAtt(R), 0);
  // une seule entrée : la ligne « d » reste a-prouver sans pièce
  const r1 = journal(LIGNES, { ...CFG, leve_attente: { [ATT]: [EA] } });
  assert.equal(ecr(r1, 'd').pieceManque, undefined);
  const L1 = liasse(jeu(r1));
  assert.ok(L1.causes_globales.includes(NAT)); assert.equal(nAtt(L1), 0);
  // jambe a-prouver d'une écriture d'OD (aucune pièce posée hors banque) ajoutée au jeu des deux lignes nommées
  const j = jeu(journal());
  j.ecritures.push({ num: 'OD-000009', source: 'od-inventee', origine: 'od', journal: 'OD', date: `${AN}-09-01`, lignes: [{ compte: ATT, debit: 100, credit: 0, statut: 'a-prouver', raison: 'à prouver' }, { compte: '512001', debit: 0, credit: 100, statut: 'prouve' }] }); // inventé
  assert.ok(liasse(j).causes_globales.includes(NAT));
  // pièce d'une autre jambe (compte visé différent) : ne vaut pas pour la jambe du compte d'attente
  const k = jeu(journal()); k.ecritures.find((/** @type {any} */ x) => x.source === 'v').pieceManque.compte = '512001';
  assert.ok(liasse(k).causes_globales.includes(NAT));
});

test('cg-30 (M2, relecture 1 du lot -2) : jambe REPRISE au compte d\'attente construite par la vraie chaîne (journalEntite, à-nouveau repris) : reste dans a_prouver, compte() la juge bloquante ; liasse : cause d\'origine', () => {
  const r = journalOuv('repris-n-1');
  const o = r.journal.controles.a_prouver.filter((/** @type {any} */ y) => y.compte === ATT);
  assert.equal(o.length, 3, 'deux lignes nommées et l\'à-nouveau repris');
  const ouv = r.journal.ecritures.find((/** @type {any} */ x) => x.origine === 'ouverture');
  assert.equal(ouv.lignes.find((/** @type {any} */ y) => y.compte === ATT).statut, 'repris-n-1');
  assert.equal(une(DEP471, jeu(r)).bloquantes, 1, 'compte() : jambe reprise bloquante');
  // jambe PROUVÉE par la vraie chaîne : sort de a_prouver, compte() ne la voit pas : c'est la liasse qui ne doit pas écrire la référence
  const p = journalOuv('prouve');
  assert.equal(p.journal.controles.a_prouver.filter((/** @type {any} */ y) => y.compte === ATT).length, 2);
  assert.ok(!liasse(jeu(p)).causes_globales.includes(DEP471));
});

test('cg-31 (cas voisin, banque reprise) : un contrôle juste et un faux : segment faux hors liste, bloquante ; tous justes : en attente', () => {
  const s = statutBanque({ fecRange: false });
  assert.deepEqual(s.controles.map((/** @type {any} */ c) => c.ok), [true, true, true, false, true, null]);
  const L = liasse(jeu(journal(), [s]));
  assert.ok(L.causes_globales[0].includes('contrôle de la banque reprise faux : ouverture non lue'));
  assert.equal(nAtt(L), 0);
  // contrôle « non vérifié » autre que la capture (texte inconnu de la liste) : bloquant
  const t = structuredClone(statutBanque()); t.controles[2] = { texte: 'réception non vérifiée (inventé)', ok: null };
  assert.equal(nAtt(liasse(jeu(journal(), [t]))), 0);
  assert.ok(nAtt(liasse(jeu(journal(), [statutBanque()]))) > 0, 'jumeau : tous justes');
});
