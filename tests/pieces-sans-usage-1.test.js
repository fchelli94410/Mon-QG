// Lot pieces-sans-usage-1 (29/12/2026) : lignes reliées à des pièces qui n'écrivent aucun usage locatif, au 108000, à prouver, rien déduit. Un essai
// au moins par cas et par panne de docs/lancements/LOT-pieces-sans-usage-1.json. Lignes, biens, vendeurs et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { DOUTES_USAGE, contextePieces, jugerPiece } from '../compta/preuves/compte-piece.js';
import { CHAMPS_PIECE, NATURES, NATURES_RELIEES, NON_VERIFIE, REMBOURSE, VERSION_PAPIERS_LUS, lirePapiersLus } from '../compta/preuves/papiers-lus.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, ATTENTE = '471000', EXPLOITANT = '108000', MENAGE = '606300', DELAI = CFG0.comptes_pieces.delai_remboursement_jours, PLAFOND = CFG0.comptes_pieces.plafond_consommable;
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const PRET = CFG0.comptes_pieces.regles_en_attente[0];
const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', PRET].map((id) => ({ id, sens: 'debit', categorie: { type: 'piece' } })), { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const SANS_USAGE = NATURES['usage-non-ecrit'];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [], ...o });
const PC = (n, montant, o = {}) => ({ cle: `f${n}#1`, domaine: 'lmnp', type: 'facture', theme: 'equipement', vendeur: 'Zorglub', date: '2031-03-08', montant, montant_verifie: true, devise: 'EUR', bien: 'b1', bien_du_dossier: 'b1', remarque: 'lampe', ...o });
const lue = (p, o = {}) => ({ cle: p.cle, ...Object.fromEntries(CHAMPS_PIECE.map((c) => [c, p[c] ?? null])), ...o });
const V = (u, o = {}) => ({ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...o });
const VR = (u, ps, o = {}) => V(u, { verdict: 'reliee', raison: 'reliée', pieces: ps.map((p) => p.cle), biens: [], montant_ocr: false, ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: vs.reduce((m, v) => m.set(v.ligne, [...(m.get(v.ligne) || []), v]), new Map()) });
const libs = (us) => Object.fromEntries(us.map((u) => [u.id, `L ${u.id}`]));
const jambe = (j, l) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === cle(l)); assert.equal(e.length, 1); return e[0].lignes.find((x) => !/^512/.test(x.compte)); };
const tete = (u) => ({ ligne: u.id, compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `L ${u.id}`, papier: 'facture lue' });
/** ligne du tableau « reliees », telle que rangée en base */
const R = (u, ps, o = {}) => ({ ...tete(u), nature: 'usage-non-ecrit', pieces: ps.map((p) => lue(p)), ...o });
const LISTE = (reliees, lignes = []) => ({ version: VERSION_PAPIERS_LUS, lu_le: '2032-01-02', lignes: lignes.length ? lignes : [NEUTRE], ...(reliees ? { reliees } : {}) });
// la liste garde toujours une ligne de l'ancien tableau : un achat de la société, sans pièce
const N = L(90, -707, { date: '2031-02-01' }), UN = U(N), NEUTRE = { ...tete(UN), nature: 'hors-location', pieces: [] };
/** un achat de 34,90 € relié ; ps : ses pièces, r : champs de la liste, credit : remboursement listé, avec : [ligne, unité, verdict] hors de la liste */
const une = ({ ps = [PC(1, 3490)], montant = -3490, r = {}, u = {}, v = {}, vs = null, credit = null, rc = {}, vc = {}, avec = [], o = {}, base = null, l1 = {} } = {}) => {
  const l = L(1, montant, l1), a = U(l, { statut: 'piece-reliee', raison: null, pieces: ps.map((p) => p.cle), ...u }), c = credit ? L(2, credit.montant, { date: '2031-03-20', ...credit }) : null, uc = c ? U(c) : null;
  const banque = [N, l, ...(c ? [c] : []), ...avec.map((x) => x[0])], us = [UN, a, ...(uc ? [uc] : []), ...avec.map((x) => x[1])];
  const brute = LISTE(base === null ? [R(a, ps, { ...(uc ? { remboursement: { ...tete(uc), papier: 'mail de la commande', ...rc } } : {}), ...r })] : base(a, uc)), liste = lirePapiersLus(brute, AN);
  const verdicts = parLigne([V(UN), ...(vs || [VR(a, ps, v)]).map((x) => ({ ligne: a.id, ...x })), ...(uc ? [V(uc, vc)] : []), ...avec.map((x) => x[2] || V(x[1]))]);
  const { cfg, decisions = null, ...reste } = o;
  const j = journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: { ...CFG, ...(cfg || {}) }, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: ps, verdicts, decisions, libelles: libs(us), papiersLus: liste, ...reste });
  return { j, x: jambe(j, l), y: c ? jambe(j, c) : null, id: a.id, idc: uc && uc.id, s: j.sans_justificatif, l, liste, montant };
};
const sansCharge = (j) => assert.ok(!Object.keys(j.balance).some((c) => /^[67]/.test(c) && j.balance[c].solde !== 0));
const admise = (r) => { assert.deepEqual(r.s.papiers_lus.refusees, []); assert.deepEqual([r.x.compte, r.x.debit, r.x.credit, r.x.statut], [EXPLOITANT, -r.montant, 0, 'a-prouver']); sansCharge(r.j); };
const refusee = (r, code, compte = ATTENTE) => { assert.deepEqual(r.s.papiers_lus.refusees.filter((x) => x.ligne === r.id), [{ ligne: r.id, code }]); assert.equal(r.s.papiers_lus.relies.nombre, 0); assert.equal(r.x.compte, compte); };

