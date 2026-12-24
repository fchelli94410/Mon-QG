// Lot A26j-4 (étape 26, 24/12/2026) : lignes d'un gérant à récapitulatif « reliée » quand le mois est payé en banque au centime.
// Un test au moins par cas de docs/lancements/LOT-A26j-4.json. Libellés de forme réelle, noms et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ecrituresGerants } from '../compta/preuves/journal-gerants.js';
import { VERSION_GERANT } from '../compta/faits/gerant.js';

const req = createRequire(import.meta.url), LMNP = req('../config/journal-entites.json').lmnp, CFG = req('../config/journal-gerants.json'), AN = 2031;
const M = 'baltard-montevrain', D = 'poulet-le-havre', REC = CFG.gerants[M].recapitulatif, K = LMNP.intermediaires[M], [PARKING, NU] = REC.lots_hors_lmnp;
const p2 = (k) => String(k).padStart(2, '0'), mois = (k) => `${AN}-${p2(k)}`, entete = { version_code: VERSION_GERANT, hors_section: 0, sans_sens: 0, hors_colonne: 0 };
const ligne = (fait, classe, m, libelle, periode, x = {}) => ({ fait, bien: 'montevrain', classe, sens: m < 0 ? 'debit' : 'credit', montant: Math.abs(m), libelle, date: null, periode, controlee: true, ...x });
/** lot A77cg : vraies clés de faits et document du jeu, comme en base */
const RANGS = new Map(), cleDe = (fait, s) => { if (!RANGS.has(fait)) RANGS.set(fait, RANGS.size); return `fait:gerant:${s.repeat(64)}:o${RANGS.get(fait)}:${VERSION_GERANT}`; };
const range = (v, s) => (v && Array.isArray(v.lignes) ? { docs: [{ id: `DOC-${s}`, doc: `doc:${s.repeat(64)}:${VERSION_GERANT}` }], ...v, lignes: v.lignes.map((l) => (l && typeof l.fait === 'string' ? { ...l, fait: cleDe(l.fait, s) } : l)) } : v);
const LOYER = 60000, HON = -4200, TVA = -840, ASS = -1380, NET = LOYER + HON + TVA + ASS, DEBUT = 41000; // inventé
const AUTRE = (k) => 70000 + k; // inventé
/** compte rendu d'un mois ; o : loyer, memoire (lignes [montant, libellé]), honoraires, tva, assurance, libelle, plus (dépenses en plus), verse (virement imprimé), debut */
function duMois(k, avant, o = {}) {
  const p = mois(k), le = k === 1 ? `14/12/${AN - 1}` : `15/${p2(k - 1)}/${AN}`, brut = o.loyer ?? LOYER, memoire = o.memoire || [[LOYER, `LOYER DU ${p2(k)}/${AN}`]], debut = o.debut ?? avant, verse = o.verse ?? debut;
  const corps = [ligne(`l${k}`, 'recette', brut, `${p2(k)}/${AN} ZORGLUB Ada`, p), ligne(`h${k}`, 'depense', o.honoraires ?? HON, o.libelle || 'Nos honoraires de gestion 7.00 % sur 600.00', p), ligne(`t${k}`, 'depense', o.tva ?? TVA, 'T.V.A 20.00 % sur 42.00', p), // inventé
    ligne(`a${k}`, 'depense', o.assurance ?? ASS, 'Assurance loyers impayés', p), ...(o.plus || []).map(([m, lib], i) => ligne(`e${k}-${i}`, 'depense', m, lib, p))];
  const fin = debut - verse + corps.reduce((s, l) => s + (l.sens === 'credit' ? l.montant : -l.montant), 0);
  return { fin, lignes: [ligne(`s${k}`, 'compte', debut, '01 Solde de votre compte précédent', p), ligne(`v${k}`, 'compte', -verse, `02 REGLEMENT PAR VIREMENT DU ${le}`, p), ...memoire.map(([m, lib], i) => ({ ...ligne(`m${k}-${i}`, 'memoire', m, lib, p), sens: 'memoire', controlee: false })), ...corps, ligne(`f${k}`, 'solde', fin, 'Soit à votre crédit la somme de', p)] };
}
/** année entière cohérente (comptes rendus, récapitulatifs, banque), puis changements d'un mois ou de l'ensemble */
function calcul(par = {}, x = {}) {
  const lignes = [], recap = [], cl = [], banque = [];
  for (let k = 1, avant = DEBUT; k <= 12; k++) {
    const r = duMois(k, avant, par[k]), autre = AUTRE(k), parking = (par[k] || {}).parking || 0, total = r.fin + autre + parking; lignes.push(...r.lignes); avant = r.fin;
    recap.push(ligne(`r${k}a`, 'lots', r.fin, `${REC.lot} 1 rue Zorglub`, mois(k)), ligne(`r${k}b`, 'lots', parking, `${PARKING} 1 rue Zorglub`, mois(k)), ligne(`r${k}c`, 'lots', autre, `${NU} 1 rue Zorglub`, mois(k)), ligne(`r${k}t`, 'solde', total, 'Soit à vous devoir la somme de', mois(k)));
    cl.push({ statut: 'classee', id: `BRED|r|${k}#0`, montant: total, date: `${mois(k)}-16`, type: 'intermediaire', regle: 'baltard', journal_ok: true, pcg: null, bien: null });
    banque.push({ compte: 'BRED', releve: 'r', rang: k, montant: total, date: `${mois(k)}-16`, libelle: 'VIR IMMO BALTARD' });
  }
  const b = { lot: { ...entete, a_prouver: [], lignes }, recap: { ...entete, a_prouver: [], lignes: recap }, classement: cl, banque }; if (x.changer) x.changer(b);
  const r = ecrituresGerants({ an: AN, comptes: LMNP.intermediaires, exploitant: LMNP.exploitant, biensConnus: [{ id: 'montevrain', nom: 'Montévrain', type: 'bien' }], biensQuotePart: x.quotePart || [], jeux: { [D]: null, [M]: { cle: 'jM', valeur: range(b.lot, 'a') }, [REC.jeu]: b.recap && { cle: 'jR', valeur: range(b.recap, 'b') } }, od: [], classement: b.classement, banque: b.banque, lignesAvecPiece: [], ouvertures: [] });
  assert.equal(r.erreur, undefined);
  const de = (fait) => r.od.find((o) => o.source === `gerant|${AN}|${cleDe(fait, 'a')}`), statut = (fait) => { const o = de(fait); assert.ok(o, fait); for (const l of o.lignes) assert.equal(l.statut, o.statut); return o.statut; };
  return { r, de, statut, raison: (fait) => de(fait).lignes[0].raison, relies: r.od.filter((o) => o.statut === 'reliee' && o.source.startsWith('gerant|')).map((o) => [...RANGS.keys()].find((f) => cleDe(f, 'a') === o.source.split('|')[2])) };
}
const TOUTES = (k) => [`l${k}`, `h${k}`, `t${k}`, `a${k}`];
/** les quatre lignes de ces mois sont à prouver, celles des autres mois reliées */
function saufMois(c, ks, motif) {
  for (let k = 1; k <= 12; k++) for (const x of TOUTES(k)) assert.equal(c.statut(x), ks.includes(k) ? 'a-prouver' : 'reliee', `${x} ${ks.includes(k) ? c.raison(x) : ''}`);
  for (const k of ks) assert.match(c.raison(`l${k}`), motif);
}
const aucun = (c, motif) => { assert.deepEqual(c.relies, []); assert.match(c.raison('l5'), motif); };
const banqueEnPlus = (montant, date, libelle, u) => (b) => { b.banque.push({ compte: 'BRED', releve: 'r', rang: 90, montant, date, libelle }); if (u) b.classement.push({ statut: 'classee', id: 'BRED|r|90#0', montant, date, type: 'autre', regle: 'x', journal_ok: true, pcg: null, bien: null, ...u }); };

