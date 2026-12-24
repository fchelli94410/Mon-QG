// Lot A26j-5 (étape 26, 24/12/2026) : factures de la conciergerie lues ligne par ligne. Tous les montants, noms et dates sont inventés.
// Cas : docs/lancements/LOT-A26j-5.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { lireLignes } from '../compta/preuves/lignes-conciergerie.js';

const req = createRequire(import.meta.url), CP = req('../config/journal-entites.json').lmnp.comptes_pieces;
const ID = 'cleerz-courbevoie', C467 = '467010', AN = 2031;
const sha = (n) => String(n).repeat(64).slice(0, 64), doc = (n) => `doc:${sha(n)}:cleerz-v1`;
const eur = (c) => `${Math.trunc(c / 100)},${String(c % 100).padStart(2, '0')} €`;
/** une ligne de tableau : libellé, hors taxes, taux (null = « Aucune »), total facultatif */
const l = (nom, ht, taux = 20, ttc = Math.round(ht * (1 + (taux || 0) / 100))) => ({ nom, ht, taux, ttc });
const rangee = (x, base = '2 unités') => `  ${x.nom}      ${x.base ?? base}     ${eur(x.pu ?? ((x.base ?? base) === '2 unités' ? Math.round(x.ht / 2) : x.ht))}     ${eur(x.ht)}     ${x.taux === null ? 'Aucune' : `${x.taux}%`}     ${eur(x.ttc)}`;
const ENTETE = '  Services      Base    Montant    Total HT    TVA (%)    Total TTC';
const recap = (ls, o = {}) => { const ht = ls.reduce((s, x) => s + x.ht, 0), ttc = o.total ?? ls.reduce((s, x) => s + x.ttc, 0); return ['\fDétails TVA          Récapitulatif', `Taux   Montant TVA   Base HT     Total HT   ${eur(ht)}`, `20%    ${eur(1)}   ${eur(1)}    Total TVA   ${eur(o.tva ?? ttc - ht)}`, `             Total TTC   ${eur(ttc)}`]; };
const COM = l('Prestations de conciergerie', 10000), MEN = l('Ménage et débours', 5000, null), LIN = l('gestion de la buanderie et approvisionnement', 1000), CON = l('Livraison de consommables', 500), SERVICES = [COM, MEN, LIN, CON]; // inventé
/** ancienne mise en page : aucun mois imprimé, suite de libellé sous la buanderie */
const ancienne = (ls = SERVICES, o = {}) => [' Total ménage  61,00€', 'Détail conciergerie de tête', ENTETE, rangee(ls[0], '18,333 %'), 'Détail Ménage', ENTETE, ...ls.slice(1).flatMap((x) => [rangee(x), ...(x.nom.endsWith('approvisionnement') ? [' ménage'] : [])]), ' Sous-Total      65,00 €    68,00 €', ...(o.plus || []), ...recap(ls, o)].join('\n'); // inventé
/** nouvelle mise en page : mois imprimé, références, frais répétés en tête, titre d'achat */
const nouvelle = (mois, ls = SERVICES, achats = [], o = {}) => [`  Facture de prestation - ${mois} - ${o.suite || 'ZZZ - T9 Lune - Dupin'}`, '  - Total encaissé sur les plateformes : 1997.66 €', '  - Commission de conciergerie : 120.00 €', '  - Frais de consommables : 6.00 €', '  Conciergerie', ENTETE, // inventé
  ...ls.slice(0, 1).flatMap((x) => [rangee(x), '  Référence: PRESTA-CONCIERGERIE']), '  Ménage', ENTETE, ...ls.slice(1).flatMap((x) => [rangee(x), ...(x.nom.endsWith('approvisionnement') ? ['  ménage'] : []), ...(x.ref === undefined ? ['  Référence: MENAGE-DEBOURS'] : [x.ref])]), '  Sous-Total    65,00 €   68,00 €', '  Achat entretien', // inventé
  'ZED PARIS | SAS, société au capital social de 1 000,00 € | N° SIREN 111.111.111 | N° de TVA FR00 ·    1 /2', 'Généré par', ...(achats.length ? [`\f${ENTETE}`, ...achats.map((x) => rangee(x))] : []), ...recap([...ls, ...achats], o)].join('\n'); // inventé
