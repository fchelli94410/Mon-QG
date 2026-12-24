// Lot booking-relecture-1 (24/12/2026) : une facture Booking qui attend sa relecture garde ses écritures de loyers et de commissions.
// Un test au moins par cas de docs/lancements/LOT-booking-relecture-1.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { LECTEURS_FACTURES, faitsFacture, jeuFacture, versionsMemesMontants } from '../compta/faits/factures.js';
import { VERSION_TAXE_TVA } from '../compta/faits/taxe-tva.js';
import { ecrituresPlateformes } from '../compta/preuves/journal-plateformes.js';
import { ecrituresTvaCommissions } from '../compta/preuves/journal-tva-commissions.js';

const req = createRequire(import.meta.url), AN = 2031, ID = 'booking-saint-maurice', NOM = Object.keys(req('../config/plan-comptable-lmnp.json').recettes)[0];
const CFG = req('../config/taxe-tva.json').taxeSejour.plateformes.booking;
const TVA = { ...req('../config/taxe-tva.json').tva, biens: { b1: { statut: 'a-prouver', source: 's', raison: 'r' } } };
const texte = (/** @type {any} */ o = {}) => { const v = { mois: '06', fin: '30', com: '10,03', total: '12,03', ...o };
  return ['Plateforme Fictive', '                 N° de TVA: NL123456789B01', 'Identifiant de l\'hébergement : 111', 'Date :      03/07/2031', `Période :    01/${v.mois}/2031 - ${v.fin}/${v.mois}/2031`,
    `Réservations                EUR 1 100,00                EUR ${v.com}`, 'Coûts de transaction                      EUR 2,00', ...(v.total ? [`Montant total dû                      EUR ${v.total}`] : []), "* TVA sujette à la directive 2001/115/CE sur l'autoliquidation"].join('\n'); }; // inventé
const SOURCE = { id: ID, proprietes: { 111: 'b1' }, faits: { type: 'facture', lecteur: 'booking', annee: 'periode' } };
const NOUVEAU = LECTEURS_FACTURES.booking.version;
/** jeu tel que le range la version demandée : l'ancienne n'a ni mentions de TVA sur la ligne, ni les clés de la nouvelle */
function jeu(/** @type {string[]} */ textes, version = NOUVEAU) {
  const v = JSON.parse(JSON.stringify(jeuFacture(AN, textes.map((t, i) => { const r = faitsFacture('booking', { id: `F${i}`, nom: `f${i}.pdf`, texte: t, octetsSha: createHash('sha256').update(`${i}${t}`).digest('hex') }); return { doc: r.doc[0], id: `F${i}`, modifie: null, nom: `f${i}.pdf`, faits: r.faits }; }), SOURCE, { fec: null, jeuFec: null }, new Date('2031-12-31T00:00:00Z')).jeu[1]).replaceAll(`:${NOUVEAU}`, `:${version}`));
  if (version !== NOUVEAU) { v.version_code = version; for (const l of v.lignes) delete l.tva; }
  return v;
}
const taxe = (/** @type {string} */ cle) => ({ cle: 't', valeur: { version_code: VERSION_TAXE_TVA, taxe_sejour: [{ plateforme: 'booking', bien: 'b1', statut: 'plateforme' }], a_prouver_706: [], taxe_dans_706: [], cles_jeux: { [ID]: cle } } });
const journal = (/** @type {any} */ valeur, x = {}) => ecrituresPlateformes(/** @type {any} */ ({ an: AN, comptes: { [ID]: '467040' }, biensConnus: [{ id: 'b1', nom: NOM, type: 'bien' }], jeux: { [ID]: valeur && { cle: 'j', valeur } }, nuits: null, faits: {}, classement: [], banque: [], piecesDebits: [], od: [], taxeTva: taxe('j'), pieces: [], ...x }));
const tva = (/** @type {any} */ valeur) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: { [ID]: { cle: 'j', valeur } }, versements: [] }));
const fam = (/** @type {any} */ r) => r.familles.find((/** @type {any} */ x) => x.famille === ID);
/** ce qui ne doit pas bouger : date, comptes, montants, statuts, raisons (pièce et source portent la version du lecteur) */
const fond = (/** @type {any} */ r) => r.od.map((/** @type {any} */ o) => [o.date, o.lignes]);
const DEUX = [texte(), texte({ mois: '07', fin: '31', com: '20,00', total: '22,00' })]; // inventé

test('jeu rangé par l\'ancien lecteur : loyers et commissions écrits comme par le nouveau ; TVA non écrite, dite à relire', () => {
  const v1 = journal(jeu(DEUX, 'booking-v1')), v2 = journal(jeu(DEUX));
  assert.equal(v1.erreur, undefined); assert.equal(v1.od.length, 2); assert.deepEqual(fond(v1), fond(v2)); assert.notEqual(fam(v1).etat, 'refusee'); assert.deepEqual({ ...fam(v1) }, { ...fam(v2) });
  const t = tva(jeu(DEUX, 'booking-v1')); assert.equal(t.od.length, 0); assert.equal(fam(t).etat, 'refusee'); assert.match(fam(t).raisons[0], /à relire/); assert.equal(tva(jeu(DEUX)).od.length, 2);
});