test('achat relié sans usage écrit : débit du 108000, à prouver, jamais une charge ; compté à part et encore parmi les lignes reliées', () => {
  for (const theme of NATURES_RELIEES.filter((t) => t !== 'menage')) {
    const r = une({ ps: [PC(1, 3490, { theme })] }); admise(r); assert.deepEqual([r.x.debit, r.x.raison], [3490, SANS_USAGE]);
    assert.deepEqual(r.s.papiers_lus, { lu_le: '2032-01-02', nombre: 2, debit: 4197, credit: 0, relies: { nombre: 1, debit: 3490, credit: 0 }, refusees: [] });
    assert.deepEqual(r.j.compteurs.pieces_reliees, { total: 1, comptes: {}, attente: { [SANS_USAGE]: 1 } }); assert.equal(r.j.balance[ATTENTE], undefined);
  }
});

test('ligne payée pour trois factures, dont une « à vérifier » et une sans logement : une seule écriture du débit entier, jamais coupée', () => {
  const r = une({ montant: -8190, ps: [PC(1, 920, { theme: 'autre' }), PC(2, 2660, { bien: null, remarque: 'tondeuse | adressée à la société : à vérifier' }), PC(3, 4610, { bien: null, bien_du_dossier: 'b2' })] });
  admise(r); assert.equal(r.x.debit, 8190); assert.equal(r.j.ecritures.filter((e) => e.source === cle(r.l)).length, 1);
});

test('ménage livré à un logement et rangé dans le dossier d\'un autre : 108000 ; bien et dossier d\'accord : la charge gagne et la liste est dite refusée', () => {
  admise(une({ ps: [PC(1, 3490, { theme: 'menage', bien_du_dossier: 'b2' })] }));
  refusee(une({ ps: [PC(1, 3490, { theme: 'menage' })] }), 'charge-possible', MENAGE);
});

test('ligne à deux pièces, l\'une donnant seule une charge, l\'autre non : refusée, reste au compte d\'attente', () => {
  const m = PC(1, 1490, { theme: 'menage' }), a = PC(2, 2000);
  refusee(une({ ps: [m, a] }), 'charge-possible'); refusee(une({ ps: [a, m] }), 'charge-possible');
});

