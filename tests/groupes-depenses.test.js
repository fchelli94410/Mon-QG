// Lot choix-groupe-1 (27/12/2026) : dépenses rangées par groupe, un choix pour tout un groupe. Le journal est celui du vrai calcul, sur une
// base en mémoire ; un essai au moins par cas et par panne de docs/lancements/LOT-choix-groupe-1.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { CLE_DECISIONS } from '../api/_compta_journal_lmnp.js';
import { LOT_MAX, erreursGroupes, lotLu, moyenDe, rangement } from '../compta/preuves/groupes-depenses.js';
import { CHOIX } from '../compta/preuves/sans-justificatif.js';
import { AN, IMPOT, P, PLAFOND, fouille, idDe, monde } from './monde-sans-justificatif.js';

const req = createRequire(import.meta.url), G = req('../config/groupes-depenses.json'), CLASSEMENT = req('../config/classement.json');
const CLE = CLE_DECISIONS(AN), QUAND = '2032-02-01T08:00:00.000Z';
const OK = { mails: 'rien', documents: 'rien', le: null }, ligneLibre = { code: null, refus_compter: null, bien: null, natures: ['internet'], recherche: OK };
/** rangement d'un libellé inventé */
const R = (/** @type {any} */ libelle, x = {}, regle = 'piece') => rangement({ ...ligneLibre, libelle, ...x }, { regle, banque: 'Banque A' }, G);
const cle = (/** @type {any} */ libelle, x = {}, regle = 'piece') => R(libelle, x, regle).groupe.cle;
const lu = (/** @type {any} */ libelle, regle = 'piece') => { const r = R(libelle, {}, regle); return [r.groupe.genre, r.groupe.titre, r.moyen, r.seul]; };

const options = { isLoggedIn: () => true, porte: async () => {}, maintenant: () => QUAND };
const poste = (/** @type {any} */ m, /** @type {any} */ body, /** @type {any} */ x = {}) => m.appel({ method: 'POST', body }, { ...options, ...x });
const range = (/** @type {any} */ m) => m.depot.etatLire(CLE);
const vuDe = (/** @type {any} */ v, /** @type {number} */ rang) => { const { le, mails, documents } = v.depenses.find((/** @type {any} */ d) => d.id === idDe(rang)).recherche; return { le, mails, documents }; };
const NON = (/** @type {number[]} */ rangs, o = {}) => ({ an: AN, lot: rangs.map((r) => ({ ligne: idDe(r) })), choix: 'ne-pas-compter', ...o });
const OUI = (/** @type {number[]} */ rangs, o = {}) => NON(rangs, { choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN, ...o });
const RETIRE = (/** @type {number[]} */ rangs, le = QUAND) => ({ an: AN, lot: rangs.map((r) => ({ ligne: idDe(r), le })), annuler: true });
const accepte = async (/** @type {any} */ m, /** @type {any} */ body, deja = false, /** @type {any} */ x = {}) => { const r = await poste(m, body, x); assert.deepEqual([r.s, r.c], [200, { ok: true, code: null, deja }]); return r; };
/** refusé, ligne rendue, rien d'écrit */
const refuse = async (/** @type {any} */ m, /** @type {any} */ body, /** @type {number} */ s, /** @type {string} */ code, /** @type {number | null | undefined} */ rang, /** @type {any} */ x = {}) => {
  const avant = structuredClone(await range(m)), r = await poste(m, body, x); assert.deepEqual([r.s, r.c.ok, r.c.code, r.c.ligne], [s, false, code, rang ? idDe(rang) : rang]); assert.ok(r.c.message); assert.deepEqual(await range(m), avant); return r;
};
const MAIL = { etat: 'montant-dans-un-mail', complet: false, avec: 1 };
const NOM = 'VIR INSTANTANE EMIS WERO | POUR: ZORGLUB PLOUC | IBAN: XXXX0000', achat = (/** @type {number} */ rang, o = {}) => P(rang, -1000 - rang, { libelle: `CARTE X1 0${rang}/03 ZORGLUB SHOP 100${rang}`, ...o }), virement = (/** @type {number} */ rang, o = {}) => P(rang, -6000 - rang, { libelle: NOM, ...o });

