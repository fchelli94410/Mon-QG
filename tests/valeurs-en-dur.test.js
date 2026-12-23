// T13 (07/12/2026, demande de Franck : « l'appli doit marcher pour 2027 et pour une autre personne ») : aucune valeur de
// l'utilisateur écrite dans le code. Les cas déjà là sont listés « à corriger » (tests/valeurs-en-dur.connues.json, points
// 2 à 5) sans bloquer ; tout NOUVEAU cas fait échouer ce test, avec le fichier et la ligne.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { releve, comptes, lireConnus, ecarts, total, motsDesReglages, MOTS_FIXES } from './_valeurs_en_dur.mjs';

// Nombre de cas de la liste le 07/12/2026 (1 074 au point 1 ; années corrigées au point 2 ; arborescence OneDrive ajoutée
// au relevé au point 3). La liste ne peut que baisser : la remonter demande de changer ce nombre ici, et la relecture le refuse.
const PLAFOND = 59;

const liste = releve();
const actuel = comptes(liste);
const connus = lireConnus();

test('T13 : aucune nouvelle valeur de l\'utilisateur écrite dans le code (année, bien, société, cabinet, fournisseur, contact, prénom)', (t) => {
  const { nouveaux, corriges } = ecarts(actuel, connus);
  const restants = total(actuel);
  t.diagnostic(`à corriger (points 2 à 5) : ${restants} cas dans ${Object.keys(actuel).length} fichiers`);
  if (corriges.length) t.diagnostic(`${corriges.length} cas corrigés : lance \`node tests/_valeurs_en_dur.mjs --maj\` pour les retirer de la liste`);
  const ou = (x) => liste.filter((y) => y.fichier === x.fichier && `${y.cat}:${y.mot}` === x.cle).map((y) => `${y.fichier}:${y.ligne} « ${y.texte.replace(/\s+/g, ' ').slice(0, 70)} »`);
  assert.equal(nouveaux.length, 0, 'Valeur écrite dans le code au lieu des réglages (config/*.json) :\n' + nouveaux.map((x) => `- ${x.cle} (${x.avant} → ${x.maintenant}) :\n    ${ou(x).join('\n    ')}`).join('\n'));
});

test('T13 : la liste des cas connus ne grandit jamais', () => {
  assert.ok(total(connus.cas) <= PLAFOND, `liste des cas connus : ${total(connus.cas)} > ${PLAFOND}`);
});

