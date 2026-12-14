// Lot P11 perso (14/12/2026, D133) : forme d'après la note v5 indépendante (audit-forme-perso/note-v5-independante.md).
// Chaque texte est lu dans d (état, photo, fraîcheur) ; rien n'est deviné. Données inventées, sans montant de Franck (T13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { nommer, resultatsPerso } from '../api/_compta_resultats_perso.js';
import { etapesPerso } from '../api/_compta_bilan_perso.js';
const require = createRequire(import.meta.url);
const charger = () => {
  for (const f of ['compta-ui.js', 'compta-agenda.js', 'compta-papiers.js', 'compta-accueil.js', 'compta-bilan.js', 'compta-comptable.js', 'compta.js']) require(`../public/${f}`);
  return { V: globalThis.ComptaVues, ui: globalThis.ComptaUI, page: globalThis.ComptaPage, aJour: globalThis.ComptaAJour };
};
const ENT = { id: 'perso', type: 'foyer' };
const ouvert = (extra = {}) => ({ total: { ok: 0, manque: 0, a_verifier: 0, a_classer: 0 }, recus: [], banque: {}, _photo: { type: 'foyer', an: 2026, close: false, rdv: [], calendrier: [] }, ...extra });

test('P11-1 (C1) : « 1 retard » nomme la source en retard lue dans la fraîcheur ; plusieurs retards : noms au survol', () => {
  const { ui, aJour } = charger();
  const f = { aJourAu: '2026-12-13T19:51:00Z', retards: 1, groupes: [{ titre: 'Relevés bancaires', lignes: [{ nom: 'Compte A', retard: true }, { nom: 'Compte B', retard: false }] }] };
  assert.match(aJour(f, false, ui), /<b>1 retard : Compte A<\/b>/);
  const f2 = { ...f, retards: 2, groupes: [{ titre: 'R', lignes: [{ nom: 'A', retard: true }, { nom: 'B', retard: true }] }] };
  const h = aJour(f2, false, ui);
  assert.match(h, /<b>2 retards<\/b>/);
  assert.match(h, /title="[^"]*: A, B"/);
  assert.doesNotMatch(aJour({ ...f, retards: 1, groupes: [] }, false, ui), /1 retard :/, 'nom absent de la source : rien inventé');
});

test('P11-2 (C2, C3) : « Relire N papiers d’impôts » : un seul texte, le même à l’Accueil, l’Agenda et Papiers ; le reste de l’année close nommé', () => {
  const { V, ui } = charger();
  const IL = [{ an: 2022, raison: 'jamais lu' }, { an: 2025, raison: 'chiffres non vérifiés : à relire avec l’empreinte de la pièce (reste : Acomptes, Montant de votre avance)' }];
  const t = V.impotsTache(IL, ui);
  assert.equal(t.titre, 'Relire 2 papiers d’impôts');
  assert.equal(t.sous, '2022 jamais lu · 2025 à comparer au papier', 'raisons mêlées : chaque raison avec ses années (D134 : sous-ligne courte)');
  assert.equal(t.detail, '2025 : acomptes, montant de votre avance', 'D134 : chiffres encore à relire dans detail (survol), plus dans la sous-ligne');
  const t2 = V.impotsTache([{ an: 2025, raison: 'chiffres non vérifiés (reste : CSG déductible, Montant (net))' }], ui);
  assert.equal(t2.sous, 'revenus 2025 · comparer les chiffres au papier');
  assert.equal(t2.detail, '2025 : CSG déductible, montant (net)', 'sigle gardé ; reste lu jusqu’à la dernière parenthèse');
  assert.equal(V.impotsTache([{ an: 2021, raison: 'jamais lu' }], ui).sous, 'revenus 2021 · jamais lus');
  assert.equal(V.impotsTache([], ui), null);
  const d = ouvert({ documents_impot_a_lire: IL });
  const acc = V.tachesFoyer(ENT, d, ui).find((x) => x.cle === 'impots');
  assert.equal(acc.sous, t.sous, 'Accueil et Agenda : même source (tachesFoyer)');
  assert.ok(V.papiers(ENT, d, ui).includes(t.sous), 'Papiers 2026 : même ligne');
});

