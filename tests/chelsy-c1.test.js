// D118 (lot C1, fond Chelsy Invest, 14/12/2026) : tests écrits avant le code (D65).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { donnee, testDonnees } from './donnees-lues.js';
import { configLue, testVraisSocietes } from './aide-reglages-prives.js';
const testD = testDonnees('releves-chelsy-2026/');

testD('C1 (4) : même relevé déposé deux fois (même période, mêmes soldes, mêmes totaux) = compté une fois, doublon signalé', async () => {
  const { lireReleveCA, enchainer } = await import('../api/_releves.js');
  const texte = donnee('releves-chelsy-2026/2026-10.txt', 'utf8');
  const a = { nom: '2026-10-31 - Relevé 010 compte courant - X.pdf', ...lireReleveCA(texte, { an: 2026 }) };
  const b = { nom: '2026-10-31 - Relevé compte courant - X.pdf', ...lireReleveCA(texte, { an: 2026 }) };
  const ch = enchainer([a, b]);
  assert.equal(ch.releves.length, 1);
  assert.deepEqual(ch.erreurs, [], 'plus de faux « relevé manquant »');
  assert.equal(ch.doublons.length, 1);
  assert.equal(ch.doublons[0].au, a.au);
  assert.deepEqual(ch.doublons[0].noms.sort(), [a.nom, b.nom].sort());
  // somme des opérations gardées = un seul relevé (1 014,20 €), pas deux
  assert.equal(Math.round(ch.releves.flatMap((r) => r.operations).reduce((s, o) => s + o.montant, 0) * 100), 101420);
  // même date d'arrêté mais soldes différents : ce n'est PAS un doublon, rien n'est retiré
  const c = { nom: 'autre.pdf', ...lireReleveCA(texte, { an: 2026 }), nouveau: 1 };
  const ch2 = enchainer([a, c]);
  assert.equal(ch2.releves.length, 2);
  assert.equal(ch2.doublons.length, 0);
});

test('C1 (1) : compte excédent Chelsy : le motif reconnaît les deux façons de nommer le relevé (« compte excédent » et « CPTEXCPRO2 »)', async () => {
  const cfg = configLue('chelsy.json');
  const c = cfg.releves.comptes.find((x) => x.compte === '512100');
  const plat = (x) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const courant = cfg.releves.comptes.find((x) => x.compte !== '512100'), n = (/** @type {string} */ m) => (m.match(/\d{8,}/) || [''])[0]; // numéros lus dans les motifs privés (lot 72g)
  assert.ok(n(c.motif) && n(courant.motif) && n(c.motif) !== n(courant.motif));
  for (const nom of [`2026-08-31 - Relevé 003 compte excédent ${n(c.motif)} - Chelsy Invest.pdf`, `2026-11-30 - Relevé 004 compte CPTEXCPRO2 ${n(c.motif)} - Chelsy Invest.pdf`]) assert.ok(plat(nom).includes(plat(c.motif)), nom);
  // le compte courant n'est pas pris par erreur
  assert.ok(!plat(`2026-11-30 - Relevé 011 compte courant ${n(courant.motif)} - Chelsy Invest.pdf`).includes(plat(c.motif)));
});

testVraisSocietes('C1 (2) : coupure fin 2025 de Chelsy lue dans le grand livre (408100) reprise au 01/01/2026 vers 622600', async () => {
  const { extournesCoupure } = await import('../api/_ecritures.js');
  const cfg = configLue('chelsy.json');
  const pcg = JSON.parse(readFileSync(new URL('../config/plan-comptable-societe.json', import.meta.url), 'utf8'));
  const p = cfg.liasse.annees['2025'];
  assert.match(p.coupure.source, /22\.Chelsy Invest\/223 - Bilans et impôts\/2025 - Grand livre - Chelsy Invest\.pdf/);
  const r = extournesCoupure({ an: 2026, balancePrec: p.balance, comptes: pcg.coupure, coupure: p.coupure });
  assert.deepEqual(r.erreurs, []);
  assert.deepEqual(r.nonRepris, [], 'plus de « origine pas lue » sur 408100');
  assert.deepEqual(r.repris.map((x) => x.compte), ['408100']);
  assert.equal(r.operations.length, 2);
  for (const o of r.operations) {
    assert.equal(o.date, '2026-01-01');
    assert.equal(o.debit, '408100');
    assert.equal(o.credit, '622600');
  }
  assert.deepEqual(r.operations.map((o) => Math.round(o.montant * 100)).sort((a, b) => a - b), [61920, 96600]);
  assert.equal(r.effetResultat, 158520);
  assert.ok(!p.coupure.ecritures.some((e) => e.lignes.some((l) => l.compte === '518000')), '518000 déjà extourné à part (intérêts courus), jamais deux fois');
});

