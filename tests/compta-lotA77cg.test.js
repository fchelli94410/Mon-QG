// Lot A77cg (étape 77, c5 et g4, 24/12/2026) : chaque écriture d'un gérant ou de la conciergerie dit sa vraie pièce, chaque ligne à prouver porte ses causes.
// Un test au moins par cas de docs/lancements/LOT-A77cg.json. Libellés de forme réelle, noms et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { construireJournal } from '../compta/faits/journal.js';
import { VERSION_GERANT, faitsGerant, montantEcritA } from '../compta/faits/gerant.js';
import { CODES, bloque, causeDe, causesDe } from '../compta/preuves/causes.js';
import { placeDuFait, SANS_PIECE } from '../compta/preuves/piece-ecriture.js';
import { CONFIG_CONCIERGERIE, ecrituresConciergerie } from '../compta/preuves/journal-conciergerie.js';
import { CONFIG_GERANTS, ecrituresGerants, empreintesGerants } from '../compta/preuves/journal-gerants.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, G = req('../config/journal-gerants.json'), LISTE = req('../config/causes.json').codes;
const sha = (x) => createHash('sha256').update(x).digest('hex'), AN = 2031, PDF = sha('pdf'), M = 'baltard-montevrain', D = 'poulet-le-havre', REC = G.gerants[M].recapitulatif;
const doc = (o = {}) => ({ id: 'FICHIER-1', doc: `doc:${PDF}:${VERSION_GERANT}`, texte_sha: null, ...o }), fait = (pos, s = PDF) => `fait:gerant:${s}:o${pos}:${VERSION_GERANT}`;

test('liste commune : 19 codes, deux non bloquants ; code hors liste, liste vide ou sans référence : bloque', () => {
  assert.equal(Object.keys(LISTE).length, 19); assert.deepEqual(Object.keys(LISTE).filter((k) => LISTE[k].bloque === false).sort(), ['accepte-sans-piece', 'piece-seule']);
  for (const k of Object.keys(LISTE)) { assert.equal(typeof LISTE[k].bloque, 'boolean', k); assert.ok(LISTE[k].sens.length > 10, k); assert.ok(CODES.has(k)); }
  const n = { code: 'piece-seule', ref: 'a' };
  assert.equal(bloque([n]), false); assert.equal(bloque([n, { code: 'accepte-sans-piece', ref: 'a' }]), false);
  for (const x of [null, undefined, [], [n, { code: 'part-privee', ref: 'a' }], [{ code: 'constructor', ref: 'a' }], [{ code: 'piece-seule' }], [{ code: 'piece-seule', ref: '' }], [{ code: 'piece-seule', ref: '?' }], [null], 'piece-seule']) assert.equal(bloque(x), true, JSON.stringify(x));
});

test('causes : une par raison, sans double, dans l\'ordre ; texte non prévu = cause-inconnue ; réserve de réglage jugée entière ; loyer qui met en doute une charge', () => {
  assert.deepEqual(causesDe(['compte rendu du gérant, mois non prouvé payé : solde ; gardé', 'part privée à répartir', 'part privée à retirer au 31/12', null, ''], 'f1'), [{ code: 'paiement-non-trouve', ref: 'f1' }, { code: 'part-privee', ref: 'f1' }]);
  assert.equal(causeDe('phrase que personne n\'a prévue'), 'cause-inconnue'); assert.equal(causeDe('constructor'), 'cause-inconnue');
  assert.equal(causeDe('charge d\'un mois au loyer non prouvé (loyer rendu ou annulé : mois d\'origine non lu)'), 'remboursement-possible');
  assert.equal(causeDe('charge d\'un mois au loyer non prouvé (loyer du mois non écrit)'), 'controle-non-fait');
  for (const r of [...G.natures.map((n) => n.reserve), ...LMNP.comptes_pieces.couples.flatMap((c) => [c.reserve, c.raison_exclus])].filter(Boolean)) assert.notEqual(causeDe(r), 'cause-inconnue', r);
});

