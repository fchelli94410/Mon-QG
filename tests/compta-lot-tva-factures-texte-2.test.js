// Lot tva-factures-texte-2 (24/12/2026, action 56) : TVA due sur les commissions d'un bien sans jeu de factures, lue dans le texte gardé de
// ses factures et contrôlée au récapitulatif des versements. Un essai au moins par cas de docs/lancements/LOT-tva-factures-texte-2.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { faitsFacture, jeuFacture } from '../compta/faits/factures.js';
import { statutTva } from '../compta/faits/taxe-tva.js';
import { ecrituresTvaCommissions, nomDeFacture, nomsFactures, tvaInattendue } from '../compta/preuves/journal-tva-commissions.js';
import { depotMemoire, depotSupabase } from '../api/_pieces.js';

const req = createRequire(import.meta.url), AN = 2031, ID = 'booking-saint-maurice', VRAIE = req('../config/taxe-tva.json').tva;
const TVA = { ...VRAIE, biens: Object.fromEntries(['b1', 'b2', 'b3'].map((b) => [b, { statut: 'a-prouver', source: 's', raison: 'r' }])) };
const BIENS = { 111: 'b1', 222: 'b2', 333: 'b3' }, SOURCE = { id: ID, proprietes: BIENS, faits: { type: 'facture', lecteur: 'booking', annee: 'periode' } };
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
/** facture de b2, août : commission 10,03 + frais 2,00 = 12,03 (inventé) */
const facture = (/** @type {any} */ o = {}) => { const v = { heb: '222', num: '900001', date: '03/09/2031', per: '01/08/2031 - 31/08/2031', pour: 'Entreprise individuelle Zoé DURÂND', pays: 'NL', com: '10,03', frais: '2,00', total: '12,03', mention: "* TVA sujette à la directive 2001/115/CE sur l'autoliquidation", ...o };
  return ['Plateforme Fictive', ...(v.pour ? [`${v.pour}          Nº: 1`] : []), ...(v.pays ? [`                 N° de TVA: ${v.pays}123456789B01`] : []), ...(v.heb ? [`Identifiant de l'hébergement : ${v.heb}`] : []), ...(v.num ? [`Numéro de facture : ${v.num}`] : []), `Date :      ${v.date}`, `Période :    ${v.per}`,
    `Réservations                EUR 100,00                EUR ${v.com}`, ...(v.frais ? [`Coûts de transaction                      EUR ${v.frais}`] : []), `Montant total dû                      EUR ${v.total}`, ...(v.mention ? [v.mention] : [])].join('\n'); };
const T = (/** @type {string} */ texte, x = {}) => ({ sha: sha(texte), texte: { nom: '2031-09-03 - Booking - Facture commission.pdf', origine: 'texte', complet: true, tronque: false, texte, ...x } });
let rang = 0;
/** ligne du récapitulatif : commission et frais sont négatifs, comme sur le vrai */
const V = (/** @type {any} */ depart, /** @type {any} */ commission = -1003, /** @type {any} */ frais = -200) => [`k${rang++}`, { reference: `r${rang}`, devise: 'EUR', date: depart, montant: 5000, champs: { depart, commission, frais } }];
const recap = (/** @type {any[]} */ faits, bien = 'b2', x = {}) => ({ sorte: 'versements-booking', bien, doc: `d${bien}`, illisible: null, faits, ...x });
const AOUT = () => [recap([V('2031-08-09')])];
const R = (/** @type {any[]} */ textes, x = {}) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: {}, versements: AOUT(), attendus: true, loueur: 'Zoé Durand', textes, sources: { [ID]: BIENS }, ...x }));
const sans = (/** @type {any} */ r) => r.ecartees.filter((/** @type {any} */ x) => x.famille === 'sans-facture');
const non = (/** @type {any[]} */ textes, /** @type {RegExp} */ raison, x = {}) => { const r = R(textes, x); assert.equal(r.erreur, undefined); assert.equal(r.od.length, 0); assert.match(sans(r).map((/** @type {any} */ e) => e.raison).join(' | '), raison); return r; };

test('facture du même bien, du même mois et du même total : une écriture à prouver, au dernier jour du mois facturé, au centime', () => {
  const r = R([T(facture())]); assert.equal(r.erreur, undefined); assert.equal(r.od.length, 1); assert.deepEqual(sans(r), []);
  const [o] = r.od; assert.deepEqual([o.date, o.statut, o.piece], ['2031-08-31', 'a-prouver', `texte-piece:${sha(facture())}`]);
  assert.deepEqual(o.lignes.map((/** @type {any} */ l) => [l.compte, l.debit, l.credit, l.statut]), [['622620', 241, 0, 'a-prouver'], ['445200', 0, 241, 'a-prouver']]); // inventé
  assert.match(o.lignes[0].raison, /ni déclarée ni payée/); assert.equal(tvaInattendue(r.od, TVA), 0);
  const f = r.familles.find((/** @type {any} */ x) => x.famille === 'factures-en-texte'); assert.deepEqual([f.etat, f.ecrites, f.base, f.tva], ['complete', 1, 1203, 241]); // inventé
});