test('réglages des groupes : bien formés, règles présentes au classement ; une faute de forme se dit', () => {
  assert.deepEqual(erreursGroupes(G), []);
  const regles = new Set(CLASSEMENT.regles.map((/** @type {any} */ r) => r.id)); for (const g of G.groupes) for (const r of g.regles) assert.ok(regles.has(r), r);
  const g = G.groupes[0]; for (const faux of [null, {}, { ...G, groupes: {} }, { ...G, mots_mode: undefined }, { ...G, encaisseurs: ['  '] }, { ...G, groupes: [g, g] }, ...[{ titre: '' }, { regles: 'x' }, { mots: ['!'] }, { virement: false }, { seul: 1 }].map((x) => ({ ...G, groupes: [{ ...g, ...x }] }))]) assert.notDeepEqual(erreursGroupes(faux), []);
});

test('virements : même nom imprimé, tout mode et tout compte, un seul groupe ; initiale seule = autre groupe', () => {
  const l = ['000001 VIR EUROPEEN EMIS LOGITEL | POUR: Zorglub Plouc | 04 07 BQ 11 CPT 22', '000001 VIR INSTANTANE EMIS LOGITEL | POUR: ZORGLUB PLOUC | 10 07 BQ X CPT 33', NOM, '02.07 Virement Vir Inst Wero vers Zorglub Plouc', '21.02 Virement Web zorglub plouc'];
  assert.equal(new Set(l.map((x) => cle(x))).size, 1); for (const x of l) assert.deepEqual([lu(x)[0], lu(x)[2], lu(x)[3]], ['virement', 'virement', false]);
  assert.equal(lu(l[0])[1], 'Zorglub Plouc'); assert.notEqual(cle(NOM), cle('VIR INSTANTANE EMIS WERO | POUR: ZORGLUB P | IBAN: XXXX0000'));
});

test('virement qui cite une enseigne : groupe du virement ; syndic payé par virement : copropriété, à prouver', () => {
  assert.deepEqual(lu('28.01 Virement Web Plouc amazon erreur | amazon erreur', 'amazon'), ['virement', 'Plouc amazon erreur', 'virement', true]);
  assert.equal(lu('01.04 Virement Vir Inst vers Restaurant Zorglub')[0], 'virement');
  const r = R('000001 VIR EUROPEEN EMIS LOGITEL | POUR: SYNDIC ZORGLUB', { refus_compter: 'part-privee', bien: 'Bien Un' }, 'copro-stm'); assert.deepEqual([r.groupe.titre, r.tri], ['Charges de copropriété', 'prouver']);
});

test('motif imprimé : rendu, et rien de coché d\'avance ; morceau sans lettre ou identifiant : pas un motif', () => {
  const m = (/** @type {string} */ l) => { const r = R(l); return [r.motif, r.seul]; };
  for (const x of ['REF: travaux cuisine', 'LIBELLE: travaux cuisine', 'OBJET: travaux cuisine']) assert.deepEqual(m(`${NOM} | ${x}`), ['travaux cuisine', true], x);
  for (const x of ['REF: AB12CD34', 'REF: ABC', 'DATE: mardi']) assert.deepEqual(m(`${NOM} | ${x}`), [null, false], x);
  assert.deepEqual(m(`${NOM} | MOTIF: peinture`), ['peinture', true]); assert.deepEqual(m('16.12 Virement Vir Inst vers Zorglub | colle'), ['colle', true]);
  assert.deepEqual(m('16.12 Virement Vir Inst vers Zorglub | ¨ | 12'), [null, false]); assert.deepEqual(m(NOM), [null, false]); assert.deepEqual(m('PRELEVEMENT EUROPEEN 12 | DE: ZORGLUB | MOTIF: Facture'), [null, false]);
});

