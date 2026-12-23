// D485 (23/12/2026, COL18) : la question « je ne trouve pas son paiement » ne se pose plus quand la facture de la plateforme dit
// « déduit du paiement » ET que l'export de versements montre la retenue au même montant. Textes, numéros et montants fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LMNP } from '../api/_config.js';
import * as RP from '../api/_retenue_plateforme.js';
import { rienEnTropNuit } from '../api/_rien_en_trop.js';
import { normaliserReleves, relevesVersements } from '../api/_compta_releves.js';

const versements = LMNP.nuits.versements;
const texte = (o = {}) => `Booking.com B.V. Identifiant de l'hébergement : ${o.etab || '111'} Numéro de facture : ${o.numero || '900001'} Date : 03/02/2026 Période : ${o.periode || '01/01/2026 - 31/01/2026'} FACTURE Réservations EUR 300,00 EUR 40,00 Montant total dû EUR ${o.total || '45,00'} Échéance de paiement : 16 février 2026 ${o.phrase === false ? 'À régler par virement.' : 'Veuillez noter que le montant de cette facture sera déduit du paiement conformément à nos conditions. Par conséquent, aucun paiement n’est requis de votre part'}`;
const biens = [{ id: 'a', nom: 'A', nuits: { booking: ['111', '112'] } }, { id: 'b', nom: 'B', nuits: { booking: ['222'] } }];
const sejour = (cleBien, mois, retenues, ref) => ({ cleBien, mois, loyer: 30000, retenues, ref, numero: `r-${ref}-${retenues}` });
/** export fictif passé par la vraie normalisation */
function releves({ lignes = [], autres = [] }) {
  const refs = [...new Set([...lignes, ...autres].map((l) => l.ref))];
  const versements = refs.map((ref) => ({ ref, date: '2026-03-05', centimes: 1 }));
  return normaliserReleves({ lus: { booking: [{ nom: 'export.csv', res: { source: 'booking', versements, lignes, autres, erreurs: [] } }] }, biens, regles: {} });
}
const v = (id, o = {}) => ({ id, nom: `${id}.pdf`, dest: 'LMNP', bien: 'a', fournisseur: 'Booking.com B.V.', du: '2026-01-01', au: '2026-01-31', montant: 45, devise: null, statut: 'sans paiement', modifie: 'm1', ...o });
const passer = async (verdicts, rel, textes, o = {}) => { const lus = []; const r = await RP.reglerRetenues(verdicts, { versements, releves: async () => rel, texte: async (x) => { lus.push(x.id); return textes[x.id]; }, ...o }); return { ...r, lus, st: verdicts.map((x) => x.statut) }; };

test('déduite : phrase imprimée et retenue des séjours du mois au centime', async () => {
  const vs = [v('F')];
  const r = await passer(vs, releves({ lignes: [sejour('111', '2026-01', 3000, 'P1'), sejour('111', '2026-01', 1500, 'P2')] }), { F: texte() });
  assert.deepEqual(r.st, ['déduite du versement']);
  assert.equal(vs[0].preuve.mois, '2026-01');
  assert.equal(vs[0].preuve.fichier, 'export.csv');
  assert.equal(vs[0].preuve.versements.length, 2);
});

test('ajustement : ajouté seulement s’il porte le numéro de la facture ; il ne fausse jamais le mois où il est retenu', async () => {
  const lignes = [sejour('111', '2026-01', 4000, 'P1'), sejour('111', '2026-03', 6000, 'P3')];
  const aj = (numero) => ({ ref: 'P3', nature: 'ajustement de commission', cleBien: '111', numero, centimes: -500 });
  const mars = v('M', { montant: 60, du: '2026-03-01', au: '2026-03-31' }), tMars = texte({ numero: '900003', periode: '01/03/2026 - 31/03/2026', total: '60,00' });
  assert.deepEqual((await passer([v('F'), mars], releves({ lignes, autres: [aj('900001')] }), { F: texte(), M: tMars })).st, ['déduite du versement', 'déduite du versement']);
  assert.deepEqual((await passer([v('F')], releves({ lignes, autres: [aj('900777')] }), { F: texte() })).st, ['sans paiement']);
  assert.deepEqual((await passer([v('F')], releves({ lignes, autres: [aj('-')] }), { F: texte() })).st, ['sans paiement']);
});