test('toutes les raisons écrites dans les fichiers des deux familles ont un code, jamais non bloquant', () => {
  const lire = (f) => readFileSync(new URL(`../compta/preuves/${f}`, import.meta.url), 'utf8'), vus = new Set();
  const chaine = /'((?:[^'\\\n]|\\.)*)'/g, dans = (texte, avant) => { for (const m of texte.matchAll(avant)) for (const x of m[1].matchAll(chaine)) vus.add(x[1].replace(/\\'/g, '\'')); };
  const mois = lire('journal-gerants-mois.js'); for (const f of ['doutesLoyer', 'doutesCharge']) dans(mois.slice(mois.indexOf(`export function ${f}`)).split('\n}')[0], /return ([^\n]*)/g);
  dans(lire('journal-gerants.js'), /(?:ecarter|lister)\(([^\n]*)/g); dans(lire('journal-gerants.js'), /const raison = (l\.classe[^\n]*\n[^\n]*)/g);
  dans(lire('journal-conciergerie.js'), /non: ([^\n]*)/g); dans(lire('compte-piece.js').split('export function comptePiece')[0], /(?:raison: |reserves\.push\()([^\n]*)/g);
  const lignes = lire('lignes-conciergerie.js'); dans(lignes, /const raison = ([\s\S]*?);\n/g); dans(lignes, /const raisons = \[([\s\S]*?)\]\.filter/g); dans(lignes, /inconnue = ([^\n]*)/g);
  const phrases = [...vus].filter((x) => x.length > 12 && / /.test(x)); assert.ok(phrases.length > 60, String(phrases.length));
  assert.deepEqual(phrases.filter((x) => causeDe(x) === 'cause-inconnue'), []); assert.deepEqual(phrases.filter((x) => !LISTE[causeDe(x)].bloque), []);
});

const PAGE = 'Titre\n\n  Loyer   600,00   600,00\nfin de page\n', TEXTE = `${PAGE}\fSuite   42,00\n\nAssurance   -13,80\n`; // inventé
const garde = (texte = TEXTE, o = {}) => ({ [PDF]: { texte, ...o } }), D1 = doc({ texte_sha: sha(TEXTE) });

test('page et ligne : comptées dans le texte lu, saut de page collé à la première ligne, montant à la position exacte', () => {
  const p = TEXTE.indexOf('42,00'); // inventé
  assert.deepEqual(placeDuFait(fait(p), 4200, [D1], garde()), { type: 'compte-rendu', doc: 'FICHIER-1', page: 2, ligne: 1 });
  assert.deepEqual(placeDuFait(fait(TEXTE.indexOf('-13,80')), 1380, [D1], garde()), { type: 'compte-rendu', doc: 'FICHIER-1', page: 2, ligne: 3 }); // inventé
  assert.deepEqual(placeDuFait(fait(TEXTE.lastIndexOf('600,00')), 60000, [D1], garde()), { type: 'compte-rendu', doc: 'FICHIER-1', page: 1, ligne: 3 }); // inventé
  assert.equal(montantEcritA(TEXTE, p), 4200); assert.equal(montantEcritA(TEXTE, p + 1), null); assert.equal(montantEcritA('x 1\u202f200,00', 2), 120000); // inventé
});

test('page et ligne jamais inventées : autre texte, texte absent ou coupé, position fausse, autre montant', () => {
  const nu = { type: 'compte-rendu', doc: 'FICHIER-1', page: null, ligne: null }, p = TEXTE.indexOf('42,00'); // inventé
  for (const t of [garde(`${TEXTE} `), garde(TEXTE.slice(0, 20)), {}, null, { [PDF]: null }, { [PDF]: { texte: 12 } }]) assert.deepEqual(placeDuFait(fait(p), 4200, [D1], t), nu);
  assert.deepEqual(placeDuFait(fait(p), 4200, [doc()], garde()), nu); // empreinte du texte lu non rangée
  for (const [pos, m] of [[p, 4201], [p + 2, 4200], [99999, 4200], [TEXTE.indexOf('Loyer'), 60000], [p, null]]) assert.deepEqual(placeDuFait(fait(pos), m, [D1], garde()), nu);
});

test('document inconnu ou sans identifiant : aucune pièce ; même PDF sous deux noms : le premier du jeu', () => {
  for (const [f, ds] of [[fait(1, sha('autre')), [D1]], [fait(1), []], [fait(1), null], ['l1', [D1]], [null, [D1]], ...[undefined, null, '', ' '].map((id) => [fait(1), [doc({ id })]])]) assert.equal(placeDuFait(f, 1, ds, garde()), null, JSON.stringify([f, ds]));
  assert.equal(placeDuFait(fait(1), 1, [doc({ id: 'A' }), doc({ id: 'B' })], {}).doc, 'A');
});