test('ancienne présentation de la facture (« établissement », « N° de facture », « Montant Total Dû ») : lue comme la nouvelle, même numéro reconnu', () => {
  const vieille = facture().replace("l'hébergement", "l'établissement").replace('Numéro de facture', 'N° de facture').replace('Montant total dû', 'Montant Total Dû');
  const r = R([T(vieille), T(facture())]); assert.equal(r.od.length, 1); assert.deepEqual(sans(r), []); assert.equal(r.od[0].lignes[0].debit, 241); // inventé
});

test('plusieurs mois : arrondi facture par facture ; commission sans frais ; versements du mois additionnés', () => {
  const r = R([T(facture()), T(facture({ num: '900002', per: '01/09/2031 - 30/09/2031', frais: null, com: '0,13', total: '0,13' }))], { versements: [recap([V('2031-08-02', -503, -100), V('2031-08-09', -500, -100), V('2031-09-02', -13, 0)])] });
  assert.deepEqual(r.od.map((/** @type {any} */ o) => [o.date, o.lignes[0].debit]).sort(), [['2031-08-31', 241], ['2031-09-30', 3]]); // inventé
});

test('bien qui a son jeu de factures : écritures inchangées, ses textes jamais comptés une deuxième fois, même si le jeu a écarté un mois', () => {
  const t = facture({ heb: '111' }), lu = faitsFacture('booking', { id: 'F', nom: 'f.pdf', texte: t, octetsSha: sha(t) });
  const jeux = { [ID]: { cle: 'j', valeur: jeuFacture(AN, [{ doc: lu.doc[0], id: 'F', modifie: null, nom: 'f.pdf', faits: lu.faits }], SOURCE, { fec: null, jeuFec: null }, new Date(0)).jeu[1] } };
  const versements = [recap([V('2031-08-09'), V('2031-09-09')], 'b1')], textes = [T(t), T(facture({ heb: '111', num: '900003', per: '01/09/2031 - 30/09/2031' }))];
  const avec = R(textes, { jeux, versements }), avant = R([], { jeux, versements });
  assert.deepEqual(avec, avant); assert.equal(avec.od.length, 1); assert.deepEqual(sans(avec).map((/** @type {any} */ x) => x.source), ['b1|2031-09']);
  // bien du jeu, mais jeu absent : rien n'est pris dans les textes
  const r = R([T(t)], { versements: [recap([V('2031-08-09')], 'saintmaurice')], sources: { [ID]: { 111: 'saint-maurice' } }, tva: { ...TVA, biens: { saintmaurice: TVA.biens.b1 } } });
  assert.equal(r.od.length, 0); assert.deepEqual(sans(r).map((/** @type {any} */ x) => x.source), ['saintmaurice|2031-08']);
});

test('la période imprimée décide : décembre daté de janvier compté en décembre ; année d\'avant et d\'après ignorées', () => {
  const dec = facture({ date: '03/01/2032', per: '01/12/2031 - 31/12/2031' });
  assert.equal(R([T(dec, { nom: '2032-01-03 - Booking - Facture.pdf' })], { versements: [recap([V('2031-12-09')])] }).od[0].date, '2031-12-31');
  const autres = [T(facture({ date: '03/01/2031', per: '01/12/2030 - 31/12/2030' })), T(facture({ num: '9', per: '01/01/2032 - 31/01/2032' }))];
  const r = R([T(facture()), ...autres], { versements: [recap([V('2030-12-09'), V('2031-08-09'), V('2032-01-09')])] }); assert.equal(r.od.length, 1); assert.deepEqual(sans(r), []);
});

test('total différent de la commission et des frais du récapitulatif, même d\'un centime : pas d\'écriture', () => {
  for (const [c, f] of [[-1004, -200], [-1002, -200], [-1003, 0], [-1003, -201]]) non([T(facture())], /différent de la commission/, { versements: [recap([V('2031-08-09', c, f)])] });
});

test('deux factures pour le même mois : numéro ou total différent, ou numéro illisible : à trancher ; même facture téléchargée deux fois : une seule écriture', () => {
  non([T(facture()), T(facture({ num: '900009' }))], /plusieurs factures/); non([T(facture()), T(facture({ frais: '2,01', total: '12,04' }))], /plusieurs factures/);
  non([T(facture({ num: null })), T(`${facture({ num: null })}\n`)], /plusieurs factures/);
  const r = R([T(facture()), T(`${facture()}\n1/1`)]); assert.equal(r.od.length, 1); assert.deepEqual(sans(r), []);
});