test('pièces nommées différentes des pièces reliées, en moins ou en trop : refusée', () => {
  const p = PC(1, 1490), q = PC(2, 2000);
  refusee(une({ ps: [p, q], r: { pieces: [lue(p)] } }), 'recherche-a-refaire');
  refusee(une({ ps: [p, q], r: { pieces: [lue(p), lue(q), lue(PC(3, 1))] } }), 'recherche-a-refaire');
  refusee(une({ ps: [p, q], u: { pieces: [p.cle] } }), 'recherche-a-refaire');
});

test('pièce changée depuis la lecture, champ par champ, disparue ou en double : refusée', () => {
  const p = PC(1, 3490);
  for (const [c, x] of Object.entries({ theme: 'mobilier', vendeur: 'Autre', date: '2031-03-07', montant: 3491, bien: 'b2', bien_du_dossier: 'b2', remarque: 'usage : logement loué', type: 'ticket', devise: null, domaine: 'fci' })) refusee(une({ r: { pieces: [lue(p, { [c]: x })] } }), 'papier-change');
  refusee(une({ o: { pieces: [] } }), 'papier-change'); refusee(une({ o: { pieces: [p, { ...p }] } }), 'papier-change');
});

test('seconde pièce d\'un autre exercice, d\'une autre devise, non vérifiée ou illisible : refusée, même si la première est arrêtée pour sa nature', () => {
  const p = PC(1, 1490, { theme: 'autre' });
  for (const [o, code] of [[{ date: '2030-12-30' }, 'autre-annee'], [{ date: null }, 'autre-annee'], [{ devise: 'USD' }, 'papier-douteux'], [{ devise: null }, 'papier-douteux'], [{ montant_verifie: false }, 'papier-douteux'], [{ montant_verifie: false, montant_ocr: true }, 'papier-douteux'], [{ remarque: 'total illisible, à vérifier' }, 'papier-douteux'], [{ remarque: 'articles illisibles, à vérifier' }, 'papier-douteux'], [{ remarque: 'remboursement partiel' }, 'papier-douteux'], [{ remarque: 'note de crédit' }, 'papier-douteux']]) {
    refusee(une({ ps: [p, PC(2, 2000, o)] }), code); refusee(une({ ps: [PC(2, 2000, o), p] }), code);
  }
});

test('montant lu par OCR : admis seulement si la banque le confirme, pour une seule pièce', () => {
  const ps = [PC(1, 3490, { montant_verifie: false, montant_ocr: true })];
  admise(une({ ps, v: { montant_ocr: true, ocr_confirme_banque: true } })); refusee(une({ ps, v: { montant_ocr: true } }), 'recherche-a-refaire'); refusee(une({ ps }), 'papier-douteux');
  refusee(une({ ps: [PC(1, 1490), PC(2, 2000, { montant_verifie: false, montant_ocr: true })], v: { montant_ocr: true, ocr_confirme_banque: true } }), 'papier-douteux');
});

test('avoir, énergie, eau, assurance, copropriété, impôt, conciergerie : jamais cachés au 108', () => {
  for (const o of [{ type: 'avoir' }, { type: 'appel-fonds' }, ...['energie', 'eau', 'assurance', 'copro', 'impots', 'conciergerie', 'travaux', null].map((theme) => ({ theme }))]) refusee(une({ ps: [PC(1, 3490, { bien: null, ...o })] }), 'nature-contraire');
});

test('somme différente du débit d\'un centime, ou dépense au-dessus du plafond : refusée ; au plafond : admise', () => {
  refusee(une({ ps: [PC(1, 3489)] }), 'montant-different'); refusee(une({ ps: [PC(1, 1490), PC(2, 2001)] }), 'montant-different');
  refusee(une({ montant: -PLAFOND - 1, ps: [PC(1, PLAFOND + 1)] }), 'a-immobiliser-possible'); admise(une({ montant: -PLAFOND, ps: [PC(1, PLAFOND)] }));
});