test('la question reste : phrase absente, retenue absente, autre établissement du même bien, autre mois, montant ou période douteux', async () => {
  const ok = { lignes: [sejour('111', '2026-01', 4500, 'P1')] };
  const cas = [
    [v('F'), ok, texte({ phrase: false })],
    [v('F'), { lignes: [sejour('111', '2026-01', 4400, 'P1')] }, texte()],
    [v('F'), { lignes: [sejour('112', '2026-01', 4500, 'P1')] }, texte()],
    [v('F'), { lignes: [sejour('111', '2026-01', 2000, 'P1'), sejour('112', '2026-01', 2500, 'P2')] }, texte()],
    [v('F'), { lignes: [sejour('111', '2026-02', 4500, 'P1')] }, texte()],
    [v('F', { montant: 46 }), { lignes: [sejour('111', '2026-01', 4500, 'P1'), sejour('222', '2026-01', 4600, 'P2')] }, texte()],
    [v('F'), ok, texte({ periode: '05/01/2026 - 31/01/2026' })],
    [v('F'), ok, texte({ periode: '01/01/2026 - 28/02/2026' })],
    [v('F'), ok, 'texte illisible'],
    [v('F', { devise: { montant: 45, devise: 'USD' }, montant: null }), ok, texte()]
  ];
  for (const [f, e, t] of /** @type {any[]} */ (cas)) { const r = await passer([f], releves(e), { F: t }); assert.deepEqual([r.st[0], r.erreurs.length, !!f.reporter], ['sans paiement', 0, false], String(t).slice(0, 200)); }
  const autrePayeur = { lignes: releves(ok).lignes.map((l) => ({ ...l, payeur: 'abritel' })) };
  assert.deepEqual((await passer([v('F')], autrePayeur, { F: texte() })).st, ['sans paiement']);
});

test('une retenue ne règle qu’une facture ; une décision ou un autre statut n’est jamais touché', async () => {
  const rel = releves({ lignes: [sejour('111', '2026-01', 4500, 'P1')] });
  assert.deepEqual((await passer([v('F'), v('G')], rel, { F: texte(), G: texte() })).st, ['déduite du versement', 'sans paiement']);
  const r = await passer([v('F', { statut: 'décidé' }), v('G', { statut: 'récente' })], rel, { F: texte(), G: texte() });
  assert.deepEqual([r.st, r.lus], [['décidé', 'récente'], []]);
});

test('rien à lire : aucune facture d’une plateforme suivie = ni export ni PDF lus ; montant sans retenue possible = PDF pas ouvert', async () => {
  let n = 0;
  await RP.reglerRetenues([v('F', { fournisseur: 'EDF' }), v('G', { dest: 'FCI' })], { versements, releves: async () => { n++; return { lignes: [] }; }, texte: async () => { n++; return ''; } });
  assert.equal(n, 0);
  assert.deepEqual((await passer([v('F')], releves({ lignes: [sejour('111', '2026-01', 9900, 'P1')] }), { F: texte() })).lus, []);
});

test('panne : question reportée et dite ; facture déjà lue pas relue, relue si le fichier ou le lecteur change', async () => {
  const f = v('F'), r = await RP.reglerRetenues([f], { versements, releves: async () => { throw new Error('OneDrive 503'); }, texte: async () => texte() });
  assert.deepEqual([f.statut, f.reporter, r.erreurs.length], ['sans paiement', true, 1]);
  await assert.rejects(RP.reglerRetenues([v('F')], { versements, releves: async () => { throw Object.assign(new Error('x'), { reconnect: true }); }, texte: async () => '' }));
  const rel = releves({ lignes: [sejour('111', '2026-01', 4500, 'P1')] }), g = v('F');
  const p = await passer([g], rel, {}, { texte: async () => { throw new Error('coupure'); } });
  assert.deepEqual([g.reporter, p.erreurs.length, Object.keys(p.memoire).length], [true, 1, 0]);
  const un = await passer([v('F')], rel, { F: texte() });
  assert.deepEqual((await passer([v('F')], rel, {}, { memoire: un.memoire })).lus, []);
  assert.deepEqual((await passer([v('F', { modifie: 'm2' })], rel, { F: texte() }, { memoire: un.memoire })).lus, ['F']);
});

