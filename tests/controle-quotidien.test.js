// V4 (06/12/2026) : contrôle quotidien sans connexion aux sites (outil ↔ banque ↔ pièces rangées), un résumé par jour,
// jour sans rapport = alerte, témoin qui échoue si le contrôle ne tourne pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { comparer, texteResume, lancerTemoin, verifierTemoin, rapportManquant, controleQuotidien, TEMOIN } from '../api/_controle_quotidien.js';
import { bilanNuit } from '../api/_bilan_nuit.js';

const T = Date.parse('2026-12-06T05:10:00Z'), J = 86400000;
const memoire = () => { const m = new Map(); return { m, lire: async (k) => m.get(k) ?? null, ecrire: async (k, v) => { m.set(k, v); return v; } }; };
const sources = (s = TEMOIN) => async () => JSON.parse(JSON.stringify(s));
const nuitCalme = { robotsEnPanne: async () => [], echeancesDuJour: async () => [], boites: async () => [], archivesImpots: async () => [], alertesAgenda: async () => [] };

test('V4 : l’outil est comparé à la banque et aux pièces rangées (vérifiée, non vérifiable, écarts par gravité)', () => {
  const r = comparer(JSON.parse(JSON.stringify(TEMOIN)));
  assert.equal(r.verifiees, 1, 'payé et pièce rangée = vérifiée');
  assert.equal(r.nonVerifiables.length, 1, 'après le dernier relevé pointé = non vérifiable');
  assert.match(r.nonVerifiables[0].raison, /pas encore pointée/);
  assert.equal(r.ecarts.length, 2);
  assert.ok(r.ecarts.every((e) => e.gravite === 'grave'));
  assert.ok(r.ecarts.some((e) => /montant différent.*40,01|40\.01 € dans l’outil, 40\.00 €/.test(e.raison)), 'un centime de trop est vu');
  assert.ok(r.ecarts.some((e) => /absente des pièces rangées/.test(e.raison)), 'pièce citée par la banque mais pas rangée');
  // décision « sans facture » ou pièce de même montant : vérifiée ; débit absent : écart moyen ; date illisible : écart
  const r2 = comparer({
    outil: [
      { Date: '2026-05-01', 'Montant TTC': 30, Traitement: 'Charge', Fournisseur: 'Banque' },
      { Date: '2026-05-02', 'Montant TTC': '15,00', Traitement: 'À amortir', Fournisseur: 'Ticket' },
      { Date: '2026-05-03', 'Montant TTC': '99,00', Traitement: 'Charge', Fournisseur: 'Fantôme' },
      { Date: '2026-05-04', 'Montant TTC': '50,00', Traitement: 'Perso', Fournisseur: 'Hors contrôle' },
      { Date: 'n’importe', 'Montant TTC': '5,00', Traitement: 'Charge', Fournisseur: 'Illisible' }
    ],
    banque: [
      { date: '2026-05-01', montant: 30, sens: 'debit', statut: 'sans facture' },
      { date: '2026-05-02', montant: 15, sens: 'debit', statut: 'à justifier' },
      { date: '2026-05-20', montant: 500, sens: 'credit', statut: 'à justifier' },
      { date: '2026-06-30', montant: 1, sens: 'debit', statut: 'sans facture' } // relevés pointés jusqu'au 30/06
    ],
    pieces: [{ nom: 'ticket.pdf', montant_centimes: 1500 }]
  });
  assert.equal(r2.verifiees, 2);
  assert.deepEqual(r2.ecarts.map((e) => e.gravite).sort(), ['moyenne', 'moyenne']);
  assert.ok(r2.ecarts.some((e) => /aucun débit de 99\.00/.test(e.raison)));
  assert.ok(r2.ecarts.some((e) => /illisible/.test(e.raison)));
});

test('V4 : le résumé ne dit jamais « 100 % » tant qu’il reste une ligne non vérifiable', () => {
  assert.doesNotMatch(texteResume({ verifiees: 9, nonVerifiables: [{}], ecarts: [] }), /100 %/);
  assert.match(texteResume({ verifiees: 9, nonVerifiables: [{}], ecarts: [] }), /9 vérifiées \/ 1 non vérifiable/);
  assert.match(texteResume({ verifiees: 3, nonVerifiables: [], ecarts: [] }), /100 % vérifié/);
});