const ttcDe = (ls) => ls.reduce((s, x) => s + x.ttc, 0);
const texte = (t, x = {}) => ({ texte: t, complet: true, tronque: false, origine: 'texte', ...x });

const facture = (n, mois, ttc, x = {}) => ({ doc: doc(n), faits: [], bien: 'courbevoie', periode: `${AN}-${mois}`, date: `${AN}-${mois}-28`, montants: { ttc, commission: 10, encaisse: 99999 }, montant: 99999, ...x });
const piece = (n, f, x = {}) => ({ cle: `f${n}#1`, empreinte_fichier: sha(n), domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'courbevoie', bien_du_dossier: 'courbevoie', vendeur: 'CLEERZ', nom: 'x.pdf', remarque: 'conciergerie', date: f.date, montant: f.montants.ttc, montant_verifie: true, devise: null, periode_du: null, periode_au: null, ...x });
const paie = (rang, date, montant, x = {}, libelle = 'VIR CLEERZ') => [{ compte: 'BA', releve: 'r', rang, libelle, date, montant }, { id: `BA|r|${rang}`, date, montant, type: 'intermediaire', statut: 'classee', regle: 'cleerz', pcg: null, bien: null, ...x }];
const AUTRE = { type: 'autre', statut: 'a-classer', regle: null };
const T = ttcDe(SERVICES), ACHAT = l('Lampe', 700); // inventé
/** mars : ancienne mise en page, payée en avril */
function base(o = {}) {
  const lignes = o.lignes || [facture(3, '03', o.ttc ?? T)], b = o.banque || [paie(1, `${AN}-04-05`, -(o.ttc ?? T)), ...(o.plus || [])];
  const valeur = { version_code: 'cleerz-v1', lignes, docs: lignes.map((f) => ({ id: `f${f.doc[4]}`, doc: f.doc })), a_prouver: [], ...o.jeu };
  return { an: AN, comptes: { [ID]: C467 }, comptesPieces: CP, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }, { id: 'lyon', nom: 'Lyon', type: 'bien' }], biensQuotePart: [], jeux: { [ID]: { cle: 'k', valeur } }, od: [], classement: b.map((x) => x[1]), banque: b.map((x) => x[0]),
    pieces: lignes.map((f) => piece(f.doc[4], f)), piecesReliees: [], ouvertures: [], textes: o.textes || { [sha(3)]: texte(o.t ?? ancienne()) }, ...o.e };
}
const faire = (o) => { const r = ecrituresConciergerie(base(o)); assert.equal(r.erreur, undefined); return { r, f: r.familles[0], od: r.od[0], ch: r.od[0] && r.od[0].lignes.filter((x) => x.compte === '622620'), co: r.od[0] && r.od[0].lignes.find((x) => x.compte === C467) }; };
/** facture entière à prouver, montants inchangés, raison dite */
const douteuse = (o, re, ttc = o.ttc ?? T) => { const { od, ch, co } = faire(o); assert.equal(od.statut, 'a-prouver'); assert.deepEqual(ch.map((x) => [x.debit, x.statut]), [[ttc, 'a-prouver']]); assert.deepEqual([co.credit, co.statut], [ttc, 'a-prouver']); assert.match(ch[0].raison, re); assert.equal(co.raison, ch[0].raison); };

test('ancienne mise en page, sans mois imprimé, payée au centime : tout relié, sans raison', () => {
  const { od, ch, co, f } = faire(); assert.equal(od.statut, 'reliee'); assert.deepEqual(ch.map((x) => [x.debit, x.credit, x.statut, x.raison]), [[T, 0, 'reliee', null]]); assert.deepEqual([co.debit, co.credit, co.statut, co.raison], [0, T, 'reliee', null]);
  assert.deepEqual([f.ecrites, f.ttc_ecrit, f.attendu], [1, T, 0]);
});

