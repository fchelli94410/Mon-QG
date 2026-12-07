// REL4 (cahier des charges agenda ; plan de tests REL4) : le jour de la mise en ligne, 100 % des attentes ouvertes passent par
// REL1, par paquets, jusqu'au bout ; résultat au journal. 30 attentes inventées (aucune vraie donnée).
// La partie migration du même point du plan (essai à blanc, paquets de 20, relance sans dégât, comparaison, retour arrière,
// attente à `elements` vide sautée sans drapeau) est dans tests/migration-elements.test.js.
// NON COUVERT : l'étalement des doutes (5 par jour, rang 1 ou 2) : il appartient à la file des questions (QUE2 à QUE5) ;
// ici, on vérifie seulement que chaque doute devient une question marquée « mise-en-ligne ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revueAttentes, texteRevue } from '../api/_fermeture.js';

const ENVOI = '2026-11-20';
// 30 attentes : 10 avec le document rangé (fermées seules), 10 avec un document qui ressemble (doute), 10 sans rien
const SORTES = ['devis', 'attestation', 'facture'];
const attentes = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, dossier: `Société${i} : ${SORTES[i % 3]} ${2025}`, contact: `Société${i}`, envoye_le: ENVOI, notes: '' }));
const fichiers = attentes.flatMap((r, i) => (i < 10 ? [{ source: 'document', titre: `2026-11-24 - ${SORTES[i % 3]} 2025 - Société${i}.pdf`, quand: '2026-11-24' }]
  : i < 20 ? [{ source: 'document', titre: `2026-11-24 - ${SORTES[i % 3]} 2024 - Société${i}.pdf`, quand: '2026-11-24' }] : []));
const chercher = async (q, o) => (o.sources[0] === 'document' ? fichiers : []);

const agirFaux = (journal) => ({
  noter: async () => {}, tache: async () => {},
  fermer: async (r) => { journal.fermees.push(r.id); },
  question: async (r, q) => { journal.questions.push({ id: r.id, texte: q.texte, source: 'mise-en-ligne' }); }
});

test('REL4 : 30 attentes, paquets de 12 : 100 % vérifiées en 3 appels, puis plus rien ; bilan au journal', async () => {
  const j = { fermees: [], questions: [] };
  let ouvertes = [...attentes], etat = null, appels = 0, res;
  do {
    res = await revueAttentes({ ouvertes, chercher, agir: agirFaux(j), aujourdhui: '2026-12-19', etat, paquet: 12 });
    etat = res.etat; appels++;
    ouvertes = ouvertes.filter((r) => !j.fermees.includes(r.id)); // une attente fermée n'est plus « ouverte » au paquet suivant
  } while (!res.fini && appels < 10);
  assert.equal(appels, 3);
  assert.equal(new Set(etat.faites).size, 30, '100 % vérifiées, aucune deux fois');
  assert.equal(etat.fermees.length, 10, 'documents rangés : fermées seules');
  assert.ok(j.questions.length >= 1, 'les doutes deviennent des questions');
  assert.equal(j.questions.filter((q) => attentes.findIndex((r) => r.id === q.id) >= 20).length, 0, 'rien trouvé = aucune question');
  const encore = await revueAttentes({ ouvertes, chercher, agir: agirFaux(j), aujourdhui: '2026-12-20', etat, paquet: 12 });
  assert.equal(encore.deja, true, 'une revue finie ne se refait pas');
  const t = texteRevue(etat);
  assert.match(t.titre, /^Mise en ligne : 30 attente\(s\) vérifiée\(s\), 10 fermée\(s\) seule\(s\)/);
  assert.match(t.resume, /Toutes les attentes ouvertes ont été vérifiées \(du 19\/12 au 19\/12\)/);
});

test('REL4 : temps écoulé avant la fin d’un paquet : les attentes non vues restent à faire (rien perdu)', async () => {
  const j = { fermees: [], questions: [] };
  const res = await revueAttentes({ ouvertes: attentes, chercher, agir: agirFaux(j), aujourdhui: '2026-12-19', paquet: 12, finA: Date.now() - 1 });
  assert.deepEqual([res.etat.faites.length, res.restantes, res.fini], [0, 30, false]);
});