test('V4 : un seul résumé par jour, remplacé si le contrôle est relancé le même jour', async () => {
  const b = memoire();
  await controleQuotidien({ ...b, sources: sources(), maintenant: T });
  await controleQuotidien({ ...b, sources: sources(), maintenant: T + 3600e3 });
  const cles = [...b.m.keys()].filter((k) => /^controle-quotidien:\d/.test(k));
  assert.deepEqual(cles, ['controle-quotidien:2026-12-06']);
  const r = b.m.get('controle-quotidien:2026-12-06');
  assert.equal(r.verifiees, 1); assert.equal(r.nonVerifiables, 1); assert.equal(r.ecarts[0].gravite, 'grave');
  assert.equal(r.quand, new Date(T + 3600e3).toISOString());
  assert.ok(r.temoin.ok);
});

test('V4 : un jour sans rapport déclenche une alerte (bloquante au bilan de nuit)', async () => {
  assert.equal(rapportManquant(null, '2026-12-06'), null, 'premier passage : pas d’alerte');
  assert.equal(rapportManquant({ date: '2026-12-05' }, '2026-12-06'), null);
  assert.match(rapportManquant({ date: '2026-12-04' }, '2026-12-06'), /sans rapport depuis le 04\/12\/2026 \(1 jour sans rapport\)/);
  const b = memoire();
  b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  await controleQuotidien({ ...b, sources: sources(), maintenant: T - 2 * J }); // dernier rapport le 04/12, rien le 05/12
  const r = await bilanNuit({ ...b, ...nuitCalme, sourcesControle: sources(), maintenant: T });
  assert.ok(r.bloquantes.some((x) => /contrôle quotidien.*sans rapport depuis le 04\/12/.test(x)), r.bloquantes.join(' | '));
  assert.equal(r.compteur.n, 0);
  const lendemain = await bilanNuit({ ...b, ...nuitCalme, sourcesControle: sources(), maintenant: T + J });
  assert.ok(!lendemain.bloquantes.some((x) => /sans rapport/.test(x)), 'rapport de la veille présent : plus d’alerte');
});

test('V4 : le témoin échoue si le contrôle ne tourne pas', async () => {
  const b = memoire();
  const avant = await verifierTemoin({ lire: b.lire, date: '2026-12-06' });
  assert.equal(avant.ok, false);
  assert.match(avant.raison, /n’a pas tourné/);
  // bilan de nuit dont le contrôle ne fait rien (pas lancé) : alerte bloquante
  b.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const r = await bilanNuit({ ...b, ...nuitCalme, controle: async () => ({ signaux: [] }), maintenant: T });
  assert.ok(r.bloquantes.some((x) => /contrôle quotidien.*n’a pas tourné/.test(x)), r.bloquantes.join(' | '));
  assert.equal(r.compteur.n, 0);
  // contrôle qui plante : alerte bloquante aussi
  const p = await bilanNuit({ ...memoire(), lire: b.lire, ecrire: b.ecrire, ...nuitCalme, controle: async () => { throw new Error('panne'); }, maintenant: T });
  assert.ok(p.bloquantes.some((x) => /n’a pas tourné : panne/.test(x)));
  // contrôle cassé (compare toujours « rien à signaler ») : le témoin le voit
  const casse = lancerTemoin(() => ({ verifiees: 0, nonVerifiables: [], ecarts: [] }));
  assert.equal(casse.ok, false);
  const b2 = memoire(); b2.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const c = await bilanNuit({ ...b2, ...nuitCalme, controle: (o) => controleQuotidien({ ...o, comparerFn: () => ({ verifiees: 0, nonVerifiables: [], ecarts: [] }), sources: sources() }), maintenant: T });
  assert.ok(c.bloquantes.some((x) => /témoin attendu/.test(x)), c.bloquantes.join(' | '));
  // contrôle qui tourne normalement : le témoin passe, rien de bloquant venant du contrôle
  const b3 = memoire(); b3.m.set('sauvegarde', { quand: '2026-12-06T02:00:00Z' });
  const ok = await bilanNuit({ ...b3, ...nuitCalme, sourcesControle: sources({ outil: [], banque: [], pieces: [] }), maintenant: T });
  assert.ok(!ok.bloquantes.some((x) => /contrôle quotidien/.test(x)), ok.bloquantes.join(' | '));
  assert.ok((await verifierTemoin({ lire: b3.lire, date: '2026-12-06' })).ok);
  assert.equal(lancerTemoin().ok, true);
});

test('V4 : sources illisibles ou trop lentes = « non vérifié » (mineure), jamais « tout va bien »', async () => {
  const b = memoire();
  const { rapport, signaux } = await controleQuotidien({ ...b, sources: () => new Promise(() => {}), delaiMs: 20, maintenant: T });
  assert.equal(rapport.verifiees, 0);
  assert.equal(rapport.nonVerifiables, 1);
  assert.doesNotMatch(rapport.texte, /100 %/);
  assert.ok(signaux.some((s) => !s.bloquant && /non vérifié.*délai/.test(s.message)));
});
