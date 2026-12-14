// Lot P6 perso (14/12/2026) : forme de l'écran Perso d'après la note de forme v2 (audit-forme-perso/note-v2.md), objectif 9,25.
// Affichage seul, aucun chiffre calculé à l'écran (D72) ; chaque nombre est lu dans d (état de gestion, photo). Écrit avant le
// code (D65). Données inventées, sans montant de Franck. La liste des dépenses perso à justifier n'est PAS touchée (question à Franck).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resultatsPerso } from '../api/_compta_resultats_perso.js';
import { etapesPerso } from '../api/_compta_bilan_perso.js';
const require = createRequire(import.meta.url);
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

const charger = () => {
  for (const f of ['compta-ui.js', 'compta-agenda.js', 'compta-papiers.js', 'compta-accueil.js', 'compta-bilan.js', 'compta-comptable.js']) require(`../public/${f}`);
  return { V: globalThis.ComptaVues, ui: globalThis.ComptaUI };
};
const ENT = { id: 'perso', type: 'foyer' };
const R = (cle, regle) => ({ cle, compte: 'Banque X', date: '2026-01-02', montant: 1, libelle: 'x', statut: 'sans facture', raison: 'r', regle });
const IMP26 = { an: 2026, statut: 'estime', montant: 0, source: 'estimation', aVerifier: [], ps: { statut: 'aVerifier', montant: null } };
const ouvert = (extra = {}) => ({
  total: { ok: 8, manque: 0, a_verifier: 0, a_classer: 3 },
  a_classer: [{ fichier: 'a.pdf' }, { fichier: 'b.pdf' }, { fichier: 'c.pdf' }],
  documents_impot_a_lire: [{ an: 2021, raison: 'chiffres non vérifiés : à relire avec l’empreinte de la pièce' }, { an: 2025, raison: 'chiffres non vérifiés : à relire avec l’empreinte de la pièce' }],
  banque: { etat: 'bloquant', bloquant: true, enRetard: [], sansStatut: [], comptesManquants: [], reglesAValider: [R('a', 'regle|perso|1'), R('b', 'regle|perso|1'), R('c', 'regle|frais|2')] },
  _photo: { type: 'foyer', an: 2026, close: false, agenda: 'ok', rdv: [], calendrier: [], impot: IMP26, anneeCloturee: 2025, anneeEstimee: 2026,
    avisCorrigeAttendu: { an: 2025, detail: 'corrective du 30/11' } },
  ...extra
});
const clos = (extra = {}) => ({
  total: { ok: 14, a_verifier: 1, introuvable: 0, a_classer: 0 },
  banque: {},
  _photo: { type: 'foyer', an: 2025, close: true, agenda: 'ok', rdv: [], calendrier: [], anneeCloturee: 2025, anneeEstimee: 2026,
    impot: { an: 2025, statut: 'lu', montant: 1000, source: 'Avis.pdf', ps: { statut: 'aVerifier', montant: null }, aVerifier: [{ texte: 'Avis corrigé attendu', detail: 'corrective du 30/11' }] } },
  ...extra
});

