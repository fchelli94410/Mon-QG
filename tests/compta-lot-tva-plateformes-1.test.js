// Lot tva-plateformes-1 (24/12/2026, action 56) : TVA des frais d'Airbnb et d'Abritel jugée réservation par réservation d'après la facture gardée en texte ;
// complétude des factures Booking par les séjours et les commissions. Un essai au moins par cas de docs/lancements/LOT-tva-plateformes-1.json. Tout est inventé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { lecteurFacture } from '../compta/faits/factures.js';
import { ecrituresTvaCommissions } from '../compta/preuves/journal-tva-commissions.js';

const VRAIE = createRequire(import.meta.url)('../config/taxe-tva.json').tva, AN = 2031, ID = 'booking-saint-maurice', SM = 'saintmaurice';
const TVA = { ...VRAIE, biens: { [SM]: { statut: 'a-prouver', source: 's', raison: 'r' } } };
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
/** présentation actuelle : 10,03 + 2,01 = 12,04 (inventé) */
const A = (/** @type {any} */ o = {}) => { const v = { vat: 'IE1234567X', num: '500001', nom: 'Zoé DURÂND', date: 'Fri, March 14, 2031', code: 'HMAAAAAAA1', pays: 'France', taux: '20%', base: '10,03 €', tva: '2,01 €', total: '12,04 €', plus: '', ...o };
  return `Plateforme Fictive UC\n1 Rue Fictive\nVille 1\nPlateforme VAT ID: ${v.vat}\n\nFacture hôte #${v.num}\n\n\nNom                                 Adresse\n${v.nom}                       1 Rue Inventée, RDV,\n                                    Ville, 00000\n\nDate de la prestation de service    Code de confirmation                Logement\n${v.date}               ${v.code}                          Logement fictif Proche\n                                                                        Gare/Ville\n\nPays de facturation de la TVA       Taux de TVA\n${v.pays}                              ${v.taux}\n${v.plus}\n\nFrais de service pour l'utilisation de la plate-forme en ligne\n\n Frais de service de base                     TVA            Total des frais de service\n\n ${v.base}                                      ${v.tva}         ${v.total}\n`; };
/** présentation neuve */
const B = (/** @type {any} */ o = {}) => { const v = { code: 'HMAAAAAAA1', vat: '--', base: '10,03', tva: '2,01', total: '12,04', sous: null, ...o };
  return `                          Facture\n\nFacture émise par :           Facture envoyée à :             Date d'émission de la     Numéro de facture :\nPlateforme Fictive UC         Zoé Durand                      facture :                 XXXX-000001-FR-\n1 Rue Fictive,                2 rue inventée                  2031-03-14                000002\nVille 1                       Ville                           \nNuméro de TVA:                00000, FR\nIE1234567X                    Numéro de TVA: ${v.vat}\n\n\nDescription\nFrais d'utilisation de la plateforme en ligne pour la réservation ${v.code} du 2031-03-14\n\nDétails\n\nPays de\n                                                      Montant de la     Total des frais,\nfacturation de     Taux de TVA        Frais de base       Montant\n                                                      TVA               TVA incluse\nla TVA\n\n\nFR                 20,0 %             Frais de service ${v.base} € EUR         ${v.tva} € EUR        ${v.total} € EUR\n\n\n                                                      Sous-total        ${v.sous || v.total} € EUR\n`; };
