// Lot P12 perso (14/12/2026, D134) : d'après la note v6 indépendante (audit-forme-perso/note-v6-independante.md).
// C1 robot de l'appli en retard = gris, hors du rouge ; C4 un papier des revenus N n'est rangé que dans l'année N (règle « rattache ») ;
// G8 Agenda sur 2 lignes ; « Relire N papiers d'impôts » court. Données inventées, sans montant de Franck (T13).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fraicheur } from '../api/_compta_fraicheur.js';
import { moisRattache, periodeDuDocument, dateDuNom } from '../api/_lmnp_dates.js';
import { casesGestion, SOCIETES } from '../api/_gestion.js';
const require = createRequire(import.meta.url);
const charger = () => {
  for (const f of ['compta-ui.js', 'compta-agenda.js', 'compta-papiers.js', 'compta-accueil.js', 'compta-bilan.js', 'compta-comptable.js', 'compta.js']) require(`../public/${f}`);
  return { V: globalThis.ComptaVues, ui: globalThis.ComptaUI, aJour: globalThis.ComptaAJour };
};
const ENT = { id: 'perso', type: 'foyer' };
const ouvert = (extra = {}) => ({ total: { ok: 0, manque: 0, a_verifier: 0, a_classer: 0 }, recus: [], banque: {}, _photo: { type: 'foyer', an: 2026, close: false, rdv: [], calendrier: [] }, ...extra });

test('P12-1 (C1) : fraîcheur : les lignes de robot sont marquées robot et comptées à part (retards inchangé)', () => {
  const maintenant = Date.parse('2026-12-14T12:00:00Z');
  const ok = [{ status: 'completed', conclusion: 'success', created_at: '2026-12-14T03:00:00Z', event: 'schedule' }];
  const ko = [{ status: 'completed', conclusion: 'failure', created_at: '2026-12-14T03:00:00Z', event: 'schedule' }];
  const regles = { robots: [{ workflow: 'a.yml', nom: 'Robot A', groupe: 'Calculs', maxHeures: 30 }, { workflow: 'b.yml', nom: 'Robot B', groupe: 'Calculs', maxHeures: 30 }] };
  const f = fraicheur({ pointage: { maj: '2026-12-13T19:00:00Z', releves: [{ compte: 'C1', au: '2026-12-01' }] }, runs: { 'a.yml': ok, 'b.yml': ko }, regles, maintenant });
  assert.equal(f.retards, 1);
  assert.equal(f.robots, 1);
  const lb = f.groupes.flatMap((g) => g.lignes).find((l) => l.nom === 'Robot B');
  assert.equal(lb.robot, true);
  assert.equal(lb.retard, true);
  assert.equal(f.groupes.flatMap((g) => g.lignes).find((l) => l.nom === 'C1').robot, undefined, 'un relevé n’est pas un robot');
});