test('même pièce reliée à une autre ligne, ou montant déjà compté ailleurs : refusée', () => {
  const p = PC(1, 3490), l = L(5, -3490, { date: '2031-05-10' }), u = U(l, { statut: 'piece-reliee', pieces: [p.cle] });
  refusee(une({ avec: [[l, u, VR(u, [p])]] }), 'papier-deja-utilise');
  const od = (m) => [{ journal: 'OD', journalLib: 'OD', date: '2031-12-31', piece: 'x', source: 'x', lib: 'x', statut: 'prouve', lignes: [{ compte: '606300', debit: m, credit: 0 }, { compte: '401000', debit: 0, credit: m }] }];
  for (const [ps, m] of [[[p], 3490], [[PC(1, 1490), PC(2, 2000)], 2000]]) assert.deepEqual(une({ ps, o: { od: od(m) } }).s.papiers_lus.refusees.map((x) => x.code), ['deja-en-charge-possible']);
});

test('crédit du même montant après l\'achat, hors de la liste : refusée ; avant l\'achat ou après le délai : sans effet ; en janvier dans la banque : refusée', () => {
  const avec = (date) => { const l = L(6, 3490, { date }); return [[l, U(l)]]; };
  refusee(une({ avec: avec('2031-03-25') }), 'remboursement-possible'); admise(une({ avec: avec('2031-03-09') })); admise(une({ avec: avec('2031-09-09') }));
  const fin = { l1: { date: '2031-12-20' }, ps: [PC(1, 3490, { date: '2031-12-19' })] }, r = une(fin); admise(r); assert.equal(r.x.raison, `${SANS_USAGE} ; ${NON_VERIFIE}`);
  const jan = L(8, 3490, { date: '2032-01-12', releve: 'r2' }); refusee(une({ ...fin, avec: [[jan, U(jan)]] }), 'remboursement-possible');
});

test('remboursement partiel de la même commande, listé avec sa sortie : débit et crédit au 108000, jamais une recette', () => {
  const r = une({ credit: { montant: 1500 } }); admise(r);
  assert.deepEqual([r.y.compte, r.y.credit, r.y.statut, r.y.raison], [EXPLOITANT, 1500, 'a-prouver', `${SANS_USAGE} ; ${REMBOURSE}`]);
  assert.deepEqual(r.s.papiers_lus.relies, { nombre: 2, debit: 3490, credit: 1500 }); assert.equal(r.j.balance[ATTENTE], undefined);
});

test('achat relié payé par carte : à sa date d\'achat, compté parmi les lignes reliées ; achat de l\'année d\'avant : refusé', () => {
  const carte = (achat) => {
    const l = L(1, -5000, { libelle: 'CARTE', date: '2031-03-31' }), p = PC(1, 3490), a = U(l, { montant: -3490, date_achat: achat, statut: 'piece-reliee', pieces: [p.cle] }, 1), b = U(l, { montant: -1510, date_achat: '2031-03-05' }, 2), us = [UN, a, b];
    return { a, j: journalLmnp({ an: AN, banque: [N, l], classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [p], verdicts: parLigne([V(UN), VR(a, [p]), V(b)]), decisions: null, libelles: libs(us), papiersLus: lirePapiersLus(LISTE([R(a, [p])]), AN) }) };
  };
  const r = carte('2031-03-06'), e = r.j.ecritures.find((x) => x.source === r.a.id); assert.equal(r.j.erreur, undefined); assert.equal(e.date, '2031-03-06'); assert.deepEqual(e.lignes.filter((x) => x.compte === EXPLOITANT).map((x) => x.debit), [3490]);
  assert.deepEqual(r.j.compteurs.pieces_reliees, { total: 1, comptes: {}, attente: { [SANS_USAGE]: 1 } });
  assert.deepEqual(carte('2030-12-30').j.sans_justificatif.papiers_lus.refusees.map((x) => x.code), ['autre-annee']);
});

test('remboursement partiel hors de la liste : reste au compte d\'attente, la sortie est admise (limite dite)', () => {
  const l = L(6, 1500, { date: '2031-03-25' }), r = une({ avec: [[l, U(l)]] }); admise(r); assert.equal(jambe(r.j, l).compte, ATTENTE);
});