test('enseigne écrite de plusieurs façons : un groupe si les réglages le disent ; mots entiers seulement ; sinon le nom imprimé', () => {
  const poste_ = ['CARTE X1 02/12 LAPOSTE L000001', 'CARTE X1 10/12 LA POSTE.FR | COMMERCE ELECTRONIQUE', 'La Poste 000003 99 Plouc', 'LA POSTE L000002'].map((x) => R(x)); // inventé
  assert.deepEqual([...new Set(poste_.map((x) => x.groupe.cle))].length, 1); assert.equal(poste_[0].groupe.titre, 'La Poste'); assert.deepEqual(poste_.map((x) => x.moyen), ['carte', 'carte', null, null]);
  assert.equal(lu('CARTE X1 02/12 LAPOSTER')[0], 'marchand'); assert.equal(lu('Ovhier 59 Plouc')[0], 'marchand'); assert.deepEqual(lu('Ovh SAS 59 Plouc').slice(0, 2), ['reglage', 'Internet, téléphone, logiciels']); assert.equal(lu('MICROSOFT£G12 Zorglub.info')[1], 'Internet, téléphone, logiciels');
  assert.equal(cle('CARTE X1 13/09 ZORGLUB'), cle('CARTE X2 20/05 Zorglub 4170')); assert.notEqual(cle('CARTE X1 13/09 ZORGLUB'), cle('CARTE X1 13/09 ZORGLUB PLOUC')); assert.equal(lu('CARTE X1 13/09 PLOUC', 'bricolage')[1], 'Magasins de bricolage et maison');
  // un numéro court ou collé fait partie du nom ; un numéro de magasin, non ; le mot des réglages commence le nom
  for (const [a, b] of [['SAS 3B MENUISERIE', 'SAS 2R PLOMBERIE'], ['LE 17 BISTRO', 'LE 5 CODET'], ['MAISON 3B', 'MAISON 2R'], ['PAIEMENT PAR CARTE X1 ZORGLUB', 'PAIEMENT PAR CARTE X1 PLOUC']]) assert.notEqual(cle(a), cle(b), a);
  assert.equal(R('LE 17 BISTRO').nom, 'LE 17 BISTRO'); assert.equal(R('PAIEMENT PAR CARTE X1 ZORGLUB').nom, 'ZORGLUB'); for (const x of ['PEAGE ORANGE', 'PHARMACIE ORANGE']) assert.equal(lu(x)[0], 'marchand');
  assert.equal(R('CARTE X1 09/09 SUMUP *RESTAURANT PLOUC').nom, 'RESTAURANT PLOUC'); // le bénéficiaire reste dit, ligne par ligne
  assert.equal(lu('PRLV SEPA Zorglub 03.04.31 | LIBELLE:Plouc')[1], 'Zorglub'); assert.equal(lu('Prélèvement SEPA 0001 | zorglub clients | plouc')[1], 'zorglub clients'); assert.equal(lu('PRELEVEMENT EUROPEEN 30 | N° ADEME : FR00 | DE: ZORGLUB EAU | ID: FR00')[1], 'ZORGLUB EAU');
});

test('chèques, encaisseur commun, service de paiement, libellé sans nom : jamais mêlés à un marchand, rien de coché d\'avance', () => {
  for (const x of ['CHEQUE 1', '10.11 Chèque 2']) assert.deepEqual(lu(x, 'eau-lh'), ['cheque', 'Chèques', 'cheque', true]); // inventé
  assert.equal(lu('CHEQUE 12', 'bricolage')[0], 'cheque');
  assert.deepEqual(lu('CARTE X1 09/09 SUMUP *ZORGLUB'), ['marchand', 'ZORGLUB', 'carte', false]); assert.deepEqual(lu('Zettle_*zorglub plouc'), ['marchand', 'zorglub plouc', null, false]); assert.equal(lu('CARTE X1 09/09 SUMUP *RESTAURANT PLOUC')[1], 'Restaurants et cafés');
  for (const x of ['CARTE X1 09/09 SUMUP | COMMERCE ELECTRONIQUE | suite >>>', '', null, undefined, '12 | 34', '¨', 'SUMUP']) { const r = lu(x); assert.deepEqual([r[0], r[1], r[3]], ['sans-nom', 'Paiements sans nom', true], String(x)); }
  for (const x of ['VIR SEPA 12345', '000001 VIR INSTANTANE EMIS WERO | IBAN: XX12', 'VIR | POUR: 12']) assert.deepEqual(lu(x), ['virement', 'Virements sans nom', 'virement', true]);
  for (const x of ['02.12 Prlv Paypal Europe S.a.r.l.', 'CARTE X1 25/08 Wise | COMMERCE ELECTRONIQUE', 'CARTE X1 15/12 revolut.me/zorglub', 'CARTE X1 30/12 MGP*Leetchi SA']) assert.deepEqual([lu(x)[1], lu(x)[3]], ['Services de paiement', true]);
  assert.deepEqual(lu('02.07 Virement Vir Inst vers Paypal'), ['virement', 'Paypal', 'virement', true]);
  assert.equal(moyenDe('ZORGLUB VIREMENT'), null); assert.equal(moyenDe('12.03 PRLV X'), 'prelevement');
});

