// Lot A77-b12 (étape 77, b12 ; étape 58) : sorties de biens au journal de fin d'année. Aucune écriture : chaque sortie est écartée, montant null,
// avec sa raison ; la famille n'est jamais complète. Un test au moins par cas de docs/lancements/LOT-A77-b12.json. Clés, dates et pièces inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ecrituresFinAnnee } from '../compta/preuves/journal-fin-annee.js';

const AN = 2031;
const S = (x = {}) => ({ bien: 'zorglub', date: `${AN}-03-05`, achat: 'fait:a1', piece: 'p1#1', raison: 'ancienne-valeur-non-identifiee', statut: 'a-prouver', prix_lu: null, document: 'facture-lue', ancienne_valeur: null, ...x });
const SOR = (sorties = [], x = {}) => ({ an: AN, version: 'sorties-1', sorties, non_juges: [], compteurs: {}, ...x });
const CES = (x = {}) => ({ an: AN, statut: 'aucune-cession', raisons: [], sorties: [], ...x });
const F = (e = {}) => ecrituresFinAnnee({ an: AN, biensQuotePart: [], ...e });
const fam = (r) => r.familles.find((f) => f.famille === 'sorties');
const ec = (r) => r.ecartees.filter((x) => x.famille === 'sorties');

test('A77-b12 cas 1 : quatre équipements remplacés sans ancienne valeur = quatre écartées sans montant, aucune OD, famille incomplète', () => {
  const r = F({ sorties: SOR([S(), S({ achat: 'fait:a2', piece: 'p2#1' }), S({ achat: 'fait:a3', piece: 'p3#1', date: `${AN}-07-22` }), S({ achat: 'fait:a4', piece: 'p4#1', date: `${AN}-07-29` })]), cessions: CES({ statut: 'a-prouver' }) });
  assert.deepEqual(r.od, []); assert.equal(ec(r).length, 4);
  for (const x of ec(r)) { assert.equal(x.montant, null); assert.equal(x.raison, 'sortie de bien : ancienne valeur non identifiée, aucune écriture'); assert.match(x.source, /^sortie-2031-fait:a\d-p\d#1$/); }
  const f = fam(r); assert.equal(f.etat, 'incomplete'); assert.equal(f.total, null); assert.equal(f.ecrit, 0); assert.equal(f.ecarte, 0);
  assert.match(f.raisons.join('|'), /bien jeté ou donné/); assert.match(f.raisons.join('|'), /dotation de l'élément sorti/);
  assert.ok(!r.non_calculees.some((x) => /sorties de biens/.test(x)));
});

test('A77-b12 cas 2 : achats non jugés comptés par raison, rien d\'écarté pour eux', () => {
  const nj = [...Array(6)].map((_, i) => ({ bien: 'zorglub', achat: `fait:n${i}`, raison: 'facture-non-reliee' }));
  const r = F({ sorties: SOR([], { non_juges: [...nj, { achat: 'fait:t', raison: 'texte-non-lu' }, 5] }), cessions: CES() });
  assert.equal(ec(r).length, 0); const rs = fam(r).raisons.join('|');
  assert.match(rs, /achats sans facture lue : sortie non jugée : 6/); assert.match(rs, /achats, texte-non-lu : texte de la facture absent[^|]* : sortie non jugée : 1/); assert.match(rs, /achats non jugés illisibles : sortie non jugée : 1/);
});

test('A77-b12 cas 3 et 4 : cessions « a-prouver » dites ; aucune sortie et « aucune-cession » = jamais complète', () => {
  const r = F({ sorties: SOR(), cessions: CES({ statut: 'a-prouver', raisons: ['credit-non-classe'] }) });
  assert.equal(ec(r).length, 0); assert.match(fam(r).raisons.join('|'), /cessions : a-prouver/); assert.match(fam(r).raisons.join('|'), /cessions : credit-non-classe : crédit de notaire/);
  const v = F({ sorties: SOR(), cessions: CES() }); assert.equal(fam(v).etat, 'incomplete'); assert.deepEqual(ec(v), []); assert.deepEqual(v.od, []);
});

test('A77-b12 cas 5 et 6 : ancienne valeur complète = « non codée » ; incomplète = « sans compte ni amortissements » ; jamais d\'OD', () => {
  const r = F({ sorties: SOR([S({ ancienne_valeur: { compte: '218400', montant: 1000, amortissements: 400 } }), S({ achat: 'fait:a2', ancienne_valeur: { montant: 1000 } }), S({ achat: 'fait:a3', ancienne_valeur: 0 })]), cessions: CES() }); // inventé
  assert.deepEqual(r.od, []); assert.deepEqual(ec(r).map((x) => [x.montant, x.raison]), [
    [null, 'sortie de bien : écriture de sortie non codée, aucune écriture'],
    [null, 'sortie de bien : ancienne valeur sans compte ni amortissements lus, aucune écriture'],
    [null, 'sortie de bien : ancienne valeur sans compte ni amortissements lus, aucune écriture']]);
});

test('A77-b12 cas 7 : doublon exact une fois, dit ; deux achats sur la même pièce = deux sorties', () => {
  const r = F({ sorties: SOR([S(), S(), S({ achat: 'fait:a2' })]), cessions: CES() });
  assert.deepEqual(ec(r).map((x) => x.source), ['sortie-2031-fait:a1-p1#1', 'sortie-2031-fait:a2-p1#1']); assert.match(fam(r).raisons.join('|'), /source en double : sortie-2031-fait:a1-p1#1/);
});

test('A77-b12 cas 8 : lignes de cessions écartées une à une, clé nulle jamais dédoublonnée, raisons en clair', () => {
  const L = (x) => ({ cle: null, ecriture: 'E1', date: `${AN}-04-01`, compte: '462000', statut: 'a-prouver', raison: 'creance-sur-cession', ...x });
  const r = F({ sorties: SOR(), cessions: CES({ statut: 'a-prouver', sorties: [L({}), L({}), L({ cle: 'f1', compte: '657000' }), L({ cle: 'f2', compte: '218400' })] }) });
  const e = ec(r); assert.equal(e.length, 4, 'deux lignes sans clé gardées toutes les deux'); assert.deepEqual(e.map((x) => x.source).sort(), ['?', '?', 'cession-2031-f1', 'cession-2031-f2']);
  for (const x of e) { assert.equal(x.montant, null); assert.match(x.raison, /^ligne de sortie de l'exercice : creance-sur-cession : .*, aucune écriture$/); }
});

test('A77-b12 cas 9 : hors exercice, sans date, raisons de cessions en clair : listées, jamais filtrées', () => {
  const r = F({ sorties: SOR([S({ date: `${AN + 1}-01-02` }), S({ achat: 'fait:a2', date: null })]), cessions: CES({ statut: 'a-prouver', raisons: ['sortie-en-ouverture', 'ligne-hors-exercice', 'fec-ligne-non-datee', 'acte-absent'], sorties: [{ cle: 'f9', date: '20xx', raison: 'sortie-en-ouverture' }] }) });
  assert.deepEqual(ec(r).map((x) => x.raison.split(' ; ')[1]).sort(), ['datée hors de l\'exercice', 'sans date lisible', 'sans date lisible']);
  const rs = fam(r).raisons.join('|'); for (const c of ['sortie-en-ouverture', 'ligne-hors-exercice', 'fec-ligne-non-datee', 'acte-absent']) assert.match(rs, new RegExp(`cessions : ${c}`));
});

test('A77-b12 cas 10 : même bien vu par les deux sources = listé deux fois (préfixes distincts)', () => {
  const r = F({ sorties: SOR([S({ achat: 'f1' })]), cessions: CES({ sorties: [{ cle: 'f1', date: `${AN}-03-05`, raison: 'creance-sur-cession' }] }) });
  assert.deepEqual(ec(r).map((x) => x.source).sort(), ['cession-2031-f1', 'sortie-2031-f1-p1#1']);
});

test('A77-b12 pannes : chaque source jugée à part, dans les deux sens ; illisible ou absente = jamais complète, jamais d\'exception', () => {
  for (const x of [undefined, null, { erreur: 'panne inventée' }, { an: AN - 1 }, 'x', 5]) {
    const a = F({ sorties: x, cessions: CES({ sorties: [{ cle: 'f1', date: `${AN}-03-05`, raison: 'creance-sur-cession' }] }) });
    assert.equal(ec(a).length, 1, JSON.stringify(x)); assert.equal(fam(a).etat, 'incomplete'); assert.match(fam(a).raisons.join('|'), /^.*sorties : /);
    const b = F({ sorties: SOR([S()]), cessions: x }); assert.equal(ec(b).length, 1); assert.equal(fam(b).etat, 'incomplete'); assert.match(fam(b).raisons.join('|'), /cessions : /);
  }
  assert.equal(fam(F({ sorties: { an: AN - 1 }, cessions: null })).etat, 'refusee'); assert.equal(fam(F({})).etat, 'absente');
  const c = F({ sorties: SOR([null, S()], { non_juges: 'x' }), cessions: CES({ statut: undefined, raisons: 'x', sorties: [7] }) });
  assert.equal(ec(c).length, 1); const rs = fam(c).raisons.join('|');
  for (const m of ['sorties : élément illisible', 'sorties : achats non jugés illisibles', 'cessions : statut illisible', 'cessions : raisons illisibles', 'cessions : ligne de sortie illisible']) assert.ok(rs.includes(m), m);
  assert.equal(fam(F({ sorties: SOR('x'), cessions: CES({ sorties: 'x' }) })).raisons.filter((x) => /illisible/.test(x)).length, 2);
  // une entrée piégée ne fait jamais tomber la fin d'année : les autres familles restent calculées
  const piege = { an: AN, get sorties() { throw new Error('panne inventée'); } };
  const d = F({ sorties: piege, cessions: CES() }); assert.ok(!d.erreur); assert.equal(fam(d).etat, 'refusee'); assert.ok(d.familles.length > 1);
});
