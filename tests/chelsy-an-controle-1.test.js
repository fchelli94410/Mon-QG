// Lot chelsy-an-controle-1 (24/12/2026) : à-nouveaux du journal (après renommage) comparés au bilan 2033-A de la plaquette N-1.
// Un test au moins par cas et par panne de docs/lancements/LOT-chelsy-an-controle-1.json. Comptes du plan comptable, montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { centimesIS } from '../api/_liasse_is.js';
import { aNouveauxDuFec } from '../compta/faits/journal.js';
import { journalEntite } from '../compta/faits/journal-entite.js';
import { controleAnouveaux, controleAnouveauxActif, ligneControleOuverture, ouvertureEntite, RESULTAT_ENTITE } from '../compta/preuves/ouverture-entite.js';
import { rangerJournalEntite } from '../api/_compta_journal_entite.js';
import { cleFin, cleJeu, creerFaits, stockageMemoire } from '../api/_faits.js';

const REGLES = JSON.parse(readFileSync('config/liasse_is.json', 'utf8'));
const J = JSON.parse(readFileSync('config/journal-entites.json', 'utf8')), C = JSON.parse(readFileSync('config/classement-entites.json', 'utf8'));
/** soldes de clôture du « FEC N-1 » (débit − crédit), comptes du cabinet */
const FEC = { 101300: -500000, 106800: -100000, 261000: 70000, 455001: 30000, 455000: -60000, 503000: 200000, 512000: 400000, 401: -20000, 444000: -10000, 613000: 40000, 706000: -50000 }; // inventé
const RENOMME = { 503000: '512200', 401: '401000' }; // renommage du journal (comme cfg.reprise) ; inventé
const K = (c) => (c === null ? { etat: 'vide-ancre', centimes: null, type: 'montant' } : c === '?' ? { etat: 'non-lue', centimes: null, type: 'montant' } : { etat: 'imprime', centimes: c, type: 'montant' });
/** plaquette N-1 = cases calculées sur le FEC du cabinet (avant renommage), résultat compris */
const PLAQUETTE = (() => {
  const comptes = {};
  for (const [k, v] of Object.entries(FEC)) if (!/^[67]/.test(k)) comptes[k] = { debit: v, credit: 0, lib: '' };
  const res = -Object.entries(FEC).filter(([k]) => /^[67]/.test(k)).reduce((s, [, v]) => s + v, 0);
  comptes['120000'] = { debit: -res, credit: 0, lib: '' };
  return { a_prouver: [], cases: Object.fromEntries(Object.entries(centimesIS(comptes, REGLES).A).map(([k, v]) => [`2033-A|${k}`, K(v)])) };
})();
/** écriture d'à-nouveaux telle qu'écrite au journal : moteur commun, puis renommage */
const AN_ECR = (renommer = true) => ({ origine: 'ouverture', lignes: aNouveauxDuFec(Object.entries(FEC).map(([c, s]) => ({ compte_fec: c, champs: { debit: Math.max(s, 0), credit: Math.max(-s, 0) } }))).map((l) => ({ ...l, compte: renommer && RENOMME[l.compte] ? RENOMME[l.compte] : l.compte })) });
const ctl = (o = {}) => controleAnouveaux({ ecritures: [AN_ECR()], liasse: PLAQUETTE, source: 'jeu:liasse-x:2030:abc', reglesLiasse: REGLES, ...o });
const etats = (r) => Object.fromEntries(r.cases.filter((c) => c.etat === 'ecart').map((c) => [c.case, [c.liasse, c.appli]]));

test('cas 1 : à-nouveaux renommés : seul le classement du compte renommé hors de sa rubrique est un écart ; montants égaux en somme ; rien corrigé', () => {
  const sans = ctl({ ecritures: [AN_ECR(false)] });
  assert.equal(sans.statut, 'sans-ecart', 'mêmes comptes que le cabinet : aucun écart');
  const r = ctl();
  assert.equal(r.lue, true); assert.equal(r.statut, 'ecart'); assert.equal(r.source, 'jeu:liasse-x:2030:abc');
  const e = etats(r);
  assert.equal(Object.keys(e).length, 2, JSON.stringify(e));
  assert.equal(Object.values(e).reduce((s, [l, a]) => s + l - a, 0), 0, 'l\'écart d\'une case est l\'inverse de l\'autre');
  assert.deepEqual(r.comptes_sans_case, []);
});