test('un groupe ne mêle jamais validable et interdit, ni deux logements, même un logement non reconnu', () => {
  const x = 'CARTE X1 13/09 ZORGLUB', base = cle(x);
  for (const autre of [{ refus_compter: 'beneficiaire-inconnu' }, { code: 'papier-possible' }, { natures: [] }, { recherche: { ...OK, mails: 'pas-faite' } }, { recherche: { ...OK, documents: 'pas-faite' } }, { bien: 'Bien Un' }]) assert.notEqual(cle(x, autre), base, JSON.stringify(autre));
  assert.notEqual(cle(x, { bien: 'Bien Un' }), cle(x, { bien: 'Bien Deux' }));
});

test('tri : à prouver, à lire, à cocher', () => {
  const t = (/** @type {any} */ x) => R('CARTE X1 13/09 ZORGLUB', x).tri;
  for (const x of [{ code: 'papier-possible' }, { code: 'remboursement-possible' }, ...['nature-contraire', 'part-privee', 'livraison-inconnue', 'marchand-a-rembourse'].map((r) => ({ refus_compter: r })), { refus_compter: 'logement-a-dire', bien: 'Inconnu' }, { refus_compter: 'beneficiaire-inconnu', bien: 'Bien Un' }]) assert.equal(t(x), 'prouver', JSON.stringify(x));
  for (const r of [{ mails: 'montant-trouve' }, { documents: 'possible' }]) { assert.equal(t({ recherche: { ...OK, ...r } }), 'lire'); assert.equal(t({ recherche: { ...OK, ...r }, code: 'papier-possible' }), 'prouver'); }
  for (const x of [{}, { bien: 'Bien Un' }, { refus_compter: 'beneficiaire-inconnu' }, { refus_compter: 'deja-en-charge-possible' }]) assert.equal(t(x), 'cocher');
});

test('lecture : chaque dépense porte son groupe, sa banque et son tri ; un choix rangé sans groupe rend null', async () => {
  const m = await monde({ lignes: [achat(1), virement(2), P(3, -500, { regle: IMPOT })] }), v = await m.vue();
  assert.deepEqual(v.depenses.map((/** @type {any} */ d) => [d.id, d.groupe.titre, d.moyen, d.banque, d.tri, d.nom, d.seul]), [[idDe(2), 'ZORGLUB PLOUC', 'virement', 'Banque A', 'cocher', 'ZORGLUB PLOUC', false], [idDe(1), 'ZORGLUB SHOP', 'carte', 'Banque A', 'cocher', 'ZORGLUB SHOP', false], [idDe(3), 'Impôts et amendes', null, 'Banque A', 'prouver', 'ZORGLUB 3', false]]);
  await poste(m, { an: AN, ligne: idDe(1), choix: 'ne-pas-compter' }); assert.equal((await m.vue()).decisions[0].groupe, null);
});