test('avoir, total nul ou facture suivie de son avoir : à trancher, jamais compensés', () => {
  non([T(facture({ com: '-10,03', frais: '-2,00', total: '-12,03' }))], /lue en partie/, { versements: [recap([V('2031-08-09', 1003, 200)])] });
  non([T(facture()), T(facture({ num: '900010', com: '-10,03', frais: '-2,00', total: '-12,03' }))], /lue en partie/);
  non([T(facture({ com: '0,00', frais: null, total: '0,00' }))], /différent/);
});

test('mois sans facture : raison d\'avant ; texte tronqué, incomplet, lu par reconnaissance d\'image, masqué ou sans hébergement : dit', () => {
  const avant = non([], /aucune facture rangée pour ce mois : TVA non écrite$/); assert.deepEqual(sans(avant).map((/** @type {any} */ x) => [x.source, x.montant]), [['b2|2031-08', 1203]]); // inventé
  for (const x of [{ tronque: true }, { complet: false }, { origine: 'ocr' }, { texte: `=== Lu par OCR ===\n${facture()}` }, { texte: `${facture()}\n••••` }, { texte: 3 }, { texte: facture({ heb: null }) }, { texte: '' }]) non([T(facture(), x)], /aucune facture rangée.*1 facture\(s\) de la plateforme au texte illisible/);
  non([T(facture({ per: 'août 2031' }))], /illisible/);
  // illisible à côté d'une facture valide : l'écriture reste, l'autre papier est dit ; papier abîmé : n'arrête ni l'écriture ni le journal
  for (const x of [T(`${facture()}\n`, { origine: 'ocr' }), { ...T(`${facture()}\n`), sha: 'abc' }]) { const r = R([T(facture()), x, /** @type {any} */ (null)]); assert.equal(r.erreur, undefined); assert.equal(r.od.length, 1); assert.deepEqual(sans(r).map((/** @type {any} */ e) => e.raison), ['1 facture(s) de la plateforme au texte illisible ou incomplet : bien et mois pas sûrs, à relire']); }
});

test('mêmes refus que pour un jeu : mention absente, émetteur en France ou inconnu, lignes qui ne font pas le total', () => {
  non([T(facture({ mention: null }))], /aucune mention/); non([T(facture({ pays: 'FR' }))], /établi en France/); non([T(facture({ pays: null }))], /pays pas lu/);
  non([T(facture({ frais: '1,99' }))], /différents du total dû/);
});

test('facture adressée à un autre que le loueur, destinataire absent, nom coupé ou cité après le tableau, loueur absent des réglages : à prouver ; ordre inverse et accents reconnus', () => {
  for (const pour of [null, 'Conciergerie du Lac', 'Zoé Durandeau', 'Zoé Martin', 'Durand et fils, pour Zoé']) non([T(facture({ pour }))], /adressée à un autre que le loueur/);
  non([T(`${facture({ pour: null })}\nZoé Durand`)], /adressée à un autre/); for (const loueur of [null, '', 'Durand', undefined]) non([T(facture())], /adressée à un autre/, { loueur });
  assert.equal(R([T(facture({ pour: 'M. durand ZOE' }))]).od.length, 1);
});