test('cas 2 : résultat N-1 au 120 (avant affectation) : case du résultat égale', () => {
  const r = ctl({ ecritures: [AN_ECR(false)] });
  assert.equal(r.cases.find((c) => c.case === '136').etat, 'egale');
});

test('cas 3 : compte soldé à zéro au FEC : aucune ligne, aucun écart', () => {
  const l = AN_ECR(false); assert.ok(!l.lignes.some((x) => x.compte === '455100'));
  const f2 = aNouveauxDuFec([{ compte_fec: '455100', champs: { debit: 500, credit: 500 } }]); // inventé
  assert.deepEqual(f2, []);
});

test('cas 4 : cases vides de la plaquette (immobilisations) : zéro, jamais « non lue »', () => {
  const li = structuredClone(PLAQUETTE); li.cases['2033-A|028'] = K(null);
  const c = ctl({ ecritures: [AN_ECR(false)], liasse: li }).cases.find((x) => x.case === '028');
  assert.equal(c.etat, 'zero');
});

test('cas 5 : compte sans case du bilan : gardé dans comptes_sans_case, jamais perdu', () => {
  const e = AN_ECR(false); e.lignes.push({ compte: '186000', debit: 100, credit: 0 }, { compte: '512000', debit: 0, credit: 100 }); // inventé
  const r = ctl({ ecritures: [e] });
  assert.ok(r.comptes_sans_case.includes('186000'), JSON.stringify(r.comptes_sans_case));
});

test('cas 6 : 455000 créditeur : classé par la règle de la liasse de l\'appli, comparé tel quel', () => {
  const r = ctl({ ecritures: [AN_ECR(false)] });
  assert.equal(r.statut, 'sans-ecart');
  assert.ok(r.cases.some((c) => c.etat === 'egale' && c.appli === Math.round(60000 / 100)), 'dette du compte courant à sa case'); // inventé
});

test('cas 7 : extourne du 1er janvier (origine od) hors du contrôle', () => {
  const od = { origine: 'od', lignes: [{ compte: '512200', debit: 0, credit: 7700 }, { compte: '768000', debit: 7700, credit: 0 }] }; // inventé
  assert.deepEqual(ctl({ ecritures: [AN_ECR(false), od] }).cases, ctl({ ecritures: [AN_ECR(false)] }).cases);
});

test('cas 8 : ouverture rangée (années suivantes) ou société avec inventaire : contrôle inactif ; FCI inchangé', () => {
  assert.equal(controleAnouveauxActif('CHELSY', J, C), true);
  assert.equal(controleAnouveauxActif('FCI', J, C), false, 'FCI le fait dans son inventaire (FCI-32ter-1)');
  assert.equal(controleAnouveauxActif('X', { pieces: { X: {} } }, {}), false);
  assert.equal(controleAnouveauxActif('X', { pieces: { X: { liasse_precedente: {} } } }, { entites: { X: { inventaire: {} } } }), false);
  assert.deepEqual(J.pieces.CHELSY.liasse_precedente.motif, J.pieces.CHELSY.liasse.motif);
  assert.deepEqual(J.pieces.CHELSY.liasse_precedente.dossier, J.pieces.CHELSY.liasse.dossier);
});

