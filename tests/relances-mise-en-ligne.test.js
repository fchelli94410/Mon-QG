// REL4 (cahier des charges agenda ; plan de tests REL4) : le jour de la mise en ligne, 100 % des attentes ouvertes passent par
// REL1, par paquets, jusqu'au bout ; résultat au journal. 30 attentes inventées (aucune vraie donnée).
// La partie migration du même point du plan (essai à blanc, paquets de 20, relance sans dégât, comparaison, retour arrière,
// attente à `elements` vide sautée sans drapeau) est dans tests/migration-elements.test.js.
// Étalement des doutes (QUE5, C86 du 09/12) : les doutes de la revue passent par la file des questions (api/_coeur/questionsFile.js) :
// doutes de reprise, jamais du rang 1 (un jour de retard ne rate rien) : 5 par jour, le reste les jours suivants, aucun perdu ;
// un vrai rang 1 (rendez-vous du jour à confirmer) passe toujours le jour même, même derrière eux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revueAttentes, texteRevue } from '../api/_fermeture.js';
import { planDuJour, rangFile, MAX_PAR_JOUR } from '../api/_coeur/questionsFile.js';
import { ajouterJours } from '../api/_coeur/dates.js';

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

test('REL4 + QUE5 : les doutes de la mise en ligne sont étalés sur plusieurs jours (5 par jour), aucun perdu, même ceux d’une relance due', async () => {
  // 30 attentes, dont 10 avec un document qui ressemble (doute) ; plus 6 autres doutes pour dépasser 2 jours
  const plus = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, dossier: `Cabinet${i} : devis 2025`, contact: `Cabinet${i}`, envoye_le: ENVOI, notes: '' }));
  const fichiersPlus = plus.map((r, i) => ({ source: 'document', titre: `2026-11-24 - devis 2024 - Cabinet${i}.pdf`, quand: '2026-11-24' }));
  const j = { fermees: [], questions: [] };
  await revueAttentes({ ouvertes: [...attentes, ...plus], chercher: async (q, o) => (o.sources[0] === 'document' ? [...fichiers, ...fichiersPlus] : []), agir: agirFaux(j), aujourdhui: '2026-12-19', paquet: 50 });
  assert.ok(j.questions.length >= 12, `assez de doutes pour plusieurs jours (${j.questions.length})`);
  // les questions telles que les pose passerAttentes (source « mise-en-ligne », action fermer_relance, contexte.echeance = prochaine
  // relance) : la moitié touche une relance déjà due, l'autre une relance du mois prochain
  const toutes = doutes(j.questions);
  assert.ok(toutes.filter((q) => q.contexte.echeance <= '2026-12-19').length > MAX_PAR_JOUR, 'plus de doutes sur une relance due qu’une journée n’en prend');
  assert.ok(toutes.every((q) => rangFile(q, '2026-12-19') === 2), 'doute de reprise : rang 2, jamais 1 (C86)');
  const parJour = [];
  for (let d = 0; d < 10 && toutes.some((q) => q.statut === 'ouverte'); d++) {
    const jour = ajouterJours('2026-12-19', d);
    const p = planDuJour({ ouvertes: toutes.filter((q) => q.statut === 'ouverte'), toutes, jour });
    noter(toutes, p);
    for (const q of p.file) { q.statut = 'repondue'; q.reponse = 'Non'; } // l'utilisateur répond à toutes les questions du jour
    parJour.push(toutes.filter((q) => q.contexte.posee_jour === jour).length);
  }
  assert.ok(parJour.length >= 3, `étalés sur plusieurs jours : ${parJour.join(', ')}`);
  assert.ok(parJour.every((n) => n <= MAX_PAR_JOUR), `jamais plus de 5 par jour : ${parJour.join(', ')}`);
  assert.equal(parJour[0], MAX_PAR_JOUR, '1er jour : 5');
  assert.equal(parJour.reduce((a, b) => a + b, 0), toutes.length, 'aucun doute perdu, aucun posé deux fois');
});

test('REL4 + QUE5 (relecture C86) : 6 doutes de mise en ligne le matin, puis un rendez-vous du jour à confirmer : posé le jour même', () => {
  const JOUR = '2026-12-19';
  const rdv = () => ({ id: 'rdv', statut: 'ouverte', action: { type: 'creer_rdv', jour: JOUR }, contexte: {}, cree_le: `${JOUR}T10:00:00Z` });
  for (const repondues of [false, true]) {
    // les 6 touchent une relance déjà due (le cas qui, compté en rang 1, prenait toutes les places du jour)
    const toutes = doutes(Array.from({ length: 6 }, (_, i) => ({ id: 'r' + i, texte: 'doute ' + i, source: 'mise-en-ligne' })), true);
    const matin = planDuJour({ ouvertes: toutes, toutes, jour: JOUR });
    noter(toutes, matin);
    assert.equal(matin.file.length, MAX_PAR_JOUR, 'le matin : 5 doutes, le 6e attend demain');
    if (repondues) for (const q of matin.file) { q.statut = 'repondue'; q.reponse = 'Non'; }
    const r = rdv(); toutes.push(r);
    assert.equal(rangFile(r, JOUR), 1);
    const p = planDuJour({ ouvertes: toutes.filter((q) => q.statut === 'ouverte'), toutes, jour: JOUR });
    noter(toutes, p);
    assert.ok(p.file.includes(r), `rendez-vous posé le jour même (5 doutes ${repondues ? 'répondus' : 'ouverts'})`);
    assert.equal(r.contexte.posee_jour, JOUR);
    if (!repondues) assert.equal(p.file.length, MAX_PAR_JOUR, 'il prend la place d’un doute, qui passe à demain');
    else assert.equal(toutes.filter((q) => q.contexte.posee_jour === JOUR).length, MAX_PAR_JOUR + 1, '5 répondus : il devient la 6e');
  }
});

/** Doutes tels que les pose passerAttentes (api/_fermeture.js) ; un sur deux touche une relance déjà due (tous si dus). */
function doutes(qs, dus = false) {
  return qs.map((q, i) => ({ id: 'q' + i, texte: q.texte, statut: 'ouverte', action: { type: 'fermer_relance', relance: q.id },
    contexte: { source: q.source, echeance: i % 2 && !dus ? '2027-01-15' : '2026-12-18' }, cree_le: '2026-12-19T08:00:00Z' }));
}
/** Ce que le guichet écrit après planDuJour (contexte.posee_jour). */
function noter(toutes, p) {
  for (const c of p.changements) { const q = toutes.find((x) => x.id === c.id); q.contexte = { ...q.contexte, posee_jour: c.posee_jour }; }
}