test('mois payés : loyer, honoraires, TVA et assurance reliés, sans raison ; décembre aussi ; janvier soldé par un virement de l\'an d\'avant', () => {
  const c = calcul(); saufMois(c, []); assert.equal(c.relies.length, 48); assert.equal(c.raison('l1'), null); assert.equal(c.raison('a12'), null);
  assert.deepEqual(c.de('l4').lignes.map((l) => [l.compte, l.debit, l.credit]).at(0), [K, LOYER, 0]);
});

test('part des autres lots : reste à prouver ; autre lot débiteur : mois relié', () => {
  const c = calcul({ 3: { parking: -1300 } }); saufMois(c, []); const parts = c.r.od.filter((o) => o.source.startsWith('gerant-lots|')); assert.equal(parts.length, 12); assert.ok(parts.every((o) => o.statut === 'a-prouver')); // inventé
});

const recapDuMois = (f) => (b) => { b.recap.lignes = b.recap.lignes.flatMap((l) => (l.periode === mois(4) ? f(l) : [l])); };
const lotDuMois = (k, f) => (b) => { b.lot.lignes = b.lot.lignes.flatMap((l) => (l.periode === mois(k) ? f(l) : [l])); };
const virementDe = (k, f) => (b) => { b.classement[k - 1] = { ...b.classement[k - 1], ...f(b.classement[k - 1]) }; };

