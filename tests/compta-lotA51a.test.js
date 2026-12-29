// Lot A51a (action 51, 23/12/2026) : un test par règle de classement de la location meublée, bloquant en recette.
// Tableau règle ↔ test : tests/regles-classement.json ; constructeur d'exemples et comparaison : tests/aide-regles.js.
// Tout est lu dans le dépôt : libellés inventés, ou construits depuis la configuration à l'exécution (jamais affichés).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classer } from '../compta/preuves/classement.js';
import { jeuClassement } from '../compta/faits/classement.js';
import { exemples, exemplesDe, ecarts, effetRendu } from './aide-regles.js';

const lire = (/** @type {string} */ f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const CFG = JSON.parse(lire('config/classement.json')), TABLEAU = JSON.parse(lire('tests/regles-classement.json')), SOURCES = JSON.parse(lire('config/intermediaires.json')).sources;
const BANQUES = [...new Set(CFG.regles.flatMap((/** @type {any} */ r) => r.comptes || []))].sort().concat('AUTRE');
const copie = (/** @type {any} */ x) => structuredClone(x);
// un motif illisible est dit par son identifiant seul (premier test) ; les suivants s'arrêtent ici, sans recopier le motif
const illisibles = CFG.regles.filter((/** @type {any} */ r) => { try { new RegExp(r.libelle, 'i'); exemples(r.libelle); return false; } catch { return true; } }).map((/** @type {any} */ r) => r.id);
if (illisibles.length) throw new Error(`config/classement.json : motif illisible, ou inconnu du constructeur d'exemples : ${illisibles.join(', ')}`);
const regle = (/** @type {string} */ id, cfg = CFG) => cfg.regles.find((/** @type {any} */ r) => r.id === id);
const rendue = (/** @type {string} */ libelle, sens = 'debit', compte = 'CA', cfg = CFG) => classer({ compte, montant: sens === 'debit' ? -100 : 100, libelle }, cfg);
/** exemple d'une règle construit à l'exécution : jamais un nom ni un numéro de contrat écrit ici */
const ex = (/** @type {string} */ id, rang = 0) => exemplesDe(regle(id), TABLEAU)[rang];

test('A51a : chaque règle de config/classement.json a sa ligne au tableau, dans le même ordre, et chacun de ses exemples la rend sur ses banques et dans son sens', () => {
  const e = ecarts(CFG, TABLEAU, BANQUES);
  assert.equal(e.length, 0, `\n${e.join('\n')}`);
  for (const c of [...TABLEAU.contextes, ...TABLEAU.cachees]) assert.ok(String(c.raison || '').length >= 15, `${c.regle} n° ${c.rang} sans raison`);
  assert.ok(TABLEAU.regles.length >= 66, 'aucune règle perdue');
});

test('A51a : toute règle ajoutée, retirée, changée ou déplacée est vue (rejoué sur une copie de la configuration)', () => {
  const change = (/** @type {string} */ id, /** @type {(r: any) => void} */ f) => (/** @type {any} */ c) => f(regle(id, c));
  const motif = (/** @type {string} */ id, /** @type {string} */ de, /** @type {string} */ par) => change(id, (r) => { assert.ok(r.libelle.includes(de), `${id} : essai périmé`); r.libelle = r.libelle.replace(de, par); });
  const deplace = (/** @type {string} */ id, /** @type {string | null} */ avant) => (/** @type {any} */ c) => {
    const [r] = c.regles.splice(c.regles.findIndex((/** @type {any} */ x) => x.id === id), 1);
    c.regles.splice(avant ? c.regles.findIndex((/** @type {any} */ x) => x.id === avant) : c.regles.length, 0, r);
  };
  /** @type {[string, (c: any) => void, RegExp][]} */ const pannes = [
    ['règle ajoutée', (c) => c.regles.push({ id: 'nouvelle', libelle: 'zorglub', categorie: { type: 'perso', raison: 'x' }, source: 'x' }), /^règle nouvelle sans test ; .*"id":"nouvelle"/],
    ['règle retirée', (c) => { c.regles = c.regles.filter((/** @type {any} */ r) => r.id !== 'cfe'); }, /^ligne du tableau sans règle : cfe$/],
    ['compte du plan', change('cfe', (r) => { r.categorie.compte = '635800'; }), /^règle cfe changée \(effet\)/],
    ['bien', change('sfr-box', (r) => { r.categorie.bien = 'courbevoie'; }), /^règle sfr-box changée \(effet\)/],
    ['type', change('loyer-fci', (r) => { r.categorie = { type: 'perso', raison: 'x' }; }), /^règle loyer-fci changée \(effet\)/],
    ['sens retiré', change('cfe', (r) => { delete r.sens; }), /^règle cfe changée \(sens\)/],
    ['banque retirée', change('sfr-box', (r) => { delete r.comptes; }), /^règle sfr-box changée \(comptes\)/],
    ['contrat du loyer', change('loyer-chelsy', (r) => { delete r.contrat; }), /^règle loyer-chelsy changée \(contrat\)/],
    ['clé inconnue', change('cfe', (r) => { r.categorie.taux = 1; }), /^règle cfe : clé inconnue du tableau : taux/],
    ['banques en un mot', change('interne', (r) => { r.comptes = 'toutes'; }), /^règle interne : banques écrites autrement qu'en liste$/],
    ['liste de banques vide', change('interne', (r) => { r.comptes = []; }), /^règle interne : banques écrites autrement qu'en liste$/],
    ['sens inconnu', change('interne', (r) => { r.sens = 'les deux'; }), /^règle interne : sens écrit autrement/],
    ['motif illisible', change('interne', (r) => { r.libelle += '|('; }), /^règle interne : motif illisible$/],
    ['enseigne remplacée', motif('bricolage', 'ikea', 'alinea'), /^règle bricolage changée \(motif\)/],
    ['numéro de contrat', motif('axa-arles', '7', '8'), /^règle axa-arles changée \(motif\)/],
    ['limite de mot retirée', motif('bricolage', '\\baction\\b', 'action'), /^règle bricolage changée \(motif\)/],
    ['accent retiré', motif('pret-arles', '[êe]', 'ê'), /^règle pret-arles changée \(exemples, motif\)/],
    ['suite libre retirée', motif('loyer-fci', '.*', ''), /^règle loyer-fci changée \(motif\)/],
    ['branche ajoutée', motif('amazon', 'AMZN', 'AMZN|zorglub'), /^règle amazon changée \(exemples, motif\)/],
    ['axa-autres avant axa-arles', deplace('axa-autres', 'axa-arles'), /^ordre des règles changé/],
    ['societe avant loyer-fci', deplace('societe', 'loyer-fci'), /^ordre des règles changé/],
    ['interne avant loyer-fci', deplace('interne', 'loyer-fci'), /^ordre des règles changé/],
    ['carte-a-piece avant sfr-box', deplace('carte-a-piece', 'sfr-box'), /^ordre des règles changé/],
    ['interne-poste-annexe en dernier', deplace('interne-poste-annexe', null), /^ordre des règles changé/],
    ['quote-part prouvée', (c) => { c.quotesParts['saint-maurice'] = { num: 1, den: 2 }; }, /l'état de la quote-part « saint-maurice » a changé ; changer la ligne seulement après la preuve/]
  ];
  for (const [nom, panne, attendu] of pannes) {
    const c = copie(CFG); panne(c);
    const e = ecarts(c, TABLEAU, BANQUES);
    assert.ok(e.some((x) => attendu.test(x)), `${nom} : pas vu (${e.length} écart(s))`);
  }
  // effet rendu par classer() comparé au tableau dans chaque sens et sur chaque banque
  for (const [id, champ] of [['pret-arles', 'pret'], ['booking', 'source'], ['interne-poste-annexe', 'jambe'], ['cfe', 'compte'], ['edf-bred', 'compte']]) {
    const t = copie(TABLEAU), c = copie(CFG);
    t.regles.find((/** @type {any} */ x) => x.id === id).effet[champ] = 'zorglub';
    regle(id, c).categorie[champ] = 'zorglub'; // tableau et configuration d'accord : aucun écart
    assert.deepEqual(ecarts(c, t, BANQUES), [], id);
    let lectures = 0;
    const k = regle(id, c).categorie, juste = k[champ];
    // classement qui se trompe d'effet : valeur juste quand le tableau est comparé, fausse ensuite
    Object.defineProperty(k, champ, { enumerable: true, get: () => (lectures++ < 1 ? juste : 'autre') });
    assert.ok(ecarts(c, t, BANQUES).some((x) => x.startsWith(`règle ${id} : effet rendu différent du tableau`)), `${id} : effet faux pas vu`);
  }
  // liste des exemples cachés fermée dans les deux sens, contexte manquant dit
  const moins = copie(TABLEAU); const [ote] = moins.cachees.splice(0, 1);
  assert.match(ecarts(CFG, moins, BANQUES)[0], new RegExp(`^exemple caché par une règle placée avant : ${ote.regle} n° ${ote.rang}`));
  const plus = copie(TABLEAU); plus.cachees.push({ regle: 'cfe', rang: 0, sens: 'debit', banques: 'toutes', par: 'tf', raison: 'inventé' });
  assert.deepEqual(ecarts(CFG, plus, BANQUES), ["exemple caché qui ne l'est plus : cfe n° 0, debit, pris par tf"]);
  const nu = copie(TABLEAU); nu.contextes = [];
  assert.match(ecarts(CFG, nu, BANQUES)[0], /ne convient pas à son motif/);
});

test('A51a : constructeur d\'exemples : une chaîne par branche ; écriture inconnue = erreur, jamais une branche oubliée', () => {
  assert.deepEqual(exemples('ab|c(d|e)f'), ['ab', 'cdf', 'cef']);
  assert.deepEqual(exemples('^caf[ée]?\\b x*y+$'), ['café y', 'cafe y', 'caf y']);
  assert.deepEqual(exemples('a(?! b)|\\d{3}|(?:u|v)w'), ['a', '111', 'uw', 'vw']);
  assert.deepEqual(exemples('\\[x : [^\\]]+\\] \\|'), ['[x : x] |']);
  for (const m of ['a{2,3}', '(?=a)b', '(?<=a)b', 'a+?', '[a-z]', '\\p', '(a', 'a)', '\\1', '*a', 'a**']) assert.throws(() => exemples(m), /écriture de motif inconnue/, m);
});

// [libellé inventé, sens, banque, règle attendue (null = aucune, donc « à prouver »)] : résultat RÉEL du 23/12/2026, écrit à la main,
// même quand il surprend (surprises listées dans docs/lots/LOT-A51a-relecture.md) ; [id] = suivi d'un exemple de cette règle
/** @type {[string, 'debit' | 'credit', string, string | null][]} */
const LIBELLES = [
  // presque pareils
  ['Carte Boulangerie Dupont', 'debit', 'CA', 'bricolage'], ['Carte BOULANGER', 'debit', 'CA', 'bricolage'], ['abricot fruits', 'debit', 'CA', 'bricolage'], ['Allainville peage', 'debit', 'CA', 'bricolage'],
  ['satisfaction client', 'debit', 'CA', null], ['contribution', 'debit', 'CA', null], ['Carte ACTION 12', 'debit', 'CA', 'bricolage'],
  ['Amazon Prime', 'debit', 'CA', 'vie-cartes'], ['AMZN Prime', 'debit', 'CA', 'amazon'], ['AMAZON  PRIME', 'debit', 'CA', 'amazon'], ['AMAZON EU SARL', 'debit', 'CA', 'amazon'],
  ['Carte SFR paiement', 'debit', 'CA', 'vie-cartes'], ['Prlv SFR paiement', 'debit', 'CA', 'sfr-box'], ['Prlv SFR DIGITAL MOBI 1', 'debit', 'CA', 'sfr-box'], ['SFR DIGITAL MOBI', 'debit', 'CA', 'carte-a-piece'],
  ['Prlv SFR', 'debit', 'CA', 'sfr-box'], ['Prlv SFR', 'debit', 'SG', null], ['Carte Café de Paris', 'debit', 'CA', null], ['Carte CAFE de Paris', 'debit', 'CA', 'vie-cartes'], ['Cafés du coin', 'debit', 'CA', 'vie-cartes'],
  ['Restaurant Dupont', 'debit', 'CA', null], ['Carte RESTAU Dupont', 'debit', 'CA', 'vie-cartes'], ['Basic Fit', 'debit', 'CA', 'vie-cartes'], ['Basic Fit', 'credit', 'CA', 'abonnements'],
  ['CHEQUE 12', 'debit', 'SG', 'cheque-sg'], ['CHEQUE 12', 'debit', 'LCL', null], ['N26', 'debit', 'N26', 'n26-frais'], ['Virement 12', 'debit', 'CA', 'carte-a-piece'], ['Magasin inconnu', 'debit', 'CA', null],
  // impôts, assurances, énergie, plateformes, sociétés : l'effet compte dans le résultat
  ['Impôt Cfe', 'debit', 'CA', 'cfe'], ['Impot Tf', 'debit', 'CA', 'tf'], ['Impôt Th', 'debit', 'CA', 'th'], ['Impôt Theatre', 'debit', 'CA', null], ['IMPOT PAS', 'debit', 'CA', 'ir'], ['Prlv AXA', 'debit', 'CA', 'axa-autres'], ['Prlv AXA', 'debit', 'SG', null],
  ['Electricité De France', 'debit', 'CA', 'edf-ca'], ['edf clients particuliers', 'debit', 'BRED', 'edf-bred'], ['DE: ACCM EAU', 'debit', 'SG', 'eau-arles'], ['DE: ACCM EAU', 'credit', 'SG', 'eau-arles'], ['DE: ACCM EAU', 'debit', 'CA', null], ['PRLV SEPA Matera', 'debit', 'LCL', 'copro-mtv'], ['Règlement Assu. Caae Prêt', 'debit', 'CA', 'assur-pret-caae'], ['edf clients particuliers', 'debit', 'CA', null], ['Prlv Orange SA | Votre abonnement internet', 'debit', 'CA', 'orange'], ['Prlv Orange SA', 'debit', 'CA', null],
  ['02.01 Intérêts Dat Prog', 'credit', 'CA', 'interets-placement'], ['02.01 Intérêts Dat Prog', 'debit', 'CA', 'epargne'], ['VIR RECU 1S | DE: SPS BETTING FRANCE | REF: 1', 'credit', 'SG', 'operateur-agree-recu'], ['VIR RECU 1S | DE: M DUPONT PAUL | MOTIF: DE: SPS BETTING FRANCE', 'credit', 'SG', 'epargne'],
  ['VIR RECU 1S | DE: S.A.S. CLEERZ | MOTIF: mars', 'credit', 'SG', 'cleerz-recu'], ['VIR RECU 1S | DE: M DUPONT PAUL | MOTIF: cleerz', 'credit', 'SG', 'proches'], ['VIR RECU 1S | DE: S.A.S. CLEERZ | MOTIF: mars', 'debit', 'SG', 'cleerz'],
  ['BOOKING.COM B.V.', 'credit', 'CA', 'booking'], ['BOOKING.COM B.V.', 'debit', 'CA', null], ['Airbnb Payments', 'credit', 'CA', 'airbnb'], ['VRBO', 'credit', 'CA', 'abritel'], ['TENUE DE COMPTE', 'debit', 'CA', 'frais-banque'],
  // avoirs, rejets et remboursements au crédit : jamais classés par une règle du débit
  ['Avoir IKEA', 'credit', 'CA', null], ['Remboursement Electricité De France', 'credit', 'CA', null], ['Regularisation PRLV SEPA Matera', 'credit', 'LCL', null], ['Degrevement Impôt Tf', 'credit', 'CA', null], ['Rejet Prlv SFR', 'credit', 'CA', null],
  ['Rejet Prlv SFR DIGITAL MOBI', 'credit', 'CA', 'carte-a-piece'], ['Avoir AMAZON EU SARL', 'credit', 'CA', 'amazon'], ['Rejet [pret-arles]', 'credit', 'CA', 'pret-arles'], ['RETRAIT DAB', 'credit', 'CA', null],
  // deux règles conviennent : la première gagne
  ['Prlv AXA [axa-arles]', 'debit', 'CA', 'axa-arles'], ['Prlv AXA [axa-cbv]', 'debit', 'CA', 'axa-cbv'], ['Prlv AXA [axa-mtv]', 'debit', 'CA', 'axa-mtv'], ['[poste annexe : livret] | VIR SEPA [interne]', 'credit', 'BRED', 'interne-poste-annexe'],
  ['[pret-lh]', 'debit', 'LCL', 'pret-lh'], ['[pret-mtv]', 'debit', 'LCL', 'pret-mtv'], ['PRET IMMOBILIER ECH 01/01', 'debit', 'LCL', 'pret-lcl-autre'], ['PRET IMMOBILIER ECH 01/01 | DOSSIER NO 1200000000001001', 'debit', 'LCL', 'pret-mtv'], ['PRET IMMOBILIER ECH 01/01 | DOSSIER NO 1234567890001002', 'debit', 'LCL', 'pret-lcl-autre'],
  ['DE: S.A.R.L. FCI | DATE | MOTIF: loyer', 'credit', 'CA', 'loyer-fci'], ['DE: S.A.R.L. FCI | DATE', 'credit', 'CA', 'societe'], ['VIR loyer DE: S.A.R.L. FCI | DATE', 'credit', 'CA', 'societe'],
  // lot lignes-lmnp-2026-1 : règles ajoutées à la fin
  ['Intérêts i 1* | t.e.g 20%', 'debit', 'BRED', 'frais-banque-2'], ['Intérêts bancaires', 'debit', 'BRED', null], ["Frais attestation d'intérêts i 1", 'debit', 'BRED', 'frais-attestation'], ['GAB DAB PARIS', 'debit', 'N26', 'dab-2'], ['GAB DAB PARIS', 'credit', 'N26', null],
  ['DE: PayPal Europe S.a.r.l.', 'debit', 'SG', 'paypal-prlv-2'], ['Prlv Ohm Energie | Echeancier', 'debit', 'CA', 'energie-a-lire'], ['Prlv Orange SA | Votre abonnement fibre', 'debit', 'CA', 'orange-fibre'], ['Prlv Orange SA | Votre abonnement fibre', 'debit', 'SG', null],
  ['CARTE X1 01/02 CENTRAKOR', 'debit', 'SG', 'equipement-2'], ['CARTE X1 01/02 CENTRAKOR', 'credit', 'SG', null], ['PRICELABSINC*DYNA', 'debit', 'SG', 'outils-en-ligne'], ['VIR PERM | POUR: x | MOTIF: parc', 'debit', 'SG', 'virements-autre-compte'], ['VIR PERM | POUR: x | MOTIF: parcelle', 'debit', 'SG', null],
  ['UBER', 'credit', 'N26', 'remboursements-2'], ['UBER', 'debit', 'N26', 'vie-cartes-2'], ['SERVICE NAVIGO', 'debit', 'N26', 'vie-cartes-3'], ['SERVICE NAVIGO', 'credit', 'N26', null], ['CARTE X1 01/02 BISTROT', 'debit', 'SG', 'vie-cartes-3'], ['REMPLACEMENT DE LA CARTE | CARTE N° X1', 'debit', 'SG', 'frais-banque-2'], ['CARTE X1 01/02 YM', 'debit', 'SG', 'commercants-muets'], ['CARTE X1 01/02 GARAGE YM', 'debit', 'SG', null],
  // pied de page collé : lu avant, jamais après ; accents décomposés : aucune règle (le robot les recompose avant de classer)
  ['Prlv SFR | Page 1 / 3 | IKEA', 'debit', 'CA', 'sfr-box'], ['Magasin inconnu | Page 1 / 3 | IKEA', 'debit', 'CA', null], ['Impôt Cfe'.normalize('NFD'), 'debit', 'CA', null]
];

test('A51a : libellés écrits à la main (presque pareils, crédits, deux règles, pied de page, accents) : résultat figé', () => {
  LIBELLES.forEach(([brut, sens, banque, attendue], n) => {
    const libelle = brut.replace(/\[([a-z0-9-]+)\]/g, (_t, id) => ex(id));
    assert.equal(rendue(libelle, sens, banque).regle, attendue, `cas n° ${n} (règle attendue : ${attendue})`);
  });
  assert.equal(classer({ compte: 'CA', montant: 0, libelle: 'Prlv SFR' }, CFG).regle, null, 'montant nul lu comme un crédit');
});

test('A51a : quote-part sans taux prouvé : pièce attendue, jamais 100 % en location meublée ; seulement les règles nommées', () => {
  const qp = CFG.regles.filter((/** @type {any} */ r) => r.categorie.quotePart);
  assert.deepEqual(qp.map((/** @type {any} */ r) => r.id).sort(), ['copro-stm', 'edf-bred']);
  for (const r of qp) {
    const banque = (r.comptes || BANQUES)[0], part = r.categorie.quotePart;
    const avec = (/** @type {any} */ q) => { const c = copie(CFG); c.quotesParts[part] = q; return rendue(ex(r.id), 'debit', banque, c); };
    const ici = rendue(ex(r.id), 'debit', banque);
    assert.equal(ici.regle, r.id);
    assert.equal(ici.categorie.type, 'piece', r.id);
    assert.deepEqual([ici.categorie.lmnp.compte, ici.categorie.lmnp.bien], [r.categorie.compte, r.categorie.bien], r.id);
    assert.equal(avec({ num: 1, den: 2 }).categorie.type, 'lmnp', r.id);
    for (const q of [{ taux: 0 }, { taux: -1 }, { taux: 2 }, { taux: null }, { num: 3, den: 2 }]) assert.equal(avec(q).categorie.type, 'piece', `${r.id} ${JSON.stringify(q)}`);
  }
});

test('A51a : 0 ligne de banque classée hors du tableau : jeu « classement » comparé au tableau, jamais à classer()', () => {
  const attendues = new Map(TABLEAU.regles.map((/** @type {any} */ x) => [x.id, x]));
  const cachees = new Map(TABLEAU.cachees.filter((/** @type {any} */ x) => x.sens === 'debit' || attendues.get(x.regle).sens === 'credit').map((/** @type {any} */ x) => [`${x.regle}|${x.rang}`, x.par]));
  // effet lu au tableau : une quote-part non prouvée attend sa pièce, sans compte ni bien
  const effet = (/** @type {any} */ t) => { const x = effetRendu(t); return [x.type, x.compte || null, x.bien || null]; };
  /** @type {any[]} */ const journal = [];
  /** @type {any[]} */ const but = [];
  for (const r of CFG.regles) exemplesDe(r, TABLEAU).forEach((libelle, rang) => {
    but.push(cachees.get(`${r.id}|${rang}`) || r.id);
    journal.push({ compte: (r.comptes || ['CA'])[0], releve: 'e1', rang: journal.length + 1, date: '2025-05-05', montant: r.sens === 'credit' ? 100 : -100, libelle });
  });
  journal.push({ compte: 'CA', releve: 'e1', rang: journal.length + 1, date: '2025-05-05', montant: -100, libelle: 'Magasin inconnu' });
  const envoi = journal.map((l, i) => {
    const t = attendues.get(but[i]), [type, pcg, bien] = t ? effet(t) : [null, null, null];
    return { id: `${l.compte}|e1|${l.rang}#0`, compte: l.compte, date: l.date, montant: l.montant, libelle: l.libelle, regle: t ? t.id : null, type, pcg, bien };
  });
  const calcul = (/** @type {any[]} */ lignes) => jeuClassement(2025, { lignes, journal, cfg: CFG, sources: SOURCES }, new Date('2025-12-20T10:00:00.000Z')).jeu[1];
  const j = calcul(envoi), parId = new Map(j.lignes.map((/** @type {any} */ l) => [l.id, l]));
  assert.equal(j.lignes.length, journal.length);
  envoi.forEach((e, i) => {
    const l = parId.get(e.id), t = attendues.get(but[i]);
    if (!t) { assert.deepEqual([l.regle, l.statut], [null, 'a-prouver'], 'libellé inconnu'); return; }
    assert.deepEqual([l.regle, l.type, l.pcg, l.bien], [t.id, ...effet(t)], `${t.id}, ligne ${i}`);
    assert.equal(l.statut, effet(t)[0] === 'piece' ? 'piece-attendue' : 'classee', t.id);
  });
  assert.equal(j.lignes.filter((/** @type {any} */ l) => l.statut === 'classee' && !attendues.has(l.regle)).length, 0);
  // une ligne envoyée avec une autre règle que celle du tableau n'est jamais classée
  const faux = copie(envoi), n = but.indexOf('cfe');
  faux[n].regle = 'tf';
  const f = calcul(faux).lignes.find((/** @type {any} */ l) => l.id === faux[n].id);
  assert.deepEqual([f.regle, f.statut], ['cfe', 'a-prouver']);
});

test('A51a : chaque règle des juges de pièces et de liens a son test, présent, non sauté, qui la cite', () => {
  const attendues = [...Object.keys(JSON.parse(lire('config/raisons-liens.json')).regles).map((id) => `raisons-liens|${id}`), ...JSON.parse(lire('config/pieces-juge.json')).regles.map((/** @type {any} */ r) => `pieces-juge|${r.id}`)];
  assert.deepEqual(TABLEAU.juges.map((/** @type {any} */ x) => `${x.famille}|${x.id}`).sort(), attendues.sort(), 'règle de lien sans test, ou test sans règle');
  for (const x of TABLEAU.juges) {
    assert.match(x.fichier, /^tests\/compta-[\w-]+\.test\.js$/);
    const blocs = lire(x.fichier).split(/^(?=test[.(])/m).filter((b) => b.startsWith(`test('${x.test}', () => {`) || b.startsWith(`test('${x.test}', async () => {`));
    assert.equal(blocs.length, 1, `${x.id} : test introuvable, en double ou sauté dans ${x.fichier}`);
    assert.ok(blocs[0].includes(`'${x.id}'`) && /assert\./.test(blocs[0]) && !/\bt\.skip\(/.test(blocs[0]), `${x.id} : non vérifié par son test`);
  }
});