test('pannes : plaquette absente, illisible ou bloquée, à-nouveaux absents ou illisibles : non contrôlé avec sa raison, jamais une exception', () => {
  assert.deepEqual([ctl({ liasse: null }).lue, ctl({ liasse: null }).raison], [false, 'plaquette de l\'exercice précédent non rangée']);
  for (const li of ['x', [], { cases: {} }, { a_prouver: [], cases: { a: 1 } }]) assert.equal(ctl({ liasse: li }).raison, 'plaquette de l\'exercice précédent illisible');
  assert.equal(ctl({ liasse: { ...PLAQUETTE, a_prouver: ['formulaire 2033-A : absent'] } }).lue, false);
  assert.equal(ctl({ ecritures: [] }).raison, 'aucune écriture d\'à-nouveaux au journal');
  assert.equal(ctl({ ecritures: null }).statut, 'non-controle');
  assert.equal(ctl({ ecritures: [{ origine: 'ouverture', lignes: [{ compte: 'x', debit: 1, credit: 0 }] }] }).raison, 'ligne d\'à-nouveau illisible');
  assert.equal(ctl({ ecritures: [{ origine: 'ouverture', lignes: [{ compte: '512000', debit: 1.5, credit: 0 }] }] }).raison, 'ligne d\'à-nouveau illisible');
});

test('comptes du résultat : une seule définition, celle de l\'ouverture ; ouvertureEntite inchangée', () => {
  assert.deepEqual({ ...RESULTAT_ENTITE }, { benefice: '120000', perte: '129000' });
  assert.ok(Object.isFrozen(RESULTAT_ENTITE));
  assert.equal(typeof ouvertureEntite, 'function');
  const src = readFileSync('compta/preuves/ouverture-entite.js', 'utf8');
  assert.equal((src.match(/'129000'/g) || []).length, 1, 'aucune 2e définition');
});

test('ligne du robot : nombres et codes seuls ; écart ou compte sans case = avertissement ; plaquette N-1 non rangée = erreur', () => {
  assert.equal(ligneControleOuverture(2030, 'E', { ok: true }, false), null);
  const k = { lue: true, statut: 'ecart', egales: 9, zero: 3, ecarts: 2, nonLues: 0, nonComparees: 1, sansCase: 0 };
  assert.match(ligneControleOuverture(2030, 'E', { controleOuverture: k }, false), /^::warning::à-nouveaux E 2030 contre la plaquette 2029 : 9 égales, 3 à zéro, 2 écart\(s\)/);
  assert.doesNotMatch(ligneControleOuverture(2030, 'E', { controleOuverture: { ...k, ecarts: 0 } }, false), /::/);
  assert.match(ligneControleOuverture(2030, 'E', { controleOuverture: { ...k, ecarts: 0, sansCase: 1 } }, false), /^::warning::/);
  assert.match(ligneControleOuverture(2030, 'E', { controleOuverture: { lue: false } }, false), /^::warning::.*non contrôlés/);
  assert.match(ligneControleOuverture(2030, 'E', { controleOuverture: k }, true), /^::error::.*non rangée/);
});

// ---- serveur : le journal range le contrôle ; aucune écriture, aucun montant changé
const m = new Date('2026-01-01T00:00:00Z');
const poser = async (faits, mot, an, valeur) => { const cle = cleJeu(mot, an, valeur); await faits.ajouter([[cle, valeur], [cleFin(mot, an, m), { jeu: cle }]]); return cle; };
/** calcul du journal remplacé : journal commun sur l'écriture d'à-nouveaux inventée, sans banque */
const calcul = (x) => { const r = journalEntite({ ...x, fec: Object.entries(FEC).map(([c, s]) => ({ compte_fec: c, champs: { debit: Math.max(s, 0), credit: Math.max(-s, 0) } })) }); return r; };

test('serveur : CHELSY sans ouverture rangée : controle_ouverture rangé avec la clé de la plaquette lue ; écritures et balance identiques', async () => {
  const faits = creerFaits(stockageMemoire());
  const cleL = await poser(faits, 'liasse-chelsy', 2029, PLAQUETTE);
  const r = await rangerJournalEntite(2030, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m, calcul });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 300));
  assert.ok(r.controleOuverture && r.controleOuverture.lue, JSON.stringify(r.controleOuverture));
  const jeu = await faits.jeuActif('journal-chelsy', 2030);
  assert.equal(jeu.valeur.controle_ouverture.source, cleL);
  // même calcul sans plaquette : contrôle non fait, journal identique hors ce champ
  const f2 = creerFaits(stockageMemoire());
  await rangerJournalEntite(2030, 'CHELSY', { premiereAnnee: 2040, faits: f2, base: async () => [], maintenant: m, calcul });
  const j2 = (await f2.jeuActif('journal-chelsy', 2030)).valeur;
  assert.equal(j2.controle_ouverture.lue, false); assert.equal(j2.controle_ouverture.raison, 'plaquette de l\'exercice précédent non rangée');
  const sans = (v) => { const { controle_ouverture: _, sources: { liasse_n1: _l, ...sources }, ...rest } = v; return { ...rest, sources }; }; // liasse_n1 : source rangée depuis le lot reprise-n1-2
  assert.equal(jeu.valeur.sources.liasse_n1, cleL); assert.equal(j2.sources.liasse_n1, null);
  assert.deepEqual(sans(j2), sans(jeu.valeur));
});

