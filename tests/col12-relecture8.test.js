// 07/12 (COL12, 8e passe) : ce que Franck voit quand un historique de plateforme n'est pas lu ou est écarté. Un test par cas.
// - historique non lu : la ligne dit « télécharge l'export CSV de la plateforme » et OÙ (Airbnb, Booking, Abritel, Cleerz) ;
// - fichier écarté parce qu'un CSV lu couvre le même historique : « CSV lu, PDF ignoré » dit dans etat_lmnp et à l'écran ;
// - consigne générale : télécharger l'export CSV, plus « CSV ou PDF ».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { jugerEntreesLMNP, CONSIGNE_HISTORIQUES_LMNP, ouCSV } from '../api/_lmnp_entrees.js';

const H = 'Historique des versements, édité le 31/12/2026\n';
const e = (date, montant, libelle) => ({ compte: 'BRED', date, montant, libelle, sens: 'credit' });
const chemin = (pf, ext) => `LMNP26/Saint-Maurice/2026 - ${pf} - Historique des versements - Saint-Maurice.${ext}`;
const juger = (historiques, entrees = []) => jugerEntreesLMNP({ entrees, recettes: [], versements: Object.keys(historiques), historiques, auj: '2026-12-01' });
const ecran = (r) => {
  const window = /** @type {any} */ ({});
  new Function('window', fs.readFileSync(new URL('../public/lmnp-pieces-attendues.js', import.meta.url), 'utf8'))(window);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return window.LMNPPiecesAttendues(r, { esc });
};
const PDF_SANS_TOTAL = H + 'Versement du 15/03/2026 300,00 €';

test('relecture 8 : PDF Booking non lu : la ligne dit de télécharger l’export CSV et où (Extranet > Comptabilité > relevés de versement)', () => {
  const r = juger({ [chemin('Booking', 'pdf')]: PDF_SANS_TOTAL });
  assert.match(r.historiquesNonLus[0], /non lu \(aucun total annoncé.*\) : télécharge l'export CSV de la plateforme \(Booking : Extranet > Comptabilité > relevés de versement > Télécharger en CSV/);
});
test('relecture 8 : PDF Airbnb non lu : où trouver l’export CSV Airbnb (Revenus > Historique des transactions > Exporter en CSV)', () => {
  const r = juger({ [chemin('Airbnb', 'pdf')]: PDF_SANS_TOTAL });
  assert.match(r.historiquesNonLus[0], /télécharge l'export CSV de la plateforme \(Airbnb : Revenus > Historique des transactions > Versements effectués > Exporter en CSV/);
});
test('relecture 8 : PDF Abritel non lu : où trouver l’export Abritel (Paiements > Relevés et rapports > Versements)', () => {
  const r = juger({ [chemin('Abritel', 'pdf')]: PDF_SANS_TOTAL });
  assert.match(r.historiquesNonLus[0], /\(Abritel : Espace Propriétaire > Paiements > Relevés et rapports > onglet Versements/);
});
test('relecture 8 : plateforme sans chemin connu : consigne générale d’export CSV ou tableur', () => {
  assert.match(ouCSV('Vrbo'), /télécharge l'export CSV de la plateforme \(Vrbo : export CSV ou tableur des versements de l'année\)/);
});
test('relecture 8 : historique non lu à l’écran : la consigne d’export CSV est affichée', () => {
  const html = ecran(juger({ [chemin('Booking', 'pdf')]: PDF_SANS_TOTAL }));
  assert.match(html, /Historiques de plateforme non lus \(1\)/);
  assert.match(html, /télécharge l'export CSV de la plateforme \(Booking : Extranet &gt; Comptabilité &gt; relevés de versement/);
});
test('relecture 8 : CSV lu + PDF illisible du même historique : PDF dit « ignoré : CSV lu » (et sa raison), pas non lu', () => {
  const P = chemin('Booking', 'pdf'), C = chemin('Booking', 'csv');
  const r = juger({ [P]: PDF_SANS_TOTAL, [C]: 'Date;Type;Versé\n15/03/2026;Versement;300,00\n' }, [e('2026-03-16', 300, 'VIR BOOKING.COM BV')]);
  assert.deepEqual(r.historiquesNonLus, []);
  assert.equal(r.historiquesIgnores.length, 1);
  assert.match(r.historiquesIgnores[0], /Saint-Maurice\.pdf : ignoré : CSV lu pour le même historique \(.*Saint-Maurice\.csv\) ; il était non lu \(aucun total annoncé/);
  assert.equal(r.lignes[0].statut, 'classée');
});
test('relecture 8 : CSV lu + PDF lu du même historique : PDF dit « ignoré : CSV lu », compté une seule fois', () => {
  const P = chemin('Booking', 'pdf'), C = chemin('Booking', 'csv');
  const r = juger({ [P]: PDF_SANS_TOTAL + '\nTotal : 300,00 €', [C]: 'Date;Type;Versé\n15/03/2026;Versement;300,00\n' });
  assert.match(r.historiquesIgnores[0], /\.pdf : ignoré : CSV lu pour le même historique/);
  assert.doesNotMatch(r.historiquesIgnores[0], /il était non lu/);
  assert.equal(r.historiques.length, 1);
});
test('relecture 8 : fichier écarté affiché à l’écran (« CSV lu, PDF ignoré »), texte échappé', () => {
  const html = ecran({ piecesAttendues: [], ecarts: [], historiquesNonLus: [], historiquesIgnores: ['<b>x</b>.pdf : ignoré : CSV lu pour le même historique (x.csv)'] });
  assert.match(html, /Historiques de plateforme écartés \(1\)/);
  assert.match(html, /CSV lu, PDF ignoré/);
  assert.match(html, /&lt;b&gt;x&lt;\/b&gt;\.pdf : ignoré : CSV lu/);
  assert.doesNotMatch(html, /<b>x/);
});
test('relecture 8 : aucun fichier écarté : liste vide, rien d’affiché', () => {
  const r = juger({ [chemin('Booking', 'csv')]: 'Date;Type;Versé\n15/03/2026;Versement;300,00\n' });
  assert.deepEqual(r.historiquesIgnores, []);
  assert.doesNotMatch(ecran(r) || '', /écartés/);
});
test('relecture 8 : consigne générale : « télécharge l’export CSV (ou tableur) de la plateforme », avec où pour Airbnb, Booking, Abritel', () => {
  assert.match(CONSIGNE_HISTORIQUES_LMNP, /télécharge l'export CSV \(ou tableur\) de la plateforme/);
  assert.match(CONSIGNE_HISTORIQUES_LMNP, /Airbnb : Revenus > Historique des transactions > Exporter en CSV ; Booking : Extranet > Comptabilité > relevés de versement ; Abritel : Paiements > Relevés et rapports > Versements/);
  assert.match(CONSIGNE_HISTORIQUES_LMNP, /historiquesIgnores.*rien à faire/);
  assert.doesNotMatch(CONSIGNE_HISTORIQUES_LMNP, /CSV ou PDF/);
});