/** un compte rendu à récapitulatif, mois par mois, avec de vraies clés de faits : le texte est lu par le vrai lecteur */
const p2 = (k) => String(k).padStart(2, '0');
function gerants({ docs = (d) => d, textes = (t) => t, loyer = 'LOYER', changer = (_j) => {} } = {}) {
  const lignes = [], recap = [], docsLot = [], docsRecap = [], gardes = {}, cl = [], banque = [];
  let avant = 0;
  for (let k = 1; k <= 12; k++) {
    const p = `${AN}-${p2(k)}`, le = `15/${p2(k)}/${AN}`, brut = 60000, hon = 4200, fin = brut - hon, s1 = sha(`lot${k}`), s2 = sha(`rec${k}`), autre = 70000 + k, texte = `Page de garde ${k}\n\f${le}  loyer 600,00\n   honoraires 42,00\n`, tr = `recap ${k}\n total\n`; // inventé
    const f = (n, s = s1) => `fait:gerant:${s}:o${n}:${VERSION_GERANT}`, l = (x, classe, m, libelle, o = {}) => ({ fait: x, bien: 'montevrain', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode: p, controlee: true, ...o });
    lignes.push(l(f(1), 'compte', avant, '01 Solde de votre compte précédent', avant ? {} : { sens: 'credit' }), l(f(2), 'compte', -avant, `02 REGLEMENT PAR VIREMENT DU ${le}`), l(f(3), 'memoire', brut, `${loyer} DU ${p2(k)}/${AN}`, { sens: 'memoire' }),
      l(f(texte.indexOf('600,00')), 'recette', brut, `${p2(k)}/${AN} ZORGLUB Ada`), l(f(texte.indexOf('42,00')), 'depense', -hon, 'Nos honoraires de gestion'), l(f(9), 'solde', fin, 'Solde')); // inventé
    recap.push(l(f(1, s2), 'lots', fin, `${REC.lot} 1 rue Zorglub`), l(f(2, s2), 'lots', autre, `${REC.lots_hors_lmnp[1]} 1 rue Zorglub`), l(f(3, s2), 'solde', fin + autre, 'Soit à vous régler'));
    docsLot.push({ id: `LOT-${k}`, doc: `doc:${s1}:${VERSION_GERANT}`, texte_sha: sha(texte) }); docsRecap.push({ id: `REC-${k}`, doc: `doc:${s2}:${VERSION_GERANT}`, texte_sha: sha(tr) }); gardes[s1] = { texte }; gardes[s2] = { texte: tr };
    cl.push({ statut: 'classee', id: `BRED|r|${k}#0`, montant: fin + autre, date: `${p}-16`, type: 'intermediaire', regle: 'baltard', journal_ok: true, pcg: null, bien: null }); banque.push({ compte: 'BRED', releve: 'r', rang: k, montant: fin + autre, date: `${p}-16`, libelle: 'VIR IMMO BALTARD' });
    avant = fin;
  }
  const entete = { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0, a_prouver: [] }, jeux = { [D]: null, [M]: { cle: 'jM', valeur: { ...entete, lignes, docs: docs(docsLot) } }, [REC.jeu]: { cle: 'jR', valeur: { ...entete, lignes: recap, docs: docsRecap } } };
  changer(jeux[REC.jeu]);
  const r = ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: LMNP.exploitant, biensConnus: [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }], biensQuotePart: [], jeux, od: [], classement: cl, banque, lignesAvecPiece: [], ouvertures: [], textes: textes(gardes) });
  assert.equal(r.erreur, undefined); return { r, jeux };
}

test('gérant : chaque ligne dit son document, sa page et sa ligne ; reliée sans cause ; part des autres lots : son récapitulatif et sa cause', () => {
  const { r, jeux } = gerants(), siennes = r.od.filter((o) => o.source.startsWith('gerant|')), autres = r.od.filter((o) => o.source.startsWith('gerant-lots|'));
  assert.equal(siennes.length, 24); assert.equal(autres.length, 12);
  for (const o of siennes) { const k = Number(o.date.slice(5, 7)), loyer = /loyer/.test(o.lib); assert.deepEqual(o.piece_ref, { type: 'compte-rendu', doc: `LOT-${k}`, page: 2, ligne: loyer ? 1 : 2 }); assert.equal(o.piece, `Compte rendu du gérant ${p2(k)}/${AN}, Montévrain`); assert.equal(o.statut, 'reliee'); for (const l of o.lignes) assert.ok(!('causes' in l)); }
  for (const o of autres) { const k = Number(o.date.slice(5, 7)); assert.deepEqual(o.piece_ref, { type: 'compte-rendu', doc: `REC-${k}`, page: null, ligne: null }); assert.equal(o.piece, `Récapitulatif du gérant ${p2(k)}/${AN}, Montévrain`); for (const l of o.lignes) assert.deepEqual(l.causes, [{ code: 'autre-regime', ref: o.source.split('|').slice(2).join('|') }]); }
  assert.equal(empreintesGerants(Object.values(jeux)).length, 24);
});