test('remboursement égal, supérieur, antérieur, d\'un autre exercice ou nommé deux fois : liste refusée en entier', () => {
  const illisible = (r) => { assert.deepEqual(r.liste, { ok: false }); assert.equal(r.x.compte, ATTENTE); assert.equal(r.j.raisons.some((x) => x.code === 'papiers-lus-illisible'), true); };
  for (const credit of [{ montant: 3490 }, { montant: 3491 }, { montant: 1500, date: '2031-03-09' }]) illisible(une({ credit }));
  illisible(une({ credit: { montant: 1500 }, rc: { date: '2032-01-05' } })); illisible(une({ credit: { montant: 1500 }, rc: { montant: -1500 } }));
  const a = U(L(1, -3490)), b = U(L(3, -3490)), c = { ...tete(U(L(2, 1500, { date: '2031-03-20' }))) }, ps = [PC(1, 3490)];
  assert.deepEqual(lirePapiersLus(LISTE([R(a, ps, { remboursement: c }), R(b, [PC(2, 3490)], { remboursement: c })]), AN), { ok: false });
  assert.deepEqual(lirePapiersLus(LISTE([R(a, ps, { remboursement: [c, c] })]), AN), { ok: false });
});

test('remboursement partiel : une jambe refusée entraîne l\'autre, dans les deux sens', () => {
  const codes = (r) => { assert.equal(r.x.compte, ATTENTE); assert.equal(r.y.compte, ATTENTE); return Object.fromEntries(r.s.papiers_lus.refusees.map((x) => [x.ligne === r.id ? 'sortie' : 'credit', x.code])); };
  assert.deepEqual(codes(une({ credit: { montant: 1500 }, r: { libelle: 'autre' } })), { sortie: 'ligne-changee', credit: 'paire-refusee' });
  assert.deepEqual(codes(une({ credit: { montant: 1500 }, rc: { libelle: 'autre' } })), { sortie: 'paire-refusee', credit: 'ligne-changee' });
  assert.deepEqual(codes(une({ credit: { montant: 1500 }, vc: { pieces: ['f9#1'] } })), { sortie: 'paire-refusee', credit: 'papier-possible' });
});

test('remboursement partiel trop tardif, ou du même montant qu\'une autre dépense qui le précède : les deux refusés', () => {
  const tard = new Date(Date.parse('2031-03-10') + (DELAI + 1) * 86400000).toISOString().slice(0, 10), juste = new Date(Date.parse('2031-03-10') + DELAI * 86400000).toISOString().slice(0, 10);
  const t = une({ credit: { montant: 1500, date: tard } }); assert.deepEqual(t.s.papiers_lus.refusees.map((x) => x.code).sort(), ['paire-refusee', 'remboursement-possible']); admise(une({ credit: { montant: 1500, date: juste } }));
  const l = L(7, -1500, { date: '2031-03-12' }), charge = U(l, { regle: 'charge', type: 'lmnp', pcg: '614000', bien: 'b1', statut: 'a-prouver' });
  const r = une({ credit: { montant: 1500 }, avec: [[l, charge]] }); assert.deepEqual(r.s.papiers_lus.refusees.map((x) => x.code).sort(), ['autre-depense-possible', 'paire-refusee']); assert.equal(r.x.compte, ATTENTE); assert.equal(r.y.compte, ATTENTE);
  const apres = L(7, -1500, { date: '2031-03-21' }); admise(une({ credit: { montant: 1500 }, avec: [[apres, { ...charge, id: `${cle(apres)}#0`, date: apres.date }]] }));
});

/** paires de l'ancien tableau : journal d'une liste sans « reliees » */
const ancien = (lignes, banque, us, verdicts) => journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: CFG, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2'], biensConnus: BIENS, pieces: [], verdicts: verdicts || parLigne(us.map((u) => V(u))), decisions: null, libelles: libs(us), papiersLus: lirePapiersLus({ version: VERSION_PAPIERS_LUS, lu_le: '2032-01-02', lignes }, AN) });
const P = (u, o = {}) => ({ ...tete(u), nature: 'hors-location', pieces: [], ...o });