test('serveur : FCI (inventaire) : aucun champ controle_ouverture ; ouverture rangée : aucun contrôle', async () => {
  const faits = creerFaits(stockageMemoire());
  await poser(faits, 'liasse-fci', 2029, PLAQUETTE);
  const r = await rangerJournalEntite(2030, 'FCI', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m, calcul });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200)); assert.equal('controleOuverture' in r, false);
  const jf = await faits.jeuActif('journal-fci', 2030);
  assert.ok(jf); assert.equal('controle_ouverture' in jf.valeur, false);
  assert.ok(jf.valeur.ecritures.some((x) => x.origine === 'ouverture'), 'à-nouveaux écrits : le contrôle aurait eu de quoi comparer');
});

test('cas 8 (serveur) : à-nouveaux pris à l\'ouverture rangée : aucun contrôle, même avec la plaquette N-1 en base', async () => {
  const { empreinteOuverture } = await import('../compta/preuves/ouverture-lue.js');
  const { VERSION_OUVERTURE_ENTITE } = await import('../compta/preuves/ouverture-entite.js');
  const an = 2026, faits = creerFaits(stockageMemoire());
  await poser(faits, 'liasse-chelsy', an - 1, PLAQUETTE);
  const lignes = [['101300', -90000], ['512000', 90000]].map(([compte, s]) => ({ compte, tiers: null, debit: Math.max(s, 0), credit: Math.max(-s, 0), date: `${an}-01-01` })); // inventé
  const v = { an, exercice_clos: an - 1, maj: 'x', entite: 'CHELSY', sources: {}, ouverture: { version: VERSION_OUVERTURE_ENTITE, exercice_clos: an - 1, date: `${an}-01-01`, statut: 'repris-egal', raisons: [], dits: [], lignes, total_debit: 90000, total_credit: 90000, compteurs: { lignes: 2 } } }; // inventé
  const r = await rangerJournalEntite(an, 'CHELSY', { faits, base: async () => [], maintenant: m, premiereAnnee: an, lireCle: async () => ({ ...v, calcul: empreinteOuverture(v) }) });
  assert.equal(r.ok, true, JSON.stringify(r).slice(0, 200));
  const j = (await faits.jeuActif('journal-chelsy', an)).valeur;
  assert.ok(j.sources.ouverture, 'à-nouveaux de l\'ouverture rangée');
  assert.equal('controle_ouverture' in j, false);
});