test('C1 (3) : virements des SCI Les Trois M et Le Trident rangés en compte courant (grand livre 2025), le chèque du don (D374) en 401', async () => {
  const { classerOperations } = await import('../api/_releves.js');
  const cfg = configLue('chelsy.json');
  // libellés lus sur les relevés 2026 du compte courant (prod, 14/12/2026)
  const ops = [
    ['Virement SCI Les Trois M / Remccasso', 3000, '455000'],
    ['Virement SCI Les Trois M / remb cc asso', 500, '455000'],
    ['Virement SCI Les Trois M / rembcomptecourant asso', 1500, '455000'],
    ['Virement SCI Les Trois M / Rembccasso', 1000, '455000'],
    ['Virement Le Trident / rembccchelsy TridentRembccchelsy Trident', 400, '455001'],
  ].map(([libelle, montant, attendu]) => ({ date: '2026-01-09', libelle, montant, sens: 'credit', attendu }));
  const r = classerOperations([...ops, { date: '2026-01-12', libelle: 'Chèque 3728878', montant: 1000, sens: 'debit' }], cfg.releves.regles, { banque: '512000' });
  ops.forEach((o, i) => assert.equal(r.operations[i].credit, o.attendu, o.libelle));
  // D374 (16/12/2026) : bénéficiaire lu (mail de Franck à Fideliance du 16/04/2026 + balance 2025 : 401 créditeur 1 000) : dette 2025 réglée
  assert.deepEqual(r.aClasser.map((o) => o.libelle), []);
  assert.equal(r.operations[ops.length].debit, '401');
  // un virement envoyé À une SCI n'est pas un remboursement reçu : pas rangé par ces règles
  const v = classerOperations([{ date: '2026-02-01', libelle: 'Virement SCI Les Trois M / apport', montant: 10, sens: 'debit' }], cfg.releves.regles, { banque: '512000' });
  assert.equal(v.aClasser.length, 1);
});

testVraisSocietes('C1 (5) : 2025 de Chelsy close = PV d’AG signé lu (bénéfice = grand livre), affectation reprise au 01/01/2026', async () => {
  const { anneesClosesSociete } = await import('../api/_compta_tresorerie_societe.js');
  const { aNouveaux, resultatDe } = await import('../api/_ecritures.js');
  const cfg = configLue('chelsy.json');
  assert.equal(anneesClosesSociete(cfg)['2025'], true);
  const d = cfg.approbation.decisionsLues['2025'];
  assert.match(d.source, /2026-06-01 - PV AG approbation comptes 2025 - Chelsy Invest\.pdf/);
  assert.equal(Math.round(d.resultat * 100), 434876);
  assert.equal(-resultatDe(cfg.liasse.annees['2025'].balance), 434876, 'décision signée = grand livre du cabinet');
  const an = aNouveaux(cfg.liasse.annees['2025'].balance, { an: 2026, decision: d });
  assert.deepEqual(an.erreurs, []);
  const s = Object.fromEntries(an.affectation.soldes.map((x) => [x.num, Math.round(x.solde * 100)]));
  assert.equal(s['106100'], -200000);
  assert.equal(s['106800'], -1498032);
  assert.deepEqual(an.affectation.points, []);
});