test('récapitulatif refusé, lot inconnu, virement en double, pas sûr, à un autre montant : ce mois seul à prouver', () => {
  saufMois(calcul({}, { changer: recapDuMois((l) => [{ ...l, controlee: false }]) }), [4], /récapitulatif à prouver/);
  saufMois(calcul({}, { changer: recapDuMois((l) => [{ ...l, libelle: l.libelle.replace(NU, '00777') }]) }), [4], /lot inconnu/);
  saufMois(calcul({}, { changer: recapDuMois((l) => (/[at]$/.test(l.fait) ? [{ ...l, montant: l.montant + 1 }] : [l])) }), [4], /différente du solde de fin/);
  saufMois(calcul({}, { changer: virementDe(4, (u) => ({ montant: u.montant + 1 })) }), [4], /aucun virement égal/);
  saufMois(calcul({}, { changer: virementDe(4, () => ({ statut: 'a-prouver' })) }), [4], /à prouver dans le classement/);
  saufMois(calcul({}, { changer: virementDe(4, () => ({ journal_ok: false })) }), [4], /à prouver dans le classement/);
  saufMois(calcul({}, { changer: (b) => { const u = b.classement[3]; b.classement.push({ ...u, id: 'BRED|r|91#0', date: `${mois(4)}-20` }); } }), [4], /plusieurs virements/);
  saufMois(calcul({}, { changer: (b) => { b.classement.splice(11, 1); b.banque.splice(11, 1); } }), [12], /aucun virement égal/); // décembre versé en janvier suivant : pas vu dans l'exercice
});

test('récapitulatif du mois ou de l\'année absent : à prouver, jamais supposé payé', () => {
  const c = calcul({}, { changer: (b) => { b.recap = null; } }); aucun(c, /récapitulatif du gérant absent/); assert.match(c.raison('l5'), /refacturées comprises$/);
  aucun(calcul({}, { changer: recapDuMois(() => []) }), /sans récapitulatif rapproché/);
  saufMois(calcul({}, { changer: (b) => { recapDuMois(() => [])(b); b.classement.splice(3, 1); b.banque.splice(3, 1); } }), [4], /mois absent du récapitulatif/);
});

test('virement rendu ou acompte du propriétaire : tout débit au nom du gérant, à toute date, même hors de ses règles : aucun mois', () => {
  for (const [date, u] of [[`${mois(2)}-25`, null], [`${mois(11)}-02`, { type: 'autre', regle: 'x' }], [`${AN + 1}-01-08`, null]]) aucun(calcul({}, { changer: banqueEnPlus(-500, date, 'REJET VIR IMMO BALTARD', u) }), /argent repris au nom du gérant/); // inventé
});

test('ligne au nom du gérant classée ailleurs ou pas classée : aucun mois ; virement de janvier suivant : normal', () => {
  aucun(calcul({}, { changer: banqueEnPlus(500, `${mois(7)}-25`, 'VIR IMMO BALTARD', { regle: 'autre-regle' }) }), /à éclaircir/); // inventé
  aucun(calcul({}, { changer: banqueEnPlus(500, `${mois(7)}-25`, 'VIR IMMO BALTARD', null) }), /à éclaircir/); // inventé
  saufMois(calcul({}, { changer: banqueEnPlus(500, `${AN + 1}-01-16`, 'VIR IMMO BALTARD', null) }), []); // inventé
});

test('virement du gérant classé, hors de toute fenêtre d\'un mois refusé : aucun mois', () => {
  aucun(calcul({}, { changer: banqueEnPlus(500, `${mois(1)}-03`, 'VIR IMMO BALTARD', { type: 'intermediaire', regle: 'baltard' }) }), /sans récapitulatif rapproché/); // inventé
});

test('débit du même montant après le virement, sans nom du gérant : ce mois ; avant, trop tard, ou autre montant : rien', () => {
  const t = (k) => NET + AUTRE(k), avec = (m, date) => calcul({}, { changer: banqueEnPlus(m, date, 'RETOUR VIREMENT', {}) });
  saufMois(avec(-t(4), `${mois(4)}-18`), [4], /virement rendu possible/); saufMois(avec(-t(4), `${mois(4)}-16`), [4], /virement rendu possible/);
  saufMois(avec(-t(4), `${mois(4)}-15`), []); saufMois(avec(-t(4), `${mois(6)}-20`), []); saufMois(avec(-t(4) - 1, `${mois(4)}-18`), []);
  saufMois(avec(-t(12), `${AN + 1}-01-04`), [12], /virement rendu possible/);
});