test('paire de l\'ancien tableau quand une autre dépense du même montant précède le crédit : refusée ; dépense listée et admise, ou virement propre : sans effet', () => {
  const a = L(1, -3490), b = L(2, 3490, { date: '2031-03-20' }), d = L(3, -3490, { date: '2031-03-15' }), [ua, ub, ud] = [a, b, d].map((l) => U(l)), charge = { ...ud, regle: 'charge', type: 'lmnp', pcg: '614000', bien: 'b1', statut: 'a-prouver' };
  const paire = [P(ua), P(ub, { annule: ua.id })], j = ancien(paire, [a, b, d], [ua, ub, charge]);
  assert.deepEqual(j.sans_justificatif.papiers_lus.refusees.map((x) => x.code).sort(), ['autre-depense-possible', 'paire-refusee']); assert.equal(jambe(j, b).compte, ATTENTE);
  assert.deepEqual(ancien(paire, [a, b], [ua, ub]).sans_justificatif.papiers_lus.refusees, []);
  // toute autre dépense compte, quel que soit son rangement ; seul un virement entre comptes suivis ne compte pas
  const codes = (o, l = d) => ancien(paire, [a, b, l], [ua, ub, U(l, o)]).sans_justificatif.papiers_lus.refusees.length;
  for (const o of [{ type: 'intermediaire' }, { type: 'pret' }, { type: 'perso', statut: 'perso' }, { statut: 'annulee' }, { statut: 'hors-lmnp' }, {}]) assert.equal(codes(o), 2, JSON.stringify(o));
  assert.equal(codes({ type: 'interne' }), 0);
  // dépense sans classement, ou au classement incohérent : elle compte aussi ; après le crédit ou d'un autre montant : non
  const nue = (l, us = []) => ancien(paire, [a, b, l], [ua, ub, ...us]).sans_justificatif.papiers_lus.refusees.map((x) => x.code).sort(), non = ['autre-depense-possible', 'paire-refusee'];
  assert.deepEqual(nue(d), non); assert.deepEqual(nue(d, [U(d, { journal_ok: false })]), non); assert.deepEqual(nue(d, [U(d, { montant: -3489 })]), non);
  assert.deepEqual(nue({ ...d, date: '2031-03-21' }), []); assert.deepEqual(nue({ ...d, montant: -3489 }), []); assert.deepEqual(nue({ ...d, montant: 3490 }), []);
  const avant = (n) => ({ ...d, date: new Date(Date.parse(b.date) - n * 86400000).toISOString().slice(0, 10) }); // délai : au jour près
  const tot = L(2, 3490, { date: '2031-06-20' }), ut = U(tot), loin = (n) => { const x = { ...d, date: new Date(Date.parse(tot.date) - n * 86400000).toISOString().slice(0, 10) }, m = L(1, -3490, { date: '2031-06-10' }), um = U(m); return ancien([P(um), P(ut, { annule: um.id })], [m, tot, x], [um, ut, U(x)]).sans_justificatif.papiers_lus.refusees.length; };
  assert.equal(codes({}, avant(0)), 2); assert.equal(loin(DELAI), 2); assert.equal(loin(DELAI + 1), 0);
  const c = L(4, 3490, { date: '2031-03-21' }), uc = U(c); assert.deepEqual(ancien([...paire, P(ud), P(uc, { annule: ud.id })], [a, b, c, d], [ua, ub, uc, ud]).sans_justificatif.papiers_lus.refusees, []);
  const w = { ...b, compte: 'B' }, uw = U(w), propre = { nature: 'virement-propre' }; assert.deepEqual(ancien([P(ua, propre), P(uw, { ...propre, annule: ua.id })], [a, w, d], [ua, uw, charge]).sans_justificatif.papiers_lus.refusees, []);
});