test('part des autres lots : page et ligne du total viré quand il est lu à sa place ; récapitulatif inconnu : « sans pièce », deux causes, montants inchangés', () => {
  const lots = (x) => x.r.od.filter((o) => o.source.startsWith('gerant-lots|')), texte = (k) => `garde ${k}\n\f\nSoit à vous régler 1 258,${p2(k)}\n`; // inventé
  const changer = (jeu) => { const v = jeu.valeur; v.lignes.forEach((l) => { const k = Number(l.periode.slice(5)); if (l.classe === 'solde') l.fait = l.fait.replace(/:o\d+:/, `:o${texte(k).indexOf('1 258')}:`); }); v.docs.forEach((d, i) => { d.texte_sha = sha(texte(i + 1)); }); }; // inventé
  const lus = lots(gerants({ changer, textes: (t) => { for (let k = 1; k <= 12; k++) t[sha(`rec${k}`)] = { texte: texte(k) }; return t; } })); assert.equal(lus.length, 12);
  for (const o of lus) assert.deepEqual(o.piece_ref, { type: 'compte-rendu', doc: `REC-${Number(o.date.slice(5, 7))}`, page: 2, ligne: 2 });
  const vrai = lots(gerants()), sans = lots(gerants({ changer: (jeu) => { jeu.valeur.docs = jeu.valeur.docs.filter((d) => d.id !== 'REC-4'); } })), o = sans.find((x) => x.date.startsWith(`${AN}-04`)), ref = o.source.split('|').slice(2).join('|');
  assert.equal(o.piece, SANS_PIECE); assert.equal(o.piece_ref, null); for (const l of o.lignes) assert.deepEqual(l.causes, [{ code: 'autre-regime', ref }, { code: 'controle-non-fait', ref }]);
  const nus = (os) => os.map((x) => [x.source, x.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut])]); assert.deepEqual(nus(sans), nus(vrai)); assert.equal(sans.filter((x) => x.piece_ref).length, 11);
});

test('gérant : ligne à prouver, une cause par raison, avec le fait lu ; ligne écartée aussi', () => {
  const { r } = gerants({ loyer: 'DEPOT DE GARANTIE' });
  assert.equal(r.ecartees.length, 12); for (const x of r.ecartees) assert.deepEqual(x.causes, [{ code: 'nature-non-lue', ref: x.source }]);
  const hon = r.od.filter((o) => o.source.startsWith('gerant|')); assert.equal(hon.length, 12); // honoraires d'un mois sans loyer écrit
  for (const o of hon) for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.deepEqual(l.causes, [{ code: 'controle-non-fait', ref: o.source.split('|')[2] }]); assert.equal(bloque(l.causes), true); }
});