const T = (/** @type {string} */ texte, x = {}) => ({ sha: sha(texte), texte: { nom: '2031 - Airbnb - Facture 1.pdf', origine: 'texte', complet: true, tronque: false, texte, ...x } });
const L = (/** @type {any} */ o = {}) => ({ reservation: 'HMAAAAAAA1', bien: 'b1', date: '2031-03-16', frais: 1204, type: 'Réservation', ...o }); // inventé
const jeu = (/** @type {any[]} */ lignes, x = {}) => ({ cle: 'j', valeur: { lignes, a_prouver: [], ...x } });
/** ligne de l'export de l'autre profil */
const P = (/** @type {any} */ o = {}) => [`k${o.reference}`, { reference: 'HMBBBBBBB1', date: '2031-04-21', devise: 'EUR', libelle_imprime: 'Loft fictif', ...o, champs: { type: 'Réservation', fin: '2031-04-21', frais_service: 1003, ...(o.champs || {}) } }]; // inventé
const R = (/** @type {any[]} */ lignes, /** @type {any[]} */ textes, x = {}) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: {}, versements: [], loueur: 'Zoé Durand', textes, reservations: { airbnb: jeu(lignes), abritel: jeu([]) }, ...x }));
const fam = (/** @type {any} */ r, f = 'airbnb') => r.familles.find((/** @type {any} */ x) => x.famille === f), dites = (/** @type {any} */ r, f = 'airbnb') => r.ecartees.filter((/** @type {any} */ x) => x.famille === f);
const jugee = (/** @type {any} */ r) => { assert.equal(r.erreur, undefined); assert.equal(r.od.length, 0); assert.deepEqual(dites(r), []); assert.deepEqual([fam(r).etat, fam(r).raisons], ['complete', []]); };
const non = (/** @type {any} */ r, /** @type {RegExp} */ re, n = 1) => { assert.equal(r.erreur, undefined); assert.equal(r.od.length, 0); assert.equal(dites(r).length, n); assert.match(dites(r)[0].raison, re); assert.equal(fam(r).etat, 'incomplete'); return dites(r)[0]; };

test('facture au nom du loueur, TVA française au taux normal, total = frais : jugée, aucune écriture ; frais en plusieurs lignes additionnés ; n° de TVA du loueur imprimé : à prouver', () => {
  jugee(R([L()], [T(A())])); assert.equal(fam(R([L()], [T(A())])).lignes, 1);
  jugee(R([L({ frais: 1000 }), L({ frais: 204, date: '2031-03-20' })], [T(A())])); // inventé
  non(R([L()], [T(B({ vat: 'FR00 123456789' }))]), /n° de TVA du preneur/); non(R([L()], [T(A({ plus: 'N° de TVA : FR00123456789' }))]), /n° de TVA du preneur/); // inventé
});

// défauts trouvés à la relecture du 24/12/2026
test('autre profil : ligne sans date de fin lisible, type ou devise inconnus : dite, jamais complète ; versement ou autre année : ignorés', () => {
  const de = (/** @type {any} */ p) => fam(R([L()], [T(A())], { autresProfils: [{ bien: 'b2', annonce: '^loft', faits: [p] }] })); // inventé
  for (const [p, re] of /** @type {[any, RegExp][]} */ ([[P({ champs: { fin: null } }), /sans date de fin lisible/], [P({ champs: { type: 'Bizarre' } }), /type de ligne ou devise/], [P({ devise: 'USD' }), /type de ligne ou devise/]])) { const f = de(p); assert.equal(f.etat, 'incomplete'); assert.match(f.raisons.join(), re); }
  for (const p of [P({ champs: { fin: '2030-12-30' } }), P({ champs: { type: 'Payout', fin: null } })]) assert.equal(de(p).etat, 'complete');
});

test('donnée abîmée d\'une plateforme ou des séjours : cette famille seule est refusée ou incomplète, les écritures Booking restent', () => {
  const sain = K(DEUX(), nuits(SEJ), VERS()).r.od, lance = (/** @type {any} */ x) => ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: { [ID]: { cle: 'j', valeur: { version_code: V, lignes: DEUX(), a_prouver: [{ doc: null, periode: null, raison: PAR }] } } }, versements: VERS(), nuits: nuits(SEJ), reservations: { airbnb: jeu([]), abritel: jeu([]) }, ...x }));
  assert.equal(sain.length, 2);
  for (const [x, f] of /** @type {[any, string][]} */ ([[{ reservations: { airbnb: jeu([null]), abritel: jeu([]) } }, 'airbnb'], [{ autresProfils: [{ bien: 'b2', annonce: 'x', faits: [['k', {}]] }] }, 'airbnb'], [{ nuits: nuits([null]) }, ID]])) { const r = lance(x); assert.equal(r.erreur, undefined); assert.deepEqual(r.od, sain); assert.notEqual(fam(r, f).etat, 'complete'); assert.match(fam(r, f).raisons.join(), /forme inattendue/); }
});