test('période imprimée qui n\'est pas un mois civil entier : à répartir à la main', () => {
  for (const per of ['01/08/2031 - 30/09/2031', '15/08/2031 - 31/08/2031', '01/08/2031 - 30/08/2031']) non([T(facture({ per }))], /différente d'un mois civil entier|lue en partie|illisible/);
});

test('hébergement inconnu ou d\'un autre bien, fichier sans le nom de la plateforme, papier qui n\'est pas une facture : ignorés', () => {
  non([T(facture({ heb: '999' }))], /aucune facture rangée/); const r = non([T(facture({ heb: '333' }))], /aucune facture rangée/); assert.match(sans(r).map((/** @type {any} */ x) => `${x.source} ${x.raison}`).join(), /b3\|2031-08 facture sans commission/);
  for (const nom of ['2031-09 - Autre - Facture.pdf', '2031 - Booking - Contrat.pdf', null, 3]) non([T(facture(), { nom })], /ce mois : TVA non écrite$/);
  assert.equal(nomDeFacture('X - BOOKING - Commission facture 1.pdf', 'booking'), true);
});

test('facture valide sans commission au récapitulatif : listée, jamais ignorée ; mois à zéro compris', () => {
  for (const versements of [[recap([V('2031-07-09', 0, 0)])], [recap([V('2031-08-09', 0, 0)])]]) { const r = non([T(facture())], /facture sans commission au récapitulatif/, { versements }); assert.deepEqual([sans(r)[0].source, sans(r)[0].montant], ['b2|2031-08', 1203]); } // inventé
  assert.equal(sans(non([T(facture())], /aucun récapitulatif des versements lu.*facture sans commission/, { versements: [] })).length, 2);
});

test('commission illisible ou récapitulatif illisible, vide : pas d\'écriture, raison dite une fois', () => {
  non([T(facture())], /commission illisible/, { versements: [recap([V('2031-08-09', null)])] });
  for (const x of [{ illisible: 'x', faits: [] }, { faits: [] }]) assert.equal(sans(non([T(facture())], /illisible ou sans ligne/, { versements: [recap([], 'b2', x)] })).length, 1);
});

test('bien exonéré ou en franchise : TVA de la commission écrite quand même ; assujetti prouvé : raison dite', () => {
  const avec = (/** @type {any} */ b) => ({ tva: { ...TVA, biens: { b2: b } } }), p = (/** @type {number} */ n) => Object.fromEntries(VRAIE.prestations.slice(0, n).map((/** @type {string} */ k) => [k, { piece: 'x.pdf' }]));
  assert.equal(R([T(facture())], avec({ statut: 'exonere', source: 's', motif: 'bail lu' })).od.length, 1); assert.equal(R([T(facture())], avec({ statut: 'franchise', source: 'CGI art. 293 B', raison: 'r' })).od.length, 1);
  non([T(facture())], /assujetti prouvé.*sa déclaration/, avec({ statut: 'assujetti', source: 's', prestations: p(VRAIE.seuil) }));
});

test('réglages : bail reconduit lu sans service = exonéré avec son motif ; bail de l\'exercice pas trouvé = à prouver, raison à jour', () => {
  const m = statutTva(VRAIE.biens.montevrain, VRAIE, 2025), h = statutTva(VRAIE.biens.lehavre, VRAIE, 2025);
  assert.equal(m.statut, 'exonere'); assert.match(m.motif, /bail lu/); for (const an of [2024, 2026, undefined]) { const x = statutTva(VRAIE.biens.montevrain, VRAIE, an); assert.equal(x.statut, 'a-prouver'); assert.match(x.raison, /la pièce lue couvre 2025/); } assert.equal(h.statut, 'a-prouver'); assert.match(h.raison, /2019 et 2020 lus.*n'est pas trouvé/);
  assert.deepEqual(nomsFactures(VRAIE), ['abritel', 'airbnb', 'booking']); for (const x of [null, {}, { autoliquidation: { factures: 3 } }]) assert.deepEqual(nomsFactures(x), []);
});

test('données mal formées : jamais une erreur du journal, jamais une écriture', () => {
  for (const textes of [null, undefined, [], [{ sha: sha('x'), texte: null }], [{ sha: sha('x'), texte: {} }]]) { const r = R(/** @type {any} */ (textes)); assert.equal(r.erreur, undefined); assert.equal(r.od.length, 0); }
});

test('liste des noms : préfixe et mot seulement, sans le contenu ; base : filtre et colonnes demandés, page pleine suivie', async () => {
  const d = depotMemoire(); await d.etatEcrire('texte-piece:a', { nom: 'X - Booking - Facture.pdf', texte: 'secret' }); await d.etatEcrire('texte-piece:b', { nom: 'Autre.pdf' }); await d.etatEcrire('autre:c', { nom: 'Booking' });
  assert.deepEqual(await d.etatNoms('texte-piece:', 'booking'), [{ cle: 'texte-piece:a', nom: 'X - Booking - Facture.pdf' }]);
  const vues = /** @type {string[]} */ ([]), garde = globalThis.fetch, env = { u: process.env.SUPABASE_URL, k: process.env.SUPABASE_SERVICE_KEY };
  process.env.SUPABASE_URL = 'https://base.invalid'; process.env.SUPABASE_SERVICE_KEY = 'x';
  globalThis.fetch = /** @type {any} */ (async (/** @type {any} */ u) => { vues.push(decodeURIComponent(String(u))); const l = vues.length === 1 ? Array.from({ length: 1000 }, (_, i) => ({ cle: `texte-piece:${i}`, nom: 'n' })) : [{ cle: 'z', nom: 'n' }]; return new Response(JSON.stringify(l), { status: 200 }); });
  try { assert.equal((await depotSupabase().etatNoms('texte-piece:', 'booking')).length, 1001); } finally { globalThis.fetch = garde; for (const [k, v] of [['SUPABASE_URL', env.u], ['SUPABASE_SERVICE_KEY', env.k]]) if (v === undefined) delete process.env[/** @type {string} */ (k)]; else process.env[/** @type {string} */ (k)] = v; }
  assert.equal(vues.length, 2); assert.match(vues[0], /select=cle,nom:valeur->>nom&cle=like\.texte-piece:\*&valeur->>nom=ilike\.\*booking\*/); assert.doesNotMatch(vues[0], /select=[^&]*valeur[,&]/);
});