test('« Ne pas compter » quatre paiements sur cinq : une écriture, le cinquième reste ; après le calcul, hors des charges ; annuler remet tout', async () => {
  const m = await monde({ lignes: [1, 2, 3, 4, 5].map((r) => virement(r)) }), v0 = await m.vue(); let ecritures = 0;
  const depot = Object.assign(Object.create(m.depot), { etatEcrireSi: (/** @type {any[]} */ ...a) => { ecritures++; return m.depot.etatEcrireSi(...a); } });
  const r = await accepte(m, NON([1, 2, 4, 5], { titre: 'FAUX', groupe: { titre: 'FAUX' }, montant: 1 }), false, { depot }); assert.equal(ecritures, 1); assert.doesNotMatch(r.dit, /zorglub|plouc/i); assert.match(r.dit, /enregistrer-groupe 4 ok 1/);
  const e = await range(m), g = { cle: v0.depenses[0].groupe.cle, titre: 'ZORGLUB PLOUC' }; assert.equal(e.historique.length, 4); for (const d of Object.values(e.decisions)) assert.deepEqual([d.choix, d.groupe, d.le, d.libelle], ['ne-pas-compter', g, QUAND, NOM]);
  const v = await m.vue(); assert.deepEqual(v.depenses.map((/** @type {any} */ d) => d.id), [idDe(3)]); assert.deepEqual(v.decisions.map((/** @type {any} */ d) => d.groupe), [g, g, g, g]);
  await m.calculer(); const w = await m.vue(); assert.equal(w.a_jour, true); assert.deepEqual(w.decisions.map((/** @type {any} */ d) => d.etat), Array(4).fill('pas-comptee')); assert.equal(w.charges.sans_justificatif, 0);
  await accepte(m, RETIRE([1, 2, 4, 5])); const f = await range(m); assert.deepEqual([f.decisions, f.historique.length], [{}, 8]); assert.equal((await m.vue()).depenses.length, 5);
  await accepte(m, RETIRE([1, 2, 4, 5]), true); assert.deepEqual(await range(m), f);
});

test('« Valider sans justificatif » deux paiements : mêmes écritures et totaux que deux choix un par un', async () => {
  const lignes = [achat(1), achat(2), achat(3)], a = await monde({ lignes }), b = await monde({ lignes }), avant = await a.vue();
  await accepte(a, OUI([1, 2])); for (const r of [1, 2]) await accepte(b, { an: AN, ligne: idDe(r), choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN });
  const sansGroupe = (/** @type {any} */ d) => Object.fromEntries(Object.entries(d).map(([k, { groupe: _g, ...x }]) => [k, x])); assert.deepEqual(sansGroupe((await range(a)).decisions), (await range(b)).decisions);
  await a.calculer(); await b.calculer(); const [ja, jb] = await Promise.all([a, b].map((m) => m.depot.etatLire(`base-journal-lmnp:${AN}`))); assert.deepEqual(ja.journal, jb.journal);
  const v = await a.vue(); assert.equal(v.charges.sans_justificatif, 2003); assert.equal(v.charges.prouve, avant.charges.prouve);
});

test('une ligne refusée = rien d\'enregistré, code et ligne rendus', async () => {
  const m = await monde({ lignes: [achat(1), achat(2), achat(3, { montant: -PLAFOND - 1 }), achat(4, { bien: 'Bien Un' })] });
  await refuse(m, OUI([1, 9]), 400, 'ligne-inconnue', 9); await refuse(m, OUI([1, 3], { nature: 'fournitures' }), 400, 'nature-refusee', 3); await refuse(m, OUI([4], { bien: 'b2' }), 400, 'logement-a-dire', 4);
  await refuse(m, OUI([1, 2], { annee_charge: AN - 1 }), 400, 'autre-annee', 1); await refuse(m, OUI([1, 2], { annee_charge: undefined }), 400, 'annee-a-dire', 1); await refuse(m, OUI([1, 2], { nature: undefined }), 400, 'nature-refusee', 1);
  await refuse(m, OUI([1, 4]), 400, 'groupe-change', 4); await accepte(m, OUI([1, 3]));
});

test('deux groupes, ligne à lire ou à prouver glissée dans un lot : refusé, même en disant l\'avoir vue', async () => {
  const lignes = [virement(1), virement(2, { libelle: 'VIR EMIS | POUR: PLOUC' }), achat(3), achat(4), P(5, -500, { regle: IMPOT }), P(6, -600, { regle: IMPOT })], m = await monde({ lignes, recherche: { 4: MAIL } }), v = await m.vue();
  const r = await refuse(m, NON([1, 2]), 400, 'groupe-change', 2); assert.match(r.c.message, /groupe/); await refuse(m, NON([3, 4]), 400, 'a-regarder', 4); await refuse(m, { ...NON([]), lot: [{ ligne: idDe(4), vu: vuDe(v, 4) }] }, 400, 'a-regarder', 4); await refuse(m, NON([5, 6]), 400, 'a-regarder', 5);
  await accepte(m, { an: AN, ligne: idDe(4), choix: 'ne-pas-compter', vu: vuDe(v, 4) });
});