test('même numéro et même total, TVA ou destinataire différents : deux factures, à trancher dans les deux ordres', () => {
  for (const autre of [A({ tva: '1,00 €' }), A({ nom: 'Léa Martin' })]) for (const l of [[T(A()), T(autre)], [T(autre), T(A())]]) non(R([L()], l), /plusieurs factures/); // inventé
});

test('frais qui s\'annulent : dits ; n° de TVA avec tirets : reconnu ; facture hors des exports mal taxée, avoir ou autre destinataire : dite', () => {
  non(R([L(), L({ frais: -1204 })], []), /s'annulent/); non(R([L()], [T(A({ plus: 'N° FR-00-123456789' }))]), /n° de TVA du preneur/); // inventé
  for (const o of [{ tva: '0,00 €', total: '10,03 €' }, { pays: 'Irlande' }, { nom: 'Léa Martin' }, { base: '-10,03 €', tva: '-2,01 €', total: '-12,04 €' }]) non(R([L()], [T(A()), T(A({ code: 'HMCCCCCCC1', num: '9', ...o }))]), /pas dans les exports/); // inventé
});

test('trois présentations lues de la même façon', () => { for (const t of [A({ vat: '1234567X' }), A(), B()]) jugee(R([L()], [T(t)])); });

test('réservation avec des frais et sans facture : papier à fournir, avec le bien, la date, la réservation et le montant', () => {
  const x = non(R([L(), L({ reservation: 'HMAAAAAAA2', frais: 77, date: '2031-05-01' })], [T(A())]), /^facture de frais à fournir/); assert.deepEqual([x.source, x.montant], ['b1|2031-05-01|HMAAAAAAA2', 77]); // inventé
  assert.match(fam(R([L()], [])).raisons.join(), /factures de frais à fournir : 1/);
});

test('total différent des frais, même d\'un centime : à prouver', () => { for (const frais of [1203, 1205]) non(R([L({ frais })], [T(A())]), /écart de 1 centime/); }); // inventé

test('autre profil : facture sans TVA adressée à un autre : dite au conditionnel, jamais écrite ; devise étrangère entre parenthèses et deux centimes d\'écart dits', () => {
  const de = (/** @type {any} */ o, p = P()) => R([], [T(A({ nom: 'Léa Martin', code: 'HMBBBBBBB1', taux: '--', tva: '0,00 €', base: '10,03 €', total: '10,03 €', ...o }))], { autresProfils: [{ bien: 'b2', annonce: '^Loft', faits: [p, ['v', { date: '2031-04-21', champs: { type: 'Payout', fin: null } }], P({ reference: 'HMBBBBBBB9', champs: { fin: '2030-12-30' } })] }] });
  const x = non(de({}), /adressée à un autre que le loueur.*serait due par ce destinataire s'il est assujetti$/); assert.deepEqual([x.source, x.montant], ['b2|2031-04-21|HMBBBBBBB1', 1003]); // inventé
  assert.match(non(de({ base: '10,05 € (9,50 Fr.)', tva: '0,00 € (0,00 Fr.)', total: '10,05 € (9,50 Fr.)' }), /adressée à un autre/).raison, /écart de 2 centime/);
  assert.match(fam(de({}, P({ libelle_imprime: 'Autre annonce' }))).raisons.join(), /annonce inconnue/); assert.equal(fam(R([L()], [T(A())], { autresProfils: null })).etat, 'incomplete');
});

test('facture sans TVA au nom du loueur, avec ou sans mention : TVA due par le preneur, pas écrite, dite', () => {
  for (const plus of ['', "Autoliquidation par le preneur"]) non(R([L({ frais: 1003 })], [T(A({ taux: '--', tva: '0,00 €', total: '10,03 €', plus }))]), /due par le preneur, pas écrite/); // inventé
});

test('avoir, total nul ou négatif : à trancher', () => {
  non(R([L()], [T(A({ base: '-10,03 €', tva: '-2,01 €', total: '-12,04 €' }))]), /avoir ou total nul/); non(R([L()], [T(A({ base: '0,00 €', tva: '0,00 €', total: '0,00 €' }))]), /avoir ou total nul/);
  non(R([L({ frais: -1204 })], [T(A())]), /négatifs/); // inventé
});

test('taux, pays, TVA ou total imprimés différents : à prouver', () => {
  for (const o of [{ taux: '10%' }, { taux: '--' }, { taux: '?' }, { pays: 'Irlande' }, { base: '10,04 €', tva: '2,00 €' }]) non(R([L()], [T(A(o))]), /taux normal français/);
  non(R([L()], [T(A({ tva: '2,02 €' }))]), /différentes du total/);
});

test('facture avec TVA adressée à un autre que le loueur : à prouver', () => { for (const nom of ['Léa Martin', 'Léa Durand']) non(R([L()], [T(A({ nom }))]), /adressée à un autre/); });

test('régularisation sans frais : ignorée ; réservation sans frais imprimés : illisible', () => {
  jugee(R([L(), L({ type: 'Régularisation de la résolution', frais: null })], [T(A())])); non(R([L({ frais: null })], [T(A())]), /illisibles/); non(R([L(), L({ frais: null })], [T(A())]), /illisibles/);
});

test('même facture deux fois : une ; deux factures différentes : à trancher', () => {
  jugee(R([L()], [T(A()), T(`${A()}\n1/1`)])); jugee(R([L()], [T(B()), T(`${B()}\n`)])); non(R([L()], [T(A()), T(A({ num: '500002' }))]), /plusieurs factures/); non(R([L()], [T(A()), T(B())]), /plusieurs factures/);
});

test('facture d\'une réservation hors des exports : ignorée avec TVA ou d\'une autre année ; sans TVA et de l\'exercice : dite', () => {
  const autre = { code: 'HMCCCCCCC1', num: '9', taux: '--', tva: '0,00 €', total: '10,03 €' };
  jugee(R([L()], [T(A()), T(A({ code: 'HMCCCCCCC1', num: '9' })), T(A({ ...autre, date: 'Fri, March 14, 2030' }))])); assert.equal(non(R([L()], [T(A()), T(A(autre))]), /pas dans les exports/).source, '?|2031|HMCCCCCCC1');
});

test('texte abîmé, masqué, tronqué, lu par image ou présentation inconnue : compté, jamais jugé', () => {
  for (const [t, x] of /** @type {[string, any][]} */ ([[A(), { tronque: true }], [A(), { complet: false }], [A(), { origine: 'ocr' }], [`${A()}\n=== Lu par OCR ===`, {}], ['autre chose', {}], [A({ total: '' }), {}], [B({ sous: '99,00' }), {}], [`${A()}${A()}`, {}]])) {
    const r = R([L()], [T(t, x)]); non(r, /à fournir/, 2); assert.match(dites(r)[1].raison, /1 facture\(s\).*pas lue/);
  }
  jugee(R([L()], [T(A()), T('autre', { nom: '2031 - Airbnb - Contrat.pdf' })]));
});

test('Abritel : une ligne par réservation avec des frais ; remboursement sans frais ignoré ; facture rangée de présentation inconnue dite', () => {
  const lignes = [L({ reservation: 'HA-1', type: undefined, frais: 300 }), L({ reservation: 'HA-2', type: undefined, frais: 0 })], de = (/** @type {any[]} */ textes) => R([], textes, { reservations: { airbnb: jeu([]), abritel: jeu(lignes) } }); // inventé
  const r = de([]); assert.deepEqual(dites(r, 'abritel').map((/** @type {any} */ x) => [x.source, x.montant]), [['b1|2031-03-16|HA-1', 300]]); assert.match(dites(r, 'abritel')[0].raison, /à fournir/); assert.equal(fam(r, 'abritel').etat, 'incomplete'); assert.equal(fam(r).etat, 'complete');
  assert.match(dites(de([T('x', { nom: 'Abritel - Facture.pdf' })]), 'abritel')[1].raison, /présentation inconnue/); assert.equal(dites(de([T('x', { nom: 'Abritel - Rapport annuel.pdf' })]), 'abritel').length, 1);
});

test('jeu des réservations absent, illisible ou avec des lignes à prouver : jamais complet', () => {
  const de = (/** @type {any} */ airbnb) => fam(R([], [T(A())], { reservations: { airbnb } })); assert.equal(de(null).etat, 'absente'); assert.equal(de({ cle: 'j', valeur: { lignes: 3 } }).etat, 'refusee'); assert.equal(de(jeu([L()], { a_prouver: [{}] })).etat, 'incomplete');
  assert.equal(fam(R([], [], { reservations: undefined })).etat, 'absente');
});

// ---------- complétude des factures Booking ----------
const V = /** @type {any} */ (lecteurFacture('booking')).version, PAR = 'complétude non prouvée (aucune liste des mois attendus)';
const F = (/** @type {string} */ periode, commission = 1203) => ({ doc: `d${periode}`, bien: 'saint-maurice', periode, montants: { ventes: 1, commission }, tva: { pays: 'NL', mention: true, commission, frais: 0 } }); // inventé
const S = (/** @type {string} */ depart, x = {}) => ({ code: depart, plateforme: 'booking', depart, douteux: false, ...x });
const nuits = (/** @type {any[]} */ resas, /** @type {any} */ m1 = {}) => ({ cle: 'n', valeur: { biens: [{ bien: SM, mois: Array.from({ length: 12 }, (_, i) => ({ mois: i + 1, etat: 'ok', incomplet: false, trop: false, aVerifier: 0, aFournir: [], reservations: i ? [] : resas, ...(i ? {} : m1) })) }] } });
let rang = 0;
const C = (/** @type {any} */ depart, /** @type {any} */ commission = -1003, frais = -200) => [`c${rang++}`, { reference: `r${rang}`, devise: 'EUR', date: depart, montant: 1, champs: { depart, commission, frais } }]; // inventé
const recap = (/** @type {any[]} */ faits, x = {}) => [{ sorte: 'versements-booking', bien: SM, doc: 'd', illisible: null, faits, ...x }];
const K = (/** @type {any[]} */ lignes, /** @type {any} */ n, /** @type {any[]} */ versements, a_prouver = [{ doc: null, periode: null, raison: PAR }]) => { const r = ecrituresTvaCommissions(/** @type {any} */ ({ an: AN, tva: TVA, jeux: { [ID]: { cle: 'j', valeur: { version_code: V, lignes, a_prouver } } }, versements, nuits: n })); assert.equal(r.erreur, undefined); return { r, f: fam(r, ID) }; };
const DEUX = () => [F('2031-06'), F('2031-07')], SEJ = [S('2031-06-26'), S('2031-07-07'), S('2032-01-02'), S('2031-02-01', { plateforme: 'airbnb' })], VERS = () => recap([C('2031-06-26'), C('2031-07-07')]);

test('Booking : séjours, commissions et factures donnent les mêmes mois : complète, écritures inchangées ; séjour parti l\'année suivante et mois vides : rien d\'attendu', () => {
  const { r, f } = K(DEUX(), nuits(SEJ), VERS()); assert.deepEqual([f.etat, f.raisons, r.od.length], ['complete', [], 2]); assert.deepEqual(r.od, K(DEUX(), null, VERS()).r.od);
  assert.equal(K(DEUX(), nuits(SEJ), recap([C('2031-06-26'), C('2031-07-07'), C('2032-01-02')])).f.etat, 'complete');
});

test('Booking : mois avec un séjour ou une commission sans facture : nommé', () => {
  for (const [s, v] of [[[...SEJ, S('2031-09-03')], VERS()], [SEJ, recap([C('2031-06-26'), C('2031-07-07'), C('2031-09-03')])]]) { const { f } = K(DEUX(), nuits(/** @type {any} */ (s)), /** @type {any} */ (v)); assert.equal(f.etat, 'incomplete'); assert.match(f.raisons.join(), /aucune facture pour 2031-09/); }
});

test('Booking : facture plus élevée de cinq centimes au plus : couverte ; au-delà ou moins élevée : incomplète', () => {
  for (const [c, etat] of /** @type {[number, string][]} */ ([[1205, 'complete'], [1208, 'complete'], [1209, 'incomplete'], [1202, 'incomplete']])) assert.equal(K([F('2031-06'), F('2031-07', c)], nuits(SEJ), VERS()).f.etat, etat, String(c)); // inventé
  assert.match(K([...DEUX(), { ...F('2031-07'), doc: 'x' }], nuits(SEJ), VERS()).f.raisons.join(), /plusieurs factures/); assert.match(K([...DEUX(), F('2031-08')], nuits(SEJ), VERS()).f.raisons.join(), /2031-08/);
});

test('Booking : jeu des nuits ou récapitulatif absent, incomplet ou douteux : complétude non prouvée ; autres points à prouver gardés', () => {
  const doute = (/** @type {any} */ n, /** @type {any} */ v, /** @type {RegExp} */ re) => { const { f } = K(DEUX(), n, v); assert.equal(f.etat, 'incomplete'); assert.match(f.raisons.join(), re); assert.match(f.raisons.join(), /complétude/); };
  doute(null, VERS(), /aucune liste/); doute({ valeur: { biens: [{ bien: 'b9', mois: [] }] } }, VERS(), /aucune liste/);
  for (const m of [{ etat: 'a-verifier' }, { incomplet: true }, { trop: true }, { aVerifier: 1 }, { aFournir: ['x'] }, { reservations: null }]) doute(nuits(SEJ, m), VERS(), /incomplets ou douteux/); doute(nuits([...SEJ, S('2031-06-27', { douteux: true })]), VERS(), /douteux/);
  doute(nuits(SEJ), [], /absent ou illisible/); doute(nuits(SEJ), recap([], { illisible: 'x' }), /absent ou illisible/); doute(nuits(SEJ), recap([C('2031-06-26'), C('2031-07-07', null)]), /illisible/); doute(nuits(SEJ), recap([C('2031-06-26'), C('2031-07-07'), C('?')]), /illisible/);
  assert.match(K(DEUX(), nuits(SEJ), VERS(), [{ doc: null, periode: null, raison: PAR }, /** @type {any} */ ({ doc: 'z', periode: null, raison: 'x' })]).f.raisons.join(), /factures à prouver dans le jeu : 1$/);
});

test('lot export-booking-2026-1 : ajustement de commission au relevé des versements = factures dites non complètes ; dépôt de garantie : sans effet ; mêmes écritures', () => {
  const de = (/** @type {string} */ type) => { const v = VERS(); v[0] = { ...v[0], hors: [{ type, versement: 'v9', date: '2031-08-01', net: 300 }] }; return K(DEUX(), nuits(SEJ), v).r; }, sain = K(DEUX(), nuits(SEJ), VERS()).r; // inventé
  assert.equal(fam(sain, ID).etat, 'complete');
  const a = de('Ajustement de la commission'); assert.equal(fam(a, ID).etat, 'incomplete'); assert.match(fam(a, ID).raisons.join(), /ajustement de la commission/); assert.deepEqual(a.od, sain.od);
  assert.equal(fam(de('Dépôt de garantie'), ID).etat, 'complete');
});