test('robot : plaquette N-1 rangée avant le journal pour CHELSY seulement ; panne = rouge si le contrôle a tourné, sans toucher l\'ouverture suivante', async () => {
  const { journalEntite: etape } = await import('../compta/preuves/pieces-entite.mjs');
  const lancer = async (entite, { panne = false, controle = true } = {}) => {
    const qs = [], logs = [];
    const appel = async (q) => {
      qs.push(q);
      if (q.includes('precedente=1') && panne) return { ok: false, erreur: 'saturé' };
      if (q.includes('op=journalentite')) return { ok: true, ecritures: 1, lignesBanque: 0, lignesAttendues: 0, equilibre: true, soldes: 0, soldesEgaux: 0, refusees: 0, aProuver: 0, comptes: 0, egaux: 0, ecarts: 0, sansCause: 0, controlesOk: true, ...(controle ? { controleOuverture: { lue: true, statut: 'sans-ecart', egales: 3, zero: 1, ecarts: 0, nonLues: 0, nonComparees: 0, sansCase: 0 } } : {}) };
      return { ok: true, pieces: 1, faits: 1, aProuver: 0, deja: true, lignes: 1 };
    };
    await etape(2030, entite, appel, (x) => logs.push(x));
    return { qs, logs };
  };
  const ok = await lancer('CHELSY');
  const i = ok.qs.findIndex((q) => q.includes('an=2029') && q.includes('precedente=1')), j = ok.qs.findIndex((q) => q.includes('op=journalentite'));
  assert.ok(i >= 0 && i < j, 'plaquette N-1 avant le journal');
  assert.ok(ok.logs.includes('à-nouveaux CHELSY 2030 contre la plaquette 2029 : 3 égales, 1 à zéro, 0 écart(s), 0 non lue(s), 0 non comparée(s), 0 compte(s) sans case'));
  const p = await lancer('CHELSY', { panne: true });
  assert.ok(p.logs.some((x) => /^::error::à-nouveaux CHELSY 2030 .*non rangée/.test(x)));
  assert.ok(!p.logs.some((x) => /ouverture CHELSY 2031 : grand livre ou plaquette 2030 non rangés/.test(x)), 'ouverture suivante : drapeau à part');
  const pa = await lancer('CHELSY', { panne: true, controle: false });
  assert.ok(!pa.logs.some((x) => /^::error::à-nouveaux/.test(x)), 'année d\'ouverture rangée : pas de contrôle, pas de rouge du contrôle');
  const f = await lancer('FCI');
  assert.ok(!f.qs.some((q) => q.includes('precedente=1')), 'FCI : rangée ailleurs (inventaire), jamais par cette étape');
});

test('journal validé (figé) : nouveau contrôle jamais rendu ni rangé ; le robot dit « non refait » et ne met pas de rouge', async () => {
  const { cleValidation, validerJournal } = await import('../compta/preuves/journal-fige.js');
  const an = 2030, s = stockageMemoire(), faits = creerFaits(s);
  const ranger = () => rangerJournalEntite(an, 'CHELSY', { premiereAnnee: 2040, faits, base: async () => [], maintenant: m, calcul });
  assert.equal((await ranger()).controleOuverture.lue, false, 'validé sans plaquette N-1 : non contrôlé');
  const a = await faits.jeuActif('journal-chelsy', an);
  const v = validerJournal({ entite: 'CHELSY', an, jeu: a, cleVerifiee: a.cle, jugement: { validable: true, raisons: [] }, auteur: 'utilisateur', maintenant: m, ficheLue: { presente: false } });
  assert.equal(v.ok, true); await s.inserer([[cleValidation('CHELSY', an), v.fiche]]);
  await poser(faits, 'liasse-chelsy', an - 1, PLAQUETTE);
  const r = await ranger();
  assert.equal(r.fige, true); assert.equal(r.ecrites, 0); assert.equal(r.controleNonRefait, true);
  assert.equal(r.controleOuverture.lue, false, 'contrôle du jeu validé, pas le nouveau');
  assert.equal((await faits.jeuActif('journal-chelsy', an)).cle, a.cle);
  assert.equal(ligneControleOuverture(an, 'CHELSY', r, false), 'à-nouveaux CHELSY 2030 contre la plaquette 2029 : journal validé : contrôle des à-nouveaux non refait');
  assert.doesNotMatch(String(ligneControleOuverture(an, 'CHELSY', r, true)), /::error::/);
});

test('plaquette N-1 non rangée une année sans contrôle : avertissement seul ; passage depuis la base : plaquette N-1 attendue', async () => {
  assert.match(ligneControleOuverture(2031, 'E', { ok: true }, true), /^::warning::plaquette E 2030 non rangée/);
  const { jeuxAttendus } = await import('../api/_compta_societe_base.js');
  assert.ok(jeuxAttendus('CHELSY', 2026).some((x) => x.nom === 'liasse-chelsy' && x.an === 2025), 'refus jeu-absent ou jeu-perime tant qu\'elle n\'est pas rangée par le lecteur en vigueur : le passage complet la range');
});
