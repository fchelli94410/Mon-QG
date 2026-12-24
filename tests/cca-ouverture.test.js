// Lot cca-ouverture-1 (étape 66d, morceau 2a) : charges constatées d'avance (486) d'une ouverture rangée, reprises au 1er janvier.
// Un test au moins par cas et par panne de docs/lancements/LOT-cca-ouverture-1.json. Sociétés, pièces et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { reprisesCca, RAISON_CCA } from '../compta/faits/cca-ouverture.js';
import { empreinteOuverture } from '../compta/preuves/ouverture-lue.js';
import { VERSION_OUVERTURE_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { rangerJournalEntite, reponseProvisoire } from '../api/_compta_journal_entite.js';
import { cleDoc, cleFait, cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';

const AN = 2030, N1 = `${AN - 1}-12-31`, J1 = `${AN}-01-01`;
const CFG = { attente: '471000', comptes: { b: '512001' }, journaux: { b: { code: 'BQ1' } }, contreparties: {}, reprise: {}, ouverture: { code: 'AN', lib: 'A-nouveaux' }, od: { extourne: [], cca: ['486000'] } };
const O = (compte, solde, aux = null) => ({ compte, aux, auxLib: null, debit: Math.max(solde, 0), credit: Math.max(-solde, 0), statut: 'a-prouver', raison: 'repris (inventé)' });
const ouvrir = (...l) => [O('101300', -90000), O('512001', 90000 - l.reduce((s, x) => s + x.debit - x.credit, 0)), ...l];
/** ligne du grand livre de N-1 : montant > 0 au débit */
const G = (compte, m, plus = {}) => ({ compte, date: N1, debit: Math.max(m, 0), credit: Math.max(-m, 0), piece: 'P1', journal: 'DK', libelle: 'x', refus: false, ...plus });
const PIECE = [G('486000', 700), G('646100', -500), G('637180', -200)];
const lancer = (gl486, l = ouvrir(O('486000', 700)), cfg = CFG, plus = {}) => journalEntite({ an: AN, cfg, classement: null, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: null, gl486, ouverture: { lignes: l }, fac: null, ...plus });
const solde = (r, c) => (r.journal.balance[c] ? r.journal.balance[c].solde : 0);
const ext = (r) => r.journal.ecritures.filter((x) => String(x.source).startsWith('extourne-486-'));
const dits = (r) => r.statuts.filter((s) => s.quoi === '486 d\'ouverture');
/** rien d'écrit, 486 ouvert, cause dite sans compte cité */
const refuse = (r, re, quoi = '', reste = 700) => {
  assert.equal(ext(r).length, 0, quoi); assert.equal(solde(r, '486000'), reste, quoi); assert.equal(dits(r).length, 1, quoi);
  assert.match(dits(r)[0].raison, re, quoi); assert.match(dits(r)[0].raison, /486000.*charges de l'exercice incomplètes/, quoi); assert.equal(dits(r)[0].statut, 'a-prouver'); assert.equal(dits(r)[0].comptes, undefined, quoi);
};

test('vraie forme : une pièce, deux charges ; écriture inverse au 1er janvier, 486 soldé, « à prouver » et raison dite', () => {
  const r = lancer(PIECE), [x] = ext(r);
  assert.equal(ext(r).length, 1); assert.deepEqual([x.date, x.journal, x.source], [J1, 'OD', 'extourne-486-DK-P1']);
  assert.deepEqual(x.lignes.map((y) => [y.compte, y.debit, y.credit]), [['646100', 500, 0], ['637180', 200, 0], ['486000', 0, 700]]);
  assert.ok(x.lignes.every((y) => y.statut === 'a-prouver' && y.raison.includes(RAISON_CCA)));
  assert.match(RAISON_CCA, /nature/); assert.match(RAISON_CCA, /exercice suivant/); assert.match(RAISON_CCA, /trop-versé/); assert.match(RAISON_CCA, /numéros de compte de charge du grand livre/);
  assert.deepEqual(['486000', '646100', '637180'].map((c) => solde(r, c)), [0, 500, 200]); assert.equal(dits(r).length, 0); assert.equal(r.journal.controles.equilibre, true);
  assert.equal(reponseProvisoire(r.journal, CFG, false).extournes, 1);
});

test('plusieurs pièces, même numéro dans deux journaux : une écriture chacune, ordre fixe, sources différentes', () => {
  const l = [G('486000', 300), G('622600', -300), G('486000', 250, { journal: 'AC' }), G('616000', -250, { journal: 'AC' }), G('486000', 150, { piece: 'P0' }), G('616000', -150, { piece: 'P0' })];
  const a = ext(lancer(l)), b = ext(lancer([...l].reverse()));
  assert.deepEqual(a.map((x) => x.source), ['extourne-486-AC-P1', 'extourne-486-DK-P0', 'extourne-486-DK-P1']); assert.deepEqual(b.map((x) => x.source), a.map((x) => x.source));
  assert.equal(solde(lancer(l), '486000'), 0);
  const o = { comptes: ['486000'], reprise: {}, an: AN }, cles = (x) => reprisesCca(x, [O('486000', 700)], o).ecritures.map((y) => `${y.journal} ${y.piece}`);
  for (const x of [l, [...l].reverse()]) assert.deepEqual(cles(x), ['AC P1', 'DK P0', 'DK P1']);
});

test('somme différente du solde : reste plus ancien, doublon, autre jour ; jamais une reprise partielle', () => {
  refuse(lancer(PIECE, ouvrir(O('486000', 900))), /différents du solde/, 'reste ancien', 900);
  refuse(lancer([...PIECE, ...PIECE]), /différents du solde/, 'deux documents');
  refuse(lancer(PIECE.map((x) => ({ ...x, date: `${AN - 1}-11-30` }))), /différents du solde/, 'autre jour');
  refuse(lancer([]), /différents du solde/, 'grand livre vide');
});

test('pièce du 486 : autre chose que des charges au crédit, déséquilibre, montant nul ou négatif = rien', () => {
  const p = (...l) => lancer([G('486000', 700), ...l]);
  for (const [quoi, r] of Object.entries({ mal: p(G('6ABC', -700)), court: p(G('61', -700)), tva: p(G('646100', -600), G('445660', -100)), fournisseur: p(G('401000', -700)), chargeDebit: p(G('646100', -800), G('637180', 100)), nul: p(G('646100', -700), G('637180', 0)), negatif: p(G('646100', -800), G('637180', 0, { credit: -100 })), illisible: p(G('646100', -700), G('637180', 0, { debit: null, credit: null })), deuxSens: p(G('646100', 0, { debit: 100, credit: 800 })) })) refuse(r, /autre chose que des charges/, quoi);
  refuse(p(G('646100', -600)), /déséquilibrée/); refuse(p(G('646100', -800)), /déséquilibrée/, 'crédits plus grands'); refuse(p(G('646100', -600), G('637180', -100, { date: `${AN - 1}-12-30` })), /déséquilibrée/, 'même pièce, deux dates');
  refuse(p(G('646100', -600), G('637180', -100, { piece: null })), /déséquilibrée/, 'charge sans pièce');
});

test('486 crédité, à zéro ou illisible le 31/12 : rien', () => {
  for (const [quoi, l] of Object.entries({ credit: [G('486000', -100, { piece: 'P2' }), G('646100', 100, { piece: 'P2' })], zero: [G('486000', 0)], absent: [G('486000', 0, { debit: null })], deux: [G('486000', 0, { debit: 50, credit: 50 })] })) refuse(lancer([...PIECE, ...l]), /486 crédité, ou montant illisible/, quoi);
});

test('ligne refusée : le 31/12, sans date ou sans compte, ou sur un 486 = rien ; ailleurs, sans effet', () => {
  const R = (compte, date) => ({ compte, date, debit: undefined, credit: undefined, piece: null, journal: null, libelle: null, refus: true });
  for (const x of [R('606000', N1), R('606000', null), R('', `${AN - 1}-05-01`), R('486000', `${AN - 1}-05-01`)]) refuse(lancer([...PIECE, x]), /ligne illisible/, JSON.stringify(x));
  assert.equal(ext(lancer([...PIECE, R('606000', `${AN - 1}-05-01`)])).length, 1);
  for (const manque of [{ piece: null }, { journal: null }]) refuse(lancer([G('486000', 700, manque), ...PIECE.slice(1)]), /sans pièce ou sans journal/);
});

test('reprise du 1er janvier de N-1 et à-nouveau de N-1 : ignorés', () => {
  const d = { date: `${AN - 1}-01-01` };
  assert.equal(ext(lancer([G('486000', 400, { ...d, journal: 'AN' }), G('486000', -400, d), G('646100', 400, d), ...PIECE])).length, 1);
});

test('grand livre pas lu, absent : rien, cause dite', () => {
  refuse(lancer(undefined), /aucun grand livre cité/); refuse(lancer(null), /plusieurs grands livres/);
});

test('pas de 486 ou 486 à zéro : rien, aucune remarque ; créditeur, sans réglage, tiers imprimé : dits', () => {
  for (const l of [ouvrir(), ouvrir(O('486000', 0))]) { const r = lancer(PIECE, l); assert.equal(ext(r).length, 0); assert.equal(dits(r).length, 0); }
  refuse(lancer(PIECE, ouvrir(O('486000', -700))), /créditeur/, '', -700);
  refuse(lancer(PIECE, undefined, { ...CFG, od: { extourne: [] } }), /sans réglage/); refuse(lancer(PIECE, ouvrir(O('486000', 700, 'T'))), /tiers imprimé/);
  refuse(lancer(PIECE, ouvrir(O('486000', 700, 'T'), O('486000', -700))), /tiers imprimé/, 'tiers qui se compensent', 0);
  assert.equal(ext(lancer(PIECE, ouvrir(O('486000', 300), O('486000', 400)))).length, 1, 'deux lignes d\'ouverture, un seul solde');
});

test('deux comptes 486 : chacun jugé seul ; pièce commune seulement si les deux sont repris', () => {
  const cfg = { ...CFG, od: { ...CFG.od, cca: ['486000', '486100'] } }, l = ouvrir(O('486000', 700), O('486100', 300));
  const seul = lancer([...PIECE, G('486100', 200, { piece: 'P2' }), G('616000', -200, { piece: 'P2' })], l, cfg);
  assert.equal(ext(seul).length, 1); assert.equal(solde(seul, '486000'), 0); assert.equal(solde(seul, '486100'), 300); assert.match(dits(seul)[0].raison, /486100/);
  const commune = [G('486000', 700), G('486100', 300), G('616000', -1000)];
  const deux = lancer(commune, l, cfg); assert.equal(ext(deux).length, 1); assert.deepEqual([solde(deux, '486000'), solde(deux, '486100'), solde(deux, '616000')], [0, 0, 1000]);
  const un = lancer(commune, l, CFG); assert.equal(ext(un).length, 0); assert.deepEqual(dits(un).map((s) => /pièce commune|sans réglage/.exec(s.raison)?.[0]), ['pièce commune', 'sans réglage']);
  // chaîne : 486000 partage une pièce avec 486100, qui en partage une avec 486200, non réglé : aucun des trois
  const chaine = [G('486000', 700), G('486100', 100), G('616000', -800), G('486100', 200, { piece: 'P2' }), G('486200', 50, { piece: 'P2' }), G('616000', -250, { piece: 'P2' })];
  assert.equal(ext(lancer(chaine, ouvrir(O('486000', 700), O('486100', 300), O('486200', 50)), cfg)).length, 0);
});

test('table de reprise : le 486 du grand livre suit, les charges gardent leur numéro ; table correspondance jamais appliquée', () => {
  const cfg = { ...CFG, reprise: { 486900: '486000' }, correspondance: { 646100: '646999' } }, gl = [G('486900', 700), ...PIECE.slice(1)];
  const x = ext(lancer(gl, undefined, cfg))[0]; assert.deepEqual(x.lignes.map((y) => y.compte), ['646100', '637180', '486000']);
  refuse(lancer(gl), /différents du solde/);
  assert.equal(reprisesCca(gl, [O('486000', 700)], { comptes: ['486000'], reprise: { 486900: '486000' }, an: AN }).ecritures.length, 1);
});

test('ouverture prise au FEC de N-1 (2025) : le grand livre cité n\'est jamais lu ; lot FCI-72c : écriture d\'origine lue au FEC (sans n° d\'écriture ici : rien, cause dite)', () => {
  const F = (c, d, k) => ({ compte_fec: c, date: N1, libelle_imprime: 'x', champs: { debit: d, credit: k } }), fec = [F('486000', 700, 0), F('101300', 0, 700)];
  const a = lancer(PIECE, undefined, CFG, { ouverture: undefined, fec }), b = lancer(undefined, undefined, CFG, { ouverture: undefined, fec });
  assert.deepEqual(a, b); assert.equal(ext(a).length, 0); assert.equal(dits(a).length, 1); assert.match(dits(a)[0].raison, /sans pièce ou sans journal au FEC/);
  const c = lancer(undefined, undefined, { ...CFG, od: { extourne: [] } }, { ouverture: undefined, fec });
  assert.equal(ext(c).length, 0); assert.equal(dits(c).length, 0, 'sans réglage : rien');
});

test('grand livre de l\'exercice reçu ensuite : il compare, une seule reprise au journal', () => {
  const gl = { totaux: { 486000: { lib: 'CCA', debit: 0, credit: 700, solde: 0 }, 646100: { lib: 'x', debit: 500, credit: 0, solde: 500 } } };
  assert.equal(ext(lancer(PIECE, undefined, CFG, { gl })).length, 1); assert.equal(solde(lancer(PIECE, undefined, CFG, { gl }), '486000'), 0);
});

test('date de pièce au FEC : pièce interne au 1er janvier, comme l\'extourne des intérêts courus', () => {
  const N = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')).entites.FCI.natures_pieces;
  assert.ok(N.some((n) => n.nature === 'interne' && n.journal === 'OD' && n.debuts.some((d) => 'extourne-486-DK-P1'.startsWith(d))));
});

// —— lecture en base (api) ——
const SHA = 'a'.repeat(64), T = 'b'.repeat(64), V = 'gl-entite-v4', DOC = cleDoc(SHA, V), JEU = { docs: [DOC], version_code: V }, GL = cleJeu('gl-fci', 2025, JEU);
const fait = (position, compte, m, plus = {}) => { const { texte_sha = T, date = '2025-12-31', ...ch } = plus; return [cleFait({ type: 'gl', sha: SHA, position, version: V }), { reference: compte, date, libelle_imprime: 'x', champs: { etiquette: 'ecriture', debit: Math.max(m, 0), credit: Math.max(-m, 0), piece: 'P1', journal: 'DK', ...ch }, texte_sha }]; };
const FAITS = [fait(1, '486000', 700), fait(2, '646100', -500), fait(3, '637180', -200)];
const serveur = async ({ l = ouvrir(O('486000', 700)), gl = GL, jeu = true, doc = true, plus = FAITS, panne = false, entite = 'FCI', valeur = JEU, provisoire = false } = {}) => {
  const e = entite.toLowerCase(), faits = creerFaits(stockageMemoire()), m = new Date('2026-01-01T00:00:00Z'), CL = { colonnes: ['id'], compteurs: { lignes: 0 }, lignes: [] }, k = cleJeu(`classement-${e}`, 2026, CL);
  await faits.ajouter([[k, CL], [cleFin(`classement-${e}`, 2026, m), { jeu: k }], ...(jeu ? [[cleJeu('gl-fci', 2025, valeur), valeur]] : []), ...(doc ? [[DOC, { nom: 'x', sources: [], modifie: null, pages: 1, origine: 'texte', version_code: V, texte_sha: T }]] : []), ...plus]);
  const lignes = l.map((x) => ({ compte: x.compte, tiers: x.aux, debit: x.debit, credit: x.credit, date: '2026-01-01' })), total = lignes.reduce((t, x) => t + x.debit, 0);
  const v = { an: 2026, exercice_clos: 2025, maj: 'x', entite, sources: gl ? { gl } : {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: 2025, date: '2026-01-01', statut: 'repris-egal', raisons: [], dits: [], lignes, total_debit: total, total_credit: total, compteurs: { lignes: lignes.length } } };
  const lus = [], vu = { ...faits, lire: async (c) => { lus.push(...c); return faits.lire(c); }, faitsDuDoc: async (t, d) => { if (panne && t === 'gl') throw new Error('base muette'); lus.push(d); return faits.faitsDuDoc(t, d); } };
  const r = await rangerJournalEntite(2026, entite, { ...(provisoire ? { provisoire } : {}), faits: vu, base: async () => [], maintenant: m, lireCle: async () => ({ ...v, calcul: empreinteOuverture(v) }) }).catch((x) => ({ ok: false, erreur: x.message }));
  const actif = r.ok ? await faits.jeuActif(`journal-${e}`, 2026) : null;
  return { r, lus, cle: actif && actif.cle, j: actif && actif.valeur, dit: actif ? actif.valeur.statuts.filter((s) => s.quoi === '486 d\'ouverture').map((s) => s.raison).join() : '' };
};
const pris = (x) => { assert.ok(x.j, x.r.erreur); return x.j.ecritures.filter((y) => String(y.source).startsWith('extourne-486-')).length; };

test('en base : grand livre cité lu par sa clé exacte, clé gardée dans les sources ; deux passages, même clé', async () => {
  const a = await serveur(); assert.equal(pris(a), 1, a.dit || a.r.erreur); assert.equal(a.j.sources.gl_ouverture, GL); assert.equal((await serveur()).cle, a.cle);
});

test('en base : grand livre ou document absent, autre texte, autre exercice, clé absente : rien, cause dite', async () => {
  for (const [quoi, o, re] of /** @type {[string, any, RegExp][]} */ ([['jeu', { jeu: false }, /plusieurs grands livres/], ['doc', { doc: false }, /plusieurs grands livres/], ['texte', { plus: [...FAITS, fait(9, '606000', 5, { texte_sha: 'c'.repeat(64), date: '2025-05-01' })] }, /plusieurs grands livres/],
    ['exercice', { gl: cleJeu('gl-fci', 2024, JEU) }, /aucun grand livre cité/], ['cle', { gl: null }, /aucun grand livre cité/], ['refus', { plus: [...FAITS, [cleFait({ type: 'gl', sha: SHA, position: 9, version: V }), { reference: '606000', date: '2025-12-31', champs: { etiquette: 'ecriture', refus: 'x' }, texte_sha: T }]] }, /illisible/]])) {
    const x = await serveur(o); assert.equal(pris(x), 0, quoi); assert.match(x.dit, re, quoi);
  }
});

test('en base : jeu cité à deux grands livres, les deux présents : aucun détail, ni document ni ligne lus, clé gardée dans les sources', async () => {
  const D2 = cleDoc('d'.repeat(64), V), deux = { docs: [DOC, D2], version_code: V }, gl = cleJeu('gl-fci', 2025, deux);
  const d = await serveur({ valeur: deux, gl, plus: [...FAITS, [D2, { nom: 'y', sources: [], modifie: null, pages: 1, origine: 'texte', version_code: V, texte_sha: T }]] });
  assert.equal(pris(d), 0); assert.match(d.dit, /plusieurs grands livres/); assert.ok(d.lus.includes(gl)); assert.ok(!d.lus.includes(DOC) && !d.lus.includes(D2)); assert.equal(d.j.sources.gl_ouverture, gl);
  assert.equal(reponseProvisoire(d.j, { comptes: [] }, false, d.j.statuts).ouverts486, 1);
});

test('réponse du robot : un compte 486 non repris = 1, repris = 0, autre sujet jamais compté, statuts absents = champ absent', async () => {
  const nb = (/** @type {any} */ x) => reponseProvisoire(x.j, { comptes: [] }, false, x.j.statuts).ouverts486;
  assert.equal(nb(await serveur()), 0); assert.equal(nb(await serveur({ l: ouvrir() })), 0); assert.equal(nb(await serveur({ gl: null })), 1);
  assert.equal(nb(await serveur({ gl: null, l: ouvrir(O('486000', 300), O('486000', 400)) })), 1); assert.equal(nb(await serveur({ gl: null, l: ouvrir(O('486000', 300), O('486100', 400)) })), 2);
  assert.equal(nb(await serveur({ entite: 'CHELSY' })), 1); const b = await serveur({ gl: null });
  assert.ok(b.j.statuts.some((/** @type {any} */ s) => s.quoi !== '486 d\'ouverture')); assert.equal('ouverts486' in reponseProvisoire(b.j, { comptes: [] }, false), false); assert.equal(JSON.stringify(b.j).includes('ouverts486'), false);
});

test('vrai passage provisoire : le nombre rendu est celui du calcul', async () => {
  for (const [o, n] of /** @type {[any, number][]} */ ([[{}, 0], [{ gl: null }, 1], [{ jeu: false }, 1], [{ entite: 'CHELSY' }, 1], [{ entite: 'CHELSY', l: ouvrir() }, 0]])) { const x = await serveur({ ...o, provisoire: true }); assert.equal(x.r.provisoire, true, x.r.erreur); assert.equal(x.r.ouverts486, n); }
});

test('ligne du 486 à zéro avec un tiers, une autre à montant sans tiers : reprise écrite', () => {
  const r = lancer(PIECE, ouvrir(O('486000', 0, 'TRUC'), O('486000', 700))); assert.equal(ext(r).length, 1); assert.equal(solde(r, '486000'), 0); assert.equal(dits(r).length, 0);
});

test('en base : lecture en panne = erreur, aucun journal rangé ; sans 486 à l\'ouverture, grand livre pas lu', async () => {
  const p = await serveur({ panne: true }); assert.equal(p.r.ok, false); assert.equal(p.j, null);
  const s = await serveur({ l: ouvrir() }); assert.ok(!s.lus.includes(GL) && !s.lus.includes(DOC)); assert.equal('gl_ouverture' in s.j.sources, false); assert.equal(s.dit, '');
  const g = GL.replace('fci', 'chelsy'), c = await serveur({ entite: 'CHELSY', gl: g }); assert.ok(!c.lus.includes(g)); assert.match(c.dit, /sans réglage/);
});