test('P6-1 (X1) : en-tête sur une ligne, boutons jamais coupés ; perso : « Ajouter un papier » et « Scanner » aussi en année close', () => {
  const css = src('compta.css');
  assert.match(css, /\.ptete \.pact\{[^}]*flex:none/);
  assert.match(css, /\.ptete \.pbtn\{[^}]*white-space:nowrap/);
  assert.match(css, /\.ptete-g\{[^}]*flex-wrap:wrap/); // D130 (P8) : les années passent à la ligne au lieu d'être coupées
  const c = src('compta.js');
  assert.match(c, /class="ptete-g/); // D131 (P9, X1) : classe ptete-an en plus pour le perso
  assert.match(c, /visibility:hidden/, 'autres entités, année close : place des boutons gardée (barre d’années fixe)');
  assert.match(c, /foyerTete/, 'perso : boutons gardés en année close (l’avis corrigé est un papier à ajouter)');
});

test('P6-2 (A14) : « bloquant » remplacé par une action lue (verbe et nombres) ; rien de vague', () => {
  const { V, ui } = charger();
  const h = V.accueil(ENT, ouvert(), ui);
  assert.match(h, /Valider 2 règles « sans facture »/);
  assert.match(h, /3 lignes du relevé/);
  assert.match(h, /data-lien="\/lmnp\?an=2026"/);
  assert.doesNotMatch(h, /Contrôle des relevés/);
  assert.doesNotMatch(h, /bloquant/);
  const d = ouvert(); d.banque = { etat: 'bloquant', bloquant: true };
  assert.doesNotMatch(V.accueil(ENT, d, ui), /Contrôle des relevés|bloquant/, 'cause pas lisible : pas de ligne vague');
});

test('P6-3 (A15, G7) : Agenda 2026 = mêmes tâches que l’Accueil, mêmes mots (une seule source)', () => {
  const { V, ui } = charger();
  const d = ouvert(), a = V.accueil(ENT, d, ui), g = V.agenda(ENT, d, ui);
  for (const t of [/Valider 2 règles « sans facture »/, /Ranger 3 papiers reçus pas reconnus/, /Relire 2 papiers d’impôts/, /Déposer l’avis corrigé des revenus 2025/]) {
    assert.match(a, t, `Accueil : ${t}`); assert.match(g, t, `Agenda : ${t}`);
  }
  assert.match(src('compta-agenda.js'), /tachesFoyer/);
});

test('P6-4 (G1) : avis corrigé attendu de l’année close = action « Déposer » dans l’Agenda de l’année en cours', () => {
  const { V, ui } = charger();
  const g = V.agenda(ENT, ouvert(), ui);
  assert.match(g, /data-tache="avisCorrige"[\s\S]*?data-action="deposer"/);
  const sans = ouvert(); delete sans._photo.avisCorrigeAttendu;
  assert.doesNotMatch(V.agenda(ENT, sans, ui), /avis corrigé/);
});

test('P6-5 (A16, A17) : papiers d’impôts : années et raison lues dans la source ; « Ranger » dit quoi faire', () => {
  const { V, ui } = charger();
  const h = V.accueil(ENT, ouvert(), ui);
  assert.match(h, /revenus 2021 et 2025 · comparer les chiffres au papier/); // D131 (P9, A16, A21) ; D134 : sous-ligne au tutoiement
  assert.doesNotMatch(h, /déclarations et avis pas encore vérifiés/);
  assert.match(h, /dire ce que c’est, un papier à la fois/);
  assert.doesNotMatch(h, /Reçus, pas encore rangés/);
});

test('P6-6 (P12, P13) : Papiers 2025 : « reçu jamais vérifié » en archive grise, plus de tuile orange ni de case à 0', () => {
  const { V, ui } = charger();
  // D131 (P9, P14, P15) : une seule carte, le nombre lu à gauche (« papiers attendus reçus »), plus de tuile
  const h = V.papiers(ENT, clos(), ui), carte = (h.match(/<div class="card pad pap-clos"[\s\S]*?<details/) || [''])[0];
  assert.doesNotMatch(carte, /à vérifier/);
  assert.doesNotMatch(carte, /introuvable/, 'case à 0 retirée');
  assert.match(carte, /14<\/b><div class="t">papiers attendus reçus/);
  assert.match(h, /Archive : 1 papier reçu jamais vérifié/);
});

test('P6-7 (P10, P11) : Papiers 2026 : même ligne de règles que l’Accueil ; aucune tuile encadrée d’office', () => {
  const { V, ui } = charger();
  V._papOuvert = undefined;
  const h = V.papiers(ENT, ouvert(), ui);
  assert.match(h, /Valider 2 règles « sans facture »/);
  assert.doesNotMatch(h, /class="pap-c on"/);
});

test('P6-8 (B12, B3) : « Documents de l’année » : 2025 propre à l’année close ; 2026 avec les années écrites (lues)', () => {
  const { V, ui } = charger();
  const h25 = V.comptable(ENT, { ...clos(), _bilan: { type: 'foyer', an: 2025, definitif: true, etapes: [] } }, ui);
  assert.doesNotMatch(h25, /Déclaration en préparation|Cases à recopier|en préparation/);
  assert.match(h25, /Déclaration et avis 2025/);
  assert.match(h25, /Mode d’emploi sans l’appli/);
  const h26 = V.comptable(ENT, { ...ouvert(), _bilan: { type: 'foyer', an: 2026, etapes: [] } }, ui);
  assert.match(h26, /Déclaration 2026 en préparation/);
  assert.match(h26, /Déclaration et avis 2025/);
});

test('P6-9 (B6, B10, B2) : boutons des étapes ; année close sans « Déposer l’avis corrigé », « attendu » gardé', () => {
  const { V, ui } = charger();
  const et = (id, etat) => ({ id, titre: id, etat, detail: id === 'rectification' ? 'Avis corrigé attendu (corrective du 30/11).' : 'x', source: 's' });
  const b25 = { type: 'foyer', an: 2025, definitif: true, etapes: [et('papiers', 'fait'), et('revenus', 'fait'), et('cases', 'fait'), et('controle', 'fait'), et('depot', 'fait'), et('avis', 'fait'), et('rectification', 'attendu')] };
  const h = V.comptable(ENT, { ...clos(), _bilan: b25 }, ui);
  assert.doesNotMatch(h, /Déposer l’avis corrigé/);
  assert.match(h, /Avis corrigé attendu/);
  for (const t of ['Voir les papiers', 'Voir les cases', 'Voir la déclaration', 'Voir l’avis']) assert.match(h, new RegExp(t), t);
  const b26 = { type: 'foyer', an: 2026, etapes: [et('papiers', 'en cours'), et('revenus', 'plus tard'), et('cases', 'plus tard'), et('controle', 'plus tard'), et('depot', 'plus tard'), et('avis', 'plus tard'), et('rectification', 'plus tard')] };
  const h2 = V.comptable(ENT, { ...ouvert(), _bilan: b26 }, ui);
  // D131 (P9, B2) : « plus tard » = bouton grisé, non cliquable, seulement vers une page qui existe (D130 : rien à faire avant son heure)
  for (const t of ['Voir les cases', 'Voir le contrôle', 'Ouvrir impots.gouv', 'Voir l’avis']) assert.match(h2, new RegExp(`disabled[^>]*>${t}<`), `${t} : grisé tant que « plus tard »`);
  assert.doesNotMatch(h2, /data-lien="\/perso"[^>]*>Voir les cases/, 'pas cliquable avant son heure');
});

test('P6-10 (B11) : étape « revenus » : cases dites avec leur libellé officiel, pas en sigles seuls', () => {
  const cfg = { annee2025: { avis: { impot: 1 }, cases2042: { source: '2026-06-03 - Declaration revenus 2025.pdf', cases: { '1GB': 10, '4BA': 5 } } } };
  const et = etapesPerso({ an: 2025, cfg, e: {}, auj: '2026-12-14' });
  const rev = et.find((x) => x.id === 'revenus');
  assert.match(rev.detail, /Revenus des associés et gérants article 62 du CGI \(1GB\)/);
  assert.match(rev.detail, /Revenus fonciers imposables \(4BA\)/);
});

test('P6-11 (R2, R3, R8) : Résultats 2026 : libellés courts, règles dans « Comment c’est calculé », « provisoire » à côté du titre, points à vérifier une fois', () => {
  const etat = { annee: 2026, anEstime: { per: 100, connus: [{ libelle: 'Allocation X (travailleur indépendant), versée le 23/03/2026', montant: 50 }, { libelle: 'Loyers Y (estimation : comme 2025)', montant: 30 }], sansSalaire: { revenuGerant: 1000, revenuImposable: 880, deduction: 100 } } };
  const imp = { ...IMP26, aVerifier: [{ texte: 'Point A', detail: 'a' }] };
  const r = resultatsPerso({ an: 2026, perso: {}, etat, impot: imp });
  assert.deepEqual(r.lignes.map((x) => x.libelle), ['Revenus de gérant', 'Plan retraite payé par la société', 'Allocation X', 'Loyers Y', 'Déduction de 10 %']);
  assert.match(r.lignes[2].precision, /versée le 23\/03\/2026/);
  assert.ok(r.regles.some((x) => /estimation : comme 2025/.test(x)));
  const { V, ui } = charger();
  const h = V.bilan(ENT, { ...ouvert(), _photo: { ...ouvert()._photo, impot: imp, resultats: r } }, ui);
  assert.match(h, /Mes revenus 2026<\/span><small[^>]*>estimation de l’année en cours[\s\S]*?provisoire/);
  assert.match(h, /Comment c’est calculé[\s\S]*estimation : comme 2025/);
  assert.equal((h.match(/Point A/g) || []).length, 1, 'un seul endroit');
});

test('P6-12 : versions montées dans compta.html (?v=)', () => {
  const h = src('compta.html');
  for (const [f, v] of [['compta\\.css', 29], ['compta-accueil\\.js', 33], ['compta-papiers\\.js', 31], ['compta-agenda\\.js', 30], ['compta-bilan\\.js', 31], ['compta-comptable\\.js', 35], ['compta\\.js', 24]]) {
    const m = h.match(new RegExp(`/${f}\\?v=(\\d+)`));
    assert.ok(m && Number(m[1]) >= v, f);
  }
});