test('nouvelle mise en page : mois imprimé, références, titre d\'achat vide, frais répétés en tête : tout relié', () => {
  assert.equal(faire({ t: nouvelle(`mars ${AN}`) }).od.statut, 'reliee');
  assert.equal(faire({ t: nouvelle(`mars ${AN}`, [COM, CON, MEN, LIN]) }).od.statut, 'reliee'); // autre ordre
  assert.equal(faire({ t: nouvelle(`mars ${AN}`, [COM, CON, MEN, { ...LIN, nom: 'gestion de la buanderie et approvisionnement ménage' }]) }).od.statut, 'reliee');
});

test('achat après un saut de page : services reliés, achat à prouver, 467 relié pour le tout, total inchangé', () => {
  const ttc = T + ACHAT.ttc, { od, ch, co } = faire({ ttc, t: nouvelle(`mars ${AN}`, SERVICES, [ACHAT]) });
  assert.equal(od.statut, 'a-prouver'); assert.deepEqual(ch.map((x) => [x.debit, x.statut]), [[T, 'reliee'], [ACHAT.ttc, 'a-prouver']]); assert.match(ch[1].raison, /achat ou ligne hors de la liste/); assert.equal(ch[0].raison, null); assert.deepEqual([co.credit, co.statut], [ttc, 'reliee']);
  // un service imprimé sous le titre d'achat n'est pas cru
  const s = faire({ ttc: T + CON.ttc, t: nouvelle(`mars ${AN}`, SERVICES, [CON]) }); assert.deepEqual(s.ch.map((x) => [x.debit, x.statut]), [[T, 'reliee'], [CON.ttc, 'a-prouver']]);
});

test('liste fermée comparée en entier : libellé voisin ou suite inconnue = ligne à prouver', () => {
  for (const nom of ['Prestations de conciergerie travaux', 'Achat machine à laver ménage', 'Livraison de consommables et lampe']) {
    const x = l(nom, 500), ls = [COM, MEN, LIN, x], { ch } = faire({ t: ancienne(ls) }); assert.deepEqual(ch.map((c) => [c.debit, c.statut]), [[T - x.ttc, 'reliee'], [x.ttc, 'a-prouver']], nom); // inventé
  }
  const suite = ancienne([COM, MEN, LIN, CON], {}).replace(rangee(CON), `${rangee(CON)}\n et lampe`); assert.deepEqual(faire({ t: suite }).ch.map((c) => c.statut), ['reliee', 'a-prouver']);
  // suite manquante : « buanderie et approvisionnement » seul n'est pas le service entier
  assert.deepEqual(faire({ t: ancienne().replace('\n ménage', '') }).ch.map((c) => [c.debit, c.statut]), [[T - LIN.ttc, 'reliee'], [LIN.ttc, 'a-prouver']]);
  // texte au-dessus de la ligne : il peut être le début du libellé de celle du dessous
  assert.deepEqual(faire({ t: ancienne().replace(rangee(MEN), ` Achat lave-linge\n${rangee(MEN)}`) }).ch.map((c) => [c.debit, c.statut]), [[T - MEN.ttc, 'reliee'], [MEN.ttc, 'a-prouver']]);
  assert.deepEqual(faire({ t: ancienne([l('Lampe', 100), l('Vase', 200)]), ttc: 360 }).ch.map((c) => [c.debit, c.statut]), [[360, 'a-prouver']]); // inventé
});