test('T13 : le relevé ne lit pas les commentaires, voit textes, expressions, nombres et noms', async () => {
  const { mkdtempSync, writeFileSync, mkdirSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const m = await import('./_valeurs_en_dur.mjs');
  // le relevé lit RACINE/api, public, scripts : on vérifie sur un faux dépôt construit à côté, avec les vrais réglages
  const d = mkdtempSync(path.join(tmpdir(), 'vd-'));
  try {
    for (const x of m.DOSSIERS) mkdirSync(path.join(d, x));
    writeFileSync(path.join(d, 'api', 'a.js'), [
      '// Franck, Saint-Maurice, 2026, Fideliance : commentaire, ignoré',
      '/* FCI 2025 */',
      "export const a = 'Bonjour Franck';",
      'export const b = /saint-maurice/i;',
      'export const c = 2026;',
      'export const annee2025 = 1;',
      "export const e = `liasse ${a} Fideliance`;",
      "export const f = 'formulaire 2033 et 2031';",
      "export const g = 'Europe/Paris';",
      "export const h = 'x@exemple.fr y@orange.fr';"
    ].join('\n'));
    const vu = releve(d).map((x) => `${x.ligne}:${x.cat}:${x.mot}`).sort();
    assert.deepEqual(vu, ['10:contact:y@orange.fr', '3:personne:franck', '4:lieu:maurice', '5:annee:2026', '6:annee:nom:annee2025', '7:cabinet:fideliance'].sort());
  } finally { rmSync(d, { recursive: true, force: true }); }
  assert.ok(liste.every((x) => x.ligne > 0 && x.cat !== 'illisible'), 'fichier illisible par l\'analyseur');
});

test('T13 : les mots cherchés viennent des réglages (une autre personne aura les siens)', () => {
  const r = motsDesReglages();
  assert.ok(r.lieu.size >= 1 && r.societe.size >= 1, 'biens et sociétés lus dans config/');
  assert.ok(MOTS_FIXES.personne.length && MOTS_FIXES.cabinet.length);
});

test('T13 : sociétés tenues, société des abonnements et du gérant lues dans config/gestion.json (court, payeAbonnements, remunereGerant)', async () => {
  const C = await import('../api/_config.js');
  const g = JSON.parse(fs.readFileSync(new URL('../config/gestion.json', import.meta.url), 'utf8'));
  const tenues = Object.values(g.societes).filter((s) => s && s.comptable);
  assert.deepEqual(C.IDS_SOCIETES, tenues.map((s) => s.id));
  assert.deepEqual(C.SOCIETES_TENUES.map((s) => s.court), tenues.map((s) => s.court || s.nom));
  assert.equal(C.SOCIETE_ABONNEMENTS && C.SOCIETE_ABONNEMENTS.id, (tenues.find((s) => s.payeAbonnements) || {}).id);
  assert.equal(C.SOCIETE_GERANT && C.SOCIETE_GERANT.id, (tenues.find((s) => s.remunereGerant) || {}).id);
  for (const s of tenues) { assert.ok(C.RE_DEBUT_SOCIETE.test(`${s.court || s.nom} compte`)); assert.equal(C.societeTenue(s.id).id, s.id); }
  assert.equal(C.societeDuCompte('Compte inconnu'), null);
});

// Point 5 (07/12) : prénom, nom, signature et adresses mail lus dans config/profil.json ; mêmes résultats qu'avant sur SES adresses.
test('T13 point 5 : adresses de l’utilisateur lues dans les réglages, mêmes réponses qu’avant', async () => {
  const C = await import('../api/_config.js');
  const { A_MOI } = await import('../api/_liens.js');
  const { estMoi } = await import('../api/_coeur/regles.js');
  const { MOI_MAIL } = await import('../api/_tri.js');
  const { MOI, PERSO, SOCIETE, alias, motif } = await import('./aide-adresses.js'); // lot 72h : adresses du réglage posé, motifs d'avant écrits autour
  const [nom, domaine] = MOI.split('@'), AUTRE = C.PROFIL.adresses.moi[2], sansCasse = (/** @type {RegExp} */ r) => new RegExp(r.source, 'i');
  const ANCIEN_A_MOI = sansCasse(motif`^(${nom}(\+[^@]*)?@${domaine}|${PERSO}|.*@fci-consulting\.fr|${AUTRE})$`);
  const ANCIEN_MOI_MAIL = sansCasse(motif`${MOI}|@fci-consulting\.fr|^\/o=`);
  const essais = [MOI, alias('ranger'), MOI[0].toUpperCase() + MOI.slice(1).replace('@' + domaine[0], '@' + domaine[0].toUpperCase()), PERSO, SOCIETE,
    AUTRE, `bob@${domaine}`, `a${MOI}.evil.fr`, 'contact@fideliance.fr', '/O=EXCHANGELABS/OU=X', ''];
  for (const [i, a] of essais.entries()) {
    assert.equal(A_MOI.test(a), ANCIEN_A_MOI.test(a), `A_MOI, essai ${i}`);
    assert.equal(MOI_MAIL.test(a), ANCIEN_MOI_MAIL.test(a), `MOI_MAIL, essai ${i}`);
  }
  assert.equal(estMoi(alias('justif')), true);
  assert.equal(estMoi('quelquun@exemple.fr'), false);
  assert.equal(C.PRENOM, JSON.parse(fs.readFileSync(new URL('../config/profil.json', import.meta.url), 'utf8')).prenom);
  for (const f of ['api/_coeur/regles.js', 'api/_liens.js', 'api/_tri.js', 'api/_coeur/relanceBrouillon.js', 'api/_dossiers.js']) {
    assert.doesNotMatch(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''), /fchelli@|chellifranck|fci-consulting|06\.50/, `${f} : adresse ou téléphone écrit dans le code`);
  }
});
