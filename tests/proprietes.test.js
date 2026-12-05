import test from 'node:test';
import assert from 'node:assert/strict';
import { versCentimes, quotePart, quotePartLignes } from '../api/_controles.js';
import { autocontroleChiffres } from '../api/_autocontrole.js';
import { filtrerConstats, empreinte } from '../api/_reglees.js';
const { calculerChiffres, centimes, dotationAchat, fiscalite } = await import('../api/_lmnp.js');

// Générateur déterministe (même suite à chaque lancement : un échec se rejoue à l'identique)
let seed = 20261203; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const ent = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const BIENS = ['Le Havre', 'Montévrain', 'Saint-Maurice', 'Arles', 'Courbevoie'];
const CATS = ['Assurance', 'Gestion', 'Énergie', 'Impôts', 'Prêt', 'Divers', 'Travaux'];
const euros = (c) => (c / 100).toFixed(2).replace('.', ',');

test('propriété : texte français ↔ centimes, aller-retour exact sur 5 000 montants', () => {
  for (let i = 0; i < 5000; i++) { const c = ent(-5000000, 5000000); assert.equal(versCentimes(euros(c)), c); assert.equal(centimes(euros(c)), c); }
});
test('propriété : quotePart — |part − exact| ≤ ½ centime, et reste tracé = exact − part', () => {
  for (let i = 0; i < 5000; i++) { const m = ent(0, 10000000), t = ent(0, 10000); const r = quotePart(m, t); assert.ok(Math.abs(r.arrondi) <= 5000); assert.equal(m * t - r.part * 10000, r.arrondi); }
});
test('propriété : quotePartLignes — écart d\'arrondi = somme des parts − part du total, borné par ½ centime × nb de lignes', () => {
  for (let i = 0; i < 2000; i++) { const n = ent(1, 12); const l = Array.from({ length: n }, () => ent(1, 500000)); const r = quotePartLignes(l, ent(1, 10000)); assert.ok(Math.abs(r.ecartArrondi) <= n); }
});
test('propriété : année quelconque (2027, 2030…), 300 registres au hasard → autocontrôle sans anomalie, total = somme des biens, erreurs vides', () => {
  for (let k = 0; k < 300; k++) {
    const an = ent(2026, 2035);
    const recettes = Array.from({ length: ent(0, 25) }, () => ({ Bien: BIENS[ent(0, 4)], Date: `${an}-${String(ent(1, 12)).padStart(2, '0')}`, Objet: 'Loyers', Montant: euros(ent(0, 300000)), 'Compté': rnd() < 0.8 ? 'Oui' : 'Non', Source: 'Airbnb' }));
    const charges = Array.from({ length: ent(0, 25) }, () => { const m = ent(1, 200000); const t = ['Charge', 'À amortir', 'Perso'][ent(0, 2)]; /* 04/12 (audit LMNP-H6) : traitement hors liste = erreur, testé dans audit-lmnp-0412 */ return { Bien: BIENS[ent(0, 4)], Date: `${an}-${String(ent(1, 12)).padStart(2, '0')}-${String(ent(1, 28)).padStart(2, '0')}`, 'Catégorie': CATS[ent(0, 6)], Fournisseur: 'F', Objet: 'o', 'Montant TTC': euros(m), 'Déductible': euros(ent(0, m)), Traitement: t, Remarque: ent(1, 3) === 1 ? `amorti ${ent(1, 20)} ans` : '' }; });
    const amortissements = Array.from({ length: ent(0, 8) }, () => ({ Bien: BIENS[ent(0, 4)], Composant: ['Construction', 'Mobilier', 'Chauffe-eau'][ent(0, 2)], Montant: euros(ent(0, 500000)) }));
    const reports = [{ Nature: 'Déficit', Montant: euros(ent(0, 500000)) }, { Nature: 'Amortissement', Montant: euros(ent(0, 5000000)) }];
    const ch = calculerChiffres({ an, recettes, charges, amortissements, reports });
    assert.deepEqual(ch.erreurs, []);
    assert.equal(ch.total.recettes, ch.biens.reduce((s, b) => s + b.recettes, 0));
    assert.equal(ch.total.avantAmort, ch.total.recettes - ch.total.charges);
    const ac = autocontroleChiffres(ch); assert.deepEqual(ac.anomalies, [], `année ${an}, essai ${k}`);
    const f = ch.fiscal; assert.ok(f.imposable >= 0 && f.reportsFin.ard >= 0 && f.reportsFin.deficits >= 0);
  }
});
test('propriété : fiscalite — rien ne se perd : reports après = reports avant + amortissement − résultat + imposable', () => {
  for (let i = 0; i < 5000; i++) {
    const avant = ent(-2000000, 2000000), A = ent(0, 2000000), d = ent(0, 1000000), ard = ent(0, 3000000);
    const f = fiscalite(avant, A, d, ard);
    assert.ok(f.imposable >= 0);
    assert.equal(f.reportsFin.ard + f.reportsFin.deficits, ard + d + A - avant + f.imposable, `avant=${avant} A=${A} d=${d} ard=${ard}`);
    if (avant <= 0) assert.equal(f.imposable, 0);
  }
});
test('propriété : dotation d\'un achat — jamais négative, jamais plus que le prix, année pleine = prix / durée', () => {
  for (let i = 0; i < 3000; i++) { const m = ent(1, 5000000), duree = ent(1, 30), an = ent(2026, 2040); const mois = String(ent(1, 12)).padStart(2, '0'), jour = String(ent(1, 28)).padStart(2, '0');
    const r = dotationAchat(m, `${an}-${mois}-${jour}`, `amorti ${duree} ans`, an); assert.ok(r.dotation >= 0 && r.dotation <= m); assert.ok(r.jours >= 1 && r.jours <= 366);
    assert.equal(dotationAchat(m, `${an}-01-01`, `amorti ${duree} ans`, an).dotation, Math.round(m * (an % 4 === 0 ? 366 : 365) / ((an % 4 === 0 ? 366 : 365) * duree))); }
});
test('propriété : registre des points réglés — filtrer deux fois = filtrer une fois (idempotent), un réglé ne revient jamais', () => {
  for (let i = 0; i < 500; i++) {
    const cs = Array.from({ length: ent(1, 10) }, () => ({ code: 'recu_sans_preuve', bien: BIENS[ent(0, 4)], document: `Doc${ent(1, 5)}`, periode: `2026-0${ent(1, 9)}`, montant: ent(1, 99999) / 100 }));
    const reg = cs.filter(() => rnd() < 0.5).map((c, j) => ({ id: `r${j}`, empreinte: empreinte(c), statut: 'regle' }));
    const a = filtrerConstats(cs, reg).affiches; const b = filtrerConstats(a, reg).affiches;
    assert.deepEqual(b, a);
    for (const c of a) assert.ok(!reg.some((e) => e.empreinte === empreinte(c)));
  }
});