test('mail trouvé entre l\'affichage et le clic : lot refusé, ligne rendue', async () => {
  const lignes = [achat(1), achat(2)], m = await monde({ lignes }), v = await m.vue(); await m.depot.etatEcrire(`recherche-papier:${AN}`, fouille(lignes, { 2: MAIL }));
  await refuse(m, { ...NON([]), lot: [1, 2].map((r) => ({ ligne: idDe(r), vu: vuDe(v, r) })) }, 400, 'a-regarder', 2);
});

test('même lot deux fois : déjà fait ; en partie déjà enregistré : seul le reste s\'écrit ; choix seul identique : le groupe est gardé', async () => {
  const m = await monde({ lignes: [achat(1), achat(2), achat(3)] }); await accepte(m, OUI([1, 2])); const un = structuredClone(await range(m)); await accepte(m, OUI([1, 2]), true); assert.deepEqual(await range(m), un);
  await accepte(m, OUI([1, 2, 3]), false, { maintenant: () => '2032-02-02T08:00:00.000Z' }); const deux = await range(m); assert.equal(deux.historique.length, 3); assert.deepEqual([deux.decisions[idDe(1)], deux.decisions[idDe(3)].le], [un.decisions[idDe(1)], '2032-02-02T08:00:00.000Z']);
  await accepte(m, { an: AN, ligne: idDe(1), choix: 'compter', bien: 'b1', nature: 'internet', annee_charge: AN }, true); assert.deepEqual(await range(m), deux);
});

test('choix pareil rangé sur une ligne changée depuis dans la banque : refait par le lot, pas dit « déjà fait »', async () => {
  const m = await monde({ lignes: [achat(1), achat(2)] }); await accepte(m, NON([1, 2])); const e = await range(m); await m.depot.etatEcrire(CLE, { ...e, decisions: { ...e.decisions, [idDe(1)]: { ...e.decisions[idDe(1)], libelle: 'ANCIEN' } } });
  await accepte(m, NON([1, 2])); const f = await range(m); assert.equal(f.historique.length, 3); assert.equal(f.decisions[idDe(1)].libelle, achat(1).libelle);
});

test('ligne déjà tranchée autrement, ou choisie de nouveau avant l\'annulation : « choix-change », l\'autre choix reste', async () => {
  const m = await monde({ lignes: [achat(1), achat(2)] }); await accepte(m, OUI([1])); const r = await refuse(m, NON([2, 1]), 400, 'choix-change', 1); assert.match(r.c.message, /autre choix/);
  for (const o of [{ bien: 'b2' }, { nature: 'reparation' }]) await refuse(m, OUI([2, 1], o), 400, 'choix-change', 1);
  await accepte(m, OUI([2])); await refuse(m, RETIRE([2, 1], '2032-01-01T00:00:00.000Z'), 400, 'choix-change', 2);
  const tard = '2032-03-01T08:00:00.000Z'; await accepte(m, { an: AN, ligne: idDe(1), choix: 'ne-pas-compter' }, false, { maintenant: () => tard }); await refuse(m, RETIRE([2, 1]), 400, 'choix-change', 1);
  await accepte(m, { an: AN, ligne: idDe(2), annuler: true }); await refuse(m, RETIRE([2, 1]), 400, 'choix-change', 1); await accepte(m, RETIRE([2, 1], tard)); assert.deepEqual((await range(m)).decisions, {});
});

test('comptes à recalculer ou jamais calculés : annuler un groupe reste possible, choisir non', async () => {
  const m = await monde({ lignes: [achat(1), achat(2)] }); await accepte(m, OUI([1])); await m.depot.etatEcrire(`base-journal-lmnp:${AN}`, null);
  await refuse(m, OUI([2]), 409, 'pas-calcule', null); await accepte(m, RETIRE([1]));
});