test('ligne de banque du virement absente de la banque lue : ce mois', () => {
  saufMois(calcul({}, { changer: (b) => { b.banque.splice(3, 1); } }), [4], /non lue/);
});

test('solde nul ou débiteur, compensé avec un autre lot : ce mois', () => {
  saufMois(calcul({ 5: { plus: [[-NET, 'Facture zinc']] } }), [5], /gardé ou compensé/);
  const c = calcul({ 5: { plus: [[-NET - 800, 'Facture zinc']] } }); assert.equal(c.statut('l5'), 'a-prouver'); assert.match(c.raison('l5'), /gardé ou compensé/); assert.equal(c.statut('l9'), 'reliee'); // inventé
});

test('solde d\'avant versé en partie, solde faux, chaîne rompue, ligne de compte inconnue : le mois en cause', () => {
  let c = calcul({ 6: { verse: NET - 900 } }); assert.match(c.raison('l6'), /solde d'avant pas entièrement versé/); assert.match(c.raison('l5'), /ne se suivent pas/); assert.equal(c.statut('l4'), 'reliee'); assert.equal(c.statut('l8'), 'reliee'); // inventé
  c = calcul({}, { changer: lotDuMois(4, (l) => [l.fait === 'f4' ? { ...l, montant: l.montant + 5 } : l]) }); assert.match(c.raison('l4'), /compte rendu du lot absent/); assert.equal(c.statut('l9'), 'reliee');
  c = calcul({ 7: { debut: NET + 700 } }); assert.match(c.raison('l7'), /ne se suivent pas/); assert.match(c.raison('l6'), /ne se suivent pas/); assert.equal(c.statut('l9'), 'reliee'); // inventé
  c = calcul({}, { changer: lotDuMois(4, (l) => (l.fait === 's4' ? [l, { ...l, fait: 'z4', libelle: 'Écriture diverse' }] : [l])) }); assert.match(c.raison('l4'), /./); assert.equal(c.statut('l4'), 'a-prouver'); assert.equal(c.statut('l9'), 'reliee');
  c = calcul({}, { changer: lotDuMois(4, (l) => (l.fait === 's4' ? [l, { ...l, fait: 'z4', montant: 300, libelle: 'Écriture diverse' }, { ...l, fait: 'y4', sens: 'debit', montant: 300, libelle: 'Écriture diverse' }] : [l])) }); saufMois(c, [4], /libellé inconnu/); // inventé
});

test('jeu à prouver, montants hors section, sans sens ou hors colonne, compte rendu absent : aucun mois', () => {
  aucun(calcul({}, { changer: (b) => { b.lot.a_prouver = [{ periode: mois(3), raison: 'solde' }]; } }), /à prouver/);
  for (const k of ['hors_section', 'sans_sens', 'hors_colonne']) aucun(calcul({}, { changer: (b) => { b.lot[k] = 1; } }), /à prouver/);
  aucun(calcul({}, { changer: lotDuMois(12, () => []) }), /mois absent/);
});

test('loyer d\'un autre mois, sans mois, régularisation ou taxe comprise : loyer, honoraires, TVA et assurance de ce mois à prouver', () => {
  const avec = (...memoire) => calcul({ 4: { memoire } });
  for (const [m, motif] of [[[[LOYER, `LOYER DU 11/${AN - 1}`]], /autre mois/], [[[LOYER, `LOYER DU 05/${AN}`]], /autre mois/], [[[LOYER - 900, `LOYER DU 04/${AN}`], [900, `LOYER DU 03/${AN}`]], /autre mois/], [[[LOYER, 'LOYER']], /mois non lu/], [[[LOYER - 900, `LOYER DU 04/${AN}`], [900, 'LOYER']], /mois non lu/], [[[LOYER, 'REVISION']], /mois non lu/], // inventé
    [[[LOYER - 900, `LOYER DU 04/${AN}`], [900, 'REGULARISATION CHARGES']], /régularisation/], [[[LOYER - 900, `LOYER DU 04/${AN}`], [900, 'TAXE ORDURES MENAGERES']], /régularisation/]]) { // inventé
    const c = avec(...m); saufMois(c, [4], motif); assert.match(c.raison('l4'), /refacturées comprises$/); assert.match(c.raison('a4'), /loyer non prouvé/); assert.match(c.raison('t4'), /loyer non prouvé/); }
  saufMois(avec([LOYER - 5900, `LOYER DU 04/${AN}`], [5000, 'PROVISIONS SUR CHARGES'], [900, 'REVISION']), []); // inventé
});

test('loyer non écrit (nature non lue) : honoraires, TVA et assurance du mois à prouver', () => {
  const c = calcul({ 4: { memoire: [[LOYER, 'DEPOT DE GARANTIE']] } }); assert.equal(c.de('l4'), undefined); for (const x of ['h4', 't4', 'a4']) assert.match(c.raison(x), /loyer du mois non écrit/); assert.equal(c.statut('l5'), 'reliee');
});

test('sens inverse : loyer rendu, honoraires remis, assurance au crédit : à prouver, les autres lignes du mois reliées', () => {
  let c = calcul({ 4: { assurance: 900 } }); assert.match(c.raison('a4'), /remboursée/); assert.equal(c.statut('l4'), 'reliee'); assert.equal(c.statut('h4'), 'reliee'); // inventé
  c = calcul({ 4: { honoraires: -HON, tva: -TVA } }); assert.match(c.raison('h4'), /remboursée/); assert.match(c.raison('t4'), /remboursée/); assert.equal(c.statut('a4'), 'reliee'); // inventé
  c = calcul({ 4: { tva: -TVA } }); assert.equal(c.statut('h4'), 'reliee'); assert.match(c.raison('t4'), /remboursée/);
  c = calcul({ 4: { loyer: -900, plus: [[70000, 'Assurance loyers impayés']] } }, { changer: lotDuMois(4, (l) => (l.classe === 'memoire' ? [{ ...l, montant: -900 }] : [l])) }); assert.match(c.raison('l4'), /^loyer rendu ou annulé/); assert.match(c.raison('h4'), /loyer rendu ou annulé/); // inventé
});

test('honoraires d\'une autre année, à deux chiffres, ou sans année sûre : à prouver avec leur TVA ; une base qui ressemble à une année n\'en est pas une', () => {
  for (const l of [`Nos honoraires de gestion décembre ${AN - 1}`, 'Nos honoraires de gestion 12 24', `Nos honoraires de gestion ${AN - 1}`, `Honoraires de gestion déc ${AN - 1} 7.00 % sur 600.00`]) { // inventé
    const c = calcul({ 4: { libelle: l } }); assert.match(c.raison('h4'), /autre année, ou année non lue/, l); assert.equal(c.statut('t4'), 'a-prouver'); assert.equal(c.statut('l4'), 'reliee'); assert.equal(c.statut('a4'), 'reliee'); assert.equal(c.statut('h5'), 'reliee'); }
  for (const l of [`Honoraires de gestion 7.00 % sur ${AN}.10`, 'Honoraires de gestion 7 % sur 1 234,50', `Honoraires de gestion avril ${AN}`, 'Nos honoraires de gestion']) saufMois(calcul({ 4: { libelle: l } }), []); // inventé
  for (const l of [`Honoraires de gestion 7.00 % sur 600.00 12 ${AN - 1}`, 'Honoraires de location decembre', 'Honoraires de location rappel exercice anterieur', 'Honoraires de location annee precedente']) { const c = calcul({ 4: { libelle: l } }); assert.match(c.raison('h4'), /année non lue/, l); assert.equal(c.statut('l4'), 'reliee'); } // inventé
});

test('copropriété et déclaration de revenus fonciers : réserve propre gardée ; ligne écartée : les autres reliées', () => {
  const c = calcul({ 4: { plus: [[-7000, 'Appel de fonds Avril 31'], [-5000, 'Honoraires revenus fonciers 30'], [-3000, 'Facture zinc']] } }); saufMois(c, []); // inventé
  assert.match(c.raison('e4-0'), /^fonds de travaux/); assert.match(c.raison('e4-1'), /^déclaration d'un autre régime/); assert.equal(c.de('e4-2'), undefined); assert.ok(c.r.ecartees.some((x) => x.source === cleDe('e4-2', 'a')));
});

test('solde du 467, montants et nombre d\'écritures inchangés par le statut ; banque dans un autre ordre : même résultat', () => {
  const a = calcul(), b = calcul({}, { changer: (x) => { x.classement.reverse(); x.banque.reverse(); } }), k = calcul({}, { changer: (x) => { x.recap = null; } });
  assert.deepEqual(a.r, b.r); const nus = (c) => c.r.od.filter((o) => o.source.startsWith('gerant|')).map((o) => [o.source, o.date, o.lib, o.lignes.map((l) => [l.compte, l.debit, l.credit])]); assert.deepEqual(nus(a), nus(k));
  assert.equal(a.r.familles.find((f) => f.famille === M).attendu, 0);
});