test('la nuit : pas de question pour la facture déduite, statut dans le bilan, question gardée pour l’autre, reportée en panne', async () => {
  const fiche = (id, montant_centimes, bien) => ({ id, nom: `2026-01 - Booking - ${id}.pdf`, dossier: 'LMNP26/A', bien, type_doc: 'commission', periode: '2026-01', fournisseur: 'Booking.com', montant_centimes, erreur: null, modifie: 'm1' });
  const faire = async (/** @type {any} */ plus) => {
    const etat = new Map(), poses = [];
    const r = await rienEnTropNuit(2026, { aujourdhui: '2026-12-06', closes: {}, signee: false, pointage: async () => ({ lignes: [{ cle: 'x', compte: 'SG', date: '2026-11-30', montant: 1, libelle: 'frais', sens: 'debit' }], depenses: { lignes: [] } }), decisionsPointage: async () => ({}),
      fiches: async () => ({ fiches: [fiche('F commission facture', 4500, 'a'), fiche('G commission facture', 3300, 'b')] }), paypal: async () => ({ lignes: [] }),
      etatLire: async (k) => etat.get(k), etatEcrire: async (k, x) => { etat.set(k, x); }, poser: async (q) => { poses.push(q.cle); }, releves: async () => releves({ lignes: [sejour('111', '2026-01', 4500, 'P1')] }), texteFacture: async () => texte(), ...plus });
    return { r, poses, etat };
  };
  const a = await faire({});
  assert.deepEqual(a.poses, ['rien-en-trop:paiement:G commission facture']);
  assert.equal(a.r.compte['déduite du versement'], 1);
  assert.equal(a.etat.get('rien-en-trop:bilan:2026').par.LMNP.n_a_voir, 1);
  assert.ok(a.etat.get(RP.CLE_LUES));
  const b = await faire({ releves: async () => { throw new Error('OneDrive 503'); } });
  assert.deepEqual([b.poses, b.r.erreurs.length], [[], 1]);
});

test('export pas téléchargé (dit sans erreur levée) : question reportée ; panne d’une autre plateforme ou contenu refusé : question posée', async () => {
  const fichiers = [{ id: '1', nom: 'Relevé booking 2026.csv', modifie: 'x' }], regles = { versements: { booking: { type: 'etablissement', re: 'booking' } } };
  const lire = (/** @type {any} */ o) => relevesVersements(null, { an: 2026, biens, regles, cache: null, lister: async () => ({ fichiers, erreurs: [] }), ...o });
  const rate = await lire({ telecharger: async () => { throw new Error('OneDrive 503'); } });
  assert.deepEqual(rate.pannes.map((/** @type {any} */ p) => p.cle), ['booking']);
  const f = v('F'), r = await passer([f], rate, { F: texte() });
  assert.deepEqual([f.statut, f.reporter, r.erreurs.length], ['sans paiement', true, 1]);
  const refuse = await lire({ telecharger: async () => Buffer.from('a,b\n1,2') }), g = v('F');
  await passer([g], refuse, { F: texte() });
  assert.deepEqual([refuse.pannes, refuse.erreurs.length > 0, !!g.reporter], [[], true, false]);
  const h = v('F'), i = v('F');
  await passer([h], { lignes: [], pannes: [{ cle: 'airbnb', message: 'x' }] }, {});
  await passer([i], { lignes: [], pannes: [{ cle: null, message: 'dossier' }] }, {});
  assert.deepEqual([!!h.reporter, !!i.reporter], [false, true]);
});