test('gérant : texte gardé différent, page et ligne non dites, rien d\'autre ne change ; document inconnu : « sans pièce », à prouver, montants inchangés', () => {
  const de = (x) => x.r.od.map((o) => [o.source, o.date, o.statut, o.lignes.map((l) => [l.compte, l.debit, l.credit, l.statut, l.raison])]), vrai = gerants(), autre = gerants({ textes: () => ({}) });
  assert.deepEqual(de(autre), de(vrai)); for (const o of autre.r.od) { assert.equal(o.piece_ref.page, null); assert.equal(o.piece_ref.ligne, null); }
  const sans = gerants({ docs: (d) => d.filter((x) => x.id !== 'LOT-4') }), touchees = sans.r.od.filter((o) => o.piece === SANS_PIECE); assert.equal(touchees.length, 2);
  for (const o of touchees) { assert.equal(o.piece_ref, null); assert.equal(o.statut, 'a-prouver'); for (const l of o.lignes) { assert.equal(l.statut, 'a-prouver'); assert.match(l.raison, /document de la ligne inconnu/); assert.deepEqual(l.causes, [{ code: 'controle-non-fait', ref: o.source.split('|')[2] }]); } }
  const montants = (x) => x.r.od.map((o) => [o.source, o.lignes.map((l) => [l.compte, l.debit, l.credit])]); assert.deepEqual(montants(sans), montants(vrai));
  assert.equal(sans.r.od.filter((o) => o.statut === 'reliee').length, 22); const ecrit = (x) => JSON.stringify(x.r.od.map((o) => [o.piece, o.piece_ref])); assert.doesNotMatch(ecrit(vrai), /undefined|baltard/); assert.doesNotMatch(ecrit(sans), /undefined|baltard|LOT-4"/);
});

/** deux factures de la conciergerie : mars payée, dont un achat ; avril comme on veut */
function conciergerie(o = {}) {
  const E = (n) => String(n).repeat(64), d = (n) => `doc:${E(n)}:cleerz-v1`, lignes = [3, 4].map((n) => ({ doc: d(n), bien: 'courbevoie', periode: `${AN}-0${n}`, date: `${AN}-0${n}-28`, montants: { ttc: 4597 + n } })); // inventé
  const texte = ['Services   Base   Montant   Total HT   TVA (%)   Total TTC', 'Ménage et débours   2 unités   20,00 €   40,00 €   Aucune   40,00 €', 'Achat entretien', 'Lampe   1 unité   5,00 €   5,00 €   20%   6,00 €', 'Détails TVA', 'Total HT   45,00 €', 'Total TVA   1,00 €', 'Total TTC   46,00 €'].join('\n'); // inventé
  const banque = [{ compte: 'BA', releve: 'r', rang: 1, libelle: 'x', date: `${AN}-04-02`, montant: -4600 }], classement = [{ id: 'BA|r|1', date: `${AN}-04-02`, montant: -4600, type: 'intermediaire', statut: 'classee', regle: 'cleerz' }]; // inventé
  const pieces = [3, 4].map((n) => ({ cle: `F${n}#1`, empreinte_fichier: E(n), domaine: 'lmnp', type: 'facture', theme: 'conciergerie', bien: 'courbevoie', bien_du_dossier: 'courbevoie', vendeur: 'CLEERZ', nom: 'Dupin.pdf', remarque: 'conciergerie', date: `${AN}-0${n}-28`, montant: 4597 + n, montant_verifie: true, devise: 'EUR' })); // inventé
  const docs = [3, 4].map((n) => ({ id: `F${n}`, nom: 'Dupin.pdf', doc: d(n) }));
  const r = ecrituresConciergerie({ an: AN, comptes: { 'cleerz-courbevoie': '467010' }, comptesPieces: LMNP.comptes_pieces, biensConnus: [{ id: 'courbevoie', nom: 'Courbevoie', type: 'bien' }], biensQuotePart: [], jeux: { 'cleerz-courbevoie': { cle: 'k', valeur: { version_code: 'cleerz-v1', a_prouver: [], lignes, docs } } }, od: [], classement, banque, pieces, piecesReliees: [], ouvertures: [], textes: { [E(3)]: { texte: o.texte ?? texte, complet: true, tronque: false, origine: 'texte' } }, ...(o.e ? o.e({ pieces, docs }) : {}) });
  assert.equal(r.erreur, undefined); return { r, mars: r.od.find((x) => x.date.startsWith(`${AN}-03`)), avril: r.od.find((x) => x.date.startsWith(`${AN}-04`)), d };
}

test('conciergerie : toute la facture est la pièce ; achat à prouver, seul à porter une cause ; facture sans paiement : ses causes ; jamais le nom du fichier', () => {
  const { r, mars, avril, d } = conciergerie(); assert.equal(mars.piece, `Facture de la conciergerie 03/${AN}, Courbevoie`); assert.deepEqual(mars.piece_ref, { type: 'facture', doc: 'F3', page: null, ligne: null });
  assert.deepEqual(mars.lignes.map((l) => [l.statut, l.causes]), [['reliee', undefined], ['a-prouver', [{ code: 'nature-non-lue', ref: d(3) }]], ['reliee', undefined]]); assert.ok(!('causes' in mars.lignes[0]));
  for (const l of avril.lignes) { assert.equal(l.causes[0].code, 'paiement-non-trouve'); assert.ok(l.causes.every((c) => c.ref === d(4) && c.code !== 'cause-inconnue')); assert.equal(new Set(l.causes.map((c) => c.code)).size, l.causes.length); assert.equal(bloque(l.causes), true); }
  assert.doesNotMatch(JSON.stringify(r.od), /Dupin|cleerz-courbevoie/);
  const non = conciergerie({ texte: 'illisible' }).mars; assert.equal(non.statut, 'a-prouver'); assert.ok(!non.lignes[0].causes.some((c) => c.code === 'paiement-non-trouve' || c.code === 'cause-inconnue'), JSON.stringify(non.lignes[0].causes)); // payée : ce n'est pas le paiement qui manque
});

test('conciergerie : facture écartée, sa cause ; déjà au 401 : aucune ; document sans identifiant : « sans pièce »', () => {
  const od401 = [{ source: `dette-${AN}-F4#1`, lignes: [] }], a = conciergerie({ e: () => ({ od: od401 }) }).r; assert.deepEqual(a.ecartees.map((x) => 'causes' in x), [false]); assert.match(a.ecartees[0].raison, /déjà au 401/);
  const b = conciergerie({ e: ({ pieces }) => ({ pieces: pieces.map((p) => (p.cle === 'F4#1' ? { ...p, remarque: 'caution' } : p)) }) }); assert.deepEqual(b.r.ecartees.map((x) => x.causes), [[{ code: 'detail-a-sortir', ref: b.d(4) }]]);
  const c = conciergerie({ e: ({ docs }) => { for (const x of docs) x.id = ''; return {}; } }); assert.ok(c.mars); assert.equal(c.mars.piece, SANS_PIECE); assert.equal(c.mars.piece_ref, null); assert.equal(c.mars.statut, 'a-prouver'); for (const l of c.mars.lignes) { assert.equal(l.statut, 'a-prouver'); assert.match(l.raison, /document de la ligne inconnu/); assert.ok(l.causes.some((y) => y.code === 'controle-non-fait')); }
});

test('changer la liste des causes fait recalculer les deux familles', () => { for (const c of [CONFIG_GERANTS, CONFIG_CONCIERGERIE]) assert.ok(c.includes(LISTE)); });

test('moteur commun : piece_ref et causes recopiés s\'ils sont fournis ; sinon sortie sans champ neuf', () => {
  const cfg = { banque: {}, ouverture: { code: 'AN', lib: 'AN' }, comptes: {}, regles: {} }, x = { journal: 'OD', date: `${AN}-05-31`, piece: 'P', source: 's', lib: 'L', lignes: [{ compte: '614000', debit: 5, credit: 0, statut: 'a-prouver', raison: 'r' }, { compte: '467000', debit: 0, credit: 5, statut: 'reliee' }] };
  const vraie = { ...LMNP, ...cfg }, lu = (o) => construireJournal({ an: AN, cfg: vraie, od: [o] }).ecritures.find((e) => e.source === 's'), nu = lu(x);
  assert.ok(nu); assert.ok(!('piece_ref' in nu)); for (const l of nu.lignes) assert.ok(!('causes' in l));
  const ref = { type: 'facture', doc: 'F', page: null, ligne: null }, causes = [{ code: 'part-privee', ref: 's' }], plein = lu({ ...x, piece_ref: ref, lignes: [{ ...x.lignes[0], causes }, x.lignes[1]] });
  assert.deepEqual(plein.piece_ref, ref); assert.deepEqual(plein.lignes[0].causes, causes); assert.ok(!('causes' in plein.lignes[1])); assert.equal(lu({ ...x, piece_ref: null }).piece_ref, null);
  const { piece_ref: _r, ...memes } = plein; assert.deepEqual({ ...memes, lignes: memes.lignes.map(({ causes: _c, ...l }) => l) }, nu);
});

test('les faits du vrai lecteur : la position dite par la clé retrouve le montant', () => {
  const texte = ['COMPTE RENDU', '                         DEBIT      CREDIT', 'Honoraires               42,00', '\fSuite                               1 200,00', ''].join('\n'); // inventé
  const { doc: [cle, d], faits } = faitsGerant({ id: 'F', nom: '2031-01 - x.pdf', texte, octetsSha: PDF }), lus = faits.filter(([, v]) => Number.isInteger(v.montant)); assert.equal(lus.length, 2);
  const places = lus.map(([k, v]) => placeDuFait(k, v.montant, [{ id: 'F', doc: cle, texte_sha: d.texte_sha }], { [PDF]: { texte } })); assert.deepEqual(places.map((p) => [p.page, p.ligne]), [[1, 3], [2, 1]]);
});