test('demande mal formée : 400, rien d\'écrit', async () => {
  const m = await monde({ lignes: [achat(1), achat(2)] }), l = [{ ligne: idDe(1) }];
  for (const b of [{ lot: [] }, { lot: {} }, { lot: null }, { lot: 'x' }, { lot: [null] }, { lot: [{}] }, { lot: [{ ligne: '' }] }, { lot: [l[0], l[0]] }, { lot: l, ligne: idDe(2) }, { lot: l, choix: undefined }, { lot: l, choix: 'autre' }, { lot: [{ ...l[0], le: QUAND }], annuler: true }, { lot: l, choix: undefined, annuler: true }, { lot: l, annuler: false }, { an: 'x', lot: l }]) await refuse(m, { an: AN, choix: 'ne-pas-compter', ...b }, 400, 'demande-illisible', undefined);
  const n = (/** @type {number} */ k) => ({ lot: Array.from({ length: k }, (_, i) => ({ ligne: String(i) })), choix: 'ne-pas-compter' }); assert.equal(lotLu(n(LOT_MAX), CHOIX)?.lot.length, LOT_MAX); assert.equal(lotLu(n(LOT_MAX + 1), CHOIX), null);
  const r = await poste(m, OUI([1]), { isLoggedIn: () => false }); assert.equal(r.s, 401); assert.equal(await range(m), null);
});

test('écriture concurrente : tout est relu, aucun choix perdu ; disputée cinq fois : « occupe » ; deux envois ensemble : les deux y sont', async () => {
  const m = await monde({ lignes: [1, 2, 3, 4].map((r) => achat(r)) }); let fois = 0;
  const depot = Object.assign(Object.create(m.depot), { etatEcrireSi: async (/** @type {any[]} */ ...a) => { if (!fois++) await m.depot.etatEcrire(CLE, { version: a[1].version, decisions: { [idDe(3)]: { choix: 'ne-pas-compter' } }, historique: [] }); return m.depot.etatEcrireSi(...a); } });
  await accepte(m, OUI([1, 2]), false, { depot }); assert.equal(fois, 2); assert.deepEqual(Object.keys((await range(m)).decisions).sort(), [1, 2, 3].map(idDe).sort());
  await refuse(m, NON([4]), 503, 'occupe', null, { depot: Object.assign(Object.create(m.depot), { etatEcrireSi: async () => false }) });
  await m.depot.etatEcrire(CLE, null); await Promise.all([poste(m, OUI([1, 2])), poste(m, NON([4]))]); assert.deepEqual(Object.keys((await range(m)).decisions).sort(), [1, 2, 4].map(idDe).sort());
});

test('réponse perdue : enregistrée seulement si tout le lot est dans l\'historique ; sinon 503 ; lecture ratée 503, sauvegarde 423', async () => {
  const m = await monde({ lignes: [achat(1), achat(2)] }), avec = (/** @type {any} */ f) => ({ depot: Object.assign(Object.create(m.depot), f) });
  await refuse(m, OUI([1, 2]), 503, 'ecriture-ratee', null, avec({ etatEcrireSi: async () => { throw new Error('coupé'); } })); await refuse(m, OUI([1, 2]), 503, 'lecture-ratee', null, avec({ etatLireMaj: async () => { throw new Error('coupé'); } })); await refuse(m, OUI([1, 2]), 423, 'sauvegarde', null, { porte: async () => { throw new Error('non'); } });
  const moitie = async (/** @type {string} */ c, /** @type {any} */ v, /** @type {any} */ maj) => { await m.depot.etatEcrireSi(c, { ...v, historique: v.historique.slice(0, 1) }, maj); throw new Error('coupé'); };
  const r = await poste(m, OUI([1, 2]), avec({ etatEcrireSi: moitie })); assert.deepEqual([r.s, r.c.code], [503, 'ecriture-ratee']); await m.depot.etatEcrire(CLE, null);
  await accepte(m, OUI([1, 2]), false, avec({ etatEcrireSi: async (/** @type {any[]} */ ...a) => { await m.depot.etatEcrireSi(...a); throw new Error('coupé'); } })); assert.equal(Object.keys((await range(m)).decisions).length, 2);
});