test('refus en chaîne : une paire refusée fait refuser le crédit d\'une autre du même montant, quel que soit l\'ordre des lignes', () => {
  const a = L(1, -3490), b = L(2, 3490, { date: '2031-03-20' }), d = L(3, -3490, { date: '2031-03-15' }), c = L(4, 3490, { date: '2031-03-21' }), us = [a, b, c, d].map((l) => U(l)), [ua, ub, uc, ud] = us;
  const p1 = [P(ua), P(ub, { annule: ua.id })], p2 = [P(ud, { libelle: 'autre' }), P(uc, { annule: ud.id })], vu = (ls) => Object.fromEntries(ancien(ls, [a, b, c, d], us).sans_justificatif.papiers_lus.refusees.map((x) => [x.ligne, x.code]));
  const attendu = { [ud.id]: 'ligne-changee', [uc.id]: 'paire-refusee', [ub.id]: 'autre-depense-possible', [ua.id]: 'paire-refusee' };
  assert.deepEqual(vu([...p1, ...p2]), attendu); assert.deepEqual(vu([...p2, ...p1].reverse()), attendu);
  // chaîne à trois : une dépense hors de la liste refuse la paire 1 (vue par elle seule), qui refuse la paire 2
  const x = (rang, date, m = -3490) => L(rang, m, { date }), h = x(20, '2031-02-01'), s1 = x(21, '2031-03-01'), k1 = x(22, '2031-04-01', 3490), s2 = x(23, '2031-06-20'), k2 = x(24, '2031-05-25', 3490), s0 = x(25, '2031-05-20');
  const ls = [h, s1, k1, s0, k2, s2], [uh, u1, w1, u0, w2, u2] = ls.map((l) => U(l)), q1 = [P(u1), P(w1, { annule: u1.id })], q2 = [P(u0), P(w2, { annule: u0.id })];
  const trois = (l) => Object.fromEntries(ancien(l, ls, [uh, u1, w1, u0, w2, u2]).sans_justificatif.papiers_lus.refusees.map((y) => [y.ligne, y.code])), chaine = { [w1.id]: 'autre-depense-possible', [u1.id]: 'paire-refusee', [w2.id]: 'autre-depense-possible', [u0.id]: 'paire-refusee' };
  assert.deepEqual(trois([...q1, ...q2]), chaine); assert.deepEqual(trois([...q2, ...q1]), chaine);
  // trois paires : chacune n'est arrêtée que par la sortie de la précédente, une fois refusée ; il faut un tour par paire dans le pire ordre
  const j = (/** @type {number} */ n) => new Date(Date.parse('2031-02-01') + n * 86400000).toISOString().slice(0, 10), pas = DELAI - 1;
  const t = [x(30, j(0)), ...[1, 2, 3].flatMap((n) => [x(30 + n, j(n * pas)), x(40 + n, j(n * pas + 1), 3490)])], ut = t.map((l) => U(l)), qs = [1, 3, 5].map((n) => [P(ut[n]), P(ut[n + 1], { annule: ut[n].id })]);
  for (const o of [[0, 1, 2], [2, 1, 0], [1, 2, 0]]) assert.equal(ancien(o.flatMap((n) => qs[n]), t, ut).sans_justificatif.papiers_lus.refusees.length, 6);
});

test('mauvais tableau : ligne reliée dans l\'ancien, ligne sans pièce dans le nouveau : refusées ; même ligne dans les deux : liste refusée en entier', () => {
  const a = U(L(1, -3490), { statut: 'piece-reliee', pieces: ['f1#1'] }), j = ancien([P(a)], [L(1, -3490)], [a]); assert.deepEqual(j.sans_justificatif.papiers_lus.refusees, [{ ligne: a.id, code: 'papier-retrouve' }]);
  refusee(une({ u: { statut: 'piece-attendue' } }), 'sans-objet');
  assert.deepEqual(lirePapiersLus(LISTE([R(UN, [PC(1, 707)])]), AN), { ok: false });
});

