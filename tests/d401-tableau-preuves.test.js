// D401 (17/12/2026, demande de Franck du 17/12 : « faire le point sur mes chiffres ») : tableau des preuves (Excel) tiré de la même
// sortie que l'écran /compta ; « sûr » seulement si tout est prouvé ; chaque ligne avec sa pièce et son paiement lu. Données fictives.
import test from 'node:test';
import assert from 'node:assert/strict';
const P = await import('../api/_compta_preuves.js');
const { lireZip } = await import('../api/_zip.js');

const bien = (nom, x = {}) => ({ nom, loyers: 100000, depenses: 20000, pret: 30000, impots: 0, reste: 50000, complet: true, alertes: [],
  detail: [{ k: 'loyers', m: 1, date: '2031-01-10', libelle: 'Loyer janvier', montant: 100000, source: 'registre 2031, onglet Recettes' },
    { k: 'depenses', m: 2, date: '2031-02-03', libelle: 'Magasin · ampoules', montant: 20000, source: 'registre 2031, onglet Charges (Équipement)', piece: 'Facture F-1.pdf', paiement: '2031-02-04 CPT 200,00 € « CB MAGASIN »' }],
  horsTresorerie: [], ...x });
const etat = (biens, banque = []) => ({ an: 2031, cashflow: { an: 2031, dernierMoisClos: 11, biens, total: { loyers: 0, depenses: 0, pret: 0, impots: 0, reste: 0, complet: biens.every((b) => b.complet) }, alertes: [], banqueNonReliee: { lus: 3, lignes: banque, creditsObserves: [] } } });

test('BLOQUANT : « sûr » seulement si complet, sans ligne en attente de preuve ni mouvement de banque hors des totaux', () => {
  const ok = P.feuillesPreuves(etat([bien('Beauval')]));
  assert.equal(ok[0].lignes[1][6], 'sûr : tout est prouvé (pièce + banque)');
  assert.equal(ok[0].lignes[1][5], 500);
  const attente = P.feuillesPreuves(etat([bien('Beauval', { horsTresorerie: [{ date: '2031-03-01', libelle: 'Conciergerie', montant: 30000, source: 'registre', sansDebit: true }] })]));
  assert.equal(attente[0].lignes[1][5], 'incomplet', 'le reste n’est pas donné comme un chiffre');
  assert.match(attente[0].lignes[1][7], /1 ligne\(s\) du registre en attente de preuve/);
  const banque = P.feuillesPreuves(etat([bien('Beauval')], [{ bien: 'Beauval', mois: 1, date: '2031-01-19', compte: 'CPT', libelle: 'VIR Conciergerie', montant: 68230, sens: 'debit', pourquoi: 'papier rangé' }]));
  assert.equal(banque[0].lignes[1][6], 'INCOMPLET : chiffre pas sûr');
  const f = banque.find((x) => x.nom === 'Beauval');
  const l = f.lignes.find((r) => r[3] === 'VIR Conciergerie');
  assert.deepEqual([l[0], l[4], l[8]], ['Débit banque', -682.30, 'HORS DES TOTAUX : à saisir au registre ou à écarter avec sa raison']);
  const tot = banque[0].lignes.find((r) => r[0] === 'TOTAL');
  assert.equal(tot[5], 'incomplet');
});

test('chaque ligne comptée a sa pièce et son paiement lu ; dépense en négatif, loyer en positif ; loyer sans versement dit', () => {
  const f = P.feuillesPreuves(etat([bien('Beauval', { horsTresorerie: [{ date: '2031-04', libelle: 'Loyer avril', montant: -90000, source: 'registre 2031, onglet Recettes', sansCredit: true }] })])).find((x) => x.nom === 'Beauval');
  const dep = f.lignes.find((r) => r[3] === 'Magasin · ampoules');
  assert.deepEqual([dep[4], dep[5], dep[6], dep[8]], [-200, 'Facture F-1.pdf', '2031-02-04 CPT 200,00 € « CB MAGASIN »', 'compté']);
  const loy = f.lignes.find((r) => r[3] === 'Loyer avril');
  assert.deepEqual([loy[0], loy[4], loy[8]], ['Loyer', 900, 'hors trésorerie : versement pas encore lu']);
});

test('le classeur .xlsx se relit : feuilles Synthèse, un bien, Banque sans bien ; texte échappé', () => {
  const buf = P.xlsxSimple(P.feuillesPreuves(etat([bien('Beau & <val>')])));
  const z = lireZip(buf), noms = z.map((x) => x.nom);
  for (const n of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet3.xml', 'xl/styles.xml']) assert.ok(noms.includes(n), n);
  const wb = z.find((x) => x.nom === 'xl/workbook.xml').donnees.toString('utf8');
  assert.match(wb, /name="Synthèse"/); assert.match(wb, /name="Beau &amp; &lt;val&gt;"/); assert.match(wb, /name="Banque sans bien"/);
});

test('trésorerie non lue : une seule feuille qui le dit, jamais un chiffre', () => {
  const f = P.feuillesPreuves({ an: 2031, cashflowErreur: 'relevés illisibles' });
  assert.equal(f.length, 1);
  assert.match(String(f[0].lignes[1][0]), /non lue : relevés illisibles/);
});

// D402 (17/12, coordinateur : « le serveur écrit le tableau dans OneDrive ») : chemin lu du registre de l'année, écriture remplacée, panne dite.
test('D402 : tableau rangé à côté du registre de l’année, OneDrive qui refuse = erreur dite (rien de tu)', async () => {
  const P = await import('../api/_compta_preuves.js');
  assert.equal(P.cheminPreuves('Dossier/Compta 2031/LMNP 2031 - Registre.xlsx', 2031), 'Dossier/Compta 2031/LMNP 2031 - Tableau des preuves.xlsx');
  const appels = [];
  const r = await P.rangerPreuves('jeton', 'A/B c.xlsx', Buffer.from('xy'), async (u, o) => { appels.push([u, o.method]); return { ok: true, status: 200 }; });
  assert.deepEqual(r, { ok: true, chemin: 'A/B c.xlsx', octets: 2 });
  assert.match(appels[0][0], /\/me\/drive\/root:\/A\/B%20c\.xlsx:\/content$/); assert.equal(appels[0][1], 'PUT');
  await assert.rejects(P.rangerPreuves('jeton', 'A/x.xlsx', Buffer.from('x'), async () => ({ ok: false, status: 403 })), /403/);
});