test('ménage et débours : prouvé seulement au forfait par passage (plusieurs unités au même prix), sinon débours à justifier', () => {
  assert.equal(faire({ t: ancienne([COM, { ...MEN, base: '4 unité', pu: 1250 }, { ...LIN, base: '4 unités', pu: 250 }, CON]) }).od.statut, 'reliee'); // inventé
  assert.equal(faire({ t: ancienne([COM, { ...MEN, base: '4 unités', pu: 1250 }, CON]), ttc: T - LIN.ttc }).od.statut, 'reliee'); // inventé, sans buanderie ce mois-là
  assert.deepEqual(faire({ t: ancienne([COM, { ...MEN, base: '1 unité', pu: 5000 }, CON]), ttc: T - LIN.ttc }).ch.map((c) => [c.debit, c.statut]), [[T - LIN.ttc - MEN.ttc, 'reliee'], [MEN.ttc, 'a-prouver']]); // inventé, sans buanderie
  for (const x of [{ base: '1 unité', pu: 5000 }, { base: '4 unités', pu: 1251 }, { base: '10 %', pu: 50000 }, { base: '2,5 unités', pu: 2000 }, { base: '4 unités', pu: 1250 }]) assert.deepEqual(faire({ t: ancienne([COM, { ...MEN, ...x }, LIN, CON]) }).ch.map((c) => [c.debit, c.statut]), [[T - MEN.ttc, 'reliee'], [MEN.ttc, 'a-prouver']], x.base); // inventé
});

test('somme, totaux ou taux qui ne tombent pas juste : facture entière à prouver', () => {
  const reduit = [COM, MEN, LIN, l('Livraison de consommables', 5000, 10)]; assert.equal(faire({ t: ancienne(reduit), ttc: ttcDe(reduit) }).od.statut, 'reliee'); // inventé
  douteuse({ t: ancienne(SERVICES, { total: T + 1 }), ttc: T + 1 }, /somme des lignes/); douteuse({ ttc: T + 5 }, /total imprimé/); // inventé
  douteuse({ t: `${ancienne()}\n Total TTC   1,00 €` }, /total imprimé/); // inventé
  douteuse({ t: ancienne(SERVICES, { tva: 7 }) }, /récapitulatif/); // inventé
  const faux = l('Livraison de consommables', 500, 20, 603); douteuse({ t: ancienne([COM, MEN, LIN, faux]), ttc: T + 3 }, /taux/); // inventé
  const exonere = l('Ménage et débours', 5000, null, 5001); douteuse({ t: ancienne([COM, exonere, LIN, CON]), ttc: T + 1 }, /taux/); // inventé
  const deux = l('Livraison de consommables', 500, 20, 602); assert.equal(faire({ t: ancienne([COM, MEN, LIN, deux]), ttc: T + 2 }).od.statut, 'reliee'); // arrondi inventé
  douteuse({ t: ancienne([COM, MEN, LIN, l('Livraison de consommables', 500, 33)]), ttc: ttcDe([COM, MEN, LIN, l('x', 500, 33)]) }, /taux/); // inventé
});

test('remise, avoir, ligne à montant non reconnue : facture entière à prouver', () => {
  for (const x of [' Remise    -10,00 €', ' Remise exceptionnelle 10 %', ' Livraison de consommables   2 unités   5,00 €   5,00 €   20%', ' Avoir   2 unités   -5,00 €   -5,00 €   20%   -6,00 €']) douteuse({ t: ancienne(SERVICES, { plus: [x] }) }, /non reconnue/); // inventé
});

test('même service imprimé deux fois : deux lignes comptées', () => { const ls = [...SERVICES, CON]; assert.equal(faire({ t: ancienne(ls), ttc: ttcDe(ls) }).od.statut, 'reliee'); douteuse({ t: ancienne(ls, { total: T }) }, /somme des lignes/); });

test('texte absent, incomplet, tronqué, lu par OCR, sans tableau : raisons d\'avant gardées, à prouver', () => {
  const avant = /^facture de la conciergerie, paiement à prouver ; mois lu dans le nom du fichier ; ménage, fournitures/;
  for (const textes of [{}, null, undefined, { [sha(3)]: null }, { [sha(3)]: texte(ancienne(), { complet: false }) }, { [sha(3)]: texte(ancienne(), { tronque: true }) }, { [sha(3)]: texte(ancienne(), { origine: 'ocr' }) }, { [sha(3)]: { ...texte(''), texte: 5 } }, { [sha(3)]: texte('rien') }]) douteuse({ e: { textes } }, avant);
});