test('choix de l\'utilisateur, dette de l\'exercice précédent, ligne changée, achat de l\'année d\'avant : refusée et dite', () => {
  const id = 'A|r1|1#0', d = { compte: 'A', date: '2031-03-10', date_achat: null, montant: -3490, libelle: `L ${id}`, choix: 'ne-pas-compter', le: '2032-01-02T10:00:00.000Z' };
  refusee(une({ o: { decisions: { [id]: d } } }), 'choix-de-l-utilisateur');
  for (const r of [{ libelle: 'autre' }, { montant: -3489 }, { date: '2031-03-11' }, { compte: 'B' }, { date_achat: '2031-03-09' }]) refusee(une({ r }), 'ligne-changee');
  const dette = une({ o: { dettesAvant: { lignes: new Map([[id, { sort: 'regle', compte: '401000', lib: 'x', raison: null }]]), attente: new Map(), doutes: new Map(), montants: new Set(), comptes: new Set() } } });
  assert.deepEqual(dette.s.papiers_lus.refusees, [{ ligne: id, code: 'deja-en-charge-possible' }]); assert.notEqual(dette.x.compte, EXPLOITANT);
});

test('verdict absent, en double, d\'un autre sens ou non vérifié : recherche à refaire, reste au compte d\'attente', () => {
  const v = { verdict: 'reliee', pieces: ['f1#1'], montant_ocr: false };
  for (const vs of [[], [v, v], [{ ...v, verdict: 'a-prouver' }], [{ ...v, montant_ocr: undefined }], [{ ...v, pieces: null }]]) refusee(une({ vs }), 'recherche-a-refaire');
});

test('motif technique (biens, pièces ou verdicts non fournis, autre entité, règle de prêt) : refusée, jamais au 108', () => {
  refusee(une({ o: { biensConnus: null } }), 'recherche-a-refaire'); refusee(une({ o: { pieces: null } }), 'recherche-a-refaire'); refusee(une({ o: { verdicts: null } }), 'recherche-a-refaire');
  refusee(une({ ps: [PC(1, 3490, { domaine: 'fci' })] }), 'nature-contraire'); refusee(une({ u: { regle: PRET } }), 'nature-contraire');
  refusee(une({ ps: [PC(1, 3490, { theme: 'menage', bien: 'inconnu', bien_du_dossier: null })] }), 'papier-douteux'); // bien inconnu de la configuration
});

test('liste sans « reliees » : journal identique au champ près ; tableau d\'une autre forme : illisible en entier, bloquante', () => {
  const sans = une({ base: () => null }), vide = une({ base: () => [] }); assert.deepEqual(vide.j, sans.j); assert.equal(sans.s.papiers_lus.relies, undefined); assert.equal(sans.x.compte, ATTENTE);
  const a = U(L(1, -3490)), ps = [PC(1, 3490)], bon = R(a, ps), { remarque: _r, ...court } = lue(ps[0]);
  assert.equal(lirePapiersLus(LISTE([bon]), AN).ok, true);
  for (const x of ['x', null, {}, [null], [bon, bon], [{ ...bon, nature: 'hors-location' }], [{ ...bon, pieces: [] }], [{ ...bon, pieces: ['f1#1'] }], [{ ...bon, pieces: [court] }], [{ ...bon, pieces: [lue(ps[0]), lue(ps[0])] }], [{ ...bon, montant: 3490 }], [{ ...bon, papier: ' ' }], [{ ...bon, remboursement: null }]]) assert.deepEqual(lirePapiersLus({ ...LISTE([]), reliees: x }, AN), { ok: false }, JSON.stringify(x));
});

test('raisons d\'usage : les phrases que le juge des pièces rend vraiment, une par motif', () => {
  const x = contextePieces({ an: AN, cfg: CFG0.comptes_pieces, pieces: [], biensConnus: BIENS, quotes: new Set(), credits: [] }), dit = (o) => jugerPiece(PC(1, 3490, o), x).raison;
  assert.deepEqual([dit({ remarque: 'à vérifier' }), dit({}), dit({ theme: 'autre' }), dit({ theme: 'menage', bien: null }), dit({ theme: 'menage', bien_du_dossier: 'b2' })], [...DOUTES_USAGE]);
});