test('P11-3 (C2) : Bilan de l’année close : « Avis d’impôt lu · impôt recalculé sans écart », jamais « vérifié »', () => {
  const cfg = { annee2025: { avis: { impot: 100 }, revenuImposable: 1000, sources: ['x/2026 - Avis impot.pdf'], cases2042: { source: 'x/2026-06-03 - declaration.pdf', cases: { '1GB': 1000 } } } };
  const e = { anneeCloturee: 2025, anClos: { controleOk: true, rejoue: { ecarts: [] } }, avantDepot: [] };
  const av = etapesPerso({ an: 2025, cfg, e, auj: '2026-12-14' }).find((x) => x.id === 'avis');
  assert.equal(av.titre, 'Avis d’impôt lu');
  assert.match(av.detail, /impôt recalculé sans écart/);
});

test('P11-4 (P21) : papiers reçus : « revenus AAAA » et date lus dans le nom du fichier, seulement s’ils sont sûrs', () => {
  const { V } = charger();
  assert.equal(V.quelPapier(['2026-05-20 - Declaration revenus 2025.pdf'], 1), 'revenus 2025 · fichier du 20/05/2026');
  assert.equal(V.quelPapier(['Avis.pdf'], 1), '');
  assert.equal(V.quelPapier(['revenus 2024.pdf', 'revenus 2025.pdf'], 2), '', 'deux années différentes : rien');
  assert.equal(V.quelPapier([], 1), '');
});

test('P11-5 (R11, R12) : mêmes noms de lignes les deux années ; nom simple des réglages en titre, le reste en précision', () => {
  const P = { nomsCases2042: { '1GB': 'Revenus de gérant', '4BA': 'Loyers du bien' } };
  assert.deepEqual(nommer(P, 'Loyers du bien lot A'), { libelle: 'Loyers du bien', precision: 'lot A' });
  assert.deepEqual(nommer(P, 'Loyers du bien (revenus fonciers nets)'), { libelle: 'Loyers du bien', precision: 'revenus fonciers nets' });
  assert.deepEqual(nommer(P, 'Revenus de gérant (case 1GB)'), { libelle: 'Revenus de gérant', precision: 'case 1GB' });
  assert.deepEqual(nommer({}, 'CSG déductible'), { libelle: 'CSG déductible' });
  const R = resultatsPerso({ an: 2025, perso: { ...P, annee2025: { revenus: [{ libelle: 'Revenus de gérant (case 1GB)', montant: 10 }], revenuImposable: 10 } }, etat: {}, impot: null });
  assert.deepEqual(R.lignes[0], { libelle: 'Revenus de gérant', precision: 'case 1GB', montant: 10 });
});

test('P11-6 (G8) : tâche de l’Agenda : étiquette « qui » et bouton sur une même ligne (rendu réel)', () => {
  const { V, ui } = charger();
  const quiFait = { libelles: { toi: 'toi', avecToi: 'avec toi', appli: 'l’appli', aVerifier: 'à voir' }, taches: {} };
  const d = ouvert({ documents_impot_a_lire: [{ an: 2022, raison: 'jamais lu' }], _photo: { type: 'foyer', an: 2026, close: false, rdv: [], calendrier: [], quiFait } });
  const h = V.agenda(ENT, d, ui);
  const it = (h.match(/<div class="ag2-it[^"]*" data-tache="impots"[\s\S]*?<\/details><\/div><\/div>/) || [''])[0];
  assert.match(it, /<div class="ag2-r3">(?:<div class="ag2-r2">[^<]*<\/div>)?<span class="ag2-qui[^"]*" data-qui>[^<]+<\/span><div class="ag2-acts"><span class="pill" data-action="pieces">/);
});

test('P11-7 : carte d’impôt lu : dépliant « Sources » ; prélèvements sociaux non recopiés : pas de ligne (D127)', () => {
  const { V, ui } = charger();
  const h = V.carteImpot(ui, { impot: { statut: 'lu', an: 2025, montant: 100, source: 'avis', aVerifier: [], ps: {} } });
  assert.match(h, /<summary>Sources<\/summary>/);
  assert.doesNotMatch(h, /Comment c’est calculé/);
  assert.doesNotMatch(h, /Prélèvements sociaux/, 'année close sans montant recopié : ligne retirée (D127)');
  assert.doesNotMatch(h, /à vérifier/);
});
