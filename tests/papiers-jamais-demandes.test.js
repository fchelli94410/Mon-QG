// 04/12 : le récépissé du greffe a été attendu 1 mois sans jamais être demandé, et celui de Chelsy manquait de la liste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CONFIG = JSON.parse(readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8'));
const soc = (id) => Object.values(CONFIG.societes).find((s) => s.id === id);
const ids = (s, g) => s.groupes.find((x) => x.id === g).docs.map((d) => d.id);

test('chaque société qui clôt ses comptes a toute la liste de clôture (rien d’oublié comme le greffe de Chelsy)', () => {
  for (const id of ['fci', 'chelsy']) {
    const l = ids(soc(id), 'comptes');
    for (const d of ['bilan', 'appro', 'greffe', 'is', 'cfe']) assert.ok(l.includes(d), `${id} : « ${d} » manque dans la liste`);
    assert.ok(ids(soc(id), 'juridique').includes('rbe'), `${id} : bénéficiaires effectifs manquent`);
  }
  for (const g of soc('participations').groupes) for (const d of ['bilan', 'appro', 'cc']) assert.ok(g.docs.some((x) => x.id === d), `${g.id} : « ${d} » manque`);
});

test('un papier attendu jamais demandé devient une ligne de la tâche du jour, un papier déjà demandé non', async () => {
  const { papiersJamaisDemandes, textePapiers } = await import('../api/_garde.js');
  const etats = [
    { id: 'fci', nom: 'FCI', groupes: [{ nom: 'Comptes', docs: [{ nom: 'Dépôt des comptes au greffe', cases: [{ periode: '2025', aDemander: true }] }, { nom: 'Avis de CFE', cases: [{ periode: '2025', etat: 'manque', demande: { date: '2026-11-20' } }] }, { nom: 'Solde CC', cases: [{ periode: '2025', etat: 'manque', demande: { date: '2026-10-27' } }] }] }] },
    { id: 'participations', nom: 'Sociétés', groupes: [{ nom: 'Le Trident', docs: [{ nom: 'PV d’AG', cases: [{ periode: '2025', aDemander: true }] }] }, { nom: 'Les 3M', docs: [{ nom: 'Bilan', cases: [{ periode: '2025', etat: 'ok' }] }] }] }
  ];
  const l = papiersJamaisDemandes(etats, '2026-12-05');
  assert.deepEqual(l, ['FCI · Dépôt des comptes au greffe', 'FCI · Solde CC : demandé le 27/10/2026, pas reçu → relancer', 'Sociétés · Le Trident · PV d’AG']);
  const t = textePapiers(l, '2026-12-05');
  assert.match(t.titre, /^3 papiers à demander ou relancer/);
  assert.equal(t.source_id, 'papiers:2026-12-05');
  assert.deepEqual(papiersJamaisDemandes([]), []);
});
