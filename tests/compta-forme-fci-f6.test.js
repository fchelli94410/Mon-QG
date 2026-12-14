// D116 (lot F6, 14/12/2026) : 2e passage de forme du module société (note indépendante v2, audit-forme-fci) : présentation seule,
// aucun calcul changé. Échéance de demain en tête de « À faire maintenant », soldes en noir, « Sources » d'un seul style,
// chiffre clé de l'année close, papiers « reçus à vérifier » et « reçus pas reconnus » nommés pareil partout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../public/compta-ui.js');
require('../public/compta-agenda.js');
require('../public/compta-bilan.js');
require('../public/compta-comptable.js');
const ui = globalThis.ComptaUI;
const V = globalThis.ComptaVues;
const ord = (h) => [...h.matchAll(/data-tache="([^"]+)"/g)].map((m) => m[1]);
const jourParis = (n) => new Date(Date.now() + n * 864e5).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 10);

test('D116 (G-2) : une échéance de demain passe en tête de « À faire maintenant », avant les tâches sans date', () => {
  const an = Number(jourParis(0).slice(0, 4));
  const d = { annee: an, a_verifier: [{ document: 'Relevé' }], a_classer: [{ fichier: 'a.pdf' }], _photo: { calendrier: [{ date: jourParis(1), quoi: 'Payer l’impôt local' }, { date: jourParis(40), quoi: 'Plus tard' }] } };
  const h = V.agenda({ id: 'x' }, d, ui);
  const o = ord(h);
  assert.equal(o[0], 'calendrier', 'la date de demain en premier');
  const g = h.split('data-groupe="sans-date"')[1] || '';
  assert.match(g.split('data-groupe=')[0], /Payer l’impôt local/, 'dans le groupe « À faire maintenant »');
  assert.match(h, /Vérifier 1 papier reçu/); assert.match(h, /Ranger 1 papier reçu pas reconnu/);
});

test('D116 (R-3, R-4, R-5) : soldes en noir sans « + », « Sources » replié comme ailleurs, période sous le titre', () => {
  const an = 2030;
  const h = V.bilan({ id: 'x', type: 'societeIS' }, { _photo: { type: 'societeIS', an, tresorerie: { an, dernierMoisClos: 11, total: { entrees: 1, sorties: 1, reste: 0, complet: false, familles: [] }, mois: [], comptes: [{ compte: '512', titre: 'Banque', lu: true, entrees: 100, sorties: 50, reste: 50, solde: 123456, jusquau: `${an}-11-30`, releves: 1, complet: true }], alertes: [], sources: [] }, resultat: null } }, ui);
  assert.match(h, /<span class="amt" style="color:#1F2937">1\s234,56\s€<\/span>/, 'solde noir, sans « + »');
  assert.match(h, /<details class="cf-det"[^>]*><summary class="s">Sources<\/summary>/);
  assert.match(h, /Comptes bancaires<\/span><small[^>]*><\/small><\/div><div class="s"[^>]*>trésorerie de janvier à fin novembre/);
});

test('D116 (B-8, B-9, B-1) : année close : chiffre clé en tête, étape papiers faite sans bouton, pièces dans « Documents de l’année »', () => {
  const resume = { an: 2029, resultat: -4142175, source: 'décision', date: '2030-06-04', liasse: null };
  const etapes = [{ id: 'papiers', titre: 'Papiers', etat: 'fait', detail: 'lu', source: 's' }];
  const h = V.comptable.parcoursSociete({ an: 2029, definitif: true, etapes, resume, documents: { cabinet: [] } }, ui, 2029, { id: 'x' });
  assert.match(h, /Résultat comptable 2029[\s\S]*class="cf-gros" style="color:#B3442B">−41\s421,75\s€/);
  assert.doesNotMatch(h, /Aller aux papiers/);
  assert.ok(h.indexOf('Retrouver toutes les pièces') < h.lastIndexOf('<summary>Sources</summary>'), 'Sources tout en bas');
});
