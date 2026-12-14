// D115 (lot F5, 14/12/2026) : forme du module société (note indépendante v1, audit-forme-fci) : pur affichage, aucun calcul changé.
// Bilan comptable : « plus tard » grisé, un seul « Sources », année close dite une fois ; Résultats : comptes en mots.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { etapesBilanSociete } from '../api/_compta_bilan_societe.js';
import { chiffresSociete } from '../api/_config.js';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
const ui = globalThis.ComptaUI;
require('../public/compta-bilan.js');
require('../public/compta-comptable.js');
const V = globalThis.ComptaVues;
const FCI = chiffresSociete('fci');
const AUJ = '2026-12-14';
const ENCOURS = Number(AUJ.slice(0, 4)), CLOSE = ENCOURS - 1;

test('D115 (B2, B4) : année en cours : étapes 6 à 8 « plus tard », boutons grisés ; un bouton par étape', () => {
  const etapes = etapesBilanSociete({ an: ENCOURS, auj: AUJ, cfg: FCI, decl: null, papiers: null });
  const h = V.comptable.parcoursSociete({ an: ENCOURS, etapes, documents: { cabinet: [] } }, ui, ENCOURS, { id: 'fci' });
  assert.equal((h.match(/>plus tard</g) || []).length, 3);
  assert.match(h, /<button type="button" class="pill bc-bt" disabled style="[^"]*dashed[^"]*">Voir la liasse<\/button>/, 'D116 (B-2) : grisé mais lisible');
  assert.match(h, /Ajouter les déclarations de TVA envoyées/); assert.match(h, new RegExp(`Voir le bilan ${CLOSE}`)); assert.match(h, /Voir dans l’Agenda/);
  assert.equal((h.match(/<summary>Sources<\/summary>/g) || []).length, 1, 'un seul « Sources »');
  assert.ok(h.lastIndexOf('Documents de l’année') < h.indexOf('<summary>Sources</summary>'), 'Sources en bas de page');
  assert.doesNotMatch(h, /Pièces du cabinet : après la clôture de l’année\.<\/div>/, 'B7 : plus de carte vide');
});

test('D115 (B10, B11, B14) : année close : une ligne grise, points à vérifier comptés, un seul « Sources », pas de « probable »', () => {
  const etapes = etapesBilanSociete({ an: CLOSE, auj: AUJ, cfg: FCI });
  const resume = { an: CLOSE, resultat: -100, source: 'décision', date: `${ENCOURS}-06-04`, controleGrandLivre: true, liasse: null };
  const cabinet = [{ id: 'liasse', titre: 'Liasse', sous: 'x.pdf · du cabinet', lien: null, source: 'dossier/x.pdf' }];
  const h = V.comptable.parcoursSociete({ an: CLOSE, definitif: true, etapes, resume, documents: { cabinet } }, ui, CLOSE, { id: 'fci' });
  assert.doesNotMatch(h, /probable/);
  assert.match(h, /décision signée le 04\/06\//); assert.match(h, /\d+ points? à vérifier<\/b> dans le parcours/);
  assert.doesNotMatch(h, /<span class="tagg">Année \d{4} close<\/span>/, 'B11 : « close » une fois (en-tête de page)');
  assert.equal((h.match(/<summary>Sources<\/summary>/g) || []).length, 1);
  assert.match(h, /title="x\.pdf"/); assert.match(h, /data-action="pieces">Retrouver le fichier</, 'B13 puis D116 (B-7) : une action sur chaque pièce');
});

test('D115 (R1) : comptes bancaires en mots (réglages), numéro en petit', () => {
  const h = V.bilan({ id: 'fci', type: 'societeIS' }, { _photo: { type: 'societeIS', an: ENCOURS, tresorerie: { an: ENCOURS, dernierMoisClos: 11, total: { entrees: 1, sorties: 1, reste: 0, complet: false, familles: [] }, mois: [], comptes: [{ compte: '512001', nom: 'CREDIT', titre: 'Banque · compte courant', lu: true, entrees: 1, sorties: 1, reste: 0, solde: 0, jusquau: `${ENCOURS}-11-30`, releves: 1, complet: true }], alertes: [], sources: [] }, resultat: null } }, ui);
  assert.match(h, /Banque · compte courant<\/span>/);
  assert.doesNotMatch(h, /n° 512001/, 'D117 (R-4) : numéro comptable retiré quand le compte a un nom');
  assert.match(h, /Comptes bancaires/);
});