test('mois : imprimé et égal au fichier, sinon émission près de la fin du mois nommé', () => {
  for (const m of [`avril ${AN}`, `mars ${AN - 1}`, `brumaire ${AN}`]) douteuse({ t: nouvelle(m) }, /mois imprimé/);
  douteuse({ t: `${nouvelle(`mars ${AN}`)}\n  Facture de prestation - avril ${AN} - x` }, /mois imprimé/);
  const le = (date) => ({ lignes: [facture(3, '03', T, { date })], banque: [paie(1, `${AN}-04-20`, -T)] });
  for (const d of ['03-28', '03-31', '04-04', '04-10']) assert.equal(faire(le(`${AN}-${d}`)).od.statut, 'reliee', d);
  for (const d of ['03-05', '03-27', '04-11']) douteuse(le(`${AN}-${d}`), /loin de la fin du mois/);
  assert.equal(faire({ ...le(`${AN}-03-05`), t: nouvelle(`mars ${AN}`) }).od.statut, 'reliee'); // mois imprimé : la date ne sert plus
});

test('référence, libellé ou titre qui nomme un autre mois, une autre année ou un autre bien', () => {
  const avec = (ref) => ({ t: nouvelle(`mars ${AN}`, [COM, { ...MEN, ref }, LIN, CON]) });
  assert.equal(faire(avec('  Référence: LIVRAISON-CONSOMMABLES')).od.statut, 'reliee');
  douteuse(avec('  Référence: REGUL FEVRIER'), /autre mois/); douteuse(avec(`  Régularisation ${AN - 1}`), /autre mois/); douteuse(avec('  Référence: LYON'), /autre bien/); douteuse({ t: nouvelle(`mars ${AN}`, SERVICES, [], { suite: 'ZZZ - Lyon - Dupin' }) }, /autre bien/);
  assert.equal(faire(avec('  Référence: MARS')).ch[1].statut, 'a-prouver'); // référence inconnue : la ligne seule
  // un autre client ou un autre logement : le titre change d'une facture à l'autre
  const f4 = facture(4, '04', T), deux = (suite) => ({ lignes: [facture(3, '03', T), f4], banque: [paie(1, `${AN}-03-30`, -T), paie(2, `${AN}-08-05`, -1)], textes: { [sha(3)]: texte(nouvelle(`mars ${AN}`)), [sha(4)]: texte(nouvelle(`avril ${AN}`, SERVICES, [], { suite })) } }); // inventé
  assert.equal(faire(deux('ZZZ - T9 Lune - Dupin')).od.statut, 'reliee'); douteuse(deux('ZZZ - T3 Soleil - Durand'), /titres différents/);
});

test('paiement absent, d\'un autre montant, double ou possible pour deux factures : à prouver', () => {
  const non = /paiement non trouvé ou non unique/;
  douteuse({ banque: [] }, non); douteuse({ banque: [paie(1, `${AN}-04-05`, -T - 1)] }, non); douteuse({ plus: [paie(2, `${AN}-04-08`, -T)] }, non); douteuse({ banque: [paie(1, `${AN}-08-05`, -T)] }, non);
  const { r } = faire({ lignes: [facture(3, '03', T), facture(4, '04', T)], banque: [paie(1, `${AN}-05-05`, -T)], textes: { [sha(3)]: texte(ancienne()), [sha(4)]: texte(ancienne()) } }); assert.deepEqual(r.od.map((x) => x.statut), ['a-prouver', 'a-prouver']);
});

