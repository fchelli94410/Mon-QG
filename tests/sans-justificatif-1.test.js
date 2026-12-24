// Lot SJ-1 (23/12/2026) : dépense sans justificatif validée par l'utilisateur, calcul du journal LMNP. Écrit avant le code ; un test au
// moins par cas et par panne de docs/lancements/LOT-SJ-1.json. Lignes, biens, libellés et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { journalLmnp } from '../compta/preuves/journal-lmnp.js';
import { comparerFec } from '../compta/preuves/fec-comptes.js';
import { VERSION_DECISIONS, erreursSansJustificatif, lireDecisions } from '../compta/preuves/sans-justificatif.js';
import { CLES, CLE_DECISIONS, rangerJournalLmnp } from '../api/_compta_journal_lmnp.js';
import { ARRETS, RAISONS } from '../compta/preuves/journal-message.js';
import { creerFaits, stockageMemoire, cleJeu, cleFin } from '../api/_faits.js';
import { depotMemoire } from '../api/_pieces.js';
import { VERSION_JEU_CLASSEMENT, empreinteConfig } from '../compta/faits/classement.js';
import { VERSION_VERDICTS } from '../compta/preuves/verdicts.js';
import { empreinteVerdicts } from '../compta/faits/classement-verdicts.js';

const req = createRequire(import.meta.url), CFG0 = req('../config/journal-entites.json').lmnp;
const AN = 2031, ATTENTE = '471000', EXPLOITANT = '108000';
const CFG = { ...CFG0, comptes: { A: '512910', B: '512920' }, journaux: { A: { code: 'BA', lib: 'Banque A' }, B: { code: 'BB', lib: 'Banque B' } }, intermediaires: {} };
const PRET = CFG0.comptes_pieces.regles_en_attente[0], IMPOT = CFG0.sans_justificatif.regles_refusees[0];
const CFGC = { prets: [], quotesParts: {}, regles: [...['piece', PRET, IMPOT].map((id) => ({ id, sens: 'debit', categorie: { type: 'piece' } })), { id: 'loyer', sens: 'credit', categorie: { type: 'lmnp', compte: '706300', bien: 'b1' } }, { id: 'interne', categorie: { type: 'interne' } }, { id: 'perso', categorie: { type: 'perso' } }, { id: 'charge', sens: 'debit', categorie: { type: 'lmnp', compte: '614000', bien: 'b1' } }] };
const BIENS = [{ id: 'b1', nom: 'Bien Un (studio)', nomCourt: 'Bien Un', type: 'bien' }, { id: 'b2', nom: 'Bien Deux', nomCourt: 'Bien Deux', type: 'bien' }, { id: 'commun', nom: 'Commun', type: 'commun' }];
const AN_VIDE = [{ compte: '213000', debit: 5000, credit: 0 }, { compte: '108000', debit: 0, credit: 5000 }];
const L = (rang, montant, o = {}) => ({ compte: 'A', releve: 'r1', rang, date: '2031-03-10', montant, libelle: `ZORGLUB ${rang}`, ...o });
const cle = (l) => `${l.compte}|${l.releve}|${l.rang}`;
const U = (l, o = {}, part = 0) => ({ id: `${cle(l)}#${part}`, compte: l.compte, date: l.date, date_achat: null, montant: l.montant, regle: 'piece', type: 'piece', pcg: null, bien: null, statut: 'piece-attendue', raison: 'pièce attendue : aucune', journal_ok: true, pieces: [], ...o });
const V = (u, o = {}) => ({ ligne: u.id, verdict: 'a-prouver', raison: 'aucune pièce', pieces: [], ...o });
const D = (u, o = {}) => ({ compte: u.compte, date: u.date, date_achat: u.date_achat ?? null, montant: u.montant, libelle: `lib ${u.id}`, choix: 'compter', bien: 'b1', nature: 'fournitures', annee_charge: AN, le: '2032-01-02T10:00:00.000Z', ...o });
const parLigne = (vs) => ({ ok: true, sha: 'x', parLigne: new Map(vs.map((v) => [v.ligne, [v]])) });
const libs = (us) => Object.fromEntries(us.map((u) => [u.id, `lib ${u.id}`]));
const J = (banque, us, decisions, o = {}) => { const { cfg, ...reste } = o; return journalLmnp({ an: AN, banque, classement: us, cfgClassement: CFGC, cfg: { ...CFG, ...(cfg || {}) }, ouvertures: AN_VIDE, od: [], biensQuotePart: ['b2', 'Bien Deux'], biensConnus: BIENS, pieces: [], verdicts: parLigne(us.map((u) => V(u))), decisions, libelles: libs(us), ...reste }); };
const jambe = (j, l) => { assert.equal(j.erreur, undefined); const e = j.ecritures.filter((x) => x.source === cle(l)); assert.equal(e.length, 1); return e[0].lignes.find((x) => !/^512/.test(x.compte)); };
/** une dépense de 34,90 € : { j, x : jambe, s : sans_justificatif } */
const un = (d = {}, o = {}, { m = -3490, u = {}, l = {}, avec = [], v = null } = {}) => {
  const li = L(1, m, l), un1 = U(li, u), autres = avec.map((x) => x.u), us = [un1, ...autres];
  const j = J([li, ...avec.map((x) => x.l)], us, d === null ? null : { [un1.id]: D(un1, d) }, { ...(v ? { verdicts: parLigne([V(un1, v), ...autres.map((y) => V(y))]) } : {}), ...o });
  return { j, x: jambe(j, li), s: j.sans_justificatif, id: un1.id };
};
const compte = (r, num, reserve) => { assert.equal(r.x.compte, num); assert.equal(r.x.statut, 'a-prouver', 'jamais prouvé'); assert.match(r.x.raison, /^sans justificatif : validé par l'utilisateur/); assert.deepEqual(r.s.refusees, []); assert.equal(r.s.comptees.length, 1); if (reserve) assert.match(r.x.raison, reserve); };
const refuse = (r, code, num = ATTENTE) => { assert.deepEqual(r.s.refusees, [{ ligne: r.id, code }]); assert.deepEqual([r.s.comptees, r.s.non_comptees, r.s.total], [[], [], 0]); assert.equal(r.x.compte, num); assert.doesNotMatch(String(r.x.raison), /validé par l'utilisateur/); };
/** ce que le juge des décisions rend ; liste à trancher et chiffres : sans-justificatif-2.test.js */
const choix = ({ comptees, total, non_comptees, refusees }) => ({ comptees, total, non_comptees, refusees });
const nombre = (j, code) => { const x = j.raisons.find((y) => y.code === code); return x ? x.nombre : 0; };

test('achat validé : compté TTC au compte de la nature, à part, jamais prouvé ; l\'attente baisse d\'autant', () => {
  const sans = un(null), r = un(); compte(r, '606300'); assert.equal(r.x.debit, 3490);
  assert.deepEqual(choix(r.s), { comptees: [{ source: r.id, compte: '606300', montant: 3490 }], total: 3490, non_comptees: [], refusees: [] });
  assert.equal(sans.j.balance[ATTENTE].solde, 3490); assert.equal(r.j.balance[ATTENTE], undefined); assert.equal(r.j.balance['606300'].statut, 'a-prouver');
  assert.equal(nombre(r.j, 'sans-justificatif'), 1); assert.equal(nombre(r.j, 'lignes-a-prouver'), nombre(sans.j, 'lignes-a-prouver') - 1); assert.equal(r.j.controles.a_prouver.length, sans.j.controles.a_prouver.length);
  assert.equal(r.j.compteurs.sans_justificatif, 1); assert.equal(r.j.controles.equilibre, true);
  for (const [nature, num] of [['reparation', '615200'], ['energie-eau', '606100'], ['internet', '626200'], ['assurance-logement', '616120']]) compte(un({ nature }), num, nature === 'reparation' ? null : /période non lue/);
});

test('part de carte : même effet, à la date d\'achat ; achat de l\'année d\'avant ou date illisible : refusé', () => {
  const l = L(1, -5000), faire = (date_achat) => { const a = U(l, { montant: -3000, date_achat }, 1), b = U(l, { montant: -2000, date_achat: '2031-03-02' }, 2); return { a, j: J([l], [a, b], { [a.id]: D(a) }) }; };
  const { a, j } = faire('2031-03-01'), e = j.ecritures.find((x) => x.source === a.id); assert.equal(e.date, '2031-03-01'); assert.deepEqual(e.lignes.map((x) => [x.compte, x.statut]), [[CFG.carte, 'prouve'], ['606300', 'a-prouver']]); assert.equal(j.sans_justificatif.total, 3000);
  for (const [d, code, num] of [['2030-12-28', 'autre-annee', EXPLOITANT], [null, 'date-achat-illisible', ATTENTE], ['2031-04-01', 'date-achat-illisible', ATTENTE]]) {
    const r = faire(d); assert.deepEqual(r.j.sans_justificatif.refusees, [{ ligne: r.a.id, code }]); assert.equal(r.j.sans_justificatif.total, 0); assert.equal(r.j.ecritures.find((x) => x.source === r.a.id).lignes[1].compte, num);
  }
});

test('carte à prélèvement zéro : l\'achat validé est compté à sa date ; remboursé du même montant : refusé', () => {
  const l = L(1, 0), faire = (retour) => { const a = U(l, { montant: -3000, date_achat: '2031-03-01' }, 1), us = [a, ...retour.map((m, i) => U(l, { montant: m, date_achat: '2031-03-05' }, i + 2))]; return J([l], us, { [a.id]: D(a) }).sans_justificatif; };
  assert.equal(faire([1000, 2000]).total, 3000); assert.deepEqual(faire([3000]).refusees.map((x) => x.code), ['remboursement-possible']);
});

test('douze paiements pareils : onze comptés, celui dont le montant a changé est refusé', () => {
  const ls = Array.from({ length: 12 }, (_, i) => L(i + 1, -1310, { date: `2031-${String(i + 1).padStart(2, '0')}-05` })), us = ls.map((l) => U(l));
  const d = Object.fromEntries(us.map((u) => [u.id, D(u, { nature: 'assurance-logement' })])); d[us[4].id].montant = -1300;
  const s = J(ls, us, d).sans_justificatif; assert.equal(s.comptees.length, 11); assert.equal(s.total, 11 * 1310); assert.deepEqual(s.refusees, [{ ligne: us[4].id, code: 'ligne-changee' }]);
});

test('ligne changée : date, compte, date d\'achat, libellé différent ou absent', () => {
  for (const d of [{ date: '2031-03-11' }, { compte: 'B' }, { date_achat: '2031-03-01' }, { libelle: 'autre achat' }, { libelle: undefined }]) refuse(un(d), 'ligne-changee');
  refuse(un({}, { libelles: {} }), 'ligne-changee'); refuse(un({}, { libelles: undefined }), 'ligne-changee');
});

test('crédit du même montant dans les 90 jours : refusé ; après ou avant : compté ; fin d\'exercice : réserve', () => {
  const credit = (date) => { const l = L(2, 3490, { date }); return { avec: [{ l, u: U(l) }] }; };
  refuse(un({}, {}, credit('2031-04-10')), 'remboursement-possible'); refuse(un({ choix: 'ne-pas-compter' }, {}, credit('2031-03-10')), 'remboursement-possible');
  refuse(un({}, {}, credit('2031-06-08')), 'remboursement-possible'); compte(un({}, {}, credit('2031-06-09')), '606300'); // 90 et 91 jours
  compte(un({}, {}, credit('2031-03-01')), '606300');
  refuse(un({}, {}, { v: { verdict: 'annule', contrepartie: 'x' } }), 'remboursement-possible');
  compte(un({}, {}, { l: { date: '2031-11-20' } }), '606300', /remboursement après le 31\/12 non vérifié/); assert.doesNotMatch(un().x.raison, /31\/12/);
});

test('papier : au même montant pas relié, ou lu par OCR = papier possible ; relié depuis = la pièce gagne', () => {
  refuse(un({}, {}, { v: { pieces: ['p1'] } }), 'papier-possible'); refuse(un({}, {}, { v: { verdict: 'reliee', montant_ocr: true, pieces: ['p1'] } }), 'papier-possible'); refuse(un({}, {}, { v: { verdict: 'perso', pieces: ['p1'] } }), 'papier-possible');
  const P = { cle: 'p1', domaine: 'lmnp', type: 'facture', theme: 'menage', bien: 'b1', bien_du_dossier: 'b1', vendeur: 'Zorglub', remarque: 'lessive', date: '2031-03-08', montant: 3490, devise: 'EUR', montant_verifie: true, montant_ocr: false, periode_du: null, periode_au: null };
  const r = un({ nature: 'reparation' }, { pieces: [P] }, { u: { statut: 'piece-reliee', pieces: ['p1'] }, v: { verdict: 'reliee', montant_ocr: false, pieces: ['p1'], biens: ['b1'] } });
  refuse(r, 'papier-retrouve', '606300'); assert.equal(r.j.balance['606300'].solde, 3490, 'une seule fois');
  refuse(un({}, {}, { u: { statut: 'hors-lmnp' } }), 'papier-retrouve', EXPLOITANT);
});

test('même montant déjà en charge ou en dette ailleurs, écriture refusée comprise : refusé', () => {
  const od = (source, lignes, o = {}) => ({ journal: 'OD', date: '2031-03-01', piece: 'x', source, lib: 'x', lignes, ...o }), d = (c, m) => ({ compte: c, debit: m, credit: 0 }), k = (c, m) => ({ compte: c, debit: 0, credit: m });
  refuse(un({}, { od: [od('dette', [d('606300', 3490), k('401000', 3490)])] }), 'deja-en-charge-possible');
  refuse(un({}, { odPlateformes: [od('conciergerie', [d('622620', 3000), d('615200', 490), k('401000', 3490)])] }), 'deja-en-charge-possible');
  refuse(un({}, { odPlateformes: [od('gerant', [d('615200', 3490), d('622620', 10), k('467010', 3500)])] }), 'deja-en-charge-possible');
  refuse(un({}, { od: [od('hors', [d('606300', 3490), k('401000', 3490)], { date: 'illisible' })] }), 'deja-en-charge-possible');
  const dette = [...AN_VIDE, { compte: '401000', aux: 'F1', debit: 0, credit: 3490 }, { compte: '401000', aux: 'F2', debit: 0, credit: 10 }, { compte: '108000', debit: 3500, credit: 0 }];
  refuse(un({}, { ouvertures: dette }), 'deja-en-charge-possible'); compte(un({}, { ouvertures: dette }, { m: -2000 }), '606300', /à-nouveaux/);
  compte(un({}, { od: [od('autre', [d('606300', 3491), k('401000', 3491)])] }), '606300');
});

test('année de la charge : absente ou autre = refusé', () => {
  for (const [annee_charge, code] of [[undefined, 'annee-a-dire'], [null, 'annee-a-dire'], ['2031', 'annee-a-dire'], [AN - 1, 'autre-annee'], [AN + 1, 'autre-annee']]) refuse(un({ annee_charge }), code);
});

test('logement : absent, inconnu, commun, contraire à la ligne, à part privée, liste non fournie', () => {
  for (const bien of [null, undefined, '', 'zorglub', 'commun']) refuse(un({ bien }), 'logement-a-dire');
  refuse(un({}, {}, { u: { bien: 'b2' } }), 'logement-a-dire'); refuse(un({}, { biensConnus: null }), 'logement-a-dire');
  refuse(un({ bien: 'b2' }), 'part-privee'); refuse(un({ bien: 'Bien Deux' }), 'part-privee'); refuse(un({ bien: 'Bien Deux' }, { biensQuotePart: ['b2'] }), 'part-privee'); refuse(un({}, { biensQuotePart: null }), 'part-privee');
});

test('nature : meuble, autre, inconnue, absente ; plafond ; prêt, impôt par la règle ou par le libellé', () => {
  for (const nature of ['meuble', 'autre', 'zorglub', undefined, 'constructor']) refuse(un({ nature }), 'nature-sans-compte');
  for (const nature of ['fournitures', 'reparation']) { compte(un({ nature }, {}, { m: -50000 }), nature === 'fournitures' ? '606300' : '615200'); refuse(un({ nature }, {}, { m: -50001 }), 'a-immobiliser-possible'); }
  compte(un({ nature: 'energie-eau' }, {}, { m: -50001 }), '606100');
  for (const regle of [PRET, IMPOT]) refuse(un({}, {}, { u: { regle } }), 'nature-contraire');
  for (const libelle of ['CARTE IMPF 123', 'PRLV Impôts', 'AMENDE.GOUV', 'DIRECTION GENERALE DES FINANCES', 'TRESORERIE MUNICIPALE', 'PRLV SIE', 'CFE 2031', 'FPS STATIONNEMENT', 'CONTRAVENTION', 'D.G.F.I.P', 'ECHEANCE PRET']) refuse(un({ libelle }, { libelles: { 'A|r1|1#0': libelle } }), 'nature-contraire');
  compte(un({ libelle: 'SIMPFA MAGASIN' }, { libelles: { 'A|r1|1#0': 'SIMPFA MAGASIN' } }), '606300');
  const refusees = new Set(req('../config/classement.json').regles.map((r) => r.id)); for (const r of CFG0.sans_justificatif.regles_refusees) assert.ok(refusees.has(r), r);
});

test('« ne pas compter » : compte de l\'exploitant, aucune charge, nature et logement inutiles ; rien d\'autre ne bouge', () => {
  const r = un({ choix: 'ne-pas-compter', bien: undefined, nature: undefined, annee_charge: undefined }), sans = un(null);
  assert.equal(r.x.compte, EXPLOITANT); assert.equal(r.x.statut, 'a-prouver'); assert.deepEqual(choix(r.s), { comptees: [], total: 0, non_comptees: [{ source: r.id, montant: 3490 }], refusees: [] });
  assert.ok(!Object.keys(r.j.balance).some((c) => /^6/.test(c))); assert.equal(nombre(r.j, 'sans-justificatif'), 1); assert.equal(sans.x.compte, ATTENTE);
});

test('recette, loyer, virement interne, perso, charge à compte fixe, à prouver, annulée : jamais touchés, quel que soit le choix', () => {
  for (const choix of ['compter', 'ne-pas-compter']) {
    for (const [u, m, code] of [[{}, 3490, 'recette'], [{ regle: 'loyer', type: 'lmnp', pcg: '706300', statut: 'classee' }, 3490, 'recette'], [{ regle: 'charge', type: 'lmnp', pcg: '614000', statut: 'classee' }, -3490, 'sans-objet'], [{ regle: 'interne', type: 'interne', statut: 'classee' }, -3490, 'sans-objet'], [{ regle: 'perso', type: 'perso', statut: 'classee' }, -3490, 'sans-objet'], [{ statut: 'a-prouver' }, -3490, 'sans-objet'], [{ statut: 'annulee' }, -3490, 'sans-objet']]) {
      const r = un({ choix }, {}, { u, m }), avant = un(null, {}, { u, m }); assert.deepEqual(r.s.refusees, [{ ligne: r.id, code }]); assert.deepEqual(r.x, avant.x); assert.deepEqual(r.j.ecritures, avant.j.ecritures);
    }
  }
});

test('ligne absente, en double au classement ou en banque : « ligne-inconnue »', () => {
  const l = L(1, -3490), u = U(l), d = { [u.id]: D(u) };
  assert.deepEqual(J([], [], d).sans_justificatif.refusees, [{ ligne: u.id, code: 'ligne-inconnue' }]);
  assert.deepEqual(J([l], [u, u], d).sans_justificatif.refusees, [{ ligne: u.id, code: 'ligne-inconnue' }]);
  assert.deepEqual(J([l, { ...l }], [u], d).sans_justificatif.refusees, [{ ligne: u.id, code: 'ligne-inconnue' }]);
});

test('verdicts absents, périmés, manquants ou en double : « recherche-a-refaire »', () => {
  const v = V(U(L(1, -3490)));
  for (const verdicts of [null, { ok: false, raison: 'verdicts périmés', sha: null }, parLigne([]), { ok: true, sha: 'x', parLigne: new Map([[v.ligne, [v, v]]]) }]) refuse(un({}, { verdicts }), 'recherche-a-refaire');
});

test('à-nouveaux ou écritures de fin d\'année non fournis : réserve « double charge non vérifiée »', () => {
  compte(un({}, { ouvertures: null }), '606300', /double charge non vérifiée/); compte(un({}, { od: null }), '606300', /double charge non vérifiée/); assert.doesNotMatch(un().x.raison, /double charge/);
});

test('réglages absents : journal comme avant, décision refusée ; réglages mal formés : erreur', () => {
  refuse(un({}, { cfg: { sans_justificatif: undefined } }), 'reglages-absents'); assert.equal(un(null, { cfg: { sans_justificatif: undefined } }).j.erreur, undefined);
  const bon = CFG0.sans_justificatif; assert.deepEqual(erreursSansJustificatif(bon), []); assert.deepEqual(erreursSansJustificatif(undefined), []);
  for (const b of [null, [], {}, { ...bon, natures: [] }, { ...bon, natures: [{ id: 'x', lib: 'X', compte: '218400' }] }, { ...bon, natures: [bon.natures[0], bon.natures[0]] }, { ...bon, regles_refusees: 'tf' }, { ...bon, mots_refuses: [''] }]) assert.ok(erreursSansJustificatif(b).length, JSON.stringify(b));
  const l = L(1, -100); assert.match(J([l], [U(l)], null, { cfg: { sans_justificatif: {} } }).erreur, /sans_justificatif/);
});

test('aucune décision, ou liste vide : écritures, balance et empreinte identiques', () => {
  const l = L(1, -3490), u = U(l), a = J([l], [u], undefined), b = J([l], [u], {});
  for (const k of ['ecritures', 'balance', 'empreinte', 'raisons', 'listes']) assert.deepEqual(a[k], b[k]); assert.deepEqual(choix(a.sans_justificatif), { comptees: [], total: 0, non_comptees: [], refusees: [] }); assert.equal(nombre(a, 'sans-justificatif'), 0);
});

test('lecture des décisions : absente = aucune ; autre version, forme ou choix inconnu = illisible, jamais « zéro décision »', () => {
  const d = D(U(L(1, -100)));
  assert.deepEqual(lireDecisions(null), { ok: true, decisions: {} }); assert.deepEqual(lireDecisions({ version: VERSION_DECISIONS, decisions: { x: d } }), { ok: true, decisions: { x: d } });
  for (const v of ['', 0, [], {}, { decisions: {} }, { version: 'autre', decisions: {} }, { version: VERSION_DECISIONS }, { version: VERSION_DECISIONS, decisions: [] }, { version: VERSION_DECISIONS, decisions: { x: null } }, { version: VERSION_DECISIONS, decisions: { x: { ...d, choix: 'zorglub' } } }]) assert.deepEqual(lireDecisions(v), { ok: false }, JSON.stringify(v));
});

test('comparaison au FEC : l\'écart d\'une dépense validée n\'est jamais prouvé ni expliqué', () => {
  const F = (compte, montant) => ({ cle: `HA1-${compte}`, journal: 'HA', ecriture: '1', date: '2031-03-10', compte, libelle: 'ZORGLUB', debit: Math.max(montant, 0), credit: Math.max(-montant, 0) });
  for (const chez of [['614000', 700], ['606300', 700], ['606300', 3490]]) { // absent, différent, égal chez le cabinet
    const c = comparerFec({ an: AN, cfg: CFG, journal: un().j, fec: [F(...chez), F('108000', -chez[1])], causes: null, calculees: true, biensQuotePart: [] }), x = c.comptes.find((y) => y.compte === '606300');
    assert.equal(c.erreur, undefined); assert.equal(x.prouve, false); assert.notEqual(x.statut, 'explique'); assert.ok(Array.isArray(x.causes)); assert.doesNotMatch(JSON.stringify([x.causes, c.causes_calculees]), /"explique"/);
  }
  // même citée par une cause écrite avec une pièce : « à prouver »
  const k = { id: 'c1', type: 'oubli', motif: 'achat absent chez le cabinet', piece: 'p1', lignes: ['appli:A|r1|1#0', 'appli:A|r1|1#1'] }, c = comparerFec({ an: AN, cfg: CFG, journal: un().j, fec: [F('614000', 700), F('108000', -700)], causes: [k], pieces: [{ id: 'p1', date: '2031-03-10' }], biensQuotePart: [] });
  assert.deepEqual(c.causes_refusees, []); assert.deepEqual(c.comptes.find((y) => y.compte === '606300').causes.map((y) => y.statut), ['a-prouver']);
});

// branchement sur la base
const MAJ = '2031-12-31T01:00:00.000Z', S1 = 'a'.repeat(64);
async function base(decisions, libelle = 'ZORGLUB') {
  const depot = depotMemoire([]), faits = creerFaits(stockageMemoire()); depot.faits = faits;
  const l = { compte: 'A', releve: S1, rang: 1, date: '2031-03-10', montant: -3490, libelle: 'ZORGLUB' }, u = U(l), vs = [V(u)];
  const jeu = async (mot, valeur) => { const c = cleJeu(mot, AN, valeur); await faits.ajouter([[c, valeur], [cleFin(mot, AN, new Date('2026-01-02T01:00:00.000Z')), { jeu: c, version_code: 'x' }]]); };
  await depot.etatEcrire(`base-banque:${AN}`, { maj: MAJ, lignes: [{ id: u.id, libelle }] }); await depot.etatEcrire(`base-liens:${AN}`, { maj: MAJ, liens: [] }); await depot.etatEcrire(`base-verdicts:${AN}`, { maj: MAJ, banque_maj: MAJ, version: VERSION_VERDICTS, verdicts: vs });
  await jeu('classement', { version_code: VERSION_JEU_CLASSEMENT, config_sha: empreinteConfig(CFGC), verdicts_sha: empreinteVerdicts(vs), lignes: [u] });
  await jeu('releves', { complet: true, comptes: [{ compte: 'a-courant', banque: 'A', solde_ouverture: 10000, solde_31_12: 6510, releves: [{ doc: `doc:${S1}:releves-faits-v9`, du: '2031-01-01', au: '2031-12-31', ancien: 10000, nouveau: 6510 }] }] });
  if (decisions !== undefined) await depot.etatEcrire(CLE_DECISIONS(AN), typeof decisions === 'function' ? decisions(u) : decisions);
  const lancer = (o = {}) => rangerJournalLmnp(AN, { premiereAnnee: 9999, depot, faits, banque: async () => ({ ok: true, lignes: [l] }), porte: async () => {}, maintenant: () => MAJ, cfgClassement: CFGC, cfg: CFG, biensConnus: BIENS, ...o });
  return { depot, u, lancer, lu: () => Promise.all(CLES(AN).map((c) => depot.etatLire(c))) };
}
const range = (u, o = {}) => ({ version: VERSION_DECISIONS, decisions: { [u.id]: D(u, { libelle: 'ZORGLUB', ...o }) } });

test('base : décision lue, journal rangé, réponse en codes seuls ; décision retirée = recalculé, jamais l\'ancien total', async () => {
  const b = await base((u) => range(u)), r = await b.lancer(), [j] = await b.lu();
  assert.equal(r.ok, true); assert.equal(j.journal.sans_justificatif.total, 3490); assert.deepEqual(r.raisons.find((x) => x.code === 'sans-justificatif'), { code: 'sans-justificatif', nombre: 1 }); assert.doesNotMatch(JSON.stringify(r), /3490|ZORGLUB|606300/);
  assert.equal((await b.lancer()).deja, true); assert.match(j.sources.decisions_sha, /^[0-9a-f]{64}$/); const avant = j.sources.decisions_sha;
  await b.depot.etatEcrire(CLE_DECISIONS(AN), { version: VERSION_DECISIONS, decisions: {} }); assert.equal((await b.lancer()).deja, false); const [k] = await b.lu(); assert.equal(k.journal.sans_justificatif.total, 0); assert.notEqual(k.sources.decisions_sha, avant);
});

test('base : sans clé = aucune décision ; la clé n\'est jamais créée ; libellé de base-banque différent = refusé et dit', async () => {
  const b = await base(); assert.equal((await b.lancer()).ok, true); assert.equal(await b.depot.etatLire(CLE_DECISIONS(AN)), null); assert.equal((await b.lu())[0].journal.sans_justificatif.total, 0);
  const c = await base((u) => range(u), 'AUTRE'), r = await c.lancer(); assert.deepEqual((await c.lu())[0].journal.sans_justificatif.refusees.map((x) => x.code), ['ligne-changee']); assert.deepEqual(r.raisons.find((x) => x.code === 'decisions-refusees'), { code: 'decisions-refusees', nombre: 1 });
});

test('base : décisions illisibles = les trois clés disent l\'erreur ; lecture ratée ou décision changée pendant le calcul = rien d\'écrit', async () => {
  const b = await base({ version: 'autre', decisions: {} }), r = await b.lancer(); assert.equal(r.ok, false); assert.equal(r.code, 'decisions-illisibles'); for (const v of await b.lu()) { assert.equal(v.erreur, 'decisions-illisibles'); assert.equal(v.journal, undefined); }
  const c = await base((u) => range(u)); assert.equal((await c.lancer({ porte: async () => { await c.depot.etatEcrire(CLE_DECISIONS(AN), range(c.u, { choix: 'ne-pas-compter' })); } })).code, 'entrees-changees'); assert.deepEqual(await c.lu(), [null, null, null]);
  const e = await base((u) => range(u)); e.depot.etatPlusieurs = async () => { throw new Error('saturé'); }; const lire = e.depot.etatLire.bind(e.depot); e.depot.etatLire = async (k) => { if (k === CLE_DECISIONS(AN)) throw new Error('saturé'); return lire(k); };
  assert.equal((await e.lancer()).code, 'lecture-ratee'); assert.deepEqual(await Promise.all(CLES(AN).map(lire)), [null, null, null]);
  for (const x of ['sans-justificatif', 'decisions-refusees']) assert.ok(RAISONS.includes(x)); assert.ok(ARRETS.includes('decisions-illisibles'));
});
