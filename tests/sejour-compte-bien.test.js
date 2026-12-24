// Lot sejour-compte-bien-1 (24/12/2026) : le séjour à recevoir au 31/12 va au compte de loyer de son logement et au compte des commissions.
// Cas : docs/lancements/LOT-sejour-compte-bien-1.json. Séjours, biens et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresFinAnnee, VERSION_FIN_ANNEE } from '../compta/preuves/journal-fin-annee.js';

const PLAN = createRequire(import.meta.url)('../config/plan-comptable-lmnp.json'), AN = 2031;
const [[NOM1, { compte: LOYER1 }], [NOM2, { compte: LOYER2 }]] = Object.entries(PLAN.recettes), COM = PLAN.charges.regles.find((r) => r.categorie === 'Commissions').compte;
const BIENS = [{ id: 'bienun', nomCourt: NOM1, type: 'bien' }, { id: 'biendeux', nomCourt: NOM2, type: 'bien' }, { id: 'sansloyer', nomCourt: 'Zorglub', type: 'bien' }];
const OK = { statut: 'prouve', raison: null }, J = (compte, debit, credit, x = OK) => ({ compte, debit, credit, ...x });
const cle = (code, pf = 'airbnb') => `recevoir-${AN}-${pf}-${code}`;
const O = (code, net, com, o = {}) => ({ journal: 'OD', date: `${AN}-12-31`, piece: cle(code), lib: 'Séjour', source: `regul-418-${cle(code)}`, lignes: [J('418100', net, 0), ...(com ? [J('622000', com, 0)] : []), J('706000', 0, net + com)], ...o }); // inventé
const S = (code, bien, o = {}) => ({ plateforme: 'airbnb', code, bien, ...o });
const F = (od, sejours, o = {}) => ecrituresFinAnnee({ an: AN, biensConnus: BIENS, biensQuotePart: [], ...o,
  sejours: { an: AN, complet: true, statut: 'prouve', causes: [], total_lu: od.reduce((t, x) => t + x.lignes[0].debit, 0), od, sejours } });
const jambes = (o) => o.lignes.map((l) => [l.compte, l.debit, l.credit]);
const general = (r) => { assert.deepEqual(jambes(r.od[0]), [['418100', 240, 0], [COM, 60, 0], ['706000', 0, 300]]); for (const l of r.od[0].lignes) { assert.equal(l.statut, 'a-prouver'); assert.match(l.raison, /compte de loyer du logement non trouvé/); } }; // inventé

test('séjour d\'un bien connu : compte de loyer du bien, compte des commissions, montants et statut inchangés', () => {
  const r = F([O('H1', 240, 60)], [S('H1', 'bienun')]); assert.deepEqual(jambes(r.od[0]), [['418100', 240, 0], [COM, 60, 0], [LOYER1, 0, 300]]); // inventé
  assert.equal(r.od[0].statut, 'prouve'); assert.ok(r.od[0].lignes.every((l) => l.statut === 'prouve' && l.raison === null)); assert.equal(r.familles.find((f) => f.famille === 'sejours-a-recevoir').ecrit, 240);
});

test('deux biens : chacun son compte ; sans commission : deux lignes ; bien écrit autrement : reconnu', () => {
  const r = F([O('H1', 240, 60), O('H2', 50, 0)], [S('H1', 'Bien-Un'), S('H2', 'biendeux')]); assert.deepEqual(r.od.map((o) => jambes(o).at(-1)[0]), [LOYER1, LOYER2]); assert.equal(r.od[1].lignes.length, 2);
});

test('bien absent, inconnu, sans compte de loyer, à deux comptes, ou biens non fournis : écriture gardée au compte général, à prouver', () => {
  for (const bien of [undefined, null, '', 'ailleurs', 'sansloyer']) general(F([O('H1', 240, 60)], [S('H1', bien)]));
  for (const biensConnus of [undefined, null, 'x', [null], [...BIENS, BIENS[0]], [{ id: 'bienun', nomCourt: NOM1, nom: NOM2, type: 'bien' }]]) general(F([O('H1', 240, 60)], [S('H1', 'bienun')], { biensConnus }));
});

test('séjour introuvable, en double, au numéro voisin, d\'une autre plateforme, liste illisible : rien de deviné', () => {
  for (const l of [undefined, null, 'x', [], [null], [S('H1', 'bienun'), S('H1', 'biendeux')], [S('H12', 'bienun')], [S('H', 'bienun')], [S('H1', 'bienun', { plateforme: 'abritel' })]]) general(F([O('H1', 240, 60)], l));
});

test('la raison d\'origine est gardée avec celle du compte non trouvé', () => {
  const o = O('H1', 240, 60); o.lignes = o.lignes.map((l) => ({ ...l, statut: 'a-prouver', raison: 'montant douteux' })); assert.match(F([o], []).od[0].lignes[0].raison, /montant douteux.*compte de loyer du logement non trouvé/);
});

test('extourne listée : mêmes comptes que l\'écriture, en sens inverse', () => {
  assert.deepEqual(jambes(F([O('H1', 240, 60)], [S('H1', 'bienun')]).extournes[0]), [['418100', 0, 240], [COM, 0, 60], [LOYER1, 300, 0]]); // inventé
});

test('écriture d\'origine hors liste, inversée ou déséquilibrée : écartée comme avant, contrôle fait avant le rangement', () => {
  for (const lignes of [[J('418100', 240, 0), J(LOYER1, 0, 240)], [J('418100', 0, 240), J('706000', 240, 0)], [J('418100', 240, 0), J('706000', 0, 239)], [J('418100', 240, 0), J(COM, 60, 0), J('706000', 0, 300)]]) { // inventé
    const r = F([O('H1', 240, 0, { lignes })], [S('H1', 'bienun')]); assert.deepEqual(r.od, []); assert.equal(r.erreur, undefined);
  }
});

test('biens illisibles : les intérêts courus du même passage restent écrits, comptes inchangés', () => {
  const od = [{ journal: 'OD', date: `${AN}-12-31`, piece: 'p', lib: 'Intérêts', source: 'regul-1648-p', lignes: [J('164800', 0, 500), J('661100', 500, 0)] }]; // inventé
  const r = F([O('H1', 240, 60)], null, { biensConnus: null, interetsCourus: { an: AN, complet: true, statut: 'prouve', total_lu: 500, od } });
  assert.deepEqual(jambes(r.od.find((o) => o.source === 'regul-1648-p')), [['164800', 0, 500], ['661100', 500, 0]]); assert.equal(r.od.length, 2); // inventé
  assert.equal(VERSION_FIN_ANNEE, 'journal-fin-annee-6');
});