test('relecture : clés des documents changées, une seule écriture par facture, rien de perdu', () => {
  const a = journal(jeu(DEUX, 'booking-v1')).od.map((/** @type {any} */ o) => o.source), b = journal(jeu(DEUX)).od.map((/** @type {any} */ o) => o.source);
  assert.equal(new Set(a).size, 2); assert.deepEqual(a.map((/** @type {string} */ s) => s.replace('booking-v1', NOUVEAU)).sort(), [...b].sort());
});

test('version non déclarée, absente, future, d\'un autre lecteur, ou jeu illisible : famille refusée', () => {
  for (const version of ['booking-v0', 'booking-v3', 'booking-v10', 'booking-v', 'conciergerie-v2', '']) { const r = journal({ ...jeu(DEUX), version_code: version }); assert.equal(r.od.length, 0, version); assert.equal(fam(r).etat, 'refusee'); assert.match(fam(tva({ ...jeu(DEUX), version_code: version })).raisons[0], /autre version/); }
  for (const version_code of [undefined, null, ['booking-v1']]) assert.equal(fam(journal({ ...jeu(DEUX), version_code })).etat, 'refusee');
  assert.equal(fam(journal({ version_code: 'booking-v1' })).etat, 'refusee'); assert.equal(fam(journal(null)).etat, 'absente');
});

test('ancien jeu incomplet : montant total absent, reste à prouver et la famille incomplète', () => {
  const v = jeu([texte(), texte({ mois: '07', fin: '31', total: null })], 'booking-v1'), r = journal(v);
  assert.equal(v.lignes.length, 1); assert.equal(r.od.length, 1); assert.equal(fam(r).etat, 'incomplete');
});

test('versement payé en banque : loyer prouvé avec l\'ancienne lecture ; taxe de séjour calculée sur un autre jeu : la réserve revient', () => {
  const prouve = { versementsBooking: [{ sorte: 'versements-booking', bien: 'b1', doc: 'd', illisible: null, faits: [['f1', { reference: '9001', devise: 'EUR', date: '2031-06-20', montant: 110210, champs: { versement: 'v1', arrivee: '2031-06-10', depart: '2031-06-15', taxe: -210, commission: -1203, frais: 0, net: 108797, ...CFG.attendu } }]] }], // inventé
    classement: [{ id: 'X|1#0', compte: 'X', date: '2031-06-22', montant: 108797, regle: CFG.reglesBanque[0], type: 'intermediaire', pcg: null, bien: 'b1', statut: 'classee', journal_ok: true }] }; // inventé
  for (const version of ['booking-v1', NOUVEAU]) {
    const v = jeu([texte()], version), [o] = journal(v, prouve).od; assert.deepEqual(o.lignes.map((/** @type {any} */ l) => [l.statut, l.raison]), [['reliee', null], ['reliee', null], ['reliee', null]], version);
    const [x] = journal(v, { ...prouve, taxeTva: taxe('autre') }).od; assert.equal(x.statut, 'a-prouver'); assert.match(x.lignes[0].raison, /taxe non lue/);
  }
});

test('anciennes versions déclarées : liste exacte, Booking seulement ; ce qui fait un montant est figé', () => {
  for (const [nom, L] of Object.entries(LECTEURS_FACTURES)) if (nom !== 'booking') assert.deepEqual(versionsMemesMontants(nom), [L.version], nom);
  assert.deepEqual(versionsMemesMontants('inconnu'), []);
  // Lecteur Booking changé (version ou motif) : dire ici quelles anciennes versions donnent les mêmes montants, après essai sur de vraies
  // factures lues par les deux versions. Une version oubliée ferait disparaître ses écritures du journal tant que rien n'est relu.
  // Lot tva-factures-texte-2 : l'ancienne présentation est lue EN PLUS ; contrôlé sur toutes les vraies factures rangées en texte : aucune ne porte
  // les deux présentations, donc une facture déjà lue donne les mêmes faits et la version ne change pas.
  assert.deepEqual(versionsMemesMontants('booking'), ['booking-v2', 'booking-v1']);
  const L = LECTEURS_FACTURES.booking, forme = [L.montants, L.revenu, L.bienPar, L.annee ?? null, L.etiquettes.filter((e) => !e.facultative).map((e) => [e.cle, e.re.source, e.re.flags, e.groupes, e.lire, e.champ ?? null, !!e.tous])];
  assert.equal(createHash('sha256').update(JSON.stringify(forme)).digest('hex'), 'bdb338d8e957bc8be85b636b9f9804027407ddd3aa9035fdbb451b158a3b5fc4');
});