test('argent rendu : somme reçue de la conciergerie, ou crédit du même montant sans son nom', () => {
  douteuse({ plus: [paie(2, `${AN}-11-05`, 5)] }, /somme reçue/); // inventé
  const rendu = (date, montant = T) => ({ plus: [paie(2, date, montant, AUTRE, 'RETOUR VIREMENT')] });
  douteuse(rendu(`${AN}-04-05`), /rendu/); douteuse(rendu(`${AN}-06-30`), /rendu/); for (const o of [rendu(`${AN}-04-04`), rendu(`${AN}-09-30`), rendu(`${AN}-04-09`, T + 1)]) assert.equal(faire(o).od.statut, 'reliee');
  const { e } = { e: base(rendu(`${AN}-04-09`)) }; e.classement = e.classement.slice(0, 1); assert.equal(ecrituresConciergerie(e).od[0].statut, 'a-prouver'); // crédit pas encore classé : vu dans la banque
});

test('réserves de fond gardées ; pièce jamais notée : même règle', () => {
  const f = facture(3, '03', T), avec = (x) => ({ e: { pieces: [piece(3, f, x)] } });
  douteuse({ e: { biensQuotePart: ['Courbevoie'] } }, /^part privée/); douteuse({ e: { biensQuotePart: null } }, /quote-part non fournis/); douteuse(avec({ date: `${AN}-03-29` }), /date de la pièce différente/); douteuse(avec({ periode_du: `${AN - 1}-12-15`, periode_au: `${AN}-03-31` }), /période à répartir/);
  assert.equal(faire({ e: { pieces: [] } }).od.statut, 'reliee'); douteuse({ e: { pieces: [], biensQuotePart: ['Courbevoie'] } }, /^part privée/); douteuse({ e: { pieces: [], biensQuotePart: null } }, /quote-part non fournis/);
});

test('à-nouveaux : dette d\'un autre montant sans effet, même montant ou ouverture non lue = à prouver', () => {
  const o = (compte, credit) => ({ e: { ouvertures: [{ compte, debit: 0, credit }] } });
  assert.equal(faire(o('401000', T + 1)).od.statut, 'reliee'); assert.ok(faire(o('401000', T + 1)).f.raisons.some((x) => /à-nouveaux/.test(x))); douteuse(o('408000', T), /à-nouveaux/); douteuse({ e: { ouvertures: null } }, /à-nouveaux/); assert.equal(faire(o('512000', T)).od.statut, 'reliee');
});

test('débit de la conciergerie classé ailleurs : raison de famille gardée ; ordre des entrées sans effet ; paiement sans facture au 467', () => {
  const o = { plus: [paie(2, `${AN}-07-05`, -44, AUTRE), paie(3, `${AN}-01-05`, -77)] }, { f, od } = faire(o); assert.ok(f.raisons.some((x) => /hors de son compte/.test(x))); assert.equal(od.statut, 'reliee'); assert.equal(f.paiements_sans_facture.length, 1); // inventé
  const e = base(o), x = ecrituresConciergerie(e); assert.deepEqual(ecrituresConciergerie({ ...e, banque: [...e.banque].reverse(), classement: [...e.classement].reverse(), textes: Object.fromEntries(Object.entries(e.textes).reverse()) }).od, x.od);
});

test('lecteur : jamais une exception, lecteur inconnu refusé, somme toujours égale au total', () => {
  for (const t of [null, undefined, {}, texte(null), texte('\f\n'), texte(ENTETE)]) assert.ok(lireLignes('cleerz', t).raison);
  assert.ok(lireLignes('autre', texte(ancienne())).raison); assert.ok(lireLignes('mois', texte(ancienne())).raison);
  const x = lireLignes('cleerz', texte(nouvelle(`mars ${AN}`, SERVICES, [ACHAT]))); assert.equal(x.raison, null); assert.equal(x.lignes.reduce((s, y) => s + y.ttc, 0), x.total); assert.equal(x.mois, `${AN}-03`); assert.deepEqual(x.lignes.map((y) => y.service), [true, true, true, true, false]);
});