test('P12-2 (C1) : pastille : robot en retard en gris et nommé, pas de rouge ; retard de l’utilisateur toujours rouge', () => {
  const { ui, aJour } = charger();
  const rob = { aJourAu: '2026-12-13T19:51:00Z', retards: 1, robots: 1, groupes: [{ titre: 'Calculs', lignes: [{ nom: 'Contrôles de nuit', retard: true, robot: true }] }] };
  const h = aJour(rob, false, ui);
  assert.doesNotMatch(h, /aj-r/, 'pas de rouge pour un robot');
  assert.doesNotMatch(h, /<b>/);
  assert.match(h, /class="aj-p aj-pg"/);
  assert.match(h, /<span class="aj-gr">Contrôles de nuit : robot en retard<\/span>/);
  const mix = { ...rob, retards: 2, groupes: [{ titre: 'R', lignes: [{ nom: 'Compte A', retard: true }, { nom: 'Contrôles de nuit', retard: true, robot: true }] }] };
  const h2 = aJour(mix, false, ui);
  assert.match(h2, /class="aj-p aj-r"/);
  assert.match(h2, /<b>1 retard : Compte A<\/b> · <span class="aj-gr">Contrôles de nuit : robot en retard<\/span>/);
  const pan = aJour(rob, true, ui);
  assert.match(pan, /class="aj-l aj-lg"/, 'panneau : ligne grise');
  assert.match(pan, /Gris = robot de l'appli en retard : son dernier passage est à regarder/);
  assert.doesNotMatch(aJour(rob, false, ui, true), /aj-gr|aj-pg"/, 'année close : inchangé (D131)');
});

test('P12-3 (C4) : règle de rangement : reçu au plus tard fin du mois « rattache » = revenus de l’année d’avant', () => {
  assert.equal(moisRattache({ apres: 3 }), 3);
  assert.equal(moisRattache({ apres: 3, rattache: 6 }), 6);
  assert.equal(moisRattache({}), 6);
  const doc = { freq: 'an', apres: 3, rattache: 6 };
  const nom = '2026-04-26 - Attestation - X.pdf';
  assert.equal(periodeDuDocument(nom, dateDuNom(nom), doc, 'nom').annee, 2025);
  assert.equal(periodeDuDocument(nom, dateDuNom(nom), { freq: 'an', apres: 3 }, 'nom').annee, 2026, 'sans rattache : règle d’avant');
});

test('P12-4 (C4) : perso : une attestation des revenus 2025 reçue en 2026 avant la déclaration n’est rangée que dans 2025', () => {
  const dg = (g, d) => SOCIETES.perso.groupes.find((x) => x.id === g).docs.find((x) => x.id === d);
  const F = (nom) => ({ nom, dossier: 'Revenus 2025', lien: 'x' });
  const cas = [
    ['justificatifs', 'francetravail', '2026-04-26 - Impot-francetravail - Test.pdf'],
    ['justificatifs', 'ifu', '2026-05-04 - IFU - Banque - Test.pdf'],
  ];
  for (const [g, d, nom] of cas) {
    const doc = dg(g, d);
    const a25 = casesGestion(doc, [F(nom)], 2025, '2026-12-14'), a26 = casesGestion(doc, [F(nom)], 2026, '2026-12-14');
    assert.equal(a25[0].etat, 'ok', `${d} : rangé en 2025`);
    assert.notEqual(a26[0].etat, 'ok', `${d} : pas compté une 2e fois en 2026`);
  }
  // relecture D134 : un avis de paiement mensuel France Travail n'est pas l'attestation fiscale (ni en 2025, ni ailleurs)
  const ft = dg('justificatifs', 'francetravail');
  const avis = '2026-05-15 - France Travail avis de paiement.pdf';
  assert.equal(ft.mots.test(avis), false, 'avis de paiement : pas l’attestation');
  assert.notEqual(casesGestion(ft, [F(avis)], 2025, '2026-12-14')[0].etat, 'ok', 'avis de paiement : pas rangé en 2025');
  const att = '2026-03-10 - Attestation fiscale France Travail.pdf';
  assert.equal(casesGestion(ft, [F(att)], 2025, '2026-12-14')[0].etat, 'ok', 'vraie attestation : revenus N-1');
});

test('P12-5 (G8) : Agenda : sous-ligne, étiquette et bouton sur la même 2e ligne', () => {
  const { V, ui } = charger();
  const quiFait = { libelles: { toi: 'toi', avecToi: 'avec toi', appli: 'l’appli', aVerifier: 'à voir' }, taches: {} };
  const d = ouvert({ documents_impot_a_lire: [{ an: 2022, raison: 'jamais lu' }], _photo: { type: 'foyer', an: 2026, close: false, rdv: [], calendrier: [], quiFait } });
  const h = V.agenda(ENT, d, ui);
  const it = (h.match(/<div class="ag2-it[^"]*" data-tache="impots"[\s\S]*?<\/div><\/div><\/div>/) || [''])[0];
  assert.match(it, /<div class="ag2-r1">[\s\S]*?<\/div><div class="ag2-r3"><div class="ag2-r2">revenus 2022 · jamais lus<\/div><span class="ag2-qui/);
});

test('P12-6 : « Relire N papiers » : années qui se suivent regroupées, tutoiement (pas de libellé de l’avis recopié)', () => {
  const { V, ui } = charger();
  const IL = [2021, 2022, 2023, 2024].map((an) => ({ an, raison: 'chiffres non vérifiés' })).concat([{ an: 2025, raison: 'chiffres non vérifiés (reste : Montant de votre avance)' }]);
  const t = V.impotsTache(IL, ui);
  assert.equal(t.sous, 'revenus 2021 à 2025 · comparer les chiffres au papier');
  assert.doesNotMatch(t.sous, /votre/);
  const acc = V.accueil(ENT, ouvert({ documents_impot_a_lire: IL }), ui);
  assert.match(acc, /title="Chiffres à relire : 2025 : montant de votre avance"/, 'détail au survol, lu dans la raison');
});

test('P12-7 : papiers reçus : même forme de sous-ligne pour toutes les lignes', () => {
  const { V, ui } = charger();
  const d = ouvert({ total: { ok: 2, manque: 0, a_verifier: 0, a_classer: 0 }, recus: [{ document: 'Avis', fichiers: ['2026-06-03 - Avis revenus 2025.pdf'] }, { document: 'Taxe', fichiers: ['Taxe.pdf'] }] });
  const h = V.papiers(ENT, d, ui);
  assert.match(h, /date non lue dans le nom/);
  // relecture D134 : la raison précise quand rien n'est dit, jamais une date déduite
  const P = V.pourquoiRien;
  assert.equal(P(['a.pdf', 'b.pdf'], 1), '2 fichiers pour 1 papier');
  assert.equal(P(['a.pdf'], 2), '1 fichier pour 2 papiers');
  assert.equal(P([], 1), 'nom du fichier non transmis');
  assert.equal(P(['2026-01-02 - A.pdf', '2026-03-04 - A.pdf'], 2), 'dates différentes selon les fichiers');
  assert.equal(P(['Taxe.pdf'], 1), 'date non lue dans le nom');
  const d2 = ouvert({ total: { ok: 2, manque: 0, a_verifier: 0, a_classer: 0 }, recus: [{ document: 'Avis', fichiers: ['2026-06-03 - Avis revenus 2025.pdf'] }, { document: 'Taxe', fichiers: ['2026-01-01 - T.pdf', '2026-02-01 - T.pdf'] }] });
  assert.match(V.papiers(ENT, d2, ui), /Taxe<\/div><div class="s">2 fichiers pour 1 papier<\/div>/);
});
