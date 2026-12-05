// Écran Déclaration LMNP complété le 05/12/2026 : 2033-A complète, 2031 bis, état de suivi 39 C par bien (faille A05).
import test from 'node:test';
import assert from 'node:assert/strict';
const L = await import('../api/_lmnp.js');
const { calculerChiffres, liasseLMNP, repartirProrata, etat39C, postesBilan } = L;

const vide = { charges: [], recettes: [], amortissements: [], reports: [] };
const rec = (Bien, Montant) => ({ Bien, Date: '2026-09', Montant, 'Compté': 'Oui', Objet: 'Loyers' });
const amo = (Bien, Montant) => ({ Bien, Composant: 'Bâti', Montant });

test('répartition au prorata : la somme fait toujours le total, au centime', () => {
  for (const [t, p] of [[100, [1, 1, 1]], [1, [3, 3]], [999999, [7, 0, 13, 2]], [5, [0, 0]]]) {
    const r = repartirProrata(t, p);
    assert.equal(r.parts.reduce((s, x) => s + x, 0) + r.nonReparti, t);
  }
  assert.deepEqual(repartirProrata(100, [1, 1, 1]).parts, [34, 33, 33]);
  assert.deepEqual(repartirProrata(5, [0, 0]), { parts: [0, 0], nonReparti: 5 });
});

test('état 39 C : amortissement plus grand que le résultat → non déduit, réparti par bien, H = reports de fin', () => {
  const ch = calculerChiffres({ ...vide, an: 2026, recettes: [rec('Le Havre', 1000), rec('Arles', 1000)], amortissements: [amo('Le Havre', 3000), amo('Arles', 1000)] });
  const li = liasseLMNP(ch);
  const e = li.e39;
  assert.equal(e.total.C, 200000); // 4 000 d'amortissements, 2 000 de résultat
  const h = e.biens.find((b) => b.nom === 'Le Havre'), a = e.biens.find((b) => b.nom === 'Arles');
  assert.deepEqual([h.C, a.C], [150000, 50000]);
  assert.equal(e.total.H, li.d.ard.fin);
  assert.ok(li.controles.every((c) => c.ok), JSON.stringify(li.controles.filter((c) => !c.ok)));
  assert.ok(li.points.some((p) => /39 C par bien/.test(p)));
});

test('état 39 C : reports anciens par bien lus dans la colonne « Bien » de l\'onglet Reports', () => {
  const reports = [{ Nature: 'Amortissements reportés', Montant: 300, Bien: 'Arles' }, { Nature: 'Amortissements reportés', Montant: 100, Bien: 'Le Havre' }];
  const ch = calculerChiffres({ ...vide, an: 2026, recettes: [rec('Le Havre', 1000)], reports });
  const e = liasseLMNP(ch).e39;
  assert.equal(e.sourceB, 'onglet Reports (colonne Bien)');
  assert.equal(e.biens.find((b) => b.nom === 'Arles').B, 30000);
  assert.equal(e.total.G, 40000); // 1 000 de résultat : les 400 reportés sont utilisés
  assert.equal(e.biens.find((b) => b.nom === 'Arles').G, 30000);
  const erreur = calculerChiffres({ ...vide, reports: [{ Nature: 'Amortissements reportés', Montant: 1, Bien: 'Lune' }] });
  assert.ok(erreur.erreurs.some((x) => /bien inconnu « Lune »/.test(x)));
});

test('état 39 C sans dotations ni reports : tout à zéro, pas de division par zéro', () => {
  const e = etat39C([{ nom: 'X', recettes: 0, charges: 0, amort: 0 }], { B: 0, C: 0, G: 0 });
  assert.deepEqual([e.total.D, e.biens[0].H], [0, 0]);
});

test('2031 bis : cadres E et I = résultat avant déficits antérieurs (bénéfice ou déficit)', () => {
  const ch = calculerChiffres({ ...vide, an: 2026, recettes: [rec('Arles', 500)], charges: [{ Bien: 'Arles', Date: '2026-05', 'Catégorie': 'Entretien', Objet: 'Plombier', 'Montant TTC': 800, 'Déductible': 800, Traitement: 'Charge' }] });
  const b = liasseLMNP(ch).d2031bis;
  assert.equal(b.E.quotePartNonPro, -30000);
  assert.deepEqual(b.I.autresLocationsMeublees, { benefice: 0, deficit: 30000 });
});

test('2033-A : postes du bilan de fin d\'année, plusieurs prêts additionnés, absent = à compléter', () => {
  const p = postesBilan([{ Poste: 'Emprunt LCL Le Havre', Montant: 1000 }, { Poste: 'Emprunt CA Arles', Montant: '2 000,50' }, { Poste: 'Disponibilités', Montant: 0 }]);
  assert.deepEqual([p.emprunts, p.disponibilites, p.fournisseurs], [300050, 0, null]);
  assert.equal(p.detailEmprunts.length, 2);
  assert.ok(postesBilan([{ Poste: 'Emprunts', Montant: 'beaucoup' }]).erreurs.length === 1);
  const ch = calculerChiffres({ ...vide, an: 2026, recettes: [rec('Arles', 500)] });
  const li = liasseLMNP(ch, { bilanN: [{ Poste: 'Emprunts', Montant: 100 }] });
  assert.equal(li.a.cases, null);
  assert.equal(li.a.manque.length, 2);
  assert.ok(li.points.some((x) => /Bilan N/.test(x)));
});

test('2033-A : actif = passif, capital individuel = solde, remboursement de capital affiché', () => {
  const ch = calculerChiffres({ ...vide, an: 2026, recettes: [rec('Arles', 500)] });
  const bilanN = [{ Poste: 'Emprunts', Montant: 900 }, { Poste: 'Disponibilités', Montant: 50 }, { Poste: 'Fournisseurs', Montant: 10 }];
  const li = liasseLMNP(ch, { bilanN, bilan: [{ Poste: 'Emprunts', Montant: 1000 }] });
  const c = li.a.cases;
  assert.equal(c['110'] - c['112'], c['142'] + c['176']);
  assert.equal(c['120'], 5000 - 50000 - 91000); // actif 50 − résultat 500 − dettes 910
  assert.equal(li.a.remboursementCapital, 10000);
  assert.ok(li.controles.every((x) => x.ok));
});
